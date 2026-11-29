import { useEffect, useRef, useState } from 'react'
import { currentBundle, record, redo, startHistory, undo, type History } from './history.ts'
import { limits, newId, referencedAssets, type Bundle, type Project } from './model.ts'
import { createSaveQueue, flushLatest } from './saveQueue.ts'
import {
  claimProject, currentProjectId, listProjects, openStorage, ownsProject, ProjectConflict, releaseOnPageHide, releaseProject, saveProject, startWriteSession,
  type ProjectEntry, type WriteSession,
} from './storage.ts'
import { projectFrom, serializeProject } from './validate.ts'

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useWorkspace(prepareSwitch: () => boolean) {
  const [history, setHistory] = useState<History | null>(null)
  const [projects, setProjects] = useState<ProjectEntry[]>([])
  const [status, setStatus] = useState<'loading' | 'idle' | 'saving' | 'saved' | 'error'>('loading')
  const [access, setAccess] = useState<'editable' | 'readonly' | 'conflict'>('editable')
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null)
  const saveWarning = useRef<{ kind: 'error'; text: string } | undefined>(undefined)
  const db = useRef<IDBDatabase | undefined>(undefined)
  const live = useRef<History | null>(null)
  const session = useRef<WriteSession | undefined>(undefined)
  const accessLive = useRef(access)
  const queue = useState(() => createSaveQueue(async (bundle: Bundle & { session: WriteSession }) => {
    if (!db.current) throw new Error('Browser storage is unavailable.')
    const entry = await saveProject(db.current, bundle, bundle.session)
    setProjects((list) => [entry, ...list.filter((item) => item.id !== entry.id)])
  }))[0]

  function publish(next: History) {
    live.current = next
    setHistory(next)
  }

  function setMode(mode: typeof access) {
    accessLive.current = mode
    setAccess(mode)
  }

  function conflict(active: WriteSession) {
    if (session.current !== active || accessLive.current !== 'editable') return
    // An already-started text edit still belongs to this local snapshot.
    prepareSwitch()
    setMode('conflict')
    void queue.settled().then(() => active.witness?.release())
    setNotice({ kind: 'error', text: 'This tab lost editing access. Your local changes are still here. Download a backup or work on a copy to keep them.' })
  }

  function showSaved(bundle: Bundle, writer?: WriteSession) {
    if (session.current !== writer) void session.current?.witness?.release()
    session.current = writer
    setMode(writer ? 'editable' : 'readonly')
    queue.markStored(bundle.project)
    setStatus('saved')
    publish(startHistory(bundle))
    if (writer?.witness) void writer.witness.lost.then(() => conflict(writer))
  }

  async function persist(bundle: Bundle): Promise<void> {
    const writer = session.current
    if (!writer || writer.id !== bundle.project.id || accessLive.current !== 'editable') return
    try {
      await queue.enqueue({ ...bundle, session: writer })
      if (session.current === writer && live.current?.present === bundle.project && queue.isStored(bundle.project)) {
        setStatus('saved')
        const warning = saveWarning.current
        saveWarning.current = undefined
        if (warning) setNotice((current) => current === warning ? null : current)
      }
    } catch (error) {
      if (error instanceof ProjectConflict) {
        conflict(writer)
        throw error
      }
      const description = error instanceof Error && error.name === 'QuotaExceededError'
        ? 'Browser storage is full. Download project to keep a backup, then free space and use Retry save.'
        : 'Local save failed. Use Download project to keep a backup. ' + message(error)
      if (session.current === writer && live.current?.present === bundle.project) {
        setStatus('error')
        const warning = { kind: 'error' as const, text: description }
        saveWarning.current = warning
        setNotice(warning)
      }
      throw new Error(description, { cause: error })
    }
  }

  useEffect(() => {
    const restoration = new AbortController()
    let connection: IDBDatabase | undefined
    async function restore() {
      try {
        const storage = await openStorage()
        if (restoration.signal.aborted) { storage.close(); return }
        connection = storage
        db.current = storage
        const entries = await listProjects(storage)
        if (restoration.signal.aborted) return
        setProjects(entries)
        const id = await currentProjectId(storage)
        const found = id ? await claimProject(storage, id, newId('writer'), false, undefined, restoration.signal) : undefined
        if (restoration.signal.aborted) {
          if (found?.session) await releaseProject(storage, found.session).catch(() => {})
          return
        }
        if (found) { showSaved(found.bundle, found.session); return }
      } catch (error) {
        if (!restoration.signal.aborted) setNotice({ kind: 'error', text: 'Could not restore local projects. ' + message(error) })
      }
      if (!restoration.signal.aborted) setStatus('idle')
    }
    const restored = restore()
    return () => {
      restoration.abort()
      if (db.current === connection) db.current = undefined
      const writer = session.current
      session.current = undefined
      void Promise.all([restored, queue.settled()]).then(async () => {
        if (connection && writer) await releaseProject(connection, writer).catch(() => {})
        else await writer?.witness?.release()
        connection?.close()
      })
    }
  }, [])

  useEffect(() => {
    if (!history || access !== 'editable' || queue.isStored(history.present)) return
    const writer = session.current
    const timer = window.setTimeout(() => {
      if (session.current === writer && live.current?.present === history.present) {
        void persist(currentBundle(history)).catch(() => {})
      }
    }, 140)
    return () => window.clearTimeout(timer)
  }, [history, access])

  useEffect(() => {
    function recheck() {
      const writer = session.current
      const storage = db.current
      if (writer && storage && accessLive.current === 'editable') {
        void ownsProject(storage, writer).then((owns) => { if (!owns) conflict(writer) }).catch(() => {})
      }
    }
    function release(event: PageTransitionEvent) {
      const writer = session.current
      const storage = db.current
      if (!writer || !storage) return
      const releasing = releaseOnPageHide(storage, writer, event.persisted, hasUnsaved())
      if (releasing) {
        session.current = undefined
        void releasing.catch(() => {})
      }
    }
    function recheckWhenVisible() {
      if (document.visibilityState === 'visible') recheck()
    }
    window.addEventListener('focus', recheck)
    window.addEventListener('pagehide', release)
    document.addEventListener('visibilitychange', recheckWhenVisible)
    return () => {
      window.removeEventListener('focus', recheck)
      window.removeEventListener('pagehide', release)
      document.removeEventListener('visibilitychange', recheckWhenVisible)
    }
  }, [])

  function edit(change: (project: Project) => Project, options?: { files?: Map<string, Blob>; group?: object; report?: boolean }): boolean {
    const previous = live.current
    if (!previous || (accessLive.current !== 'editable' && !options?.group)) return false
    const addedFiles = options?.files
    try {
      const changed = change(previous.present)
      const before = referencedAssets(previous.present)
      const after = referencedAssets(changed)
      const assets = changed.assets.filter((asset) => !before.has(asset.id) || after.has(asset.id))
      const project = projectFrom({ ...changed, assets })
      serializeProject(project)
      const available = addedFiles ? new Map([...previous.files, ...addedFiles]) : previous.files
      const size = assets.reduce((bytes, asset) => bytes + (available.get(asset.id)?.size ?? 0), 0)
      if (size > limits.totalAssetBytes) throw new Error('Images exceed the 32 MB project limit.')
      const next = record(previous, project, addedFiles, options?.group)
      if (next !== previous) {
        if (accessLive.current === 'editable') setStatus('saving')
        publish(next)
      }
      return true
    } catch (error) {
      if (options?.report !== false) setNotice({ kind: 'error', text: message(error) })
      return false
    }
  }

  function timeTravel(direction: 'undo' | 'redo') {
    if (!live.current || accessLive.current !== 'editable') return
    const next = direction === 'undo' ? undo(live.current) : redo(live.current)
    if (next === live.current) return
    setStatus(queue.isStored(next.present) ? 'saved' : 'saving')
    publish(next)
  }

  async function flush(prepare?: () => boolean) {
    if (accessLive.current !== 'editable') return
    await flushLatest(() => live.current ? currentBundle(live.current) : undefined, persist, prepare)
  }

  function hasUnsaved() {
    return Boolean(live.current && !queue.isStored(live.current.present))
  }

  async function releaseCurrent() {
    await queue.settled()
    const writer = session.current
    session.current = undefined
    if (db.current && writer) await releaseProject(db.current, writer).catch(() => {})
    else await writer?.witness?.release()
  }

  async function replace(bundle: Bundle, mode: 'new' | 'import', recovering = false) {
    if (mode === 'import') {
      const ids = db.current ? await listProjects(db.current) : projects
      if (live.current?.present.id === bundle.project.id || ids.some((entry) => entry.id === bundle.project.id)) {
        const name = Array.from(bundle.project.name).slice(0, 144).join('') + ' (imported)'
        bundle = { ...bundle, project: { ...bundle.project, id: newId('site'), name } }
      }
    }
    if (recovering) {
      if (!prepareSwitch()) throw new Error('Resolve the current text edit before creating a copy.')
      await queue.settled()
    } else {
      if (accessLive.current !== 'editable') throw new ProjectConflict()
      await flush(prepareSwitch)
    }
    await releaseCurrent()
    const writer = await startWriteSession(bundle.project.id, newId('writer'))
    session.current = writer
    setMode('editable')
    if (writer.witness) void writer.witness.lost.then(() => conflict(writer))
    setStatus('saving')
    publish(startHistory(bundle))
    await persist(bundle).catch(() => {})
  }

  async function open(id: string) {
    if (id === live.current?.present.id) return
    if (!db.current) throw new Error('Browser storage is unavailable.')
    if (accessLive.current !== 'editable') throw new ProjectConflict()
    await flush(prepareSwitch)
    const found = await claimProject(db.current, id, newId('writer'))
    if (!found) throw new Error('That local project is unavailable.')
    await releaseCurrent()
    showSaved(found.bundle, found.session)
  }

  async function reopen() {
    const id = live.current?.present.id
    if (!db.current || !id) throw new Error('That local project is unavailable.')
    if (!prepareSwitch()) throw new Error('Resolve the current text edit before reopening the project.')
    await queue.settled()
    const found = await claimProject(db.current, id, newId('writer'), true)
    if (!found) throw new Error('That local project is unavailable.')
    showSaved(found.bundle, found.session)
  }

  async function fork() {
    if (!prepareSwitch()) throw new Error('Resolve the current text edit before creating a copy.')
    if (!live.current) return
    const { project, files } = currentBundle(live.current)
    const name = Array.from(project.name).slice(0, 144).join('') + ' (copy)'
    await replace({ project: { ...project, id: newId('site'), name }, files }, 'new', true)
  }

  const canEdit = () => accessLive.current === 'editable'
  async function refreshProjects() { if (db.current) setProjects(await listProjects(db.current)) }
  return { history, live, projects, refreshProjects, status, access, notice, setNotice, edit, timeTravel, replace, open, reopen, fork, flush, hasUnsaved, canEdit }
}

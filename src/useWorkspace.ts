import { useEffect, useRef, useState } from 'react'
import { currentBundle, record, redo, startHistory, undo, type History } from './history.ts'
import { limits, newId, referencedAssets, type Bundle, type Project } from './model.ts'
import { createSaveQueue, flushLatest } from './saveQueue.ts'
import {
  claimProject, currentProjectId, listProjects, openStorage, ownsProject, ProjectConflict, releaseProject, saveProject,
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
    setNotice({ kind: 'error', text: 'This tab lost editing access. Your local changes are still here. Download a backup or work on a copy to keep them.' })
  }

  function showSaved(bundle: Bundle, writer?: WriteSession) {
    session.current = writer
    setMode(writer ? 'editable' : 'readonly')
    queue.markStored(bundle.project)
    setStatus('saved')
    publish(startHistory(bundle))
  }

  async function persist(bundle: Bundle): Promise<void> {
    const writer = session.current
    if (!writer || writer.id !== bundle.project.id || accessLive.current !== 'editable') return
    try {
      await queue.enqueue({ ...bundle, session: writer })
      if (session.current === writer && live.current?.present === bundle.project && queue.isStored(bundle.project)) setStatus('saved')
    } catch (error) {
      if (error instanceof ProjectConflict) {
        conflict(writer)
        throw error
      }
      const description = 'Local save failed. Use Download project to keep a backup. ' + message(error)
      if (session.current === writer && live.current?.present === bundle.project) {
        setStatus('error')
        setNotice({ kind: 'error', text: description })
      }
      throw new Error(description, { cause: error })
    }
  }

  useEffect(() => {
    let active = true
    async function restore() {
      try {
        const storage = await openStorage()
        if (!active) { storage.close(); return }
        db.current = storage
        setProjects(await listProjects(storage))
        const id = await currentProjectId(storage)
        const found = id ? await claimProject(storage, id, newId('writer')) : undefined
        if (!active) {
          if (found?.session) await releaseProject(storage, found.session).catch(() => {})
          return
        }
        if (found) { showSaved(found.bundle, found.session); return }
      } catch (error) {
        if (active) setNotice({ kind: 'error', text: 'Could not restore local projects. ' + message(error) })
      }
      if (active) setStatus('idle')
    }
    void restore()
    return () => { active = false; db.current?.close() }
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
      if (!event.persisted && writer && storage && !hasUnsaved()) void releaseProject(storage, writer).catch(() => {})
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
    const writer = session.current
    if (db.current && writer) await releaseProject(db.current, writer).catch(() => {})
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
    session.current = { id: bundle.project.id, owner: newId('writer'), revision: null }
    setMode('editable')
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
  return { history, live, projects, status, access, notice, setNotice, edit, timeTravel, replace, open, reopen, fork, flush, hasUnsaved, canEdit }
}

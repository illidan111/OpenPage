import { useEffect, useRef, useState } from 'react'
import { currentBundle, record, redo, startHistory, undo, type History } from './history.ts'
import { limits, newId, newProject, referencedAssets, type Bundle, type Project } from './model.ts'
import { createSaveQueue, flushLatest } from './saveQueue.ts'
import { currentProjectId, listProjects, loadProject, openStorage, saveProject, type ProjectEntry } from './storage.ts'
import { loadTemplate } from './templates.ts'
import { projectFrom, serializeProject } from './validate.ts'

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useWorkspace() {
  const [history, setHistory] = useState<History | null>(null)
  const [projects, setProjects] = useState<ProjectEntry[]>([])
  const [status, setStatus] = useState<'loading' | 'saving' | 'saved' | 'error'>('loading')
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null)
  const db = useRef<IDBDatabase | undefined>(undefined)
  const live = useRef<History | null>(null)
  const queue = useState(() => createSaveQueue(async (bundle) => {
    if (!db.current) throw new Error('Browser storage is unavailable.')
    const entry = await saveProject(db.current, bundle)
    setProjects((list) => [entry, ...list.filter((item) => item.id !== entry.id)])
  }))[0]

  function publish(next: History) {
    live.current = next
    setHistory(next)
  }

  async function persist(bundle: Bundle): Promise<void> {
    try {
      await queue.enqueue(bundle)
      if (live.current?.present === bundle.project && queue.isStored(bundle.project)) setStatus('saved')
    } catch (error) {
      const description = 'Local save failed. Download a backup from Export. ' + message(error)
      if (live.current?.present === bundle.project) {
        setStatus('error')
        setNotice({ kind: 'error', text: description })
      }
      throw new Error(description, { cause: error })
    }
  }

  useEffect(() => {
    let active = true
    async function restore() {
      let bundle: Bundle | undefined
      try {
        const storage = await openStorage()
        if (!active) { storage.close(); return }
        db.current = storage
        setProjects(await listProjects(storage))
        const id = await currentProjectId(storage)
        if (id) bundle = await loadProject(storage, id)
        if (bundle) queue.markStored(bundle.project)
      } catch (error) {
        if (active) setNotice({ kind: 'error', text: 'Could not restore local projects. ' + message(error) })
      }
      if (!bundle) {
        try { bundle = await loadTemplate('coffee') } catch (error) {
          bundle = { project: newProject(), files: new Map() }
          if (active) setNotice({ kind: 'error', text: 'Could not load the starting template. ' + message(error) })
        }
      }
      if (active) {
        setStatus(queue.isStored(bundle.project) ? 'saved' : 'saving')
        publish(startHistory(bundle))
      }
    }
    void restore()
    return () => { active = false; db.current?.close() }
  }, [])

  useEffect(() => {
    if (!history || queue.isStored(history.present)) return
    const timer = window.setTimeout(() => { void persist(currentBundle(history)).catch(() => {}) }, 140)
    return () => window.clearTimeout(timer)
  }, [history])

  useEffect(() => {
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden' && live.current) void persist(currentBundle(live.current)).catch(() => {})
    }
    document.addEventListener('visibilitychange', flushOnHide)
    return () => document.removeEventListener('visibilitychange', flushOnHide)
  }, [])

  function edit(change: (project: Project) => Project, addedFiles?: Map<string, Blob>): boolean {
    const previous = live.current
    if (!previous) return false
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
      const next = record(previous, project, addedFiles)
      if (next !== previous) {
        setStatus('saving')
        publish(next)
      }
      return true
    } catch (error) {
      setNotice({ kind: 'error', text: message(error) })
      return false
    }
  }

  function timeTravel(direction: 'undo' | 'redo') {
    if (!live.current) return
    const next = direction === 'undo' ? undo(live.current) : redo(live.current)
    if (next === live.current) return
    setStatus(queue.isStored(next.present) ? 'saved' : 'saving')
    publish(next)
  }

  async function flush() {
    await flushLatest(() => live.current ? currentBundle(live.current) : undefined, persist)
  }

  async function replace(bundle: Bundle, mode: 'new' | 'import' | 'open') {
    if (mode === 'import') {
      const ids = db.current ? await listProjects(db.current) : projects
      if (live.current?.present.id === bundle.project.id || ids.some((entry) => entry.id === bundle.project.id)) {
        const name = Array.from(bundle.project.name).slice(0, 144).join('') + ' (imported)'
        bundle = { ...bundle, project: { ...bundle.project, id: newId('site'), name } }
      }
    }
    await flush()
    setStatus('saving')
    publish(startHistory(bundle))
    await persist(bundle).catch(() => {})
  }

  async function open(id: string) {
    if (id === live.current?.present.id) return
    if (!db.current) throw new Error('Browser storage is unavailable.')
    const bundle = await loadProject(db.current, id)
    if (!bundle) throw new Error('That local project is unavailable.')
    await replace(bundle, 'open')
  }

  return { history, live, projects, status, notice, setNotice, edit, timeTravel, replace, open, flush }
}

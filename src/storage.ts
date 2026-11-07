import type { Bundle } from './model.ts'
import { checkBundle } from './validate.ts'

export type ProjectEntry = { id: string; name: string; updated: number }
type Stored = ProjectEntry & { bundle: Bundle }

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function completed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction was aborted.'))
    transaction.onerror = () => reject(transaction.error)
  })
}

export async function openStorage(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open('openpage-projects', 1)
  request.onupgradeneeded = () => {
    request.result.createObjectStore('projects', { keyPath: 'id' })
    request.result.createObjectStore('index', { keyPath: 'id' })
    request.result.createObjectStore('settings')
  }
  const db = await requestResult(request)
  db.onversionchange = () => db.close()
  return db
}

export async function listProjects(db: IDBDatabase): Promise<ProjectEntry[]> {
  const entries: ProjectEntry[] = await requestResult(db.transaction('index').objectStore('index').getAll())
  return entries.sort((a, b) => b.updated - a.updated)
}

export async function currentProjectId(db: IDBDatabase): Promise<string | undefined> {
  return requestResult(db.transaction('settings').objectStore('settings').get('active'))
}

export async function loadProject(db: IDBDatabase, id: string): Promise<Bundle | undefined> {
  const stored: Stored | undefined = await requestResult(db.transaction('projects').objectStore('projects').get(id))
  return stored ? checkBundle(stored.bundle) : undefined
}

export async function saveProject(db: IDBDatabase, bundle: Bundle): Promise<ProjectEntry> {
  const { id, name } = bundle.project
  const entry = { id, name, updated: Date.now() }
  const files = new Map<string, Blob>()
  for (const asset of bundle.project.assets) {
    const file = bundle.files.get(asset.id)
    if (!file) throw new Error('Missing image “' + asset.file + '”.')
    files.set(asset.id, file)
  }
  const transaction = db.transaction(['projects', 'index', 'settings'], 'readwrite')
  const done = completed(transaction)
  transaction.objectStore('projects').put({ ...entry, bundle: { project: bundle.project, files } })
  transaction.objectStore('index').put(entry)
  transaction.objectStore('settings').put(id, 'active')
  await done
  return entry
}

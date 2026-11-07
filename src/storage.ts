import type { Bundle } from './model.ts'
import { checkBundle } from './validate.ts'

export type ProjectEntry = { id: string; name: string; updated: number }
type Stored = ProjectEntry & { bundle: Bundle }
type Guard = { id: string; revision: number; owner?: string }
export type WriteSession = { id: string; owner: string; revision: number | null }

export class ProjectConflict extends Error {
  constructor() {
    super('This project is open for editing in another tab or has a newer saved version.')
    this.name = 'ProjectConflict'
  }
}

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
  return new Promise((resolve, reject) => {
    const request = factory.open('openpage-projects', 2)
    let blocked = false
    request.onupgradeneeded = (event) => {
      if (event.oldVersion < 1) {
        request.result.createObjectStore('projects', { keyPath: 'id' })
        request.result.createObjectStore('index', { keyPath: 'id' })
        request.result.createObjectStore('settings')
      }
      request.result.createObjectStore('projectGuards', { keyPath: 'id' })
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close older OpenPage tabs and reload to finish updating local project storage.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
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

async function guarded<T>(
  db: IDBDatabase, id: string, stores: string[], projectRead: 'key' | 'bundle' | 'none',
  apply: (transaction: IDBTransaction, guard: Guard | undefined, stored: IDBValidKey | Stored | undefined) => T,
): Promise<T> {
  const transaction = db.transaction(['projectGuards', ...stores], 'readwrite')
  const done = completed(transaction)
  const guard = transaction.objectStore('projectGuards').get(id)
  const stored = projectRead === 'key' ? transaction.objectStore('projects').getKey(id)
    : projectRead === 'bundle' ? transaction.objectStore('projects').get(id) : undefined
  let result: T
  let rejection: unknown
  // Run all writes inside the last request callback so the transaction stays active.
  const last = stored ?? guard
  last.onsuccess = () => {
    try {
      result = apply(transaction, guard.result, stored?.result)
    } catch (error) {
      rejection = error
      transaction.abort()
    }
  }
  await done.catch((error) => { throw rejection ?? error })
  return result!
}

export async function claimProject(
  db: IDBDatabase, id: string, owner: string, takeOver = false,
): Promise<{ bundle: Bundle; session?: WriteSession } | undefined> {
  const claim = await guarded(db, id, ['projects', 'settings'], 'bundle', (transaction, guard, data) => {
    const stored = data as Stored | undefined
    if (!stored) return undefined
    if (guard?.owner && guard.owner !== owner && !takeOver) return { bundle: stored.bundle }
    const revision = guard?.revision ?? 0
    transaction.objectStore('projectGuards').put({ id, owner, revision })
    transaction.objectStore('settings').put(id, 'active')
    return { bundle: stored.bundle, session: { id, owner, revision } }
  })
  if (!claim) return undefined
  try {
    await checkBundle(claim.bundle)
    return claim
  } catch (error) {
    if (claim.session) await releaseProject(db, claim.session).catch(() => {})
    throw error
  }
}

export async function ownsProject(db: IDBDatabase, session: WriteSession): Promise<boolean> {
  if (session.revision === null) return true
  const guard: Guard | undefined = await requestResult(db.transaction('projectGuards').objectStore('projectGuards').get(session.id))
  return guard?.owner === session.owner
}

export async function releaseProject(db: IDBDatabase, session: WriteSession): Promise<void> {
  await guarded(db, session.id, [], 'none', (transaction, guard) => {
    if (guard?.owner === session.owner) {
      transaction.objectStore('projectGuards').put({ id: guard.id, revision: guard.revision })
    }
  })
}

export async function saveProject(db: IDBDatabase, bundle: Bundle, session: WriteSession): Promise<ProjectEntry> {
  const { id, name } = bundle.project
  if (session.id !== id) throw new ProjectConflict()
  const entry = { id, name, updated: Date.now() }
  const files = new Map<string, Blob>()
  for (const asset of bundle.project.assets) {
    const file = bundle.files.get(asset.id)
    if (!file) throw new Error('Missing image “' + asset.file + '”.')
    files.set(asset.id, file)
  }
  const revision = await guarded(db, id, ['projects', 'index', 'settings'], 'key', (transaction, guard, storedKey) => {
    const expected = session.revision
    if (expected === null ? Boolean(guard || storedKey !== undefined)
      : storedKey !== id || guard?.owner !== session.owner || guard.revision !== expected) throw new ProjectConflict()
    const next = (expected ?? 0) + 1
    transaction.objectStore('projects').put({ ...entry, bundle: { project: bundle.project, files } })
    transaction.objectStore('index').put(entry)
    transaction.objectStore('settings').put(id, 'active')
    transaction.objectStore('projectGuards').put({ id, owner: session.owner, revision: next })
    return next
  })
  session.revision = revision
  return entry
}

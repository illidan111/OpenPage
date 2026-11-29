import type { Bundle } from './model.ts'
import { checkBundle } from './validate.ts'

export type ProjectEntry = { id: string; name: string; updated: number }
type StoredFiles = Map<string, Blob | ArrayBuffer>
type StoredBundle = Pick<Bundle, 'project'> & { files: StoredFiles }
type Stored = ProjectEntry & { bundle: StoredBundle }
const storesBytes = new WeakSet<IDBDatabase>()

function unpackBundle(stored: StoredBundle): Bundle {
  const files = new Map<string, Blob>()
  for (const asset of stored.project.assets) {
    const file = stored.files.get(asset.id)
    if (file) files.set(asset.id, file instanceof ArrayBuffer ? new Blob([file], { type: asset.mediaType }) : file)
  }
  return { project: stored.project, files }
}
const lockMarker = 'web-lock-v1'
type Guard = { id: string; revision: number; owner?: string; liveness?: typeof lockMarker }
type OwnerWitness = { held: () => boolean; release: () => Promise<void>; lost: Promise<void> }
type LockSource = Pick<LockManager, 'request'>
export type WriteSession = { id: string; owner: string; revision: number | null; witness?: OwnerWitness }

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
    let requestError: DOMException | null | undefined
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? requestError ?? new Error('Storage transaction was aborted.'))
    transaction.onerror = (event) => {
      const target = event.target
      if (target && 'error' in target) requestError = (target as IDBRequest).error
    }
  })
}

function browserLocks(): LockSource | undefined {
  try { return typeof window === 'undefined' ? undefined : window.navigator.locks } catch { return undefined }
}

function holdOwnerLock(owner: string, locks: LockSource | null | undefined): Promise<OwnerWitness | undefined> {
  if (!locks) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    let active = false
    let signalLost: () => void
    let signalReleased: () => void
    const lost = new Promise<void>((notify) => { signalLost = notify })
    const released = new Promise<void>((notify) => { signalReleased = notify })
    const stopped = () => {
      if (active) signalLost()
      active = false
      signalReleased()
      resolve(undefined)
    }
    try {
      void locks.request('openpage-owner:' + owner, { ifAvailable: true }, (lock) => {
        if (!lock) { resolve(undefined); return }
        active = true
        return new Promise<void>((release) => {
          resolve({
            held: () => active,
            release() { active = false; release(); return released },
            lost,
          })
        })
      }).then(stopped, stopped)
    } catch {
      stopped()
    }
  })
}

export async function startWriteSession(id: string, owner: string, locks: LockSource | null | undefined = browserLocks()): Promise<WriteSession> {
  return { id, owner, revision: null, witness: await holdOwnerLock(owner, locks) }
}

function readGuard(db: IDBDatabase, id: string): Promise<Guard | undefined> {
  return requestResult(db.transaction('projectGuards').objectStore('projectGuards').get(id))
}

function writeGuard(transaction: IDBTransaction, session: WriteSession, revision: number) {
  if (session.witness && !session.witness.held()) throw new ProjectConflict()
  transaction.objectStore('projectGuards').put({
    id: session.id, owner: session.owner, revision, ...(session.witness ? { liveness: lockMarker } : {}),
  } satisfies Guard)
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
  return stored ? checkBundle(unpackBundle(stored.bundle)) : undefined
}

/** Write a verified restore batch without replacing any project or taking another tab's lease. */
export async function insertRestoredProjects(db: IDBDatabase, bundles: Bundle[]) {
  if (!bundles.length) return
  const rows = await Promise.all(bundles.map(async ({ project, files }) => {
    const storedFiles = new Map<string, ArrayBuffer>()
    for (const [id, file] of files) storedFiles.set(id, await file.arrayBuffer())
    return { id: project.id, name: project.name, updated: Date.now(), bundle: { project, files: storedFiles } }
  }))
  const tx = db.transaction(['projects', 'index', 'projectGuards'], 'readwrite')
  for (const row of rows) {
    tx.objectStore('projects').add(row)
    tx.objectStore('index').add({ id: row.id, name: row.name, updated: row.updated, })
    tx.objectStore('projectGuards').add({ id: row.id, revision: 0 })
  }
  await completed(tx)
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
  db: IDBDatabase, id: string, owner: string, takeOver = false, locks: LockSource | null | undefined = browserLocks(), signal?: AbortSignal,
): Promise<{ bundle: Bundle; session?: WriteSession } | undefined> {
  if (signal?.aborted) return undefined
  const candidate = await startWriteSession(id, owner, locks)
  let probe: OwnerWitness | undefined
  let claimed = false
  const cancel = () => { void candidate.witness?.release(); void probe?.release() }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    if (signal?.aborted) return undefined
    // A probe is evidence only for the exact marked guard observed before the claim.
    const observed = !takeOver && candidate.witness?.held() ? await readGuard(db, id) : undefined
    if (observed?.liveness === lockMarker && observed.owner && observed.owner !== owner) {
      probe = await holdOwnerLock(observed.owner, locks)
    }
    if (signal?.aborted) return undefined
    const claim = await guarded(db, id, ['projects', 'settings'], 'bundle', (transaction, guard, data) => {
      if (signal?.aborted) return undefined
      const stored = data as Stored | undefined
      if (!stored) return undefined
      const orphaned = probe?.held() && guard?.owner === observed?.owner
        && guard?.revision === observed?.revision && guard?.liveness === lockMarker
      if (guard?.owner && guard.owner !== owner && !takeOver && !orphaned) return { bundle: stored.bundle }
      const revision = guard?.revision ?? 0
      writeGuard(transaction, candidate, revision)
      transaction.objectStore('settings').put(id, 'active')
      return { bundle: stored.bundle, session: { ...candidate, revision } }
    })
    if (!claim) return undefined
    claimed = Boolean(claim.session)
    try {
      const bundle = await checkBundle(unpackBundle(claim.bundle))
      if (signal?.aborted) {
        if (claim.session) await releaseProject(db, claim.session).catch(() => {})
        return undefined
      }
      return { ...claim, bundle }
    } catch (error) {
      if (claim.session) await releaseProject(db, claim.session).catch(() => {})
      throw error
    }
  } finally {
    signal?.removeEventListener('abort', cancel)
    await Promise.all([probe?.release(), !claimed ? candidate.witness?.release() : undefined])
  }
}

export function releaseOnPageHide(db: IDBDatabase, session: WriteSession, persisted: boolean, hasUnsaved: boolean): Promise<void> | undefined {
  if (!persisted && !hasUnsaved) return releaseProject(db, session)
}

export async function ownsProject(db: IDBDatabase, session: WriteSession): Promise<boolean> {
  if (session.witness && !session.witness.held()) return false
  if (session.revision === null) return true
  const guard = await readGuard(db, session.id)
  return guard?.owner === session.owner
}

export async function releaseProject(db: IDBDatabase, session: WriteSession): Promise<void> {
  try {
    await guarded(db, session.id, [], 'none', (transaction, guard) => {
      if (guard?.owner === session.owner) {
        transaction.objectStore('projectGuards').put({ id: guard.id, revision: guard.revision })
      }
    })
  } finally {
    await session.witness?.release()
  }
}

export async function saveProject(db: IDBDatabase, bundle: Bundle, session: WriteSession): Promise<ProjectEntry> {
  const { id, name } = bundle.project
  if (session.id !== id || (session.witness && !session.witness.held())) throw new ProjectConflict()
  const entry = { id, name, updated: Date.now() }
  const files = new Map<string, Blob>()
  for (const asset of bundle.project.assets) {
    const file = bundle.files.get(asset.id)
    if (!file) throw new Error('Missing image “' + asset.file + '”.')
    files.set(asset.id, file)
  }
  const expected = session.revision
  const persist = (storedFiles: StoredFiles) => guarded(db, id, ['projects', 'index', 'settings'], 'key', (transaction, guard, storedKey) => {
    if (session.witness && !session.witness.held()) throw new ProjectConflict()
    if (expected === null ? Boolean(guard || storedKey !== undefined)
      : storedKey !== id || guard?.owner !== session.owner || guard.revision !== expected) throw new ProjectConflict()
    const next = (expected ?? 0) + 1
    transaction.objectStore('projects').put({ ...entry, bundle: { project: bundle.project, files: storedFiles } })
    transaction.objectStore('index').put(entry)
    transaction.objectStore('settings').put(id, 'active')
    writeGuard(transaction, session, next)
    return next
  })
  // Some WebKit storage backends reject Blob writes. The aborted transaction leaves the
  // revision untouched, so the same guarded save can retry with portable bytes.
  async function persistBytes() {
    const bytes: StoredFiles = new Map()
    for (const [key, file] of files) bytes.set(key, await file.arrayBuffer())
    return persist(bytes)
  }
  let revision: number
  if (storesBytes.has(db)) {
    revision = await persistBytes()
  } else {
    try {
      revision = await persist(files)
    } catch (error) {
      if (!files.size || !(error instanceof DOMException) ||
        (error.name !== 'DataCloneError' && !(error.name === 'UnknownError' && /blob|file data/i.test(error.message)))) throw error
      revision = await persistBytes()
      storesBytes.add(db)
    }
  }
  session.revision = revision
  return entry
}

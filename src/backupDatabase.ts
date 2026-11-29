export function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result)
    operation.onerror = () => reject(operation.error)
  })
}

export function committed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Storage transaction aborted.'))
    tx.onerror = () => { /* Abort reports the final error. */ }
  })
}

export async function backupDB() {
  const opening = indexedDB.open('openpage-backups', 1)
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('settings')
    opening.result.createObjectStore('designs', { keyPath: 'id' })
  }
  return request(opening)
}

export async function preference<T>(key: string): Promise<T | undefined> {
  const db = await backupDB()
  try { return await request(db.transaction('settings').objectStore('settings').get(key)) }
  finally { db.close() }
}

export async function setPreference(key: string, value: unknown) {
  const db = await backupDB()
  try {
    const tx = db.transaction('settings', 'readwrite')
    tx.objectStore('settings').put(value, key)
    await committed(tx)
  } finally { db.close() }
}

/** Inspect an optional engine store without accidentally creating an empty schema. */
export async function existingDB(name: string): Promise<IDBDatabase | undefined> {
  const opening = indexedDB.open(name)
  let absent = false
  opening.onupgradeneeded = () => { absent = true; opening.transaction!.abort() }
  try { return await request(opening) }
  catch (error) { if (!absent) throw error }
}

export type WorkingDesign = { id: string; name: string; updated: number; bytes: Uint8Array<ArrayBuffer> }

export async function saveWorkingDesign(design: WorkingDesign) {
  const db = await backupDB()
  try {
    const tx = db.transaction('designs', 'readwrite')
    tx.objectStore('designs').put(design)
    await committed(tx)
  } finally { db.close() }
}

export async function localDesigns() {
  const db = await backupDB()
  let designs: WorkingDesign[]
  try { designs = await request(db.transaction('designs').objectStore('designs').getAll()) }
  finally { db.close() }
  for (const source of ['open-pencil-recovery', 'open-pencil-cloud-local']) {
    const engine = await existingDB(source)
    if (!engine) continue
    try {
      const tx = engine.transaction(['meta', 'fig'])
      const [meta, keys, values] = await Promise.all([
        request(tx.objectStore('meta').getAll()), request(tx.objectStore('fig').getAllKeys()),
        request(tx.objectStore('fig').getAll()),
      ])
      const files = new Map(keys.map((key, i) => [key, values[i]]))
      for (const row of meta) {
        if (row.tombstoned) continue
        const value = files.get(row.id)
        if (!value) {
          if (source === 'open-pencil-recovery') throw Error('Missing recovery file: ' + row.documentName)
          continue // A provider catalog can have metadata without a locally downloaded file.
        }
        const bytes = value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : new Uint8Array(value)
        designs.push({ id: source + '/' + row.id, name: row.documentName || row.name || 'Untitled',
          updated: Date.parse(row.updatedAt) || 0, bytes })
      }
    } finally { engine.close() }
  }
  return designs
}

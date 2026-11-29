import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate'

export type VersionInfo = {
  id: string
  family: string
  design: string
  label: string
  created: number
  size: number
  sha256: string
}
export type VersionRecord = { info: VersionInfo; bytes: Uint8Array<ArrayBuffer> }

async function openDB() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('openpage-design-versions', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('index', { keyPath: 'id' })
      req.result.createObjectStore('files')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function query<T>(name: string, run: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDB()
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(name),
        req = run(tx.objectStore(name))
      tx.oncomplete = () => ok(req.result)
      tx.onabort = () => no(tx.error ?? Error('Version read failed'))
    })
  } finally {
    db.close()
  }
}
export async function listVersions() {
  return (await query<VersionInfo[]>('index', (s) => s.getAll())).sort(
    (a, b) => b.created - a.created || b.id.localeCompare(a.id)
  )
}
export async function readVersion(id: string) {
  const bytes = await query<Uint8Array<ArrayBuffer> | undefined>('files', (s) => s.get(id))
  if (!bytes) throw Error('Version file is missing.')
  return bytes
}
async function digest(bytes: Uint8Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('')
}
export async function makeVersion(
  family: string,
  design: string,
  label: string,
  file: Uint8Array
): Promise<VersionRecord> {
  const bytes = Uint8Array.from(file)
  return {
    bytes,
    info: {
      id: crypto.randomUUID(),
      family,
      design: design.slice(0, 512),
      label: label.trim().slice(0, 160),
      created: Date.now(),
      size: bytes.length,
      sha256: await digest(bytes)
    }
  }
}
export async function putVersions(records: VersionRecord[]) {
  const db = await openDB()
  try {
    return await new Promise<number>((ok, no) => {
      const tx = db.transaction(['index', 'files'], 'readwrite'),
        index = tx.objectStore('index'),
        files = tx.objectStore('files')
      let count = 0,
        failure: Error | undefined
      tx.oncomplete = () => ok(count)
      tx.onabort = () => no(failure ?? tx.error ?? Error('Could not save versions.'))
      for (const { info, bytes } of records) {
        const req = index.get(info.id)
        req.onsuccess = () => {
          const old = req.result as VersionInfo | undefined
          if (old) {
            if (
              old.family !== info.family ||
              old.sha256 !== info.sha256 ||
              old.design !== info.design ||
              old.label !== info.label ||
              old.created !== info.created
            ) {
              failure = Error('A different version already has this ID.')
              tx.abort()
            }
            return
          }
          index.add(info)
          files.add(bytes, info.id)
          count++
        }
      }
    })
  } finally {
    db.close()
  }
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const maxBytes = 128 * 1024 * 1024,
  maxVersions = 500
export async function exportHistory(versions: VersionInfo[]) {
  if (
    !versions.length ||
    versions.length > maxVersions ||
    versions.reduce((sum, v) => sum + v.size, 0) > maxBytes
  )
    throw Error('History bundle must contain 1–500 versions and fit within 128 MiB.')
  const files: Record<string, Uint8Array> = {
    'versions.json': strToU8(JSON.stringify({ format: 'openpage-versions', version: 1, versions }))
  }
  for (const v of versions) files['files/' + v.id + '.fig'] = await readVersion(v.id)
  return zipSync(files, { level: 0 })
}
export async function decodeHistory(input: Uint8Array) {
  if (input.length > maxBytes + 1024 * 1024) throw Error('History bundle exceeds 128 MiB.')
  let size = 0
  const files = unzipSync(input, {
    filter: (f) => {
      const wanted = f.name === 'versions.json' || /^files\/[a-f0-9-]+\.fig$/i.test(f.name)
      if (wanted) {
        size += f.originalSize
        if (size > maxBytes + 1024 * 1024 || (f.name === 'versions.json' && f.originalSize > 1024 * 1024))
          throw Error('History bundle exceeds its size limit.')
      }
      return wanted
    }
  })
  if (!files['versions.json'])
    throw Error('Choose an OpenPage version history ZIP containing versions.json.')
  const m = JSON.parse(strFromU8(files['versions.json']))
  if (
    m?.format !== 'openpage-versions' ||
    m.version !== 1 ||
    !Array.isArray(m.versions) ||
    !m.versions.length ||
    m.versions.length > maxVersions
  )
    throw Error('Invalid OpenPage version history.')
  const records: VersionRecord[] = [],
    ids = new Set<string>()
  for (const v of m.versions) {
    if (
      !v ||
      typeof v.id !== 'string' ||
      !uuid.test(v.id) ||
      typeof v.family !== 'string' ||
      !uuid.test(v.family) ||
      ids.has(v.id) ||
      typeof v.design !== 'string' ||
      v.design.length > 512 ||
      typeof v.label !== 'string' ||
      !v.label.trim() ||
      v.label.length > 160 ||
      !Number.isSafeInteger(v.created) ||
      v.created < 0 ||
      v.created > 8640000000000000
    )
      throw Error('Invalid version details.')
    ids.add(v.id)
    const bytes = files['files/' + v.id + '.fig']
    if (!bytes || !bytes.length || bytes.length !== v.size || (await digest(bytes)) !== v.sha256)
      throw Error('Version file failed its integrity check.')
    records.push({
      info: {
        id: v.id,
        family: v.family,
        design: v.design,
        label: v.label,
        created: v.created,
        size: v.size,
        sha256: v.sha256
      },
      bytes
    })
  }
  return records
}

export async function importHistory(input: Uint8Array) {
  return putVersions(await decodeHistory(input))
}

export async function removeVersion(id: string) {
  const db = await openDB()
  try {
    await new Promise<void>((ok, no) => {
      const tx = db.transaction(['index', 'files'], 'readwrite')
      tx.objectStore('index').delete(id)
      tx.objectStore('files').delete(id)
      tx.oncomplete = () => ok()
      tx.onabort = () => no(tx.error ?? Error('Could not remove version.'))
    })
  } finally {
    db.close()
  }
}

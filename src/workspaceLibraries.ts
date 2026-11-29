import { strFromU8, strToU8 } from 'fflate'
import { committed, existingDB, request } from './backupDatabase'

type Revision = { libraryId: string; revisionId: string; revision: { manifest: { libraryId: string; revisionId: string }; graph: { nodes: unknown[] } } }
type Libraries = { revisions: Revision[]; heads: [string, { latestRevisionId: string }][] }
const databaseName = 'open-pencil-libraries'
function encode(value: unknown) {
  return JSON.stringify(value, (_key, item) => item instanceof Uint8Array
    ? { $openpageBytes: btoa(strFromU8(item, true)) } : item)
}
export async function exportLibraries() {
  const db = await existingDB(databaseName)
  if (!db) return
  try {
    if (db.version !== 2) throw Error('Unsupported component library database version.')
    const tx = db.transaction(['revisions', 'latest'])
    const [revisions, keys, heads] = await Promise.all([request(tx.objectStore('revisions').getAll()),
      request(tx.objectStore('latest').getAllKeys()), request(tx.objectStore('latest').getAll())])
    if (revisions.length) return strToU8(encode({ revisions, heads: keys.map((key, i) => [key, heads[i]]) }))
  } finally { db.close() }
}
export function parseLibraries(bytes: Uint8Array): Libraries {
  const data = JSON.parse(strFromU8(bytes), (_key, item) => {
    if (item && typeof item === 'object' && Object.keys(item).length === 1 && typeof item.$openpageBytes === 'string')
      return strToU8(atob(item.$openpageBytes), true)
    return item
  }) as Libraries
  if (!Array.isArray(data?.revisions) || !Array.isArray(data.heads)) throw Error('Invalid library archive.')
  const revisions = new Set<string>()
  for (const row of data.revisions) {
    const key = JSON.stringify([row?.libraryId, row?.revisionId])
    if (!row || typeof row.libraryId !== 'string' || typeof row.revisionId !== 'string' ||
      row.revision?.manifest?.libraryId !== row.libraryId || row.revision.manifest.revisionId !== row.revisionId ||
      !Array.isArray(row.revision.graph?.nodes) || revisions.has(key)) throw Error('Invalid library revision.')
    revisions.add(key)
  }
  const heads = new Set<string>()
  for (const [key, head] of data.heads) {
    if (!revisions.has(JSON.stringify([key, head?.latestRevisionId])) || heads.has(key)) throw Error('Invalid library head.')
    heads.add(key)
  }
  return data
}
export async function restoreLibraries(data: Libraries) {
  const opening = indexedDB.open(databaseName, 2)
  opening.onupgradeneeded = event => {
    if (event.oldVersion !== 0) { opening.transaction!.abort(); return }
    const revisions = opening.result.createObjectStore('revisions', {keyPath:['libraryId','revisionId']})
    revisions.createIndex('by-library','libraryId')
    opening.result.createObjectStore('latest')
  }
  const db = await request(opening)
  try {
    const tx = db.transaction(['revisions','latest'], 'readwrite')
    const done = committed(tx)
    const revisions = tx.objectStore('revisions'), heads = tx.objectStore('latest')
    for (const row of data.revisions) {
      const q = revisions.get([row.libraryId,row.revisionId])
      q.onsuccess = () => {
        if (!q.result) revisions.add(row)
        else if (encode(q.result) !== encode(row)) tx.abort()
      }
    }
    for (const [key, head] of data.heads) {
      const q = heads.getKey(key)
      q.onsuccess = () => { if (q.result === undefined) heads.add(head,key) }
    }
    await done
  } finally { db.close() }
}

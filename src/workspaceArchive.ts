import { strFromU8, strToU8, zipSync } from 'fflate'
import { exportArchive, importArchive } from './archives'
import { localDesigns } from './backupDatabase'
import { type Bundle, limits } from './model'
import { insertRestoredProjects, listProjects, loadProject, openStorage } from './storage'
import { readZip } from './zip'
import { decodeHistory, listVersions, putVersions, readVersion, type VersionRecord } from '../studio/versionStore'
import { exportLibraries, parseLibraries, restoreLibraries } from './workspaceLibraries'

export const workspaceLimit = 256 * 1024 * 1024
const historyLimit = 128 * 1024 * 1024
type Part = { path: string; sha256: string }
export async function checksum(bytes: Uint8Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('')
}
function uuid(hash: string) {
  return [hash.slice(0,8), hash.slice(8,12), hash.slice(12,16), hash.slice(16,20), hash.slice(20,32)].join('-')
}
function entryLimit(path: string) {
  if (path === 'workspace.json') return 1024 * 1024
  if (path === 'history.zip') return historyLimit + 1024 * 1024
  if (path === 'libraries.json') return historyLimit
  return /^sites\/[0-9]+\.zip$/.test(path) ? limits.archiveBytes : -1
}
const zipOptions = { level: 0 as const, mtime: new Date(1980, 0, 1) }

async function nativeHistory() {
  const records: VersionRecord[] = []
  let size = 0
  function append(record: VersionRecord) {
    size += record.bytes.length
    if (size > historyLimit || records.length >= 500) throw Error('Design history exceeds 500 documents or 128 MiB.')
    records.push(record)
  }
  const capturedIds = new Set<string>()
  for (const info of await listVersions()) {
    const bytes = await readVersion(info.id)
    if (await checksum(bytes) !== info.sha256) throw Error('Damaged design version: ' + info.design)
    append({ info, bytes })
    capturedIds.add(info.id)
  }
  for (const { bytes, id, name, updated } of await localDesigns()) {
    const sha256 = await checksum(bytes)
    const versionId = uuid(await checksum(strToU8(id + '/' + sha256 + '/' + updated)))
    if (capturedIds.has(versionId)) continue
    const family = uuid(await checksum(strToU8(id)))
    append({ bytes, info: { id: versionId,
      family, design: name.slice(0, 512), label: 'Workspace backup', created: updated, size: bytes.length, sha256 } })
    capturedIds.add(versionId)
  }
  if (!records.length) return
  const files: Record<string, Uint8Array> = {
    'versions.json': strToU8(JSON.stringify({ format: 'openpage-versions', version: 1, versions: records.map(r => r.info) })),
  }
  for (const r of records) files['files/' + r.info.id + '.fig'] = r.bytes
  return zipSync(files, zipOptions)
}

export async function createWorkspaceArchive() {
  const files: Record<string, Uint8Array<ArrayBuffer>> = {}
  const parts: Part[] = []
  let total = 0
  async function add(path: string, bytes: Uint8Array<ArrayBuffer>) {
    total += bytes.length
    if (total > workspaceLimit || parts.length >= 4094 || bytes.length > entryLimit(path)) throw Error('Workspace backup exceeds its size limit.')
    files[path] = bytes
    parts.push({ path, sha256: await checksum(bytes) })
  }
  const db = await openStorage()
  try {
    const projects = (await listProjects(db)).sort((a,b) => a.id.localeCompare(b.id))
    for (const project of projects) {
      const bundle = await loadProject(db, project.id)
      if (!bundle) throw Error('A project changed during backup. Please retry.')
      await add('sites/' + parts.length + '.zip', await exportArchive(bundle, 'editable'))
    }
  } finally { db.close() }
  const history = await nativeHistory()
  if (history) await add('history.zip', history)
  const libraries = await exportLibraries()
  if (libraries) await add('libraries.json', libraries)
  files['workspace.json'] = strToU8(JSON.stringify({ format: 'openpage-workspace', version: 1, parts }))
  const bytes = zipSync(files, zipOptions)
  if (bytes.length > workspaceLimit) throw Error('Workspace backup exceeds 256 MiB.')
  return { bytes, fingerprint: await checksum(files['workspace.json']), count: parts.length }
}

export async function unpackWorkspace(blob: Blob) {
  if (blob.size > workspaceLimit) throw Error('Workspace backup exceeds 256 MiB.')
  const archive = readZip(new Uint8Array(await blob.arrayBuffer()), { maxBytes: workspaceLimit, entries: 4096, entryLimit })
  const manifest = JSON.parse(strFromU8(archive.extract('workspace.json')))
  if (manifest.format !== 'openpage-workspace' || manifest.version !== 1 || !Array.isArray(manifest.parts) ||
      manifest.parts.length !== archive.paths.size - 1) throw Error('Invalid workspace manifest.')
  const seen = new Set(['workspace.json']), ids = new Set<string>()
  const sites: { bundle: Bundle; hash: string }[] = []
  let versions: VersionRecord[] = [], libraries: ReturnType<typeof parseLibraries> | undefined
  let expanded = 0
  for (const part of manifest.parts) {
    if (!part || seen.has(part.path) || !archive.paths.has(part.path)) throw Error('Invalid workspace entry.')
    seen.add(part.path)
    const bytes = archive.extract(part.path)
    if (await checksum(bytes) !== part.sha256) throw Error('SHA-256 mismatch: ' + part.path)
    if (part.path === 'history.zip') versions = await decodeHistory(bytes)
    else if (part.path === 'libraries.json') libraries = parseLibraries(bytes)
    else {
      const bundle = await importArchive(new Blob([bytes]), 'site.zip')
      if (ids.has(bundle.project.id)) throw Error('Duplicate project ID.')
      ids.add(bundle.project.id)
      expanded += [...bundle.files.values()].reduce((sum, file) => sum + file.size, 0)
      if (expanded > workspaceLimit) throw Error('Expanded images exceed workspace limit.')
      sites.push({ bundle, hash: part.sha256 })
    }
  }
  return { sites, versions, libraries }
}

export async function restoreWorkspace(blob: Blob) {
  const { sites, versions, libraries } = await unpackWorkspace(blob)
  const db = await openStorage()
  const insert: Bundle[] = []
  try {
    for (const { bundle, hash } of sites) {
      const local = await loadProject(db, bundle.project.id)
      if (local) {
        if (await checksum(await exportArchive(local, 'editable')) === hash) continue
        bundle.project = { ...bundle.project, id: 'restored-' + hash.slice(0,32),
          name: Array.from(bundle.project.name).slice(0,140).join('') + ' (restored)' }
        const copy = await loadProject(db, bundle.project.id)
        if (copy) {
          if (await checksum(await exportArchive(copy, 'editable')) === await checksum(await exportArchive(bundle, 'editable'))) continue
          throw Error('A restored copy has newer edits. Your saved projects are intact.')
        }
      }
      insert.push(bundle)
    }
    // Each database commits atomically. All operations are additive and retries skip matches.
    const addedVersions = await putVersions(versions)
    if (libraries) await restoreLibraries(libraries)
    await insertRestoredProjects(db, insert)
    return { sites: insert.length, versions: addedVersions }
  } finally { db.close() }
}

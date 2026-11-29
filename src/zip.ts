import { Inflate } from 'fflate'
import { limits } from './model.ts'

const instructionPaths = new Set(['DESIGN.md', 'AGENTS.md', 'FORMAT.md', 'project.schema.json'])
const allowedPath = /^(?:site\.json|styles\.css|[a-z][a-z0-9-]{0,63}\.html|assets\/(?:[a-z0-9][a-z0-9._-]{0,79}\.(?:jpe?g|png|webp|gif))?)$/
const decoder = new TextDecoder('utf-8', { fatal: true })

type Entry = { path: string; size: number; start: number; end: number; method: number; checksum: number; local: number }

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const value of bytes) crc = crcTable[(crc ^ value) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

type ZipPolicy = { maxBytes: number; entries: number; entryLimit: (name: string) => number }
const siteLimits: ZipPolicy = {
  maxBytes: limits.archiveBytes, entries: limits.assets + limits.pages + 3 + instructionPaths.size,
  entryLimit(path) {
    if (!allowedPath.test(path) && !instructionPaths.has(path)) return -1
    return path === 'site.json' ? limits.jsonBytes : instructionPaths.has(path) ? 256 * 1024 : limits.assetBytes
  },
}
export function readZip(bytes: Uint8Array, policy: ZipPolicy = siteLimits): { paths: Set<string>; extract: (path: string) => Uint8Array<ArrayBuffer> } {
  if (bytes.length > policy.maxBytes) throw new Error('ZIP archive exceeds its size limit.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (offset: number) => view.getUint16(offset, true)
  const u32 = (offset: number) => view.getUint32(offset, true)
  const fail = () => { throw new Error('Invalid or unsupported ZIP archive.') }
  let end = bytes.length - 22
  while (end >= 0 && end >= bytes.length - 65557) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break
    end--
  }
  if (end < 0 || end < bytes.length - 65557 || u16(end + 4) || u16(end + 6)) return fail() as never
  const count = u16(end + 10)
  const directoryStart = u32(end + 16)
  if (count !== u16(end + 8) || count > policy.entries || directoryStart + u32(end + 12) !== end) return fail() as never
  const entries = new Map<string, Entry>()
  let offset = directoryStart
  let expandedAssets = 0
  let expanded = 0
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) return fail() as never
    const flags = u16(offset + 8)
    const method = u16(offset + 10)
    const checksum = u32(offset + 16)
    const compressed = u32(offset + 20)
    const size = u32(offset + 24)
    const nameSize = u16(offset + 28)
    const next = offset + 46 + nameSize + u16(offset + 30) + u16(offset + 32)
    const local = u32(offset + 42)
    if (next > end || flags & ~0x080e || (method !== 0 && method !== 8) || u16(offset + 34)) return fail() as never
    const path = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameSize))
    const maxSize = policy.entryLimit(path)
    if (maxSize < 0) throw new Error('Unsupported ZIP entry “' + path.slice(0, 100) + '”.')
    if (entries.has(path)) throw new Error('Duplicate ZIP entry “' + path + '”.')
    expanded += size
    if (policy !== siteLimits && expanded > policy.maxBytes) throw new Error('Expanded workspace exceeds its size limit.')
    if (size > maxSize) throw new Error('ZIP entry “' + path + '” exceeds its size limit.')
    if (path.startsWith('assets/')) expandedAssets += size
    if (expandedAssets > limits.totalAssetBytes) throw new Error('ZIP images exceed the 32 MB project limit.')
    if (local + 30 > directoryStart || u32(local) !== 0x04034b50 || u16(local + 6) !== flags || u16(local + 8) !== method) return fail() as never
    const localNameSize = u16(local + 26)
    const start = local + 30 + localNameSize + u16(local + 28)
    const dataEnd = start + compressed
    if (dataEnd > directoryStart || decoder.decode(bytes.subarray(local + 30, local + 30 + localNameSize)) !== path) return fail() as never
    if (!(flags & 8) && (u32(local + 14) !== checksum || u32(local + 18) !== compressed || u32(local + 22) !== size)) return fail() as never
    entries.set(path, { path, size, start, end: dataEnd, method, checksum, local })
    offset = next
  }
  if (offset !== end) return fail() as never
  let last = 0
  for (const entry of [...entries.values()].sort((a, b) => a.local - b.local)) {
    if (entry.local < last) return fail() as never
    last = entry.end
  }
  return {
    paths: new Set(entries.keys()),
    extract(path) {
      const entry = entries.get(path)
      if (!entry) throw new Error('Missing archive file “' + path + '”.')
      const source = bytes.subarray(entry.start, entry.end)
      let output: Uint8Array<ArrayBuffer>
      if (entry.method === 0) {
        if (source.length !== entry.size) throw new Error('Invalid ZIP size for “' + path + '”.')
        output = new Uint8Array(source)
      } else {
        output = new Uint8Array(entry.size)
        let written = 0
        const inflater = new Inflate((chunk) => {
          if (written + chunk.length > output.length) throw new Error('ZIP entry “' + path + '” expands beyond its declared size.')
          output.set(chunk, written)
          written += chunk.length
        })
        for (let offset = 0; offset < source.length; offset += 4096) {
          inflater.push(source.subarray(offset, offset + 4096), offset + 4096 >= source.length)
        }
        if (written !== output.length) throw new Error('Invalid ZIP size for “' + path + '”.')
      }
      if (crc32(output) !== entry.checksum) throw new Error('Invalid ZIP checksum for “' + path + '”.')
      return output
    },
  }
}

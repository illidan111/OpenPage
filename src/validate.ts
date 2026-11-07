import Ajv, { type ErrorObject } from 'ajv'
import schema from '../public/project.schema.json' with { type: 'json' }
import { imageTypes, limits, referencedAssets, sectionInfo, type Asset, type Bundle, type Link, type MediaType, type Project, type Section } from './model.ts'

const validateSchema = new Ajv().compile<Project>(schema)
const sectionTypes = Object.keys(sectionInfo)

function explainSchemaError(error: ErrorObject): string {
  const path = error.instancePath.split('/').slice(1).map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~')).join('.')
  const key = error.params.additionalProperty ?? error.params.missingProperty
  const location = [path, key].filter(Boolean).join('.') || 'Project'
  return location + ' ' + (error.message ?? 'is invalid')
}

function relevantSchemaErrors(errors: ErrorObject[], input: unknown): ErrorObject[] {
  return errors.filter((error) => {
    const branch = /^#\/\$defs\/section\/oneOf\/(\d+)\//.exec(error.schemaPath)
    const definition = /^#\/\$defs\/([^/]+)\//.exec(error.schemaPath)?.[1]
    const section = /^\/pages\/(\d+)\/sections\/(\d+)/.exec(error.instancePath)
    if (!section) return true
    const type = (input as Project)?.pages?.[Number(section[1])]?.sections?.[Number(section[2])]?.type
    if (branch && sectionTypes.includes(type)) return sectionTypes[Number(branch[1])] === type
    if (definition && sectionTypes.includes(definition)) return definition === type
    return error.keyword !== 'oneOf' || !sectionTypes.includes(type)
  })
}

export function isSafeHref(value: string): boolean {
  if (/[\s<>"'\\\u0000-\u001f\u007f]|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return false
  if (/^#[a-z][a-z0-9-]{0,63}$/.test(value)) return true
  if (/^\.\/(?:[a-z][a-z0-9-]{0,63}\.html)?(?:#[a-z][a-z0-9-]{0,63})?$/.test(value)) return true
  if (/^mailto:[^@?]+@[^@?.]+(?:\.[^@?.]+)+$/i.test(value)) return true
  if (/^tel:\+?[0-9][0-9.()-]*$/i.test(value)) return true
  if (!/^https?:\/\//i.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname && !url.username && !url.password)
  } catch {
    return false
  }
}

function linksIn(section: Section): [string, Link][] {
  switch (section.type) {
    case 'nav':
    case 'contact':
      return (section.content.links ?? []).map((link, index) => ['links.' + index, link])
    case 'hero': {
      const { primary, secondary } = section.content
      return [...(primary ? [['primary', primary] as const] : []), ...(secondary ? [['secondary', secondary] as const] : [])].map(([key, link]) => [key, link])
    }
    case 'pricing':
      return section.content.items.flatMap((item, index) => item.action ? [['items.' + index + '.action', item.action]] : [])
    default:
      return []
  }
}

function register(set: Set<string>, value: string, label: string): void {
  if (set.has(value)) throw new Error('Duplicate ' + label + ' “' + value + '”.')
  set.add(value)
}

export function projectFrom(input: unknown): Project {
  if (typeof input === 'object' && input !== null && 'version' in input && input.version !== 1) {
    throw new Error('Unsupported project version. This editor opens version 1 projects.')
  }
  const pages = (input as Partial<Project> | null)?.pages
  if (Array.isArray(pages)) {
    if (pages.length > limits.pages) throw new Error('A project can contain up to 8 pages.')
    for (const [index, page] of pages.entries()) {
      if (Array.isArray(page?.sections) && page.sections.length > limits.sections) {
        throw new Error('Page ' + (index + 1) + ' can contain up to 60 sections.')
      }
    }
  }
  if (!validateSchema(input)) {
    const errors = relevantSchemaErrors(validateSchema.errors ?? [], input).slice(0, 5).map(explainSchemaError)
    throw new Error('Invalid site.json. ' + errors.join('. ') + '.')
  }
  if (input.pages[0].slug !== 'index') throw new Error('The first page must use the slug “index”.')
  if (!input.name.trim()) throw new Error('The project name must contain text.')
  const pageIds = new Set<string>()
  const slugs = new Set<string>()
  const sectionIds = new Set<string>()
  const assetIds = new Set<string>()
  const assetPaths = new Set<string>()
  for (const page of input.pages) {
    register(pageIds, page.id, 'page ID')
    register(slugs, page.slug, 'page slug')
    if (!page.title.trim()) throw new Error('Page “' + page.slug + '” must have a title.')
    for (const section of page.sections) {
      register(sectionIds, section.id, 'section ID')
      for (const [field, link] of linksIn(section)) {
        if (!isSafeHref(link.href)) throw new Error('Unsupported link in section “' + section.id + '”, field ' + field + '.href.')
      }
    }
  }
  for (const asset of input.assets) {
    register(assetIds, asset.id, 'asset ID')
    register(assetPaths, asset.file, 'asset path')
    const extension = asset.file.split('.').at(-1)
    if (extension !== imageTypes[asset.mediaType] && !(asset.mediaType === 'image/jpeg' && extension === 'jpeg')) {
      throw new Error('Image extension does not match mediaType for “' + asset.file + '”.')
    }
  }
  for (const id of referencedAssets(input)) {
    if (!assetIds.has(id)) throw new Error('Missing image asset “' + id + '”.')
  }
  return input
}

export function parseProject(bytes: Uint8Array): Project {
  if (bytes.byteLength > limits.jsonBytes) throw new Error('site.json exceeds 1 MB.')
  let input: unknown
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('site.json must contain valid UTF-8 JSON.')
  }
  return projectFrom(input)
}

export function serializeProject(project: Project): string {
  const json = JSON.stringify(project, null, 2) + '\n'
  if (new TextEncoder().encode(json).byteLength > limits.jsonBytes) throw new Error('The project exceeds the 1 MB site.json limit.')
  return json
}

export function identifyImage(bytes: Uint8Array): MediaType | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)) return 'image/png'
  const header = new TextDecoder().decode(bytes.subarray(0, 12))
  if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'image/gif'
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp'
  return undefined
}

function dimensions(bytes: Uint8Array, type: MediaType): [number, number] | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const fourCC = (offset: number) => new TextDecoder().decode(bytes.subarray(offset, offset + 4))
  if (type === 'image/png' && bytes.length >= 24 && fourCC(12) === 'IHDR') return [view.getUint32(16), view.getUint32(20)]
  if (type === 'image/gif' && bytes.length >= 10) return [view.getUint16(6, true), view.getUint16(8, true)]
  if (type === 'image/webp' && bytes.length >= 30) {
    if (fourCC(12) === 'VP8X') {
      const uint24 = (offset: number) => bytes[offset] + bytes[offset + 1] * 256 + bytes[offset + 2] * 65536
      return [1 + uint24(24), 1 + uint24(27)]
    }
    if (fourCC(12) === 'VP8L' && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true)
      return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)]
    }
    if (fourCC(12) === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff]
    }
  }
  if (type === 'image/jpeg') {
    let offset = 2
    while (offset + 4 <= bytes.length && bytes[offset++] === 0xff) {
      while (bytes[offset] === 0xff) offset++
      const marker = bytes[offset++]
      if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) break
      const length = view.getUint16(offset)
      if (length < 2 || offset + length > bytes.length) break
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7) {
        return [view.getUint16(offset + 5), view.getUint16(offset + 3)]
      }
      offset += length
    }
  }
  return undefined
}

export async function checkAsset(blob: Blob, asset: Asset, decode = false): Promise<void> {
  if (!blob.size || blob.size > limits.assetBytes) throw new Error('Image “' + asset.file + '” must be between 1 byte and 8 MB.')
  const type = identifyImage(new Uint8Array(await blob.slice(0, 12).arrayBuffer()))
  if (type !== asset.mediaType) throw new Error('Image data does not match mediaType for “' + asset.file + '”.')
  const size = dimensions(new Uint8Array(await blob.slice(0, type === 'image/jpeg' ? 1024 * 1024 : 30).arrayBuffer()), type)
  if (!size || size.some((value) => !value)) throw new Error('Could not read image dimensions for “' + asset.file + '”.')
  if (size.some((value) => value > 4096) || size[0] * size[1] > 16_000_000) {
    throw new Error('Image “' + asset.file + '” exceeds 4096 pixels per side or 16 megapixels.')
  }
  if (decode && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob)
      bitmap.close()
    } catch {
      throw new Error('Could not decode image “' + asset.file + '”.')
    }
  }
}

export async function checkBundle(bundle: Bundle, decode = false): Promise<Bundle> {
  projectFrom(bundle.project)
  serializeProject(bundle.project)
  let bytes = 0
  for (const asset of bundle.project.assets) {
    const blob = bundle.files.get(asset.id)
    if (!blob) throw new Error('Missing archive file “' + asset.file + '”.')
    bytes += blob.size
    if (bytes > limits.totalAssetBytes) throw new Error('Images exceed the 32 MB project limit.')
    await checkAsset(blob, asset, decode)
  }
  return bundle
}

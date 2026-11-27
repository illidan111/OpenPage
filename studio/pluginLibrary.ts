import { unzipSync, strFromU8 } from 'fflate'
export type Plugin = {
  id: string
  name: string
  code: string
  html: string
  pages: Record<string, string>
  commands: { name: string; command: string }[]
}
const maxFile = 4 * 1024 * 1024,
  maxTotal = 12 * 1024 * 1024
export function readPlugin(files: Map<string, string>): Plugin {
  const manifests = [...files.keys()].filter(
    (p) =>
      /(^|\/)manifest\.json$/.test(p) &&
      !p.split('/').some((x) => ['node_modules', '__MACOSX', '.git'].includes(x))
  )
  if (manifests.length !== 1) throw Error('Select one plugin folder or ZIP containing manifest.json.')
  const path = manifests[0],
    root = path.slice(0, -'manifest.json'.length)
  const m = JSON.parse(files.get(path)!)
  if (
    m.api !== '1.0.0' ||
    typeof m.name !== 'string' ||
    !m.name.trim() ||
    (m.editorType && !m.editorType.includes('figma'))
  )
    throw Error('A Figma Design plugin with API version 1.0.0 is required.')
  if (m.permissions?.length || m.enablePrivatePluginApi || m.parameters?.length || m.containsWidget)
    throw Error('This plugin requires unsupported permissions, parameters or a widget runtime.')
  if (m.networkAccess?.allowedDomains?.some((d: string) => d !== 'none'))
    throw Error('This plugin requires network access. The local runtime supports offline plugins.')
  function file(name: unknown) {
    if (
      typeof name !== 'string' ||
      /[:\\]/.test(name) ||
      name.startsWith('/') ||
      name.split('/').includes('..')
    )
      throw Error('Invalid plugin file path.')
    const data = files.get(root + name.replace(/^\.\//, ''))
    if (data === undefined) throw Error('Missing compiled plugin file: ' + name)
    return data
  }
  function menu(items: any[], prefix = '', depth = 0): Plugin['commands'] {
    if (!Array.isArray(items) || depth > 8 || items.some((i) => i.parameters?.length))
      throw Error('Unsupported plugin menu or command parameters.')
    return items.flatMap((i) =>
      i.menu
        ? menu(i.menu, prefix + i.name + ' / ', depth + 1)
        : typeof i.command === 'string' && typeof i.name === 'string'
          ? [{ name: prefix + i.name, command: i.command }]
          : []
    )
  }
  const pages: Record<string, string> = Object.create(null)
  if (m.ui && typeof m.ui === 'object')
    for (const [id, name] of Object.entries(m.ui)) pages[id] = file(name)
  const id = String(m.id ?? m.name)
  if (
    !id ||
    id.length > 160 ||
    ['openpage-studio', 'openpencil'].includes(id) ||
    id.startsWith('openpage.')
  )
    throw Error('Invalid or reserved plugin ID.')
  return {
    id,
    name: m.name.slice(0, 120),
    code: file(m.main),
    html: typeof m.ui === 'string' ? file(m.ui) : '',
    pages,
    commands: menu(m.menu ?? [])
  }
}
export async function importPackage(input: File[]) {
  const files = new Map<string, string>()
  let size = 0
  const wanted = (n: string) =>
    /\.(?:m?js|json|html?)$/i.test(n) && !/(^|\/)(?:node_modules|\.git|__MACOSX)\//.test(n)
  function include(n: string, s: number) {
    if (!wanted(n)) return false
    size += s
    if (s > maxFile || size > maxTotal) throw Error('Plugin exceeds the local package size limit.')
    return true
  }
  if (input.length === 1 && /\.zip$/i.test(input[0].name)) {
    if (input[0].size > maxTotal) throw Error('Plugin ZIP is too large.')
    const data = unzipSync(new Uint8Array(await input[0].arrayBuffer()), {
      filter: (f) => include(f.name, f.originalSize)
    })
    for (const [name, bytes] of Object.entries(data)) files.set(name, strFromU8(bytes))
  } else {
    for (const f of input) {
      const name = f.webkitRelativePath || f.name
      if (include(name, f.size)) files.set(name, await f.text())
    }
  }
  return readPlugin(files)
}
export async function library<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('openpage-plugin-library', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('plugins', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction('plugins', mode),
        r = fn(tx.objectStore('plugins'))
      tx.oncomplete = () => ok(r.result)
      tx.onabort = () => no(tx.error ?? Error('Plugin storage failed'))
    })
  } finally {
    db.close()
  }
}

import { makeFigmaFromStore } from '@/app/automation/bridge/figma-factory'
import type { EditorStore } from '@/app/editor/session'
import type { Plugin } from './pluginLibrary'

const keys = (s: string) => new Set(s.split(/\s+/))
const top = keys(
  'root currentPage viewport createRectangle createEllipse createPolygon createStar createLine createFrame createText createVector createComponent createComponentFromNode createPage createSection createNodeFromSvg createImage getNodeById getNodeByIdAsync loadAllPagesAsync loadFontAsync listAvailableFontsAsync getImageByHash group ungroup flatten union subtract intersect exclude combineAsVariants base64Encode base64Decode'
)
const props = keys(
  'id type name parent children selection removed visible locked opacity x y rotation width height fills strokes strokeWeight strokeAlign strokeCap strokeJoin dashPattern effects blendMode cornerRadius topLeftRadius topRightRadius bottomLeftRadius bottomRightRadius clipsContent constraints relativeTransform absoluteTransform absoluteBoundingBox layoutMode primaryAxisSizingMode counterAxisSizingMode primaryAxisAlignItems counterAxisAlignItems itemSpacing paddingLeft paddingRight paddingTop paddingBottom layoutAlign layoutGrow layoutPositioning layoutSizingHorizontal layoutSizingVertical characters fontName fontSize textAlignHorizontal textAlignVertical textAutoResize letterSpacing lineHeight textCase textDecoration vectorPaths vectorNetwork componentProperties mainComponent expanded backgrounds'
)
const mutable = keys(
  'name selection visible locked opacity x y rotation fills strokes strokeWeight strokeAlign strokeCap strokeJoin dashPattern effects blendMode cornerRadius topLeftRadius topRightRadius bottomLeftRadius bottomRightRadius clipsContent constraints relativeTransform layoutMode primaryAxisSizingMode counterAxisSizingMode primaryAxisAlignItems counterAxisAlignItems itemSpacing paddingLeft paddingRight paddingTop paddingBottom layoutAlign layoutGrow layoutPositioning layoutSizingHorizontal layoutSizingVertical characters fontName fontSize textAlignHorizontal textAlignVertical textAutoResize letterSpacing lineHeight textCase textDecoration vectorPaths vectorNetwork expanded backgrounds'
)
const methods = keys(
  'resize resizeWithoutConstraints rescale appendChild insertChild clone remove createInstance detachInstance swapComponent setProperties getMainComponentAsync getRangeFontName setRangeFontName setRangeFontSize getRangeFontSize setRangeFills getRangeFills exportAsync getCSSAsync getPluginData setPluginData getPluginDataKeys'
)
const viewport = keys('center zoom bounds scrollAndZoomIntoView')
type Obj = Record<string, any>
export type PluginUI = {
  show: (html: string, opts: Obj) => void
  post: (msg: unknown) => void
  resize: (w: number, h: number) => void
  visible: (v: boolean) => void
  hide: () => void
  notify: (s: string) => void
  close: (s?: string) => void
}
export function makeBridge(
  store: EditorStore,
  plugin: Plugin,
  callbacks: PluginUI,
  signal: AbortSignal,
  resume: (job: number, result: Obj) => void
) {
  const api = makeFigmaFromStore(store, store.state.currentPageId, signal)
  const objects: any[] = [api, api.viewport]
  const refs = new WeakMap<object, number>([
    [api, 0],
    [api.viewport, 1]
  ])
  const base = 'openpage-plugin-data:' + encodeURIComponent(plugin.id) + ':'
  let sequence = 0
  function pack(v: any): Obj {
    if (v && typeof v.then === 'function') {
      const pending = ++sequence
      Promise.resolve(v).then(
        (result) => {
          if (!signal.aborted) resume(pending, pack(result))
        },
        (e) => {
          if (!signal.aborted) resume(pending, { error: String(e) })
        }
      )
      return { pending }
    }
    if (typeof v === 'symbol') return { mixed: true }
    if (v instanceof Uint8Array) return { bytes: Array.from(v) }
    if (Array.isArray(v)) return { list: v.map(pack) }
    if (
      v &&
      typeof v === 'object' &&
      (refs.has(v) || (typeof v.id === 'string' && typeof v.type === 'string' && store.graph.getNode(v.id)))
    ) {
      if (!refs.has(v)) {
        refs.set(v, objects.length)
        objects.push(v)
      }
      return { ref: refs.get(v) }
    }
    return { v }
  }
  function unpack(p: Obj): any {
    if ('ref' in p) {
      if (!Number.isSafeInteger(p.ref) || !objects[p.ref]) throw Error('Unknown object')
      return objects[p.ref]
    }
    if ('bytes' in p) return Uint8Array.from(p.bytes)
    if ('list' in p) return p.list.map(unpack)
    if ('map' in p) return Object.fromEntries(p.map.map(([k, v]: [string, Obj]) => [k, unpack(v)]))
    return p.v
  }
  return (input: string) => {
    signal.throwIfAborted()
    if (input.length > 6_000_000) throw Error('Plugin message too large')
    const [id, op, key, params] = JSON.parse(input)
    if (!Number.isSafeInteger(id) || id < 0 || id >= objects.length || typeof key !== 'string')
      throw Error('Unknown plugin object')
    const target = objects[id],
      args = params.map(unpack)
    if (op === 'host' && id === 0) {
      switch (key) {
        case 'close':
          callbacks.close(args[0])
          break
        case 'notify':
          callbacks.notify(String(args[0]))
          break
        case 'showUI':
          callbacks.show(String(args[0]), args[1] ?? {})
          break
        case 'uiPost':
          callbacks.post(args[0])
          break
        case 'uiResize':
          callbacks.resize(args[0], args[1])
          break
        case 'uiVisible':
          callbacks.visible(Boolean(args[0]))
          break
        case 'uiClose':
          callbacks.hide()
          break
        default:
          throw Error('Unknown plugin action')
      }
      return {}
    }
    if (op === 'storage' && id === 0) {
      const path = base + String(args[0])
      switch (key) {
        case 'getAsync':
          return pack(
            localStorage.getItem(path) === null ? undefined : JSON.parse(localStorage.getItem(path)!)
          )
        case 'setAsync':
          localStorage.setItem(path, JSON.stringify(args[1]))
          return {}
        case 'deleteAsync':
          localStorage.removeItem(path)
          return {}
        case 'keysAsync':
          return pack(
            Object.keys(localStorage)
              .filter((k) => k.startsWith(base))
              .map((k) => k.slice(base.length))
          )
      }
      throw Error('Unknown storage method')
    }
    const allowed = id === 0 ? top : id === 1 ? viewport : props
    if (!allowed.has(key) && !(id > 1 && methods.has(key))) {
      if (op === 'get') return {}
      throw Error('Unsupported Figma API member: ' + key)
    }
    if (op === 'get' && id === 0 && key === 'viewport') return { ref: 1 }
    if (op === 'get') return typeof target[key] === 'function' ? { method: true } : pack(target[key])
    if (op === 'set') {
      if (!(id === 1 ? ['zoom', 'center'].includes(key) : id > 1 && mutable.has(key)))
        throw Error('Read-only property: ' + key)
      if (key === 'selection' && target.type !== 'PAGE') throw Error('Select layers on a page')
      target[key] = args[0]
      if (key === 'selection') store.select(api.currentPage.selection.map((n) => n.id))
      return {}
    }
    if (op !== 'call' || typeof target[key] !== 'function') throw Error('Unsupported method: ' + key)
    if (id > 1 && ['getPluginData', 'setPluginData', 'getPluginDataKeys'].includes(key)) {
      const node = store.graph.getNode(target.id)!
      const mine = node.pluginData.filter((e) => e.pluginId === plugin.id)
      if (key === 'getPluginDataKeys') return pack(mine.map((e) => e.key))
      if (key === 'getPluginData') return pack(mine.find((e) => e.key === args[0])?.value ?? '')
      const [k, v] = args
      if (typeof k !== 'string' || typeof v !== 'string') throw Error('Expected plugin data strings')
      const entries = node.pluginData.filter((e) => e.pluginId !== plugin.id || e.key !== k)
      if (v) entries.push({ pluginId: plugin.id, key: k, value: v })
      store.graph.updateNode(node.id, { pluginData: entries })
      return {}
    }
    return pack(target[key](...args))
  }
}

import type { SceneNode, SceneGraph } from '@open-pencil/scene-graph'
import { cloneSceneGraphForFigExport } from '#core/kiwi/fig/parse/transfer'
import { headlessRenderNodes } from '@open-pencil/core/io/formats/raster'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const numbers = [
  'width',
  'height',
  'opacity',
  'cornerRadius',
  'topLeftRadius',
  'topRightRadius',
  'bottomLeftRadius',
  'bottomRightRadius',
  'fontSize',
  'strokeWeight'
] as const

// Build a presentation scene. Only its copied nodes are changed; the editor and its undo
// history can keep working, including when a collaborator changes the original document.
export function tweenScene(graph: SceneGraph, from: SceneNode, to: SceneNode) {
  const copy = cloneSceneGraphForFigExport(graph)
  const steps: ((progress: number) => void)[] = []
  function pair(a: SceneNode, b: SceneNode, root = false) {
    const node = copy.getNode(a.id)!
    const rotation = ((b.rotation - a.rotation + 540) % 360) - 180
    steps.push((t) => {
      for (const key of numbers) node[key] = lerp(a[key], b[key], t)
      if (!root) {
        node.x = lerp(a.x, b.x, t)
        node.y = lerp(a.y, b.y, t)
      }
      node.rotation = a.rotation + rotation * t
      node.fills = a.fills.map((fill, i) => {
        const next = b.fills[i]
        if (fill.type !== 'SOLID' || next?.type !== 'SOLID') return t < 0.5 ? fill : (next ?? fill)
        const x = fill.color,
          y = next.color
        return {
          ...fill,
          opacity: lerp(fill.opacity, next.opacity, t),
          color: { r: lerp(x.r, y.r, t), g: lerp(x.g, y.g, t), b: lerp(x.b, y.b, t), a: lerp(x.a, y.a, t) }
        }
      })
      if (t >= 0.5 && a.fills.length !== b.fills.length) node.fills = b.fills
      if (a.type === 'TEXT') node.text = t < 0.5 ? a.text : b.text
    })
    const children = graph.getChildren(a.id).filter((n) => n.visible)
    const destinations = graph.getChildren(b.id).filter((n) => n.visible)
    const remaining = new Map<string, SceneNode[]>()
    const key = (n: SceneNode) => n.type + '\0' + n.name
    for (const child of children) {
      const k = key(child)
      if (!remaining.has(k)) remaining.set(k, [])
      remaining.get(k)!.push(child)
    }
    const matched = new Set<string>()
    const order: string[] = []
    for (const target of destinations) {
      const source = remaining.get(key(target))?.shift()
      if (source) {
        matched.add(source.id)
        order.push(source.id)
        pair(source, target)
      } else {
        const entering = copy.getNode(target.id)!
        entering.parentId = node.id
        order.push(entering.id)
        steps.push((t) => {
          entering.opacity = target.opacity * t
        })
      }
    }
    for (const [i, child] of children.entries()) {
      if (matched.has(child.id)) continue
      order.splice(Math.min(i, order.length), 0, child.id)
      const leaving = copy.getNode(child.id)!
      steps.push((t) => {
        leaving.opacity = child.opacity * (1 - t)
      })
    }
    node.childIds = order
  }
  pair(from, to, true)
  return {
    graph: copy,
    sample(t: number) {
      for (const apply of steps) apply(t)
      copy.clearAbsPosCache()
    }
  }
}

export async function motionFrames(
  graph: SceneGraph,
  page: string,
  from: SceneNode,
  to: SceneNode,
  duration: number,
  signal: AbortSignal
) {
  const tween = tweenScene(graph, from, to)
  const count = Math.max(3, Math.min(36, Math.ceil(duration / 35)))
  const scale = Math.min(1.5, 900 / Math.max(from.width, from.height, to.width, to.height, 1))
  const urls: string[] = []
  for (let i = 1; i < count; i++) {
    signal.throwIfAborted()
    tween.sample(i / count)
    const bytes = await headlessRenderNodes(tween.graph, page, [from.id], {
      scale,
      format: 'WEBP',
      quality: 86,
      useAbsoluteBounds: true
    })
    if (!bytes) throw new Error('Could not render the transition.')
    const reader = new FileReader()
    const data = await new Promise<string>((ok, no) => {
      reader.onload = () => ok(String(reader.result))
      reader.onerror = () => no(reader.error)
      reader.readAsDataURL(new Blob([bytes], { type: 'image/webp' }))
    })
    urls.push(data)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return urls
}

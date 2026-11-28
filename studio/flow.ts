import type { SceneGraph, SceneNode } from '@open-pencil/scene-graph'
import { getAxisAlignedWorldBounds } from '@open-pencil/scene-graph/coordinate'

import { importedTarget, linkMotion, clickAction, readOverlay } from './nativeNavigation'

const namespace = 'openpage-studio'
export function value(node: SceneNode, key: string) {
  return node.pluginData.find((entry) => entry.pluginId === namespace && entry.key === key)?.value
}
export function fields(node: SceneNode, key: string, next?: string) {
  const entries = node.pluginData.filter((entry) => entry.pluginId !== namespace || entry.key !== key)
  return next ? [...entries, { pluginId: namespace, key, value: next }] : entries
}
export function screens(graph: SceneGraph, pageId: string) {
  return graph
    .getChildren(pageId)
    .filter(
      (node) =>
        node.visible &&
        node.width > 0 &&
        node.height > 0 &&
        ['FRAME', 'COMPONENT', 'INSTANCE', 'GROUP'].includes(node.type)
    )
}
export function containingScreen(graph: SceneGraph, item: SceneNode | undefined, roots: SceneNode[]) {
  let node = item
  while (node) {
    if (roots.some((frame) => frame.id === node!.id)) return node
    node = node.parentId ? (graph.getNode(node.parentId) ?? undefined) : undefined
  }
}
export function destination(node: SceneNode, roots: SceneNode[]) {
  const stored = value(node, 'target')
  if (stored !== undefined) return roots.find((frame) => value(frame, 'screen') === stored)
  const guid = importedTarget(node.source.fig.rawNodeFields.prototypeInteractions)
  return guid ? roots.find((frame) => frame.source.id === guid || frame.id === guid) : undefined
}
export function action(node: SceneNode) {
  return clickAction(value(node, 'action'), node.source.fig.rawNodeFields.prototypeInteractions)
}
export function overlay(node: SceneNode, creating = false) {
  return readOverlay(value(node, 'overlay'), node.source.fig.rawNodeFields, creating)
}
export function transition(node: SceneNode) {
  return linkMotion(value(node, 'motion'), node.source.fig.rawNodeFields.prototypeInteractions)
}
export function hotspots(graph: SceneGraph, screen: SceneNode, roots: SceneNode[]) {
  const outer = getAxisAlignedWorldBounds(screen, graph)
  const links = []
  const pending = [screen]
  while (pending.length) {
    const node = pending.pop()!
    if (!node.visible) continue
    const target = destination(node, roots)
    const kind = action(node)
    if (target || kind === 'back' || kind === 'close') {
      const box = getAxisAlignedWorldBounds(node, graph)
      links.push({
        name: node.name,
        target: target?.id ?? '',
        action: kind,
        motion: transition(node),
        left: ((box.x - outer.x) / outer.width) * 100,
        top: ((box.y - outer.y) / outer.height) * 100,
        width: (box.width / outer.width) * 100,
        height: (box.height / outer.height) * 100
      })
    }
    pending.push(...graph.getChildren(node.id).reverse())
  }
  return links
}

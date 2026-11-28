import { occurrences, type TextMatch } from './findText'
export type SearchField = 'text' | 'name'
export type SearchScope = 'page' | 'selection' | 'document'
interface Layer {
  id: string; name: string; type: string; text: string; visible: boolean; locked: boolean; internalOnly: boolean
}
interface Tree {
  getChildren(id: string): Layer[]
}
export interface LayerHit {
  id: string; pageId: string; trail: string; name: string; value: string; locked: boolean; matches: TextMatch[]
}
export function findLayers(graph: Tree, pages: readonly Pick<Layer, 'id' | 'name' | 'internalOnly'>[],
  field: SearchField, pattern: RegExp | undefined, selection?: ReadonlySet<string>): LayerHit[] {
  if (!pattern || selection?.size === 0) return []
  const hits: LayerHit[] = []
  for (const page of pages) {
    if (page.internalOnly) continue
    const stack = graph.getChildren(page.id).slice().reverse().map(node => ({
      node, trail: page.name, locked: false, inScope: !selection
    }))
    while (stack.length) {
      const entry = stack.pop()!
      const { node, trail } = entry
      if (!node.visible || node.internalOnly) continue
      const locked = entry.locked || node.locked
      const inScope = entry.inScope || !!selection?.has(node.id)
      if (inScope && (field === 'name' || node.type === 'TEXT')) {
        const value = field === 'name' ? node.name : node.text
        const matches = occurrences(value, pattern)
        if (matches.length) hits.push({ id: node.id, pageId: page.id, trail, name: node.name, value, locked, matches })
      }
      const children = graph.getChildren(node.id)
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push({ node: children[i], trail: trail + ' / ' + node.name, locked, inScope })
      }
    }
  }
  return hits
}

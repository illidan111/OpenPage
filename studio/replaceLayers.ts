import type { EditorStore } from '@/app/editor/session'
import type { SceneNode } from '@open-pencil/scene-graph'
import { paragraphStylesAfterEdit } from '@open-pencil/scene-graph/text'
import { adjustRunsForDelete, getStyleAt, insertRunsWithStyle } from '@open-pencil/core/text'
import { substitute, type TextMatch } from './findText'
import type { LayerHit, SearchField } from './findLayers'

function editedText(
  node: SceneNode,
  matches: readonly TextMatch[],
  replacement: string
): Partial<SceneNode> {
  let { styleRuns, textParagraphs } = node
  const text = substitute(node.text, matches, replacement)
  const changesParagraphs =
    textParagraphs.length > 0 &&
    (replacement.includes('\n') ||
      matches.some(({ start, end }) => node.text.slice(start, end).includes('\n')))
  if (!changesParagraphs && !styleRuns.length) return { text, styleRuns, textParagraphs }
  let paragraphText = node.text
  // Work backwards so each source offset still refers to the original character.
  for (let i = matches.length - 1; i >= 0; i--) {
    const { start, end } = matches[i]
    const style = getStyleAt(styleRuns, start)
    styleRuns = adjustRunsForDelete(styleRuns, start, end - start)
    if (replacement.length) styleRuns = insertRunsWithStyle(styleRuns, start, replacement.length, style)
    if (changesParagraphs) {
      textParagraphs = paragraphStylesAfterEdit(textParagraphs, paragraphText, start, end, replacement)
      paragraphText = paragraphText.slice(0, start) + replacement + paragraphText.slice(end)
    }
  }
  return { text, styleRuns, textParagraphs }
}

export function replaceLayers(
  store: EditorStore,
  field: SearchField,
  hits: readonly LayerHit[],
  replacement: string,
  label: string
) {
  const updates: { id: string; changes: Partial<SceneNode> }[] = []
  let count = 0
  for (const hit of hits) {
    if (hit.locked) continue
    const node = store.graph.getNode(hit.id)
    if (!node || node[field] !== hit.value) return { status: 'stale' as const, count: 0 }
    // A collaborator can lock, move, hide, or delete an ancestor after the preview was drawn.
    let ancestor: SceneNode | undefined = node
    while (ancestor && ancestor.id !== hit.pageId) {
      if (ancestor.locked || !ancestor.visible || ancestor.internalOnly)
        return { status: 'stale' as const, count: 0 }
      ancestor = ancestor.parentId ? store.graph.getNode(ancestor.parentId) : undefined
    }
    if (!ancestor) return { status: 'stale' as const, count: 0 }
    const matches = hit.matches.filter(({ start, end }) => hit.value.slice(start, end) !== replacement)
    if (!matches.length) continue
    let changes: Partial<SceneNode>
    if (field === 'text') changes = editedText(node, matches, replacement)
    else {
      const name = substitute(hit.value, matches, replacement)
      if (!name.trim()) return { status: 'emptyName' as const, count: 0 }
      changes = { name }
    }
    updates.push({ id: hit.id, changes })
    count += matches.length
  }
  if (count)
    store.undo.runBatch(label, () => {
      for (const { id, changes } of updates) store.updateNodeWithUndo(id, changes, label)
    })
  return { status: 'done' as const, count }
}

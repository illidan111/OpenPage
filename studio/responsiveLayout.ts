import type { SceneGraph, SceneNode } from '@open-pencil/scene-graph'
import { getAxisAlignedBoundsInParent } from '@open-pencil/scene-graph/coordinate'
import { createEditor } from '@open-pencil/core'
import { cloneSceneGraphForFigExport } from '#core/kiwi/fig/parse/transfer'
import { headlessRenderNodes } from '@open-pencil/core/io/formats/raster'
import { outsideViewport } from './viewportWidths'

export function screenFrames(graph: SceneGraph, pageId: string) {
  const frames: SceneNode[] = []
  const stack = graph.getChildren(pageId).slice().reverse()
  while (stack.length) {
    const node = stack.pop()!
    if (!node.visible || node.internalOnly) continue
    if (node.type === 'SECTION') stack.push(...graph.getChildren(node.id).slice().reverse())
    else if (node.type === 'FRAME' && node.width > 0 && node.height > 0) frames.push(node)
  }
  return frames
}

export function lockedFrame(graph: SceneGraph, id: string) {
  let node = graph.getNode(id)
  while (node) {
    if (node.locked) return true
    node = node.parentId ? graph.getNode(node.parentId) : undefined
  }
  return false
}

export interface EdgeFinding {
  id: string
  name: string
  left: number
  right: number
}
export function edgeFindings(graph: SceneGraph, frame: SceneNode): EdgeFinding[] {
  const found: EdgeFinding[] = []
  const stack = graph.getChildren(frame.id).slice().reverse()
  while (stack.length) {
    const node = stack.pop()!
    if (!node.visible || node.opacity === 0 || node.isMask) continue
    const box = getAxisAlignedBoundsInParent([node], frame.id, graph)
    const withinHeight = box.y < frame.height && box.y + box.height > 0
    const excess = withinHeight ? outsideViewport(box, frame.width) : undefined
    if (excess) found.push({ id: node.id, name: node.name, ...excess })
    // Report the outermost crossing. Children cropped by an in-bounds nested frame
    // cannot cross the viewport, even if their uncropped boxes are wider.
    if (!excess && !node.clipsContent) stack.push(...graph.getChildren(node.id).slice().reverse())
  }
  return found
}

export async function renderWidth(base: SceneGraph, pageId: string, id: string, width: number) {
  const graph = cloneSceneGraphForFigExport(base)
  const editor = createEditor({ graph, skipInitialGraphSetup: true })
  try {
    editor.state.currentPageId = pageId
    editor.resizeFrameWidth(id, width)
    const frame = graph.getNode(id)!
    const findings = edgeFindings(graph, frame)
    // Render an upright viewport. These paint-only changes belong exclusively to the trial copy.
    for (
      let parent = frame.parentId && graph.getNode(frame.parentId);
      parent && parent.type === 'SECTION';
      parent = parent.parentId && graph.getNode(parent.parentId)
    ) {
      graph.updateNode(parent.id, { rotation: 0, flipX: false, flipY: false })
    }
    graph.updateNode(id, { rotation: 0, flipX: false, flipY: false, clipsContent: true })
    const scale = Math.min(2, 860 / Math.max(1, frame.width), 1100 / Math.max(1, frame.height))
    const png = await headlessRenderNodes(graph, pageId, [id], {
      scale,
      format: 'PNG',
      useAbsoluteBounds: true
    })
    if (!png) throw Error('Could not render the frame.')
    return { png, width: frame.width, height: frame.height, findings }
  } finally {
    editor.dispose()
  }
}

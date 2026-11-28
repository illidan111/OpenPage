import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { getAxisAlignedWorldBounds } from '@open-pencil/scene-graph/coordinate'
import { computeBounds } from '@open-pencil/scene-graph/geometry'
import type { EditorStore } from '@/app/editor/session'
import { thumbnailSize } from './thumbnail'

// An unchanged imported document can still have its headless exporter's 1 × 1 preview.
export async function withVersionPreview(store: EditorStore, file: Uint8Array) {
  if (file[0] !== 0x50 || file[1] !== 0x4b) return file
  try {
    const original = unzipSync(file, { filter: (entry) => entry.name === 'thumbnail.png' })
    if (thumbnailSize(original['thumbnail.png'])) return file
    const page = store.state.currentPageId
    const nodes = store.graph
      .getChildren(page)
      .filter((node) => node.visible && node.width > 0 && node.height > 0)
    if (!nodes.length) return file
    const bounds = computeBounds(nodes.map((node) => getAxisAlignedWorldBounds(node, store.graph)))
    const scale = Math.min(2, 512 / Math.max(bounds.width, bounds.height, 1))
    const png = await store.renderExportImage(
      nodes.map((node) => node.id),
      scale,
      'PNG',
      page,
      { useAbsoluteBounds: true }
    )
    const size = thumbnailSize(png)
    if (!png || !size) return file
    const entries = unzipSync(file)
    entries['thumbnail.png'] = png
    if (entries['meta.json']) {
      const meta = JSON.parse(strFromU8(entries['meta.json']))
      if (meta.client_meta) {
        meta.client_meta.thumbnail_size = size
        meta.client_meta.render_coordinates = bounds
        entries['meta.json'] = strToU8(JSON.stringify(meta))
      }
    }
    return zipSync(entries, { level: 0 })
  } catch {
    // The saved drawing remains usable even when the renderer cannot generate its cover.
    return file
  }
}

import { parseFigBuffer } from '@open-pencil/fig'
import { initCodec } from '@open-pencil/kiwi/fig/codec'
import { thumbnailSize } from './thumbnail'
import { compareLayers, type LayerRecord } from './versionDiff'

// Decode off the UI thread. Closing the panel can cancel an expensive comparison.
self.onmessage = async (event: MessageEvent<[ArrayBuffer, ArrayBuffer]>) => {
  try {
    await initCodec()
    const [a, b] = event.data.map((buf) => parseFigBuffer(buf))
    const changes = compareLayers(a.nodeChanges as LayerRecord[], b.nodeChanges as LayerRecord[])
    self.postMessage({
      changes,
      previews: [a.thumbnailPNG, b.thumbnailPNG].map((png) => (thumbnailSize(png) ? png : null))
    })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) })
  }
}

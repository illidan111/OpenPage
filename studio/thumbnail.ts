export function thumbnailSize(bytes?: Uint8Array | null) {
  if (!bytes || bytes.length < 33) return
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(8) !== 13 ||
    header.getUint32(12) !== 0x49484452
  )
    return
  const width = header.getUint32(16),
    height = header.getUint32(20)
  if (width > 1 && height > 1) return { width, height }
}

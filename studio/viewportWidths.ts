export const maximumWidth = 8192

export function readWidth(input: string) {
  if (!/^\d+$/.test(input.trim())) return undefined
  const width = Number(input)
  return width >= 1 && width <= maximumWidth ? width : undefined
}

export function trialWidths(source: number): number[] {
  const width = Math.max(1, Math.min(maximumWidth, Math.round(source)))
  const presets = width <= 600 ? [320, 390, 768] : width <= 1000 ? [390, 768, 1024] : [768, 1024, 1440]
  if (!presets.includes(width)) {
    const nearest = presets.reduce(
      (best, w, i) => (Math.abs(w - width) < Math.abs(presets[best] - width) ? i : best),
      0
    )
    presets[nearest] = width
  }
  return presets.sort((a, b) => a - b)
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}
export function outsideViewport(box: Box, width: number) {
  // Vertical overflow is out of scope, and a sliver from subpixel rounding is not actionable.
  const left = Math.max(0, -box.x),
    right = Math.max(0, box.x + box.width - width)
  return left > 0.5 || right > 0.5
    ? { left: left > 0.5 ? Math.ceil(left) : 0, right: right > 0.5 ? Math.ceil(right) : 0 }
    : undefined
}

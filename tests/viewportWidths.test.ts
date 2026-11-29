import { describe, expect, it } from 'vitest'
import { outsideViewport, readWidth, trialWidths } from '../studio/viewportWidths'
describe('responsive viewport widths', () => {
  it('includes the source width and two distinct comparison widths', () => {
    for (const w of [1, 320, 375, 390, 520, 768, 800, 1024, 1440, 1920, 8192]) {
      const widths = trialWidths(w)
      expect(widths).toContain(w)
      expect(new Set(widths).size).toBe(3)
      expect(widths).toEqual([...widths].sort((a, b) => a - b))
    }
  })
  it('rejects invalid pixel dimensions and accepts editable custom widths', () => {
    for (const w of ['', '3.5', '-4', '0', 'Infinity', '1e3', '8193']) expect(readWidth(w)).toBeUndefined()
    expect(readWidth(' 360 ')).toBe(360)
  })
  it('measures left and right excess and ignores subpixel rounding', () => {
    const box = { x: -8.1, y: 5, width: 338, height: 24 }
    expect(outsideViewport(box, 320)).toEqual({ left: 9, right: 10 })
    expect(outsideViewport({ ...box, x: -0.25, width: 320.5 }, 320)).toBeUndefined()
  })
})

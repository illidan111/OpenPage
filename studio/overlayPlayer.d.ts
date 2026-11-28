import type { Motion, Overlay, ClickAction } from './nativeNavigation'
export type Hotspot = {
  name: string
  action?: ClickAction
  target: string
  motion?: Motion
  left: number
  top: number
  width: number
  height: number
}
export function mountOverlay<T extends Hotspot>(
  anchor: HTMLElement,
  baseWidth: number,
  view: {
    name: string
    image: string
    width: number
    height: number
    links: T[]
    overlay: Overlay
    motion?: Motion
  },
  activate: (link: T) => void,
  closed: () => void
): () => void

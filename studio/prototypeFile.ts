import { primaryScreens } from './screenOrder'
import type { Motion } from './nativeNavigation'
import playerSource from './playback.js?raw'

import type { Overlay } from './nativeNavigation'
import { defaultOverlay } from './nativeNavigation'
import type { Hotspot } from './overlayPlayer'
import overlaySource from './overlayPlayer.js?raw'
import offlineSource from './offlinePlayer.js?raw'

export type Slide = {
  startsFlow?: boolean
  id: string
  name: string
  image: string
  width?: number
  height?: number
  overlay?: Overlay
  links: Hotspot[]
}

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  )
const css = `
*{box-sizing:border-box}body{margin:0;background:#f4f4f6;color:#222;font:14px system-ui,sans-serif}
section{display:none;height:100dvh;grid-template-rows:42px minmax(0,1fr)}section:first-of-type,section:target{display:grid}
body:has(section:target) section:first-of-type:not(:target){display:none}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;background:white;border-bottom:1px solid #ddd;padding:0 16px}
header a{color:inherit;text-decoration:none}main{display:grid;place-items:center;overflow:hidden}
figure{position:relative;margin:0;line-height:0;overflow:hidden}img{display:block;max-width:100vw;max-height:calc(100dvh - 42px)}
figure a,figure button{position:absolute;background:transparent;border:0;padding:0;cursor:pointer}.op-proto-overlay::backdrop{background:transparent}button:focus-visible,a:focus-visible{outline:2px solid #0071e3;outline-offset:-2px}`

export function prototypeHTML(
  name: string,
  slides: Slide[],
  sequences: Record<string, string[]> = {},
  startId?: string
) {
  const main = primaryScreens(slides)
  const first = main.find((s) => s.id === startId) ?? main[0]
  if (first) slides = [first, ...slides.filter((s) => s !== first)]
  const animations: Record<string, { motion: Motion; frames: string[] }> = {}
  const views: Record<
    string,
    { name: string; width: number; height: number; overlay: Overlay; links: (Hotspot & { key: string })[] }
  > = {}
  const hasActions = slides.some((s) =>
    s.links.some((l) => (l.action && l.action !== 'navigate') || (l.motion && l.motion.mode !== 'instant'))
  )
  const ids = new Map(slides.map((s, i) => [s.id, 'screen-' + (i + 1)]))
  const sections = slides.map((s, i) => {
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.image)) throw new Error('Invalid screen image.')
    const view = (views[ids.get(s.id)!] = {
      name: s.name,
      width: s.width ?? 1,
      height: s.height ?? 1,
      overlay: s.overlay ?? defaultOverlay,
      links: [] as (Hotspot & { key: string })[]
    })
    const links = s.links
      .map((link, j) => {
        const target = ids.get(link.target)
        const dimensions = [link.left, link.top, link.width, link.height]
        const local = link.action === 'back' || link.action === 'close'
        if ((!target && !local) || !dimensions.every(Number.isFinite)) return ''
        const key = i + '-' + j
        view.links.push({ ...link, key, target: target ?? '' })
        const attribute = hasActions ? ' data-link="' + key + '"' : ''
        if (link.motion && link.motion.mode !== 'instant') {
          const frames = sequences[JSON.stringify([s.id, link.target, link.motion.duration])] ?? []
          if (!frames.every((frame) => /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(frame)))
            throw new Error('Invalid animation image.')
          animations[key] = { motion: link.motion, frames }
        }
        return (
          (local ? '<button type="button"' : '<a href="#' + target + '"') +
          attribute +
          ' aria-label="' +
          escape(link.name) +
          '" style="left:' +
          link.left +
          '%;top:' +
          link.top +
          '%;width:' +
          link.width +
          '%;height:' +
          link.height +
          '%">' +
          (local ? '</button>' : '</a>')
        )
      })
      .join('')
    const index = main.indexOf(s)
    const previous = ids.get(main[Math.max(0, index - 1)].id)
    const next = ids.get(main[Math.max(0, Math.min(main.length - 1, index + 1))].id)
    return (
      '<section id="screen-' +
      (i + 1) +
      '"><header><a aria-label="Previous screen" href="#' +
      previous +
      '">←</a><strong>' +
      escape(s.name) +
      '</strong><a aria-label="Next screen" href="#' +
      next +
      '">→</a></header><main><figure><img src="' +
      s.image +
      '" alt="' +
      escape(s.name) +
      '">' +
      links +
      '</figure></main></section>'
    )
  })
  const data = (id: string, value: unknown) =>
    '<script type="application/json" id="' +
    id +
    '">' +
    JSON.stringify(value).replaceAll('<', '\\u003c') +
    '</script>'
  const script = hasActions
    ? data('screen-data', views) +
      data('motion-data', animations) +
      '<script>' +
      playerSource.replace('export async function', 'async function') +
      '\n' +
      overlaySource.replace('export function', 'function') +
      '\n' +
      offlineSource +
      '</script>'
    : ''
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(name) +
    '</title><style>' +
    css +
    '</style><body>' +
    sections.join('') +
    script +
    '</body></html>'
  )
}

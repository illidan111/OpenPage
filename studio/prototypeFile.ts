import type { Motion } from './nativeNavigation'
import playerSource from './playback.js?raw'

type Link = {
  motion?: Motion
  name: string
  target: string
  left: number
  top: number
  width: number
  height: number
}
export type Slide = { id: string; name: string; image: string; links: Link[] }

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
figure a{position:absolute}a:focus-visible{outline:2px solid #0071e3;outline-offset:-2px}`

export function prototypeHTML(name: string, slides: Slide[], sequences: Record<string, string[]> = {}) {
  const animations: Record<string, { motion: Motion; frames: string[] }> = {}
  const ids = new Map(slides.map((s, i) => [s.id, 'screen-' + (i + 1)]))
  const sections = slides.map((s, i) => {
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.image)) throw new Error('Invalid screen image.')
    const links = s.links
      .map((link, j) => {
        const target = ids.get(link.target)
        const dimensions = [link.left, link.top, link.width, link.height]
        if (!target || !dimensions.every(Number.isFinite)) return ''
        const key = i + '-' + j
        let attribute = ''
        if (link.motion && link.motion.mode !== 'instant') {
          const frames = sequences[JSON.stringify([s.id, link.target, link.motion.duration])] ?? []
          if (!frames.every((frame) => /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(frame)))
            throw new Error('Invalid animation image.')
          animations[key] = { motion: link.motion, frames }
          attribute = ' data-animation="' + key + '"'
        }
        return (
          '<a' +
          attribute +
          ' href="#' +
          target +
          '" aria-label="' +
          escape(link.name) +
          '" style="left:' +
          link.left +
          '%;top:' +
          link.top +
          '%;width:' +
          link.width +
          '%;height:' +
          link.height +
          '%"></a>'
        )
      })
      .join('')
    const previous = Math.max(1, i),
      next = Math.min(slides.length, i + 2)
    return (
      '<section id="screen-' +
      (i + 1) +
      '"><header><a aria-label="Previous screen" href="#screen-' +
      previous +
      '">←</a><strong>' +
      escape(s.name) +
      '</strong><a aria-label="Next screen" href="#screen-' +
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
  const script = Object.keys(animations).length
    ? '<script type="application/json" id="motion-data">' +
      JSON.stringify(animations).replaceAll('<', '\\u003c') +
      '</script><script>' +
      playerSource.replace('export async function', 'async function') +
      `
const animations=JSON.parse(document.getElementById('motion-data').textContent)
let playing
function cancelMotion(){playing?.abort();playing=undefined}
addEventListener('hashchange',cancelMotion)
document.addEventListener('click',async event=>{
 const link=event.target.closest('a')
 if(!link)return
 cancelMotion()
 if(!link.dataset.animation || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return
 const target=document.getElementById(link.hash.slice(1)),source=link.closest('section')
 if(!target || !source)return
 event.preventDefault()
 const controller=new AbortController();playing=controller
 const {frames,motion}=animations[link.dataset.animation]
 try{await playTransition(source.querySelector('main'),source.querySelector('img').src,target.querySelector('img').src,frames,motion,controller.signal)}
 finally{if(!controller.signal.aborted){location.hash=link.hash;target.querySelector('header a').focus()}}
})
</script>`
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

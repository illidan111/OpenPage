import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Hand, Maximize, Minus, MousePointer2, Plus } from 'lucide-react'

const zoomSteps = [0.125, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]
type Props = {
  frame: RefObject<HTMLIFrameElement | null>
  source: { html: string; revision: number }
  mobile: boolean
  preview: boolean
  active: boolean
  connect: (navigate: (event: KeyboardEvent) => boolean) => void
}

export function Artboard({ frame, source, mobile, preview, active, connect }: Props) {
  const viewport = useRef<HTMLDivElement>(null)
  const shield = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [tool, setTool] = useState<'select' | 'hand'>('select')
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const width = mobile ? 390 : 1280
  const scale = zoom === 'fit' ? Math.min(1, (size.width || width) / width) : zoom
  const pan = !preview && tool === 'hand'
  const navigate = useRef<(e: KeyboardEvent) => boolean>(() => false)

  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    const measure = () => setSize(previous => {
      const width = element.clientWidth, height = element.clientHeight
      return previous.width === width && previous.height === height ? previous : { width, height }
    })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [preview])

  function step(up: boolean) {
    const choices = up ? zoomSteps : [...zoomSteps].reverse()
    const next = choices.find(value => up ? value > scale + .001 : value < scale - .001)
    if (next !== undefined) setZoom(next)
  }

  useLayoutEffect(() => {
    navigate.current = event => {
      const target = event.target as HTMLElement | null
      if (preview || !active || event.defaultPrevented || event.isComposing || event.altKey || target?.isContentEditable || target?.matches?.('input, textarea, select')) return false
      const key = event.key.toLowerCase()
      const command = event.metaKey || event.ctrlKey
      if ((key === 'h' || key === 'v') && !command && !event.shiftKey) setTool(key === 'h' ? 'hand' : 'select')
      else if (key === '+' || key === '=') step(true)
      else if (key === '-') step(false)
      else if ((event.code === 'Digit1' && event.shiftKey && !command) || key === '1' && command) setZoom('fit')
      else if (key === '0' && command) setZoom(1)
      else return false
      event.preventDefault()
      return true
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { navigate.current(event) }
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  useEffect(() => {
    const surface = shield.current
    if (!pan || !surface) return
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) return
      const doc = frame.current?.contentDocument?.scrollingElement
      if (!doc || !viewport.current) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.current.clientHeight : 1
      viewport.current.scrollLeft += event.deltaX * unit
      doc.scrollBy({ top: event.deltaY * unit / scale, behavior: 'instant' })
    }
    surface.addEventListener('wheel', wheel, { passive: false })
    return () => surface.removeEventListener('wheel', wheel)
  }, [pan, scale, frame])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !viewport.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.current.scrollLeft,
      top: frame.current?.contentDocument?.scrollingElement?.scrollTop ?? 0 }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = drag.current
    if (!origin || origin.id !== event.pointerId || !viewport.current) return
    viewport.current.scrollLeft = origin.left + origin.x - event.clientX
    frame.current?.contentDocument?.scrollingElement?.scrollTo({ top: origin.top + (origin.y - event.clientY) / scale, behavior: 'instant' })
  }

  const iframe = <iframe key={source.revision} ref={frame} className="page-frame" title={preview ? 'Site preview' : 'Editable site canvas'}
    sandbox="allow-same-origin" srcDoc={source.html} onLoad={() => connect(event => navigate.current(event))}
    style={preview ? undefined : { width, height: Math.max(1, size.height / scale), transform: 'scale(' + scale + ')' }} />

  return <>
    <div className={preview ? 'canvas-stage' + (mobile ? ' mobile' : '') : 'artboard-viewport'} ref={viewport}>
      {preview ? iframe : <div className="artboard-paper" style={{ width: width * scale, height: '100%' }}>
        {iframe}
        {pan && <div className="pan-surface" ref={shield} onPointerDown={start} onPointerMove={move}
          onLostPointerCapture={() => { drag.current = null }} />}
      </div>}
    </div>
    {!preview && <div className="canvas-dock" role="group" aria-label="Canvas tools">
      <button title="Select (V)" aria-label="Select tool" aria-pressed={!pan} onClick={() => setTool('select')}><MousePointer2 /></button>
      <button title="Pan (H)" aria-label="Hand tool" aria-pressed={pan} onClick={() => setTool('hand')}><Hand /></button>
      <i aria-hidden="true"/>
      <button title="Zoom out (−)" aria-label="Zoom out" disabled={scale <= zoomSteps[0]} onClick={() => step(false)}><Minus /></button>
      <button className="zoom-value" title="Actual size (Ctrl/⌘ 0)" aria-label="Zoom to 100%" onClick={() => setZoom(1)}>{Math.round(scale * 100)}%</button>
      <button title="Zoom in (+)" aria-label="Zoom in" disabled={scale >= 2} onClick={() => step(true)}><Plus /></button>
      <i aria-hidden="true"/>
      <button title="Fit to width (Shift 1)" aria-label="Fit to width" onClick={() => setZoom('fit')}><Maximize /></button>
    </div>}
  </>
}

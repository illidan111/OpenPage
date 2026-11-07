import { useLayoutEffect, useRef, useState } from 'react'
import { renderPage } from './render.ts'
import { findSection, valueAt, type FieldPath, type Page, type Project } from './model.ts'
import { isSafeHref } from './validate.ts'

type CanvasProps = {
  project: Project
  page: Page
  mobile: boolean
  preview: boolean
  selected?: string
  selectionRequest?: { id: string }
  resolveAsset: (id: string) => string | undefined
  onSelect: (id: string) => void
  onPage: (id: string) => void
  onEdit: (id: string, path: FieldPath, text: string) => boolean
  onShortcut: (event: KeyboardEvent) => void
}

export function Canvas(props: CanvasProps) {
  const { project, page, mobile, preview, selected, resolveAsset, onPage } = props
  const latest = useRef(props)
  const frame = useRef<HTMLIFrameElement>(null)
  const onDispose = useRef<() => void>(() => {})
  const lastScroll = useRef(0)
  const targetHash = useRef('')
  const scrollRequest = useRef<CanvasProps['selectionRequest']>(undefined)
  const inlineCommit = useRef<{ id: string; path: FieldPath; text: string } | undefined>(undefined)
  const html = renderPage(project, page, { mode: preview ? 'preview' : 'edit', assetUrl: resolveAsset })
  const rendered = useRef({ html, pageId: page.id, preview })
  const [source, setSource] = useState({ html, revision: 0 })

  useLayoutEffect(() => { latest.current = props })
  useLayoutEffect(() => {
    const changedPage = rendered.current.pageId !== page.id
    const changedMode = rendered.current.preview !== preview
    const changedHtml = rendered.current.html !== html
    rendered.current = { html, pageId: page.id, preview }
    if (changedPage) lastScroll.current = 0
    const committed = inlineCommit.current
    inlineCommit.current = undefined
    if (!changedPage && !changedMode && committed) {
      const current = findSection(project, page.id, committed.id)
      if (valueAt(current?.content, committed.path) === committed.text) return
    }
    if (changedHtml || changedPage || changedMode) {
      setSource((previous) => ({ html, revision: previous.html === html ? previous.revision + 1 : previous.revision }))
    }
  }, [html, page.id, preview, project])
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument
    doc?.querySelector('[data-selected]')?.removeAttribute('data-selected')
    if (selected) doc?.getElementById(selected)?.setAttribute('data-selected', '')
  }, [selected, source])
  useLayoutEffect(() => {
    const request = props.selectionRequest
    if (!request || scrollRequest.current === request) return
    const section = frame.current?.contentDocument?.getElementById(request.id)
    if (section) {
      section.scrollIntoView({ block: 'nearest' })
      scrollRequest.current = request
    }
  }, [props.selectionRequest, source])
  useLayoutEffect(() => () => onDispose.current(), [])

  function connect() {
    onDispose.current()
    const doc = frame.current?.contentDocument
    if (!doc) return
    const events = new AbortController()
    const options = { signal: events.signal }
    onDispose.current = () => events.abort()
    const state = latest.current
    if (state.selected && !state.preview) doc.getElementById(state.selected)?.setAttribute('data-selected', '')
    if (targetHash.current) {
      doc.getElementById(targetHash.current)?.scrollIntoView()
      targetHash.current = ''
    } else if (doc.scrollingElement) {
      doc.scrollingElement.scrollTop = lastScroll.current
    }
    const request = state.selectionRequest
    if (request && scrollRequest.current !== request) {
      const section = doc.getElementById(request.id)
      if (section) {
        section.scrollIntoView({ block: 'nearest' })
        scrollRequest.current = request
      }
    }
    doc.addEventListener('scroll', () => { lastScroll.current = doc.scrollingElement?.scrollTop ?? 0 }, options)
    doc.addEventListener('click', (event) => {
      const target = event.target as Element
      const anchor = target.closest?.('a')
      const state = latest.current
      if (anchor) {
        event.preventDefault()
        const href = anchor.getAttribute('href') ?? ''
        if (state.preview && isSafeHref(href)) {
          if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView()
          else if (href.startsWith('./')) {
            const [path, hash] = href.slice(2).split('#')
            const slug = path.replace(/\.html$/, '') || 'index'
            const next = state.project.pages.find((entry) => entry.slug === slug)
            if (next?.id === state.page.id) {
              if (hash) doc.getElementById(hash)?.scrollIntoView()
              else doc.scrollingElement?.scrollTo(0, 0)
            } else if (next) {
              targetHash.current = hash ?? ''
              state.onPage(next.id)
            }
          } else {
            window.open(href, '_blank', 'noopener,noreferrer')
          }
        }
      }
      const section = target.closest?.<HTMLElement>('[data-section]')
      if (section?.dataset.section) state.onSelect(section.dataset.section)
    }, options)
    doc.addEventListener('keydown', (event) => {
      const target = event.target as HTMLElement
      if (target.matches?.('[data-field]') && (event.key === 'Escape' || event.key === 'Enter' && !event.shiftKey && !event.isComposing)) {
        event.preventDefault()
        if (event.key === 'Escape') target.textContent = target.dataset.original ?? ''
        target.blur()
      } else {
        latest.current.onShortcut(event)
      }
    }, options)
    for (const field of doc.querySelectorAll<HTMLElement>('[data-field]')) {
      field.contentEditable = 'plaintext-only'
      const path = JSON.parse(field.dataset.field!) as FieldPath
      const id = field.closest<HTMLElement>('[data-section]')?.dataset.section
      if (!id) continue
      field.setAttribute('aria-label', 'Edit ' + path.at(-1))
      field.addEventListener('focus', () => {
        const current = findSection(latest.current.project, latest.current.page.id, id)
        field.dataset.original = String(valueAt(current?.content, path) ?? '')
        latest.current.onSelect(id)
      }, options)
      field.addEventListener('blur', () => {
        const original = field.dataset.original ?? ''
        const text = field.innerText.replaceAll('\r\n', '\n')
        if (text === original) return
        inlineCommit.current = { id, path, text }
        if (!latest.current.onEdit(id, path, text)) {
          inlineCommit.current = undefined
          field.textContent = original
        }
      }, options)
    }
  }

  return <section className="canvas" aria-label="Site canvas">
    <div className="canvas-toolbar">
      <label className="page-picker"><span>Page</span><select aria-label="Page" value={page.id} onChange={(event) => onPage(event.target.value)}>
        {project.pages.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
      </select></label>
      <span className="canvas-meta">{mobile ? '390 px' : 'Desktop'}</span>
    </div>
    <div className={'canvas-stage' + (mobile ? ' mobile' : '')}>
      <iframe key={source.revision} ref={frame} className="page-frame" title={preview ? 'Site preview' : 'Editable site canvas'} sandbox="allow-same-origin" srcDoc={source.html} onLoad={connect} />
    </div>
  </section>
}

import { useLayoutEffect, useRef, useState } from 'react'
import { Artboard } from './Artboard.tsx'
import { renderPage } from './render.ts'
import { findSection, valueAt, type FieldPath, type Page, type Project } from './model.ts'
import { useTextDrafts, type TextCommit } from './textDrafts.ts'
import { isSafeHref } from './validate.ts'

type CanvasProps = {
  project: Project
  page: Page
  mobile: boolean
  preview: boolean
  shortcutsEnabled: boolean
  selected?: string
  selectionRequest?: { id: string }
  resolveAsset: (id: string) => string | undefined
  onSelect: (id: string) => void
  onManagePages?:()=>void
  onPage: (id: string) => void
  onEdit: (id: string, path: FieldPath, text: string, edit: TextCommit) => boolean
  onShortcut: (event: KeyboardEvent) => void
}

type InlineSession = { field: HTMLElement; group: object; accepted: string; composing: boolean }

export function Canvas(props: CanvasProps) {
  const { project, page, mobile, preview, selected, resolveAsset, onPage } = props
  const latest = useRef(props)
  const drafts = useTextDrafts()
  const frame = useRef<HTMLIFrameElement>(null)
  const onDispose = useRef<() => void>(() => {})
  const lastScroll = useRef(0)
  const targetHash = useRef('')
  const scrollRequest = useRef<CanvasProps['selectionRequest']>(undefined)
  const focused = useRef<InlineSession | undefined>(undefined)
  const touchedInline = useRef(false)
  const [released, setReleased] = useState(0)
  const html = renderPage(project, page, { mode: preview ? 'preview' : 'edit', assetUrl: resolveAsset })
  const rendered = useRef({ html, pageId: page.id, preview })
  const [source, setSource] = useState({ html, revision: 0 })

  useLayoutEffect(() => { latest.current = props })
  useLayoutEffect(() => {
    const changedPage = rendered.current.pageId !== page.id
    const changedMode = rendered.current.preview !== preview
    if (changedPage) lastScroll.current = 0
    const session = focused.current
    const active = session?.field.ownerDocument.hasFocus() && session.field.ownerDocument.activeElement === session.field
    // Keep the actual editable DOM while typing, even if an upload or other edit changes the source.
    if (!changedPage && !changedMode && active) return
    if (session) {
      if (!drafts.finish(session.group)) return
      focused.current = undefined
    }
    if (rendered.current.html !== html || changedPage || changedMode || touchedInline.current) {
      touchedInline.current = false
      rendered.current = { html, pageId: page.id, preview }
      setSource((previous) => ({ html, revision: previous.html === html ? previous.revision + 1 : previous.revision }))
    }
  }, [drafts, html, page.id, preview, released])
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

  function connect(navigate: (event: KeyboardEvent) => boolean) {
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
      const session = focused.current
      if (session?.field === target && (event.isComposing || session.composing)) return
      if (session?.field === target && (event.key === 'Escape' || event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault()
        if (event.key === 'Escape') {
          drafts.discard(session.group)
          target.textContent = session.accepted
          target.removeAttribute('aria-invalid')
        }
        target.blur()
      } else {
        if (!navigate(event)) latest.current.onShortcut(event)
      }
    }, options)
    for (const field of doc.querySelectorAll<HTMLElement>('[data-field]')) {
      field.contentEditable = 'plaintext-only'
      const path = JSON.parse(field.dataset.field!) as FieldPath
      const id = field.closest<HTMLElement>('[data-section]')?.dataset.section
      if (!id) continue
      field.setAttribute('aria-label', 'Edit ' + path.at(-1))
      const stage = () => {
        const session = focused.current
        if (!session || session.field !== field) return
        const text = field.innerText.replaceAll('\r\n', '\n')
        field.removeAttribute('aria-invalid')
        if (text === session.accepted) {
          drafts.discard(session.group)
          return
        }
        touchedInline.current = true
        const staged = drafts.stage({
          group: session.group,
          composing: session.composing,
          commit(report) {
            const success = latest.current.onEdit(id, path, text, { group: session.group, report })
            if (success) session.accepted = text
            else field.setAttribute('aria-invalid', 'true')
            return success
          },
          focus() {
            if (document.hasFocus() && field.isConnected) field.focus({ preventScroll: true })
          },
        })
        if (!staged) field.textContent = session.accepted
      }
      field.addEventListener('focus', () => {
        const previous = focused.current
        if (previous && drafts.owns(previous.group)) {
          if (previous.field === field || !drafts.finish(previous.group)) return
        }
        const current = findSection(latest.current.project, latest.current.page.id, id)
        focused.current = { field, group: {}, accepted: String(valueAt(current?.content, path) ?? ''), composing: false }
        latest.current.onSelect(id)
      }, options)
      field.addEventListener('input', stage, options)
      field.addEventListener('compositionstart', () => {
        if (focused.current?.field !== field) return
        focused.current.composing = true
        stage()
      }, options)
      field.addEventListener('compositionend', () => {
        if (focused.current?.field !== field) return
        focused.current.composing = false
        stage()
      }, options)
      field.addEventListener('blur', () => {
        const session = focused.current
        if (!session || session.field !== field) return
        if (session.composing) {
          session.composing = false
          stage()
        }
        if (!drafts.finish(session.group)) return
        focused.current = undefined
        setReleased((release) => release + 1)
      }, options)
    }
  }

  return <section className="canvas" aria-label="Site canvas">
    <div className="canvas-toolbar">
      <div className="page-tools"><label className="page-picker"><span>Page</span><select aria-label="Page" value={page.id} onChange={(event) => onPage(event.target.value)}>
        {project.pages.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
      </select></label>{!preview && props.onManagePages && <button type="button" onClick={props.onManagePages} aria-label="Manage pages" title="Manage pages">•••</button>}</div>
      <span className="canvas-meta">{mobile ? 'Mobile · 390 px' : preview ? 'Desktop' : 'Desktop · 1280 px'}</span>
    </div>
    <Artboard frame={frame} source={source} mobile={mobile} preview={preview} active={props.shortcutsEnabled} connect={connect} />
  </section>
}

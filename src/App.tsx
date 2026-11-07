import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Coffee, Download, Eye, FileCode2, FileText, GripVertical,
  Image as ImageIcon, Layers, MapPin, Monitor, PanelTop, Plus, Redo2, Smartphone, Sparkles, Store,
  Undo2, Upload, X, HelpCircle, Quote, Tag,
} from 'lucide-react'
import { importArchive, designMarkdown, exportArchive } from './archives.ts'
import { Canvas } from './Canvas.tsx'
import { currentBundle } from './history.ts'
import { Inspector, ThemePanel } from './Inspector.tsx'
import {
  changeContent, findSection, imageTypes, limits, moveSection, newId, newSection, sectionInfo, updatePage, updateSection,
  type FieldPath, type Page, type Section, type SectionType,
} from './model.ts'
import { loadTemplate, templates } from './templates.ts'
import { createTextDrafts, protectPendingEdit, TextDraftContext, type TextCommit } from './textDrafts.ts'
import { message, useWorkspace } from './useWorkspace.ts'
import { checkAsset, identifyImage } from './validate.ts'
import './editor.css'
import './editor-detail.css'

const blockIcons = { nav: PanelTop, hero: ImageIcon, features: Sparkles, gallery: ImageIcon, pricing: Tag, testimonials: Quote, faq: HelpCircle, contact: MapPin }
const coffeeIcons = { features: Coffee, gallery: Store }
const coffeeLabels = { features: 'What we brew', gallery: 'The space', contact: 'Visit us' }

function sectionLabel(section: Section): string {
  return section.id.startsWith('coffee-') ? coffeeLabels[section.type as keyof typeof coffeeLabels] ?? sectionInfo[section.type].label : sectionInfo[section.type].label
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    opener.current = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (opener.current instanceof HTMLElement) opener.current.focus()
    }
  }, [])
  return <dialog ref={dialog} className="dialog" aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="dialog-header">
      <h2 id="dialog-title">{title}</h2>
      <button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={17} /></button>
    </div>
    <div className="dialog-body">{children}</div>
  </dialog>
}

function saveDownload(bytes: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function useAssetUrls(files: Map<string, Blob> | undefined) {
  const [urls, setUrls] = useState(new Map<string, string>())
  const active = useRef(new Map<string, { file: Blob; url: string }>())
  useLayoutEffect(() => {
    const previous = active.current
    const next = new Map<string, { file: Blob; url: string }>()
    let changed = (files?.size ?? 0) !== previous.size
    for (const [id, file] of files ?? []) {
      const existing = previous.get(id)
      if (existing?.file === file) next.set(id, existing)
      else {
        next.set(id, { file, url: URL.createObjectURL(file) })
        changed = true
      }
    }
    if (!changed) return
    for (const [id, item] of previous) if (next.get(id) !== item) URL.revokeObjectURL(item.url)
    active.current = next
    setUrls(new Map([...next].map(([id, item]) => [id, item.url])))
  }, [files])
  useEffect(() => () => { for (const item of active.current.values()) URL.revokeObjectURL(item.url) }, [])
  return urls
}

type Dialog = 'new' | 'library' | 'export' | 'rename'
type SectionDrag = { id: string; pointer: number; x: number; y: number }

function dropRow(event: ReactPointerEvent<HTMLButtonElement>): string | undefined {
  return document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-section-row]')?.dataset.sectionRow
}

function crossedDragThreshold(drag: SectionDrag, event: ReactPointerEvent<HTMLButtonElement>): boolean {
  return Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 5
}

export default function App() {
  const [drafts] = useState(() => createTextDrafts())
  const workspace = useWorkspace(drafts.flush)
  const { history, projects, status, notice } = workspace
  const draftStatus = useSyncExternalStore(drafts.subscribe, drafts.snapshot)
  const [pageId, setPageId] = useState<string>()
  const [selectedId, setSelectedId] = useState<string>()
  const [selectionRequest, setSelectionRequest] = useState<{ id: string }>()
  const [panel, setPanel] = useState<'sections' | 'theme'>('sections')
  const [mobile, setMobile] = useState(false)
  const [preview, setPreview] = useState(false)
  const [dialog, setDialog] = useState<Dialog>()
  const [busy, setBusy] = useState<string>()
  const [dragMarker, setDragMarker] = useState<{ source: string; target?: string }>()
  const [rename, setRename] = useState('')
  const dragging = useRef<SectionDrag | undefined>(undefined)
  const importPicker = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const urls = useAssetUrls(history?.files)
  const project = history?.present
  const page = project?.pages.find((entry) => entry.id === pageId) ?? project?.pages[0]
  const selected = page?.sections.find((section) => section.id === selectedId)
    ?? page?.sections.find((section) => section.type === 'hero') ?? page?.sections[0]
  const canAdd = Boolean(page && page.sections.length < limits.sections)

  function settleDraft() {
    if (drafts.flush()) return true
    if (drafts.snapshot() === 'editing') workspace.setNotice({ kind: 'error', text: 'Finish composing the current text before continuing.' })
    drafts.refocus()
    return false
  }

  function travel(direction: 'undo' | 'redo') {
    if (settleDraft()) workspace.timeTravel(direction)
  }

  function shortcut(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null
    if (target?.isContentEditable || target?.matches?.('input, textarea, select')) return
    if (event.key === 'Escape' && preview) {
      setPreview(false)
      return
    }
    if (dialog || busyRef.current || !(event.metaKey || event.ctrlKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'z' || key === 'y') {
      event.preventDefault()
      travel(key === 'y' || event.shiftKey ? 'redo' : 'undo')
    }
  }

  useEffect(() => {
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  })

  useEffect(() => {
    function flushWhenHidden() {
      if (document.visibilityState !== 'hidden') return
      drafts.flush(false)
      void workspace.flush().catch(() => {})
    }
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden)
      drafts.dispose()
    }
  }, [drafts])

  const pendingSave = draftStatus !== 'clean' || status === 'saving' || status === 'error'
  useLayoutEffect(() => {
    if (!pendingSave) return
    function beforeLeaving(event: BeforeUnloadEvent) {
      protectPendingEdit(event, drafts.snapshot() !== 'clean' || workspace.hasUnsaved())
    }
    window.addEventListener('beforeunload', beforeLeaving)
    return () => window.removeEventListener('beforeunload', beforeLeaving)
  }, [drafts, pendingSave])

  async function run(label: string, action: () => Promise<void>) {
    if (busyRef.current || !settleDraft()) return
    busyRef.current = true
    setBusy(label)
    workspace.setNotice(null)
    try {
      await action()
    } catch (error) {
      workspace.setNotice({ kind: 'error', text: message(error) })
    } finally {
      setBusy(undefined)
      busyRef.current = false
    }
  }

  function resetView() {
    setPageId(undefined)
    setSelectedId(undefined)
    setSelectionRequest(undefined)
    setPanel('sections')
    setPreview(false)
    setDialog(undefined)
  }

  function choosePage(id: string) {
    if (!settleDraft()) return
    setPageId(id)
    setSelectedId(undefined)
    setSelectionRequest(undefined)
  }

  function revealSection(id: string) {
    if (!settleDraft()) return
    setSelectedId(id)
    setSelectionRequest({ id })
  }

  function add(type: SectionType, duplicate?: Section) {
    if (!page || !canAdd || !settleDraft()) return
    const section = duplicate ? { ...structuredClone(duplicate), id: newId(duplicate.type) } : newSection(type)
    const accepted = workspace.edit((project) => updatePage(project, page.id, (current) => {
      const sections = [...current.sections]
      if (duplicate) sections.splice(sections.findIndex((entry) => entry.id === duplicate.id) + 1, 0, section)
      else sections.push(section)
      return { ...current, sections }
    }))
    if (accepted) {
      revealSection(section.id)
      setDialog(undefined)
    }
  }

  function change(id: string, path: FieldPath, value: unknown, edit?: TextCommit) {
    if (!page) return false
    return workspace.edit((project) => updateSection(project, page.id, id, (section) => changeContent(section, path, value)), edit)
  }

  function reorder(id: string, index: number) {
    if (!page || !settleDraft()) return
    workspace.edit((project) => updatePage(project, page.id, (current) => moveSection(current, id, index)))
    setSelectedId(id)
  }

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (busyRef.current || !event.isPrimary || event.button !== 0 || dragging.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragging.current = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY }
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragging.current
    if (!drag || drag.pointer !== event.pointerId || !crossedDragThreshold(drag, event) && !dragMarker) return
    const panel = event.currentTarget.closest<HTMLElement>('.panel-scroll')
    if (panel) {
      const { top, bottom, left, right } = panel.getBoundingClientRect()
      if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) {
        if (event.clientY - top < 26) panel.scrollTop -= 12
        if (bottom - event.clientY < 26) panel.scrollTop += 12
      }
    }
    const row = dropRow(event)
    const target = row === drag.id ? undefined : row
    if (dragMarker?.source !== drag.id || dragMarker.target !== target) setDragMarker({ source: drag.id, target })
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>, apply: boolean) {
    const drag = dragging.current
    if (!drag || drag.pointer !== event.pointerId) return
    dragging.current = undefined
    setDragMarker(undefined)
    if (!apply || !page || !crossedDragThreshold(drag, event)) return
    const target = dropRow(event)
    if (target && target !== drag.id) {
      const index = page.sections.findIndex((section) => section.id === target)
      if (index >= 0) reorder(drag.id, index)
    }
  }

  async function upload(path: FieldPath, file: File, alt: string) {
    if (!project || !page || !selected) return
    const { id: projectId } = project
    const { id: sectionId } = selected
    const captured = selected
    try {
      if (file.size > limits.assetBytes) throw new Error('Images can be up to 8 MB.')
      const type = identifyImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
      if (!type) throw new Error('Choose a PNG, JPEG, WebP, or GIF image.')
      const id = newId('image')
      const asset = { id, file: 'assets/' + id + '.' + imageTypes[type], mediaType: type }
      const blob = file.slice(0, file.size, type)
      await checkAsset(blob, asset, true)
      const latest = workspace.live.current?.present
      if (latest?.id !== projectId || findSection(latest, page.id, sectionId) !== captured) throw new Error('The section changed while checking the image. Choose the image again.')
      workspace.edit((project) => updateSection({ ...project, assets: [...project.assets, asset] }, page.id, sectionId,
        (section) => changeContent(section, path, { assetId: id, alt })), { files: new Map([[id, blob]]) })
    } catch (error) {
      workspace.setNotice({ kind: 'error', text: message(error) })
    }
  }

  async function handleImport(file: File) {
    await run('Checking project…', async () => {
      const current = workspace.live.current
      const bundle = await importArchive(file, file.name, current ? currentBundle(current) : undefined).catch((error) => {
        throw new Error(message(error) + ' Fix site.json or choose another project file. Your current project is unchanged.', { cause: error })
      })
      await workspace.replace(bundle, 'import')
      resetView()
    })
  }

  async function handleExport(kind: 'static' | 'editable' | 'design') {
    await run('Preparing download…', async () => {
      const current = workspace.live.current
      if (!current) return
      const filename = current.present.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'openpage'
      if (kind === 'design') saveDownload(designMarkdown(current.present), 'DESIGN.md', 'text/markdown;charset=utf-8')
      else saveDownload(await exportArchive(currentBundle(current), kind), filename + (kind === 'static' ? '-site.zip' : '-project.zip'), 'application/zip')
      setDialog(undefined)
      workspace.setNotice({ kind: 'info', text: 'Download prepared.' })
    })
  }

  if (!history || !project || !page) {
    return <div className="editor editor-loading"><div className="topbar"><span className="brand"><span className="brand-mark" /> OpenPage</span></div>
      <div className="loading" role="status">Opening your workspace…</div></div>
  }
  const label = draftStatus === 'editing' ? 'Editing…' : draftStatus === 'invalid' ? 'Invalid text'
    : status === 'saved' ? 'Saved' : status === 'error' ? 'Save failed' : 'Saving…'
  const labelState = draftStatus === 'editing' ? 'saving' : draftStatus === 'invalid' ? 'error' : status
  const visibleProject = projects.some((entry) => entry.id === project.id)
  const assetUrl = (id: string) => urls.get(id)

  return <TextDraftContext value={drafts}><div className={'editor' + (preview ? ' preview-mode' : '')}>
    <header className="topbar">
      <span className="brand"><span className="brand-mark" aria-hidden="true" />OpenPage</span>
      <button className="project-heading" title="Rename project" disabled={Boolean(busy)} onClick={() => {
        if (settleDraft()) { setRename(project.name); setDialog('rename') }
      }}>
        <span>{project.name}</span><ChevronDown size={15} />
      </button>
      <span className="save-state" data-state={labelState} role="status">{label}</span>
      <div className="history-actions" aria-label="Edit history">
        <button className="icon-button" title="Undo (Ctrl/⌘ Z)" aria-label="Undo" disabled={!history.past.length && draftStatus === 'clean' || Boolean(busy)} onClick={() => travel('undo')}><Undo2 size={18} /></button>
        <button className="icon-button" title="Redo (Ctrl/⌘ Shift Z)" aria-label="Redo" disabled={!history.future.length || Boolean(busy)} onClick={() => travel('redo')}><Redo2 size={18} /></button>
      </div>
      <div className="device-switch" aria-label="Viewport">
        <button aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={16} /><span>Desktop</span></button>
        <button aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={16} /><span>Mobile</span></button>
      </div>
      <div className="top-actions">
        <button className="secondary" aria-pressed={preview} onClick={() => { if (settleDraft()) setPreview(!preview) }}><Eye size={17} />{preview ? 'Exit preview' : 'Preview'}</button>
        <button className="primary" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('export') }}><Upload size={16} />Export</button>
      </div>
    </header>
    <main className="workspace" inert={Boolean(busy)}>
      {!preview && <aside className="sidebar" aria-label="Project and sections">
        <div className="panel-scroll">
          <div className="project-controls">
            <label className="field"><span>Project</span>
              <select value={project.id} disabled={Boolean(busy)} onChange={(event) => {
                const id = event.target.value
                void run('Opening project…', async () => { await workspace.open(id); resetView() })
              }}>
                {!visibleProject && <option value={project.id}>{project.name}</option>}
                {projects.map((entry) => <option key={entry.id} value={entry.id}>{entry.id === project.id ? project.name : entry.name}</option>)}
              </select>
            </label>
            <button className="primary" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('new') }}>New</button>
          </div>
          <div className="tabs" aria-label="Project panel">
            <button className={panel === 'sections' ? 'selected' : ''} aria-pressed={panel === 'sections'} onClick={() => setPanel('sections')}>Sections</button>
            <button className={panel === 'theme' ? 'selected' : ''} aria-pressed={panel === 'theme'} onClick={() => setPanel('theme')}>Theme</button>
          </div>
          {panel === 'theme' ? <ThemePanel theme={project.theme} onTheme={(theme) => { if (settleDraft()) workspace.edit((project) => ({ ...project, theme })) }} /> :
            <div className="section-list" aria-label="Sections">
              {page.sections.length === 0 && <p className="muted">No sections yet. Add one to start building.</p>}
              {page.sections.map((section, index) => {
                const Icon = section.id.startsWith('coffee-') ? coffeeIcons[section.type as keyof typeof coffeeIcons] ?? blockIcons[section.type] : blockIcons[section.type]
                const title = sectionLabel(section)
                return <div className={'section-row' + (selected?.id === section.id ? ' selected' : '')
                  + (dragMarker?.target === section.id ? ' drop-target' : '') + (dragMarker?.source === section.id ? ' dragging' : '')}
                  key={section.id} data-section-row={section.id}>
                  <button className="drag-handle" disabled={Boolean(busy)} aria-label={'Reorder ' + title} title="Drag to reorder or use Alt + ↑ / ↓"
                    onPointerDown={(event) => startDrag(event, section.id)}
                    onPointerMove={moveDrag}
                    onPointerUp={(event) => endDrag(event, true)}
                    onPointerCancel={(event) => endDrag(event, false)}
                    onLostPointerCapture={(event) => endDrag(event, false)}
                    onKeyDown={(event) => {
                      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                        event.preventDefault()
                        reorder(section.id, index + (event.key === 'ArrowUp' ? -1 : 1))
                      }
                    }}><GripVertical size={15} /></button>
                  <button className="section-select" aria-pressed={selected?.id === section.id} onClick={() => revealSection(section.id)} title={title}><Icon size={17} /><span>{title}</span></button>
                  <div className="section-moves">
                    <button title="Move up" aria-label={'Move ' + title + ' up'} disabled={index === 0 || Boolean(busy)} onClick={() => reorder(section.id, index - 1)}><ArrowUp size={13} /></button>
                    <button title="Move down" aria-label={'Move ' + title + ' down'} disabled={index === page.sections.length - 1 || Boolean(busy)} onClick={() => reorder(section.id, index + 1)}><ArrowDown size={13} /></button>
                  </div>
                </div>
              })}
            </div>}
        </div>
        <div className="panel-actions">
          <button className="secondary add-section" disabled={!canAdd || Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('library') }}><Plus size={17} />Add section</button>
          <button className="secondary" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) importPicker.current?.click() }}><Upload size={15} />Import project</button>
          <input ref={importPicker} hidden type="file" accept=".zip,.json,application/zip,application/json"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void handleImport(file)
            }} />
        </div>
      </aside>}
      <Canvas key={project.id} project={project} page={page} mobile={mobile} preview={preview} selected={selected?.id} selectionRequest={selectionRequest}
        resolveAsset={assetUrl} onPage={choosePage} onSelect={(id) => { if (selected?.id === id || settleDraft()) setSelectedId(id) }} onEdit={change} onShortcut={shortcut} />
      {!preview && <Inspector projectId={project.id} section={selected} resolveAsset={assetUrl}
        onContent={(path, value, edit) => Boolean(selected && (edit || settleDraft()) && change(selected.id, path, value, edit))}
        onStyle={(style) => { if (selected && settleDraft()) workspace.edit((project) => updateSection(project, page.id, selected.id, (section) => ({ ...section, style }))) }}
        onUpload={upload}
        onSwitchTab={settleDraft}
        onDuplicate={() => { if (selected) add(selected.type, selected) }}
        onDelete={() => {
          if (!selected || !settleDraft()) return
          const at = page.sections.findIndex((section) => section.id === selected.id)
          workspace.edit((project) => updatePage(project, page.id, (page: Page) => ({ ...page, sections: page.sections.filter((section) => section.id !== selected.id) })))
          setSelectedId(page.sections[at + 1]?.id ?? page.sections[at - 1]?.id)
        }} canDuplicate={canAdd} />}
    </main>
    <footer className="statusbar">
      <span><Layers size={15} />{page.sections.length} {page.sections.length === 1 ? 'section' : 'sections'}</span>
      <span>{busy ? <span className="loading" role="status">{busy}</span>
        : draftStatus === 'invalid' ? 'Correct the text or press Escape to discard.'
        : draftStatus === 'editing' ? 'Editing…'
        : status === 'saved'
        ? <><CheckCircle2 size={15} />Saved on this device</>
        : status === 'error' ? <button className="secondary retry-save" onClick={() => void run('Saving…', workspace.flush)}>Retry save</button> : label}</span>
    </footer>
    {notice && <div className="notice toast" data-tone={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span><button className="icon-button" aria-label="Dismiss message" onClick={() => workspace.setNotice(null)}><X size={14} /></button>
    </div>}
    {dialog === 'new' && <Modal title="Create a project" onClose={() => setDialog(undefined)}>
      <p className="muted dialog-intro">Start blank or make one of these sites your own.</p>
      <div className="option-list">{templates.map((template) => <button className="dialog-option" key={template.id} disabled={Boolean(busy)}
        onClick={() => void run('Creating project…', async () => { await workspace.replace(await loadTemplate(template.id), 'new'); resetView() })}>
        <span className={'template-icon preset-' + template.preset}>{template.id === 'blank' ? <Plus size={20} /> : template.id === 'coffee' ? <Coffee size={20} /> : template.id === 'portfolio' ? <FileCode2 size={20} /> : <Store size={20} />}</span>
        <span><strong>{template.name}</strong><small>{template.description}</small></span>
      </button>)}</div>
    </Modal>}
    {dialog === 'library' && <Modal title="Add a section" onClose={() => setDialog(undefined)}>
      <div className="option-list block-options">{(Object.keys(sectionInfo) as SectionType[]).map((type) => {
        const Icon = blockIcons[type]
        const info = sectionInfo[type]
        return <button key={type} className="dialog-option" onClick={() => add(type)}><Icon size={19} />
          <span><strong>{info.label}</strong><small>{info.description}</small></span></button>
      })}</div>
    </Modal>}
    {dialog === 'export' && <Modal title="Export project" onClose={() => setDialog(undefined)}>
      <div className="option-list">
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('editable')}><Download size={20} /><span><strong>Editable project ZIP</strong><small>Back up or hand off site.json, DESIGN.md, and images.</small></span></button>
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('static')}><FileCode2 size={20} /><span><strong>Static site ZIP</strong><small>Standalone HTML, CSS, and images. You can reopen it in OpenPage.</small></span></button>
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('design')}><FileText size={20} /><span><strong>DESIGN.md</strong><small>Share the current theme and section structure.</small></span></button>
      </div>
    </Modal>}
    {dialog === 'rename' && <Modal title="Rename project" onClose={() => setDialog(undefined)}>
      <form onSubmit={(event) => {
        event.preventDefault()
        if (workspace.edit((project) => ({ ...project, name: rename.trim() }))) setDialog(undefined)
      }}>
        <label className="field"><span>Project name</span><input autoFocus required maxLength={160} value={rename} onChange={(event) => setRename(event.target.value)} /></label>
        <button className="primary" type="submit" disabled={!rename.trim()}>Save name</button>
      </form>
    </Modal>}
  </div></TextDraftContext>
}

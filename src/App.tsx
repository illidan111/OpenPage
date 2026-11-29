import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Coffee, Download, Eye, FileCode2, FileText, GripVertical,
  Image as ImageIcon, Layers, MapPin, Monitor, PanelTop, Plus, Redo2, Sparkles, Store, ShieldAlert,
  PenTool, EyeOff, Undo2, Upload, X, HelpCircle, Quote, Tag, File, SlidersHorizontal,
} from 'lucide-react'
import { AboutPage } from './AboutPage.tsx'
import { StorageControl } from './StorageControl'
import { AgentDialog } from './AgentDialog.tsx'
import { Canvas } from './Canvas.tsx'
import { currentBundle } from './history.ts'
import { Inspector, ThemePanel } from './Inspector.tsx'
import { Modal } from './Modal.tsx'
import { PageManager } from './PageManager.tsx'
import {
  changeContent, copySectionStyle, pasteSectionStyle, findSection, imageTypes, insertSection, limits, moveSection, newId, newSection, sectionInfo, updatePage, updateSection,
  type FieldPath, type Page, type Section, type SectionDestination, type SectionType,
} from './model.ts'
import { ProjectLauncher } from './ProjectLauncher.tsx'
import { createProjectTransition } from './projectTransition.ts'
import { SectionLibrary } from './SectionLibrary.tsx'
import { loadTemplate, type TemplateId } from './templates.ts'
import { createTextDrafts, protectPendingEdit, TextDraftContext, type TextCommit } from './textDrafts.ts'
import { message, useWorkspace } from './useWorkspace.ts'
import { checkAsset, identifyImage } from './validate.ts'
import './editor.css'
import './editor-detail.css'
import './first-run.css'
import './workspace.css'

const blockIcons = { nav: PanelTop, hero: ImageIcon, features: Sparkles, gallery: ImageIcon, pricing: Tag, testimonials: Quote, faq: HelpCircle, contact: MapPin }
const coffeeIcons = { features: Coffee, gallery: Store }
const coffeeLabels = { features: 'What we brew', gallery: 'The space', contact: 'Visit us' }

function sectionLabel(section: Section): string {
  if (section.layerName) return section.layerName
  return section.id.startsWith('coffee-') ? coffeeLabels[section.type as keyof typeof coffeeLabels] ?? sectionInfo[section.type].label : sectionInfo[section.type].label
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

type Dialog = 'new' | 'library' | 'export' | 'rename' | 'agent' | 'reopen' | 'layer-name' | 'pages'
type SectionDrag = { id: string; pointer: number; x: number; y: number }

function dropRow(event: ReactPointerEvent<HTMLButtonElement>): string | undefined {
  return document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-section-row]')?.dataset.sectionRow
}

function crossedDragThreshold(drag: SectionDrag, event: ReactPointerEvent<HTMLButtonElement>): boolean {
  return Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 5
}

function isAboutRoute() {
  return new URLSearchParams(location.search).get('view') === 'about'
}

export default function App() {
  const [about, setAbout] = useState(isAboutRoute)
  const [started, setStarted] = useState(() => !isAboutRoute())
  useEffect(() => {
    function readRoute() {
      const next = isAboutRoute()
      setAbout(next)
      if (!next) setStarted(true)
    }
    window.addEventListener('popstate', readRoute)
    return () => window.removeEventListener('popstate', readRoute)
  }, [])

  function navigate(next: boolean) {
    const url = new URL(location.href)
    if (next) url.searchParams.set('view', 'about')
    else url.searchParams.delete('view')
    window.history.pushState(null, '', url)
    setAbout(next)
    if (!next) setStarted(true)
  }

  return <>{started && <div hidden={about}><EditorApp visible={!about} onAbout={() => navigate(true)} /></div>}
    {about && <AboutPage onOpenEditor={() => navigate(false)} />}</>
}

function EditorApp({ visible, onAbout }: { visible: boolean; onAbout: () => void }) {
  const [drafts] = useState(() => createTextDrafts())
  const workspace = useWorkspace(drafts.flush)
  const { history, projects, status, access, notice } = workspace
  const draftStatus = useSyncExternalStore(drafts.subscribe, drafts.snapshot)
  const [pageId, setPageId] = useState<string>()
  const [selectedId, setSelectedId] = useState<string>()
  const [selectionRequest, setSelectionRequest] = useState<{ id: string }>()
  const [panel, setPanel] = useState<'sections' | 'theme'>('sections')
  const [pane, setPane] = useState<'layers' | 'canvas' | 'properties'>('canvas')
  const [canvasWidth, setCanvasWidth] = useState(() => window.matchMedia('(max-width: 760px)').matches ? 390 : 1280)
  const [preview, setPreview] = useState(false)
  const [dialog, setDialog] = useState<Dialog>()
  const [busy, setBusy] = useState<string>()
  const [dragMarker, setDragMarker] = useState<{ source: string; target?: string }>()
  const [rename, setRename] = useState('')
  const [styleSample, setStyleSample] = useState<ReturnType<typeof copySectionStyle>>()
  const [agentNote, setAgentNote] = useState<string>()
  const [tip, setTip] = useState(() => {
    try { return localStorage.getItem('openpage-editor-tip-dismissed') !== 'true' } catch { return true }
  })
  const dragging = useRef<SectionDrag | undefined>(undefined)
  const importPicker = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [projectTransition] = useState(createProjectTransition)
  const urls = useAssetUrls(history?.files)
  const project = history?.present
  const page = project?.pages.find((entry) => entry.id === pageId) ?? project?.pages[0]
  const selected = page?.sections.find((section) => section.id === selectedId)
    ?? page?.sections.find((section) => section.type === 'hero') ?? page?.sections[0]
  const readOnly = access !== 'editable'
  const readOnlyView = readOnly && draftStatus === 'clean'
  const canAdd = Boolean(!readOnly && page && page.sections.length < limits.sections)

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
    if (!visible) return
    const target = event.target as HTMLElement | null
    if (target?.isContentEditable || target?.matches?.('input, textarea, select')) return
    if (event.key === 'Escape' && preview) {
      setPreview(false)
      return
    }
    if (dialog || busyRef.current || readOnly || !page) return
    const key = event.key.toLowerCase()
    if (event.altKey) {
      if (!preview && selected && (event.ctrlKey || event.metaKey) && (key === 'c' || key === 'v')) {
        event.preventDefault()
        if (key === 'c') copyStyle()
        else pasteStyle()
      }
      return
    }
    if (!preview && selected && key === 'f2') {
      event.preventDefault()
      renameLayer(selected)
      return
    }
    if (!(event.metaKey || event.ctrlKey)) return
    if (!preview && selected && (key === 'd' || key === 'h' && event.shiftKey)) {
      event.preventDefault()
      if (key === 'd') add(selected.type, { after: selected.id }, selected)
      else toggleVisibility(selected)
      return
    }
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

  const pendingSave = draftStatus !== 'clean' || status === 'saving' || status === 'error' || access === 'conflict'
  useLayoutEffect(() => {
    if (!pendingSave) return
    function beforeLeaving(event: BeforeUnloadEvent) {
      protectPendingEdit(event, drafts.snapshot() !== 'clean' || workspace.hasUnsaved())
    }
    window.addEventListener('beforeunload', beforeLeaving)
    return () => window.removeEventListener('beforeunload', beforeLeaving)
  }, [drafts, pendingSave])

  async function run(label: string, action: () => Promise<void>, switchesProject = false) {
    if (busyRef.current || !settleDraft()) return
    busyRef.current = true
    if (switchesProject) projectTransition.begin()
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
    setPane('canvas')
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

  function add(type: SectionType, destination: SectionDestination, duplicate?: Section) {
    if (!page || !canAdd || !settleDraft()) return
    const section = duplicate ? { ...structuredClone(duplicate), id: newId(duplicate.type) } : newSection(type)
    const accepted = workspace.edit((project) => updatePage(project, page.id, (current) => insertSection(current, section, destination)))
    if (accepted) {
      revealSection(section.id)
      setPane('canvas')
      setDialog(undefined)
      workspace.setNotice({ kind: 'info', text: sectionInfo[type].label + (duplicate ? ' duplicated.' : ' added.') })
    }
  }

  function change(id: string, path: FieldPath, value: unknown, edit?: TextCommit) {
    if (!page) return false
    return workspace.edit((project) => updateSection(project, page.id, id, (section) => changeContent(section, path, value)), edit)
  }

  function copyStyle() {
    if (!selected || !settleDraft()) return
    setStyleSample(copySectionStyle(selected))
    workspace.setNotice({ kind: 'info', text: 'Style copied. Select another section to paste it.' })
  }

  function pasteStyle() {
    if (!page || !selected || !styleSample || !settleDraft()) return
    workspace.edit(project => updateSection(project, page.id, selected.id, section => pasteSectionStyle(section, styleSample)))
  }

  function renameLayer(section: Section) {
    if (!settleDraft()) return
    setSelectedId(section.id)
    setRename(sectionLabel(section))
    setDialog('layer-name')
  }

  function toggleVisibility(section: Section) {
    if (!page || !settleDraft()) return
    workspace.edit(project => updateSection(project, page.id, section.id, current => ({ ...current, hidden: !current.hidden })))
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
    if (busyRef.current || readOnly || !project || !page || !selected) return
    const { id: projectId } = project
    const { id: sectionId } = selected
    const captured = selected
    try {
      await projectTransition.applyWhenReady(async () => {
        if (file.size > limits.assetBytes) throw new Error('Images can be up to 8 MB.')
        const type = identifyImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
        if (!type) throw new Error('Choose a PNG, JPEG, WebP, or GIF image.')
        const id = newId('image')
        const asset = { id, file: 'assets/' + id + '.' + imageTypes[type], mediaType: type }
        const blob = file.slice(0, file.size, type)
        await checkAsset(blob, asset, true)
        return { asset, blob }
      }, ({ asset, blob }) => {
        const latest = workspace.live.current?.present
        if (latest?.id !== projectId || findSection(latest, page.id, sectionId) !== captured) {
          throw new Error('The section changed while checking the image. Choose the image again.')
        }
        const accepted = workspace.edit((project) => updateSection({ ...project, assets: [...project.assets, asset] }, page.id, sectionId,
          (section) => changeContent(section, path, { assetId: asset.id, alt })), { files: new Map([[asset.id, blob]]) })
        if (!accepted && !workspace.canEdit()) throw new Error('Editing access changed while checking the image. Work on a copy to add it.')
      })
    } catch (error) {
      workspace.setNotice({ kind: 'error', text: message(error) })
    }
  }

  async function handleImport(file: File) {
    await run('Checking project…', async () => {
      const current = workspace.live.current
      const { importArchive } = await import('./archives.ts')
      const bundle = await importArchive(file, file.name, current ? currentBundle(current) : undefined).catch((error) => {
        setDialog(undefined)
        throw new Error(message(error) + ' Fix site.json or choose another project file. Your current project is unchanged.', { cause: error })
      })
      await workspace.replace(bundle, 'import')
      resetView()
    }, true)
  }

  async function handleExport(kind: 'static' | 'editable' | 'design', fromAgent = false) {
    await run('Preparing download…', async () => {
      const current = workspace.live.current
      if (!current) return
      const filename = current.present.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'openpage'
      const { designMarkdown, exportArchive } = await import('./archives.ts')
      if (kind === 'design') saveDownload(designMarkdown(current.present), 'DESIGN.md', 'text/markdown;charset=utf-8')
      else saveDownload(await exportArchive(currentBundle(current), kind), filename + (kind === 'static' ? '-site.zip' : '-project.zip'), 'application/zip')
      const text = kind === 'editable' ? 'Project download prepared. Reimport the ZIP to keep editing.'
        : kind === 'static' ? 'Site download prepared. Extract the entire ZIP, then open index.html or upload the extracted files to a static host.'
          : 'Design guide download prepared.'
      if (fromAgent) setAgentNote(text)
      else {
        setDialog(undefined)
        workspace.setNotice({ kind: 'info', text })
      }
    })
  }

  function editDesignCopy() {
    if (!page) return
    void run('Opening design copy…', async () => {
      await workspace.flush()
      const state = workspace.live.current
      if (!state) return
      const bundle = currentBundle(state)
      const target = bundle.project.pages.find(item => item.id === page.id)
      if (!target) throw new Error('This page is no longer available.')
      const { openDesignCopy } = await import('./designCopy.ts')
      await openDesignCopy(bundle, target, canvasWidth)
    })
  }

  function startTemplate(id: TemplateId) {
    void run('Creating project…', async () => {
      await workspace.replace(await loadTemplate(id), 'new')
      resetView()
    }, true)
  }

  function openLocal(id: string) {
    void run('Opening project…', async () => { await workspace.open(id); resetView() }, true)
  }

  function pickImport() {
    if (!readOnly && settleDraft()) importPicker.current?.click()
  }

  function openAgent() {
    if (!settleDraft()) return
    setAgentNote(undefined)
    setDialog('agent')
  }

  const picker = <input ref={importPicker} hidden type="file" accept=".zip,.json,application/zip,application/json" onChange={(event) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void handleImport(file)
  }} />
  const alert = notice && <div className="notice toast" data-tone={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
    <span>{notice.text}</span><button className="icon-button" aria-label="Dismiss message" onClick={() => workspace.setNotice(null)}><X size={14} /></button>
  </div>
  const launcher = <ProjectLauncher busy={Boolean(busy)} projects={projects} beforeDesign={workspace.flush} onStart={startTemplate} onImport={pickImport} onOpen={openLocal} />
  const storageControl = <StorageControl saved={!!project && status === 'saved' && draftStatus === 'clean' && !readOnly}
    prepare={async () => {
      if (!settleDraft()) throw Error('Finish the current text edit before backup.')
      if (access === 'conflict' && workspace.hasUnsaved()) throw Error('Save your conflicting edits with Work on a copy before backup.')
      await workspace.flush()
    }}
    onRestore={() => { void workspace.refreshProjects() }} />

  if (!history || !project || !page) {
    return <div className="editor editor-launcher"><header className="topbar"><span className="brand"><File size={21} className="brand-mark" aria-hidden="true" />OpenPage</span>
      {storageControl}<button className="text-button" onClick={onAbout}>About OpenPage</button></header>
      <main className="launcher-scroll">
        {status === 'loading' ? <div className="loading" role="status">Opening your workspace…</div> : launcher}
        {busy && <div className="launcher-busy loading" role="status">{busy}</div>}
      </main>
      {picker}{alert}
    </div>
  }
  const label = draftStatus === 'editing' ? 'Editing…' : draftStatus === 'invalid' ? 'Invalid text' : readOnly ? 'Read-only'
    : status === 'saved' ? 'Saved' : status === 'error' ? 'Save failed' : 'Saving…'
  const labelState = draftStatus === 'editing' ? 'saving' : draftStatus === 'invalid' ? 'error' : status
  const assetUrl = (id: string) => urls.get(id)

  return <TextDraftContext value={drafts}><div className={'editor' + (preview || readOnlyView ? ' preview-mode' : '') + (readOnly ? ' tab-locked' : '')}>
    <header className="topbar">
      <button className="brand workspace-home" aria-label="Open workspace" title="Templates and saved projects" disabled={readOnly || Boolean(busy)}
        onClick={() => { if (settleDraft()) setDialog('new') }}><File size={21} className="brand-mark" aria-hidden="true" /><span>OpenPage</span></button>
      <span className="file-divider" aria-hidden="true">/</span>
      <button className="project-heading" title="Rename project" disabled={Boolean(busy) || readOnly} onClick={() => {
        if (settleDraft()) { setRename(project.name); setDialog('rename') }
      }}>
        <span>{project.name}</span><ChevronDown size={15} />
      </button>
      {label !== 'Saved' && <span className="save-state" data-state={labelState} role="status">{label}</span>}
      {storageControl}
      <div className="history-actions" aria-label="Edit history">
        <button className="icon-button" title="Undo (Ctrl/⌘ Z)" aria-label="Undo" disabled={!history.past.length && draftStatus === 'clean' || Boolean(busy) || readOnly} onClick={() => travel('undo')}><Undo2 size={18} /></button>
        <button className="icon-button" title="Redo (Ctrl/⌘ Shift Z)" aria-label="Redo" disabled={!history.future.length || Boolean(busy) || readOnly} onClick={() => travel('redo')}><Redo2 size={18} /></button>
      </div>
      <label className="viewport-picker" title="Artboard width">
        <Monitor size={15} aria-hidden="true" />
        <select aria-label="Artboard width" value={canvasWidth} onChange={event => setCanvasWidth(Number(event.target.value))}>
          <option value={320}>320 px · Small phone</option>
          <option value={390}>390 px · Phone</option>
          <option value={768}>768 px · Tablet</option>
          <option value={1024}>1024 px · Laptop</option>
          <option value={1280}>1280 px · Desktop</option>
        </select>
      </label>
      <div className="top-actions">
        {!readOnly && <button className="secondary" aria-pressed={preview} onClick={() => { if (settleDraft()) setPreview(!preview) }}><Eye size={17} />{preview ? 'Exit preview' : 'Preview'}</button>}
        <button className="primary" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('export') }}><Upload size={16} />Export</button>
      </div>
    </header>
    {readOnly && <div className="tab-safety" role="status"><ShieldAlert size={18} aria-hidden="true" />
      <div><strong>{access === 'conflict' ? 'Editing access moved to another tab' : 'Read-only in this tab'}</strong>
        <span>{access === 'conflict' ? 'This local view is preserved. Download or copy it before reopening the latest saved version.' : 'This project may be open in another tab. Reopen the latest saved version to continue editing here.'}</span></div>
      <div className="tab-safety-actions">
        <button className="secondary" disabled={Boolean(busy)} onClick={() => void handleExport('editable')}>Download project</button>
        <button className="secondary" disabled={Boolean(busy)} onClick={() => void run('Creating a copy…', async () => { await workspace.fork(); resetView() }, true)}>Work on a copy</button>
        <button className="primary" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('reopen') }}>Edit in this tab</button>
      </div>
    </div>}
    {!preview && !readOnlyView && <nav className="pane-switch" aria-label="Editor panels">
      {([{ id: 'layers', label: 'Layers', Icon: Layers }, { id: 'canvas', label: 'Canvas', Icon: Monitor }, { id: 'properties', label: 'Properties', Icon: SlidersHorizontal }] as const)
        .map(({ id, label, Icon }) => <button key={id} aria-pressed={pane === id} onClick={() => { if (settleDraft()) setPane(id) }}><Icon size={15} />{label}</button>)}
    </nav>}
    <main className="workspace" data-pane={pane} inert={Boolean(busy)}>
      {!preview && !readOnlyView && <aside className="sidebar" aria-label="Project and sections" inert={readOnly}>
        <div className="panel-scroll">
          <div className="tabs" aria-label="Project panel">
            <button className={panel === 'sections' ? 'selected' : ''} aria-pressed={panel === 'sections'} onClick={() => setPanel('sections')}>Layers</button>
            <button className={panel === 'theme' ? 'selected' : ''} aria-pressed={panel === 'theme'} onClick={() => setPanel('theme')}>Theme</button>
          </div>
          {panel === 'theme' ? <ThemePanel theme={project.theme} onTheme={(theme) => { if (settleDraft()) workspace.edit((project) => ({ ...project, theme })) }} /> :
            <div className="section-list" aria-label="Sections">
              <div className="layer-page"><File size={15}/>{page.title}</div>
              {page.sections.length === 0 && <p className="muted">No sections yet. Add one to start building.</p>}
              {page.sections.map((section, index) => {
                const Icon = section.id.startsWith('coffee-') ? coffeeIcons[section.type as keyof typeof coffeeIcons] ?? blockIcons[section.type] : blockIcons[section.type]
                const title = sectionLabel(section)
                return <div className={'section-row' + (selected?.id === section.id ? ' selected' : '')
                  + (dragMarker?.target === section.id ? ' drop-target' : '') + (dragMarker?.source === section.id ? ' dragging' : '')}
                  key={section.id} data-section-row={section.id} data-hidden={section.hidden || undefined}>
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
                  <button className="section-select" aria-pressed={selected?.id === section.id} onClick={() => { revealSection(section.id); setPane('canvas') }} onDoubleClick={() => renameLayer(section)} title={title}><Icon size={17} /><span>{title}</span></button>
                  <button className="layer-eye" title={(section.hidden ? 'Show ' : 'Hide ') + title} aria-label={(section.hidden ? 'Show ' : 'Hide ') + title}
                    onClick={() => toggleVisibility(section)}>{section.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                  <div className="section-moves">
                    <button title="Move up" aria-label={'Move ' + title + ' up'} disabled={index === 0 || Boolean(busy)} onClick={() => reorder(section.id, index - 1)}><ArrowUp size={13} /></button>
                    <button title="Move down" aria-label={'Move ' + title + ' down'} disabled={index === page.sections.length - 1 || Boolean(busy)} onClick={() => reorder(section.id, index + 1)}><ArrowDown size={13} /></button>
                  </div>
                </div>
              })}
            </div>}
        </div>
        <div className="panel-actions">
          {tip && <div className="editor-tip">
            <span>Add a section → Edit the content → Download your site</span>
            <button className="icon-button" aria-label="Dismiss editor tip" onClick={() => {
              setTip(false)
              try { localStorage.setItem('openpage-editor-tip-dismissed', 'true') } catch { /* This preference can stay session-only. */ }
            }}><X size={13} /></button>
          </div>}
          <button className="secondary add-section" disabled={!canAdd || Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('library') }}><Plus size={17} />Add section</button>
          <button className="quiet-action" disabled={Boolean(busy)} onClick={() => { if (settleDraft()) setDialog('new') }}><Layers size={15} />Projects &amp; templates</button>
          <button className="quiet-action" disabled={Boolean(busy)} onClick={editDesignCopy} title="Open this page as editable design layers"><PenTool size={15}/>Edit as design</button>
          <button className="quiet-action" disabled={Boolean(busy)} onClick={openAgent}><Sparkles size={15} />Edit with your AI</button>
        </div>
      </aside>}
      <Canvas key={project.id} project={project} page={page} width={canvasWidth} preview={preview || readOnlyView} selected={selected?.id} selectionRequest={selectionRequest}
        shortcutsEnabled={visible && !dialog && !busy && !readOnly} resolveAsset={assetUrl} onManagePages={readOnly || busy ? undefined : () => { if(settleDraft())setDialog('pages') }} onPage={choosePage} onSelect={(id) => { if (selected?.id === id || settleDraft()) setSelectedId(id) }} onEdit={change} onShortcut={shortcut} />
      {!preview && !readOnlyView && <Inspector projectId={project.id} section={selected} resolveAsset={assetUrl}
        onContent={(path, value, edit) => Boolean(selected && (edit || settleDraft()) && change(selected.id, path, value, edit))}
        onStyle={(style) => { if (selected && settleDraft()) workspace.edit((project) => updateSection(project, page.id, selected.id, (section) => ({ ...section, style }))) }}
        onCopyStyle={copyStyle} onPasteStyle={pasteStyle} canPasteStyle={Boolean(styleSample)}
        onRename={() => { if (selected) renameLayer(selected) }} onUpload={upload}
        onSwitchTab={settleDraft}
        onDuplicate={() => { if (selected) add(selected.type, { after: selected.id }, selected) }}
        onDelete={() => {
          if (!selected || !settleDraft()) return
          const at = page.sections.findIndex((section) => section.id === selected.id)
          workspace.edit((project) => updatePage(project, page.id, (page: Page) => ({ ...page, sections: page.sections.filter((section) => section.id !== selected.id) })))
          setSelectedId(page.sections[at + 1]?.id ?? page.sections[at - 1]?.id)
        }} canDuplicate={canAdd} />}
    </main>
    <footer className="statusbar">
      <span><Layers size={15} />{page.sections.length} {page.sections.length === 1 ? 'section' : 'sections'}
        <button className="text-button status-about" onClick={() => { if (settleDraft()) onAbout() }}>About OpenPage</button></span>
      <span>{busy ? <span className="loading" role="status">{busy}</span>
        : draftStatus === 'invalid' ? 'Correct the text or press Escape to discard.'
        : draftStatus === 'editing' ? 'Editing…'
        : readOnly ? 'Read-only in this tab'
        : status === 'saved'
        ? <><CheckCircle2 size={15} />Saved on this device</>
        : status === 'error' ? <button className="secondary retry-save" onClick={() => void run('Saving…', workspace.flush)}>Retry save</button> : label}</span>
    </footer>
    {picker}{alert}
    <datalist id="openpage-page-links">{project.pages.map(p=><option key={p.id} value={'./'+p.slug+'.html'}>{p.title}</option>)}</datalist>
    {dialog === 'pages' && !readOnly && <PageManager project={project} page={page} onClose={()=>setDialog(undefined)}
      onCommit={(next,id)=>{if(!settleDraft()||!workspace.edit(()=>next))return false;choosePage(id);return true}}/>}
    {dialog === 'new' && !readOnly && <Modal title="Workspace" className="launcher-dialog" onClose={() => setDialog(undefined)}>{launcher}</Modal>}
    {dialog === 'library' && !readOnly && <SectionLibrary theme={project.theme}
      selected={selected && { id: selected.id, label: sectionLabel(selected) }} empty={!page.sections.length}
      onClose={() => setDialog(undefined)} onAdd={add} />}
    {dialog === 'export' && <Modal title="Export project" onClose={() => setDialog(undefined)}>
      <div className="option-list">
        <p className="muted">{readOnly ? 'Download this local view as a project ZIP to keep a portable copy.' : 'Projects stay in this browser. Download a project ZIP for a portable backup.'}</p>
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('editable')}><Download size={20} /><span><strong>Download project</strong><small>Editable ZIP with your content, images, and agent instructions.</small></span></button>
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('static')}><FileCode2 size={20} /><span><strong>Download site</strong><small>Standalone ZIP with HTML, CSS, and images.</small></span></button>
        <button className="dialog-option" disabled={Boolean(busy)} onClick={() => void handleExport('design')}><FileText size={20} /><span><strong>DESIGN.md</strong><small>Share the current theme and section structure.</small></span></button>
        <button className="dialog-option" onClick={openAgent}><Sparkles size={20} /><span><strong>Edit with your AI</strong><small>Download the project and copy a prompt for your own agent.</small></span></button>
      </div>
    </Modal>}
    {dialog === 'agent' && <AgentDialog busy={Boolean(busy)} readOnly={readOnly} downloadNote={agentNote}
      onDownload={() => void handleExport('editable', true)} onImport={pickImport} onClose={() => setDialog(undefined)} />}
    {dialog === 'reopen' && <Modal title="Reopen latest project" onClose={() => setDialog(undefined)}>
      <p>Open the latest saved version and move editing access to this tab. Download this local view or work on a copy first if it contains changes you want to keep.</p>
      <button className="primary" disabled={Boolean(busy)} onClick={() => void run('Reopening project…', async () => { await workspace.reopen(); resetView() }, true)}>Reopen latest</button>
    </Modal>}
    {dialog === 'layer-name' && selected && page && !readOnly && <Modal title="Rename layer" onClose={() => setDialog(undefined)}>
      <form onSubmit={event => {
        event.preventDefault()
        if (workspace.edit(project => updateSection(project, page.id, selected.id, section => ({ ...section, layerName: rename.trim() })))) setDialog(undefined)
      }}>
        <label className="field"><span>Layer name</span><input data-initial-focus required maxLength={80} value={rename}
          onFocus={event => event.target.select()} onChange={event => setRename(event.target.value)} /></label>
        <button className="primary" type="submit" disabled={!rename.trim()}>Save name</button>
      </form>
    </Modal>}
    {dialog === 'rename' && !readOnly && <Modal title="Rename project" onClose={() => setDialog(undefined)}>
      <form onSubmit={(event) => {
        event.preventDefault()
        if (workspace.edit((project) => ({ ...project, name: rename.trim() }))) setDialog(undefined)
      }}>
        <label className="field"><span>Project name</span><input data-initial-focus required maxLength={160} value={rename} onChange={(event) => setRename(event.target.value)} /></label>
        <button className="primary" type="submit" disabled={!rename.trim()}>Save name</button>
      </form>
    </Modal>}
  </div></TextDraftContext>
}

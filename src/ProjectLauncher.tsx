import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, BriefcaseBusiness, CalendarDays, ChevronRight, File, Folder, FolderOpen, Grid2X2, Layers, Plus, Search, Shapes, UserRound, X } from 'lucide-react'
import { previewTemplate, templates, type Template, type TemplateId } from './templates.ts'
import { TemplatePreview } from './TemplatePreview.tsx'
import type { Bundle } from './model.ts'
import { renderPage } from './render.ts'
import type { ProjectEntry } from './storage.ts'
import { usePreviewAssets, VisualPreview } from './VisualPreview.tsx'

const categories = { Portfolio: UserRound, Studio: Shapes, Business: BriefcaseBusiness, Editorial: BookOpen, Events: CalendarDays }
type Category = keyof typeof categories

function TemplateCard({ template, busy, onPreview }: {
  template: Template; busy: boolean; onPreview: (template: Template, bundle: Bundle) => void
}) {
  const card = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  const [attempt, retry] = useState(0)
  const wantsPreview = useRef(false)
  const showPreview = useRef(onPreview)
  useEffect(() => { showPreview.current = onPreview }, [onPreview])
  const [failed, setFailed] = useState(false)
  const [bundle, setBundle] = useState<Bundle>()
  const urls = usePreviewAssets(bundle)
  useEffect(() => {
    if (!card.current || !('IntersectionObserver' in window)) { setVisible(true); return }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect() }
    }, { rootMargin: '260px' })
    observer.observe(card.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) return
    let active = true
    setFailed(false)
    void previewTemplate(template.id).then((data) => {
      if (!active) return
      setBundle(data)
      if (wantsPreview.current) {
        wantsPreview.current = false
        showPreview.current(template, data)
      }
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [template, visible, attempt])
  const html = useMemo(() => bundle ? renderPage(bundle.project, bundle.project.pages[0], {
    mode: 'preview', assetUrl: (id) => urls.get(id),
  }) : '', [bundle, urls])
  return <article className="catalog-card" ref={card}>
    <div className="catalog-mat" data-template={template.id}>
      {html ? <VisualPreview html={html} kind="template" /> : <span>{!failed && 'Loading preview…'}<span role="status">{failed && 'Preview unavailable'}</span></span>}
    </div>
    <h3>{template.name}</h3><p>{template.category} · {template.description}</p>
    <button type="button" className="catalog-hit" disabled={busy} onFocus={() => setVisible(true)}
      aria-label={(failed ? 'Retry ' : 'Preview ') + template.name} onClick={() => {
        if (bundle) { onPreview(template, bundle); return }
        wantsPreview.current = true
        setVisible(true)
        if (failed) retry(attempt + 1)
      }}>
      <span>{failed ? 'Retry' : 'Preview'} <ArrowUpRight size={14} /></span>
    </button>
  </article>
}

export function ProjectLauncher({ busy, projects, onStart, onImport, onOpen }: {
  busy: boolean; projects: ProjectEntry[]; onStart: (id: TemplateId) => void; onImport: () => void; onOpen: (id: string) => void
}) {
  const [saved, setSaved] = useState(false)
  const [category, setCategory] = useState<Category>()
  const [query, setQuery] = useState('')
  const [preview, setPreview] = useState<{ template: Template; bundle: Bundle }>()
  const term = query.toLowerCase().trim()
  const filtered = templates.filter(t => (!category || t.category === category) && [t.name,t.category,t.description].join(' ').toLowerCase().includes(term))
  const matches = projects.filter(p => p.name.toLowerCase().includes(term))
  function browse(next?: Category) { setSaved(false); setCategory(next); setQuery('') }
  return <div className="catalog">
    <nav className="catalog-rail" aria-label="Workspace">
      <h2>Workspace</h2>
      <div className="rail-destinations">
        <button aria-pressed={!saved && !category} onClick={() => browse()}><Grid2X2 />All templates</button>
        <button aria-pressed={saved} onClick={() => { setSaved(true); setQuery('') }}><Folder />Saved projects</button>
      </div>
      <div className="rail-categories" role="group" aria-label="Template categories">
        {Object.entries(categories).map(([label,Icon]) => <button key={label} aria-pressed={!saved && category === label}
          onClick={() => browse(label as Category)}><Icon />{label}</button>)}
      </div>
    </nav>
    <section className="catalog-main" aria-label={saved ? 'Saved projects' : 'Template gallery'}>
      <div className="catalog-heading"><h1>{saved ? 'Saved projects' : category ?? 'Templates'}</h1>
        <div className="catalog-actions">
          <button className="secondary" disabled={busy} onClick={onImport}><FolderOpen size={16}/>Open project</button>
          <button className="primary" disabled={busy} onClick={() => onStart('blank')}><Plus size={17}/>Start blank</button>
        </div>
      </div>
      <label className="catalog-search"><Search size={17}/><input type="search" aria-label={saved ? 'Search projects' : 'Search templates'}
        placeholder={saved ? 'Search projects' : 'Search templates'} value={query} onChange={e=>setQuery(e.target.value)}/>
        {query && <button type="button" aria-label="Clear search" onClick={()=>setQuery('')}><X size={15}/></button>}
      </label>
      {saved ? <><p className="catalog-note">Projects saved in this browser. Download a project ZIP to keep a backup.</p>
        {matches.length ? <div className="saved-files">{matches.map(p=><button key={p.id} onClick={()=>onOpen(p.id)} disabled={busy}>
          <File size={18}/><strong>{p.name}</strong><span>{new Date(p.updated).toLocaleDateString()}</span><ChevronRight size={15}/></button>)}</div>
        : <p className="catalog-empty">{projects.length ? 'No matching projects.' : 'Your saved projects will appear here.'}</p>}</> :
        filtered.length ? <div className="catalog-grid">{filtered.map(template=><TemplateCard key={template.id} template={template} busy={busy}
          onPreview={(template,bundle)=>setPreview({template,bundle})}/>)}</div> :
        <div className="catalog-empty"><Layers size={22}/><h3>No matching templates</h3><button className="secondary" onClick={()=>browse()}>Show all templates</button></div>}
    </section>
    {preview && <TemplatePreview {...preview} busy={busy} onClose={()=>setPreview(undefined)} onUse={()=>onStart(preview.template.id)}/>}
  </div>
}

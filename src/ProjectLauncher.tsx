import { useEffect, useMemo, useState } from 'react'
import { File, FolderOpen, LayoutGrid, Monitor, Smartphone } from 'lucide-react'
import { Modal } from './Modal.tsx'
import type { Bundle } from './model.ts'
import { renderPage } from './render.ts'
import type { ProjectEntry } from './storage.ts'
import { previewTemplate, templates, type TemplateId } from './templates.ts'
import { usePreviewAssets, VisualPreview } from './VisualPreview.tsx'

const cards = templates.filter((template) => template.id !== 'blank')
type Template = (typeof cards)[number]
type LoadedTemplate = { bundle?: Bundle; error?: string }

function TemplateCard({ template, loaded, busy, onPreview, onUse }: {
  template: Template; loaded?: LoadedTemplate; busy: boolean; onPreview: () => void; onUse: () => void
}) {
  const bundle = loaded?.bundle
  const urls = usePreviewAssets(bundle)
  const html = useMemo(() => bundle
    ? renderPage(bundle.project, bundle.project.pages[0], { mode: 'preview', assetUrl: (id) => urls.get(id) })
    : '', [bundle, urls])
  return <article className="template-card">
    {html ? <VisualPreview html={html} kind="template" /> :
      <div className="visual-preview template-miniature preview-placeholder">
        {!loaded?.error && 'Loading preview…'}
        <span role="status">{loaded?.error}</span>
      </div>}
    <div className="template-card-info">
      <div><h3>{template.name}</h3><p>{template.description}</p></div>
      <div className="template-card-actions">
        <button className="secondary" aria-label={'Preview ' + template.name} disabled={!bundle || busy} onClick={onPreview}>Preview</button>
        <button className="primary" aria-label={'Use template ' + template.name} disabled={!bundle || busy} onClick={onUse}>Use template</button>
      </div>
    </div>
  </article>
}

function TemplatePreview({ template, bundle, busy, onClose, onUse }: {
  template: Template; bundle: Bundle; busy: boolean; onClose: () => void; onUse: () => void
}) {
  const [mobile, setMobile] = useState(false)
  const [pageId, setPageId] = useState(bundle.project.pages[0].id)
  const urls = usePreviewAssets(bundle)
  const page = bundle.project.pages.find((item) => item.id === pageId) ?? bundle.project.pages[0]
  const html = useMemo(() => renderPage(bundle.project, page, { mode: 'preview', assetUrl: (id) => urls.get(id) }), [bundle, page, urls])
  return <Modal title={template.name + ' preview'} onClose={onClose} className="template-preview-dialog"
    footer={<button className="primary" disabled={busy} onClick={onUse}>Use this template</button>}>
    <div className="template-preview-controls">
      <span>Read-only template preview</span>
      <div className="device-switch" role="group" aria-label="Preview viewport">
        <button aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={16} /> Desktop</button>
        <button aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={16} /> Mobile</button>
      </div>
      {bundle.project.pages.length > 1 && <label>Page <select value={pageId} onChange={(event) => setPageId(event.target.value)}>
        {bundle.project.pages.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>}
    </div>
    <div className={'template-preview-stage' + (mobile ? ' mobile' : '')}>
      <iframe title={template.name + ' ' + (mobile ? 'mobile' : 'desktop') + ' preview'} sandbox="allow-same-origin" srcDoc={html}
        onLoad={(event) => {
          const doc = event.currentTarget.contentDocument
          if (!doc) return
          // Keep the sample scrollable and prevent external navigation from a preview.
          for (const anchor of doc.querySelectorAll('a')) anchor.removeAttribute('href')
        }} />
    </div>
  </Modal>
}

export function ProjectLauncher({ busy, projects, onStart, onImport, onOpen }: {
  busy: boolean; projects: ProjectEntry[]; onStart: (id: TemplateId) => void; onImport: () => void; onOpen: (id: string) => void
}) {
  const [loaded, setLoaded] = useState<Partial<Record<Template['id'], LoadedTemplate>>>({})
  const [preview, setPreview] = useState<Template>()
  useEffect(() => {
    let active = true
    for (const template of cards) {
      void previewTemplate(template.id).then((bundle) => {
        if (active) setLoaded((current) => ({ ...current, [template.id]: { bundle } }))
      }).catch(() => {
        if (active) setLoaded((current) => ({ ...current, [template.id]: { error: 'Preview unavailable. Reopen the launcher to retry.' } }))
      })
    }
    return () => { active = false }
  }, [])
  const bundle = preview ? loaded[preview.id]?.bundle : undefined
  return <div className="project-launcher">
    <header className="launcher-heading">
      <h1>What will you build?</h1>
      <p>Start fresh, choose a template, or open a project you already have.</p>
    </header>
    <div className="launcher-actions">
      <article className="launcher-card"><File aria-hidden="true" />
        <h2>Start blank</h2><p>An empty page, ready for your ideas.</p>
        <button className="primary" disabled={busy} onClick={() => onStart('blank')}>Start blank</button>
      </article>
      <article className="launcher-card"><LayoutGrid aria-hidden="true" />
        <h2>Choose a template</h2><p>Preview a complete site before you start.</p>
        <button className="secondary" onClick={() => document.getElementById('launcher-templates')?.focus()}>Choose a template</button>
      </article>
      <article className="launcher-card"><FolderOpen aria-hidden="true" />
        <h2>Open project</h2><p>Import an OpenPage ZIP or site.json.</p>
        <button className="secondary" disabled={busy} onClick={onImport}>Open project</button>
      </article>
    </div>
    {projects.length > 0 && <label className="launcher-saved">Saved on this device
      <select value="" disabled={busy} onChange={(event) => onOpen(event.target.value)}>
        <option value="" disabled>Choose a local project</option>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
    </label>}
    <section className="launcher-templates" id="launcher-templates" tabIndex={-1} aria-labelledby="launcher-template-heading">
      <h2 id="launcher-template-heading">Start with a template</h2>
      <div className="template-grid">
        {cards.map((template) => <TemplateCard key={template.id} template={template} loaded={loaded[template.id]} busy={busy}
          onPreview={() => setPreview(template)} onUse={() => onStart(template.id)} />)}
      </div>
    </section>
    <p className="launcher-footnote">Projects stay in this browser. Download a project ZIP to keep a backup.</p>
    {preview && bundle && <TemplatePreview template={preview} bundle={bundle} busy={busy}
      onClose={() => setPreview(undefined)} onUse={() => onStart(preview.id)} />}
  </div>
}

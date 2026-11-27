import { useMemo, useState } from 'react'
import { Monitor, PenTool, Smartphone } from 'lucide-react'
import { Modal } from './Modal.tsx'
import type { Bundle } from './model.ts'
import type { Template } from './templates.ts'
import { renderPage } from './render.ts'
import { usePreviewAssets } from './VisualPreview.tsx'

export function TemplatePreview({ template, bundle, busy, onClose, onUse, beforeDesign }: {
  template: Template; bundle: Bundle; busy: boolean; onClose: () => void; onUse: () => void; beforeDesign: () => Promise<unknown>
}) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  const [mobile, setMobile] = useState(false)
  const [pageId, setPageId] = useState(bundle.project.pages[0].id)
  const urls = usePreviewAssets(bundle)
  const page = bundle.project.pages.find((item) => item.id === pageId) ?? bundle.project.pages[0]
  const html = useMemo(() => renderPage(bundle.project, page, { mode: 'preview', assetUrl: (id) => urls.get(id) }), [bundle, page, urls])
  async function openInStudio() {
    setOpening(true)
    setError('')
    try {
      await beforeDesign()
      const { openDesignCopy } = await import('./designCopy.ts')
      await openDesignCopy(bundle, page, mobile ? 390 : 1280)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open the design copy.')
    } finally {
      setOpening(false)
    }
  }

  return <Modal title={template.name + ' preview'} onClose={onClose} className="template-preview-dialog"
    footer={<><button className="secondary" disabled={busy || opening} onClick={() => void openInStudio()}>
      <PenTool size={15}/>{opening ? 'Opening studio…' : 'Open in design studio'}</button>
      <button className="primary" disabled={busy || opening} onClick={onUse}>Use this template</button></>}>
    {error && <p role="alert">{error}</p>}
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

import { useRef, useState } from 'react'
import { Clipboard, Download, Upload } from 'lucide-react'
import { agentPrompt } from './agentHandoff.ts'
import { Modal } from './Modal.tsx'

export function AgentDialog({ busy, readOnly, downloadNote, onDownload, onImport, onClose }: {
  busy: boolean; readOnly: boolean; downloadNote?: string; onDownload: () => void; onImport: () => void; onClose: () => void
}) {
  const prompt = useRef<HTMLTextAreaElement>(null)
  const [copyNote, setCopyNote] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(agentPrompt)
      setCopyNote('Prompt copied.')
    } catch {
      prompt.current?.focus()
      prompt.current?.select()
      setCopyNote('Clipboard is unavailable. Copy the selected prompt manually.')
    }
  }
  return <Modal title="Edit with your AI" onClose={onClose} className="agent-dialog">
    <p>Download your project, give the ZIP to your own agent, request supported changes, then import the returned ZIP.</p>
    <ol>
      <li><strong>Download project.</strong> The ZIP includes your images, the project format, and instructions for your agent.</li>
      <li><strong>Copy prompt.</strong> Add the changes you want and give the prompt and ZIP to your agent.</li>
      <li><strong>Import result.</strong> OpenPage validates the returned document, links, and resources before opening it.</li>
    </ol>
    <label className="field">Prompt for your agent<textarea ref={prompt} readOnly rows={6} value={agentPrompt} /></label>
    <div className="agent-actions">
      <button className="primary" disabled={busy} onClick={onDownload}><Download size={16} />Download project</button>
      <button className="secondary" onClick={() => void copy()}><Clipboard size={16} />Copy prompt</button>
      <button className="secondary" disabled={busy || readOnly} onClick={onImport}><Upload size={16} />Import result</button>
    </div>
    {copyNote && <p className="agent-feedback" role="status">{copyNote}</p>}
    {downloadNote && <p className="agent-feedback" role="status">{downloadNote}</p>}
  </Modal>
}

import { useState } from 'react'
import { Modal } from './Modal.tsx'
import { limits, type Project, type Page } from './model.ts'
import { inboundLinks, insertPage, removePage, renamePage, suggestSlug } from './pages.ts'

type Mode = 'edit' | 'new' | 'duplicate' | 'delete'
export function PageManager({
  project,
  page,
  onCommit,
  onClose
}: {
  project: Project
  page: Page
  onCommit: (project: Project, id: string) => boolean
  onClose: () => void
}) {
  const [mode, setMode] = useState<Mode>('edit'),
    [id, setId] = useState(page.id)
  const current = project.pages.find((p) => p.id === id) ?? page
  const [title, setTitle] = useState(current.title),
    [slug, setSlug] = useState(current.slug),
    [manual, setManual] = useState(true)
  const [replacement, setReplacement] = useState(project.pages[0].id),
    [error, setError] = useState('')
  const home = current.id === project.pages[0].id,
    full = project.pages.length >= limits.pages
  function begin(next: Mode, p: Page = current) {
    const name = next === 'new' ? '' : next === 'duplicate' ? p.title.slice(0, 155) + ' copy' : p.title
    setId(p.id)
    setMode(next)
    setTitle(name)
    setSlug(next === 'new' ? '' : next === 'duplicate' ? suggestSlug(name, project.pages) : p.slug)
    setManual(next === 'edit')
    setError('')
  }
  function submit() {
    try {
      let next: Project,
        activeId = current.id
      if (mode === 'delete') {
        activeId = replacement
        next = removePage(project, current.id, replacement)
      } else if (mode === 'edit') next = renamePage(project, current.id, title, slug)
      else {
        const inserted = insertPage(project, title, slug, mode === 'duplicate' ? current : undefined)
        next = inserted.project
        activeId = inserted.page.id
      }
      if (onCommit(next, activeId)) onClose()
      else setError('Could not apply the changes. Check project size and editing access.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const count = mode === 'delete' ? inboundLinks(project, current) : 0
  return (
    <Modal title="Pages" onClose={onClose} className="page-manager">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {mode === 'edit' && (
          <div className="page-manage-row">
            <label className="field">
              <span>Page</span>
              <select
                value={id}
                onChange={(e) => begin('edit', project.pages.find((p) => p.id === e.target.value)!)}
              >
                {project.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="secondary" disabled={full} onClick={() => begin('new')}>
              Add page
            </button>
          </div>
        )}
        {mode === 'delete' ? (
          <>
            <p>
              Delete “{current.title}” and its {current.sections.length} sections?
            </p>
            {count > 0 && (
              <label className="field">
                <span>
                  Redirect {count} incoming {count === 1 ? 'link' : 'links'} to
                </span>
                <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
                  {project.pages
                    .filter((p) => p.id !== id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </>
        ) : (
          <>
            <label className="field">
              <span>Page title</span>
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  if (!manual) setSlug(suggestSlug(e.target.value, project.pages))
                }}
              />
            </label>
            <label className="field">
              <span>Filename</span>
              <span className="page-filename">
                <input
                  required
                  maxLength={64}
                  value={slug}
                  disabled={mode === 'edit' && home}
                  onChange={(e) => {
                    setManual(true)
                    setSlug(e.target.value)
                  }}
                />
                <span>.html</span>
              </span>
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="page-manage-actions">
          {mode === 'edit' ? (
            <>
              <button
                type="button"
                className="secondary"
                disabled={full}
                onClick={() => begin('duplicate')}
              >
                Duplicate
              </button>
              <button type="button" className="secondary" disabled={home} onClick={() => begin('delete')}>
                Delete
              </button>
            </>
          ) : (
            <button type="button" className="secondary" onClick={() => begin('edit')}>
              Cancel
            </button>
          )}
          <button className="primary" type="submit">
            {mode === 'delete'
              ? 'Delete page'
              : mode === 'new'
                ? 'Create page'
                : mode === 'duplicate'
                  ? 'Create copy'
                  : 'Save page'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

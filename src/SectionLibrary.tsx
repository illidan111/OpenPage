import { useState } from 'react'
import { Info } from 'lucide-react'
import { Modal } from './Modal.tsx'
import { sectionInfo, type SectionDestination, type SectionType, type Theme } from './model.ts'
import { SectionPreview } from './VisualPreview.tsx'

const categories = [
  { label: 'All', types: ['nav', 'hero', 'features', 'gallery', 'pricing', 'testimonials', 'faq', 'contact'] },
  { label: 'Structure', types: ['nav', 'hero', 'contact'] },
  { label: 'Content', types: ['features', 'gallery', 'faq'] },
  { label: 'Offers & proof', types: ['pricing', 'testimonials'] },
] satisfies { label: string; types: SectionType[] }[]

export function SectionLibrary({ theme, selected, empty, onClose, onAdd }: {
  theme: Theme; selected?: { id: string; label: string }; empty: boolean; onClose: () => void
  onAdd: (type: SectionType, destination: SectionDestination) => void
}) {
  const [category, setCategory] = useState(0)
  const [destination, setDestination] = useState<'start' | 'end' | 'after'>(selected ? 'after' : 'end')
  return <Modal title="Add a section" onClose={onClose} className="section-library"
    footer={<p><Info size={16} aria-hidden="true" /> The new section will be selected. Undo removes it.</p>}>
    <div className="library-controls">
      <label className="library-insert">Insert <select value={destination} onChange={(event) => setDestination(event.target.value as typeof destination)}>
        {empty ? <option value="end">Empty page</option> : <>
          {selected && <option value="after">After {selected.label}</option>}
          <option value="start">Start of page</option>
          <option value="end">End of page</option>
        </>}
      </select></label>
      <div className="library-categories" role="group" aria-label="Section category">
        {categories.map((item, index) => <button key={item.label} className={index === category ? 'primary' : 'secondary'}
          aria-pressed={index === category} onClick={() => setCategory(index)}>{item.label}</button>)}
      </div>
    </div>
    <div className="library-grid">
      {categories[category].types.map((type) => {
        const info = sectionInfo[type]
        return <article className="library-card" key={type}>
          <SectionPreview theme={theme} type={type} />
          <div><span><h3>{info.label}</h3><small>{info.description}</small></span>
            <button className="secondary" aria-label={'Add ' + info.label}
              onClick={() => onAdd(type, destination === 'after' && selected ? { after: selected.id } : destination === 'start' ? 'start' : 'end')}>Add</button>
          </div>
        </article>
      })}
    </div>
  </Modal>
}

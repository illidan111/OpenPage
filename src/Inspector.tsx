import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, ClipboardPaste, Copy, Image as ImageIcon, Pencil, Plus, Trash2, WrapText } from 'lucide-react'
import { alignments, fonts, hasAutoLayout, layoutGaps, radii, sectionInfo, spacings, tones, valueAt, type FieldPath, type Link, type Section, type SectionStyle, type SiteImage, type Theme } from './model.ts'
import { hasThemeOverrides, resetThemeOverrides, selectPreset, themeInfo, themeTokens } from './themes.ts'
import { useTextDrafts, type TextCommit } from './textDrafts.ts'
import { SectionPreview } from './VisualPreview.tsx'

type FieldCommit = (value: string, edit: TextCommit) => boolean
type FieldElement = HTMLInputElement | HTMLTextAreaElement
type TextFieldProps = { label: string; value: string; max?: number; multiline?: boolean; hint?: string; list?:string; onCommit: FieldCommit }

function TextField({ label, value, max = 160, multiline, hint, list, onCommit }: TextFieldProps) {
  const drafts = useTextDrafts()
  const [draft, setDraft] = useState(value)
  const [invalid, setInvalid] = useState(false)
  const group = useRef<object>({})
  const composing = useRef(false)
  const accepted = useRef(value)
  const input = useRef<FieldElement | null>(null)
  const commitLatest = useRef(onCommit)
  useLayoutEffect(() => { commitLatest.current = onCommit })
  useLayoutEffect(() => {
    accepted.current = value
    if (!drafts.owns(group.current)) setDraft(value)
  }, [drafts, value])

  function revert() {
    setDraft(accepted.current)
    setInvalid(false)
  }

  function stage(text: string) {
    const session = group.current
    setDraft(text)
    setInvalid(false)
    if (text === accepted.current) {
      drafts.discard(session)
      return
    }
    const staged = drafts.stage({
      group: session,
      composing: composing.current,
      commit(report) {
        const success = commitLatest.current(text, { group: session, report })
        if (success) accepted.current = text
        setInvalid(!success)
        return success
      },
      focus() {
        if (document.hasFocus()) input.current?.focus({ preventScroll: true })
      },
    })
    if (!staged) revert()
  }

  const handlers = {
    ref: (element: FieldElement | null) => { input.current = element },
    maxLength: max,
    value: draft,
    'aria-invalid': invalid || undefined,
    onFocus: () => { if (!drafts.owns(group.current)) group.current = {} },
    onChange: (event: React.ChangeEvent<FieldElement>) => stage(event.target.value),
    onCompositionStart: (event: React.CompositionEvent<FieldElement>) => {
      composing.current = true
      stage(event.currentTarget.value)
    },
    onCompositionEnd: (event: React.CompositionEvent<FieldElement>) => {
      composing.current = false
      stage(event.currentTarget.value)
    },
    onBlur: (event: React.FocusEvent<FieldElement>) => {
      if (composing.current) {
        composing.current = false
        stage(event.currentTarget.value)
      }
      drafts.finish(group.current)
    },
    onKeyDown: (event: React.KeyboardEvent<FieldElement>) => {
      if (event.nativeEvent.isComposing || composing.current) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        drafts.discard(group.current)
        revert()
        event.currentTarget.blur()
      }
      if (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        event.currentTarget.blur()
      }
    },
  }
  return <label className="field"><span>{label}</span>
    {multiline ? <textarea rows={2} {...handlers} /> : <input type="text" list={list} {...handlers} />}
    {hint && <small>{hint}</small>}
  </label>
}

function Choice<T extends string>({ label, value, values, onChange }: { label: string; value?: T; values: readonly T[]; onChange: (value?: T) => void }) {
  return <label className="field"><span>{label}</span><select value={value ?? ''} onChange={(event) => onChange(event.target.value as T || undefined)}>
    <option value="">Default</option>
    {values.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
  </select></label>
}

function ColorField({ label, value, onCommit }: { label: string; value: string; onCommit: (color: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  useEffect(() => {
    const element = input.current
    if (!element) return
    const commit = () => {
      const color = element.value
      if (color.toLowerCase() !== value.toLowerCase()) onCommit(color)
    }
    element.addEventListener('change', commit)
    return () => element.removeEventListener('change', commit)
  }, [value, onCommit])
  return <label className="field style-option"><span>{label}</span>
    <input ref={input} type="color" value={draft} onChange={(event) => setDraft(event.target.value)} />
    <code>{draft.toUpperCase()}</code>
  </label>
}

export function ThemePanel({ theme, onTheme }: { theme: Theme; onTheme: (theme: Theme) => void }) {
  const tokens = themeTokens(theme)
  const customized = hasThemeOverrides(theme)
  const colors = ['background', 'text', 'accent', 'surface'] as const
  return <div className="theme-panel">
    <p className="muted">Custom settings are kept when you switch themes.</p>
    <div className="option-list">
      {Object.entries(themeInfo).map(([id, preset]) => {
        const active = theme.preset === id
        const themeId = id as Theme['preset']
        return <div className={'theme-card' + (active ? ' active' : '')} key={id}>
          <SectionPreview theme={{ preset: themeId }} type="hero" />
          <button className={'theme-option' + (active ? ' selected' : '')} aria-pressed={active} onClick={() => onTheme(selectPreset(theme, themeId))}>
            <span><strong>{preset.label}</strong><small>{preset.description}</small></span>
            {active && customized && <span className="theme-custom-badge">Custom settings</span>}
          </button>
        </div>
      })}
    </div>
    <h3>Colors</h3>
    <div className="color-options">
      {colors.map((key) => <ColorField key={key} label={key[0].toUpperCase() + key.slice(1)} value={tokens[key]}
        onCommit={(color) => onTheme({ ...theme, colors: { ...theme.colors, [key]: color } })} />)}
    </div>
    <div className="field-grid">
      <Choice label="Display font" value={theme.font} values={fonts} onChange={(font) => onTheme({ ...theme, font })} />
      <Choice label="Spacing" value={theme.spacing} values={spacings} onChange={(spacing) => onTheme({ ...theme, spacing })} />
      <Choice label="Corners" value={theme.radius} values={radii} onChange={(radius) => onTheme({ ...theme, radius })} />
    </div>
    {customized && <div className="theme-reset">
      <p className="muted">Restore this preset’s default colors, font, spacing, and corners. Section settings stay in place.</p>
      <button className="secondary" onClick={() => onTheme(resetThemeOverrides(theme))}>Reset custom theme settings</button>
    </div>}
  </div>
}

type ImageUpload = (path: FieldPath, file: File, alt: string) => Promise<void>

function ImageField({ title, image, src, onUpload, onAlt, onRemove }: {
  title: string; image?: SiteImage; src?: string; onUpload: (file: File, alt: string) => Promise<void>; onAlt?: FieldCommit; onRemove?: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  return <div className="inspector-group image-field">
    <strong>{title}</strong>
    {src && <img className="image-preview" src={src} alt={image?.alt ?? ''} />}
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
      onChange={async (event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setLoading(true)
        try { await onUpload(file, image?.alt ?? '') } finally { setLoading(false) }
      }} />
    <button className="secondary" disabled={loading} onClick={() => input.current?.click()}>
      <ImageIcon size={16} /> {loading ? 'Checking image…' : image ? 'Replace image' : 'Add image'}
    </button>
    {image && onAlt && <TextField label="Alt text" value={image.alt} multiline max={500} onCommit={onAlt} />}
    {image && onRemove && <button className="secondary danger" onClick={onRemove}><Trash2 size={14} /> Remove image</button>}
  </div>
}

function Item({ label, onRemove, children }: { label: string; onRemove: () => void; children: ReactNode }) {
  return <div className="inspector-group item-group">
    <div className="group-heading"><strong>{label}</strong><button className="icon-button danger" aria-label={'Remove ' + label.toLowerCase()} title={'Remove ' + label.toLowerCase()} onClick={onRemove}><Trash2 size={14} /></button></div>
    {children}
  </div>
}

function AddItem({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button className="secondary add-item" disabled={disabled} onClick={onClick}><Plus size={15} />{label}</button>
}

type InspectorProps = {
  projectId: string
  section?: Section
  resolveAsset: (id: string) => string | undefined
  onContent: (path: FieldPath, value: unknown, edit?: TextCommit) => boolean
  onStyle: (style: SectionStyle) => void
  onUpload: ImageUpload
  canPasteStyle: boolean
  onCopyStyle: () => void
  onPasteStyle: () => void
  onRename: () => void
  onDuplicate: () => void
  onDelete: () => void
  onSwitchTab: () => boolean
  canDuplicate: boolean
}

function ContentFields({ section, resolveAsset, onContent, onUpload }: Pick<InspectorProps, 'resolveAsset' | 'onContent' | 'onUpload'> & { section: Section }) {
  const { content } = section
  const field = (label: string, path: FieldPath, multiline = false, max = multiline ? 3000 : 160, hint?: string) => (
    <TextField key={path.join('.')} label={label} list={path.at(-1)==='href'?'openpage-page-links':undefined} value={String(valueAt(content, path) ?? '')} multiline={multiline} max={max} hint={hint} onCommit={(value, edit) => onContent(path, value, edit)} />
  )
  const heading = () => <>{field('Heading', ['heading'])}{field('Introduction', ['intro'], true)}</>
  const linkFields = (path: FieldPath, name = 'Button') => <>
    {field(name + ' label', [...path, 'label'])}
    {field(name + ' link', [...path, 'href'], false, 2048)}
  </>
  const defaultLink = { label: 'Contact us', href: 'mailto:hello@example.com' }
  const optionalLink = (path: FieldPath, label: string, show: boolean) => show
    ? <Item label={label} onRemove={() => onContent(path, undefined)}>{linkFields(path, label)}</Item>
    : <AddItem label={'Add ' + label.toLowerCase()} onClick={() => onContent(path, defaultLink)} />
  const list = <T,>(values: T[], path: FieldPath, name: string, max: number, starter: T, fields: (value: T, index: number) => ReactNode) => (
    <div className="inspector-group">
      {values.map((value, index) => <Item key={index} label={name + ' ' + (index + 1)} onRemove={() => onContent(path, values.filter((_, at) => at !== index))}>
        {fields(value, index)}
      </Item>)}
      <AddItem label={'Add ' + name.toLowerCase()} disabled={values.length >= max} onClick={() => onContent(path, [...values, starter])} />
    </div>
  )
  const links = (values: Link[]) => list(values, ['links'], 'Link', 12, defaultLink, (_, index) => linkFields(['links', index], 'Link'))
  switch (section.type) {
    case 'nav':
      return <>{field('Brand name', ['brand'])}{links(section.content.links)}</>
    case 'hero': {
      const { image, primary, secondary } = section.content
      return <>
        {field('Heading', ['heading'], true, 160)}
        {field('Description', ['body'], true)}
        {primary ? <>{linkFields(['primary'])}<button className="secondary danger small-action" onClick={() => onContent(['primary'], undefined)}>Remove button</button></> : <AddItem label="Add primary button" onClick={() => onContent(['primary'], defaultLink)} />}
        <ImageField title="Image" image={image} src={image && resolveAsset(image.assetId)} onUpload={(file, alt) => onUpload(['image'], file, alt)}
          onAlt={(alt, edit) => onContent(['image', 'alt'], alt, edit)} onRemove={() => onContent(['image'], undefined)} />
        <details className="inspector-group"><summary>More hero options</summary>
          {field('Eyebrow', ['eyebrow'], false, 100)}
          {optionalLink(['secondary'], 'Secondary button', Boolean(secondary))}
        </details>
      </>
    }
    case 'features':
      return <>{heading()}{list(section.content.items, ['items'], 'Feature', 12, { title: 'New feature', body: '' }, (_, index) => <>
        {field('Title', ['items', index, 'title'])}{field('Description', ['items', index, 'body'], true)}
      </>)}</>
    case 'gallery':
      return <>{heading()}
        {section.content.items.map((image, index, items) => <ImageField key={index} title={'Image ' + (index + 1)} image={image} src={resolveAsset(image.assetId)}
          onUpload={(file, alt) => onUpload(['items', index], file, alt)} onAlt={(alt, edit) => onContent(['items', index, 'alt'], alt, edit)}
          onRemove={() => onContent(['items'], items.filter((_, at) => at !== index))} />)}
        {section.content.items.length < 24 && <ImageField title="Gallery image" onUpload={(file, alt) => onUpload(['items', section.content.items.length], file, alt)} />}
      </>
    case 'pricing':
      return <>{heading()}{list(section.content.items, ['items'], 'Plan', 8, { name: 'New plan', price: '', description: '', features: [] }, (item, index) => <>
        {field('Plan name', ['items', index, 'name'])}{field('Price', ['items', index, 'price'], false, 100)}
        {field('Description', ['items', index, 'description'], true)}
        <TextField label="Features" value={item.features.join('\n')} multiline max={2400} hint="One feature per line"
          onCommit={(value, edit) => onContent(['items', index, 'features'], value.split('\n').map((line) => line.trim()).filter(Boolean), edit)} />
        {optionalLink(['items', index, 'action'], 'Plan button', Boolean(item.action))}
      </>)}</>
    case 'testimonials':
      return <>{heading()}{list(section.content.items, ['items'], 'Testimonial', 12, { quote: '', name: '' }, (_, index) => <>
        {field('Quote', ['items', index, 'quote'], true)}{field('Name', ['items', index, 'name'])}{field('Role', ['items', index, 'role'])}
      </>)}</>
    case 'faq':
      return <>{heading()}{list(section.content.items, ['items'], 'Question', 24, { question: 'New question', answer: '' }, (_, index) => <>
        {field('Question', ['items', index, 'question'])}{field('Answer', ['items', index, 'answer'], true)}
      </>)}</>
    case 'contact':
      return <>
        {field('Heading', ['heading'])}{field('Description', ['body'], true)}
        {field('Email address', ['email'], false, 254)}{field('Phone number', ['phone'], false, 64)}
        {field('Street address', ['address'], true)}{field('Footer text', ['footer'], true, 300)}
        {links(section.content.links ?? [])}
      </>
  }
}

export function Inspector(props: InspectorProps) {
  const [tab, setTab] = useState<'content' | 'style'>('content')
  const panel = useRef<HTMLDivElement>(null)
  const { projectId, section, onStyle, onDuplicate, onDelete, onSwitchTab, canDuplicate } = props
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [projectId, section?.id])

  return <aside className="inspector" aria-label="Section inspector">
    {section ? <>
      <div className="panel-scroll" ref={panel}>
        <div className="inspector-heading"><h2>{section.layerName ?? sectionInfo[section.type].label}</h2>
          <button aria-label="Rename layer" title="Rename layer (F2)" onClick={props.onRename}><Pencil size={14}/></button></div>
        <div className="tabs" aria-label="Inspector view">
          <button className={tab === 'content' ? 'selected' : ''} aria-pressed={tab === 'content'} onClick={() => { if (onSwitchTab()) setTab('content') }}>Content</button>
          <button className={tab === 'style' ? 'selected' : ''} aria-pressed={tab === 'style'} onClick={() => { if (onSwitchTab()) setTab('style') }}>Style</button>
        </div>
        {tab === 'content' ? <ContentFields key={section.id} {...props} section={section} /> : <div className="field-grid">
          {hasAutoLayout(section) && <fieldset className="auto-layout">
            <legend>Auto layout</legend>
            <div className="flow-options" role="group" aria-label="Item direction">
              {([{ value: undefined, label: 'Auto', Icon: WrapText }, { value: 'row', label: 'Row', Icon: ArrowRight }, { value: 'column', label: 'Stack', Icon: ArrowDown }] as const)
                .map(({ value, label, Icon }) => <button key={label} type="button" aria-pressed={section.style?.flow === value}
                  onClick={() => onStyle({ ...section.style, flow: value })}><Icon size={15}/>{label}</button>)}
            </div>
            <label className="field"><span>Item gap</span>
              <select value={section.style?.gap ?? ''} onChange={event => onStyle({ ...section.style,
                gap: layoutGaps.find(gap => String(gap) === event.target.value) })}>
                <option value="">Theme default</option>{layoutGaps.map(gap => <option value={gap} key={gap}>{gap} px</option>)}
              </select></label>
          </fieldset>}
          <Choice label="Alignment" value={section.style?.align} values={alignments} onChange={(align) => onStyle({ ...section.style, align })} />
          <Choice label="Vertical spacing" value={section.style?.padding} values={spacings} onChange={(padding) => onStyle({ ...section.style, padding })} />
          <Choice label="Background" value={section.style?.tone} values={tones} onChange={(tone) => onStyle({ ...section.style, tone })} />
          <div className="style-transfer">
            <button className="secondary" title="Copy style (Ctrl/⌘ Alt C)" onClick={props.onCopyStyle}><Copy size={13}/>Copy style</button>
            <button className="secondary" title="Paste style (Ctrl/⌘ Alt V)" disabled={!props.canPasteStyle} onClick={props.onPasteStyle}><ClipboardPaste size={13}/>Paste style</button>
          </div>
        </div>}
      </div>
      <div className="panel-actions inspector-actions">
        <button className="secondary" onClick={onDuplicate} disabled={!canDuplicate}><Copy size={16} /> Duplicate</button>
        <button className="secondary danger" onClick={onDelete}><Trash2 size={16} /> Delete</button>
      </div>
    </> : <div className="panel-scroll"><h2>Inspector</h2><p className="muted">Select a section on the page or in the section list to edit it.</p></div>}
  </aside>
}

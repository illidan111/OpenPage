import siteCss from './site.css?inline'
import { layoutGaps, sectionInfo, type FieldPath, type Link, type Page, type Project, type Section, type SiteImage } from './model.ts'
import { themeCss } from './themes.ts'
import { isSafeHref } from './validate.ts'

export const editingCss = `
[data-section] { cursor: pointer; }
[data-section]:hover { outline: 1px solid #0875cd99; outline-offset: -1px; }
[data-selected] { outline: 2px solid #0875cd; outline-offset: -2px; z-index: 1; }
[data-selected]::before { content: attr(data-label); position: absolute; z-index: 2; inset: 2px auto auto 4px; padding: 2px 6px; border-radius: 4px; background: #075fac; color: white; font: 600 11px/1.35 system-ui, sans-serif; pointer-events: none; }
[data-field] { cursor: text; }
[data-field]:focus { outline: 2px dashed #0875cd; outline-offset: 4px; }
[data-field][aria-invalid="true"] { outline-color: #b42318; }
[data-field]:empty { display: inline-block; min-width: 1ch; min-height: 1em; }
.empty-page { min-height: 360px; display: grid; place-items: center; padding: 2rem; text-align: center; opacity: .66; }
`

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

function text(value: string, path: FieldPath, edit: boolean): string {
  return '<span class="text"' + (edit ? ' data-field="' + escapeHtml(JSON.stringify(path)) + '"' : '') + '>' + escapeHtml(value) + '</span>'
}

function link(value: Link, path: FieldPath, edit: boolean, className?: string): string {
  const label = text(value.label, [...path, 'label'], edit)
  const { href } = value
  const destination = href === './' || href.startsWith('./#') ? './index.html' + href.slice(2) : href
  return isSafeHref(href)
    ? '<a href="' + escapeHtml(destination) + '"' + (className ? ' class="' + className + '"' : '') + '>' + label + '</a>'
    : label
}

function emailHref(email: string): string {
  try {
    // Encode the typed recipient independently of the mailto scheme and its @ delimiter.
    return 'mailto:' + email.split('@').map((part) => encodeURIComponent(part).replaceAll("'", '%27')).join('@')
  } catch {
    return ''
  }
}

function picture(image: SiteImage, resolve: (id: string) => string | undefined, className: string): string {
  const src = resolve(image.assetId)
  return src ? '<img class="' + className + '" src="' + escapeHtml(src) + '" alt="' + escapeHtml(image.alt) + '" decoding="async">' : ''
}

const icons = [
  '<path d="M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 1 1 0 4h-2M3 21h18"/>',
  '<path d="M5 13V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6M5 13a2 2 0 0 0 0 4h14a2 2 0 0 0 0-4zM6 17l-2 4m14-4 2 4"/>',
  '<path d="M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>',
]

export function renderSection(section: Section, edit: boolean, resolve: (id: string) => string | undefined, placeholders = false): string {
  if (section.hidden) return ''
  const { content, type, style } = section
  const copy = (value: string, ...path: FieldPath) => text(value, path, edit)
  const anchor = (value: Link, path: FieldPath, className?: string) => link(value, path, edit, className)
  const intro = (heading: string, description?: string) => '<h2 class="section-title">' + copy(heading, 'heading') + '</h2>' + (description ? '<p class="section-intro">' + copy(description, 'intro') + '</p>' : '')
  const classes = ['section']
  if (style?.flow) classes.push('flow-' + style.flow)
  if (style?.gap !== undefined) classes.push('gap-' + style.gap)
  if (style?.align) classes.push('align-' + style.align)
  if (style?.padding) classes.push('pad-' + style.padding)
  if (style?.tone) classes.push('tone-' + style.tone)
  let tag = 'section'
  let inner = ''
  switch (type) {
    case 'nav':
      tag = 'nav'
      classes.push('navigation')
      inner = '<div class="inner nav-inner"><div class="nav-brand">' + copy(content.brand, 'brand') + '</div><div class="nav-links">'
        + content.links.map((item, index) => anchor(item, ['links', index])).join('') + '</div></div>'
      break
    case 'hero': {
      classes.push('hero')
      if (content.image) classes.push('has-image')
      inner = '<div class="inner hero-inner"><div class="hero-copy">'
        + (content.eyebrow ? '<p class="hero-eyebrow">' + copy(content.eyebrow, 'eyebrow') + '</p>' : '')
        + '<h1>' + copy(content.heading, 'heading') + '</h1><p class="hero-body">' + copy(content.body, 'body') + '</p>'
        + (content.primary || content.secondary ? '<div class="actions">'
          + (content.primary ? anchor(content.primary, ['primary'], 'cta') : '')
          + (content.secondary ? anchor(content.secondary, ['secondary'], 'cta cta-secondary') : '') + '</div>' : '')
        + '</div>' + (content.image ? picture(content.image, resolve, 'hero-image') : '') + '</div>'
      break
    }
    case 'features':
      classes.push('feature-section')
      inner = '<div class="inner">' + intro(content.heading, content.intro) + '<div class="grid">'
        + content.items.map((item, index) => '<article class="card feature-card">'
          + (icons[index] ? '<svg class="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + icons[index] + '</svg>' : '')
          + '<h3>' + copy(item.title, 'items', index, 'title') + '</h3><p>' + copy(item.body, 'items', index, 'body') + '</p></article>').join('') + '</div></div>'
      break
    case 'gallery':
      classes.push('gallery-section')
      inner = '<div class="inner">' + intro(content.heading, content.intro) + '<div class="grid gallery-grid">'
        + content.items.map((item) => '<figure>' + picture(item, resolve, 'gallery-image') + '</figure>').join('')
        + ((edit || placeholders) && !content.items.length ? '<p>Add images in the inspector.</p>' : '') + '</div></div>'
      break
    case 'pricing':
      classes.push('pricing-section')
      inner = '<div class="inner">' + intro(content.heading, content.intro) + '<div class="grid">'
        + content.items.map((item, index) => '<article class="card"><h3>' + copy(item.name, 'items', index, 'name') + '</h3><p class="price">'
          + copy(item.price, 'items', index, 'price') + '</p><p>' + copy(item.description, 'items', index, 'description') + '</p>'
          + (item.features.length ? '<ul class="feature-list">' + item.features.map((feature, itemIndex) => '<li>' + copy(feature, 'items', index, 'features', itemIndex) + '</li>').join('') + '</ul>' : '')
          + (item.action ? '<div class="actions">' + anchor(item.action, ['items', index, 'action'], 'cta') + '</div>' : '')
          + '</article>').join('') + '</div></div>'
      break
    case 'testimonials':
      classes.push('testimonials-section')
      inner = '<div class="inner">' + intro(content.heading, content.intro) + '<div class="grid">'
        + content.items.map((item, index) => '<figure class="card quote-card"><blockquote>“' + copy(item.quote, 'items', index, 'quote')
          + '”</blockquote><figcaption><strong>' + copy(item.name, 'items', index, 'name') + '</strong>'
          + (item.role ? ' · ' + copy(item.role, 'items', index, 'role') : '') + '</figcaption></figure>').join('') + '</div></div>'
      break
    case 'faq':
      classes.push('faq-section')
      inner = '<div class="inner">' + intro(content.heading, content.intro) + '<div class="faq-list">'
        + content.items.map((item, index) => '<details><summary>' + copy(item.question, 'items', index, 'question') + '</summary><p>'
          + copy(item.answer, 'items', index, 'answer') + '</p></details>').join('') + '</div></div>'
      break
    case 'contact': {
      tag = 'footer'
      classes.push('contact')
      const email = content.email ? emailHref(content.email) : ''
      const phone = content.phone ? 'tel:' + content.phone.replace(/[\s().-]/g, '') : ''
      const contactLink = (href: string, label: string, field: string) => isSafeHref(href)
        ? '<a href="' + escapeHtml(href) + '">' + copy(label, field) + '</a>' : copy(label, field)
      inner = '<div class="inner"><h2>' + copy(content.heading, 'heading') + '</h2><p class="contact-body">' + copy(content.body, 'body') + '</p>'
        + '<div class="contact-links">' + (content.email ? contactLink(email, content.email, 'email') : '')
        + (content.phone ? contactLink(phone, content.phone, 'phone') : '')
        + (content.links ?? []).map((item, index) => anchor(item, ['links', index])).join('') + '</div>'
        + (content.address ? '<address>' + copy(content.address, 'address') + '</address>' : '')
        + (content.footer ? '<p class="footer-note">' + copy(content.footer, 'footer') + '</p>' : '') + '</div>'
      break
    }
  }
  return '<' + tag + ' id="' + escapeHtml(section.id) + '" class="' + classes.join(' ') + '"'
    + (edit ? ' data-section="' + escapeHtml(section.id) + '" data-label="' + escapeHtml(section.layerName ?? sectionInfo[type].label) + '"' : '')
    + '>' + inner + '</' + tag + '>'
}

export type RenderOptions = {
  mode: 'edit' | 'preview' | 'static'
  assetUrl: (id: string) => string | undefined
  placeholders?: boolean
}

export function renderPage(project: Project, page: Page, options: RenderOptions): string {
  const edit = options.mode === 'edit'
  const sections = page.sections.map((section) => renderSection(section, edit, options.assetUrl, options.placeholders)).join('')
  const title = escapeHtml(page.slug === 'index' ? project.name : page.title + ' — ' + project.name)
  const previewPolicy = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src blob: data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
  const styles = options.mode === 'static'
    ? '<link rel="stylesheet" href="./styles.css">'
    : previewPolicy + '<style>' + renderStyles(project) + (edit ? editingCss : '') + '</style>'
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'
    + title + '</title>' + styles + '</head><body data-theme="' + project.theme.preset + '">'
    + (sections || (edit ? '<div class="empty-page">' + (page.sections.length ? 'Show a layer to see it on the canvas.' : 'Add a section to start building this page.') + '</div>' : '')) + '</body></html>\n'
}

export function renderStyles(project: Project): string {
  const gaps = layoutGaps.map(gap => '.gap-' + gap + ' { --item-gap: ' + gap + 'px; }').join('\n')
  return [themeCss(project.theme), siteCss, gaps].join('\n')
}

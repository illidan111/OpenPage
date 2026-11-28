export const presets = ['studio', 'editorial', 'signal'] as const
export const spacings = ['compact', 'normal', 'airy'] as const
export const fonts = ['sans', 'serif', 'mono'] as const
export const radii = ['square', 'soft', 'round'] as const
export const alignments = ['left', 'center', 'right'] as const
export const tones = ['base', 'surface', 'accent'] as const
export const imageTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const

export type Theme = {
  preset: (typeof presets)[number]
  colors?: Partial<Record<'background' | 'text' | 'accent' | 'surface', string>>
  font?: (typeof fonts)[number]
  spacing?: (typeof spacings)[number]
  radius?: (typeof radii)[number]
}

export const layoutGaps = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const
export const flows = ['row', 'column'] as const

export type SectionStyle = {
  flow?: (typeof flows)[number]
  gap?: (typeof layoutGaps)[number]
  align?: (typeof alignments)[number]
  padding?: (typeof spacings)[number]
  tone?: (typeof tones)[number]
}

export type Link = { label: string; href: string }
export type SiteImage = { assetId: string; alt: string }
export type MediaType = keyof typeof imageTypes
export type Asset = { id: string; file: string; mediaType: MediaType }

export type SectionContent = {
  nav: { brand: string; links: Link[] }
  hero: { eyebrow?: string; heading: string; body: string; primary?: Link; secondary?: Link; image?: SiteImage }
  features: { heading: string; intro?: string; items: { title: string; body: string }[] }
  gallery: { heading: string; intro?: string; items: SiteImage[] }
  pricing: { heading: string; intro?: string; items: { name: string; price: string; description: string; features: string[]; action?: Link }[] }
  testimonials: { heading: string; intro?: string; items: { quote: string; name: string; role?: string }[] }
  faq: { heading: string; intro?: string; items: { question: string; answer: string }[] }
  contact: { heading: string; body: string; email?: string; phone?: string; address?: string; footer?: string; links?: Link[] }
}

export type SectionType = keyof SectionContent
export type Section = {
  [Type in SectionType]: { id: string; layerName?: string; hidden?: boolean; type: Type; content: SectionContent[Type]; style?: SectionStyle }
}[SectionType]

export function hasAutoLayout(section: Section): boolean {
  return section.type === 'hero' ? Boolean(section.content.image) : ['features', 'gallery', 'pricing', 'testimonials'].includes(section.type)
}

export function copySectionStyle(section: Section) {
  return { style: { ...section.style }, hasLayout: hasAutoLayout(section) }
}

export function pasteSectionStyle(section: Section, sample: ReturnType<typeof copySectionStyle>): Section {
  const { flow, gap, ...style } = sample.style
  const layout = sample.hasLayout ? { flow, gap } : section.style
  const result: SectionStyle = { ...style }
  if (hasAutoLayout(section)) {
    if (layout?.flow !== undefined) result.flow = layout.flow
    if (layout?.gap !== undefined) result.gap = layout.gap
  }
  return { ...section, style: result }
}

export type Page = { id: string; slug: string; title: string; sections: Section[] }
export type Project = { version: 1; id: string; name: string; theme: Theme; pages: Page[]; assets: Asset[] }
export type Bundle = { project: Project; files: Map<string, Blob> }
export type FieldPath = (string | number)[]

export const limits = {
  jsonBytes: 1024 * 1024,
  assetBytes: 8 * 1024 * 1024,
  totalAssetBytes: 32 * 1024 * 1024,
  archiveBytes: 36 * 1024 * 1024,
  assets: 100,
  pages: 8,
  sections: 60,
} as const

export function newId(prefix: string): string {
  return prefix + '-' + crypto.randomUUID()
}

export const sectionInfo: Record<SectionType, { label: string; description: string }> = {
  nav: { label: 'Navigation', description: 'Brand and page links' },
  hero: { label: 'Hero', description: 'Headline, call to action, and image' },
  features: { label: 'Features', description: 'A grid of benefits or services' },
  gallery: { label: 'Gallery', description: 'A responsive image grid' },
  pricing: { label: 'Pricing', description: 'Plans and feature lists' },
  testimonials: { label: 'Testimonials', description: 'Quotes and attributions' },
  faq: { label: 'FAQ', description: 'Expandable questions and answers' },
  contact: { label: 'Contact & footer', description: 'Contact information and links' },
}

const samples: SectionContent = {
  nav: { brand: 'Your brand', links: [] },
  hero: { heading: 'Make a strong first impression.', body: 'Tell visitors what you do and why it matters.', primary: { label: 'Get in touch', href: 'mailto:hello@example.com' } },
  features: { heading: 'What we do', items: [{ title: 'First benefit', body: 'Describe what makes this useful.' }, { title: 'Second benefit', body: 'Give visitors a concrete reason to choose you.' }, { title: 'Third benefit', body: 'Explain what they can expect.' }] },
  gallery: { heading: 'A closer look', intro: 'Explore a few examples.', items: [] },
  pricing: { heading: 'Simple pricing', items: [{ name: 'Starter', price: '$29', description: 'For a small project.', features: ['One project', 'Email support'] }, { name: 'Standard', price: '$59', description: 'For a growing team.', features: ['Three projects', 'Priority support'] }] },
  testimonials: { heading: 'What people say', items: [{ quote: 'Add a quote from a real customer.', name: 'Customer name', role: 'Role or company' }] },
  faq: { heading: 'Frequently asked questions', items: [{ question: 'How does it work?', answer: 'Add a clear, short answer here.' }] },
  contact: { heading: 'Get in touch', body: 'We’d like to hear from you.', email: 'hello@example.com', footer: 'Your brand' },
}

export function newSection(type: SectionType): Section {
  return starterSection(type, newId(type))
}

export function starterSection(type: SectionType, id = type + '-starter'): Section {
  return { id, type, content: structuredClone(samples[type]) } as Section
}

export type SectionDestination = 'start' | 'end' | { after: string }

export function insertSection(page: Page, section: Section, destination: SectionDestination): Page {
  const after = typeof destination === 'object' ? page.sections.findIndex((item) => item.id === destination.after) : -1
  const index = destination === 'start' ? 0 : after >= 0 ? after + 1 : page.sections.length
  return { ...page, sections: [...page.sections.slice(0, index), section, ...page.sections.slice(index)] }
}

export function newProject(name = 'Untitled site'): Project {
  return { version: 1, id: newId('site'), name, theme: { preset: 'studio' }, pages: [{ id: 'home', slug: 'index', title: 'Home', sections: [] }], assets: [] }
}

export function findSection(project: Project, pageId: string, sectionId?: string): Section | undefined {
  return project.pages.find((page) => page.id === pageId)?.sections.find((section) => section.id === sectionId)
}

export function updatePage(project: Project, pageId: string, change: (page: Page) => Page): Project {
  return { ...project, pages: project.pages.map((page) => page.id === pageId ? change(page) : page) }
}

export function updateSection(project: Project, pageId: string, sectionId: string, change: (section: Section) => Section): Project {
  return updatePage(project, pageId, (page) => ({
    ...page, sections: page.sections.map((section) => section.id === sectionId ? change(section) : section),
  }))
}

export function valueAt(source: unknown, path: FieldPath): unknown {
  return path.reduce<unknown>((value, part) => typeof value === 'object' && value !== null
    ? (value as Record<string | number, unknown>)[part]
    : undefined, source)
}

export function changeContent(section: Section, path: FieldPath, value: unknown): Section {
  const updated = structuredClone(section)
  const parent = valueAt(updated.content, path.slice(0, -1)) as Record<string | number, unknown> | undefined
  if (parent) {
    const field = path[path.length - 1]
    if (value === undefined) delete parent[field]
    else parent[field] = value
  }
  return updated
}

export function moveSection(page: Page, id: string, target: number): Page {
  const from = page.sections.findIndex((section) => section.id === id)
  if (from < 0 || target < 0 || target >= page.sections.length || from === target) return page
  const sections = [...page.sections]
  const [section] = sections.splice(from, 1)
  sections.splice(target, 0, section)
  return { ...page, sections }
}

export function referencedAssets(project: Project): Set<string> {
  const ids = new Set<string>()
  for (const page of project.pages) {
    for (const section of page.sections) {
      if (section.type === 'hero' && section.content.image) ids.add(section.content.image.assetId)
      if (section.type === 'gallery') for (const image of section.content.items) ids.add(image.assetId)
    }
  }
  return ids
}

export function linksIn(section: Section): [string, Link][] {
  switch (section.type) {
    case 'nav':
    case 'contact':
      return (section.content.links ?? []).map((link, index) => ['links.' + index, link])
    case 'hero': {
      const { primary, secondary } = section.content
      return [...(primary ? [['primary', primary] as const] : []), ...(secondary ? [['secondary', secondary] as const] : [])].map(([key, link]) => [key, link])
    }
    case 'pricing':
      return section.content.items.flatMap((item, index) => item.action ? [['items.' + index + '.action', item.action]] : [])
    default:
      return []
  }
}

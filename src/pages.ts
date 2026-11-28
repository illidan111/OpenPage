import schema from '../public/project.schema.json' with { type: 'json' }
import { limits, linksIn, newId, type Page, type Project, type Section } from './model.ts'

export const slugPattern = schema.$defs.page.properties.slug.pattern
const validSlug = new RegExp(slugPattern)
export function suggestSlug(title: string, pages: Page[]): string {
  let base =
    title
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 55) || 'page'
  if (!validSlug.test(base)) base = 'page-' + base
  let slug = base,
    number = 2
  while (pages.some((p) => p.slug === slug)) slug = base + '-' + number++
  return slug
}
function validateName(project: Project, title: string, slug: string, id?: string) {
  if (!title.trim() || title.trim().length > 160) throw Error('Enter a page title of 1–160 characters.')
  if (!validSlug.test(slug))
    throw Error(
      'Use a filename starting with a lowercase letter. Use letters, digits and hyphens, and avoid reserved Windows filenames.'
    )
  if (project.pages.some((p) => p.id !== id && p.slug === slug))
    throw Error('This filename already belongs to a page.')
}
function rewrite(section: Section, href: (current: string) => string) {
  if (!linksIn(section).some(([, link]) => href(link.href) !== link.href)) return section
  const copy = structuredClone(section)
  for (const [, link] of linksIn(copy)) link.href = href(link.href)
  return copy
}
const pointsTo = (href: string, slug: string) =>
  href === './' + slug + '.html' || href.startsWith('./' + slug + '.html#')
export function renamePage(project: Project, id: string, title: string, slug: string): Project {
  const page = project.pages.find((p) => p.id === id)
  if (!page) throw Error('Page no longer exists.')
  validateName(project, title, slug, id)
  if (id === project.pages[0].id && slug !== 'index') throw Error('The homepage uses index.html.')
  return {
    ...project,
    pages: project.pages.map((p) => ({
      ...p,
      ...(p.id === id ? { title: title.trim(), slug } : {}),
      sections:
        page.slug === slug
          ? p.sections
          : p.sections.map((s) =>
              rewrite(s, (href) =>
                pointsTo(href, page.slug)
                  ? href.replace('./' + page.slug + '.html', './' + slug + '.html')
                  : href
              )
            )
    }))
  }
}
export function insertPage(
  project: Project,
  title: string,
  slug: string,
  source?: Page
): { project: Project; page: Page } {
  if (project.pages.length >= limits.pages) throw Error('A project can contain up to eight pages.')
  validateName(project, title, slug)
  const ids = new Map(source?.sections.map((s) => [s.id, newId(s.type)]))
  const sections = (source?.sections ?? []).map((s) => {
    const clone = structuredClone(s)
    clone.id = ids.get(s.id)!
    for (const [, link] of linksIn(clone)) {
      const [path, anchor] = link.href.split('#')
      const self = path === './' + source!.slug + '.html' || (path === './' && source!.slug === 'index')
      if (anchor && ids.has(anchor) && (path === '' || self))
        link.href = (path ? './' + slug + '.html' : '') + '#' + ids.get(anchor)
      else if (self && source!.slug !== 'index')
        link.href = './' + slug + '.html' + (anchor ? '#' + anchor : '')
    }
    return clone
  })
  const page = { id: newId('page'), title: title.trim(), slug, sections }
  const pages = [...project.pages]
  pages.splice(source ? pages.findIndex((p) => p.id === source.id) + 1 : pages.length, 0, page)
  return { page, project: { ...project, pages } }
}
export function inboundLinks(project: Project, page: Page) {
  return project.pages
    .filter((p) => p.id !== page.id)
    .flatMap((p) => p.sections.flatMap((s) => linksIn(s).filter(([, l]) => pointsTo(l.href, page.slug))))
    .length
}
export function removePage(project: Project, id: string, replaceId: string): Project {
  const page = project.pages.find((p) => p.id === id),
    replacement = project.pages.find((p) => p.id === replaceId)
  if (!page || !replacement || page.id === replacement.id || page.id === project.pages[0].id)
    throw Error('Choose another destination. The homepage must remain in the project.')
  return {
    ...project,
    pages: project.pages
      .filter((p) => p !== page)
      .map((p) => ({
        ...p,
        sections: p.sections.map((s) =>
          rewrite(s, (href) => (pointsTo(href, page.slug) ? './' + replacement.slug + '.html' : href))
        )
      }))
  }
}

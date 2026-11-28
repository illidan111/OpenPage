import { describe, it, expect } from 'vitest'
import { newProject, starterSection, type Section } from '../src/model'
import { insertPage, inboundLinks, removePage, renamePage, suggestSlug } from '../src/pages'
import { projectFrom } from '../src/validate'
import { primaryScreens } from '../studio/screenOrder'
import { thumbnailSize } from '../studio/thumbnail'
import { compareLayers } from '../studio/versionDiff'
describe('page management', () => {
  it('rewrites page links, remaps duplicate anchors and preserves image references', () => {
    const home = newProject(),
      nav = starterSection('nav', 'nav') as Extract<Section, { type: 'nav' }>
    nav.content.links = [{ label: 'Story', href: './story.html#portrait' }]
    home.pages[0].sections.push(nav)
    const { project, page } = insertPage(home, 'Story', 'story')
    const hero = starterSection('hero', 'portrait') as Extract<Section, { type: 'hero' }>
    hero.content.primary = { label: 'Top', href: '#portrait' }
    hero.content.secondary = { label: 'Story', href: './story.html#portrait' }
    hero.content.image = { assetId: 'portrait-image', alt: 'Landscape' }
    project.assets.push({ id: 'portrait-image', file: 'assets/portrait.jpg', mediaType: 'image/jpeg' })
    page.sections.push(hero)
    const renamed = renamePage(project, page.id, 'About us', 'about')
    expect((renamed.pages[0].sections[0] as typeof nav).content.links[0].href).toBe('./about.html#portrait')
    const copy = insertPage(renamed, 'About copy', 'about-copy', renamed.pages[1])
    const h = copy.page.sections[0] as typeof hero
    expect(h.content.image?.assetId).toBe('portrait-image')
    expect(h.content.image).not.toBe(hero.content.image)
    expect(h.id).not.toBe('portrait')
    expect(h.content.primary?.href).toBe('#' + h.id)
    expect(h.content.secondary?.href).toBe('./about-copy.html#' + h.id)
    expect(inboundLinks(copy.project, renamed.pages[1])).toBe(1)
    const deleted = removePage(copy.project, page.id, copy.page.id)
    expect((deleted.pages[0].sections[0] as typeof nav).content.links[0].href).toBe('./about-copy.html')
    expect(projectFrom(deleted)).toBe(deleted)
    expect(nav.content.links[0].href).toBe('./story.html#portrait')
    expect(hero.content.primary.href).toBe('#portrait')
  })
  it('protects the homepage, reserved filenames, uniqueness and the eight-page limit', () => {
    let p = newProject()
    expect(() => insertPage(p, 'Con', 'con')).toThrow()
    expect(() => insertPage(p, 'Home', 'index')).toThrow()
    expect(() => renamePage(p, 'home', 'Home', 'elsewhere')).toThrow()
    expect(suggestSlug('École', p.pages)).toBe('ecole')
    for (let i = 1; i < 8; i++) p = insertPage(p, 'Page ' + i, 'page-' + i).project
    expect(() => insertPage(p, 'Too many', 'more')).toThrow()
    expect(() => removePage(p, 'home', p.pages[1].id)).toThrow()
  })
})
it('skips overlay-only frames during ordinary screen navigation', () => {
  const a = { id: 'start', links: [{ action: 'overlay', target: 'sheet' }] },
    b = { id: 'sheet', links: [] },
    c = { id: 'flow', startsFlow: true, links: [] }
  expect(primaryScreens([b, a, c]).map((s) => s.id)).toEqual(['flow', 'start'])
})
it('compares layers by native ID across additions, removals, layout and prototype edits', () => {
  const a = { type: 'FRAME', guid: { sessionID: 1, localID: 1 }, name: 'Panel', size: { x: 50, y: 80 } }
  const b = { ...a, guid: { sessionID: 1, localID: 2 } },
    c = { ...a, guid: { sessionID: 1, localID: 3 } }
  expect(
    compareLayers([a, b], [{ ...a, size: { x: 60, y: 80 }, overlayPositionType: 'CENTER' }, c])
  ).toEqual([
    { id: '1:1', name: 'Panel', kind: 'changed', fields: ['size', 'interaction'] },
    { id: '1:2', name: 'Panel', kind: 'removed', fields: [] },
    { id: '1:3', name: 'Panel', kind: 'added', fields: [] }
  ])
})

it('ignores native reaction bookkeeping while detecting behavior changes', () => {
  const a = { type: 'FRAME', guid: { sessionID: 1, localID: 7 }, name: 'Link' }
  const click = { event: { interactionType: 'ON_CLICK' }, actions: [{ connectionType: 'BACK' }] }
  const before = [{ ...a, prototypeInteractions: [click] }]
  expect(
    compareLayers(before, [
      {
        ...a,
        prototypeInteractions: [{ ...click, id: { sessionID: 3, localID: 7 }, stateManagementVersion: 1 }]
      }
    ])
  ).toEqual([])
  expect(
    compareLayers(before, [
      { ...a, prototypeInteractions: [{ ...click, actions: [{ connectionType: 'CLOSE' }] }] }
    ])[0].fields
  ).toEqual(['interaction'])
})
it('distinguishes a native placeholder from a full-size PNG preview', () => {
  const png = new Uint8Array(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      'base64'
    )
  )
  expect(thumbnailSize(png)).toBeUndefined()
  const header = new DataView(png.buffer, png.byteOffset)
  header.setUint32(16, 512)
  header.setUint32(20, 320)
  expect(thumbnailSize(png)).toEqual({ width: 512, height: 320 })
  expect(thumbnailSize(png.slice(8))).toBeUndefined()
})

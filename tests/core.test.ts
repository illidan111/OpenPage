import { IDBFactory } from 'fake-indexeddb'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import { exportArchive, importArchive } from '../src/archives.ts'
import { currentBundle, record, redo, startHistory, undo } from '../src/history.ts'
import { changeContent, moveSection, newProject, newSection, type Bundle, type Project, type Section } from '../src/model.ts'
import { renderPage } from '../src/render.ts'
import { createSaveQueue, flushLatest } from '../src/saveQueue.ts'
import { currentProjectId, listProjects, loadProject, openStorage, saveProject } from '../src/storage.ts'
import { createTextDrafts, protectPendingEdit } from '../src/textDrafts.ts'
import { checkAsset, isSafeHref, projectFrom } from '../src/validate.ts'
import { readZip } from '../src/zip.ts'

const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV2sAAAAASUVORK5CYII=', 'base64'))

function sampleBundle(): Bundle {
  const project = newProject('Test site')
  project.pages[0].sections = [
    { id: 'first', type: 'hero', content: { heading: 'Hello', body: 'World', image: { assetId: 'photo', alt: 'Original alt' } } },
    { id: 'second', type: 'contact', content: { heading: 'Contact', body: 'Call us.' } },
  ]
  project.assets = [{ id: 'photo', file: 'assets/photo.png', mediaType: 'image/png' }]
  return { project, files: new Map([['photo', new Blob([png], { type: 'image/png' })]]) }
}

describe('validation and rendering', () => {
  it('rejects oversized collections before validating invalid section entries', () => {
    const project = newProject()
    const invalid = { ...project, pages: [{ ...project.pages[0], sections: Array.from({ length: 5000 }, () => ({})) }] }
    expect(() => projectFrom(invalid)).toThrow('Page 1 can contain up to 60 sections.')
  })

  it('rejects an unsupported version, dangling image, executable URLs, CSS injection, and unsafe asset paths', () => {
    const { project } = sampleBundle()
    expect(() => projectFrom({ ...project, version: 2 })).toThrow('Unsupported project version')
    expect(() => projectFrom({ ...project, assets: [] })).toThrow('Missing image asset')
    const badLinks = ['javascript:alert(1)', ' javaScript:alert(1)', 'data:text/html,<script>', '//evil.test', './%2e%2e/a.html', 'https://site.test/%0a', 'https://user@evil.test']
    for (const href of badLinks) expect(isSafeHref(href), href).toBe(false)
    const nav: Section = { id: 'navigation', type: 'nav', content: { brand: 'Site', links: [{ label: 'Example', href: badLinks[0] }] } }
    expect(() => projectFrom({ ...project, pages: [{ ...project.pages[0], sections: [nav] }] })).toThrow('Unsupported link')
    expect(() => projectFrom({ ...project, theme: { ...project.theme, colors: { accent: '#000;}</style>' } } })).toThrow('Invalid site.json')
    expect(() => projectFrom({ ...project, assets: [{ ...project.assets[0], file: 'assets/../photo.png' }] })).toThrow('Invalid site.json')
  })

  it('rejects Windows device names in paths and keeps similarly named ordinary files', () => {
    const { project } = sampleBundle()
    const page = { id: 'second-page', slug: 'aux', title: 'Second page', sections: [] }
    expect(() => projectFrom({ ...project, pages: [...project.pages, page] })).toThrow('pages.1.slug')
    expect(() => projectFrom({ ...project, assets: [{ ...project.assets[0], file: 'assets/com1.photo.png' }] })).toThrow('assets.0.file')
    expect(projectFrom({ ...project, pages: [...project.pages, { ...page, slug: 'auxiliary' }] }).pages).toHaveLength(2)
  })

  it('escapes user content, image alt, page title and preview field attributes', () => {
    const { project } = sampleBundle()
    project.name = '"><script>alert(1)</script>'
    const section = project.pages[0].sections[0]
    project.pages[0].sections[0] = changeContent(changeContent(section, ['heading'], project.name), ['image', 'alt'], project.name)
    projectFrom(project)
    for (const mode of ['edit', 'preview', 'static'] as const) {
      const html = renderPage(project, project.pages[0], { mode, assetUrl: () => './assets/photo.png' })
      expect(html).toContain('&lt;script&gt;')
      expect(html).not.toContain('<script')
      expect(html.includes('data-field=')).toBe(mode === 'edit')
    }
  })

  it('renders relative home links against index.html even when the export is opened from disk', () => {
    const { project } = sampleBundle()
    const links = [{ label: 'Home', href: './' }, { label: 'Contact', href: './#second' }]
    project.pages[0].sections.unshift({ id: 'navigation', type: 'nav', content: { brand: 'Site', links } })
    projectFrom(project)
    for (const mode of ['preview', 'static'] as const) {
      const html = renderPage(project, project.pages[0], { mode, assetUrl: () => undefined })
      expect(html).toContain('href="./index.html"')
      expect(html).toContain('href="./index.html#second"')
    }
    expect(links.map((item) => item.href)).toEqual(['./', './#second'])
  })

  it('encodes a typed contact email as a recipient while preserving its visible text', () => {
    const { project } = sampleBundle()
    project.pages[0].sections[1] = { id: 'second', type: 'contact', content: { heading: 'Contact', body: '', email: "o'connor+work@example.com" } }
    projectFrom(project)
    const html = renderPage(project, project.pages[0], { mode: 'static', assetUrl: () => undefined })
    expect(html).toContain('href="mailto:o%27connor%2Bwork@example.com"')
    expect(html).toContain('o&#39;connor+work@example.com')
    expect(isSafeHref("mailto:o'connor+work@example.com")).toBe(false)
  })

  it('rejects an image whose declared dimensions exceed the cap before decode', async () => {
    const oversized = new Uint8Array(png)
    new DataView(oversized.buffer).setUint32(16, 5000)
    await expect(checkAsset(new Blob([oversized]), sampleBundle().project.assets[0], true)).rejects.toThrow('4096 pixels')
  })
})

describe('history and IndexedDB', () => {
  it('saves a focused draft on idle and a later pending edit at the reload boundary in one undo group', async () => {
    const factory = new IDBFactory()
    const db = await openStorage(factory)
    const original = sampleBundle()
    await saveProject(db, original)
    let history = startHistory(original)
    const drafts = createTextDrafts()
    const group = {}
    function stage(name: string) {
      drafts.stage({ group, composing: false, focus() {}, commit() {
        history = record(history, { ...history.present, name }, undefined, group)
        return true
      } })
    }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      stage('First valid burst')
      expect(drafts.snapshot()).toBe('editing')
      vi.advanceTimersByTime(649)
      expect(history.present).toBe(original.project)
      vi.advanceTimersByTime(1)
      expect(history.present.name).toBe('First valid burst')
      expect(drafts.snapshot()).toBe('clean')
      stage('Still the same focus')
      expect(drafts.flush(false)).toBe(true)
      expect(history.past).toEqual([original.project])
      expect(undo(history).present).toBe(original.project)
      expect(redo(undo(history)).present.name).toBe('Still the same focus')
    } finally {
      drafts.dispose()
      vi.useRealTimers()
    }
    const queue = createSaveQueue(async (bundle) => { await saveProject(db, bundle) })
    await flushLatest(() => currentBundle(history), queue.enqueue)
    db.close()
    const reopened = await openStorage(factory)
    expect((await loadProject(reopened, original.project.id))?.project.name).toBe('Still the same focus')
    reopened.close()
  })

  it('defers composing text and retains invalid drafts until explicit discard', async () => {
    const drafts = createTextDrafts()
    const group = {}
    const commit = vi.fn(() => false)
    const focus = vi.fn()
    vi.useFakeTimers()
    try {
      drafts.stage({ group, composing: true, commit, focus })
      vi.advanceTimersByTime(1000)
      expect(drafts.flush()).toBe(false)
      expect(commit).not.toHaveBeenCalled()
      expect(drafts.snapshot()).toBe('editing')
      drafts.stage({ group, composing: false, commit, focus })
      vi.advanceTimersByTime(650)
      expect(commit).toHaveBeenCalledWith(false)
      expect(drafts.snapshot()).toBe('invalid')
      expect(drafts.finish(group)).toBe(false)
      expect(commit).toHaveBeenLastCalledWith(true)
      expect(drafts.owns(group)).toBe(true)
      const unrelated = vi.fn(() => true)
      expect(drafts.stage({ group: {}, composing: false, commit: unrelated, focus })).toBe(false)
      await Promise.resolve()
      expect(focus).toHaveBeenCalled()
      expect(unrelated).not.toHaveBeenCalled()
      expect(drafts.snapshot()).toBe('invalid')
      drafts.discard(group)
      expect(drafts.snapshot()).toBe('clean')
    } finally {
      drafts.dispose()
      vi.useRealTimers()
    }
  })

  it('rechecks staged text after a deferred write before a project switch', async () => {
    const original = sampleBundle()
    const incoming: Bundle = { project: newProject('Incoming copy'), files: new Map() }
    let current = original
    let unblock!: () => void
    const blocked = new Promise<void>((resolve) => { unblock = resolve })
    const written: Project[] = []
    const drafts = createTextDrafts()
    const switchProject = async () => {
      await flushLatest(() => current, async (bundle) => {
        if (bundle.project === original.project) await blocked
        written.push(bundle.project)
      }, drafts.flush)
      current = incoming
    }
    const switched = switchProject()
    drafts.stage({
      group: {}, composing: false, focus() {},
      commit() {
        current = { ...current, project: { ...current.project, name: 'Late edit to original' } }
        return true
      },
    })
    unblock()
    await switched
    expect(written.map((project) => [project.id, project.name])).toEqual([
      [original.project.id, original.project.name], [original.project.id, 'Late edit to original'],
    ])
    expect(current).toBe(incoming)
    expect(incoming.project.name).toBe('Incoming copy')
  })

  it('cancels beforeunload for pending work and leaves saved work unblocked', () => {
    const event = { preventDefault: vi.fn(), returnValue: undefined } as unknown as BeforeUnloadEvent
    protectPendingEdit(event, false)
    expect(event.preventDefault).not.toHaveBeenCalled()
    protectPendingEdit(event, true)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(event.returnValue).toBe(true)
  })

  it('undoes a reorder and restores replaced image bytes, then drops redo on a fresh edit', () => {
    const original = sampleBundle()
    const initial = startHistory(original)
    const page = initial.present.pages[0]
    const reordered = record(initial, { ...initial.present, pages: [moveSection(page, 'first', 1)] })
    expect(reordered.present.pages[0].sections.map((section) => section.id)).toEqual(['second', 'first'])
    expect(undo(reordered).present).toBe(original.project)
    expect(redo(undo(reordered)).present).toBe(reordered.present)
    const replacement = new Blob([png])
    const asset = { ...original.project.assets[0], id: 'replacement', file: 'assets/replacement.png' }
    const replaced = record(initial, {
      ...original.project, assets: [asset], pages: [{ ...page, sections: [
        changeContent(page.sections[0], ['image'], { assetId: asset.id, alt: 'New image' }), page.sections[1],
      ] }],
    }, new Map([[asset.id, replacement]]))
    expect(currentBundle(undo(replaced)).files.get('photo')).toBe(original.files.get('photo'))
    expect(currentBundle(redo(undo(replaced))).files.get(asset.id)).toBe(replacement)
    const branched = record(undo(replaced), { ...original.project, name: 'New branch' })
    expect(branched.future).toEqual([])
    expect(branched.files.has(asset.id)).toBe(false)
  })

  it('persists projects and image bytes across reopen in separate local slots', async () => {
    const factory = new IDBFactory()
    const original = sampleBundle()
    const second: Bundle = { project: newProject('Another project'), files: new Map() }
    const firstConnection = await openStorage(factory)
    await saveProject(firstConnection, original)
    await saveProject(firstConnection, second)
    firstConnection.close()
    const reopened = await openStorage(factory)
    expect(await currentProjectId(reopened)).toBe(second.project.id)
    expect((await listProjects(reopened)).map((entry) => entry.id).sort()).toEqual([original.project.id, second.project.id].sort())
    const restored = await loadProject(reopened, original.project.id)
    expect(restored?.project).toEqual(original.project)
    expect(new Uint8Array(await restored!.files.get('photo')!.arrayBuffer())).toEqual(png)
    reopened.close()
  })

  it('writes the current undo state after an older pending save resolves', async () => {
    const original = sampleBundle()
    const edited = { ...original, project: { ...original.project, name: 'Edited' } }
    const db = await openStorage(new IDBFactory())
    await saveProject(db, original)
    let unblock!: () => void
    const blocked = new Promise<void>((resolve) => { unblock = resolve })
    const queue = createSaveQueue(async (bundle) => {
      if (bundle.project === edited.project) await blocked
      await saveProject(db, bundle)
    })
    queue.markStored(original.project)
    const pending = queue.enqueue(edited)
    expect(queue.isStored(original.project)).toBe(false)
    const restored = queue.enqueue(original)
    unblock()
    await Promise.all([pending, restored])
    expect(queue.isStored(original.project)).toBe(true)
    expect((await loadProject(db, original.project.id))?.project.name).toBe(original.project.name)
    db.close()
  })

  it('blocks replacing unsaved work if the IndexedDB connection fails', async () => {
    const db = await openStorage(new IDBFactory())
    const original = sampleBundle()
    await saveProject(db, original)
    db.close()
    let current = { ...original, project: { ...original.project, name: 'Unsaved edit' } }
    const queue = createSaveQueue(async (bundle) => { await saveProject(db, bundle) })
    queue.markStored(original.project)
    const replace = async () => {
      await flushLatest(() => current, queue.enqueue)
      current = { project: newProject('Replacement'), files: new Map() }
    }
    await expect(replace()).rejects.toThrow()
    expect(current.project.name).toBe('Unsaved edit')
    expect(current.files.get('photo')).toBe(original.files.get('photo'))
  })
})

describe('portable exports', () => {
  it('exports linked pages and preserves content, theme, and assets on reimport', async () => {
    const bundle = sampleBundle()
    const { project } = bundle
    project.theme = { preset: 'editorial', spacing: 'airy', colors: { accent: '#20593d' } }
    project.pages[0].sections.unshift({ id: 'nav', type: 'nav', content: { brand: 'Test', links: [{ label: 'About', href: './about.html#about' }] } })
    project.pages.push({ id: 'about-page', title: 'About', slug: 'about', sections: [{ id: 'about', type: 'hero', content: { heading: 'About', body: 'Second page.' } }] })
    const zip = await exportArchive(bundle, 'static')
    const archive = readZip(zip)
    expect([...archive.paths]).toEqual(['site.json', 'DESIGN.md', 'styles.css', 'index.html', 'about.html', 'assets/photo.png'])
    const html = new TextDecoder().decode(archive.extract('index.html'))
    expect(html).toContain('href="./about.html#about"')
    expect(html).toContain('src="./assets/photo.png"')
    expect(html).not.toContain('blob:')
    expect(html).not.toContain('data-field')
    const roundTrip = await importArchive(new Blob([zip]), 'site.zip')
    expect(roundTrip.project).toEqual(project)
    expect(new Uint8Array(await roundTrip.files.get('photo')!.arrayBuffer())).toEqual(png)
  })

  it('keeps the existing bundle intact when an import fails', async () => {
    const current = sampleBundle()
    const original = structuredClone(current.project)
    await expect(importArchive(new Blob(['{"version": 999}']), 'site.json', current)).rejects.toThrow('Unsupported project version')
    const missingImage = new Uint8Array(zipSync({ 'site.json': strToU8(JSON.stringify(current.project)) }))
    await expect(importArchive(new Blob([missingImage]), 'missing.zip', current)).rejects.toThrow('Missing archive file')
    expect(current.project).toEqual(original)
    expect(new Uint8Array(await current.files.get('photo')!.arrayBuffer())).toEqual(png)
  })

  it('rejects ZIP paths outside the format and forged expanded sizes', () => {
    expect(() => readZip(zipSync({ '../escape.txt': strToU8('bad') }))).toThrow('Unsupported ZIP entry')
    const bytes = zipSync({ 'site.json': strToU8('x'.repeat(100_000)) })
    const view = new DataView(bytes.buffer)
    const centralOffset = view.getUint32(bytes.length - 6, true)
    view.setUint32(22, 16, true)
    view.setUint32(centralOffset + 24, 16, true)
    expect(() => readZip(bytes).extract('site.json')).toThrow('expands beyond')
  })

  it('reuses available image files when a standalone agent-edited JSON is reimported', async () => {
    const current = sampleBundle()
    const updated: Project = { ...current.project, name: 'Agent revision', pages: [{
      ...current.project.pages[0], sections: [...current.project.pages[0].sections, newSection('faq')],
    }] }
    const incoming = new Blob([JSON.stringify(updated)])
    await expect(importArchive(incoming, 'site.json')).rejects.toThrow('unavailable')
    const imported = await importArchive(incoming, 'site.json', current)
    expect(imported.project).toEqual(updated)
    expect(imported.files.get('photo')).toBe(current.files.get('photo'))
  })
})

import 'fake-indexeddb/auto'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { stageDesign, readDesign, finishDesign } from '../src/studioTransfer'
import { designFile } from '../src/designCopy'
import { parseProject } from '../src/validate'
import { prototypeHTML, type Slide } from '../studio/prototypeFile'
import { importedTarget, replaceNavigation } from '../studio/nativeNavigation'

describe('moving a page into the studio', () => {
  it('keeps simultaneous transfers independent and releases a completed transfer', async () => {
    const file = new File(['<h1>Journal</h1>'], 'Journal.html', { type: 'text/html' })
    const [desktop, phone] = await Promise.all([stageDesign(file, 1280), stageDesign(file, 390)])
    expect(desktop).not.toBe(phone)
    expect((await readDesign(desktop))?.width).toBe(1280)
    expect((await readDesign(phone))?.file.name).toBe('Journal.html')
    expect(await (await readDesign(phone))?.file.text()).toBe('<h1>Journal</h1>')
    await finishDesign(desktop)
    expect(await readDesign(desktop)).toBeUndefined()
    expect((await readDesign(phone))?.width).toBe(390)
    await finishDesign(phone)
  })

  it('copies the shared renderer and removes hidden sections without changing the site', async () => {
    const project = parseProject(await readFile('examples/verse/site.json'))
    const page = project.pages[0]
    const hidden = page.sections.find(section => section.type === 'hero')!
    hidden.hidden = true
    const original = structuredClone(project)
    const file = await designFile({ project, files: new Map() }, page)
    const html = await file.text()
    expect(file.name).toBe(project.name + '.html')
    expect(html).toContain('<style>')
    expect(html).not.toContain('href="./styles.css"')
    expect(html).not.toContain(hidden.content.heading)
    expect(project).toEqual(original)
  })
})

describe('portable prototypes', () => {
  const actionId = { sessionID: 2, localID: 47 }
  const destination = { sessionID: 1, localID: 18 }
  const compound = { event: { interactionType: 'ON_CLICK' }, actions: [{ connectionType: 'SET_VARIABLE' }] }
  it('writes real navigation records and leaves independent interactions intact', () => {
    const first = replaceNavigation([compound], destination, () => actionId)
    expect(importedTarget(first)).toBe('1:18')
    const changed = replaceNavigation(first, { ...destination, localID: 19 }, () => { throw Error('expected stable interaction ID') })
    expect(importedTarget(changed)).toBe('1:19')
    expect(replaceNavigation(changed, undefined, () => actionId)).toEqual([compound])
  })
  const base = { id: 'a', name: '<Journal>', image: 'data:image/png;base64,AAAA', links: [] }
  const link = { name: '"Read"', target: 'b', left: 11, top: 7, width: 44, height: 15 }
  it('embeds the two screens with escaped names and a working relative link', () => {
    const screens: Slide[] = [{ ...base, links: [link, { ...link, name: 'Absent', target: 'absent' }] }, { ...base, id: 'b' }]
    const html = prototypeHTML('A & B', screens)
    expect(html).toContain('href="#screen-2" aria-label="&quot;Read&quot;"')
    expect(html).toContain('A &amp; B')
    expect(html).toContain('&lt;Journal&gt;')
    expect(html).not.toMatch(/Absent|<script|https?:/i)
    expect(() => prototypeHTML('Bad', [{ ...base, image: 'https://example.com/example.png' }])).toThrow()
  })
})

it('bundles a local editor, renderer, fonts, legal notices and native editable example', async () => {
  const zip = unzipSync(await readFile('studio/vendor/studio-0.17.0.zip'))
  const html = strFromU8(zip['index.html'])
  const manifest = JSON.parse(strFromU8(zip['manifest.webmanifest']))
  expect(manifest.scope).toBe('/studio/')
  expect(manifest.start_url).toBe('/studio/')
  expect(html).toContain('/studio/assets/')
  expect(Object.keys(zip).some(p => p.endsWith('.wasm'))).toBe(true)
  expect(Object.keys(zip).some(p => p.endsWith('.ttf'))).toBe(true)
  expect(zip['THIRD-PARTY-NOTICES.md'].length).toBeGreaterThan(500)
  expect(zip['LICENSE-OpenPencil.txt'].length).toBeGreaterThan(500)
  expect(unzipSync(zip['ridge-notes.fig'])['canvas.fig'].length).toBeGreaterThan(1000)
})

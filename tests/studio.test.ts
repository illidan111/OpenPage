import 'fake-indexeddb/auto'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { stageDesign, readDesign, finishDesign } from '../src/studioTransfer'
import { designFile } from '../src/designCopy'
import { parseProject } from '../src/validate'
import { prototypeHTML, type Slide } from '../studio/prototypeFile'
import { readPlugin } from '../studio/pluginLibrary'
import { makeVersion, putVersions, readVersion, listVersions, exportHistory, importHistory, removeVersion } from '../studio/versionStore'
import { clickAction, readOverlay, overlayFields, importedTarget, linkMotion, motion, replaceNavigation } from '../studio/nativeNavigation'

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
  it('saves Smart Animate as native seconds and restores its curve and milliseconds', () => {
    const options = motion({ mode: 'smart', duration: 725, easing: 'ease-in-out' })
    const saved = replaceNavigation([compound], destination, () => actionId, options)
    expect(saved).toContainEqual(expect.objectContaining({ actions: [expect.objectContaining({
      transitionType: 'SMART_ANIMATE', transitionDuration: 0.725, easingType: 'INOUT_CUBIC'
    })] }))
    expect(linkMotion(undefined, saved)).toEqual(options)
    expect(linkMotion('broken JSON', saved)).toEqual(options)
    expect(linkMotion(JSON.stringify({ ...options, duration: 20000 }), saved).duration).toBe(10000)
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
  expect(zip['plugins/quickjs.mjs'].length).toBeGreaterThan(100000)
  expect(strFromU8(zip['plugins/LICENSE.txt'])).toContain('Fabrice Bellard')
  expect(zip['LICENSE-OpenPencil.txt'].length).toBeGreaterThan(500)
  expect(unzipSync(zip['ridge-notes.fig'])['canvas.fig'].length).toBeGreaterThan(1000)
})

describe('local Figma plugin packages', () => {
  const manifest = { api: '1.0.0', name: 'Arrange', id: 'sample-arrange', main: 'dist/code.js',
    ui: 'dist/ui.html', editorType: ['figma'], menu: [{ name:'Size', menu:[{name:'Half',command:'half'}] }] }
  function files(change = {}) {
    return new Map([['sample/manifest.json',JSON.stringify({...manifest,...change})],
      ['sample/dist/code.js','figma.closePlugin()'],['sample/dist/ui.html','<button>Run</button>']])
  }
  it('resolves nested compiled files and menu commands relative to the manifest', () => {
    expect(readPlugin(files())).toMatchObject({id:'sample-arrange',html:'<button>Run</button>',
      commands:[{ name:'Size / Half', command:'half' }]})
  })
  it('reports missing builds, unsupported command parameters and required network domains at import', () => {
    expect(()=>readPlugin(files({main:'missing.js'}))).toThrow(/Missing compiled/)
    expect(()=>readPlugin(files({menu:[{name:'Resize',command:'resize',parameters:[{}]}]}))).toThrow(/parameters/)
    expect(()=>readPlugin(files({networkAccess:{allowedDomains:['https://example.com']}}))).toThrow(/network/)
  })
})

describe('native overlay interactions', () => {
  const guid={sessionID:2,localID:12}, newId=()=>({sessionID:4,localID:18})
  it('authors and reopens open, close and back without removing independent actions',()=>{
    const unrelated={event:{interactionType:'ON_HOVER'},actions:[{connectionType:'INTERNAL_NODE'}]}
    const open=replaceNavigation([unrelated],guid,newId,undefined,'overlay')
    expect(clickAction(undefined,open)).toBe('overlay')
    expect(importedTarget(open)).toBe('2:12')
    const close=replaceNavigation(open,undefined,newId,undefined,'close')
    expect(clickAction(undefined,close)).toBe('close')
    expect(importedTarget(close)).toBeUndefined()
    const back=replaceNavigation(close,undefined,newId,undefined,'back')
    expect(clickAction(undefined,back)).toBe('back')
    expect(replaceNavigation(back,undefined,newId)).toEqual([unrelated])
  })
  it('retains target-level color, position and outside-click settings in native records',()=>{
    const settings=readOverlay(JSON.stringify({position:'BOTTOM_CENTER',dismiss:false,color:{r:0.18,g:0.2,b:0.4,a:0.6}}),{})
    expect(readOverlay(undefined,overlayFields(settings))).toEqual(settings)
  })
})
describe('portable version history', () => {
  it('restores two snapshots independently, deduplicates import, and rejects an altered bundle atomically',async()=>{
    const family=crypto.randomUUID()
    const a=await makeVersion(family,'Journal','First',new Uint8Array([1,2,3]))
    const b=await makeVersion(family,'Journal','Second',new Uint8Array([3,2,1]))
    await putVersions([a,b])
    const bundle=await exportHistory([a.info,b.info])
    await removeVersion(a.info.id);await removeVersion(b.info.id)
    const damaged=unzipSync(bundle)
    damaged['files/'+b.info.id+'.fig'][0]^=1
    const {zipSync}=await import('fflate')
    await expect(importHistory(zipSync(damaged))).rejects.toThrow(/integrity/)
    expect((await listVersions()).filter(v=>v.family===family)).toEqual([])
    expect(await importHistory(bundle)).toBe(2);expect(await importHistory(bundle)).toBe(0)
    expect(await readVersion(a.info.id)).toEqual(a.bytes)
    expect(await readVersion(b.info.id)).toEqual(b.bytes)
    await removeVersion(a.info.id);await removeVersion(b.info.id)
  })
})

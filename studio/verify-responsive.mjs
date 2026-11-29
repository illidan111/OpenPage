// Run against a production studio, using Playwright from the pinned upstream checkout.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const { chromium } = createRequire(resolve(process.argv[2], 'package.json'))('@playwright/test')
const output = resolve(process.argv[3]),
  url = process.argv[4] ?? 'http://127.0.0.1:4173/studio/'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function tab() {
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 920 },
    acceptDownloads: true
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(25000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  return p
}
function panel(p) {
  return p.getByRole('dialog', { name: 'Responsive preview' })
}
async function open(p) {
  await p.getByText('View', { exact: true }).first().click()
  await p.getByText('Responsive preview…', { exact: true }).click()
  await panel(p).waitFor()
}
async function ready(p) {
  await p.waitForFunction(() => {
    const d = document.querySelector('dialog.responsive-panel[open]')
    const imgs = [...(d?.querySelectorAll('.card img') ?? [])]
    return imgs.length === 3 && imgs.every((i) => i.complete && i.naturalWidth > 0)
  })
}
async function scene(p) {
  return p.evaluate(() => {
    const s = window.openPencil.getStore()
    return {
      layers: [...s.graph.nodes.values()].map((n) => [
        n.id,
        n.x,
        n.y,
        n.width,
        n.height,
        n.horizontalConstraint,
        n.primaryAxisSizing,
        n.counterAxisSizing
      ]),
      undo: s.undo.peekUndo()?.label,
      redo: s.undo.canRedo
    }
  })
}
async function values(p) {
  return p.evaluate(() => {
    const s = window.openPencil.getStore(),
      nodes = [...s.graph.nodes.values()],
      by = (name) => nodes.find((n) => n.name === name)
    return {
      journal: by('Journal').width,
      badge: by('Trail badge').x,
      pin: by('Trail badge').horizontalConstraint,
      line: by('Booking line').width,
      stretch: by('Booking line').horizontalConstraint,
      fill: by('Flexible fill').width
    }
  })
}
async function badgePixel(d) {
  return d
    .getByRole('button', { name: 'Inspect width 320 px' })
    .locator('img')
    .evaluate(async (img) => {
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return [
        ...ctx.getImageData(Math.round((c.width * 266) / 320), Math.round((c.height * 125) / 704), 1, 1)
          .data
      ]
    })
}
try {
  const p = await tab()
  await p.getByRole('button', { name: 'Example · Ridge Notes' }).click()
  await p.waitForFunction(
    () =>
      !window.openPencil.getStore().state.preparation &&
      [...window.openPencil.getStore().graph.nodes.values()].some((n) => n.name === 'Journal')
  )
  const d = panel(p),
    button = (name) => d.getByRole('button', { name, exact: true })
  const before = await scene(p)
  await open(p)
  await ready(p)
  const sizes = await d
    .locator('.card img')
    .evaluateAll((imgs) => imgs.map((i) => [i.naturalWidth, i.naturalHeight]))
  for (const [i, width] of [320, 390, 768].entries())
    assert.ok(Math.abs(sizes[i][0] / sizes[i][1] - width / 704) < 0.003)
  assert.equal(await d.getByText('Within width', { exact: true }).count(), 3)
  await p.screenshot({ path: resolve(output, 'responsive-preview.png') })
  await button('Close').click()
  assert.deepEqual(await scene(p), before)
  await p.evaluate(() => {
    const s = window.openPencil.getStore(),
      g = s.graph,
      j = [...g.nodes.values()].find((n) => n.name === 'Journal')
    const pink = { type: 'SOLID', color: { r: 1, g: 0, b: 0.6, a: 1 }, visible: true, opacity: 1 }
    g.createNode('RECTANGLE', j.id, {
      name: 'Trail badge',
      x: 310,
      y: 110,
      width: 65,
      height: 30,
      fills: [pink],
      horizontalConstraint: 'MIN'
    })
    g.createNode('RECTANGLE', j.id, {
      name: 'Booking line',
      x: 24,
      y: 350,
      width: 342,
      height: 3,
      horizontalConstraint: 'MIN'
    })
    const clip = g.createNode('FRAME', j.id, {
      name: 'Crop',
      x: 10,
      y: 90,
      width: 32,
      height: 32,
      clipsContent: true
    })
    g.createNode('RECTANGLE', clip.id, { name: 'Cropped decoration', x: 350, y: 0, width: 60, height: 12 })
    g.createNode('RECTANGLE', j.id, {
      name: 'Hidden decoration',
      x: 350,
      y: 120,
      width: 60,
      height: 12,
      visible: false
    })
    const row = g.createNode('FRAME', j.id, {
      name: 'Flexible row',
      x: 15,
      y: 325,
      width: 360,
      height: 20,
      horizontalConstraint: 'STRETCH',
      layoutMode: 'HORIZONTAL',
      primaryAxisSizing: 'FIXED',
      counterAxisSizing: 'FIXED',
      itemSpacing: 8
    })
    g.createNode('RECTANGLE', row.id, { name: 'Flexible fill', width: 10, height: 12, layoutGrow: 1 })
    g.createNode('RECTANGLE', row.id, { name: 'End cap', width: 22, height: 12 })
    s.runLayoutForNode(row.id)
    const section = g.createNode('SECTION', s.state.currentPageId, {
      name: 'Alternatives',
      x: 1600,
      width: 540,
      height: 300,
      locked: true
    })
    const alt = g.createNode('FRAME', section.id, { name: 'Locked alternative', width: 400, height: 200 })
    g.createNode('RECTANGLE', alt.id, { name: 'Locked badge', x: 330, y: 20, width: 60, height: 20 })
    s.select([j.id])
    s.requestRender()
  })
  const original = await values(p)
  await open(p)
  await ready(p)
  await button('Inspect width 320 px').click()
  const issue = (name) => d.locator('.findings li').filter({ hasText: name })
  await issue('Trail badge').getByText('Right 55 px', { exact: false }).waitFor()
  assert.equal(await d.locator('.findings li').count(), 2)
  await issue('Trail badge').getByRole('button', { name: 'Pin right' }).click()
  await ready(p)
  const pixel = await badgePixel(d)
  assert.ok(pixel[0] > 245 && pixel[1] < 12 && pixel[2] > 135 && pixel[2] < 175, JSON.stringify(pixel))
  await button('Remove trial Trail badge').click()
  await ready(p)
  await issue('Trail badge').getByRole('button', { name: 'Pin right' }).click()
  await ready(p)
  await issue('Booking line').getByRole('button', { name: 'Stretch' }).click()
  await ready(p)
  assert.equal(await d.getByText('Within width', { exact: true }).count(), 3)
  assert.deepEqual(await values(p), original)
  await button('Save constraints · 2').click()
  assert.deepEqual(await values(p), { ...original, pin: 'MAX', stretch: 'STRETCH' })
  await p.keyboard.press('Control+z')
  assert.deepEqual(await values(p), original)
  await p.keyboard.press('Control+Shift+z')
  await open(p)
  await ready(p)
  const width = d.getByRole('textbox', { name: 'Trial width' })
  await width.fill('0')
  await button('Preview').click()
  await d.getByText('Enter a whole width from 1 to 8192 px.').waitFor()
  await width.fill('360')
  await button('Preview').click()
  await ready(p)
  await p.setViewportSize({ width: 390, height: 844 })
  await button('Close').click()
  await p.getByRole('button', { name: 'File', exact: true }).click()
  await p.getByRole('menuitem', { name: 'Responsive preview…' }).click()
  await ready(p)
  await width.fill('360')
  await button('Preview').click()
  await ready(p)
  await d.locator('.small-widths').getByRole('button', { name: '320 px' }).click()
  await p.screenshot({ path: resolve(output, 'responsive-mobile.png') })
  assert.equal(await d.locator('.card:visible').count(), 1)
  assert.ok(await d.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await d.locator('.small-widths').getByRole('button', { name: '360 px' }).click()
  await button('Apply width · 360 px').click()
  const resized = await values(p)
  assert.equal(resized.journal, 360)
  assert.equal(resized.badge, 280)
  assert.equal(resized.line, 312)
  assert.equal(resized.fill, original.fill - 30)
  await p.keyboard.press('Control+z')
  assert.deepEqual(await values(p), { ...original, pin: 'MAX', stretch: 'STRETCH' })
  await p.keyboard.press('Control+Shift+z')
  await p.setViewportSize({ width: 1440, height: 920 })
  await open(p)
  await d.getByRole('combobox', { name: 'Frame' }).selectOption({ label: 'Locked alternative' })
  await ready(p)
  await button('Inspect width 320 px').click()
  assert.ok(await button('Apply width · 320 px').isDisabled())
  assert.equal(await d.getByRole('button', { name: 'Pin right' }).count(), 0)
  await issue('Locked badge').getByRole('button').click()
  assert.equal(
    await p.evaluate(() => {
      const s = window.openPencil.getStore()
      return s.graph.getNode([...s.state.selectedIds][0]).name
    }),
    'Locked badge'
  )
  const file = resolve(output, 'Responsive Ridge.fig')
  const pending = p.waitForEvent('download')
  await p.getByRole('button', { name: 'Download .fig', exact: true }).click()
  await (await pending).saveAs(file)
  await p.context().close()
  const fresh = await tab()
  await fresh.locator('input[type=file][accept*=".fig"]').first().setInputFiles(file)
  await fresh.waitForFunction(
    () =>
      !window.openPencil.getStore().state.preparation &&
      [...window.openPencil.getStore().graph.nodes.values()].some((n) => n.name === 'Trail badge')
  )
  assert.deepEqual(await values(fresh), resized)
  await open(fresh)
  await ready(fresh)
  await panel(fresh).getByRole('button', { name: 'Inspect width 320 px' }).click()
  assert.equal(await panel(fresh).locator('.findings li').count(), 0)
  await panel(fresh).getByRole('button', { name: 'Close', exact: true }).click()
  const stackId = await fresh.evaluate(() => {
    const s = window.openPencil.getStore(),
      g = s.graph
    const stack = g.createNode('FRAME', s.state.currentPageId, {
      name: 'Flexible stack',
      x: 2400,
      width: 390,
      height: 50,
      layoutMode: 'VERTICAL',
      primaryAxisSizing: 'HUG',
      counterAxisSizing: 'FIXED',
      layoutGrow: 0.4,
      layoutAlignSelf: 'CENTER'
    })
    g.createNode('RECTANGLE', stack.id, { width: 60, height: 50 })
    s.runLayoutForNode(stack.id)
    s.select([stack.id])
    s.requestRender()
    return stack.id
  })
  await open(fresh)
  await ready(fresh)
  await panel(fresh).getByRole('button', { name: 'Inspect width 320 px' }).click()
  await panel(fresh).getByRole('button', { name: 'Apply width · 320 px' }).click()
  const policies = await fresh.evaluate((id) => {
    const n = window.openPencil.getStore().graph.getNode(id)
    return [n.width, n.primaryAxisSizing, n.height, n.layoutGrow, n.layoutAlignSelf]
  }, stackId)
  assert.deepEqual(policies, [320, 'HUG', 50, 0.4, 'CENTER'])
  assert.deepEqual(errors, [])
  console.log(
    'PASS · three native renders, trial pixel, source isolation, locks and clipping, constraint fixes, custom and mobile widths, auto layout, undo/redo and fresh native import.'
  )
} finally {
  await browser.close()
}

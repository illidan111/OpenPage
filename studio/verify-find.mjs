// Run against a served production build, with Playwright installed in the pinned studio checkout.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const { chromium } = createRequire(resolve(process.argv[2], 'package.json'))('@playwright/test')
const out = resolve(process.argv[3]),
  url = process.argv[4] ?? 'http://127.0.0.1:4173/studio/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function tab() {
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  return page
}
async function load(page, file) {
  await page.locator('input[type=file][accept*=".fig"]').first().setInputFiles(file)
  await page.waitForFunction(() => {
    const s = window.openPencil?.getStore?.()
    return s && !s.state.preparation && [...s.graph.nodes.values()].some((n) => n.name === 'Guide heading')
  })
}
async function download(page, file) {
  const pending = page.waitForEvent('download', { timeout: 90000 })
  await page.getByRole('button', { name: 'Download .fig', exact: true }).click()
  await (await pending).saveAs(file)
}
async function contents(page, name) {
  return page.evaluate((name) => {
    const s = window.openPencil.getStore()
    const n = [...s.graph.nodes.values()].find((n) => n.name === name)
    return n && { text: n.text, styles: n.styleRuns }
  }, name)
}
try {
  const author = await tab()
  await author.getByRole('button', { name: 'Example · Ridge Notes' }).click()
  await author.waitForFunction(() => {
    const s = window.openPencil?.getStore?.()
    return (
      s && !s.state.preparation && [...s.graph.nodes.values()].some((n) => n.name === 'Trail information')
    )
  })
  // Construct a repeatable two-page, mixed-format fixture on the bundled editable canvas.
  await author.evaluate(() => {
    const s = window.openPencil.getStore(),
      g = s.graph,
      p = s.state.currentPageId
    const heading = [...g.nodes.values()].find(
      (n) => n.type === 'TEXT' && n.text === 'TRAIL 01     /     ALPINE SERIES'
    )
    g.updateNode(heading.id, {
      name: 'Guide heading',
      text: 'Harbor guide · Harbor hours',
      styleRuns: [
        { start: 0, length: 6, style: { fontWeight: 700 } },
        { start: 7, length: 5, style: { italic: true } }
      ]
    })
    const second = g.addPage('Route library')
    const frame = g.createNode('FRAME', second.id, { name: 'Map detail', width: 390, height: 600 })
    g.createNode('TEXT', frame.id, { name: 'Route heading', text: 'Harbor route', width: 200, height: 30 })
    const group = g.createNode('FRAME', p, {
      name: 'Read-only labels',
      locked: true,
      x: 1650,
      y: 0,
      width: 210,
      height: 45
    })
    g.createNode('TEXT', group.id, { name: 'Legal copy', text: 'Harbor terms', width: 150, height: 30 })
    const hidden = g.createNode('FRAME', p, { name: 'Alternates', visible: false, width: 1, height: 1 })
    g.createNode('TEXT', hidden.id, { name: 'Hidden copy', text: 'Harbor old', width: 150, height: 30 })
  })
  const source = resolve(out, 'Ridge Journal.fig'),
    saved = resolve(out, 'Updated.fig')
  await download(author, source)
  await author.context().close()
  const page = await tab()
  await load(page, source)
  const panel = page.getByRole('dialog', { name: 'Find and replace' })
  const button = (name) => panel.getByRole('button', { name, exact: true })
  const count = (n) => panel.getByText('Matches · ' + n, { exact: true }).waitFor()
  async function open() {
    await page.keyboard.press('Control+f')
    await panel.waitFor()
  }
  await page.evaluate(() => {
    const s = window.openPencil.getStore()
    s.select([[...s.graph.nodes.values()].find((n) => n.name === 'Guide heading').parentId])
  })
  await page.getByText('Edit', { exact: true }).first().click()
  await page.getByText('Find and replace…', { exact: true }).first().click()
  await panel.waitFor()
  await panel.getByRole('textbox', { name: 'Find', exact: true }).fill('Harbor')
  await count(3)
  const scope = panel.getByRole('combobox', { name: 'Search scope' })
  await scope.selectOption('selection')
  await count(2)
  await panel.getByRole('textbox', { name: 'Replace with' }).fill('Cedar')
  await button('Next occurrence').click()
  await button('Replace one').click()
  await count(1)
  assert.equal((await contents(page, 'Guide heading')).text, 'Harbor guide · Cedar hours')
  await button('Close').click()
  await page.keyboard.press('Control+z')
  await page.waitForFunction(
    () =>
      [...window.openPencil.getStore().graph.nodes.values()].find((n) => n.name === 'Guide heading')
        .text === 'Harbor guide · Harbor hours'
  )
  await open()
  await scope.selectOption('document')
  await count(4)
  const before = await contents(page, 'Guide heading')
  await panel.getByRole('textbox', { name: 'Replace with' }).fill('Cedar')
  await panel.getByRole('button', { name: /Guide heading/ }).click()
  await panel.getByText('Cedar guide · Cedar hours', { exact: false }).waitFor()
  await page.screenshot({ path: resolve(out, 'find-and-replace.png') })
  await button('Replace all').click()
  await panel.getByText('Replacements made · 3').waitFor()
  await count(1)
  assert.equal(await button('Replace all').isDisabled(), true)
  await button('Close').click()
  const changed = await contents(page, 'Guide heading')
  assert.equal(changed.text, 'Cedar guide · Cedar hours')
  const styleAt = (styles, i) => styles.find((s) => s.start <= i && i < s.start + s.length)?.style
  assert.deepEqual(styleAt(changed.styles, 0), styleAt(before.styles, 0))
  assert.equal(styleAt(changed.styles, 6)?.italic, true)
  assert.equal((await contents(page, 'Route heading')).text, 'Cedar route')
  assert.equal((await contents(page, 'Legal copy')).text, 'Harbor terms')
  assert.equal((await contents(page, 'Hidden copy')).text, 'Harbor old')
  await page.keyboard.press('Control+z')
  await page.waitForFunction(
    () =>
      [...window.openPencil.getStore().graph.nodes.values()].find((n) => n.name === 'Route heading')
        .text === 'Harbor route'
  )
  assert.deepEqual(await contents(page, 'Guide heading'), before)
  await page.keyboard.press('Control+Shift+z')
  await page.waitForFunction(
    () =>
      [...window.openPencil.getStore().graph.nodes.values()].find((n) => n.name === 'Route heading')
        .text === 'Cedar route'
  )
  await open()
  await panel.getByRole('textbox', { name: 'Find', exact: true }).fill('heading')
  await panel.getByRole('combobox', { name: 'Search in' }).selectOption('name')
  await scope.selectOption('document')
  await count(2)
  await panel.getByRole('textbox', { name: 'Replace with' }).fill('title')
  await panel.getByRole('button', { name: /Route heading/ }).click()
  await button('Replace one').click()
  await count(1)
  assert.equal((await contents(page, 'Route title')).text, 'Cedar route')
  await panel.getByRole('textbox', { name: 'Find', exact: true }).fill('Route title')
  await count(1)
  await button('Show on canvas').click()
  await page.waitForFunction(() => {
    const s = window.openPencil.getStore()
    return (
      s.graph.getNode(s.state.currentPageId).name === 'Route library' &&
      [...s.state.selectedIds].some((id) => s.graph.getNode(id).name === 'Route title')
    )
  })
  await download(page, saved)
  await page.context().close()
  const fresh = await tab()
  // Files may reopen on either page. Search all pages before inspecting their editable content.
  await fresh.locator('input[type=file][accept*=".fig"]').first().setInputFiles(saved)
  await fresh.getByRole('button', { name: 'Download .fig' }).waitFor()
  await fresh.waitForFunction(() => {
    const s = window.openPencil?.getStore?.()
    return s && !s.state.preparation && s.graph.getPages().some((n) => n.name === 'Route library')
  })
  await fresh.keyboard.press('Control+f')
  const reopened = fresh.getByRole('dialog', { name: 'Find and replace' })
  await reopened.getByRole('textbox', { name: 'Find', exact: true }).fill('Cedar')
  await reopened.getByRole('combobox', { name: 'Search scope' }).selectOption('document')
  await reopened.getByText('Matches · 3').waitFor()
  assert.equal((await contents(fresh, 'Route title')).text, 'Cedar route')
  const restored = await contents(fresh, 'Guide heading')
  assert.equal(restored.text, changed.text)
  assert.equal(styleAt(restored.styles, 6)?.italic, true)
  assert.deepEqual(errors, [])
  console.log(
    'PASS · page, selection and document search, literal edits, locks, mixed formatting, one-step undo/redo, layer rename, canvas navigation and native file reopen.'
  )
} finally {
  await browser.close()
}

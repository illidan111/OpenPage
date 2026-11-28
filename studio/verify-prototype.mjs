// Run with the path to a pinned studio checkout containing Playwright, then an output folder.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { mkdir, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const { chromium, firefox, webkit } = createRequire(resolve(process.argv[2], 'package.json'))(
  '@playwright/test'
)
const out = resolve(process.argv[3]),
  studio = process.argv[4] ?? 'http://127.0.0.1:4173/studio/'
await mkdir(out, { recursive: true })
const html = resolve(out, 'Ridge Notes.html'),
  fig = resolve(out, 'Ridge Notes.fig'),
  history = resolve(out, 'Ridge history.zip')
async function portable(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  })
  try {
    // Windows WebKit also blocks file: navigation when its network switch is off.
    // Supply only the exported entry document there and reject every network request.
    const page = await ctx.newPage()
    if (browser.browserType().name() === 'webkit') {
      await ctx.route(/^https?:/, (route) => route.abort())
      try {
        await page.goto(pathToFileURL(html).href)
      } catch {
        const document = await readFile(html, 'utf8')
        await ctx.route('http://prototype.test/Ridge.html', (route) =>
          route.fulfill({ contentType: 'text/html', body: document })
        )
        await page.goto('http://prototype.test/Ridge.html')
        console.log('WebKit used the standalone document on an intercepted origin.')
      }
      await ctx.setOffline(true)
    } else {
      await ctx.setOffline(true)
      await page.goto(pathToFileURL(html).href)
    }
    const hit = page.getByRole('link', { name: 'Trail details' })
    await hit.click()
    const overlay = page.getByRole('dialog', { name: 'Trail information' })
    await overlay.waitFor()
    const anchor = await page.locator('section').first().locator('main img').boundingBox()
    const box = await overlay.locator('img').boundingBox()
    assert.ok(Math.abs(anchor.y + anchor.height - box.y - box.height) < 2, 'Bottom aligned overlay')
    assert.ok(Math.abs(box.width / anchor.width - 330 / 390) < 0.02, 'Overlay shares screen scale')
    await overlay.getByRole('button', { name: 'Done' }).click()
    await overlay.waitFor({ state: 'detached' })
    await hit.click()
    await overlay.click({ position: { x: 4, y: 10 } })
    await overlay.waitFor({ state: 'detached' })
    await hit.click()
    await page.keyboard.press('Escape')
    await overlay.waitFor({ state: 'detached' })
    await page.getByRole('link', { name: 'Read field guide' }).click()
    await page.waitForURL(/#screen-2$/)
    await page.getByRole('button', { name: 'Back to journal' }).click()
    await page.waitForURL(/#screen-1$/)
    assert.ok(await page.locator('body').evaluate((e) => e.scrollWidth <= innerWidth))
  } finally {
    await ctx.close()
  }
}
if (process.argv[5]) {
  const engine = { firefox, webkit }[process.argv[5]]
  assert.ok(engine)
  const b = await engine.launch()
  try {
    await portable(b)
    console.log(process.argv[5], 'offline journey passed')
  } finally {
    await b.close()
  }
} else {
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader']
  })
  const ctx = await b.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    reducedMotion: 'reduce'
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(20000)
  p.on('pageerror', (err) => console.error('Page error', err.message))
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const dialog = p.locator('.op-versions[open]')
  const waitForScene = (page) =>
    page.waitForFunction(() => {
      const s = window.openPencil?.getStore?.()
      return (
        s && !s.state.preparation && [...s.graph.nodes.values()].some((n) => n.name === 'Trail information')
      )
    })
  async function save(name) {
    await p.keyboard.press('Control+Alt+s')
    await dialog.getByRole('textbox', { name: 'Version name' }).fill(name)
    await dialog.getByRole('button', { name: 'Save version', exact: true }).click()
    await dialog.getByRole('button', { name: new RegExp('^' + name) }).waitFor()
  }
  async function select(name) {
    await p.evaluate((name) => {
      const s = window.openPencil.getStore()
      s.select([[...s.graph.nodes.values()].find((n) => n.name === name && n.type === 'FRAME').id])
    }, name)
  }
  async function downloaded(page, button, path) {
    const d = page.waitForEvent('download', { timeout: 120000 })
    await button.click()
    await (await d).saveAs(path)
  }
  try {
    await p.goto(studio)
    await btn('Example · Ridge Notes').click()
    await waitForScene(p)
    await save('Before overlay edit')
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await select('Trail details')
    await btn('Prototype').click()
    const options = p.locator('.op-dialog[open]')
    assert.equal(await options.getByLabel('On click', { exact: true }).inputValue(), 'overlay')
    await options.getByLabel('Position', { exact: true }).selectOption('BOTTOM_CENTER')
    await options.getByRole('button', { name: 'Save link' }).click()
    await select('Back to journal')
    await btn('Prototype').click()
    await options.getByLabel('On click', { exact: true }).selectOption('back')
    await options.getByRole('button', { name: 'Save link' }).click()
    await save('Bottom sheet')
    await dialog.getByRole('button', { name: 'Compare', exact: true }).click()
    await dialog
      .locator('.op-compare li')
      .filter({ hasText: 'Trail information' })
      .filter({ hasText: 'Prototype' })
      .waitFor()
    await dialog
      .locator('.op-compare li')
      .filter({ hasText: 'Back to journal' })
      .filter({ hasText: 'Prototype' })
      .waitFor()
    assert.equal(await dialog.locator('.op-compare li').count(), 2)
    const sizes = await dialog.locator('.op-compare img').evaluateAll(async (images) => {
      await Promise.all(images.map((image) => image.decode()))
      return images.map((image) => Math.min(image.naturalHeight, image.naturalWidth))
    })
    assert.equal(sizes.length, 2)
    assert.ok(sizes.every((size) => size > 16))
    await dialog.screenshot({ path: resolve(out, 'version-comparison.png') })
    await dialog.getByRole('button', { name: 'Back to versions' }).click()
    await downloaded(p, dialog.getByRole('button', { name: 'Download history' }), history)
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await downloaded(p, btn('Download .fig'), fig)
    await select('Trail details')
    await p.getByRole('button', { name: /Present$/ }).click()
    const player = p.locator('.op-player[open]')
    await player.getByRole('button', { name: 'Trail details' }).click()
    const modal = p.getByRole('dialog', { name: 'Trail information' })
    await modal.getByRole('button', { name: 'Done' }).waitFor()
    await p.screenshot({ path: resolve(out, 'overlay-preview.jpg'), type: 'jpeg', quality: 88 })
    await modal.getByRole('button', { name: 'Done' }).click()
    await modal.waitFor({ state: 'detached' })
    await player.getByRole('button', { name: 'Read field guide' }).click()
    await player.getByRole('button', { name: 'Back to journal' }).click()
    await player.getByRole('button', { name: 'Trail details' }).waitFor()
    await downloaded(p, player.getByRole('button', { name: 'Download HTML' }), html)
    await player.getByRole('button', { name: 'Close', exact: true }).click()
    // Install once, then cold-open the saved design on the same device with the network off.
    await p.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active, null, {
      timeout: 90000
    })
    await p.reload()
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await ctx.setOffline(true)
    await p.reload()
    await p
      .locator('.op-shelf')
      .getByRole('button', { name: /Ridge Notes.*Bottom sheet/ })
      .click()
    await waitForScene(p)
    await select('Trail details')
    await btn('Prototype').click()
    assert.equal(await options.getByLabel('Position', { exact: true }).inputValue(), 'BOTTOM_CENTER')
    await options.getByRole('button', { name: 'Cancel' }).click()
    await ctx.setOffline(false)
    const fresh = await b.newContext({ acceptDownloads: true, locale: 'en-US' })
    const q = await fresh.newPage()
    await q.goto(studio)
    await q.getByRole('button', { name: 'Local versions', exact: true }).click()
    const library = q.locator('.op-versions[open]')
    await library.locator('input[type=file]').setInputFiles(history)
    await library.getByText('Imported versions · 2', { exact: true }).waitFor()
    await library.locator('input[type=file]').setInputFiles(history)
    await library.getByText('Imported versions · 0', { exact: true }).waitFor()
    await library.getByRole('button', { name: /^Before overlay edit/ }).click()
    await waitForScene(q)
    await q.evaluate(() => {
      const s = window.openPencil.getStore()
      s.select([[...s.graph.nodes.values()].find((n) => n.name === 'Trail details').id])
    })
    await q.getByRole('button', { name: 'Prototype', exact: true }).click()
    assert.equal(
      await q.locator('.op-dialog[open]').getByLabel('Position', { exact: true }).inputValue(),
      'CENTER'
    )
    await fresh.close()
    await portable(b)
    console.log(
      'Two named versions, new profile restore, native save, studio and offline HTML playback passed.'
    )
  } catch (e) {
    console.error('Visible studio:', (await p.locator('body').innerText()).slice(0, 2000))
    throw e
  } finally {
    await b.close()
  }
}

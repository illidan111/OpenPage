// Measure the shipped static renderer in a browser. Pass a checkout that provides Playwright.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(resolve(process.argv[2], 'package.json'))('@playwright/test')
const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' })
const browser = await chromium.launch({ channel: 'chrome' })
const failures = []
let count = 0
try {
  const { renderPage, renderStyles } = await vite.ssrLoadModule('/src/render.ts')
  const page = await browser.newPage()
  for (const entry of await readdir('examples', { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = resolve('examples', entry.name)
    const project = JSON.parse(await readFile(resolve(dir, 'site.json'), 'utf8'))
    const files = new Map()
    files.set('/styles.css', { contentType: 'text/css', body: renderStyles(project) })
    for (const a of project.assets)
      files.set('/' + a.file, { contentType: a.mediaType, body: await readFile(resolve(dir, a.file)) })
    for (const screen of project.pages)
      files.set('/' + screen.slug + '.html', {
        contentType: 'text/html',
        body: renderPage(project, screen, {
          mode: 'static',
          assetUrl: (id) => './' + project.assets.find((a) => a.id === id).file
        })
      })
    await page.route('http://width-check.test/**', (r) => {
      const file = files.get(new URL(r.request().url()).pathname)
      return file ? r.fulfill(file) : r.abort()
    })
    for (const screen of project.pages) {
      await page.goto('http://width-check.test/' + screen.slug + '.html')
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 })
        const measured = await page.evaluate(() => document.documentElement.scrollWidth)
        if (measured > width + 1)
          failures.push({ template: entry.name, page: screen.slug, width, measured })
        count++
      }
    }
    await page.unroute('http://width-check.test/**')
  }
  console.log(JSON.stringify({ checks: count, horizontalOverflow: failures }, null, 2))
  assert.equal(failures.length, 0)
  if (process.argv[3]) {
    await page.setViewportSize({ width: 1360, height: 900 })
    await page.goto(process.argv[3])
    await page.getByRole('button', { name: 'Preview Design Festival', exact: true }).click()
    await page.getByRole('button', { name: 'Use this template', exact: true }).click()
    const picker = page.getByRole('combobox', { name: 'Artboard width' })
    for (const width of [320, 390, 768, 1024, 1280]) {
      await picker.selectOption(String(width))
      await page.waitForFunction(
        (w) => document.querySelector('.page-frame')?.contentWindow?.innerWidth === w,
        width
      )
      await page.getByRole('button', { name: 'Preview', exact: true }).click()
      await page.waitForFunction(
        (w) => document.querySelector('iframe[title="Site preview"]')?.contentWindow?.innerWidth === w,
        width
      )
      assert.ok(await page.locator('.page-frame').evaluate((f) => f.getBoundingClientRect().height > 100))
      await page.getByRole('button', { name: 'Exit preview', exact: true }).click()
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await picker.selectOption('320')
    const rect = await picker.boundingBox()
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= 391)
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await page.waitForFunction(
      () => document.querySelector('iframe[title="Site preview"]')?.contentWindow?.innerWidth === 320
    )
    await page.getByRole('button', { name: 'Exit preview', exact: true }).click()
    await page.setViewportSize({ width: 1360, height: 900 })
    await picker.selectOption('768')
    await page.getByRole('button', { name: 'Edit as design', exact: true }).click()
    await page.waitForFunction(
      () => {
        const s = window.openPencil?.getStore?.()
        return (
          s &&
          !s.state.preparation &&
          s.graph
            .getChildren(s.state.currentPageId)
            .some((n) => n.type === 'FRAME' && Math.round(n.width) === 768)
        )
      },
      undefined,
      { timeout: 90000 }
    )
    console.log(
      'PASS · five exact browser viewports in edit and preview; editable studio transfer at 768 px.'
    )
  }
} finally {
  await browser.close()
  await vite.close()
}

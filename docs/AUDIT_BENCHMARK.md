# Как повторить замер на 10 000 слоёв

Контрольная сборка OpenPage 0.9.0, коммит `fa68219`. Сцена создана в новом пустом дизайне Studio и сохранена кнопкой Download .fig. В файле одна страница и ровно 10 000 отдельных дочерних фигур в сетке 100 × 100, с шагом 96 и размером 80 × 80. Каждый третий слой, начиная с первого, — эллипс. Остальные — прямоугольники. Все фигуры видимы и имеют сплошную заливку. В документе нет пользовательских данных, изображений или шрифтов. [Скачать контрольный .fig](audit/flat-10000.fig)

Размер файла — 545 925 байт. SHA-256 — `6127c413e212dedf2d0c2fb4b1f76d1ab5dd76d20416331066f1b8221ee04594`.

## Оборудование и метод

- Windows 11 x64, сборка 26200. AMD Ryzen 7 6800H. Фактический адаптер из Chrome SystemInfo — NVIDIA GeForce RTX 3060 Laptop GPU, ANGLE/D3D11.
- Chrome 158.0.8127.37 через Playwright 1.63.0, headless, 1440 × 900 CSS px, DPR 1. Chrome поддерживает программный резервный рендерер, но в этом замере сообщил об использовании NVIDIA.
- Три последовательных запуска в одном процессе Chrome, каждый в новом браузерном контексте. Перед импортом открывается домашняя страница Studio. Таймер идёт от события ввода файла до появления всех 10 000 слоёв, завершения подготовки сцены и тайлов и ещё одного animation frame. Время запуска самого Chrome, выбора файла человеком и сброс системного дискового кеша не включены.
- Для каждого жеста начальный масштаб 0,75 и смещение (−3100, −3100). В центр холста отправляются 480 событий wheel примерно за четыре секунды, направление меняется каждые полсекунды. Для зума удерживается Ctrl. Жесты идут через обработчик холста. Изменение действительных координат и масштаба проверяется трассировкой движка.
- FPS — число событий композитора Chrome `Display::FrameDisplayed` между двумя временными метками, делённое на продолжительность. p95 — 95-й процентиль интервала между соседними представленными кадрами. Несколько внутренних отрисовок одного кадра считаются один раз. Во время зума композитор может показывать промежуточные тайлы между изменениями масштаба.
- Это результаты для плоской векторной сцены на данном оборудовании. Нагрузка от текста, сложных теней, компонентов, изображений, медленного накопителя и программного рендеринга здесь не измерена.

| Прогон | Открытие, мс | DOM-строки дерева | Кадры / окно пана, мс | Изменения viewport, пан | Кадры / окно зума, мс | Изменения viewport, зум |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6433,8 | 32 | 480 / 3994,386 | 480 | 560 / 3997,623 | 365 |
| 2 | 6333,7 | 32 | 471 / 3995,384 | 471 | 633 / 3993,438 | 448 |
| 3 | 6734,8 | 32 | 480 / 3991,852 | 480 | 596 / 4002,700 | 395 |

## Воспроизведение

1. В корне OpenPage выполнить `npm ci`, `npm run build`, затем `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. Оставить этот процесс запущенным. В системе должен быть установлен Google Chrome.
2. Сохранить блок JavaScript ниже во временный файл `measure.cjs`. Первый аргумент — каталог с установленным `@playwright/test` 1.63.0. Подходит checkout движка с установленными зависимостями или отдельная папка, подготовленная командой `npm install --prefix ./audit-tools @playwright/test@1.63.0` вне исходников продукта.
3. Из корня OpenPage запустить `node <путь-к-measure.cjs> <каталог-с-Playwright> docs/audit/flat-10000.fig http://127.0.0.1:4173/studio/`. Сценарий напечатает версию Chrome, фактическую GPU, хеш файла и три строки JSON. После изменения рендерера сравнить на том же файле, оборудовании и настройках браузера.

<details>
<summary>Измерительный сценарий, использованный в аудите</summary>

```javascript
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { createHash } = require('node:crypto')
const { chromium } = createRequire(path.resolve(process.argv[2], 'package.json'))('@playwright/test')
const fixture = path.resolve(process.argv[3])
const url = new URL(process.argv[4])
url.searchParams.set('navigation-benchmark', '')

async function navigate(page, mode) {
  await page.evaluate(async () => {
    const store = window.openPencil.getStore()
    store.state.zoom = 0.75
    store.state.panX = store.state.panY = -3100
    store.requestRender()
    await window.openPencil.test.navigation.waitForSettlement(60000)
  })
  const session = await page.context().newCDPSession(page)
  const events = []
  session.on('Tracing.dataCollected', ({ value }) => {
    for (const event of value) {
      if (['Display::FrameDisplayed', 'audit-start', 'audit-end'].includes(event.name)) events.push(event)
    }
  })
  await session.send('Tracing.start', {
    categories: 'viz,benchmark,blink.user_timing,disabled-by-default-display.framedisplayed',
    transferMode: 'ReportEvents'
  })
  const updates = await page.evaluate(async (mode) => {
    const canvas = document.querySelector('[data-test-id="canvas-element"]')
    const box = canvas.getBoundingClientRect()
    const hooks = window.openPencil.test.navigation
    hooks.startRecording(mode)
    performance.mark('audit-start')
    const start = performance.now()
    for (let i = 0; i < 480; i++) {
      const delay = start + i * 1000 / 120 - performance.now()
      if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
      const direction = Math.floor(i / 60) % 2 ? -1 : 1
      canvas.dispatchEvent(new WheelEvent('wheel', {
        bubbles: true, cancelable: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2,
        deltaX: mode === 'pan' ? 2.5 * direction : 0, deltaY: direction, ctrlKey: mode === 'zoom'
      }))
    }
    performance.mark('audit-end')
    await new Promise(requestAnimationFrame)
    const { trace, wheel } = hooks.stopRecording()
    if (wheel.length !== 480) throw Error('Missing wheel events')
    const changed = trace.filter(event => event.name === 'viewport:changed')
    const property = mode === 'pan' ? 'panX' : 'zoom'
    const values = changed.map(event => event.detail[property])
    if (!(Math.max(...values) > Math.min(...values))) throw Error('Viewport did not move')
    return changed.length
  }, mode)
  const complete = new Promise(resolve => session.once('Tracing.tracingComplete', resolve))
  await session.send('Tracing.end')
  await complete
  await session.detach()
  const start = events.find(e => e.name === 'audit-start').ts
  const end = events.find(e => e.name === 'audit-end').ts
  const frames = events.filter(e => e.name === 'Display::FrameDisplayed' && e.ts >= start && e.ts <= end)
    .map(e => e.ts).sort((a, b) => a - b)
  assert.ok(frames.length > 1)
  const gaps = frames.slice(1).map((time, i) => (time - frames[i]) / 1000).sort((a, b) => a - b)
  return { frames: frames.length, windowMs: (end - start) / 1000, fps: frames.length * 1e6 / (end - start),
    p95Ms: gaps[Math.ceil(gaps.length * 0.95) - 1], updates }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  try {
    const cdp = await browser.newBrowserCDPSession()
    const { gpu } = await cdp.send('SystemInfo.getInfo')
    console.log(browser.version(), gpu.auxAttributes.glRenderer, fs.statSync(fixture).size,
      createHash('sha256').update(fs.readFileSync(fixture)).digest('hex'))
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US' })
      const page = await context.newPage()
      await page.goto(url.href)
      const input = page.locator('input[type=file][accept*=".fig"]').first()
      await input.waitFor({ state: 'attached' })
      await page.evaluate(() => document.addEventListener('input', event => {
        if (event.target instanceof HTMLInputElement && event.target.type === 'file') window.auditStart = performance.now()
      }, { capture: true, once: true }))
      await input.setInputFiles(fixture)
      await page.waitForFunction(() => {
        const store = window.openPencil?.getStore?.()
        return store && !store.state.preparation && store.graph.getNode(store.state.currentPageId)?.childIds.length === 10000
      }, null, { timeout: 120000 })
      const openingMs = await page.evaluate(async () => {
        await window.openPencil.test.navigation.waitForSettlement(120000)
        await new Promise(requestAnimationFrame)
        return performance.now() - window.auditStart
      })
      assert.ok(Number.isFinite(openingMs))
      const rows = await page.locator('[role=treeitem]').count()
      const pan = await navigate(page, 'pan')
      const zoom = await navigate(page, 'zoom')
      console.log(JSON.stringify({ run: i + 1, openingMs, rows, pan, zoom }))
      await context.close()
    }
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
```

</details>

## Контрольные тесты движка

В checkout ревизии `8524f1aa181aa7b28d8e5a3f5b3637b009af2d5f` с зависимостями запускался `bun test` с перечисленными ниже файлами за один вызов. Результат — 87 пройденных тестов, 0 ошибок, 276 проверок. Браузерные сценарии OpenPage и результаты описаны отдельно. [Аудит](AUDIT.md)

```text
packages/core/tests/canvas/culling.test.ts
packages/core/tests/editor/shared-styles.test.ts
packages/core/tests/io/formats/fig/export/shared-style-export.test.ts
packages/core/tests/figma-api/slots.test.ts
packages/core/tests/io/formats/fig/instance/swap-roundtrip.test.ts
packages/scene-graph/tests/components/variants.test.ts
packages/core/tests/library/update/summary.test.ts
packages/core/tests/io/formats/fig/roundtrip/stroke/paints.test.ts
packages/core/tests/io/formats/fig/roundtrip/stroke/dash.test.ts
packages/core/tests/io/formats/fig/roundtrip/image-adjustments.test.ts
packages/core/tests/canvas/text/font-variations.test.ts
packages/scene-graph/tests/constraints.test.ts
packages/scene-graph/tests/layout/guides.test.ts
packages/core/tests/io/formats/design-tokens/import.test.ts
packages/core/tests/io/formats/design-tokens/export.test.ts
packages/core/tests/clipboard/figma/html.test.ts
packages/core/tests/tools/vector/export-pdf.test.ts
```

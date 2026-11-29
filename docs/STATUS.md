# OpenPage 0.10.0

## Этап 1 · 30 ноября 2026 года

Оба редактора получили экспорт рабочего пространства, запрос постоянного хранения и панель восстановления. Проекты сайтов с ресурсами, локальные макеты, именованные версии и опубликованные библиотеки переносятся одним ZIP. Панель показывает место хранения, время запроса скачивания и время последней проверенной записи в подключённую папку. [Руководство](STORAGE.md)

| Проверка | Результат |
| --- | --- |
| Резервный ZIP в Chrome | Созданы сайт с изображением, открытый макет и именованная версия. Восстановление прошло после очистки origin и в независимом профиле. Повторный экспорт дал прежние байты сайта и SHA-256 файлов .fig. Повторный импорт пропустил совпадения. |
| Расписание и восстановление | Проверены запуск по таймеру, три слота, отказ постоянного хранения, ошибка записи в подключённую папку с переходом на OPFS, восстановление сайта из OPFS после аварии renderer и удаления рабочей базы. Два размера панели прошли сравнение со снимками. |
| Firefox 155.0 | Прочитана копия из OPFS, скачан ZIP и восстановлен сайт в новом профиле. |
| WebKit 26.6 на Windows | Проверка записанного в OPFS файла завершилась ошибкой. Приложение предложило экспорт. Скачанный ZIP восстановил сайт в новом профиле. |
| Studio без сети | После первоначальной загрузки и активации service worker отключена сеть. Studio повторно открылась, панель экспортировала ZIP. Та же команда проверена на сервере разработки. |
| Производительность | При повторной проверке на той же машине медиана открытия 10 000 фигур снизилась с 6891 до 4057 мс, каталога с 9418 узлами — с 7709 до 5959 мс. [Фазы, исходные файлы и три прогона](OPENING_PROFILE.md) |
| Локальные тесты | 80 тестов OpenPage, четыре сценария Playwright Chrome и девять тестов чтения .fig в закреплённом движке прошли. Production-сборка упакована, содержимое релизного ZIP сверено с 327 файлами. |

В матрице этапа 0 для каждого из 25 частично реализованных требований добавлено отдельное описание пробела. В ней сохранены исходные статусы версии 0.9.0. [Аудит](AUDIT.md) · [Открытые ограничения](KNOWN_LIMITATIONS.md) · [Workflow релиза](../.github/workflows/release.yml)

# OpenPage 0.9.0

## Этап 0. Аудит 29 ноября 2026 года

Проверены 35 требований по двум редакторам. На исходной версии `fa68219` прошли 75 тестов OpenPage, production-сборка и 87 выбранных тестов закреплённого движка. В Chrome повторены поиск/замена, адаптивный предпросмотр, перенос версий и автономный прототип. Firefox и WebKit прошли просмотр экспортированного HTML. Проверки сайтов дали 60 из 60 без горизонтального переполнения и подтвердили перенос в Studio на выбранной ширине. [Матрица требований, риски и порядок работ](AUDIT.md)

На контрольном .fig с 10 000 слоями медианы трёх прогонов составили 6,434 с для открытия, 120,2 FPS при панорамировании и 148,9 FPS при зуме. Это исходная точка на Chrome/Windows с RTX 3060 Laptop. [Документ, сценарий и методика](AUDIT_BENCHMARK.md)

В отдельном браузерном профиле принудительная авария вкладки после Saved сохранила проект сайта и ресурсы. Очистка данных сайта удалила локальный проект. Ранее скачанный ZIP восстановил структуру и изображение с исходной контрольной суммой. Дальнейшая разработка начинается после согласования этапа 1.

## Responsive editing acceptance

The Windows Chrome walkthrough compared 320, 390 and 768 px renderings of the editable Ridge Notes journal. Closing the preview preserved all captured layer positions, dimensions, sizing policies and the undo head. On a second pass the walkthrough introduced a 55 px edge overflow and a fixed-width rule. It tried and removed a pin, staged a pin and stretch together, sampled the rendered badge at its predicted position and applied both fixes in one undo step. Hidden layers and decorations cropped by an inner frame were omitted from the findings.

A custom 360 px resize moved the right-pinned badge by 30 px, reduced the stretched rule and the nested Auto Layout fill by 30 px, and survived undo, redo and a native-file round trip in a new browser profile. A locked frame inside a section remained inspectable. The narrow layout was exercised through the phone menu at a 390 px browser viewport.

The width-only resize also retained vertical hugging and the original layout settings on the test stack. A separate Kiwi decode read a 360 px Journal frame, a right-pinned badge and a 312 px stretched line from the saved native file.

The static-renderer audit measured all 15 template homepages at 320, 390, 768 and 1280 CSS px. All 60 checks fit horizontally. The editor and preview used the same inner width at each of five presets, and the 768 px design copy opened in the studio with that frame width.

[Research and scope](RESPONSIVE_RESEARCH.ru.md) · [Studio walkthrough](../studio/verify-responsive.mjs) · [Website checks](../scripts/verify-site-widths.mjs) · [Desktop screenshot](design/responsive-preview.png) · [Narrow layout](design/responsive-mobile.png)

Run `node studio/verify-responsive.mjs <studio-checkout> <output-folder> <studio-url>` and `node scripts/verify-site-widths.mjs <studio-checkout> <builder-url>` with Playwright and Chrome installed. Both production builds, the studio Vue type check and all 75 OpenPage tests passed. Regression checks exercised find and replace, native version history, offline prototypes, compiled Figma plugin samples and multipage site export. Direct Figma Design import and testing on physical phones remain open.

## OpenPage 0.8.0

## Design editing acceptance

The release walkthrough opened a two-page native document in Chrome. Its journal contained a repeated place name, a mixed-style label, a locked legal label and a hidden alternate. The route page contained a third editable occurrence.

| Action in the production build | Observed result |
| --- | --- |
| Open **Edit → Find and replace** and choose a scope | Current page found three matches, selection found two and all pages found four including the locked label. The second page had not been visited. |
| Select the second occurrence in the label and choose **Replace one** | Only the second place name changed. Undo restored it. |
| Replace **Harbor** with **Cedar** across the document | Three editable occurrences changed in one command. The locked and hidden labels kept their original text. The replacement kept the first character’s style and the following italic span moved by one character. |
| Press undo and redo | One undo restored the original text and style runs across both pages. One redo reapplied the change. |
| Find a layer by name, rename it and choose **Show on canvas** | The studio switched to the other page and selected the renamed layer. Its text content was preserved. |
| Download the native file and import it into a clean browser profile | The three updated occurrences, renamed layer and italic text were present. |

[Studio screenshot](design/find-and-replace.png) · [Reproducible browser walkthrough](../studio/verify-find.mjs)

Both production builds and the studio Vue type check passed. All 72 OpenPage tests passed, and the validator accepted all 15 website templates. Regression runs covered the two official plugin samples, a multipage static website, version history transfer and standalone prototype playback in Chrome, Firefox and WebKit. The new document-editing walkthrough ran in Chrome on Windows. Importing the exported file into Figma Design itself is still unverified.

To rerun the editing walkthrough with the pinned studio checkout and its Playwright installation, use `node studio/verify-find.mjs <studio-checkout> <output-folder> <studio-url>`.

## OpenPage 0.7.0

For an offline handoff, start with **Example · Ridge Notes → Present → Trail details**. The overlay opens above the journal. **Download HTML** saves a presentation that another person can open directly from disk. For an editable handoff with history, use **File → Save to Version History** and **Download history**. The website builder’s **Manage pages** control publishes a linked multipage site.

## Acceptance on 28 November 2026

| Workflow | Observed result |
| --- | --- |
| Design history | Saved two named snapshots and compared their thumbnails and prototype changes. After a reload with networking disabled, reopened the latest design from the home screen. Imported both versions into a fresh Chrome profile. Reimport added zero duplicates. Opening the older version restored the original centered overlay. |
| Native prototype | Changed the example to a bottom-centered sheet and a Back action. Reopened the saved design and independently decoded the native destination, overlay position, backdrop and click-outside fields. Fixed a reader issue that previously lost native overlay settings on reopen. |
| Standalone presentation | Opened the exported HTML directly from disk in Chrome, Firefox and WebKit on Windows at a 390 px viewport. Checked overlay size and position, its Done action, dismissal outside the overlay, Escape, screen navigation and Back. Network access was disabled or blocked. |
| Website builder | Added a Schedule page and a hero in the editor. Linked to it from the homepage, changed its HTML filename, duplicated it, redirected an incoming link on deletion and undid the deletion. Followed the link in editor preview and again after extracting the static ZIP and opening the homepage with networking off. |
| Existing plugins and templates | Ran the official Figma rectangle and UI messaging examples after the changes. The rectangle command remained undoable, failed edits rolled back, the plugin library persisted, and all 15 bundled website templates passed CLI validation. |

[Overlay running on a narrow screen](design/overlay-preview.jpg) · [Two saved versions and their changed layers](design/version-comparison.png)

The production builds, the studio Vue type check and all 67 OpenPage tests passed. The studio patch applies to the pinned upstream source. Reproduce the prototype and history walkthrough with `node studio/verify-prototype.mjs <studio-checkout> <output-folder> <studio-url>` and Playwright’s Chrome channel. Append `firefox` or `webkit` to check the generated HTML in those installed engines.

The hosted Figma Design import is still pending. Opening Figma’s file browser reached its sign-in page. Browser round-tripping and native file inspection establish the results in the table. Physical phones and tablets were outside this release run.

## OpenPage 0.6.0

The design studio now authors native Smart Animate transitions and runs local Figma Design plugins. In **Example · Ridge Notes**, choose **Present**, then **Read field guide**. To change the motion, select the button layer and open **Prototype**. Use **Plugins** to run a built-in command or import a compiled package.

## Release verification

| Workflow | Observed result |
| --- | --- |
| Native design file | Edited the outbound transition to 780 ms, linear, and downloaded the file through the studio. Reopened it in a fresh Chrome profile and played the link. Decoded the Kiwi records separately. Both destinations resolved to the intended frames. The outbound action was Smart Animate at 780 ms, and the return was Smart Animate at 450 ms with ease-in-out. |
| Offline presentation | The exported HTML contained 22 distinct intermediate images for the outbound transition and 12 for the return. With the network disabled, Chrome at 390 px navigated both ways and honored reduced motion. |
| Third-party plugin with document edits | Imported Figma’s official Conditional Plugin ZIP. It created five orange rectangles at x = 0, 150, 300, 450 and 600, selected them and fit the viewport. Undo removed the five objects in one step. A separate plugin that threw after creating a layer rolled back that layer. |
| Third-party plugin with UI | Imported Figma’s Post Message example from a folder. Its sandboxed UI sent a message, the main script returned a timed response and the UI received it. Installed plugins persisted across reload. Removing a plugin updated the library. |
| Editor tools | Ran all four built-in commands on editable rectangles, checked their names, positions and selection, and played dissolve, push and instant transitions. The Russian toolbar fit a 360 px viewport. |
| Build | The studio Vue type check, both production builds, all 58 OpenPage tests and the Ridge project validation passed. The integration patch applies to the pinned upstream revision. |

The two third-party packages used the original manifests and code from [Figma’s plugin samples](https://github.com/figma/plugin-samples/tree/03131bef561eb25ee2b704e3b39e40acc70330e0). The TypeScript sample was compiled with esbuild. Local round-trip and binary inspection cover OpenPage’s export. Import in Figma Design requires a separate verification in the hosted editor.

## OpenPage 0.5.0

OpenPage includes the website builder and a local design studio with real `.fig` documents. Start at [Design Studio](WORKSPACE.md) or the [template gallery](QUICK_START.md). On the studio home screen, **Example · Ridge Notes** opens a two-screen design. **Present** runs it.

## Acceptance on 27 November 2026

| Workflow | Observed result |
| --- | --- |
| Website editing | In three fresh browser profiles, selected Design Festival, edited its heading, replaced the hero image, added a FAQ, changed the theme and opened the AI handoff. Downloaded both ZIPs, checked the replacement image bytes and heading, imported the editable ZIP into another profile, waited for Saved and reloaded. |
| Website → design | In Chrome, opened each of the 15 templates as editable designs, alternating 390 px and 1280 px previews. Verified frame width and native text nodes. Imported the illustrated Design Festival mobile page in Firefox and WebKit as well. |
| Freeform editing and prototype authoring | Opened the native Ridge Notes file, followed both links and added a third on-click link to an artboard using the layers panel and prototype dialog. Downloaded the edited file, reopened it in an independent profile and followed a link. Decoded the exported Kiwi records separately and resolved all three native navigation actions to the intended frame GUIDs. |
| Standalone review | Downloaded HTML, disabled the network, opened the file at a 390 px viewport and used both linked buttons. The document fit the viewport. |
| Shared design | Two independent Chrome profiles joined the same room using a private loopback MQTT broker for discovery. The second profile received the document over WebRTC. A layer rename from each profile appeared in the other. |
| Local persistence | The Windows WebKit backend rejected IndexedDB writes containing a Blob. OpenPage retried with image bytes in a new transaction. Reimport, saved-state reload and image retention then passed. Older projects with stored Blobs also passed the regression suite. |
| Build and tests | The TypeScript check and production Vite build passed. All 55 OpenPage tests passed, including all 15 portable template round trips. The CLI validated the Design Festival project. In selected OpenPencil suites covering component variants, variables, geometry and auto layout, 300 tests passed and 15 were skipped. The integration patch applies cleanly to the pinned upstream revision. |

The three browser engines exercised on Windows were Google Chrome 158, Playwright Firefox 155 and Playwright WebKit 26.6. Each opened the native example, rendered its artboards and followed its prototype links. The standalone HTML and two-peer tests ran in Chrome. These were developer acceptance runs. Real-device Safari, cross-network NAT traversal and an import into Figma's own hosted editor were outside the verification environment.

OpenPage implements basic native click navigation. Figma's complete prototype behavior, enterprise permissions, cloud history and plugin marketplace remain outside this release. The site designer and native studio retain their own file formats. [Known limitations](KNOWN_LIMITATIONS.md) · [Engine compatibility matrix](https://openpencil.dev/reference/figma-compatibility).

[Design studio screenshot](design/design-studio.jpg) · [Template gallery screenshot](design/workspace-catalog.jpg) · [Website editor screenshot](design/workspace-editor.jpg).

# Previous release 0.4.0-rc.1

[Open the local editor](QUICK_START.md). The catalog has two illustrated entry points for Design Festival and Ridge Notes. Each opens its live template preview. The remaining thirteen templates are available in the same gallery.

The editor supports a hand tool, zoom, fit to width and true desktop and phone artboard widths. Layer visibility, names, direction and item spacing are optional properties in the version 1 document. Existing files use their previous defaults. Older editor builds can reject files saved with new fields. Static exports contain the visible page markup and the editable source document, including its hidden content.

The layer model draws on OpenFig's account of named nodes and stable identifiers. Canvas navigation, layer visibility, auto layout and style transfer follow OpenPencil interaction patterns. All implementations here use OpenPage's section model. [OpenFig format research](https://github.com/OpenFig-org/openfig-core/blob/main/docs/research.md) · [OpenPencil](https://github.com/open-pencil/open-pencil) · [OpenPencil feature matrix](https://openpencil.dev/reference/figma-compatibility).

The production build and all 49 Vitest tests passed. The CLI validated the Design Festival project. Tests cover all 15 template round trips, visible and hidden markup, asset retention, zero gap, layer-name escaping and compatible style transfer.

In the Chromium in-app browser at 1280 × 720 I opened a featured template, renamed and hid the hero, undid the change, zoomed, dragged on both axes and duplicated a layer with the keyboard. A reload restored its name, direction and 24 px gap. Copying those settings to the features section preserved its text. I also exercised static ZIP download. At 390 × 844 I checked canvas fit, properties and preview. Firefox and Safari were not exercised for this release.

[Template catalog](design/workspace-catalog.jpg) · [Design Festival editor](design/workspace-editor.jpg).

# Previous release 0.3.0-rc.1

The local editor is at [127.0.0.1:4173](QUICK_START.md). Open **Projects & templates** to enter the new workspace from an existing project.

The catalog offers 15 editable sites in five categories, search, saved projects, and desktop/mobile previews. The editor has a layer list, central canvas and section properties. Narrow screens show one panel at a time. The portable project format remains version 1.

The production build and all 46 tests passed, including editable/static ZIP round trips for every template. In the Chromium-based in-app browser I tested category filtering, text search, template preview, creation, saved projects, FAQ insertion and Undo. At 390 px I edited and saved a heading, switched between properties and canvas, and opened the studio template from the catalog. The document fit the viewport width. Firefox and Safari were not exercised. A browser automation log included an unattributed MutationObserver error during the walkthrough. All listed actions completed.

[Gallery screenshot](design/workspace-catalog.jpg) · [Editor screenshot](design/workspace-editor.jpg).

# Previous release 0.2.0-rc.2

On 27 November 2026, OpenPage 0.2.0-rc.2 passed local acceptance in the Chromium-based in-app browser. The editor runs at [127.0.0.1:4173](QUICK_START.md) and includes an [introduction](QUICK_START.md). To reproduce that address from the source, run `npm ci`, `npm run build` and `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. The browser associates projects with the address and port where they were created.

## Changes

After an ordinary reload or the closure of the previous editing tab, a saved project can regain editing access automatically. OpenPage uses an optional Web Lock to verify that the former writer has gone and checks the project owner and revision inside the IndexedDB transaction before saving. Older reservations and browsers without Web Locks retain the explicit **Edit in this tab → Reopen latest** action.

When local storage fills up, the editor offers a portable backup and a retry. Category filters and template viewport controls have accessible group labels. An asynchronous thumbnail error updates a live status region.

## Browser walkthrough

A separate origin on port 4185 opened directly on the three start actions. No user projects were cleared. I previewed Sunday Coffee, created a project and changed its hero heading and photo in the editor. The FAQ appeared immediately after Hero, selected. Undo reduced the section count from six to five and Redo restored it to six. Switching to Signal kept the image and custom settings.

Reload restored the editable project, including the new text, image and section order. A second tab opened read-only while the first was alive. After closing the first tab and reloading the second, I edited and saved a new heading without using manual takeover. [Editor after reload](design/reload-verified.jpg) · [Second tab with the same project](design/recovery-second-tab.jpg).

I copied the external-agent prompt and downloaded both ZIPs through the interface. The editable ZIP included all four guide/schema files, site.json and both image files. Its hero contained the replacement photo byte for byte. I changed one heading in the ZIP using a generic ZIP/JSON editor and reimported it through **Import result**. The new heading, image and six sections appeared in a separately named imported project alongside the original. The static ZIP opened via its own HTTP server and loaded both local images at 1536 pixels intrinsic width. The HTML contained the saved heading, image description and no script element.

I transferred editing access to another tab and saved a new heading there. When the previous writer tried to save different text, it showed the conflict banner and preserved its local heading for backup or copying. Reloading the new writer showed its own saved text.

## Verification and limits

All 34 tests passed, the production build passed and the resource-aware validator accepted coffee, portfolio and services. The tests cover concurrent recovery, aborted restoration, legacy guards, rejected lock requests and transaction rollback. Simulated quota and abort tests verified that a failed save leaves stored records intact, allows export of the unsaved text and image, and succeeds on retry.

This was a developer walkthrough. Firefox and WebKit were unavailable in the browser-control inventory and standard local runtime directories. Safari requires its own test, independently of WebKit. Physical screen-reader use, real disk-quota exhaustion, browser eviction and abrupt process termination remain unverified. The editor targets desktop authoring. Projects live in this browser on this device, and a downloadable project ZIP serves as a portable backup.

The portable format is still version 1. Source checkpoints `accepted-0.1.1-rc.1` and `candidate-0.2.0-rc.1` preserve the earlier versions. The [previous acceptance report](FIRST_RUN_ACCEPTANCE.md) records the migration of 11 saved projects, the earlier complete AI handoff and the desktop/mobile screenshots. The [Quick Start](QUICK_START.md) describes editing and recovery.

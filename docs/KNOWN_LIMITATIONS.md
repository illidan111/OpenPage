# Known limitations

## Актуальные ограничения 0.10.0

- Очистка профиля удаляет проекты, локальную историю и OPFS. Для восстановления в пустом профиле требуется заранее сохранённый внешний ZIP. Время запроса скачивания не подтверждает, что пользователь сохранил файл.
- Автокопирование работает, пока страница открыта и браузер исполняет таймеры. При недоступности Web Locks используйте ручной экспорт. Авария до последней зафиксированной правки, утрата физического диска и исчерпание реальной квоты остаются вне проверенного сценария.
- В WebKit 26.6 на Windows контрольное чтение OPFS не подтвердило запись. Интерфейс сообщил об ошибке, экспорт и восстановление из ZIP прошли. Автокопирование в реальном Safari и на iOS требует отдельной проверки. В Firefox 155.0 OPFS и перенос ZIP проверены.
- ZIP ограничен 256 МиБ. Восстановление использует отдельные транзакции для сайтов, версий и библиотек. При прерывании между ними можно повторить импорт. Нескачанные удалённые макеты, ключи, плагины, undo и настройки интерфейса не экспортируются. [Состав ZIP и восстановление](STORAGE.md)
- Профиль открытия охватывает два одностраничных файла и один GPU. Замеры на встроенной графике и реальные командные документы с иными шрифтами и объёмом ресурсов ещё нужны. Прямой импорт файла в Figma Design остаётся неподтверждённым. [Профиль по фазам](OPENING_PROFILE.md)

## Историческая проверка версии 0.9.0 на этапе 0, 29 ноября 2026 года

- **Локальные данные.** У сайта со статусом Saved может отсутствовать независимая копия. В изолированном Chrome очистка данных origin удалила все проекты тестового профиля. Ранее скачанный архив позволил восстановить проверенный сайт. Общего экспорта всех сайтов, макетов и снимков, а также ротации внешних бэкапов в этой поставке не найдено.
- **Восстановление.** Проверена авария renderer после подтверждённого сохранения одного сайта. Сбой до фиксации текста, авария всего браузера, физическая потеря диска и исчерпание реальной квоты этим опытом не покрыты.
- **Производительность.** Замеры 10 000 слоёв относятся к простым фигурам, одному GPU и Chrome. Открытие заняло 6,33–6,73 с. Сложные документы и слабое оборудование требуют отдельного замера.
- **Совместимость.** Переоткрытие .fig в OpenPage проверено. Результата непосредственного импорта в Figma Design по-прежнему нет. По нему пока нельзя назвать точный перечень потерь. Браузерный прогон WebKit на Windows также не заменяет проверку Safari на устройстве.

[Полная матрица 35 требований и долг](AUDIT.md) · [Сценарий измерений](AUDIT_BENCHMARK.md)

## Design Studio

The studio supports local files and live peer rooms. Figma organization permissions, hosted version history and Figma's plugin marketplace are outside this distribution. The prototype editor handles click navigation, back actions and opening and closing overlays between frames on one page. The player supports instant, dissolve, push from the right and a subset of Smart Animate. Smart Animate pairs visible sibling layers of the same type and name, in their order for repeated names. Changes to gradients, text content and vector contours use discrete changes or fades. Spring curves, arbitrary cubic curves, scrolling, manually positioned overlays, overlay swaps and conditional flows are outside the player. HTML presentations embed screen images, links and sampled transition frames. Output size and first-play preparation time grow with screen and transition count.

Responsive preview compares widths of page-level frames and frames inside sections. It checks horizontal layer bounds within the viewport height. The report can include intentional bleed and does not check text ink, sibling overlap, shadow bounds or arbitrary mask contours. Suggested fixes target eligible direct children. Rotated layers, children controlled by Auto Layout flow and locked layers can still be inspected. Each trial uses a copy of the loaded scene, so large documents can take longer to render.

Find and replace searches literal text and layer names on visible layers. Whole-word matching uses Unicode letters, combining marks, numbers and underscores as word characters. Locked results are visible in the list and excluded from edits. Replacement text inherits the formatting of the first matched character; formatting elsewhere in the layer is preserved. The scope covers one open design at a time.

Named versions are explicit snapshots stored in the current browser profile. Clearing site data removes them. A history ZIP transfers up to 500 snapshots totaling 128 MiB and includes their editable native files. An imported version opens as a separate copy. Comparison matches native layer IDs and reports changes in selected properties such as size, position, basic appearance, text, layout and prototype actions. The previews are the thumbnails embedded in the two files. Version history transfer does not merge independently edited designs.

Plugins run locally with the supported Figma Design API 1.0.0 methods. Import a compiled package from its author. Community marketplace installation, widgets, command parameters, remote services, private APIs and privileged manifest permissions are outside this release. Package limits are 4 MiB per source file and 12 MiB total. Main scripts run in QuickJS with a 32 MiB runtime limit and a 1.5-second synchronous execution budget per callback. Plugin interfaces use isolated HTML frames. Fonts, browser text metrics and complex imported files can render differently in different editors. The site-to-design conversion runs in one direction. See the [upstream compatibility matrix](https://openpencil.dev/reference/figma-compatibility) and the [OpenPage acceptance report](STATUS.md).

## Website project format

The following constraints apply to editable website projects.

- The editor shows three panels on a wide screen. Narrow screens use a Layers, Canvas and Properties switcher. Basic editing was checked at a 390 px browser viewport. Physical phone and tablet input still need device testing.
- The supported project format is `site.json` version 1 with up to eight pages and 60 sections per page. The homepage keeps its `index.html` filename. Removing another page can redirect incoming links to a replacement page, at the top of that page.
- The editor supports eight block types and three presets. It does not edit arbitrary HTML, React, CSS, JavaScript, or unknown schema fields. SVG assets are not supported; image imports are raster formats only.
- Images and project backups are stored locally in the browser or in user-managed ZIP files. There is no account, cloud synchronization, collaboration, hosted site, or built-in AI. Browser storage availability and quota vary. Atomic ownership/revision checks protect against stale writes from another tab; changes are not merged. When you reopen a saved project, OpenPage can restore editing access if it can verify that the previous tab has closed. Older reservations and browsers without Web Locks may still require **Edit in this tab → Reopen latest**. Back up any changes in the current tab before reopening.
- Current safety/resource ceilings include 1 MiB for JSON, 8 MiB per image, 32 MiB total project image data, 36 MiB per ZIP, 100 asset records, 4,096 pixels per image axis, and 16 megapixels per image. Limits may evolve; check `src/model.ts` and `src/validate.ts` for the current implementation.
- Undo history is bounded to 60 project changes and a 64 MiB retained-asset budget; older history can be dropped for image-heavy work. History is session-local.
- An external agent can edit supported project data, but OpenPage cannot safely reconstruct arbitrary source-code edits into sections. Keep original backups before changing projects.
- Browser review covered the Chromium-based in-app browser. Firefox, WebKit, real Safari, full screen-reader behavior and real browser storage-quota exhaustion have not been tested. A future WebKit check would not be equivalent to testing real Safari.
- Editable ZIPs include agent instructions, a format guide and machine schema, but no executable validator. Agents can use their own schema tooling and reimport into OpenPage for additional link/resource checks; the repository CLI is optional with a source checkout.
- Static export contains client-side files only. It does not provide form handling, email delivery, payments, databases, authentication, or other server-side behavior. Contact details are ordinary links.
- AI-generated demo photos can contain artifacts. Their origin is documented in [docs/ASSETS.md](ASSETS.md); review them before any real-world use.
- The app is not publicly deployed or hosted by this repository. See [QA results](QA.md) for the checks that have been run and [release status](STATUS.md) for the current local candidate state.

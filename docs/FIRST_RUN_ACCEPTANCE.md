# First-run product acceptance

Accepted local candidate: **OpenPage 0.2.0-rc.1**, product commit `d7b9a38`, 7 November 2026. Baseline `26ed882` is protected by annotated tag `accepted-0.1.1-rc.1`. Scope and design contracts: [FIRST_RUN_SPEC.md](FIRST_RUN_SPEC.md). No public deployment or remote repository was created.

## Baseline inspection and preservation

The lead inspected the actual current editor: New was a text/icon template list, Add section was an eight-name/icon grid, and Theme already had preset labels/swatches and a reset action. These existing controls are extended rather than duplicated. The active user-selected project was the fictional Alex Rivera portfolio; no content was changed during baseline inspection.

Before the storage upgrade, the Project menu contained 11 saved IDs. The active ID was `site-6168f556-c233-4d5b-a0bf-a318a70fefb9`. A real editable ZIP backup was downloaded through the old UI and retained for older-package compatibility checks. No browser data was cleared. Fresh-state acceptance used a separate local origin, preserving the user's existing origin.

Baseline IDs for post-upgrade comparison: `site-6168f556-c233-4d5b-a0bf-a318a70fefb9`, `site-aa1c2312-482e-44ac-87dc-3a97b2de9548`, `site-15fd8b04-37ac-45cf-a994-4c4f9590bda0`, `site-4a67a1f7-5a63-41e4-821d-38be2b1a3a26`, `site-167513aa-e4aa-4b87-9ad2-14f872a8e062`, `site-383dbd3b-a666-4a92-af51-252e715f7dd7`, `site-3982139f-f501-47df-9a3c-8bfba043fca1`, `site-37d6f968-a6b8-47c1-b47f-3ad875d23fa6`, `site-f29169a4-ddb3-46b9-8bbc-4ae955ac4f4d`, `site-24b8711c-6550-4df0-b28e-bc9b1ad245da`, `site-555d5940-f6c3-430b-af48-069252c52285`.

## Browser availability

The available browser-control inventory exposes Chromium-based IAB and Edge. Firefox and WebKit are not exposed by the supported surface. Do not describe either as tested/supported, or equate a future WebKit test with real Safari. This is a lead-operated acceptance walkthrough, not research with real external users.

## Preservation after upgrade

The lead reloaded the original `127.0.0.1:4173` tab with the final build. All 11 IDs above and the active Alex Rivera ID were unchanged. A new UI download had a `site.json` identical to its pre-upgrade backup. The older ZIP also imported at the separate QA origin with eight sections. No original project was edited or deleted. Previous release ZIPs remain alongside this candidate.

IndexedDB now uses version 2 with separate ownership/revision metadata; the portable document remains version 1. Older application builds cannot write the upgraded database. The source rollback tag does not downgrade a browser database: use a portable ZIP at a separate origin when testing the old build.

## Lead-operated first-run walkthrough

The initial production build was tested at the unused `127.0.0.1:4182` origin. Mobile launcher checks later used the separate `localhost:4182` origin. Existing browser storage was never cleared.

| Action | Observed result |
| --- | --- |
| Clean first visit | Start blank, Choose a template and Open project appeared with three real rendered template thumbnails. No sample project was silently created. |
| Preview Sunday Coffee, choose Mobile, close | Both local images loaded; preview content/scroll widths were both 373px. Closing restored focus to Preview Sunday Coffee and no saved-project entry appeared. |
| Use template | The editor opened with five sections and the optional three-step hint. The isolated project was renamed First-run walkthrough. |
| Edit text and image | Hero changed to `A fresh start, made here.`; its image was replaced with the local interiors sample and new alt text. The original gallery image remained. |
| Visual library | All eight real starter previews appeared. Content filtered to Features/Gallery/FAQ. FAQ inserted after Hero, was selected/revealed, and Undo/Redo removed/restored the same ID. Start-of-page insertion and Undo also worked. |
| Blank entry | Created an empty page; destination read Empty page. Add Hero yielded one section; Undo restored zero. |
| Theme | Set accent `#ae5268`, chose Signal, and observed the inherited typeface change while custom colors, content, images and order remained. Reset custom theme settings restored Signal defaults; one Undo restored custom values. Preset Undo/Redo restored the selected preset. |
| Optional tip | Dismissal persisted when another project was created and did not enter the exported document. |
| About | Both Open editor controls returned to the existing state. About uses the actual current editor screenshot. |

The three actual templates remain distinct: warm editorial coffee, dark monospace portfolio, and a spacious service site with pricing/process/FAQ. No new block types or duplicate launcher were added.

## Actual external-agent round trip

The lead clicked Copy prompt and read back the resulting clipboard text. The actual Download project ZIP contained `site.json`, `DESIGN.md`, `AGENTS.md`, `FORMAT.md`, `project.schema.json`, and two images under `assets/`; every prompt filename existed. Bundled FORMAT makes the repository CLI optional and names the root-level schema.

Luna received only that ZIP and followed its bundled instructions using generic JSON/ZIP tools. It changed the hero to `A local project, ready for the next step.` and appended one question to the existing FAQ. Existing project/page/section IDs, asset metadata, instruction files and both image SHA-256 values were preserved. An independent JSON Schema validator was unavailable in that isolated handoff; no source helpers were used or claimed.

The lead imported `openpage-first-run-agent.zip` through Import result. OpenPage validated it, retained both images and showed the changed text/question. The FAQ heading was then edited visually to `Questions — edited visually after AI`. This verifies editor → generic external agent → editor using only the downloaded package.

Importing an invalid fixture with a `javascript:` link closed the AI dialog and displayed the offending section/field, recovery instructions and the unchanged-project message. The visually edited FAQ remained intact.

## Downloads and independent rendering

Export separated the editable project from the standalone site and explained local storage/backups. Notices accurately said **download prepared**. The actual static ZIP was extracted and independently served on port 4183. HTML, CSS and both local images loaded; there were zero script elements. External-agent text, subsequent visual FAQ edit and `#ae5268` accent were retained. Content/scroll widths were equal at normal 1280px desktop (1265px) and 390px mobile (375px); long text wrapped and the image fit. Instructions explained full extraction, index.html and static hosting without promising a backend.

Existing export tests generated both ZIP kinds for all three final demos, reimported the documents, compared image bytes and checked real responsive CSS. The six demo ZIPs are delivered separately from source.

## Two-tab safety

Two real same-origin tabs were exercised. The second opened read-only; explicit Edit in this tab → Reopen latest transferred access, then it saved `Saved safely from the second tab.` The first retained an invalid URL draft while inactive. Correcting it to `mailto:local-draft@example.com` produced a stale-write rejection: the conflict view kept that local link and the older heading. Download project exported this snapshot. Work on a copy created a fresh project ID retaining the local change. Opening the original from the saved list fetched the second tab's new heading from storage, proving the original was intact.

The correctness boundary is an atomic IndexedDB owner/revision comparison before project/index/settings writes. It does not depend on BroadcastChannel, Web Locks or a heartbeat. Tests cover two connections, legacy records, takeover, stale queued writes, failed-write immutability and guarded release.

Conservative limitation: a reload or closed/crashed tab can leave a reservation. Single-tab reload sometimes restored read-only during acceptance. The final message says the project **may** be open elsewhere; the documented explicit reopen recovers it. No automatic merging or silent takeover is claimed.

## Defects found and corrected

- Package instructions originally referenced repository-only paths/commands; maintained bundle instructions now reference real files and make the source CLI optional.
- Review found a pending image decode could finish after the last save but before a project switch. A transition fence cancels that late application; a focused deferred-decode regression was added.
- Autosave timers now retain their originating writer/snapshot so a same-ID reopen cannot enqueue an old snapshot with a new token. Stale queued writes have deterministic coverage.
- Editor keyboard shortcuts are disabled while About is visible, preventing invisible Undo actions.
- Invalid import errors previously remained behind the launcher/AI dialog. The final build closes the dialog; the visible error and unchanged content were rechecked.
- Read-only wording now accounts for a reservation left by a reload or closed tab.

## Verification

| Check | Result |
| --- | --- |
| Lead, final npm test | **27/27 passed**, two test files. |
| Lead, TypeScript/Vite build | Passed; `index-AAsfAxr4.js`. |
| Lead, CLI validation of coffee/portfolio/services | All three passed with resources. |
| Independent Astra review | Reviewed changed storage/recovery, independently ran 26 tests, requested the missing upload-race regression included in the final 27-test suite. |
| Sol, clean clone of d7b9a38 | npm ci, build, 27 tests and three CLI validations passed; npm reported zero known dependency vulnerabilities at installation. |
| Final source ZIP installation | Recorded in the separate `openpage-0.2.0-rc.1-CHECKS.txt` beside the source ZIP. |
| Keyboard basics | Modal initially focuses Close; Tab reaches Insert; Escape closes and restores Add section. Shift+Tab reached the browser/body boundary; full keyboard/screen-reader review is not claimed. |
| Logs | Final original editor, About and standalone tabs had no captured warnings/errors. One long-running QA tab recorded an unattributed MutationObserver error during automation; no authored-source occurrence or visible app failure was found. Vite includes a modulepreload fallback observer in the bundle, so the error is not definitively attributed to tooling. This is not a claim of a zero-error console session. |

## Visual comparison and copy ledger

Actual screens were captured with CUA/IAB `getScreenshot()` and inspected with `view_image` beside all three ImageGen concepts. The concept files are 1487×1058; matching desktop comparison used a 1488×1058 viewport (one pixel of width rounding). Saved launcher/library shots are 1488×1058; the native About content capture is 1473×1047. The normal viewport was also checked at 1280×720, with mobile checks at 390×844 (About's native content capture is 375×812). An immediate stale/cropped screenshot after resizing was replaced with the settled native screenshot and checked geometry.

| Point | Concept/contract | Render and resolution |
| --- | --- | --- |
| Launcher layout/spacing | Three start panels, then three templates and backup note | Same order/equal columns. The specified 1160px maximum deliberately makes it more compact than the generated edge-to-edge image. |
| Copy/controls | Required entry labels, heading, Preview/Use template | Retained. Existing template descriptions replace generated category shorthand; redundant `Your current work stays safe` is omitted. No fabricated proof or claims. |
| Palette/surfaces | White, cool gray #f4f5f7, green #28634a, thin borders | Matched across new UI; no decorative gradients or image tint. Website palettes remain actual project data. |
| Typography/icons | System sans UI, existing O logo and outline icons | Specified UI scale and existing editor density retained. Concept's invented logo/Publish action corrected to actual OpenPage/Export chrome. |
| Preview assets | Generated images define framing only | Actual shared renderer/templates/starters used. Missing starter images remain honestly empty; generated prices/testimonials/photos are not copied into data. |
| Library | Destination/categories/three-column grid/Undo note | All eight blocks represented; scrollable body. At 390px, one column and wrapped categories; dialog content/scroll widths both 341px. |
| About | Two-column opening, three explanations, footer | Matched; imaginary Riverside replaced with the real Sunday Coffee editor. Its taller authentic aspect intentionally changes screenshot balance. |
| Responsive behavior | Stacked continuation of the same system | Launcher has no horizontal overflow at 390px; Choose a template focuses/scrolls to cards. About content/scroll widths both 375px, with naturally stacked image/text. Full mobile authoring is not claimed. |

Above-the-fold copy was compared to the spec/concepts. Intentional differences are the documented description substitutions, omitted redundant reassurance, actual preview content, and required AI/recovery controls. The implementation was faithfully verified against the accepted contract with these adaptations; no unresolved material visual mismatch was found. This is lead design acceptance, not an external agency's endorsement.

Actual screenshots: [launcher](design/launcher-verified.jpg), [library](design/library-verified.jpg), [editor](design/editor-first-run.jpg), [theme](design/theme-verified.jpg), [AI](design/ai-verified.jpg), [two-tab protection](design/two-tabs-verified.jpg), [About](design/about-verified.jpg), [About mobile](design/about-mobile.jpg), [mobile export](design/export-mobile.jpg). Concepts: [launcher](design/launcher-concept.png), [library](design/library-concept.png), [About](design/about-concept.png); [prompts](design/FIRST_RUN_PROMPTS.md).

## Remaining limits and handoff

Firefox, WebKit and real Safari were not tested; WebKit would not itself establish Safari support. Physical IME composition, full assistive-technology review, real quota/eviction/private-mode failure and abrupt termination remain untested. The browser-control environment blocks file:// navigation; separate HTTP rendering was verified, with renderer/unit evidence for portable file links. No external-user research was performed.

The editor remains a desktop tool with the bounded v1 format/history/resources, no page-management UI, accounts, cloud/collaboration, payments, server forms or hosting. Agents edit the supported document, not arbitrary app code. See [Quick Start](QUICK_START.md) and [limitations](KNOWN_LIMITATIONS.md).

The original editor remains at `http://127.0.0.1:4173/`, with the original Alex Rivera project active. About: `http://127.0.0.1:4173/?view=about`. QA tabs and 4182/4183 servers were closed. Root/Astra wrote specifications/acceptance and operated verification; Sol 6.1 implemented product/tests/configuration, Luna 6 handled isolated About UI, documentation and the generic external package edit. No continuing background development is claimed.

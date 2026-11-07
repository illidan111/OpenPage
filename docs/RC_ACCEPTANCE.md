# Release-hardening acceptance

Date: 7 November 2026. Baseline: `56dcf4f`; accepted product changes: `dfccdae` and `4b1fdc4`. Candidate: **0.1.1-rc.1**. This continues the existing editor and version-1 format; it is not a rewrite. No public deployment was performed.

## Baseline capability classification

| State | Capability and evidence |
| --- | --- |
| Working and rechecked | Template/blank creation, adding Hero/Features/FAQ, inspector edits committed on blur, image upload and alt text, theme/accent changes, button reordering with undo/redo, saved-project restoration, editable ZIP download/import, static ZIP download and independent rendering. These were operated through the production browser UI. |
| Partial | Text persistence depended on leaving the field; unsaved draft text was not reflected in save status. External-agent handoff needed the separate source repository, which the original instructions did not clearly explain. Browser/accessibility coverage remains limited. |
| Broken at baseline | Focused text could disappear on reload while the UI said Saved. A schema-valid email containing an apostrophe was saved but omitted from rendered contact details. Read-only review also found missing IME Enter protection and a direct-file home-link discrepancy. |
| Absent by design | Page creation/deletion UI, arbitrary source/HTML import, server forms, accounts/cloud storage, concurrent editing and built-in AI. These remain outside this hardening pass. |

## Recorded defects

| Priority | Action / expected / actual baseline behavior | Owner |
| --- | --- | --- |
| P0 | Type `Good coffee. A fresh start.` in the focused Heading field and reload. Expected: retain the text or warn about pending work. Actual: Saved remained visible and the old `Slow mornings.` text returned. Reproduced by the lead. | Sol |
| P1 | Export a supported `./` home link and open the HTML directly. Expected: open the exported index page. Static output retained a directory URL while editor preview treated it as index. Code-level finding; targeted regression required. | Sol |
| P2 | Set contact email to `o'connor@example.com`. Expected: visible working contact link. Actual: the inspector persisted it, but the page omitted the email entirely. Reproduced by the lead. | Sol |
| P2 | Confirm an IME candidate with Enter in a single-line inspector field. Expected: continue composition normally. Code lacked the composition guard already present in canvas editing. | Sol |
| P2 | Hand an exported project to an agent following the old README. Instructions referred to repository-only files and commands without explaining the separate source folder. | Sol / Luna |
| P2 | Import a ZIP with an unsafe link. Error identified the section/field but did not explain recovery or reassure that the current project remains. | Sol |

## New-user browser walkthrough

Used the IAB/Chromium UI against `http://127.0.0.1:4173/`. Created separate acceptance projects; pre-existing saved projects were not overwritten.

- Created a fresh coffee template, renamed it `RC walkthrough`, edited its heading and downloaded its editable ZIP through the actual Export dialog.
- Created a blank project, added Hero, Features and FAQ, entered a long heading and description, uploaded the local coffee image and changed its alt text.
- Changed Studio to Signal and accent to `#87c8ff`; image/content remained. Moved FAQ above Features, then Undo/Redo restored the exact section-ID orders.
- Mobile preview had content width and scroll width both 373px. Reload restored the three sections, their order, text, image and color.
- Renamed this project `RC blank site`, downloaded the editable ZIP, imported it as a separate copy, then downloaded its static ZIP.
- Extracted the actual UI static download and served it independently on port 4181. The image loaded from `assets/`, CSS retained the accent, and the exported document contained zero scripts. At a 390px browser viewport, content/scroll widths were both 375px; the long heading wrapped and image fit.

## Real external-agent round trip

Sol received the actual UI-exported `rc-walkthrough-project.zip`. Using generic PowerShell JSON/ZIP operations and the documented CLI, without editor-internal functions, Sol changed the hero heading/body/CTA, changed the theme to Signal with accent `#D6F17C`, and added the supported `coffee-agent-faq` section before contact. Existing project/page/section IDs, asset metadata and image SHA-256 stayed unchanged.

The lead imported that returned ZIP through the UI and observed six sections, the changed content/color and two loaded images. The new FAQ remained editable: its heading was changed through the inspector to `Before your next visit — edited visually`. An invalid variant containing a `javascript:` link was then rejected with the exact section/field error; the visually edited FAQ and current images remained. This proves mouse editing → external document edit → mouse editing on an actual downloaded bundle.

## Draft regression checks

The first draft-fix build was inspected in production before the final corrected build:

- Inspector: `Editing…` appeared immediately, changed to `Saved` without blur, and reload restored `Focused text survives reload`.
- Two idle-saved updates within one focused field (`Grouped edit one`, then `Grouped edit two`) were one history step: Undo restored the pre-focus text, Redo restored the final text.
- Inline heading input likewise saved without blur and survived reload.
- Invalid URL input showed `Invalid text` and `aria-invalid=true`. Further review found invalid drafts were discarded on blur, so the final implementation still needs the explicit-discard correction below.
- Typed inline while a 360×640 portrait image completed upload. Text and image both survived, the portrait loaded, and mobile content/scroll widths were both 373px. Two Undo actions restored the original text and 1536×1024 coffee image.
- Alt+ArrowUp on the FAQ handle changed the expected order. Pointer drag of Hero after Gallery changed the exact section-ID order; Undo restored it.
- Production console inspection returned no warnings/errors.

Additional review raised an async replacement race: typing during an import/open could create a new draft after the initial commit barrier. The final implementation makes the workspace inert during the transition and rechecks staged drafts after awaited writes, before replacing the current project. This was fixed, not accepted as a limitation.

An automated IAB `reload()` did not expose a native beforeunload prompt. Do not claim that prompt was visually verified; distinguish the tested idle persistence from unload-guard code/tests.

## Final acceptance

- Invalid `https://` remained in its field after clicking Export or another section; no export dialog opened and focus returned to that field. Escape restored the last accepted link, after which Export worked. The old automatic discard on blur is gone.
- Actual ZIP import showed `main[inert]` while the UI said `Checking project…`; the attribute disappeared after completion. Independent review accepted the final draft barrier and the deferred-write regression.
- Invalid ZIP import now states the offending section/field, says to fix `site.json` or choose another file, and confirms that the current project is unchanged. The current heading remained intact.
- `o'connor@example.com` now appears in the preview and actual UI-generated static ZIP as `mailto:o%27connor@example.com`. The typed document value is preserved.
- A document link `./#coffee-navigation` now exports as `./index.html#coffee-navigation`. Clicking it on the independently served export navigated to the index page fragment correctly. The export's two images loaded and it contained zero scripts.
- All three final demo exports were viewed separately at 1280×720 desktop and 390×844 mobile. Their compositions/palettes remained distinct, all local images loaded, and no horizontal overflow was observed (mobile content/scroll widths both 375px).
- A last P2 issue was found and fixed: inspector scroll from the previous selection could hide the new section heading and fields. Browser recheck measured scroll reset from 412px to 0 on section change and from 428.7px to 0 on project change, including shared section IDs. This does not reset the panel on ordinary typing/autosave.
- Lead: `npm test` passed **22/22**, TypeScript/Vite build passed, and all three CLI example validations passed. These tests include critical persistence/history/import/export and the new draft/deferred-transition cases. The isolated inspector-scroll follow-up also passed Sol's build/tests and the lead's browser check.
- Independent Astra review: **22/22** tests passed; no remaining concrete blocking defect found in the reviewed draft, transition and persistence fixes.
- Sol: clean clone of `dfccdae`, `npm ci`, build, **22/22** tests and all three example validations passed. Installation reported zero known dependency vulnerabilities. The later isolated scroll fix and Luna's portfolio copy were additionally built/tested in the working tree.

## Evidence, scope and remaining limits

Actual current editor screenshots: [desktop](design/editor-verified.jpg) and [mobile preview](design/editor-mobile.jpg), both captured at the browser's 1280×720 surface. The lead inspected both with `view_image`, alongside the original 1568×1003 concept. This pass preserved the existing chrome, palette, typography, text, image treatment and section-selection styling; it did not introduce a redesign. The earlier reference-size evidence is preserved as [0.1.0 screenshot](design/editor-0.1.0-verified.jpg). Functional adaptations from the original concept remain described in [the baseline QA ledger](QA.md#visual-comparison-ledger).

The UI walkthrough, external-agent round trip, final error handling, pointer/keyboard reordering and final static sites were observed personally by the lead. IME/native composition handling and cancellation of beforeunload were reviewed/tested in code; a physical IME session and native leave-page prompt were not visually verified. IAB's URL policy blocked `file://` navigation; standalone exports were verified over a separate local HTTP server. Direct-file support has renderer/unit evidence, not a browser visual pass in this environment.

Firefox/Safari, screen-reader review, real storage eviction/quota exhaustion/private-mode behavior and abrupt process termination remain untested. Cross-tab merging and page-management UI remain absent. The source folder is a required second input for external agents because exported ZIPs contain project data/design notes/assets, not the executable validator or full repository documentation. No hosted service, backend submission or public release is claimed.

See [Quick Start](QUICK_START.md), [format](FORMAT.md), [known limitations](KNOWN_LIMITATIONS.md) and [session handoff](STATUS.md). The local editor was left available on port 4173; temporary export QA serving was stopped.

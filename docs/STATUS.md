# OpenPage 0.3.0-rc.1

The local editor is at [127.0.0.1:4173](http://127.0.0.1:4173/). Open **Projects & templates** to enter the new workspace from an existing project.

The catalog offers 15 editable sites in five categories, search, saved projects, and desktop/mobile previews. The editor has a layer list, central canvas and section properties. Narrow screens show one panel at a time. The portable project format remains version 1.

The production build and all 46 tests passed, including editable/static ZIP round trips for every template. In the Chromium-based in-app browser I tested category filtering, text search, template preview, creation, saved projects, FAQ insertion and Undo. At 390 px I edited and saved a heading, switched between properties and canvas, and opened the studio template from the catalog. The document fit the viewport width. Firefox and Safari were not exercised. A browser automation log included an unattributed MutationObserver error during the walkthrough. All listed actions completed.

[Gallery screenshot](design/workspace-catalog.jpg) · [Editor screenshot](design/workspace-editor.jpg).

# Previous release 0.2.0-rc.2

On 27 November 2026, OpenPage 0.2.0-rc.2 passed local acceptance in the Chromium-based in-app browser. The editor runs at [127.0.0.1:4173](http://127.0.0.1:4173/) and includes an [introduction](http://127.0.0.1:4173/?view=about). To reproduce that address from the source, run `npm ci`, `npm run build` and `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. The browser associates projects with the address and port where they were created.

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

# OpenPage

OpenPage is a free, open-source visual builder for small websites. Edit supported sections, work with your own AI agent, and download the complete project.

OpenPage **0.4.0-rc.1** is available for local use. The latest [acceptance report](docs/STATUS.md) includes the browser walkthrough, export checks and known limits.

![OpenPage editor with the Design Festival example](docs/design/workspace-editor.jpg)

## Run locally

Requirements: Node.js 22.12.0 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Build and inspect a production preview with `npm run build` and `npm run preview`. Run the Vitest suite with `npm run test`. Validate a project and sibling resources with `npm run validate -- path/to/site.json`. Recorded checks are in [docs/QA.md](docs/QA.md); current release status is in [docs/STATUS.md](docs/STATUS.md).

## What you can make

The documented project format supports eight section types—navigation, hero, features/services, gallery, pricing, testimonials, FAQ, and contact/footer—and three design presets: editorial, signal, and studio. It does not support arbitrary HTML, React, CSS, or JavaScript editing.

The workspace contains **15 editable templates** across Portfolio, Studio, Business, Editorial and Events. Open a card to preview the actual site on desktop or mobile. Choose **Use this template** to make a new project.

The canvas opens at fit-to-width. Use **H** to pan, **V** to select, **+ / −** to zoom and **Shift+1** to fit again. The desktop artboard is 1280 px wide and the phone artboard is 390 px wide.

In **Layers**, use the eye to hide a section, **F2** to rename it and **Ctrl/⌘ D** to duplicate it. Hidden sections stay in editable projects. In **Style → Auto layout**, choose a row or stack and a gap for cards, galleries or a hero image. **Copy style** and **Paste style** transfer formatting between sections in this editor tab. The keyboard equivalents are **Ctrl/⌘ Alt C** and **Ctrl/⌘ Alt V**.

Photos and their provenance are listed in [docs/ASSETS.md](docs/ASSETS.md).

## First run

On a clean visit, browse the template gallery, choose **Start blank**, or import a backup with **Open project**. A template can be previewed before you create a project. Existing projects continue to open from this browser. The About page is available at `?view=about` and the **Open editor** button returns to the builder.

Select a section to edit its text and settings. **Add section** opens a visual library; choose a category and a placement such as after the selected section, at the start, or at the end of the page. Theme presets preserve custom colors, font, spacing, and radius. **Reset custom theme settings** removes global overrides while keeping section styles and content; the change can be undone.

Projects and image files are saved in IndexedDB in this browser on this device. They are not synced between devices. Download a project ZIP as a portable backup before clearing browser data or moving your work. Use one editing tab per project. If another tab has editing access, this tab shows **Read-only in this tab** or **Editing access moved to another tab** and keeps its in-memory work. Choose **Download project**, **Work on a copy**, or **Edit in this tab**, then **Reopen latest** to open the latest saved version and move editing access here. When you reopen a saved project, OpenPage can restore editing access if it can verify that the previous tab has closed. Older reservations and browsers without Web Locks may still require **Edit in this tab → Reopen latest**. Download or make a copy first if the current tab has changes you need to keep.

## Keep editing or download a site

Choose **Download project** for an editable ZIP containing `site.json`, `assets/`, `DESIGN.md`, `AGENTS.md`, `FORMAT.md`, and `project.schema.json`. Re-import it with **Open project** or **Import result** to keep editing. Choose **Download site** for standalone HTML, CSS, and local images. Extract the full ZIP and open `index.html` directly, or upload the extracted files to a static host. OpenPage does not provide hosting, form delivery, payments, or other backend services.

## Edit with your own AI agent

Use **Edit with your AI** to download the project, copy a prompt, and import the returned ZIP. Give the agent the editable ZIP; its `AGENTS.md`, `FORMAT.md`, and `project.schema.json` describe the supported project contract. The ZIP contains a machine-readable schema, not an executable validator. Re-import performs the editor's structural, semantic, and asset validation. An agent with a separate OpenPage source checkout can optionally run `npm run validate -- path/to/site.json`; that CLI is not bundled in the project ZIP.

## Documentation

- [Quick Start](docs/QUICK_START.md)
- [Project format v1](docs/FORMAT.md)
- [Architecture and first-run spec](docs/ARCHITECTURE.md), [FIRST_RUN_SPEC.md](docs/FIRST_RUN_SPEC.md)
- [External-agent instructions](AGENTS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [QA results](docs/QA.md) and [release status](docs/STATUS.md)
- [Demo image provenance](docs/ASSETS.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

OpenPage-authored code is under the [MIT License](LICENSE); third-party notices remain in the distribution.

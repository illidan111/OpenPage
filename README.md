# OpenPage

OpenPage is a free, open-source visual builder for small websites. Edit supported sections, work with your own AI agent, and download the complete project.

**Status:** OpenPage is a local candidate 0.2.0-rc.1. The first-run walkthrough was completed in Chromium-based IAB; see [docs/FIRST_RUN_ACCEPTANCE.md](docs/FIRST_RUN_ACCEPTANCE.md) for observed outcomes and limits. OpenPage is not publicly deployed or hosted. There is no account, cloud storage, or built-in AI service.

![OpenPage editor with the Sunday Coffee example](docs/design/editor-first-run.jpg)

## Run locally

Requirements: Node.js 22.12.0 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Build and inspect a production preview with `npm run build` and `npm run preview`. Run the Vitest suite with `npm run test`. Validate a project and sibling resources with `npm run validate -- path/to/site.json`. Recorded checks are in [docs/QA.md](docs/QA.md); current release status is in [docs/STATUS.md](docs/STATUS.md).

## What you can make

The documented project format supports eight section types—navigation, hero, features/services, gallery, pricing, testimonials, FAQ, and contact/footer—and three design presets: editorial, signal, and studio. It does not support arbitrary HTML, React, CSS, or JavaScript editing.

The three included starter sites are fictional demos:

- [Sunday Coffee](examples/coffee/site.json) — warm editorial café site.
- [Alex Rivera](examples/portfolio/site.json) — signal-style developer portfolio.
- [Northline Studio](examples/services/site.json) — studio and interiors service site.

Photos and their provenance are listed in [docs/ASSETS.md](docs/ASSETS.md).

## First run

On a clean visit, choose **Start blank**, **Choose a template**, or **Open project**. A template can be previewed before you create a project. Existing projects continue to open from this browser. The About page is available at `?view=about` and the **Open editor** button returns to the builder.

Select a section to edit its text and settings. **Add section** opens a visual library; choose a category and a placement such as after the selected section, at the start, or at the end of the page. Theme presets preserve custom colors, font, spacing, and radius. **Reset custom theme settings** removes global overrides while keeping section styles and content; the change can be undone.

Projects and image files are saved in IndexedDB in this browser on this device. They are not synced between devices. Download a project ZIP as a portable backup before clearing browser data or moving your work. Use one editing tab per project. If another tab has editing access, this tab shows **Read-only in this tab** or **Editing access moved to another tab** and keeps its in-memory work. Choose **Download project**, **Work on a copy**, or **Edit in this tab**, then **Reopen latest** to open the latest saved version and move editing access here. A read-only reservation may remain after the previous tab is closed or this page is reloaded; use **Edit in this tab → Reopen latest** to claim access even then. Download or make a copy first if the current tab has changes you need to keep.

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

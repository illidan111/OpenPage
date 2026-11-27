# OpenPage

OpenPage 0.6.0 is a free, local-first workspace for interface design and website building. Design Studio opens and saves editable `.fig` files. The website builder ships with 15 templates and exports complete static sites.

![Ridge Notes in OpenPage Design Studio](docs/design/design-studio.jpg)

## Run locally

Requirements: Node.js 22.12.0 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The design studio is at the same address under `/studio/`. Build and inspect a production preview with `npm run build` and `npm run preview`. Run the Vitest suite with `npm run test`. Validate a project and sibling resources with `npm run validate -- path/to/site.json`. Recorded checks are in [docs/QA.md](docs/QA.md); current release status is in [docs/STATUS.md](docs/STATUS.md).

## Design Studio

Open **Design studio** from the gallery or navigate to `/studio/`. Choose **New design**, import a `.fig`, or try **Example · Ridge Notes**. The example contains two editable mobile screens, locally bundled photography and a working return trip. Use the layers panel, canvas tools and inspector for frames, paths, typography, components, instances, variables and auto layout. **Download .fig** saves an editable file you can reopen on another device.

Select a layer inside a top-level frame and choose **Prototype**. Pick a destination and a transition. **Smart Animate** matches layers by name and type within the same hierarchy. Give corresponding layers the same name to animate position, size, rotation, corner radius, solid fills and opacity. Layers that enter or leave fade. Instant, dissolve and push transitions are available alongside four timing curves and a duration in milliseconds. **Present** plays the flow. **Download HTML** creates a standalone presentation with the same transitions and supports the viewer’s reduced-motion setting. **Download .fig** writes editable native prototype connections.

Open **Plugins** to snap layers to the pixel grid, distribute them horizontally, number them or select matching fills. Import an offline Figma Design plugin from a ZIP or a folder containing its `manifest.json`, compiled JavaScript and any bundled HTML. Installed plugins stay in this browser. The local runtime supports layer operations, selection, viewport, plugin data, client storage, menu commands, timers and HTML messaging. An edit made by a synchronous command can be undone in one step. See the [plugin and animation limits](docs/KNOWN_LIMITATIONS.md).

Open any website template's preview and choose **Open in design studio**. The studio imports the selected page at the preview width, with text, layers and images. In an existing site, choose **Edit as design**. The website and the new design copy have separate editing histories.

**Share** creates a live peer-to-peer room while participants have it open. Participants need access to the same deployment. A loopback link opens on the computer serving it. Teams can serve the build over HTTPS. For a private LAN, put your MQTT-over-WebSocket broker URL in the `openpage-mqtt` meta tag in `dist/studio/index.html` before the first visit. This selects the named broker and direct LAN ICE connectivity. The default internet configuration uses the studio engine's relay and ICE services.

The studio includes [OpenPencil 0.17.0](https://github.com/open-pencil/open-pencil/tree/8524f1aa181aa7b28d8e5a3f5b3637b009af2d5f). Its local bundle, integration patch, license and build scripts live in `studio/`. Normal builds use the packaged runtime. To rebuild it from the pinned source, install Git, Python 3.11+, Node and Bun 1.4.4, then run `python studio/rebuild.py` and `npm run build`. Serve the production `dist/` at the origin root.

## Website builder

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

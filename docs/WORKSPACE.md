# Using OpenPage

## Design Studio

Open **Design studio** from the gallery or navigate to `/studio/`. Choose **New design**, import a `.fig`, or try **Example · Ridge Notes**. The example contains two editable mobile screens, a trail information overlay and locally bundled photography. In **Present**, choose **Trail details** to open the overlay and **Done** to dismiss it. Use the layers panel, canvas tools and inspector for frames, paths, typography, components, instances, variables and auto layout. **Download .fig** saves an editable file you can reopen on another device.

### Find and replace

Open **Edit → Find and replace** or press **Ctrl/⌘ F** with the canvas active. Search text content or layer names. **Selection** searches the layers selected when the dialog opened, including their descendants. **All pages** also loads pages you have not visited. Match case and whole words are optional. Search terms and replacements are literal text.

Select a result to preview it. The arrows beside the occurrence count choose an individual match within a layer. **Show on canvas** takes you to the matching layer, including on another page. **Replace all** changes the eligible results in one undo step. Hidden subtrees are omitted, and locked layers or descendants of a locked frame can be found but stay protected. Empty replacements delete text. A rename that would leave a blank layer name asks for another value before making any changes.

### Responsive preview

Choose **View → Responsive preview** with a frame or one of its layers selected. On a phone, open the **File** menu and choose **Responsive preview**. Switch frames using the picker. Frames placed inside sections also appear. Compare the three initial widths, or enter a whole width from 1 to 8192 px and choose **Preview**. The frame and its visible children are laid out in an isolated copy for each width.

Choose a width to see which layers extend beyond its left or right edge. Choose a layer name to locate it in the original document. For eligible direct children, try a suggested edge pin or stretch, compare the new previews and use **Save constraints** to commit the trials as one undo step. **Apply width** changes the frame itself and respects vertical hugging. Locked frames can be inspected. Closing the window discards pending trials.

### Prototyping

Select a layer inside a top-level frame and choose **Prototype**. Pick a destination and a transition. **Smart Animate** matches layers by name and type within the same hierarchy. Give corresponding layers the same name to animate position, size, rotation, corner radius, solid fills and opacity. Layers that enter or leave fade. Instant, dissolve and push transitions are available alongside four timing curves and a duration in milliseconds. **Present** plays the flow. **Download HTML** creates a standalone presentation with the same transitions and supports the viewer’s reduced-motion setting. **Download .fig** writes editable native prototype connections.

For menus and dialogs, choose **Prototype → On click → Open overlay**. Select the frame to open and set its position, backdrop opacity and outside-click behavior. A layer inside the overlay can close it or navigate onward. **Go back** returns to the previous screen. Frames used only as overlays stay out of the screen picker.

**File → Save to Version History** stores a named editable snapshot on this device. Saved designs appear on the studio home screen. **Local versions** opens a previous snapshot as a separate editable copy. Select one design and choose **Compare** to see its two native file previews and the layer properties that changed. **Download history** bundles the selected snapshots as native files. **Import history** restores the collection on another device and skips identical copies.

Open **Plugins** to snap layers to the pixel grid, distribute them horizontally, number them or select matching fills. Import an offline Figma Design plugin from a ZIP or a folder containing its `manifest.json`, compiled JavaScript and any bundled HTML. Installed plugins stay in this browser. The local runtime supports layer operations, selection, viewport, plugin data, client storage, menu commands, timers and HTML messaging. An edit made by a synchronous command can be undone in one step. See the [plugin and animation limits](KNOWN_LIMITATIONS.md).

Open any website template's preview and choose **Open in design studio**. The studio imports the selected page at the preview width, with text, layers and images. In an existing site, choose **Edit as design**. The website and the new design copy have separate editing histories.

**Share** creates a live peer-to-peer room while participants have it open. Participants need access to the same deployment. A loopback link opens on the computer serving it. Teams can serve the build over HTTPS. For a private LAN, put your MQTT-over-WebSocket broker URL in the `openpage-mqtt` meta tag in `dist/studio/index.html` before the first visit. This selects the named broker and direct LAN ICE connectivity. The default internet configuration uses the studio engine's relay and ICE services.

The studio includes [OpenPencil 0.17.0](https://github.com/open-pencil/open-pencil/tree/8524f1aa181aa7b28d8e5a3f5b3637b009af2d5f). Its local bundle, integration patch, license and build scripts live in `studio/`. Normal builds use the packaged runtime. To rebuild it from the pinned source, install Git, Python 3.11+, Node and Bun 1.4.4, then run `python studio/rebuild.py` and `npm run build`. Serve the production `dist/` at the origin root.

## Website builder

The documented project format supports eight section types—navigation, hero, features/services, gallery, pricing, testimonials, FAQ, and contact/footer—and three design presets: editorial, signal, and studio. It does not support arbitrary HTML, React, CSS, or JavaScript editing.

Use **Manage pages** beside the canvas page selector to create, rename, duplicate or delete pages. Each page has a title and an HTML filename. Filename changes update links across the project. Duplicating a page gives its sections fresh IDs and reconnects its internal anchors. When deleting a linked page, choose a destination for incoming links. The page link fields suggest existing pages. These edits support undo and redo, and the published site contains one HTML file per page.

The workspace contains **15 editable templates** across Portfolio, Studio, Business, Editorial and Events. Open a card to preview the actual site on desktop or mobile. Choose **Use this template** to make a new project.

The canvas opens at fit-to-width. Use **H** to pan, **V** to select, **+ / −** to zoom and **Shift+1** to fit again. The width picker offers 320, 390, 768, 1024 and 1280 CSS px. Both edit mode and preview use the selected inner viewport width. **Edit as design** also uses that width.

In **Layers**, use the eye to hide a section, **F2** to rename it and **Ctrl/⌘ D** to duplicate it. Hidden sections stay in editable projects. In **Style → Auto layout**, choose a row or stack and a gap for cards, galleries or a hero image. **Copy style** and **Paste style** transfer formatting between sections in this editor tab. The keyboard equivalents are **Ctrl/⌘ Alt C** and **Ctrl/⌘ Alt V**.

Photos and their provenance are listed in [docs/ASSETS.md](ASSETS.md).

## First run

On a clean visit, browse the template gallery, choose **Start blank**, or import a backup with **Open project**. A template can be previewed before you create a project. Existing projects continue to open from this browser. The About page is available at `?view=about` and the **Open editor** button returns to the builder.

Select a section to edit its text and settings. **Add section** opens a visual library; choose a category and a placement such as after the selected section, at the start, or at the end of the page. Theme presets preserve custom colors, font, spacing, and radius. **Reset custom theme settings** removes global overrides while keeping section styles and content; the change can be undone.

Projects and image files are saved in IndexedDB in this browser on this device. They are not synced between devices. Download a project ZIP as a portable backup before clearing browser data or moving your work. Use one editing tab per project. If another tab has editing access, this tab shows **Read-only in this tab** or **Editing access moved to another tab** and keeps its in-memory work. Choose **Download project**, **Work on a copy**, or **Edit in this tab**, then **Reopen latest** to open the latest saved version and move editing access here. When you reopen a saved project, OpenPage can restore editing access if it can verify that the previous tab has closed. Older reservations and browsers without Web Locks may still require **Edit in this tab → Reopen latest**. Download or make a copy first if the current tab has changes you need to keep.

## Keep editing or download a site

Choose **Download project** for an editable ZIP containing `site.json`, `assets/`, `DESIGN.md`, `AGENTS.md`, `FORMAT.md`, and `project.schema.json`. Re-import it with **Open project** or **Import result** to keep editing. Choose **Download site** for standalone HTML, CSS, and local images. Extract the full ZIP and open `index.html` directly, or upload the extracted files to a static host. OpenPage does not provide hosting, form delivery, payments, or other backend services.

## Edit with your own AI agent

Use **Edit with your AI** to download the project, copy a prompt, and import the returned ZIP. Give the agent the editable ZIP; its `AGENTS.md`, `FORMAT.md`, and `project.schema.json` describe the supported project contract. The ZIP contains a machine-readable schema, not an executable validator. Re-import performs the editor's structural, semantic, and asset validation. An agent with a separate OpenPage source checkout can optionally run `npm run validate -- path/to/site.json`; that CLI is not bundled in the project ZIP.

# OpenPage architecture and release plan

Status: implementation contract, 7 November 2026. This is a plan, not a statement that acceptance has passed.

## Product boundary

Build a website with a mouse, change it with your own AI, take the complete project with you. Version 1 is a local-first desktop section editor and standalone static-site exporter. It requires no account, backend service, model key or subscription. Its sites must work on mobile. The supported format is deliberately smaller than arbitrary HTML, CSS or React.

The eight section types are navigation, hero, features/services, gallery, pricing, testimonials, FAQ, and contact/footer. Three presets (editorial, signal, studio) must differ in typography, spacing, geometry and palette while preserving content. Three complete fictional examples demonstrate distinct compositions. Do not add more block variants until the acceptance gates below pass.

Explicit exclusions: arbitrary source-code round trips, arbitrary website import, CMS, accounts, collaboration, commerce/payments, hosting service, built-in AI, custom JavaScript, free-form CSS, and pretend form submissions. Contact links are ordinary links; there is no form backend.

## Decision: a constrained section editor

GrapesJS has its own durable component/style/page JSON and warns against using exported HTML/CSS to reload editable projects. Craft.js serializes React editor nodes. Both are credible foundations for broader editors. Translating a second serialized tree into our stable section contract would add synchronization and migration obligations. This scope needs only ordered typed sections, so use a small custom editor over the canonical document. See [research and official references](RESEARCH.md).

React, TypeScript and Vite provide the application shell. Validation, history, storage, assets and rendering are separate modules. The editor state is the versioned project document plus transient selection/view state. Do not persist a second editor representation.

## Canonical document and assets

`site.json` version 1 includes project identity/name, theme tokens, pages, stable section IDs, typed content/style and asset metadata. The machine schema is `public/project.schema.json`; the detailed user contract will be in `FORMAT.md`. Section and asset IDs survive moves, theme changes and exports. Duplication creates a fresh section ID. Page slugs map to safe relative HTML filenames.

Image properties reference asset IDs and carry alt text. Asset metadata maps IDs to archive-relative files. Raster files travel in `assets/`; an editable ZIP includes the JSON and those files. In-memory resource URLs may exist only as runtime conveniences. They must never appear in the serialized project. Assets are separate from undo snapshots. The implementation must enforce document, entry count, image byte and total archive limits and document actual values.

Import is staged: read within limits, reject unsafe ZIP paths and unsupported versions, validate structural schema and semantic references, verify asset files, then commit a complete new project. Errors show useful field paths and leave the previous document/history/assets usable. A same-ID import must not silently overwrite an unrelated saved copy.

## Rendering and security

Preview and export call the same renderer with the same theme/responsive stylesheet. Only editing affordances differ. Static output contains HTML, CSS and local assets, plus the editable document so the exported bundle can return to the editor. It must work without the builder server.

Render text as escaped text, never arbitrary HTML. Validate URL schemes, colors, enum settings and file paths. No evaluated code or imported scripts. Prefer a sandboxed preview with a small application-owned edit bridge; validate bridge source and editable paths. Static export must not include editing code. Navigation and FAQ work without a remote service. Do not imply payments or message delivery.

## Local state and history

IndexedDB stores saved projects and binary resources. Show loading, saving, saved and error states based on completed writes, not optimistic timers. Failed storage writes leave an actionable backup export. Commit text as sensible edits, not one history snapshot per keypress. Undo/redo covers content, structure and style; a new edit after undo clears redo. Reordering supports pointer dragging and accessible move buttons. History is bounded and does not copy binary assets.

Project changes save before switching where possible. Startup restoration must not overwrite a newer user edit. Async load/import/save operations must not race across project identities. Images used in a retained history state must remain available for undo.

## Visual system

Reference: [editor concept](design/editor-concept.png). The whole primary editor is the product surface, not a promotional landing page.

- White chrome, cool gray workspace `#f4f5f7`, dark charcoal text, green action/selection `#28634a`, subtle gray borders and 8px controls.
- Approximate desktop anatomy: 64px header, 224px sections sidebar, 260px inspector, remaining space for the page canvas; scroll the page/inspector independently.
- System sans UI at 13–14px, clear focus rings, restrained 1.5px outline icons, readable input labels.
- Header: OpenPage, project name, real save status, Undo/Redo, Desktop/Mobile, Preview, Export.
- Left: saved project chooser and New; Sections/Theme; ordered section rows with drag handles; Add section and Import project.
- Right: selected section title, Content/Style tabs, typed fields, local image replacement and alt text, Duplicate/Delete.
- Default Sunday Coffee example: ivory editorial canvas, serif display type, split image hero, headline “Good coffee.\nSlow mornings.”, body “A neighborhood coffee bar for everyday rituals.”, CTA “Come by”. Image has no tint. Navigation is SUNDAY / Our coffee / The space / Visit us. The next heading is “Made with care. Served with a smile.”
- Required states may add functional controls, errors, project/library/export dialogs in this same system. No inert dropdowns, artificial zoom options or decorative metrics.
- Mobile mode constrains the rendered document viewport, rather than just shrinking a desktop screenshot. Editor itself is desktop-first.

## Ownership and acceptance

Architect/reviewer: writes architecture/specification/task documents, reads code, runs checks and inspects browser behavior. Does not edit product/test/script/config code.

Sol 6.1: product source, schema, tests, scripts and configuration, including integration and corrective work. Luna 6: assigned examples, content, provenance and user documentation; no contract changes. Different agents do not concurrently edit the same files.

Each task includes objective, contracts, ownership, limits, acceptance and verification. Reports include changed files, actual checks, results and limitations. Acceptance is based on independent checks, not a worker report.

## Delivery sequence and 14-day planning envelope

These are sequencing targets, not promised completion dates. Work continues in the available session and records a handoff when the session ends.

1. Days 1–2: schema and first vertical path: create, add, edit, save, restore, export. Establish tests for this path.
2. Days 3–5: all eight types, inspector, inline editing, resource management, history, reordering and responsive shared renderer.
3. Days 6–8: three themes and complete examples; invalid imports, resource caps and external-agent round trips.
4. Days 9–11: usability/accessibility, long-text/mobile testing, failure states, clean-install verification and independent standalone exports.
5. Days 12–14: release candidate, documentation/notices, defect fixes and public release preparation. Publication requires an available destination; do not claim a public release from a local build.

## Acceptance gates

- Browser: create blank/template project, add section, inline edit, reorder, undo/redo, reload, save backup and export.
- Invalid import leaves current work intact; valid editable/static ZIP import preserves text/theme/assets.
- Every demo exports and opens independently, desktop/mobile matching the shared preview.
- Images remain local/portable; alt text is editable; theme switching preserves content/structure.
- Long text and portrait/landscape assets do not overflow mobile.
- No blocking console errors, inert controls or unlabelled fake form actions.
- Clean install and production build follow the English README.
- Focused tests cover validation, safe transforms, storage, history and packaging.
- MIT project license plus actual redistributed dependency notices; no fabricated attribution.
- Final report separates observed pass results, untested conditions and known limitations.

# First-run product pass

Baseline: `26ed882`, protected by tag `accepted-0.1.1-rc.1`. Continue the existing React app, canonical version-1 document, shared renderer, bounded history and local storage. Preserve all existing projects. This pass is local-only.

## Scope and ownership

Sol owns application behavior, components, source styles except the isolated About files assigned below, storage safety, packaging, schema embedding and meaningful regression tests. Luna owns `src/AboutPage.tsx`, `src/about.css`, README and Quick Start updates. Root owns this specification and acceptance/handoff documents, concepts and actual browser screenshots. Root does not write product code, tests, scripts or configuration.

No accounts, page management, cloud sync, payments, hosting, arbitrary HTML/React import, fake AI chat or new block variants are needed. Present the existing eight blocks well.

## One project launcher

Replace/extend the existing New dialog with one reusable project launcher, also shown on a clean first visit. Three primary actions: **Start blank**, **Choose a template**, **Open project**. Do not create/save a sample project merely to show the launcher. Existing active projects still restore into the editor; the launcher remains reachable through New.

Show the three real templates with thumbnail previews generated from their actual documents and the shared renderer. Provide a larger read-only desktop/mobile preview before **Use this template** creates a new project. Previewing and cancelling must not alter the current project, history or local saved list. All creation/import/switch actions retain the existing draft/save barriers. A short optional, dismissible editor tip reads **Add a section → Edit the content → Download your site**. Store dismissal as a local UI preference, not site.json.

## Visual section library

Extend the existing Add section dialog with a visual grid and categories: **All**, **Structure** (nav/hero/contact), **Content** (features/gallery/FAQ), **Offers & proof** (pricing/testimonials). Use real renderer output for previews, with the current resolved theme. Previews represent exactly the section starter that will be inserted; gallery starter can honestly show an empty image area and say to add images rather than inventing packaged assets.

Show an explicit insertion selector: **After [selected section]** by default, plus **Start of page** and **End of page**. If the page is empty, show the empty-page destination. Preserve duplicate behavior (after original). Insert one fresh stable ID, select and reveal it, close the dialog, announce insertion, and provide ordinary Undo. Preview DOM must be noninteractive and must not execute imported scripts or expose edit handlers.

## Theme and manual-settings contract (before implementation)

The canonical theme object already distinguishes a `preset` from explicit `colors`, `font`, `spacing`, and `radius` overrides. Preserve that model:

1. Selecting a preset changes only `theme.preset`. All explicit global overrides, section styles, text, resources and order remain untouched.
2. Values with no explicit override inherit the new preset's coordinated tokens. This preserves individual work while allowing the uncustomized appearance to change coherently.
3. Explain next to the cards: **Custom settings are kept when you switch themes.** Show a manual-settings indicator where relevant.
4. Provide a separate explicit **Reset custom theme settings** action which removes only global overrides, retaining the selected preset and all section styles/content/assets. Explain its scope before the action. No confirmation is necessary because it is a single undoable edit.
5. Preset selection and global reset are each one undoable action. Undo/redo must restore the exact prior theme object, not regenerate a similar palette.
6. The three small visual cards use real sample renderer output/default preset tokens; their labels and colors/types identify Studio, Editorial and Signal. Distinguish an active preset with manual settings from its unmodified preview.

## External-agent workflow in the editor

Provide **Edit with your AI** in a reachable editor action. Explain: download project → give it to your own agent → request supported changes → import returned ZIP. Include **Download project**, **Copy prompt**, and **Import result**. Clipboard success is reported only after a successful write; offer selectable text if clipboard access fails.

The downloadable editable package must now include actual self-contained instruction/contract files: `site.json`, `assets/`, `DESIGN.md`, `AGENTS.md`, `FORMAT.md`, and `project.schema.json`. The latter three come from the repository's maintained instructions/specification/schema, not divergent hand-written schemas. The copied prompt names these exact bundle files, limits edits to supported content/sections/themes, preserves version and existing IDs/resources, instructs root-level ZIP layout, and requests reimport validation. Clearly distinguish machine schema checking from the stronger editor resource/semantic validation; an executable validator is not claimed to be bundled. The source CLI remains optional for agents with the source checkout.

Ignore instructional metadata as data during import; never execute it. Preserve ZIP traversal/size/asset checks. Older exports lacking the new metadata must still import unchanged.

## Saving, export and recovery

Use direct labels **Download project** (editable backup) and **Download site** (standalone deployment files); existing export functionality is reused. Explain that current work lives in this browser on this device and a ZIP is the user's portable backup. Preserve accurate Editing/Saving/Saved/error states.

After successful download preparation show the matching short instructions and an accessible dismissal: project ZIP can be reimported; site ZIP must be fully extracted, then open index.html or upload extracted files to a static host. No hosting, form delivery or backend is implied. Do not claim download completion if the browser API only confirms preparation.

## Two-tab safety

The baseline unconditionally writes the same IndexedDB project ID, so two tabs can overwrite each other. Add minimal exclusion and/or optimistic concurrency protection that refuses stale writes atomically. Do not use only a BroadcastChannel warning or a timer/heartbeat as the correctness boundary.

A second/stale tab must clearly show a safe read-only/conflict state, preserve its in-memory project, allow downloading a backup, and offer an explicit safe route to reopen the latest copy or work on a new project/copy. Never silently replace unsaved user text when another tab writes. Old saved records must migrate compatibly without altering site.json. No automatic merging or force-overwrite button is needed. Independent reviewer will examine the final strategy; browser acceptance uses two real tabs at the same origin.

## Compact introduction

Luna supplies `AboutPage` with `onOpenEditor: () => void` and an actual local editor screenshot. The final current capture is imported from `../docs/design/editor-first-run.jpg`; the earlier verified capture remains as historical evidence. No fake product screenshot, user counter, testimonial, repository address or hosted URL. Sol wires a direct local route (`?view=about`) and an editor/launcher link. Keep the page compact in the existing white/cool-gray/green visual language: concrete description, screenshot, **Open editor**, and three brief explanations of local saving, own-agent edits and portable export. Use existing lucide icons when useful; no new dependencies or unrelated marketing sections.

## Accepted visual contract

References: [launcher](design/launcher-concept.png), [library](design/library-concept.png), [About](design/about-concept.png). Generated concepts are layout references, not the actual product screenshots required for delivery. Full generation prompts are recorded in [FIRST_RUN_PROMPTS.md](design/FIRST_RUN_PROMPTS.md).

- Preserve white surfaces, cool gray `#f4f5f7` surround, green `#28634a` controls, charcoal text, restrained 8px radii and thin neutral borders. Do not introduce gradients/tints or a new branding system. Retain the existing hollow O and lucide outline family.
- Launcher: white compact header, readable left-aligned heading and description, three equal start-action panels, then three same-size real template previews with Preview/Use template controls, followed by the local-storage/backup note. On narrow widths, flow cards into fewer columns without clipping controls. Main content is centered with a maximum width around 1160px; the generated image's wider margins/scale can adapt to the actual viewport.
- Library: one larger dialog with title/close, insertion selector, category controls, then a scrollable three-column grid and brief Undo note. On narrower widths use two/one columns. Keep dialog header and destination readable; preserve normal keyboard dialog focus/escape semantics. Real preview bodies may differ in height from the image.
- About: compact header, two-column opening with exact provided heading/body/CTA and actual editor screenshot, then an open three-column explanation row and quiet footer. Collapse to one column on narrow screens. Keep explanatory typography readable; no extra decorative content or sections.
- UI typography is system sans: 14–16px controls/body, 34–44px launcher title, around 52–64px About title, compact 16–20px card labels. Preserve the conceptual hierarchy while fitting the viewport. Website typography inside previews comes exclusively from the existing renderer/theme.
- Allowed copy outside preview documents is the text in this spec and the generated references. Functional controls required by this spec (saved projects, cancellation, larger preview viewport switch, conflict recovery, AI steps) may extend the same system. No fake reviews, metrics, registration or unknown repository links.

Intentional corrections to generated artwork: retain the existing OpenPage logo/chrome rather than the library image's invented logo and Publish action; use the real existing template/starter content rather than generated miniature copy/prices; replace the About image's imaginary Riverside editor with the actual captured OpenPage screenshot; thumbnails must show empty gallery truthfully rather than inventing content. These are required product truthfulness adaptations, not reasons to redesign the layout.

## Acceptance checklist

1. A clean origin/state can choose/preview a template, edit text and image, insert a section at a stated position, switch theme, undo, download both ZIP types and understand the AI workflow without reading README. This is a lead-operated walkthrough, not research with external users.
2. Existing projects restore with stable IDs/resources and older archives still import.
3. Theme overrides and insertion behavior have focused tests; two-tab exclusion/stale-write protection has a deterministic storage test plus real same-origin two-tab UI verification.
4. All three demos still render and export independently; previews share their renderer and assets.
5. AI package filenames, copied prompt and actual ZIP contents agree; generic document editing/reimport remains possible.
6. Existing critical regression suite, build and clean installation pass. Add tests for new behavior, not counts.
7. Capture actual launcher, visual library, theme/AI workflow and About screens; compare with the retained visual system/concepts, check keyboard focus, current desktop width and mobile output.
8. Inspect available browser capabilities. Test Firefox/WebKit only if supported in this environment; WebKit is not real Safari. State untested engines explicitly.

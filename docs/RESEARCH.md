# Editor foundation research

This is a comparison for the project brief, not an architecture decision. The product brief requires one documented, versioned project format shared by the editor and external agents, faithful preview/export, and a 14-day first release. The candidates below are evaluated against that specific constraint.

## Summary

| Candidate | Canonical JSON fit | Preview/export fit | License | Main schedule consideration |
|---|---|---|---|---|
| GrapesJS | Has durable project JSON, but it is GrapesJS's own component/page/style model. A separate compact section schema would need adapters in both directions. | Strong native HTML/CSS export and broad free-form editing. Round-tripping exported HTML/CSS is explicitly not a reliable persistence path; keep its project JSON to reload into the editor. | BSD 3-Clause | Fastest way to get a mature canvas and general-purpose editing UI, but adapting the product's constrained section schema and custom UI can consume the schedule. |
| Craft.js | Serializes the editor's node tree to JSON. That tree reflects Craft nodes and registered React components; it is not automatically the product's stable, editor-independent site format. | Strong React-oriented editor primitives and node serialization. A portable static-site export and shared renderer would still require product-specific work. | MIT | More flexible React integration than a complete builder, but requires building most of the product UI and defining translation from stable site data to Craft nodes. |
| Constrained section editor | The product format can directly be the canonical versioned JSON; no translation layer is inherent. | Can use the same block renderer for editor preview and export, with the export wrapper producing standalone static files. It only needs fidelity for the supported block types. | No editor framework license; project license applies to authored code. | Most aligned with the intentionally limited section model and may reduce adapter work. Drag/drop, selection, keyboard behavior, history, and polished interactions are product work and carry schedule risk. |

## Findings

### GrapesJS

GrapesJS exposes `getProjectData()` / `loadProjectData()` and documents project JSON as the data to use for persistence. Its docs explicitly warn that HTML/CSS should not be relied on to load a project because important editor information can be lost. This supports a canonical GrapesJS project JSON if the product adopts its native model, but the brief asks for a documented site format centered on stable section IDs, typed content/settings, theme tokens, and assets. Mapping that format to GrapesJS nodes/styles and preserving unknown/versioned fields would be extra work and a potential second state representation. [Storage Manager](https://grapesjs.com/docs/modules/Storage.html), [Editor API](https://grapesjs.com/docs/api/editor.html).

GrapesJS is explicitly a web-builder framework, with component models, canvas views, drag/drop blocks, and HTML/CSS export APIs. That offers substantial UI and export capability early, though its open-ended component/CSS model is broader than the requested section editor. Exact preview/export parity should be verified for any custom components, assets, responsive rules, and export options used. [Getting started](https://grapesjs.com/docs/Home.html), [Component Manager](https://grapesjs.com/docs/modules/Components.html).

The repository identifies the project as BSD 3-Clause; its license requires preserving the copyright, conditions, and disclaimer in source and binary distributions, and has a non-endorsement clause. [GrapesJS repository](https://github.com/GrapesJS/grapesjs), [license](https://github.com/GrapesJS/grapesjs/blob/dev/packages/core/LICENSE).

### Craft.js

Craft.js is a React framework for building custom drag-and-drop page editors, not a turnkey site builder. Its `query.serialize()` returns serialized editor nodes, and the docs describe recreating state from that JSON; `deserialize()` replaces the current editor nodes. Those nodes depend on the app's registered user components/resolver. This is useful editor persistence, but if the external-agent contract is meant to remain a small stable `site.json`, it would be important to keep that format as product-owned data and treat Craft serialization as an implementation detail or build an explicit adapter. [Overview](https://craft.js.org/docs/overview), [useEditor API](https://craft.js.org/docs/api/useEditor), [Frame API](https://craft.js.org/docs/api/frame).

Craft.js offers extensible node/canvas behavior, but the team would still assemble the editor chrome, section library, property panel, responsive preview, product schema, validation, asset packaging, and static export. Since the static site's block renderer is product-specific, serialized Craft nodes do not themselves establish standalone export fidelity. [Craft.js overview](https://craft.js.org/docs/overview), [save/load guide](https://craft.js.org/docs/guides/save-load-state).

The repository states that Craft.js is MIT licensed. Preserve the MIT notice in redistributed copies. [Craft.js repository and license](https://github.com/prevwong/craft.js/).

### Constrained section editor

A product-owned renderer driven directly by the versioned site JSON is the most direct alignment with the brief: editor actions update the same data external agents edit, and preview/export can call the same block renderer. That avoids a separate serialized editor tree and a conversion contract. The editor would need to own the details a framework often supplies: reliable section selection/reordering, keyboard access, undo/redo, accessible focus states, and error-safe project replacement.

This approach is feasible only if the supported editing model stays constrained: section-level movement and typed block properties, not arbitrary nested DOM editing or CSS authoring. The 14-day schedule tradeoff is therefore mostly UI interaction quality and history work rather than data mapping. This is an evaluation, not a recommendation; the implementation owner should compare against the initial vertical slice and existing repository constraints.

## Questions to validate during implementation

- Can every supported block be represented by one schema version without editor-only fields?
- Does import validate into a temporary value before replacing the current project?
- Do editor preview and static export share block rendering and responsive rules?
- Do image references remain portable in the editable archive, with no ephemeral blob URLs?
- Does exported static output load without the editor runtime?
- Are dependency notices bundled for the exact packages and versions actually shipped?

## Demo content outlines

All three are fictional demonstration projects. Avoid presenting invented reviews, award counts, client logos, statistics, or factual operating details as real. If testimonial-shaped sections are useful to demonstrate layout, label them as sample placeholder content or populate them with clearly fictional copy.

### 1. Cedar & Steam — neighborhood coffee shop

**Visual direction:** warm cream paper, deep espresso, muted sage, editorial serif display type, close-up coffee photography. A soft, tactile look with a compact top navigation and a photo-led hero.

**Page outline:**
1. Navigation: wordmark “Cedar & Steam”; anchors for Menu, Our Place, Visit; prominent “Find us” link.
2. Hero: “Good coffee, slower mornings.” One-sentence introduction, “See the menu” and “Plan a visit” actions, image of a cup and pastry on a wooden table.
3. About: short fictional brand story about a calm neighborhood stop; use modest, non-verifiable language.
4. Menu highlights: three sample categories or items with plainly marked illustrative names/descriptions; avoid prices unless marked sample.
5. Gallery: interior, espresso preparation, pastries; descriptive alt text.
6. FAQ: dietary options, takeaway, seating/Wi-Fi, with neutral answers clearly framed as demo copy.
7. Visit/contact: placeholder address, opening hours, phone/email; visibly identify details as demo placeholders.
8. Footer: wordmark, repeated links, social placeholders, copyright line.

### 2. Alex Rivera — developer portfolio

**Visual direction:** crisp near-black and warm white, electric chartreuse accent, monospaced micro-labels paired with a clean sans serif. Asymmetric project cards and a compact intro instead of a business landing-page hero.

**Page outline:**
1. Navigation: name, Work, About, Contact, theme accent.
2. Hero: “I build useful software for people.” Brief fictional positioning with a “Selected work” jump link and a “Get in touch” action.
3. Selected projects: three fictional case-study cards (e.g. inventory dashboard, open-source habit tracker, transit data explorer). Each card says “Concept project” and includes role, problem, approach, and outcome framed as illustrative—not real performance claims.
4. Approach/services: product UI, frontend engineering, prototyping, written as capabilities the demo persona offers; label persona fictional.
5. About: short first-person sample bio, tools/skills as example content.
6. FAQ: collaboration, project scope, remote availability, with demo answers that do not imply a real person is taking work.
7. Contact: clearly labeled sample email address reserved for examples or `hello@example.com`; no fake form submission.
8. Footer: links and a small “Fictional portfolio demo” label.

### 3. Northline Studio — services company

**Visual direction:** bright white, navy, vivid coral accents; geometric sans typography, large clear headings, structured service cards and an orderly process diagram. Distinctly more corporate than the café and portfolio.

**Page outline:**
1. Navigation: fictional company name; Services, Process, FAQ, Contact; action “Discuss a project.”
2. Hero: “Make the next step clearer.” Intro to a fictional small operations/design consultancy; no promises of measurable outcomes.
3. Services: three offerings such as service design, workflow mapping, and lightweight web builds, each with scope and a deliverable.
4. Process: Discover → Shape → Deliver, with specific sample activities and review points.
5. Work examples: two fictional concept engagements, labeled concept/demo; describe the challenge and proposed work without claiming actual client results.
6. Pricing/engagement: optional three illustrative engagement formats, all clearly marked sample and without implied real availability.
7. FAQ: typical project length, how engagements start, collaboration format, explicitly sample answers.
8. Contact: demo email/phone/address placeholders and note that no form backend is configured.
9. Footer: services links, contact placeholder, “Fictional demo company” label.

# OpenPage

OpenPage is a local-first website builder for small, section-based sites. Arrange supported sections visually, edit their content, choose a coordinated theme, and keep the editable project portable so another editor or AI coding agent can work with the same documented JSON format.

**Release status:** OpenPage is a local release candidate (0.1.1-rc.1), not a publicly deployed builder. There is no OpenPage account, server, or cloud project storage.

![OpenPage editor with the Sunday Coffee example](docs/design/editor-verified.jpg)

## Requirements

- Node.js 22.12.0 or newer
- npm (the version bundled with a current Node.js release is suitable)

## Run locally

From this directory:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The editor runs in your browser; saved projects and their image files stay in that browser's IndexedDB. Browser storage quota and private browsing behavior depend on the browser. Use **Export project** to save an editable ZIP backup somewhere you control.

## Build and checks

```sh
npm run build
npm run preview
npm run test
npm run validate -- examples/coffee/site.json
npm run validate -- examples/portfolio/site.json
npm run validate -- examples/services/site.json
```

`npm run build` runs the TypeScript check and creates the production app in `dist/`. `npm run preview` serves that build locally. `npm run test` runs the Vitest suite. `npm run validate -- <path>` validates a project JSON document and any sibling assets. Recorded verification results are in [docs/QA.md](docs/QA.md); current release state is in [docs/STATUS.md](docs/STATUS.md).

## What you can build

OpenPage's v1 document supports eight section types: navigation, hero, features/services, gallery, pricing, testimonials, FAQ, and contact/footer. Three coordinated design presets are included: **editorial**, **signal**, and **studio**. The model supports up to eight pages, but this is a constrained section editor rather than a general page-layout or source-code tool.

Three fictional examples are included and available as starter projects in the editor:

- [Sunday Coffee](examples/coffee/site.json) — warm editorial café demo.
- [Alex Rivera portfolio](examples/portfolio/site.json) — high-contrast developer portfolio concept.
- [Northline Studio](examples/services/site.json) — bright studio / interiors services demo.

The names, projects, testimonials, and business details in these examples are fictional. Photo provenance is documented in [docs/ASSETS.md](docs/ASSETS.md).

## Project portability

- **Editable project ZIP:** includes `site.json` and local image files. Import it in OpenPage to continue editing or give the files to an external coding agent.
- **Static site ZIP:** includes standalone HTML pages, stylesheet, local images, `site.json`, and generated `DESIGN.md`. It can be served independently of the editor.
- **JSON import:** use for a document-only change when its referenced assets are already available to the current project. Use an editable ZIP when adding or replacing files.

To view a static export without a development tool, extract the ZIP and double-click `index.html`. The static export uses local HTML, CSS, and images and does not need the OpenPage editor. For an optional server-like local preview, open a terminal in the extracted directory and run:

```sh
python -m http.server 8080
```

Then open `http://localhost:8080`. You can also upload the extracted files to an ordinary static web host. OpenPage does not provide hosting. Static output has no server-side features; contact details are links, and no form submission, payment, or data processing service is included.

## Editing with an external AI agent

1. Export an editable project ZIP and extract it into a working directory.
2. Provide the agent both the extracted project folder and this separate OpenPage source folder. The exported ZIP contains project files only; it does not include `AGENTS.md`, `docs/FORMAT.md`, or the validator.
3. Ask the agent to make the requested content or theme change while preserving existing IDs and supported v1 fields. It should edit the extracted project, not the OpenPage source folder.
4. From the OpenPage source folder, validate the extracted file with an absolute path, for example in PowerShell: `npm run validate -- "C:\Users\you\Downloads\my-site\site.json"`.
5. Keep `site.json` at the ZIP root with any referenced `assets/`, then re-import the updated editable ZIP.

The optional generated `DESIGN.md` describes the exported project's design and section structure. It is reference material; `site.json` remains the source of truth. OpenPage has no built-in AI and does not need an API key.

## Documentation

- [Quick Start for site builders](docs/QUICK_START.md)
- [Project format v1](docs/FORMAT.md)
- [Architecture and release plan](docs/ARCHITECTURE.md)
- [External agent and development instructions](AGENTS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [QA results](docs/QA.md)
- [Release status](docs/STATUS.md)
- [Demo image provenance](docs/ASSETS.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [License](LICENSE)

## License

OpenPage-authored code is distributed under the MIT License; see [LICENSE](LICENSE). Third-party dependencies retain their own notices; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The demo photos are AI-generated and have a separate provenance note; no exclusive-rights or legal-status claim is made for them.

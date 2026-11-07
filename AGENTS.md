# Agent instructions

This repository is OpenPage, a constrained section-based website builder. Read [docs/FORMAT.md](docs/FORMAT.md) before editing a project. The JSON document is the contract shared with the visual editor and external agents.

## Editing an exported site project

- Preserve the document's `version` and existing project, page, section, and asset IDs. Keep IDs stable when editing or moving content; create a new valid ID only for a new item.
- Use only fields and block types defined in `docs/FORMAT.md` and `public/project.schema.json`. Do not add raw HTML, scripts, CSS strings, arbitrary React, unknown properties, or unsupported section types.
- Keep image files in the bundle's `assets/` directory. Update metadata, references, MIME type, and alt text together. Do not leave remote dependencies, temporary `blob:` URLs, absolute paths, or missing files in the project.
- Preserve existing content and structure during a theme-only change. Avoid unsupported claims, invented real testimonials, or unmarked fictional business details. Label fictional sample content clearly.
- Make the requested edit only. Validate before returning the project:

  ```sh
  npm run validate -- path/to/site.json
  ```

  Keep `site.json` at the root of an editable ZIP, with referenced files under `assets/`, and re-import the ZIP to confirm the project opens. If validation fails, fix the reported data instead of weakening validation.
- Do not overwrite the user's only copy. Work on an extracted copy and return the updated editable ZIP or changed files with a concise summary.

## OpenPage development rules

- `Project` in `src/model.ts` is the canonical persisted state. Do not add a second serialized editor tree or make rendered HTML the persistence format.
- Preview and static export must use the same block renderer and theme/responsive rules. Editing affordances may wrap that renderer; exported pages must work without the editor runtime.
- Keep imported text as text; do not evaluate project data or insert untrusted HTML, CSS, or JavaScript. Stage and validate imports before replacing current work.
- Preserve portability: referenced image bytes travel with editable projects. Temporary object URLs are runtime-only.
- Keep IDs stable on move/edit and fresh on duplication. Keep image binaries out of undo snapshots and respect limits defined by the implementation.
- Update focused tests and the format documentation when a supported contract changes. Do not add a block type or schema field only in a renderer/editor layer.
- Use the validation/build/test commands from `package.json`. Report the exact checks run and any known limitations. Do not describe an untested capability as complete.
- Follow task-level file ownership and avoid modifying another contributor's files concurrently. Do not publish or deploy without an explicit task requesting it.

# Known limitations

OpenPage is a local-first, versioned section editor. These limitations apply to the v1 scope; they are not promises that future support is planned.

- The editor is designed for desktop use. The websites it renders are responsive, but the editor itself is not a mobile authoring interface.
- The supported project format is `site.json` version 1 with a bounded model of up to eight pages and 60 sections per page. Pages imported through `site.json` can be edited, but there is no UI for creating or deleting pages.
- The editor supports eight block types and three presets. It does not edit arbitrary HTML, React, CSS, JavaScript, or unknown schema fields. SVG assets are not supported; image imports are raster formats only.
- Images and project backups are stored locally in the browser or in user-managed ZIP files. There is no account, cloud synchronization, collaboration, hosted site, or built-in AI. Browser storage availability and quota vary. Cross-tab changes are not merged or coordinated; use one active editing tab per project.
- Current safety/resource ceilings include 1 MiB for JSON, 8 MiB per image, 32 MiB total project image data, 36 MiB per ZIP, 100 asset records, 4,096 pixels per image axis, and 16 megapixels per image. Limits may evolve; check `src/model.ts` and `src/validate.ts` for the current implementation.
- Undo history is bounded to 60 project changes and a 64 MiB retained-asset budget; older history can be dropped for image-heavy work. History is session-local.
- An external agent can edit supported project data, but OpenPage cannot safely reconstruct arbitrary source-code edits into sections. Keep original backups before changing projects.
- Browser review covered Chromium and the in-app browser. Firefox, Safari, and behavior during real browser storage-quota exhaustion have not been tested.
- Static export contains client-side files only. It does not provide form handling, email delivery, payments, databases, authentication, or other server-side behavior. Contact details are ordinary links.
- AI-generated demo photos can contain artifacts. Their origin is documented in [docs/ASSETS.md](ASSETS.md); review them before any real-world use.
- The app is not publicly deployed or hosted by this repository. See [QA results](QA.md) for the checks that have been run and [release status](STATUS.md) for the current local candidate state.

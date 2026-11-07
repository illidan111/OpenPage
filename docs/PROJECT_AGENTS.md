# Editing this OpenPage project

OpenPage's editable project is the root-level `site.json`. Read [the project format](FORMAT.md), [the machine schema](project.schema.json), and [the design guide](DESIGN.md) before editing.

- Change only the requested supported content, sections, styles or theme settings.
- Preserve the project version and existing IDs. Give new sections fresh IDs. Keep every referenced image under `assets/` and preserve its bytes unless the request explicitly replaces it.
- Use plain text and supported URLs. Add no JavaScript, HTML, CSS strings or unknown fields to the document.
- Check the document against `project.schema.json` if a JSON Schema tool is available. Import the rebuilt ZIP in the OpenPage editor for its additional reference, image and link checks. The ZIP contains documentation and schema, not an executable validator. If you also have the source checkout, its optional `npm run validate -- "/path/to/site.json"` command runs from the source repository.
- Return a ZIP with `site.json` at the root and `assets/` beside it when the project uses images. Keep the instruction and schema files at the root for the next handoff. Do not wrap these files in an extra directory. Summarize what you changed.

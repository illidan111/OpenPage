# Quick Start

This guide is for using OpenPage after the editor is open in your browser. If you are starting the app from its source folder, follow the [README setup steps](../README.md#run-locally) first.

## Start a site

1. Choose **New** in the left project panel.
2. Pick **Blank page** to start empty, or choose **Sunday Coffee**, **Alex Rivera**, or **Northline Studio** to begin with a complete example.
3. In **Sections**, select a row to bring that part of the page into view and open its settings. Choose **Add section** to add another supported block.

## Edit the page

- Click editable text on the page or use the fields in the right inspector. The top status shows **Editing…** as soon as you begin typing. Accepted edits autosave after a short pause; leaving a field or using its commit key can save sooner.
- In a multiline inspector field, **Enter** inserts a new line and **Ctrl + Enter** (Windows/Linux) or **⌘ + Enter** (Mac) commits. In page text, **Enter** commits and **Shift + Enter** inserts a line break.
- If a field shows a validation error, the text stays in place for correction. Fix the value or press **Escape** to discard text since its last accepted save. You cannot switch sections/projects or export while an invalid field is active.
- Use the section drag handle to reorder a section. You can also use the Move up/Move down controls, or press **Alt + ↑ / ↓** while the handle is focused.
- Select a section's image in the inspector to replace it with a local PNG, JPEG, WebP, or GIF. Add useful alt text for readers using assistive technology.
- Open **Theme** in the left panel to choose a preset or adjust its supported colors, font, spacing, and corner style.
- Use **Undo** and **Redo** in the top bar as you work. Switch between **Desktop** and **Mobile** to inspect the page at a narrow viewport. Choose **Preview** to hide editing panels.

## Saving and backups

The top bar moves through **Editing…**, **Saving…**, **Saved**, or **Save failed**. The footer says **Saved on this device** after a completed write. Text changes made during one focus session are grouped as one Undo step; Undo reverts that accepted group. Pending writes may trigger the browser's leave-page warning. Wait for **Saved on this device** before reloading or closing the tab. Projects are stored in this browser's local IndexedDB; they are not uploaded to an OpenPage account or synchronized between browsers. Keep an export backup before clearing browser data or moving to another device. OpenPage does not merge concurrent edits from multiple tabs, so use one editing tab per project.

Choose **Export** to pick an output:

- **Editable project ZIP** keeps `site.json`, local images, and project design notes together. This is the right backup and handoff file when you want to keep editing.
- **Static site ZIP** contains the exported HTML, CSS, and local images, and can be opened independently from OpenPage. It can also be imported back into OpenPage.
- **DESIGN.md** downloads the current project's theme and section notes on their own.

To continue a saved project later in this browser, select it from the **Project** menu. To move it to another browser or preserve it outside browser storage, download an **Editable project ZIP**. Import a ZIP with **Import project** in the left panel. OpenPage also accepts a `site.json` file, but a JSON file cannot carry new image bytes; use the ZIP when assets are added or replaced.

## View a static site

Extract all files from the **Static site ZIP**, then double-click `index.html` to open it in your browser. The export is a standalone collection of local HTML, CSS, and images.

If you prefer an optional server-like local preview and have Python installed, open a terminal in the extracted folder and run:

```sh
python -m http.server 8080
```

Then open `http://localhost:8080`. You can also upload the extracted files to a static web host. OpenPage does not host sites. Static exports do not include a backend: contact details are links, and forms, payments, and data processing are not provided.

## Work with an external AI agent

1. Export and extract an **Editable project ZIP**.
2. Provide the agent both the extracted project folder and the separate OpenPage source folder. The exported ZIP contains project data and resources only; it does not include the repository's `AGENTS.md`, `docs/FORMAT.md`, schema, or validator.
3. Ask it to read `AGENTS.md` and `docs/FORMAT.md` from the source folder, preserve the project version and IDs, and edit only documented `site.json` fields. Keep the change in the extracted project folder; do not edit the OpenPage source.
4. Have it return an updated ZIP with `site.json` at the archive root and referenced images under `assets/`.
5. From the OpenPage source folder, validate the extracted project before reimporting. For example, in Windows PowerShell, replace the example path with your extracted location:

   ```powershell
   npm run validate -- "C:\Users\you\Downloads\my-site\site.json"
   ```

6. Import the returned ZIP with **Import project** to continue editing.

OpenPage supports its documented section format; it does not convert arbitrary HTML, React, JavaScript, or CSS into editable blocks.

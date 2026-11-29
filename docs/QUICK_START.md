# Quick Start

This guide is for using OpenPage after the app is open in your browser. For a source checkout, start with [Run locally](../README.md#run-locally).

## Choose a starting point

For freeform design, open **Design studio**. Choose **Example · Ridge Notes** and **Present** to try a two-screen prototype. Choose **Open .fig** to work on your own file. **Download .fig** saves an editable copy. Select a layer and use **Prototype** to edit its destination.

For a website, use the launch screen.

- **Start blank** opens an empty page.
- **All templates** lists 15 sites. Filter by category, or search by name or purpose. Select a card to preview it and choose **Use this template**. Choose **Open in design studio** to use its desktop or mobile layout as a freeform design. Previewing or cancelling does not create or save a project.
- **Open project** imports a project ZIP or a `site.json` file.

A saved project still opens from this browser. Use **Projects & templates** to browse the gallery or choose **Saved projects**. The optional editor tip is **Add a section → Edit the content → Download your site**. The compact About page is available at `?view=about`; choose **Open editor** to return.

## Edit sections

Select a section in **Layers** or directly on the canvas. On narrow screens, use **Layers**, **Canvas**, and **Properties** to switch panels. Edit text directly on the page or use the right-hand content fields. Replace images and edit alt text in the inspector.

Choose **Add section** to open the visual library. Filter with **All**, **Structure**, **Content**, or **Offers & proof**. Choose where to insert the block: **After [selected section]**, **Start of page**, or **End of page**. New sections are selected after insertion and can be undone.

Drag the section handle to reorder sections, use the move controls, or press **Alt + ↑ / ↓** while the handle is focused. Choose an artboard width in the top bar to check phone, tablet or desktop layouts. **Preview** uses the same width.

## Themes and undo

Choose a preset in **Theme**. **Custom settings are kept when you switch themes**: explicit global colors, font, spacing, and radius stay set, while other values inherit the selected preset. Choose **Reset custom theme settings** to remove only those global overrides; section styles, copy, resources, and order remain. Both preset selection and reset are single undoable changes. Use **Undo** or **Redo** in the top bar to reverse changes.

## Saving and tab conflicts

Work is saved locally in this browser's IndexedDB, on this device. It is not uploaded to an account or synced across devices. The editor reports editing/saving status; wait for **Saved on this device** before reloading or closing the tab. Download a project ZIP regularly to keep a portable backup.

Use one editing tab per project. If another tab has editing access, this tab shows **Read-only in this tab** or **Editing access moved to another tab** and keeps its in-memory work. Choose **Download project**, **Work on a copy**, or **Edit in this tab**, then confirm **Reopen latest** to open the latest saved project here. When you reopen a saved project, OpenPage can restore editing access if it can verify that the previous tab has closed. Older reservations and browsers without Web Locks may still require **Edit in this tab → Reopen latest**. Download or work on a copy first if there is local work you need to keep. Changes are not merged automatically. If an active field has a validation error, correct it or press **Escape** before switching tabs or recovering.

If browser storage fills up, keep the tab open and use **Export → Download project** to keep the current text and images. After freeing space, choose **Retry save** and wait for **Saved on this device**. Clearing the editor’s site data deletes local projects, so keep portable backups first.

## Download and reopen

Choose **Download project** for an editable ZIP containing `site.json`, `assets/`, `DESIGN.md`, `AGENTS.md`, `FORMAT.md`, and `project.schema.json`. Open it with **Open project** or **Import result** to continue editing. The package includes a machine-readable JSON schema but no executable validation CLI. Import performs additional structural, semantic, and asset-file checks; an external agent can run the validator only if it also has a source checkout.

Choose **Download site** for a standalone static ZIP. Extract all files and open `index.html` directly, or upload the extracted files to a static host. There is no built-in hosting, form delivery, or backend. Python's `python -m http.server 8080` is an optional local preview if you prefer a server.

## Edit with your AI

1. Choose **Edit with your AI**, then **Download project**.
2. Give the ZIP and the copied prompt to your own agent. The ZIP includes the project instructions, format guide, and machine schema.
3. Ask the agent to edit supported fields and sections, preserve the version and existing IDs, keep required assets, and return a ZIP with `site.json` at the archive root.
4. Choose **Import result**. OpenPage validates the returned project and its resources before replacing anything.

If clipboard access is unavailable, use the selectable prompt text. OpenPage does not provide an AI agent or require an API key.

## About OpenPage

The About page is available with `?view=about`. It explains local project storage, using your own agent, and standalone export. The **Open editor** button returns to the project launcher or current editor state.

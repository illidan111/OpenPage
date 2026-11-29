<div align="center">

# OpenPage

**A local-first design studio and visual website builder.**

[Get started](#run-locally) · [Studio guide](docs/WORKSPACE.md) · [Website quick start](docs/QUICK_START.md) · [Русский](README.ru.md)

</div>

![Ridge Notes, an editable mobile interface in OpenPage Design Studio](docs/design/design-studio.jpg)

Open a native `.fig`, change the copy across a family of screens, inspect the result and save an editable file. For a website, start from one of 15 templates and export HTML, CSS and local images. Both editors run in the browser.

## Run locally

Install Node.js 22.12 or later and npm. From the project directory, run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Choose **Design studio** to edit a design or select a template to build a site. For a first look at the studio, open **Example · Ridge Notes**.

Download the web bundle from the releases page. Extract the ZIP and serve the extracted directory at the origin root. [Latest release](https://github.com/illidan111/OpenPage/releases/latest)

## Back up your workspace

In either editor, choose **Storage & backups → Export all (ZIP)** to transfer websites, images, local design copies, named versions and published libraries. Use **Restore from ZIP** in another profile. Connect a folder for scheduled backups when the browser supports it. The panel shows when OpenPage last verified a disk copy by reading it back. [Storage and recovery guide in Russian](docs/STORAGE.md)

## Compare responsive layouts

Choose **View → Responsive preview** to lay out the same frame at three widths. Select a width to find layers beyond its edges. Try a right pin or a stretch, see the result across sizes and save the constraints in one undo step. On phones, the command is in **File**. The website editor’s width picker also carries the same CSS viewport through editing, preview and transfer to Design Studio.

![Ridge Notes at 320, 390 and 768 pixels](docs/design/responsive-preview.png)

[Workflow and scope](docs/WORKSPACE.md#responsive-preview) · [Product research in Russian](docs/RESPONSIVE_RESEARCH.ru.md)

## A copy change across an entire design

Open **Edit → Find and replace** (`Ctrl+F` on Windows and Linux, `⌘F` on macOS). Search text or layer names on the current page, across the document or within the selected layers. The results show each layer’s location and the text that the replacement would produce.

Try the release’s **Ridge-Journal.fig**, search for **Harbor** and choose **All pages**. Choose an occurrence to change just that word, or replace all editable matches. The replacement inherits the first matched character’s style. Surrounding formatting stays in place. One undo restores the entire edit across pages.

![Comparing original and replacement text across two pages in the studio](docs/design/find-and-replace.png)

## What you can make

| Workflow | In OpenPage |
| --- | --- |
| Interface design | Edit frames, text, vector paths, components, instances, variables and auto layout. Open and save native editable `.fig` files. |
| Prototypes | Link screens with Smart Animate, dissolve or push. Present an overlay, dismiss it, navigate back or export the flow to a standalone HTML file. |
| Review and handoff | Compare named versions by layer, send an editable history archive or open a live peer room on a shared deployment. |
| Plugins | Import compiled offline Figma Design plugins with supported API methods. Two official Figma samples are exercised in the release checks. |
| Websites | Build up to eight linked pages, preview desktop and mobile layouts, then export a static site or an editable project ZIP. |

## Build and check

```sh
npm test
npm run build
npm run preview
```

The production files are in `dist/`. Serve that directory at the origin root. Normal builds use the bundled studio runtime. The [studio guide](docs/WORKSPACE.md) includes the pinned upstream revision and instructions for rebuilding it. For the supported plugin APIs, prototype behavior and native file compatibility, see the [known limitations](docs/KNOWN_LIMITATIONS.md).

## Project notes

[Release verification](docs/STATUS.md) · [Website project format](docs/FORMAT.md) · [Agent editing instructions](AGENTS.md) · [Image credits](docs/ASSETS.md)

OpenPage-authored code is [MIT licensed](LICENSE). Design Studio integrates [OpenPencil](https://github.com/open-pencil/open-pencil/tree/8524f1aa181aa7b28d8e5a3f5b3637b009af2d5f). The distribution includes [third-party notices](THIRD_PARTY_NOTICES.md).

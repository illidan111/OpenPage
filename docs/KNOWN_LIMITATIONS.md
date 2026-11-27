# Known limitations

## Design Studio

The studio supports local files and live peer rooms. Figma organization permissions, hosted version history and Figma's plugin marketplace are outside this distribution. The prototype editor handles simple on-click navigation between frames on one page. The player supports instant, dissolve, push from the right and a subset of Smart Animate. Smart Animate pairs visible sibling layers of the same type and name, in their order for repeated names. Changes to gradients, text content and vector contours use discrete changes or fades. Spring curves, arbitrary cubic curves, scrolling, overlay actions and conditional flows are outside the player. HTML presentations embed screen images, links and sampled transition frames. Output size and first-play preparation time grow with screen and transition count.

Plugins run locally with the supported Figma Design API 1.0.0 methods. Import a compiled package from its author. Community marketplace installation, widgets, command parameters, remote services, private APIs and privileged manifest permissions are outside this release. Package limits are 4 MiB per source file and 12 MiB total. Main scripts run in QuickJS with a 32 MiB runtime limit and a 1.5-second synchronous execution budget per callback. Plugin interfaces use isolated HTML frames. Fonts, browser text metrics and complex imported files can render differently in different editors. The site-to-design conversion runs in one direction. See the [upstream compatibility matrix](https://openpencil.dev/reference/figma-compatibility) and the [OpenPage acceptance report](STATUS.md).

## Website project format

The following constraints apply to editable website projects.

- The editor shows three panels on a wide screen. Narrow screens use a Layers, Canvas and Properties switcher. Basic editing was checked at a 390 px browser viewport. Physical phone and tablet input still need device testing.
- The supported project format is `site.json` version 1 with a bounded model of up to eight pages and 60 sections per page. Pages imported through `site.json` can be edited, but there is no UI for creating or deleting pages.
- The editor supports eight block types and three presets. It does not edit arbitrary HTML, React, CSS, JavaScript, or unknown schema fields. SVG assets are not supported; image imports are raster formats only.
- Images and project backups are stored locally in the browser or in user-managed ZIP files. There is no account, cloud synchronization, collaboration, hosted site, or built-in AI. Browser storage availability and quota vary. Atomic ownership/revision checks protect against stale writes from another tab; changes are not merged. When you reopen a saved project, OpenPage can restore editing access if it can verify that the previous tab has closed. Older reservations and browsers without Web Locks may still require **Edit in this tab → Reopen latest**. Back up any changes in the current tab before reopening.
- Current safety/resource ceilings include 1 MiB for JSON, 8 MiB per image, 32 MiB total project image data, 36 MiB per ZIP, 100 asset records, 4,096 pixels per image axis, and 16 megapixels per image. Limits may evolve; check `src/model.ts` and `src/validate.ts` for the current implementation.
- Undo history is bounded to 60 project changes and a 64 MiB retained-asset budget; older history can be dropped for image-heavy work. History is session-local.
- An external agent can edit supported project data, but OpenPage cannot safely reconstruct arbitrary source-code edits into sections. Keep original backups before changing projects.
- Browser review covered the Chromium-based in-app browser. Firefox, WebKit, real Safari, full screen-reader behavior and real browser storage-quota exhaustion have not been tested. A future WebKit check would not be equivalent to testing real Safari.
- Editable ZIPs include agent instructions, a format guide and machine schema, but no executable validator. Agents can use their own schema tooling and reimport into OpenPage for additional link/resource checks; the repository CLI is optional with a source checkout.
- Static export contains client-side files only. It does not provide form handling, email delivery, payments, databases, authentication, or other server-side behavior. Contact details are ordinary links.
- AI-generated demo photos can contain artifacts. Their origin is documented in [docs/ASSETS.md](ASSETS.md); review them before any real-world use.
- The app is not publicly deployed or hosted by this repository. See [QA results](QA.md) for the checks that have been run and [release status](STATUS.md) for the current local candidate state.

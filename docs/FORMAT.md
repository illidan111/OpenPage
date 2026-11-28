# OpenPage project format, version 1

This is the editable contract shared by the visual editor and external agents. The authoritative structural schema is [`public/project.schema.json`](../public/project.schema.json). Runtime validation additionally checks supported URLs, unique identifiers/slugs, asset references and image files. Unknown properties and unsupported versions are rejected. Do not add JavaScript, raw HTML, CSS strings or editor-internal state.

## Files

An editable archive contains `site.json` and local files under `assets/`. Static export also contains the editable document and resources, alongside its generated HTML and stylesheet. Import the ZIP to keep resources. A standalone JSON can only supply its document; it cannot embed external files.

The format uses UTF-8 JSON, with no comments or trailing commas. Files have lowercase safe relative names. No absolute paths, parent directory traversal, backslashes or temporary `blob:` URLs belong in an archive. Only JPEG, PNG, WebP and GIF images are supported; SVG/HTML/script imports are outside version 1.

## Top-level fields

| Field | Type and meaning |
| --- | --- |
| `version` | Integer `1`; do not change it to bypass validation. |
| `id` | Stable project ID. |
| `name` | Nonempty project name, at most 160 characters. |
| `theme` | Theme preset and optional token overrides below. |
| `pages` | 1–8 pages; the first must have slug `index`. |
| `assets` | 0–100 image metadata records. |

IDs match `^[a-z][a-z0-9-]{0,63}$`. Page IDs, section IDs and asset IDs must be unique within their respective namespaces; section IDs are unique across all pages. Page slugs and asset file paths must also be unique. Windows reserved device names (`con`, `prn`, `aux`, `nul`, `com1`–`com9`, `lpt1`–`lpt9`) are forbidden as page slugs and as the first dot-delimited component of an asset basename. Ordinary names such as `auxiliary` remain valid. Keep existing IDs for edits and moves; choose a new ID for a duplicated section.

A page contains `id`, `slug`, `title`, and `sections`. Its nonempty title is at most 160 characters. The slug follows the ID pattern and becomes `<slug>.html`; the first page exports to `index.html`. A page supports up to 60 sections. Empty pages are valid. In the editor, **Manage pages** creates and duplicates pages and updates internal page destinations when a filename changes. On duplication, the new section IDs also replace local links to sections in that copy. The homepage keeps its ID and filename. Deleting another page can redirect incoming links to a chosen page, without carrying across an obsolete fragment.

A section contains `id`, `type`, `content`, and optional `style`. Optional `layerName` (1–80 characters) labels the section in the editor. Optional `hidden: true` omits it from the canvas, preview and generated HTML. Its content and assets remain in the editable document. Links to a hidden anchor have no visible destination. Its content shape depends on its type. The editor, preview and exporter use this same document.

## Theme and style

Required `theme.preset`: `studio`, `editorial` or `signal`. A preset defines a coordinated palette, font treatment, spacing and component geometry. Optional theme overrides:

| Property | Values |
| --- | --- |
| `colors` | Object with optional `background`, `text`, `accent`, `surface` hex colors (`#RRGGBB`). |
| `font` | `sans`, `serif`, `mono`; uses local/system font stacks. |
| `spacing` | `compact`, `normal`, `airy`. |
| `radius` | `square`, `soft`, `round`. |

Optional section `style`: `align` is `left`, `center` or `right`; `padding` is `compact`, `normal` or `airy`; `tone` is `base`, `surface` or `accent`. For a hero with an image and for features, gallery, pricing or testimonials, `flow` accepts `row` or `column`. A row reflows on narrow screens. Optional `gap` sets the space between items in pixels (0, 4, 8, 12, 16, 24, 32, 48 or 64). Omitted values use the responsive theme defaults. Responsive layouts are supplied by the supported block model and shared stylesheet; there is no free-form breakpoint editor.

## Shared values

**Link:** `{ "label": "Contact", "href": "#contact" }`. Labels are at most 160 characters; URLs at most 2,048. Supported forms are HTTP(S) without embedded credentials, `mailto:person@example.com`, `tel:+15550100`, `#section-id`, `./`, and `./page-slug.html` (optionally with a section fragment). Spaces, control characters, backslashes and unsafe schemes are rejected. Do not use JavaScript URLs, data URLs or arbitrary root-relative paths. Keep internal destinations consistent when moving/removing sections or pages.

**Image:** `{ "assetId": "coffee-photo", "alt": "Latte in a ceramic cup" }`. The asset ID must exist. Alt text is required and limited to 500 characters; an empty string is appropriate only for a decorative image.

The renderer normalizes a supported home link `./` or `./#section-id` to `./index.html` or `./index.html#section-id` in HTML, while retaining the original document value. Typed contact email values are safely encoded into `mailto:` links; literal text, including supported apostrophes in an address, remains visible.

**Asset:** `{ "id": "coffee-photo", "file": "assets/coffee.jpg", "mediaType": "image/jpeg" }`. The corresponding binary must be in the archive. File extension, media type and detected image type must agree. Metadata alone is not an image. Asset filenames match the machine schema's restricted lowercase path pattern.

## Section content

All listed fields are required unless marked optional. Objects reject unknown fields. Generic headings, names and titles are limited to 160 characters; paragraph text to 3,000 unless a different limit is listed.

| Type | Content |
| --- | --- |
| `nav` | `brand` string; `links` array of up to 12 links. |
| `hero` | `heading`, `body`; optional `eyebrow` (100 characters), `primary` link, `secondary` link, `image`. |
| `features` | `heading`; optional `intro`; `items` array of up to 12 `{title, body}` records. |
| `gallery` | `heading`; optional `intro`; `items` array of up to 24 images. |
| `pricing` | `heading`; optional `intro`; `items` array of up to 8 `{name, price, description, features, action?}` records. `price` is text, at most 100 characters; `features` is an array of up to 12 strings of at most 200 characters; `action` is an optional link. No payment processing is implied. |
| `testimonials` | `heading`; optional `intro`; `items` array of up to 12 `{quote, name, role?}` records. Quote text is at most 3,000 characters. Use real permitted quotes, or clearly label demonstration content. |
| `faq` | `heading`; optional `intro`; `items` array of up to 24 `{question, answer}` records. Question limit 160, answer 3,000. |
| `contact` | `heading`, `body`; optional `email` (254 characters), `phone` (64), `address`, `footer` (300), `links` (up to 12). Email/phone are validated. Contact links do not provide a message-delivery backend. |

Arrays may be empty. Add/remove complete items rather than introducing an unsupported field. Text is literal plain text; HTML-like input is escaped rather than executed.

## Minimal valid document

```json
{
  "version": 1,
  "id": "example-site",
  "name": "Example",
  "theme": { "preset": "studio" },
  "pages": [
    {
      "id": "home",
      "slug": "index",
      "title": "Home",
      "sections": [
        {
          "id": "welcome",
          "type": "hero",
          "content": {
            "heading": "Something useful starts here.",
            "body": "Describe your project in plain language.",
            "primary": { "label": "Say hello", "href": "mailto:hello@example.com" }
          }
        }
      ]
    }
  ],
  "assets": []
}
```

## Resource and history limits

The implementation defines byte/count limits in `src/model.ts`: JSON at most 1 MiB; each image at most 8 MiB; all current-project images at most 32 MiB; input archive at most 36 MiB. Image dimensions are checked in `src/validate.ts`: at most 4,096 pixels on either axis and 16 million pixels. Validation also limits page, section, asset and item counts. These ceilings are safeguards, not storage guarantees; browser quota and private-mode behavior vary.

Undo retains up to 60 project states and stores image blobs separately. Retained asset memory has a 64 MiB budget, so older history may be discarded earlier for image-heavy projects. History is session-local; saved projects retain the latest document/resources. Download a project ZIP as a portable backup.

## Safe external edits

1. Export an editable ZIP and extract it into a new directory.
2. Preserve `version`, IDs, asset metadata and files unless the requested change requires replacing them.
3. Edit `site.json` using only these supported fields. A theme change should not regenerate content or structure.
4. Validate the document with the repository's validation command. Include asset checks when validating a complete bundle.
5. Zip `site.json` at the archive root with `assets/`, then import it. Do not add an extra containing directory.
6. If validation fails, correct the reported path; do not loosen the schema or bypass checks.

See the root `AGENTS.md` for the agent workflow. Export-generated `DESIGN.md` describes the actual project's theme and structure; it is guidance, not a second source of truth.

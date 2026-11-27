# OpenPage 0.1 acceptance report

The latest design studio and site acceptance results are in [the current release report](STATUS.md). This is the baseline 0.1.0 report. See [0.1.1-rc.1 hardening acceptance](RC_ACCEPTANCE.md) for the subsequent user walkthrough, discovered defects, fixes and current screenshots.

Date: 7 November 2026. Product source accepted at `2c7f849`. Status: working local release candidate; no public deployment or remote repository was created. This report records observed checks, rather than claiming exhaustive production certification.

## Team and independent acceptance

The implementation was actually delegated to `gpt-6.1-sol`; examples, documentation and the bounded editor stylesheet were delegated to `gpt-6-luna`. A separate `gpt-6-astra` reviewer audited validation, ZIP handling and persistence. The lead read code, wrote architecture/specifications, ran checks and operated the browser; the lead did not write product code, tests, scripts or configuration.

## Commands and results

| Check | Observed result |
| --- | --- |
| Lead: `npm test` after the final pointer change | 2 test files, 16 tests passed. |
| Lead: `npm run build` after the final pointer change | TypeScript and Vite production build passed. |
| Lead: `npm run validate -- examples/coffee/site.json examples/portfolio/site.json examples/services/site.json` | All three documents and sibling image files passed. |
| Sol: clean clone at `d47a6f1`, `npm ci`, build, tests, three validations | Passed; npm reported zero known dependency vulnerabilities at installation. Later changes were two services copy strings and pointer reordering, both covered by the lead's final build/test/browser pass. |
| Independent Astra: core tests after persistence fixes | 13 tests passed in the then-current core suite; subsequent Windows filename regression is included in the final 16-test total. |

The tests cover supported-format validation, oversized collections, script/URL/CSS/path injection, image dimensions, history and image retention, IndexedDB reopen, deferred writes followed by undo, failed writes blocking replacement, multiple-page export, invalid-import preservation, unsafe ZIP paths/forged expanded sizes, JSON reuse of available images, and both archive types for all three examples with byte-equal resources.

## Browser acceptance

Used the built-in Chromium/IAB through `cua_repl`, first against Vite development and then the production preview at a separate origin. No Playwright browser fallback was required. Operations used the visible UI, native file chooser and real download flow.

| Scenario | Observed result |
| --- | --- |
| Create blank project, rename, add Hero, edit heading in inspector, upload image, set alt, add Features | Passed in the development app; production template creation and restoration also passed. |
| Edit text directly on the page, then Undo and Redo | Passed in production after correcting stale iframe content. Inspector and page agree. |
| Move sections with buttons, Undo/Redo, Alt+arrow keyboard operation | Passed; DOM section order inspected. |
| Pointer drag Hero after Gallery, then Undo | Passed after pointer-capture implementation; exact order changed and restored. |
| Duplicate a section and delete the duplicate | Passed; duplicate had a new stable ID and original IDs remained. |
| Import an invalid project file | Rejected with a readable version error; current modified heading, sections and resources remained intact. |
| Download editable ZIP, import it, reload | Passed; imported copy retained content and loaded images. Reload restored the edited project. |
| Change theme, display font, spacing, accent color and section alignment/padding | Passed; content/images preserved. Accent `#2a78c8` appeared in rendered theme tokens. |
| Replace a hero image with another local photo, then Undo | Passed; previous image URL/resource restored and decoded successfully. |
| Long heading at mobile preview width | No horizontal overflow. |
| Download static ZIP from production UI, extract and serve independently | Passed; full stylesheet, local images, correct theme/text, zero scripts, no horizontal overflow. |
| Reimport that static ZIP | Passed; text and theme remained editable. |
| All three example static sites at desktop and mobile widths | Passed after correcting the test export pipeline; images loaded locally, typography/layout visible, no horizontal overflow. |
| Services FAQ and in-page links without JavaScript | Passed; native details expanded, anchor navigation worked. |
| Production console | No error/warning entries from the production origin during inspected flows. Development hot updates temporarily caused a hook-order error while source was changing; full reload restored it and it did not recur in production. |

Editor visual reference/verification viewport: 1568 × 1003. Standalone example checks: 1440 × 900 desktop and 390 × 844 mobile. The Windows scrollbar reduces document content width. At a matched nominal 389px preview/export width, heading font was 37.6px in both, hero/image geometry differed by less than one CSS pixel due to iframe border/scrollbar rounding; content and layout matched.

## Defects found and fixed during acceptance

1. Ajv accumulated potentially huge error arrays before rejecting oversized collections. Added early collection guards and fail-fast validation.
2. Failed persistence could still allow replacing the only in-memory copy. Replacement now requires a successful flush.
3. Undo during a queued save could leave the wrong state on disk. Ordered queue tracking now persists the final current state.
4. Inline-edit optimization could leave stale text on the canvas after undo. Actual rendered document tracking and revision updates now synchronize it.
5. Vitest stubbed the imported stylesheet, producing unstyled test-generated exports while the equality assertion still passed. Enabled CSS processing and added independent assertions for layout/responsive rules. Actual production-UI ZIP already included the stylesheet and was separately verified.
6. Native HTML drag was not reproducible through the browser pointer workflow. Replaced it with captured pointer gestures, target highlighting and release-to-commit; verified the same gesture after the fix.
7. Coffee example palette/eyebrow, heading weight/wrapping, field text size and theme swatches drifted from the design. Corrected before the final screenshot.

## Visual comparison ledger

The lead used `view_image` on both [the concept](design/editor-concept.png) and [the 0.1.0 browser screenshot](design/editor-0.1.0-verified.jpg) in the same final QA pass. The screenshot was captured with the IAB screenshot API at native reference dimensions, not a recreated image.

| Inspected point | Result and intentional adaptation |
| --- | --- |
| Overall anatomy | Header, section list, large page canvas, inspector and status row preserved. Implemented the written 224px/260px sidebar widths to give the canvas more space than the generated reference. |
| Palette | White chrome, cool gray workspace, muted green controls and ivory coffee page retained. Brown CTA and tan feature band removed. |
| Typography | System sans chrome, regular editorial serif headings, clear label hierarchy; heading fits two lines. Type scales are calibrated to actual available canvas width. |
| Selection and controls | Green section outline, selected rows, content/style tabs, image/alt controls, duplicate/delete and visible focus states implemented. Functional remove controls are additional to the concept. |
| Image treatment | Separately generated local coffee asset, same warm photographic direction, clean split hero, no overlay/tint. Photograph is intentionally not pixel-identical to the mockup. |
| Copy | Brand, headline, description, CTA and main section labels match. The unused “100%” mock control was replaced by actual viewport information; the button link uses a valid section anchor. Supporting feature text and alt text are implementation content. No unwanted hero eyebrow remains. |
| Spacing and rhythm | Split hero and visible next section preserved; continuous ivory surface and open feature columns. Added fields can scroll rather than shrinking the canvas. |
| Responsive behavior | Mobile preview is a real narrow document; separate exports have the same responsive stylesheet. Long text wraps; images stack without horizontal overflow. |

The implemented design direction is faithfully verified with the intentional functional adaptations above. This is not a claim of pixel-for-pixel identity to generated artwork. No known material visual mismatch or blocking interaction defect remained in the exercised scope.

## Limits of verification

- Chromium/IAB was exercised. Firefox, Safari, assistive-technology users, touch authoring and physical mobile devices were not tested.
- Storage failure and save ordering were tested with fake IndexedDB/deferred writes. Real-browser quota exhaustion, private-mode behavior, eviction and abrupt process termination were not forced.
- Multiple tabs do not merge edits; use one editing tab per project. This is outside the collaboration scope.
- The model imports/edits up to eight pages; page creation/deletion has no dedicated UI.
- Preview and exports use system fonts; exact glyph metrics can differ between operating systems.
- No real backend submissions, payments, hosting or public release was tested or provided.
- See [known limitations](KNOWN_LIMITATIONS.md) for product boundaries and resource limits.

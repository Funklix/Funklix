# BW-51.1 R1 Smart Brand Kit data integrity and UX repair

## Reproduction on merged main

The baseline was `d1c226ee72af4ad500b69aca0a3f92223cfe9e3e`, the merge of PR #880. The authorized Chromium fixture used an existing approved Logo, a primary color, a saved reference, legacy assets, and approved Brand DNA and Avatar. Its Brand GET, preview, and PUT route through the application handlers with a simulated database. Its website response was fixture data.

1. Select Lora for headings and Inter for body text. Confirm the protected save and read the authoritative Brand.
2. Reload the browser and verify both stored roles in the Profile draft.
3. Refresh website suggestions with a color-only response. Compare the draft and canonical core to the saved revision.
4. Accept the accent color, inspect the protected review, and cancel it once. Compare the canonical core again.
5. Confirm the second review, read back the Brand, reload, and compare the entire core and Logo metadata.

On baseline `main`, every stage of this current-revision sequence retained the font pair. It passes with the repair as well. See the [fixture canonical snapshots](bw51-1-r1-brand-kit-data-integrity/canonical-snapshots.json).

A separate reproduction on the same baseline isolated a canonical data-loss path. Open a Brand with no structured kit in two editing contexts. Start a color draft in one context. Save the first font pair from the other. The stale color preview correctly returns a revision conflict. Reload from the color context, review the color edit again, and confirm it.

| Stage | Before repair | After repair |
| --- | --- | --- |
| First color candidate accepted | Draft palette and synthetic empty font/reference arrays | Same local draft |
| First typography save | Canonical Lora and Inter | Canonical Lora and Inter |
| Stale color preview | Revision conflict, Canonical Brand preserved | Revision conflict, Canonical Brand preserved |
| Reload and rebase | Draft still contains empty fonts | Draft contains the newly saved Lora and Inter |
| Review and confirm again | Fresh revision and a font clear can reach canonical storage | Palette alone changes |
| Authoritative readback | `fonts: []` | Lora heading at 600 and Inter body at 400 |

The first Brand Kit edit materialized a complete local object with empty sibling collections. Session reconciliation compared those default arrays against missing keys on the prior canonical revision and treated every sibling as locally edited. The second preview operated against the refreshed revision and could therefore accept the unintended empty collections. Discovery leaves authority untouched. The failing transition was local rebase, with persistent impact after confirmation of the subsequent protected write.

The live report may have involved this rebase or a different condition. No live Brand or production history was accessed.

## Mutation lifecycle

- Candidate discovery reads the authorized Brand at its requested revision and returns colors, fonts and the scanned URL. A second authorization check precedes the response. The existing time, origin, response-size, and CSS extraction limits still apply.
- Accepting a candidate updates the intended draft array. A color replacement requires a specific existing position. A font replacement names the occupant and requires a role-specific action. A repeated scan, dismissal, empty result, failed request or change of Brand leaves approved fields intact.
- The first-write rebase compares draft collections with the empty versioned kit that originally supplied the UI defaults. Untouched collections come from the latest confirmed revision. Existing structured kits continue to rebase at the collection level. An incomplete read of a previously confirmed kit leaves the draft and last confirmed state available.
- The Brand Kit save uses the existing signed review and revision comparison. Its write intent comes from the kit draft and the current confirmed core. Unrelated Profile draft values stay local. Once the kit exists, a single-section edit produces a protected nested change for that section.
- Confirmation requires matching authoritative readback. A failed or canceled review retains the draft. A stale write requires reload and a fresh review. For concurrent changes within the same collection, the review compares the retained local edit with the latest saved collection so the user can decide.
- Legacy colors, typography, and references are preserved by structured edits. Legacy enrichment remains governed by its existing contract. The legacy HEX import adds a selected value to the draft with explicit confirmation. Campaign Snapshots continue to reflect the captured revision, and the sample uses the existing confirmed Logo.

## Cross-section verification

| First save → later save | Browser action | SQL verification |
| --- | --- | --- |
| Fonts → Colors | Find, accept, cancel, then confirm an accent and reload | Authorized discovery, palette-only preview and exact stored core |
| Colors → References | Add a public reference and reload | Reference-only change |
| References → Colors | Edit a label, reorder and reload | Palette-only change |
| Colors → Fonts | Scan a fonts-only response and explicitly replace the occupied role | Font-only change |
| Fonts → References | Delete one reference and reload | Reference-only change |
| References → Fonts | Reassign a family to display and remove the heading selection | Font-only change |

The focused Chromium suite also exercises staged uploads, an upload failure and retry, public-thumbnail failure, a rejected candidate, cancellation, read-only rendering, partial results, a malformed reload response, stale revision, repeated scans, and a response from a previous Brand. The PostgreSQL fixture exercises an already signed preview that becomes stale, row state and history, legacy editing and reference preservation. Fixture website responses demonstrate review and persistence behavior. The deterministic extraction test uses supplied HTML and CSS.

## Interface and screenshots

The existing Brand Assets destination presents larger role-labeled swatches, heading and body specimens rendered with bundled fonts, reference thumbnails, and a preview with confirmed Logo, typography, color roles and draft status. Palette editors, font selectors, license and website evidence, and reference metadata are available in contextual controls. A single refresh retrieves both palette and typography suggestions. Brand Creation offers a direct path to review visual suggestions after the discovered website is confirmed.

| Captured Chromium state | Evidence |
| --- | --- |
| Confirmed heading and body specimens | [Typography](bw51-1-r1-brand-kit-data-integrity/01-saved-typography.png) |
| Saved fonts visible with color suggestions | [Color discovery](bw51-1-r1-brand-kit-data-integrity/02-fonts-retained-during-color-discovery.png) |
| Canonical readback and browser reload | [Full kit](bw51-1-r1-brand-kit-data-integrity/03-saved-colors-fonts-references-and-preview.png) |
| Editing and gallery | [Palette](bw51-1-r1-brand-kit-data-integrity/palette-editor.png) · [Visual references](bw51-1-r1-brand-kit-data-integrity/reference-gallery.png) |
| Confirmed visual identity sample | [Preview](bw51-1-r1-brand-kit-data-integrity/confirmed-preview.png) |
| Responsive and theme states | [German at 320px](bw51-1-r1-brand-kit-data-integrity/german-320px.png) · [Dark mode](bw51-1-r1-brand-kit-data-integrity/dark-mode.png) · [Native 200% zoom](bw51-1-r1-brand-kit-data-integrity/native-200-percent.png) |

## Production recovery assessment

The protected history stores the Brand and Workspace identifiers, revision and actor information, the changed paths, and before and after canonical state. The SQL fixture verifies that the color operation records the exact before and after core in this history.

With separate production authorization, an operator can scope a read-only audit to reported Brands and the period since BW-51.1. Compare history rows where a structured font collection went from nonempty to empty while palette changed. Check the review intent, actor, adjacent revisions, and any deliberate later typography decisions. A matching row is a recovery candidate. It needs owner verification because a user can intentionally clear fonts while also editing colors. For an approved correction, restore the verified missing roles through a new protected preview against the latest revision and preserve the current palette, references, Logo and history. No production recovery was run.

## Verification and limits

Local checks passed for BW-51.1, BW-50.1–50.3 Profile, BW-49.1–49.4 Brand Creation and Avatar, BW-36.23A protected writes and recovery, BW-36.12 and BW-36.13R5R3/R4 Logo, BW-12 Snapshot provenance, and BW-36.22B2/B3 Living Workspace. The restricted-runtime database suite passed all 60 groups on PostgreSQL 17.6 and all 60 on 18.4. Chromium coverage includes English and German, light and dark themes, keyboard input and focus, 320px reflow, and native 200% zoom.

The focused tests run as `npm run check:bw51.1`. The real database checks run through `npm run check:bw36.23ar3:postgres`. Runtime Boot Safety runs the repository regressions and both checks against PostgreSQL 17.6 and 18.4.

The static discovery pass can miss JavaScript-injected styles or inaccessible CSS. Manual selection stays available. A public reference thumbnail is session-scoped and can be requested again. Authorized private uploads retain their durable thumbnail. Supported typography previews use the repository's Latin font resources.

# BW-51.2 Intelligent Brand Kit Recommendations

Website discovery now opens a recommended palette and type pairing in Brand Assets. Users can review the visual sample, accept compatible additions together, choose individual role replacements, adjust the draft in the existing editors, or keep their current kit.

## Architecture audit

The baseline is `4c7fb35970f70c56b262da401f2e1aab4299a512`, the merge of [BW-51.1 R3](https://github.com/Funklix/Funklix/pull/883). This implementation uses the contracts and recovery behavior established in [BW-51.1 R1](bw51-1-r1-brand-kit-data-integrity.md), [R2](bw51-1-r2-website-visual-discovery.md), and [R3](bw51-1-r3-real-world-discovery.md).

| Area | Existing authority and behavior |
| --- | --- |
| Discovery request | `api/brands/[id]/brand-kit.js` validates the signed session, Brand edit access, Workspace, and expected revision. It reads the saved public website and reauthorizes before responding. Discovery remains read-only. |
| Evidence | `api/_brand-kit-discovery.js` retrieves bounded static HTML and CSS through the existing HTTPS, public-address, robots, redirect and cancellation checks. `api/_brand-kit-css.js` retains up to ten colors and ten font candidates with sources, inferred roles, and a declaration score with capped repetition. |
| Canonical data | `brand-kit-contract.js` defines `visualBrandKit` v1 with palette, fonts, and references. Palette roles are primary, secondary, accent, background, text and additional. Font roles are heading, body and display. A font stores a bundled catalog ID and supported weight. |
| Draft and persistence | `brand-kit.js` updates the active Brand Profile session draft. `brand-profile-setup.js` calculates a Kit-only write from the current canonical core and uses the existing signed preview, explicit confirmation, revision check, and authoritative Brand readback. The server validates the existing canonical contract. |
| Partial saves | R1 compares a first-version draft against empty defaults before rebasing untouched collections. Kit saves leave unrelated Profile drafts local, and verify the full expected core and the Logo revision on readback. The recommendation adds a guard for changed remote collections after reload. |
| Brand DNA | Brand Profile reads persisted `brandDNA`; `userApproved === true` is the approval flag. Generated or edited personality drafts live separately in the Profile session. |
| Preview | `brand-kit.css` supplies six Latin WOFF2 families with OFL notices and explicit supported weights. Live previews use the existing font loader, theme tokens, WCAG contrast utility, and keyboard and forced-color affordances. |
| Downstream | Brand Brain already projects the approved palette and selected family, role, and weight through `api/_brand-brain-context.js`. Campaign Snapshots keep a stable copy of captured Brand Core and its source revision. |

## Recommendation ranking

The browser invokes the same deterministic engine used by the hosted public probe. Inputs are validated candidate arrays and the current canonical core. Discovery additionally identifies page or CTA color usage, font usage, a declared supported or generic stack fallback, and a numeric font weight when present in the rule. The ranker uses the evidence scores and semantic roles, favors page foreground and background, and applies a small preference to a detected value already confirmed in the same Brand Kit. It prioritizes named primary, secondary and accent colors, considers theme declarations, and skips near-duplicate expressive hues. Missing roles stay empty. Alpha and out-of-gamut colors remain in manual candidate evidence because the canonical six-digit palette cannot preserve their original representation. Historical citations remain manual evidence.

The text selection prefers a scanned foreground that reaches 4.5:1 against the background in use. The comparison recomputes contrast against the effective draft, including kept values or selected replacements. If an observed alternative would meet the threshold, the card identifies it and links its source. If the combination is incomplete or low contrast, the sample uses the interface color pair and identifies that choice. Recommendation HEX values come from the discovery result. The preview does not imply the complete website cascade conforms to WCAG.

For typography, the engine weighs the role, declaration strength, repetition and catalog compatibility. A heading defaults to 600 and body text to 400 when CSS provides no weight. Otherwise it selects the closest bundled weight and discloses an adjustment. A bundled edition of a named variable face, a bundled family in the observed stack, or a family from an explicitly declared generic category can support a substitution. The choice carries its observed source with a substitution label, and the original family remains in the evidence. The scan does not fetch any font asset. Website usage is too weak to automatically assign a display role in this release. Users can configure display type in the manual editor.

Approved DNA can break an evidence tie when bounded visual signals or direction explicitly mention a detected HEX value or family. DNA text never becomes CSS evidence and cannot introduce values or displace stronger website evidence. Archetype names alone carry no visual instruction. The engine can leave ambiguous roles open. A model would have the same bounded evidence and cannot verify an unavailable font, CSS cascade, licensing or actual visual prominence, so this release has no inference request, provider dependency, or AI output to validate.

## Adoption and protected saving

The recommendation card leads with a real font and palette preview. Explanations and role-by-role comparisons precede the actions, and the supporting source links and original candidate controls are in disclosures. The existing palette, picker, eyedropper, font library, uploads, URLs and Visual References remain available.

- **Use recommended Brand Kit** stages all compatible additions and checked replacements in one local update, then opens the protected review. Canceling retains the draft. The save requires one explicit confirmation.
- **Customize** stages the same choices and opens the existing palette and typography controls with the draft selected. Users can then review and save together.
- **Keep current** dismisses the scan recommendation and preserves the current draft and canonical kit.

Confirmed matches are identified by value. An occupied role keeps its existing value by default. A replacement must identify one role and its current and proposed values. Multiple existing colors in a role can be edited in the palette. A Kit-only recommendation save leaves saved references intact and keeps any pending reference edits in the local draft for a separate, deliberate save. Unrelated Brand Core, Brand DNA, Avatar and Logo stay out of the recommendation write. The UI says **Brand Kit saved** only after readback matches the intended result and the stored Logo fields.

A scan is tied to the Brand revision and active account and Workspace generation. Brand changes, cancellation and repeated scans discard superseded results. If a staged recommendation conflicts with a later canonical update, the current draft stays visible and the save is blocked. The user can restore the affected collections explicitly from the readback and rescan. Untouched collections and unrelated Profile drafts keep their usual rebase behavior. There is no migration or separate recommendation store.

## Real TLDR validation

The Cloud proxy returned CONNECT 403 for the public site. The manually dispatched TLDR workflow uses the existing isolated, read-only two-origin allowlist and reports both detected candidates and the recommendation from the same scan. It runs separately from Runtime Boot Safety.

On December 28, 2026 the scanner read the public HTML prefix and the complete first-party Astro stylesheet. It identified 82 ranked color entries and eight font candidates before the retention cap. The recommendation received 10 color candidates and eight typography candidates across six families. The HTML hit the existing 256 KiB decompression cap and one optional third-party stylesheet was skipped after first-party evidence covered both categories. The reported coverage was partial. [Hosted run](https://github.com/Funklix/Funklix/actions/runs/52350140848) · [Raw candidate and recommendation annotations](https://github.com/Funklix/Funklix/actions/runs/52350140848/job/161915408990)

| Role | Recommendation | Observed declaration |
| --- | --- | --- |
| Background | `#16161C` | `--color--background` |
| Text | `#F1E8FF` | `--color--text` |
| Accent | `#D1B2FF` | `--color-ext-accent`, the highest-ranked accent |
| Heading | Bundled Inter 500 | `Inter Variable` in a heading rule with weight 500 |
| Body | Bundled Inter 400 | `Inter Variable` in a page-level rule. The recommendation uses the default body weight. |

The selected foreground and background reach **15.21:1**. There was no supported primary or secondary selection. The scan also found an app accent, a faint translucent version of it, a CTA background, highlight and surface colors, and white text. Those remained evidence. The declared Inter Variable edition was unavailable as an exact catalog entry. Bundled Inter is a licensed edition in the same family. N27, Quinn, Geist Mono, Times New Roman, and Geist also appeared as declarations and have no bundled exact match. The probe used no private Brand, saved defaults, or approved DNA. Exact font files, the computed cascade, and styles beyond the scan remain unverified. [First-party stylesheet](https://www.tl-dr.tv/_astro/BaseLayout.DsB0sskK.css)

## Application evidence

These screenshots were captured in Chromium from the application with an authorized Brand fixture and real protected route handlers backed by the local fixture. The website CSS in these screenshots is synthetic. The live TLDR scanner results are recorded separately above.

| Application state | Screenshot |
| --- | --- |
| Recommendation | [Full card](bw51-2-intelligent-brand-kit-recommendations/01-fixture-recommended-kit.png) |
| Palette | [Selected swatches](bw51-2-intelligent-brand-kit-recommendations/02-fixture-color-palette.png) |
| Typography | [Bundled heading and body](bw51-2-intelligent-brand-kit-recommendations/03-fixture-typography.png) |
| Existing and proposed | [Replacement comparison](bw51-2-intelligent-brand-kit-recommendations/04-fixture-existing-versus-proposed.png) |
| Customize | [Manual editors with draft selections](bw51-2-intelligent-brand-kit-recommendations/05-fixture-customize.png) |
| One-click adoption | [Staged draft retained after cancel](bw51-2-intelligent-brand-kit-recommendations/06-fixture-one-click-draft.png) |
| Protected confirmation | [Signed review dialog](bw51-2-intelligent-brand-kit-recommendations/07-fixture-protected-confirmation.png) |
| Saved and reloaded | [Authoritative Brand Kit](bw51-2-intelligent-brand-kit-recommendations/08-fixture-saved-reload.png) |
| Partial evidence | [Color-only scan](bw51-2-intelligent-brand-kit-recommendations/09-fixture-partial-evidence.png) |
| German mobile | [320 px](bw51-2-intelligent-brand-kit-recommendations/10-fixture-german-320px.png) |
| Dark theme | [Dark Mode](bw51-2-intelligent-brand-kit-recommendations/11-fixture-dark-mode.png) |
| Browser zoom | [Native 200% zoom](bw51-2-intelligent-brand-kit-recommendations/12-fixture-native-200-percent.png) |

## Verification and limits

`npm run check:bw51.2` exercises deterministic recommendations and the Chromium workflow, including no-write dismissal, safe additions, selected replacements, draft cancellation, signed confirmation, authoritative reload, independent sessions, correct conflict recovery, rejected writes, Brand switches, and a viewer without canonical edit access. The browser check covers keyboard actions, named regions, actual fonts, source disclosures, English and German, light and dark themes, forced colors, reduced motion, 320 px reflow and native 200% zoom. Both Runtime Boot Safety jobs run the dedicated suite and retain its fixture screenshots.

The two PostgreSQL jobs and their screenshots are tracked on the implementation pull request. The live probe runs on demand and does not gate unrelated changes.

Static evidence can miss styles injected at runtime, CSS loaded outside the bounded scan, variable overrides or context-specific foreground and background pairs. A proprietary face can appear by name even when its licensed files and exact metrics are unavailable. The bundled assets cover Latin scripts. The feature predicts design roles from the available evidence and does not verify how a font renders on the scanned site.

Future visual generation can resolve the existing catalog IDs and weights to bundled licensed assets and use the exact saved HEX values by semantic role. `brand-kit-contract.project` exposes the font metadata, confirmed Logo path, palette, and references to consumers of the canonical kit. Brand Brain consumes the approved projection. Campaign rendering can use the Board's captured Brand Snapshot where a stable identity is required. No image renderer or snapshot migration is included.

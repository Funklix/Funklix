# BW-49.4 Brand Creation discoverability and protected reviews

## Architecture audit

Audited current `main` at `07599bf`, the merge of PR #875, against the [BW-49 design foundation](../design/bw49-brand-experience-design-foundation.md) and [BW-49.3 implementation](bw49-3-brand-creation-experience-redesign.md).

| Area | Routing and state ownership on main |
| --- | --- |
| Home and Workspace | The Home controller in `home-foundation.js` resolves the selected Brand through the authorized Workspace catalog and loads detail through the shared canonical Brand reader. It already renders an Avatar stage and a link for incomplete Profile sections. Home links pass through `openRegularBrandProfile` in `app.js`. The sidebar switcher opens the Profile overview and new-Brand and project setup routes can open Creation. |
| Creation and Profile | Both mount into the existing detail host. `brand-profile-setup.js` holds the five-phase route, legacy eight-chapter routes, specialist sections and Brand-scoped drafts. The page controller retains eligible session drafts by account, Workspace and Brand. Reopening Creation can read persisted discovery. Inference requires an explicit action. DOM IDs and `data-profile-key` bindings support navigation, focus and regression fixtures. |
| Canonical review and commit | The protected writer sends the revision-bound command to `/api/brands/:id/write-preview` and uses the signed token on the corresponding commit. The server verifies permission, revision, expected field values and token binding. The session reads back the authoritative Brand before projecting a save. Logo review shares the preview route with a dedicated contract, receipt recovery and asset readback. |
| Browser confirmation root cause | The mounted controller injects a branded modal for selected enrichment and identity reviews. Other protected writes fall back to the generic writer, which formats paths and serialized before/after values and calls the browser confirmation. Avatar replacement reaches that path because the saved image URL is a protected change. The same diff includes the provider prompt and can include other profile edits. Logo replacement has a separate browser fallback that serializes its preview record. |
| Avatar and downstream state | Generation requires approved Brand DNA and a validated persisted image URL. The draft stays session-owned. Acceptance uses the canonical write flow and promotes the Avatar only after matching readback. Home and other approved-only consumers depend on the verified Brand projection. The Campaign Canvas snapshot has its own read and write path. |
| Presentation and regression fixtures | The native review modal, theme tokens and full-phrase English/German dictionaries already exist. BW-47 covers guided and specialist routes, typed review and provider recovery. BW-49 covers website-first Creation, persisted discovery, the Avatar provider contract and the redesigned five phases. Runtime Boot Safety exercises these with PostgreSQL 17.6 and 18.4. |

## Protected reviews

The shared writer compares the server preview with the submitted changes and requires a review token before invoking the confirmation callback. A malformed, missing or different preview stops the operation before a commit request. Logo review validates the dedicated preview shape, action and expected presence of a saved logo. Browser callers use the same Tendra One dialog. Non-UI callers can inject a confirmation callback and receive the structured preview.

The dialog distinguishes Avatar and DNA approval and replacement, logo replacement and removal, discovery identity changes, enrichment decisions and other protected Profile edits. It shows saved and proposed values with familiar field labels. Structured values use paragraphs, lists and disclosures. Additional fields without a display schema are acknowledged without exposing their stored values. Storage paths, prompts, tokens and provider metadata stay outside the review. Protected advanced edits verify the committed result against an authorized read as well.

For Avatar replacement, the current approved portrait comes from the authorized Brand and the new portrait comes from the accepted draft reference in the verified preview. Both use the existing safe URL rules. A failed image gets a localized fallback. The dialog also shows any other Profile fields included in the operation. Cancel retains the current approved portrait, the new draft and its direction. A failed write retains the draft and keeps the last verified Avatar visible. After a successful commit, the session promotes the new Avatar only when a separate Brand read matches the expected revision and data.

A stale revision clears the pending review token and requires a fresh authorized read and preview. When the saved generation inputs have changed, the previous draft remains visible and approval stays disabled. When the canonical Core is unchanged, a retained draft can be reviewed again against the new revision. Recovery waits for an explicit generation request.

## Home and Brand Profile

- Home shows a Brand Creation card for the selected, authorized Brand. It uses the official logo or initials, the current phase or approved DNA and Avatar status, and a Start, Continue, Explore or View action.
- Brand Profile puts the Creation action in its header and keeps Overview and the specialist sections accessible. The detailed Journey remains reachable through its existing control with secondary styling. Home links labeled Brand Profile lead to the Profile overview or the named specialist section.
- Both Creation entries use the existing Brand detail route and resume the phase held for the same account, Workspace and Brand. Returning users can move back to any phase. Opening a phase can read existing discovery, and all inference still starts with an explicit user action.

The review and entry points use the existing English and German dictionary and semantic theme tokens. The native modal has a named title, description and scrollable review region. Focus starts on the secondary action, wraps inside the dialog and returns to the originating control when it is available. Escape cancels. The controls remain reachable at 320px and native Chromium 200% zoom. Image errors and review results use status announcements. The styling supports Light and Dark Mode, reduced motion and forced colors.

## Verification

- `check-bw49-4-brand-reviews-browser.js` uses the real Home, Brand Profile and Creation UI and the existing signed-session fixture. It covers Home and Profile entry, new and returning Brands, resume, viewer access, no inference on navigation, matching and mismatched previews, safe image fallback, readable supplementary changes, cancellation, focus, write rejection, revision conflict, readback ordering and scope changes. It exercises logo replacement and generic Profile edits.
- The BW-49.1–49.3 and BW-47.2–47.4 suites cover the existing Creation and Journey routes, DNA approval, Avatar provider and storage behavior, German and English, native Chromium zoom and unchanged Campaign snapshots. BW-46.6 covers individual and bulk enrichment decisions and typed manual Profile edits. BW-36.23A covers exact protected commands, replay and logo recovery.
- Runtime Boot Safety includes the BW-49.4 check and screenshot artifacts for PostgreSQL 17.6 and 18.4.

### Runtime Boot Safety

The workflow was replayed against disposable PostgreSQL 17.6 and 18.4 services using system Chromium. Local runs used the workflow commands with isolated ports and preinstalled dependencies. GitHub Actions handles hosted setup and artifact upload.

| Workflow area | PostgreSQL 17.6 | PostgreSQL 18.4 |
| --- | --- | --- |
| Restricted runtime, persisted discovery, legacy upgrade and strict privilege graph | Pass | Pass |
| BW-36.23A roles, transactions and concurrency | Pass | Pass |
| BW-47.2–47.4 guided Journey and specialist browser workflows | Pass | Pass |
| BW-49.1–49.4 Brand Creation, Avatar provider contract and protected reviews | Pass | Pass |
| BW-43 expanded Journey source reflow | Baseline failure | Baseline failure |

The same BW-43 assertion fails on unchanged `main` at `07599bf`. The standalone BW-43 and BW-49.4 native Chromium 200% zoom checks pass. Both initial hosted jobs passed BW-43 and BW-49.4 with Playwright Chromium, then stopped at a BW-42 fixture that still expected a browser confirmation. That fixture now confirms in the dialog and passes locally.

## BW-49.4 R1 Home geometry

BW-36.22B1 limits the bottom of Quick Actions to 901 px at 1600 × 900. On the original BW-49.4 branch, the Brand Creation card and its margin added 148.72 px above Continue. The left column then set the height of the desktop grid row and stretched the Avatar stage. The Home header and Continue panel kept their baseline heights. The same fixture on unchanged `main` passed the full geometry matrix.

The card now shares the existing action row beneath the Workspace and Selected Brand dropdowns. The row spans both columns, so German text and the action can wrap without crowding the card into a single selector column. At narrow widths the row and its controls stack. Logo, Brand identity, phase, explanatory copy and Start, Continue, Explore and View actions remain visible. Living Workspace, the Avatar stage, and Quick Actions retain their layout rules. The review dialog and protected-write code are unchanged by R1.

On hosted Chromium `159.0.8154.6`, the unchanged fixture put Quick Actions at 834.22 px on main (`07599bf`) and 935.20 px on the failing head (`03c1186`). The 1440 × 900 German Dark Mode case with the sidebar expanded measured 811.78 px on main and 998.56 px on the failing head. The measurement run for layout commit `25d9b96` includes the same baseline, failing head and R1 on the hosted browser. [Hosted measurements](https://github.com/Funklix/Funklix/actions/runs/47232204688/job/144701944084)

The table compares all three revisions on the same local Chromium build, `151.0.7922.173`.

| 1600 × 900, English, Light, collapsed sidebar | Main | Failing head | R1 |
| --- | ---: | ---: | ---: |
| Brand Creation card height | Absent | 117.69 px | 72.28 px |
| Home header height | 137.00 px | 137.00 px | 165.28 px |
| Living Workspace height | 673.45 px | 747.47 px | 673.45 px |
| Avatar stage height | 505.53 px | 579.55 px | 505.53 px |
| Continue top | 288.48 px | 418.17 px | 316.77 px |
| Continue height | 187.67 px | 187.67 px | 187.67 px |
| Quick Actions top | 686.53 px | 760.55 px | 714.81 px |
| Quick Actions bottom | 810.45 px | 884.47 px | 838.73 px |
| Home vertical scroll extent | 3061.00 px | 3135.00 px | 3089.00 px |
| Document scroll width | 1600.00 px | 1600.00 px | 1600.00 px |

In the local 1440 × 900 German Dark Mode case, Quick Actions ended at 800.86 px on main, 968.61 px on the failing head and 829.14 px with R1.

The unchanged BW-36.22B1 test covers all 15 groups and the nine-case geometry matrix, including 320 px and 375 px mobile layouts, Light, Dark and system theme, English and German, and both sidebar states. The BW-49.4 focused browser suite covers native 200% zoom, scoped entry, zero inference on navigation, and signed Avatar review, cancellation, conflict and readback. Related Home, Profile navigation, protection and BW-47/BW-49 regressions were rerun. Runtime Boot Safety runs against PostgreSQL 17.6 and 18.4 on [PR #876](https://github.com/Funklix/Funklix/pull/876/checks).

The original screenshots below record the BW-49.4 placement. The hosted BW-49.4 screenshot artifacts show the updated action row.

## Real application screenshots

The captures use the running application with fictional Brands, fixture portraits and the existing logo storage adapter.

| Screen | Capture |
| --- | --- |
| Brand Home | [Brand Creation for an in-progress Brand](bw49-4-brand-creation-discoverability-reviews/01-brand-home.png) |
| Brand Profile | [Brand Creation in the Profile header](bw49-4-brand-creation-discoverability-reviews/02-brand-profile.png) |
| New Brand | [Start Brand Creation](bw49-4-brand-creation-discoverability-reviews/03-new-brand-entry.png) |
| Completed Brand | [Explore your brand](bw49-4-brand-creation-discoverability-reviews/04-completed-brand-entry.png) |
| Avatar replacement | [Current and new portraits with an additional Profile change](bw49-4-brand-creation-discoverability-reviews/05-avatar-replacement.png) |
| Cancellation | [The approved portrait and draft after Escape](bw49-4-brand-creation-discoverability-reviews/06-avatar-canceled.png) |
| German | [German replacement review](bw49-4-brand-creation-discoverability-reviews/07-german-review.png) |
| Dark Mode | [Dark replacement review](bw49-4-brand-creation-discoverability-reviews/08-dark-mode.png) |
| Mobile | [German replacement review at 320px](bw49-4-brand-creation-discoverability-reviews/09-mobile-review.png) |

Run `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-bw49-4-brand-reviews-browser.js` to reproduce the captures. Set `BW49_4_SCREENSHOTS` to choose another output directory.

## Known limitations

In-progress input and phase position use the existing session store. A full reload derives progress from the authorized saved Brand and persisted discovery. Fixture runs cover rendering, contracts and control behavior. They use mocked provider output and verify accessible names, descriptions, status markup and keyboard behavior in Chromium.

# BW-49.1 Website-first Brand Creation

## Architecture audit

Audited merged `main` at `f6a8844`, the merge of PR #872, before modifying application code.

| Surface | Existing behavior and integration |
| --- | --- |
| Brand and Workspace creation | `api/brands/index.js` and `api/_brand-creation.js` use the authorized Workspace, a stable creation ID, a protected canonical transaction and authoritative response. The sidebar opens the created Brand. Project setup and restored `/brands/:id/setup?board=…` routes use the existing command and Board association. |
| Website entry and provenance | `brand-profile-setup.js` keeps a research URL apart from the saved website. The legacy `analyze-brand-domain` path can fill empty fields, so website-first onboarding uses `enrich-brand-profile`. The BW-46 bounded research traverses public eligible pages under existing URL, DNS, redirect, robots and cancellation checks. Coverage describes selected excerpts and limitations. |
| Drafts and review | The guided controller holds the request result and retains it in a Brand, Workspace and account-scoped in-memory cache in `app.js`. The BW-47.5 enrichment handler scopes and validates field output. The shared planner and protected writer own review and adjustments. Accepted evidence is canonical only for its matching field and retains its existing semantics. |
| Identity and visual assets | Name belongs to the Brand record. Website uses `brand_core.brandAssets.domain` with a legacy website fallback. `_brand-logo` ranks explicit logo candidates and the dedicated protected endpoint validates, stores and reads back the official logo. `FunklixBrandLogo` supplies authoritative rendering in the existing profile and Workspace surfaces. |
| Founder Story, DNA and Avatar | Founder fact import and acceptance have a dedicated owner. DNA uses saved Brand context and the existing Founder preflight, draft and explicit approval. Avatar generation requires approved DNA and its own approval. DNA approval preserves the prior approved Avatar. |
| Navigation and DOM | `app.js` resolves the active Brand and owns the detail host, Home links, Workspace selector and Canvas snapshot entry. The setup controller owns its eight chapters, eleven detailed sections, disclosure and field anchors. Explicit routes continue to select their legacy destination. |
| Authority and changes in context | The inference route checks active identity, Workspace membership, Brand edit role and canonical revision before and after inference. The protected writer owns revisions, preview, signed confirmation and readback. Pending requests are tied to the mounted Brand and aborted on invalidation. Viewer access is a saved-data view. |
| Campaigns and Learnings | Campaigns have an independently saved Brand snapshot. Existing explicit Campaign Sync and Brand Learnings permissions remain the authority. |
| Baseline checks | Reviewed the BW-36 Brand lifecycle and protection checks, BW-46 research and reviewed enrichment checks, and BW-47.5 quality and guided Journey browser fixtures. |

## Implementation design and risks

Add a five-phase view in the existing profile controller. Reuse typed enrichment and approval controls, the specialized DNA and Avatar renderers and the existing Workspace entry. Route changes only change local view state. Preserve the eight-chapter Journey and detailed routes.

Persist the latest bounded research envelope per Brand outside canonical JSON. Canonical JSON is protected user-owned data and is also used by other application projections. A separate server-only row gives research its own retention, revision and delete lifecycle. Associate it with the authoritative Brand and Workspace and grant backend-only access. Exclude HTML, model context and image bytes. Carry the record across explicit related protected writes with the same transaction, and treat other canonical revision changes as stale. Deploy the additive migration ahead of the new entry points. In the event of research-store unavailability, retain the current reviewed session workflow.

## The five phases

| Phase | Experience |
| --- | --- |
| Meet your brand | Owners and admins can start from an empty Workspace on Home or from the Workspace’s Brand actions. A website submit creates a provisional Brand with the existing idempotent command and starts research once that Brand is available. An existing Brand can research directly. The alternative starts from a name and opens the optional description path. |
| Get to know your brand | The summary shows saved knowledge and clearly labeled website findings and AI proposals. Foundation, Audience and Offers, and Voice and Messaging progressively disclose description, customer value, mission, vision, values, personas, tone and key messages. A source can be opened from its proposal. |
| Discover its DNA | The existing saved-profile and Founder Story preflight supplies the inputs. The user controls generation and draft approval, with the existing continuation for incomplete profiles. |
| Bring it to life | The established Avatar preview, creative direction and protected approval use saved approved DNA. A missing prerequisite links back to DNA. |
| Create together | The summary uses the confirmed identity, saved description, and approved DNA and Avatar where available. The existing Workspace entry selects the Brand. A project setup uses its authorized Campaign Canvas route. |

The navigator exposes each phase and marks the active phase, review status, and available handoffs. Navigation updates the view. Users can go back, continue with partial knowledge, open the existing eight-chapter Journey, or go directly to the Full Brand Profile. Home links to specific Profile sections and the existing legacy route selectors retain their original destinations.

## Website discovery and review

The website-first entry calls the BW-47.5 enrichment route with the authorized Workspace, Brand and revision. The request uses the existing public retrieval, effective-origin robots policy, cancellation and bounded evidence projection. The status region announces active discovery. The result shows fetched and processed counts, excluded or unavailable sources, and coverage limits. An interrupted request retains the submitted website for retry. An unavailable, sparse or blocked site can be followed by a short user description.

A website submitted for research is labeled separately from the saved website. The interface identifies when public retrieval succeeded and domain control remains unverified. Website addresses used for discovery have their query and fragment removed. The source is kept as provenance. Organization metadata and site name metadata can yield a candidate name. The user sees the saved name, edits the candidate and confirms it independently of the website. A site title does not supply the candidate. Where source metadata supplies a description or a named offering, the UI attributes it to the site.

The logo preview uses the already retrieved page and the existing logo-only ranking. It proposes an explicitly declared, validated image. The user can approve it, upload a replacement, or keep initials. The confirmed logo is rendered through the existing authoritative component, including in the Workspace and detailed Brand Profile. A returned preview rechecks the stored candidate reference and digest. The existing protected logo endpoint continues to own image validation, storage, replacement review and readback.

Proposal cards share the typed editors, semantic checks, attribution, and batch eligibility planner from BW-47. An explicit confirmation shows the canonical changes before the protected writer applies them. Reject and defer use the same reviewed command. Missing information can open a relevant optional question, or stay open for later. Explain it and Challenge this use the existing field-specific guidance. Reviewed Founder facts come from the accepted Founder Story context. Founder import and approval use the existing specialized controls.

## Research record and lifecycle

The additive migration `20261129_bw49_1_brand_discovery.sql` installs `public.brand_discoveries`. The table uses one row per Brand and foreign keys to the Brand and Workspace. Row-level security limits access to the established backend session identity. HTTP operations also resolve an active app identity, accepted Workspace membership and a Brand editor role using the existing enrichment authorization. Viewers see the saved Brand and its approved assets.

| Event | Recorded behavior |
| --- | --- |
| First run or explicit refresh | A successful run records its input, source identifiers, URLs and retrieval metadata, observed company metadata, typed proposals, and a validated logo reference if available. The latest started successful run wins. A partial first run can retain its findings. An explicit refresh can replace pending proposals on success. A failed refresh keeps the previous record available. |
| Review and approval | The record refers to the saved Brand revision. Related identity and knowledge decisions advance its revision in the same transaction as the protected canonical write. Canonical field evidence identifies its original proposal and decision, so a reload excludes resolved proposals. The logo decision is paired with the protected logo transaction or an explicit choice to use initials. |
| Reload or return | An authorized read can restore the current proposals and source ledger. Local editing buffers use the existing account, Workspace and Brand memory cache. A later browser session restores the persisted proposal values and decisions. |
| Brand switch, cancellation or revocation | Closing or switching aborts the active client request. Context checks reject late responses, and the server revalidates access and revision before returning findings. Revoked access denies retrieval and further research. |
| Independent canonical edits or aging | An independent revision change or a record older than 30 days makes the saved findings historical. The user can explicitly request fresh research. |
| Deletion and retention | A new run replaces the row. Brand and Workspace deletion cascade the row. One older historical row may be retained until either replacement or deletion. The storage projection excludes raw HTML, full model context and image bytes. |

The durable envelope bounds source records, citations per field, proposal size and total JSON size. The logo reference supports validated preview without establishing a second image store. Canonical values, accepted citations and Campaign snapshots each keep their established storage and approval paths. Missing research storage leaves the active session usable and displays the resume limitation. Deploy the migration before relying on cross-session recovery. Use the schema operator with public schema creation authority and foreign-key permissions on Brands and Workspaces.

## Presentation and compatibility

The new strings are in `language.js` in English and German. A native form handles keyboard submission, a status region announces discovery, visible focus follows navigation, and the five-step control uses `aria-current="step"`. The layout reflows at 320px and at native Chromium 200% zoom, with theme tokens, reduced-motion behavior and forced-colors focus cues. The confirmed image falls back to the Brand’s initials through the existing component.

The detailed Journey retains its chapters, field coverage and review while the creation view reports phase status. Existing partial and mature Brands can enter at the summary. DNA and Avatar drafts continue to use their existing session lifecycle. Workspace navigation preserves explicit Campaign snapshot operations and the established Brand Learnings and AI Brain authorization.

## Implementation files

| Area | Files |
| --- | --- |
| Entry and presentation | `app.js`, `home-foundation.js`, `workspace-sidebar.js`, `brand-profile-setup.js`, `brand-profile-setup.css`, `language.js` |
| Research preparation and storage | `api/enrich-brand-profile.js`, `api/_brand-enrichment.js`, `api/_brand-enrichment-quality.js`, `brand-enrichment-contract.js`, `api/_brand-discovery.js`, `api/brands/[id]/discovery.js` |
| Canonical review and Logo | `brand-write-contract.js`, `api/brands/[id].js`, `api/_brand-knowledge-write.js`, `api/brands/[id]/logo.js`, `api/_brand-logo.js`, `api/_website-image-retrieval.js` |
| Database and verification | `migrations/20261129_bw49_1_brand_discovery.sql`, `scripts/check-bw49-1-brand-creation-browser.js`, `scripts/fixtures/bw49-1-discovery-postgres.js`, the extended BW-36 runtime and lifecycle fixtures, and `.github/workflows/runtime-boot-safety.yml` |

## Regression verification

The BW-49.1 Chromium suite covers the Home and Workspace entry, URL-only and no-website creation, validation, partial findings, cancellation, a Brand switch during research, description recovery, edited name and separate website approval, sources, logo confirmation and upload, typed batch review and cancellation, optional questions, reload, legacy navigation, DNA and Avatar entry, and Workspace selection. Presentation coverage includes EN/DE, Light and Dark Mode, 320px reflow, native 200% zoom, keyboard focus, reduced motion, and forced colors.

The BW-49.1 database fixture runs inside the real BW-36.23A R3 suite. It verifies restricted-runtime CRUD boundaries, Brand and Workspace isolation, revoked memberships, record replacement and freshness, a canonical revision change during inference, transactional record advancement and reload after approval, and cascade deletion. The standard, legacy-install and strict-role graph runs passed on both PostgreSQL 17.6 and 18.4.

The local Runtime Boot Safety replay used the existing dependencies and system Chromium 151. The environment blocked the matched Playwright browser download. The focused BW-49.1 checks and the applicable BW-42, BW-46 and BW-47 groups passed in both matrix replays. BW-40 deterministic and browser reference and prompt shortcut checks passed. After the fixture was updated to reach the Full Brand Profile through its visible navigation, the BW-36.13R5 lifecycle suite passed, including the existing save-and-continue action for new projects. The extended BW-47 Journey also passed its new check for switching between the five phases and the eight chapters without inference.

The local replay reproduced failures outside the onboarding flow.

- BW-43 expanded Journey source reflow reproduced on `main` and is documented in BW-47.5. The separate BW-43 native zoom check passed.
- BW-44.2 checked Canvas navigation hit its 15-second assertion timeout. A reduced diagnostic run reproduced the timeout on `main` and the feature branch. Both reached the expected Canvas node and Inspector by the follow-up read.
- BW-39.1 exceeded the local step timeout on the branch and `main` after its signed-service checks. The fixture reached checked Canvas navigation before the branch replay was timed out.

Both parallel Workspace switching runs logged all 96 passing groups before reaching the local process timeout. The Home Insights finding-count assertion failed on one matrix run and passed in the other and on the branch rerun. A separate Home retry on `main` hit a later navigation timeout. These comparisons use `f6a8844` and the same system Chromium. The PostgreSQL and discovery test results come from disposable servers, and the screenshots use fictional website and model fixtures.

## Application screenshots

These captures use the running application, the real browser controller and protected preview/write handlers, and fictional Northstar Toolworks research, inference and image fixtures. The captures verify the product flow and presentation.

| Screen | Capture |
| --- | --- |
| Welcome | [Welcome](bw49-1-website-first-brand-creation/01-welcome.png) |
| Website submission | [Website entry](bw49-1-website-first-brand-creation/02-website-entry.png) |
| Active research | [Research progress](bw49-1-website-first-brand-creation/03-researching.png) |
| Discovered company | [Company overview](bw49-1-website-first-brand-creation/04-discovered-brand.png) |
| Logo review | [Logo candidate](bw49-1-website-first-brand-creation/05-logo-candidate.png) |
| First brand summary | [Get to Know Your Brand](bw49-1-website-first-brand-creation/06-brand-knowledge.png) |
| Insight and source review | [Review cards](bw49-1-website-first-brand-creation/07-review-cards.png) |
| Optional questions | [Optional question](bw49-1-website-first-brand-creation/08-optional-question.png) |
| Brand DNA | [DNA handoff](bw49-1-website-first-brand-creation/09-dna-handoff.png) |
| Avatar | [Avatar handoff](bw49-1-website-first-brand-creation/10-avatar-handoff.png) |
| Returning Brand | [Returning Brand](bw49-1-website-first-brand-creation/11-returning-brand.png) |
| German mobile | [German mobile at 320px](bw49-1-website-first-brand-creation/12-german-mobile.png) |
| Dark Mode | [Dark Mode](bw49-1-website-first-brand-creation/13-dark-mode.png) |

Run `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-bw49-1-brand-creation-browser.js` to reproduce the screenshots. Set `BW49_SCREENSHOTS` to override the default output directory.

## Known limits and future work

- The current research response is delivered as one request. Active status covers public retrieval and preparation, with detailed coverage available on completion. Readable public HTML and verified image types determine which findings and logo candidates can appear.
- Each run proposes at most one validated logo through the existing ranking. A changed or unavailable candidate can be retried or replaced through another explicit action.
- Persistence retains the latest bounded result for a Brand. Browser-only field edits, optional answers, and DNA and Avatar drafts use the established session behavior.
- The checks use controlled evidence and provider fixtures. Live website and provider quality remain unmeasured.
- BW-49.2 can take the approved DNA revision and propose changes to values, tone, messaging, communications and content guidelines. It should show present values, candidate values, rationale and evidence per field, then use the existing eligibility planner, signed review and authoritative readback on an explicit selection.
- BW-48 can use the approved Avatar, DNA, eligible Brand Profile evidence and governed Learnings in an authorized Brand and Workspace conversation. Campaign feedback should bind its inputs to the selected authorized Canvas snapshot and keep any later mutations in the existing proposal and confirmation workflow.

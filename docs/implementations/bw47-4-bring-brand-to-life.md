# BW-47.4 Bring Your Brand to Life

## Architecture audit

Audited `main` at `11da051`, the merge of PR #870, before editing application code. The BW-47.2 and BW-47.3 implementation notes describe the supported pre-existing Journey and its protected writes.

| Surface | Existing behavior and boundary |
| --- | --- |
| Entry and navigation | `app.js` resolves the authorized Brand, mounts `brand-profile-setup.js`, and supplies optional `initialSection` and `initialBuilder` routes. The controller owns `BUILDER`, legacy `SECTIONS`, section changes and focus. Direct entries from Home and other product surfaces use existing section names. Advanced options retains the originating route. |
| DOM and events | The host uses `brand-workspace-detail-content` and `brand-workspace-detail-close`. Chapter and section buttons use `data-profile-key` and `aria-current`. The controller rebuilds its view, restores keyed focus and `data-disclosure`, and focuses `data-section-title` on navigation. Existing field anchors, sidebar destinations, file input and `brand-suggestion-review-title` are integration and test hooks. |
| Progress | The Journey measures saved coverage of a five-field starter set plus optional guided values, current proposals and matching accepted evidence. The Full Brand Profile ring independently counts seven completed per-section checklists. Those checklists include name and website, dual approved archetypes, audience/persona detail, six voice fields, offers and proof, official logo with colors and typography, and a saved approved avatar. Home uses section readiness to choose contextual onboarding. |
| Evidence and persistence | `brand-enrichment-contract.js` resolves typed canonical values and matching accepted field evidence. Pending, invalid and stale proposals have separate review states. `brand-write-contract.js` builds revision-bound commands, applies the established preview/confirmation path and submits writes. The profile verifies authoritative readback. The live `state.core` is an edit buffer and `state.brand.brand_core` is the source of saved values. |
| Brand DNA | `requestDna`, `generateDna` and `acceptDna` handle preflight, explicit generation, an in-memory draft and the `accept_dna` write. The handler resolves authorized saved data for a Brand request. Accepting DNA preserves any existing avatar and unknown DNA fields. |
| Founder Story | The preflight and accepted context adapters live in `brand-dna-generation-preflight.js` and the knowledge module dependency and identity APIs. Duplicate or incomplete facts, and facts still awaiting acceptance, do not count as usable accepted context. Existing review/import, manual editing and explicit Continue anyway remain available. |
| Brand Avatar | `generateAvatar` uses authorized saved DNA and optional direction. The handler requires an approved strategy with a primary archetype, generates one image and uses existing image storage and response validation. `acceptAvatar` uses `accept_avatar` with the protected writer and readback. Existing accepted-avatar rendering also requires both approval flags and a supported URL. |
| Brand Assets | Official logo metadata belongs to the Brand and the dedicated logo endpoint. `FunklixBrandLogo` renders the authoritative image with an initials fallback. Colors, typography and references live in `brand_core.brandAssets`. The guided field editor and dedicated Brand Assets section already share typed editing, protected writes, upload validation and authoritative readback. |
| Canvas and AI Brain | Canonical Brand writes and Campaign Canvas snapshots have separate entry points. The Campaign Sync view and explicit snapshot update remain available. Home displays the approved Avatar and contextual messages. Its AI Brain handoff and Canvas AI review are independent workflows. The profile has no authorized Avatar persona conversation or Avatar review handoff to reuse. |
| Authorization | The controller captures account, workspace, Brand and catalog generation, and requires the canonical edit capability with owner/admin/editor role. Generation routes resolve server-side Brand or Board access. Protected writes enforce workspace, field ownership, revision, approval and review requirements. Viewers can inspect saved data. |
| Regression risks | Keep direct links and DOM keys stable, use canonical state for progress and approved summaries, preserve pending drafts and manual edits across chapters, and keep navigation free of inference. Verify logo reload and Brand switching, preflight, replacing approved DNA without losing the Avatar, stale and failed writes, keyboard focus, reflow, localization and independent Campaign snapshots. |

### Archetype values

`api/discover-brand-dna.js` asks the model for independent 0–100 confidence estimates. Normalization rounds and clamps these values. There is no calibration or normalization across archetypes. The Journey uses primary and secondary roles and preserves the underlying values for compatibility with the existing generation, comparison and storage contracts.

## Journey and Full Brand Profile

1. **Discover** retains website research, source coverage, Founder/About discovery and manual continuation.
2. **Foundation** retains description, value proposition, mission, vision and values.
3. **Audience & Offers** retains Personas and links to the specialized audience and offer editors.
4. **Voice & Messaging** retains the six voice and messaging fields.
5. **Brand Identity** previews official logos, saved color values, typography and visual references. The logo disclosure uses the existing file picker, validator, upload, replacement and removal paths. Color, type and reference edits use the guided Brand Assets field and the existing review and save actions. The specialized Brand Assets editor remains available.
6. **Brand DNA** presents the primary and secondary archetypes, their general meanings and the brand-specific reasoning, recommendations, signals and alternatives. The reflection disclosure lets editors consider and revise the current draft before approval. The Founder Story editor and preflight are available in the chapter.
7. **Brand Avatar** explains the approved DNA prerequisite, accepts optional direction and reveals the generated draft. A saved avatar remains visible during replacement review. An image failure exposes a retry action. New portraits use the current approved DNA.
8. **Review & Continue** summarizes the six build chapters, including saved visual assets and approved DNA and Avatar. It retains profile suggestions, review history, source details and return actions.

Every chapter is directly selectable. Back and Continue follow the chapter order. Existing section routes and the Full Brand Profile disclosure remain available. Navigation uses the current session state and sends zero inference requests.

## What progress measures

| Dimension | Evidence |
| --- | --- |
| Coverage | The Journey and Full Brand Profile display the same five starter fields and the same count of saved canonical values. Foundation contributes description and value proposition, Audience contributes Personas, and Voice contributes tone of voice and key messages. Optional information can appear as saved without changing that measure. |
| Confirmation | A saved field is user-confirmed when the accepted evidence matches its current canonical value. Otherwise its confirmation remains unknown. DNA uses its explicit approval flag. Avatar uses the existing DNA and Avatar approval flags and the supported saved image reference. |
| Chapters | A strategy chapter can be complete when its starter fields are confirmed. Saved and in-progress states reflect available content. Identity is optional and recognizes the official logo and visual fields. DNA and Avatar use their generation, approval and dependency states. |
| Attention | Current drafts, stale and invalid proposals, conflicts, the Avatar prerequisite and image failures appear in the relevant chapters or Review. An approval remains visible if the approved image cannot be loaded. |

The legacy aggregate completion ring is removed. Full Brand Profile section indicators use the shared Journey interpretation with scope-specific indicators for Overview, Audience and Offers & Proof. Home still uses its existing detailed onboarding checklist to select a suggested destination. The Journey stores no progress data and assigns no quality score.

## Approvals and persistence

The existing generation endpoints and server authorization resolve the active Brand. The browser uses the existing Founder Story preflight and only submits optional avatar direction on explicit generation. A generated result remains a revision-bound draft in the existing in-memory account, Workspace and Brand cache. A revision conflict retains the draft for inspection and requires a fresh result before approval.

Approval uses the established specialized protected write operation and authoritative readback. The controller keeps approval changes out of the manual edit buffer while the write is in flight. Accepting new DNA preserves the canonical Avatar, including unknown metadata. Replacing an approved Avatar uses the existing protected review when required. All Brand Assets use established canonical storage, and Campaign snapshots and Brand Learnings retain their existing paths.

## Accessibility and localization

The ordered chapter navigator keeps named destinations and announces the current step. Its grid adapts from eight columns to four or two columns. The Journey uses visibly labeled states, native disclosures, labeled progress, a polite status region and focus restoration through chapter navigation and approval. The Avatar reveal follows reduced-motion preferences. Swatches have readable color labels in both themes and forced colors. New interface strings and archetype explanations are available in English and German. Saved brand content and generated descriptions appear in the language in which they were provided.

## Application screenshots

The BW-47 browser suite captures the actual application with fictional Northstar Toolworks data, production request handlers and fixture-backed model, image and storage responses. The screenshots verify presentation and workflow. Live model output quality was outside the test.

| Screen | Capture |
| --- | --- |
| Eight-chapter overview | [Journey overview](bw47-4-bring-brand-to-life/01-journey-overview.png) |
| Brand Identity with saved assets | [Saved visual assets](bw47-4-bring-brand-to-life/02-brand-identity-saved.png) |
| Brand Identity empty | [Empty visual assets](bw47-4-bring-brand-to-life/03-brand-identity-empty.png) |
| Brand DNA before generation | [Discover Brand DNA](bw47-4-bring-brand-to-life/04-brand-dna-start.png) |
| Brand DNA draft and archetypes | [DNA draft](bw47-4-bring-brand-to-life/05-brand-dna-draft.png) |
| Approved Brand DNA | [Approved DNA](bw47-4-bring-brand-to-life/06-brand-dna-approved.png) |
| Avatar creation | [Create an Avatar](bw47-4-bring-brand-to-life/07-brand-avatar-create.png) |
| Generated Avatar draft | [Avatar draft](bw47-4-bring-brand-to-life/08-brand-avatar-draft.png) |
| Approved Avatar | [Approved Avatar](bw47-4-bring-brand-to-life/09-brand-avatar-approved.png) |
| Final Review | [Review with DNA and Avatar](bw47-4-bring-brand-to-life/10-journey-review.png) |
| German mobile | [German mobile](bw47-4-bring-brand-to-life/11-german-mobile.png) |
| Dark Mode | [Dark Mode](bw47-4-bring-brand-to-life/12-dark-mode.png) |

Run `node scripts/check-bw47-2-guided-brand-builder-browser.js` to regenerate the captures. Runtime Boot Safety exports them for each PostgreSQL version.

## Verification coverage

The expanded BW-47 browser suite exercises all eight chapters, direct legacy routes, shared empty, partial and full coverage, saved fields with unknown confirmation, matching evidence, stale drafts and conflicts. It verifies protected logo upload and field edits, Founder Story preflight, failure and retry of both generation workflows, explicit approval, Avatar preservation during DNA approval, image recovery, reload, Brand switching and viewer authorization. It checks 320px reflow, native Chromium 200% zoom, English and German, both themes, keyboard focus, reduced motion and forced colors. Existing BW-36, BW-40, BW-42, BW-43, BW-46 and BW-47 checks remain part of Runtime Boot Safety.

## Known limits and future Avatar work

A saved Avatar can be retained through subsequent DNA changes. Existing records do not identify an exact DNA revision per image. New generation uses the current approved DNA. Visual references appear as saved labels or HTTPS links. A current canonical image can still fail to load because of its origin or availability, with retry and replacement available through the existing paths.

Future conversational features can scope a Brand Avatar to the authorized Brand and Workspace, use explicitly approved DNA and eligible Brand Profile evidence, and retrieve Brand Learnings through their existing approval and access rules. Future Canvas reviews should bind that context to the authorized Campaign snapshot and follow the existing review and write safeguards. Home currently displays the approved avatar with its existing contextual messages.

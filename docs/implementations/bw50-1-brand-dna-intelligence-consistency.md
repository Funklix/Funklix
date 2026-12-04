# BW-50.1 Brand DNA intelligence and consistency

## Architecture audit

The base was `main` at `46c943ea2dcf3069b80ac71e3beab6406d2d428b`, the merge of PR #876. Brand Creation and the reusable Brand Profile already share `brand-profile-setup.js`, its styles, and the English and German dictionaries in `language.js`. The Home and sidebar entry points in `app.js` already resolve a Brand through the authorized Workspace catalog. They hand off to the existing Profile session and renderer. [BW-49.3 design and implementation](bw49-3-brand-creation-experience-redesign.md) · [BW-49.4 discovery and protected reviews](bw49-4-brand-creation-discoverability-reviews.md)

| Area | Behavior at the base revision |
| --- | --- |
| DNA generation and approval | `api/discover-brand-dna.js` resolves canonical Brand context for Profile requests. Generation returns a draft. The Profile promotes it through `accept_dna`, a protected canonical write and authoritative readback. The approved record lives at `brand_core.brandDNA` with `userApproved === true`. It can include primary and secondary archetypes, confidence, reasoning, alternatives, voice and visual recommendations, five signal arrays, legacy metadata and the nested Avatar. |
| General enrichment | `api/_brand-enrichment.js` already assembles authorized context, includes serialized accepted Founder Story, and gates its normalized DNA projection on approval. The normalized projection exposes archetypes, confidence, reasoning and signals. It omits recommended voice and visual direction. General enrichment can reuse short citations from accepted records whose field values still match the Profile. |
| Field shapes and adoption | `brand-enrichment-contract.js` owns typed values, field eligibility and adoption. Values is a text knowledge module. Tone, messages and guidelines are string arrays. Communication rules use `dos` and `donts`, and voice examples use `good` and `avoid`. Acceptances are stored in `_profileEvidence` with the canonical change. The SQL writer retains complete protected write history. |
| Provider and quality | The enrichment endpoint already reauthorizes before and after inference, validates OpenAI structured output, checks source excerpts and enforces field semantics. BW-47.5 added field-specific checks and a bounded repair path for selected single-field requests. |
| AI Brain advice | `_ai-brain-personality.js` gates archetypes and recommended voice on approval and uses the separately authorized canonical Brand when available. The broader advice payload used `publicCore` and still included raw unapproved `brandDNA` from the canonical Brand or Board snapshot. The prompt's approval instruction did not prevent that material from reaching the provider. |
| Other consumers | The shared `_brand-brain-context.js` is a general-purpose projector and assumes callers define their trust boundary. Existing campaign and Avatar generation also use that projector with their own context rules. A Campaign Brand Snapshot is preserved in the Board independently of the current Profile. |
| Learnings | AI Brain reads approved Brand Learnings only through its independently authorized Brand scope and active application identity. Board-only access cannot enumerate the Brand's Learnings. The existing query filters on `status='approved'` and revalidates the included records around inference. |
| Confirmation | BW-49.4 already renders typed comparison and confirmation dialogs. `brand-write-contract.js` binds preview to the submitted changes. The server signs the actor, Brand, command and expiry and runs the canonical SQL writer with the expected revision and field values. |

## Review workflow

Brand Creation and Brand Profile both show **Put your Brand DNA to work ✨** when the saved DNA is approved and the user may edit the canonical Brand. **Review brand consistency ✨** requests analysis explicitly. Users can cancel generation or continue to the Avatar phase. The regular Profile and Creation share the same review state and actions within the active session.

The review shows saved values, eligible suggestions, concise reasoning, limitations and expandable citations. Aligned choices remain visible without an adoption control. Each suggestion can be edited with the existing typed editor, accepted individually, kept as-is or deferred. Keeping a value or deferring updates only the current review. Multi-select opens a single confirmation for the eligible set, with the reason for each excluded selection. An all-ineligible selection disables confirmation. A successful write displays the value returned by the saved Brand readback. The card layout stacks on narrow screens, uses the theme tokens, supports keyboard selection and native disclosures, and reuses the established focus behavior in the protected dialog.

| Finding | Meaning |
| --- | --- |
| Already aligned | The saved value demonstrably fits the approved DNA. |
| Potential tension | The saved choice may benefit from reconsideration, with a specific replacement to review. |
| Opportunity | An addition or refinement can make a supported communication choice more useful. |
| Needs more information | Available evidence or semantic checks do not support a proposal. |
| No improvement needed | The saved choice is suitable, and the review identified no defensible change. |

## Analysis contract and grounding

`POST /api/enrich-brand-profile` accepts `action: "draft"`, `intent: "dna_consistency"`, a Brand ID, a Workspace ID, the canonical revision and `language` (`en` or `de`). The intent accepts exactly those request properties. The existing route verifies the signed session, resolves an active identity and accepted Workspace membership, and independently checks canonical Brand edit access, Workspace association and revision. It repeats authorization after inference and rejects a different identity or changed analysis context. Website discovery, caller-supplied evidence and Board-only access are outside the intent.

The request reuses the configured `gpt-4.1-mini` provider, structured completion, timeout, cancellation and safe error mapping. The dedicated intent makes one provider request with `store: false` and a closed schema. Profile sources include current values and saved positioning, audience, value proposition, offers, mission, vision and accepted Founder Story where available. Approved DNA sources include archetypes, reasoning, communication and visual recommendations, and supported signals. The source projection strips Avatar material and unrelated legacy data while preserving the original canonical object. Brand Learnings are omitted from this release's review input. The existing governed Learnings availability in AI Brain is unchanged.

| Target | Required field behavior |
| --- | --- |
| Values | Express decision-making principles. The semantic checks withhold missions, product descriptions and generic value labels. |
| Tone of Voice | Explain how the Brand speaks in practice. Fit the saved communication context and avoid taking archetype labels as sufficient evidence. |
| Key Messages | Connect differentiated messages to actual audience needs and customer value. Avoid unsupported performance or positioning claims. |
| Content Guidelines | Provide concrete editorial instructions writers can follow. |
| Communication Do's and Don'ts | Preserve the typed structure and distinguish things to do from things to avoid. |
| Brand Voice Examples | Preserve the typed `good` and `avoid` examples. Use plausible sample copy and avoid invented testimonials and claims. |

The response returns the existing enrichment version, intent, Brand and Workspace IDs, revision, language, a DNA fingerprint and six requested findings keyed by field. Findings include the current value, category, explanation, optional limitation, checked citations and the typed proposal when eligible. Each eligible proposal uses a verbatim excerpt from a substantive approved DNA signal or trait and a separate authorized saved Profile excerpt. Aligned, no-improvement and potential-tension findings also cite the assessed value. The server withholds unchanged, unsupported, malformed and semantically unsuitable proposed values. Existing quality checks use conservative patterns and terminology, and exact citation matching verifies quoted text. Assessing the model's interpretation and relevance still requires human judgment.

## Proposal lifecycle and canonical writes

A review lives in memory under the active account, session generation, Workspace and Brand. Scope changes invalidate the old request and prevent response reconciliation. The server computes SHA-256 over the bounded approved DNA projection in a stable field order. The response and accepted evidence carry that fingerprint. The client also binds drafts to the exact canonical revision and core used for the request. Stale reviews remain readable while fresh authorization and analysis are required for new adoptions. This includes any further suggestions after an accepted write changes the Brand revision.

Adoption uses the existing eligibility planner, typed field editor, in-app confirmation and protected write contract. The server checks newly accepted DNA evidence against the approved DNA fingerprint before signing a preview and requires a valid token even when the fields and evidence are only additions. The existing SQL writer enforces Workspace and Brand permissions, expected revision, exact field expectations and replay safety. After a successful commit, the client verifies the authoritative response with a fresh Brand read before reconciling into the Profile. No migration or deployment order change is required.

Accepted evidence uses `approved_brand_dna` provenance with checked DNA and Profile citations and no website URL. Recent earlier acceptances remain attached where applicable and the protected history retains earlier versions. A provenance record describes derivation and the user's decision. It does not assert third-party verification. Review decisions that keep or defer a value stay with the session and leave canonical records untouched.

## Compatibility

AI Brain advice now removes unapproved nested DNA from both canonical and snapshot context sent to the provider. Approved content uses the bounded projection and the existing advisor personality resolver. Profile voice and messaging changes become visible through authorized canonical reads. Other AI consumers still use their existing context boundaries.

The review never writes DNA, Avatar, Brand Assets, Founder Story, Learnings or a Board. The approved Avatar survives both analysis and adoption. Later work can track which approved DNA fingerprint informed an Avatar and let users choose if and when to regenerate it. Avatar conversations can consume the approved projection and current authorized Brand Profile. Campaign Canvas can eventually offer explicit brand-alignment reviews while preserving its historical snapshot and sync rules.

## Verification

- `npm run check:bw50.1` exercises real request handlers with signed sessions and fictional provider responses in English and German. It covers authorization, changed DNA and fields, unsupported citations, quality withholding, cancellation, stale scope, protected review and exact mutation replay.
- `CHROMIUM_PATH=/usr/bin/chromium npm run check:bw50.1:browser` uses real application rendering and fictional Brand data. It covers both entry points, 320 px reflow, native Chromium 200% zoom, German dark mode, forced colors, reduced motion, draft edits, keep/defer, mixed eligibility, keyboard activation, preview cancellation, signed commit and readback.
- `npm run check:bw36.23ar3:postgres` runs the focused DNA review and protected-write fixture as a restricted runtime account against real PostgreSQL. It verifies signed adoption, fingerprints, revisions, accepted evidence, exact replay and snapshot isolation. Runtime Boot Safety runs this check on 17.6 and 18.4.
- Relevant BW-36, BW-46, BW-47 and BW-49 regressions run through Runtime Boot Safety. Home's first-screen geometry stays covered by the existing BW-36 checks.
- BW-37.1B previously expected unapproved DNA in the raw advice payload. Its assertion now checks exact permitted canonical and snapshot context and confirms that neither unapproved record reaches the provider. Its authorization, workload budgeting, Learnings and Canvas checks still run.

The focused checks and restricted-runtime write fixture passed locally on PostgreSQL 17.6 and 18.4. The predecessor's Runtime Boot Safety run passed on the base commit. [Base run](https://github.com/Funklix/Funklix/actions/runs/47341594371)

### Live evaluation

Use `npm run check:bw50.1 -- --live en workshop` or `npm run check:bw50.1 -- --live de cooperative` with the existing `OPENAI_API_KEY` to run a single live request. Both languages support the fictional repair workshop and the member-owned grocery cooperative. The cooperative has an established sourcing rule and limited audience and positioning detail, so it tests preservation and restraint. Review the output for brand specificity, use of approved DNA, strategic usefulness, evidence quality, field semantics, language, cross-field consistency, repetition, preservation of strong saved values and restraint with missing evidence. The deterministic and browser suites use fictional provider output. Live model quality is unverified because the task environment did not expose a configured provider key.

### Browser evidence

All captures use the application in Chromium with the fictional Northstar Toolworks Profile and controlled provider responses.

| View | Screenshot |
| --- | --- |
| Approved DNA with review entry | [Review entry](bw50-1-brand-dna-intelligence-consistency/01-approved-dna-entry.png) |
| Summary and existing aligned Key Messages | [Summary and alignment](bw50-1-brand-dna-intelligence-consistency/02-summary-and-alignment.png) |
| Tone recommendation with expanded DNA and Profile citations | [Tone and evidence](bw50-1-brand-dna-intelligence-consistency/03-tone-and-evidence.png) |
| Values proposal | [Values](bw50-1-brand-dna-intelligence-consistency/04-values.png) |
| Multi-field selection | [Batch selection](bw50-1-brand-dna-intelligence-consistency/05-bulk-selection.png) |
| Protected confirmation | [Confirmation](bw50-1-brand-dna-intelligence-consistency/06-protected-approval.png) |
| Saved Values confirmed by canonical readback | [Canonical readback](bw50-1-brand-dna-intelligence-consistency/07-canonical-readback.png) |
| German at 320 px in dark mode | [German mobile dark](bw50-1-brand-dna-intelligence-consistency/08-german-mobile-dark.png) |

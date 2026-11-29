# BW-47.5 Brand AI Quality & Reliability

## Architecture audit

Audited merged `main` at `1489cec` (PR #871) before editing application code.

| Stage | Behavior on the audited base |
| --- | --- |
| Action and scope | Guided field, chapter and Discover actions in `brand-profile-setup.js` call the same controller. Assisted answers use the field key. Guided requests send section, target fields and the improvement intent where applicable. Legacy requests remain supported. `brand-enrichment-contract.js` defines the typed fields and owners. |
| Authorization | `api/enrich-brand-profile.js` validates the session, canonical edit capability, Brand and Workspace match, active identity and accepted membership, and revision. It reauthorizes after inference and before exposing error evidence. The route uses the maintenance wrapper and supplies `X-Request-ID`. |
| Context | `api/_brand-enrichment.js` projects saved context through `api/_brand-brain-context.js`, passes only accepted Founder Story and approved DNA, and includes explicit answers and short accepted citations whose value still matches canonical data. Local drafts are excluded. |
| Website evidence | `api/_brand-domain-research.js` uses bounded public retrieval, origin and robots policy, sitemap/link discovery and the HTML projection from `api/_html-text-extractor.js`. Selected excerpts and a coverage ledger are separate from the saved Brand. Legacy `api/analyze-brand-domain.js` also uses this research and `api/_brand-logo.js`. |
| Inference | There is no separate provider adapter for enrichment. `api/_brand-enrichment.js` builds the OpenAI Chat Completions request directly using the per-field prompts in `api/_brand-enrichment-quality.js` and strict typed response schema in `api/_brand-enrichment-schema.js`. One 30-second provider deadline follows any website research. Request closure cancels inference. |
| Parsing and quality | The handler distinguishes transport, provider-envelope, finish reason, JSON and shape errors. It checks source IDs and exact excerpt occurrence and assigns provenance server-side. Quality rules cover evident language mismatch, specific company attributes in Tone of Voice, advertising copy in Content Guidelines and some unsupported numeric claims. |
| Merge and display | The browser checks version, Brand and revision, merges by requested field in guided mode and snapshots request inputs per proposal. `brand-profile-setup.css` defines field and feedback presentation. `language.js` localizes outcomes and recovery. The cache is scoped by account, Workspace and Brand. |
| Protected acceptance | The shared enrichment plan/adoption checks typed eligibility and revision. `brand-write-contract.js` and the protected mutation endpoint handle preview, signed review token, explicit confirmation, commit and authoritative readback. DNA, Founder Story, Avatar, Learnings and Canvas snapshots use separate existing boundaries. |

### Established failure paths

- Values accepts any schema-valid string with sufficient evidence under the requested mode. A controlled response using the TLDR clipping paragraph and an exact citation returned `suggestion` with zero field issues on untouched `main`. The new fixture returns `quality_withheld` for that same paragraph.
- A null field record or an omitted target produces `no_value_generated`. The guided field card displays several other result types but skips that outcome. A generic footer and optional questions can be separated from the clicked field.
- Legacy enrichment protects all review items before regenerating. Guided requests have a separate path. Assisted refinement intentionally replaces the requested proposal on success, but the base merge also deletes edits for that field on a failed refinement outcome.
- HTTP errors are mapped and displayed at the profile level. The base successful-response check does not validate the shape of `fields` and `questions` before merge. Merge and render exceptions use generic feedback. The render exception changes state without necessarily painting the message.
- The API emits `DRAFT_READY` for any HTTP 200, including responses with no adoptable proposals. The last stage and field issues exist, but delivery and withholding are not distinguished.
- Stale revisions and revoked access are rejected server-side. Client context changes suppress late results so they cannot appear on another Brand. A single-flight controller prevents simultaneous requests in the same session.

Reviewed the BW-46 enrichment, evidence, response, browser and protected adoption checks, the BW-47.1 field-specification and R1 quality checks, the BW-47.2–47.4 Journey fixture, and the corresponding BW-47.1 and BW-47.4 implementation notes before changes.

## Field contracts and validation

The canonical shapes and the review workflow stay in `brand-enrichment-contract.js`. The endpoint uses the same field specifications for initial generation and repair. Deterministic checks focus on recognizable substitutions. A clear field-purpose mismatch is a quality outcome and the generated text is excluded from the proposal view.

| Field | Generation contract and quality checks |
| --- | --- |
| Brand Description | Explain what the company does, whom it serves and the problem it addresses. Flag generic filler and explicitly labeled strategy substitutions. |
| Value Proposition | Tie an audience need to a specific benefit and outcome. Flag generic filler and verbatim neighboring strategy where it adds no customer outcome. |
| Mission | State a present purpose and contribution. Flag straightforward feature lists and copied descriptions where there is no purpose signal. |
| Vision | Describe a desired future. Flag straightforward present-business descriptions and copied neighboring fields where there is no future direction. |
| Values | State how people should make decisions or act. Prefer a principle per line with a practical behavior or trade-off. The field stays a string, a single useful principle is sufficient, and existing saved text is unaffected. A clipping-platform description with an exact citation is withheld. |
| Personas | Name distinct audiences and explain situational needs and decision factors. Flag blank notes, catch-all segments and duplicate names. |
| Tone of Voice | Tie voice traits to writing choices. Flag all-generic traits and groups of company attributes masquerading as voice. |
| Key Messages | Create distinct takeaways for the intended audience. Flag duplicates, generic filler and lists of editorial instructions. |
| Content Guidelines | Supply instructions a writer can apply. Flag advertising claims and generic filler. |
| Keywords | Supply individual topic and search phrases. Flag malformed lists, duplicates and groups of unrelated multi-word phrases when checked citations offer a topical anchor. |
| Communication Guidelines | Explain behaviors to follow or avoid. Flag generic lists, product claims and clearly negative instructions in the positive list. |
| Voice Examples | Supply usable sample copy for a realistic interaction. Flag editorial commentary, duplicate good/avoid samples and testimonial-style quotations. |
| Brand Assets | Retain the existing typed projection of supported colors, typography and references. Logos, Founder Story, DNA and Avatar remain specialized workflows. |

EN and DE use structurally similar checks and localized prompts. Language mismatch is reported independently to avoid treating a wrong-language sentence as a certain semantic judgment. Supported proper names and technical expressions can remain in their original language. Checked exact citation occurrence establishes attribution. It cannot establish entailment or truth. Existing numeric claim checks and additional high-signal claims such as certification and market leadership are flagged when their wording is absent from the supplied sources. The model is instructed to omit invented evidence and customer claims. Review is essential even for passing results.

Values, Mission and Vision require a checked citation even when requested individually. Direct user answers, authorized canonical context and website evidence can supply that citation. Inferred strategy remains an AI interpretation. The proposal view labels it accordingly. Official public statements and missing information remain distinct, with source details exposing provenance. Saved Founder facts and approved DNA are available under existing controls. Claims of public provenance are assigned only where the checked source supports that provenance class. No additional retrieval boundary was added.

## Recovery and diagnostics

A single-field suggestion can trigger one extra model request when its typed, grounded result fails a new field-purpose rule. The route rechecks authorization and revision before repair. The repair uses a one-field schema, the same authorized sources and provider, and the original request's provider deadline and abort signal. It asks for a fresh correction without sending the rejected text back. Multi-field generation, missing evidence, provider failures, malformed responses and pre-existing quality flags alone do not trigger extra inference. If repair fails, the first quality outcome remains visible and the field can be retried explicitly. A cancelled request cannot deliver a proposal.

Events retain the existing request ID. `REQUEST_ACCEPTED`, `INFERENCE_STARTED`, `MODEL_RETURNED`, `RESPONSE_PARSED`, `VALIDATION_PASSED` or `VALIDATION_FAILED`, and `REPAIR_*` describe processing. `PROPOSAL_DELIVERED` and `PROPOSAL_WITHHELD` report counts after the final authorization check. `ERROR_RETURNED` carries a fixed failure category. The existing `DRAFT_READY` diagnostic remains available for response processing. Logs contain request IDs, known field keys, attempt numbers, fixed codes and counts. They exclude model text, prompts, source excerpts, credentials and Brand or user identifiers.

| Outcome | Experience |
| --- | --- |
| Loading | A scoped message appears beside the field action. Chapter-wide and website requests have their existing progress areas. |
| Usable suggestion | The relevant field displays the proposal and evidence. Acceptance still enters protected review. |
| Unchanged or no improvement | The field says the saved value can remain. |
| No value or no usable evidence | The field states the outcome and shows the missing-information question where available. |
| Quality withheld | The field explains the issue and offers retry or manual editing. Clearly wrong-field text is hidden from the proposal view. |
| Provider, timeout, malformed response or invalid field | Existing error explanations are surfaced near the requested field with recovery. HTTP response payloads are checked before merge. |
| Existing draft | Other fields can still be generated. The current proposal can be reviewed or explicitly refined. Failed refinement retains its text, edits and evidence. |
| Stale revision or authorization change | The server enforces the boundary and the client requires recovery through the existing reload or access flow. |
| Concurrent or abandoned request | One request per Profile session is active. Leaving invalidates the session and aborts active enrichment. Navigation within the Journey keeps results scoped to the requested field. |
| Rendering exception | A visible fallback offers to render the current state again without another provider request. |

## Website-first readiness

| Capability | Existing foundation | Follow-up boundary |
| --- | --- | --- |
| Website submission and ownership | Discover accepts a public site or manual brief. The saved website and research input are distinct. Access authorizes the Brand record. Reachability and a source on the submitted domain do not verify website ownership. | Capture source provenance and ownership status separately. Keep manual continuation for blocked and sparse sites. |
| Company discovery and name | Bounded HTML, metadata, sitemap and link extraction prepares candidate facts and a description with source IDs. The Brand already exists and its canonical name is separate from enrichment targets. | Derive reviewable name and description candidates before creating or editing the authoritative identity. Avoid treating page titles as verified names. |
| Source review and reuse | Coverage exposes processed, deferred and unavailable sources. Checked citations that still match accepted canonical fields are available on subsequent requests. The complete discovery ledger is request-local and pending session data is in memory. | Establish an authorized, revision-bound discovery record with retention, stale and refresh behavior before sharing a complete result across phases. |
| Logos | The specialized logo route ranks explicit schema and metadata candidates, validates byte format and size, and verifies the selected candidate before saving. An authorized upload and fallback initials are available. Guided text enrichment does not provide a logo candidate. | Integrate the existing preview and upload path explicitly in the guided flow. Expect gaps for script-rendered, SVG-only and weakly labeled assets. Use an uploaded or confirmed candidate as the authoritative logo. |
| Field-specific suggestions | Discover can generate a broad draft and each field or chapter can request targeted suggestions. Accepted evidence can be reused without recrawling on every action. | Reuse approved discovery context and ask follow-up questions only where facts or interpretations need confirmation. |
| Founder Story | About and founder pages can contribute research excerpts. Dedicated import lets the user review facts and approve a Founder Story. | Surface promising About links as candidates for the existing import and approval flow. |
| DNA and Avatar | Preflight uses authorized Profile and accepted Founder material. Approved DNA enables Avatar generation and both retain explicit approval. | Hand off confirmed identity and evidence through existing routes. Scope subsequent DNA implications and Avatar context to their own review boundary. |

The guided follow-up should use five phases. **Meet your brand** submits the website and reviews discovery, name, description and logo. **Get to know your brand** confirms key facts, interpretations and optional Founder context. **Discover its DNA** prepares and reviews DNA from approved inputs. **Bring it to life** generates and confirms the Avatar from approved DNA. **Create together** opens existing work surfaces with the chosen Brand and retains the explicit Campaign snapshot boundary. The detailed Profile remains available beneath the five phases.

## Verification

Run the deterministic suite with `node scripts/check-bw47-5-brand-ai-quality.js` and the browser suite with `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-bw47-5-brand-ai-browser.js`. The new suites run in Runtime Boot Safety for PostgreSQL 17.6 and 18.4. The deterministic suite covers all 12 requested fields in both languages, generic and wrong-field outputs, checked and missing evidence, unsupported facts, the TLDR Values failure, no improvement, repair bounds, cancellation, and revocation. The browser suite injects envelope, merge and render failures and verifies that an edited draft remains available. Existing BW-46 and BW-47 checks exercise protected writes, legacy readers, section generation, role boundaries, Brand switching, browser layout and independent Campaign snapshots. The two existing adoption fixtures now provide actionable Values text. Their adoption, eligibility, count and write assertions are unchanged.

For optional real inference, provide `OPENAI_API_KEY` through the environment and run `node scripts/check-bw47-5-brand-ai-quality.js --live en` or `node scripts/check-bw47-5-brand-ai-quality.js --live de`. Each invocation sends one ordinary draft request with a fictional closed fixture through the existing provider, deadline and parser. Review the emitted field rows for relevance, specificity, grounding, actionability, language quality, consistency, repetition and semantic validity. The credential was unavailable in this environment. The opt-in command stopped at its credential check and no live model results were obtained.

### Deterministic regression results

- The BW-47.5 API and Chromium checks passed in EN and DE. The browser checks covered actual field rendering, typed edits, field navigation, keyboard focus, concurrent actions, visible failure and retry. The mobile German capture uses Dark Mode.
- The applicable BW-46 research, evidence, protected adoption, response reliability and browser checks passed. BW-47.1 and BW-47.1 R1 passed on the API and in Chromium. BW-47.2–47.4 passed with the eight chapters, existing Founder, DNA and Avatar flows, viewer and stale-revision boundaries, Brand switching, 320px reflow, native 200% zoom and independent Campaign snapshots.
- The Runtime Boot Safety matrix exercises PostgreSQL 17.6 and 18.4 through the existing workflow. The local PostgreSQL checks use disposable servers and fixture credentials. GitHub records matrix jobs and screenshot artifacts on [PR #872](https://github.com/Funklix/Funklix/pull/872/checks).
- On system Chromium 151, the BW-43 expanded Journey source reflow assertion at `scripts/check-bw43-insights-browser.js:135` also fails on untouched `1489cec`. The separate native 200% zoom check passed on both checkouts. Local BW-42 and BW-44 screenshot setup hit workspace disk capacity during one replay. Both passed after scratch capacity was restored.

### Browser captures

The captures show the running application and production enrichment handler with fixture responses. They illustrate the interaction and states.

| State | Capture |
| --- | --- |
| Valid Values proposal | [Valid Values](bw47-5-brand-ai-quality/01-valid-values.png) |
| Semantically invalid Values withheld | [Withheld](bw47-5-brand-ai-quality/02-withheld.png) · [German dark mobile](bw47-5-brand-ai-quality/02-withheld-de-dark-mobile.png) |
| No supported improvement | [Keep saved value](bw47-5-brand-ai-quality/03-keep-saved.png) |
| Provider error with retry | [Provider error](bw47-5-brand-ai-quality/04-provider-error.png) |
| Draft edits retained after failed refinement | [Preserved draft](bw47-5-brand-ai-quality/05-retained-draft.png) |

## Known limits

The semantic rules flag recognizable patterns and can miss a polished but irrelevant response or flag unusual valid phrasing. Exact excerpt matching does not independently verify a claim, an official mission or a genuine website owner. Context can be partial for websites that limit public retrieval or render relevant material only in JavaScript. Evidence remains attached to accepted fields, so a complete reusable discovery record is still a follow-up. Real model quality and deployment latency remain unmeasured.

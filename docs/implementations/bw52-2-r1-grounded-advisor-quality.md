# BW-52.2 R1 Grounded Brand Advisor quality

## Acceptance failures and pipeline audit

Baseline `87bfd5e3dcc4994a753a79d22ab85b9650dd4c2f` is the main-branch merge of BW-52.2. The production transcript in the task reported these failures.

| Turn | Reported production behavior | Defect |
| --- | --- | --- |
| Review the current campaign | Claimed multiple posts and emails lacked CTAs, without naming or quoting any. | A coarse structural signal was promoted to a campaign diagnosis. |
| Rewrite the main social headline and caption | Used generic lines including “Capture Every Epic Moment” and “Elevate your streaming game”. | The copy showed little evidence of a Brand-specific audience, style or idea. |
| Make it bolder without exaggerating | Used “Never Miss a Beat” and implied effortless highlight capture. | The revision increased the promise without establishing product capability. |

The supplied transcript excerpts are the production baseline evidence. The task environment had neither the original authorized TLDR Canvas and Profile nor a budget-authorized live evaluation credential. The three-turn regression uses the exact questions with an explicitly fictional stand-in. Its invented product facts must never be treated as TLDR facts.

- **Advice and evidence.** `api/ai-brain/advice.js` already requested exact evidence, distinctions between fact and hypothesis, and counterexamples. `_ai-brain-evidence.js` already indexed bounded excerpts and kept the supplied working fields. The legacy `missing_cta` diagnostic counted landing CTA and social preview, while missing explicit top-level and social CTA fields and actions embedded in free text. Preview presence did not establish an action. General Advice checked language and resolved exact authorized node labels, but neither guaranteed that a claim cited a real field nor checked the quote against it. Only the dedicated Social CTA mode validated findings.
- **Persistence and references.** `_ai-brain-canvas-context.js` already retained supplied titles, status, content, captions, previews and nested CTAs. A node reference established that an ID and type matched the authorized Board, not that the current text matched persisted text. The existing scoped loader verified native goal values only. Browser projections can omit or truncate fields.
- **Brand and claims.** `_ai-brain-personality.js` already included active voice examples, explicit guidance, tone and approved DNA. `_approved-brand-dna.js` requires `userApproved: true` for generated DNA and removes enrichment decision metadata. Voice examples already reached the model and the prompt already prohibited invented capabilities. The gap was applying those examples to concrete creative decisions and validating the output. `_brand-brain-context.js` has offer fallbacks useful for other workflows. A positioning fallback cannot establish that a specific product operation exists. Its accepted strategic module lifecycle gate was reusable for literal confirmed facts.
- **History and Learnings.** `_ai-brain-conversation.js` bounded and validated history, but its missing-reference check missed the provided “I like the direction, but …” revision form. `_ai-brain-learning-context.js` already independently authorized the Brand, ranked approved Learnings, enforced the input budget and revalidated before and after the provider request. Learnings and history supply relevant observations and referents. They do not prove product features.
- **Provider.** Advice used a single OpenAI Responses request, defaulting to `gpt-4o-mini`. General replies came back as unrestricted text. The production excerpts cannot establish which inputs the model used, whether all canonical data was available on those requests, or whether the model obeyed some instructions while ignoring others. The code review establishes what the baseline allowed through.

## Grounded campaign diagnosis

Recognizable requests about existing campaign messaging use a compact diagnosis contract inside the existing handler. The provider receives the original authorized context, existing evidence index, and bounded copy evidence for its indexed nodes. CTA evidence includes structured fields plus common explicit EN/DE action cues in body text, caption, preview and landing copy. The scan reviews complete supplied fields, including actions beyond the start of an excerpt. Signals are leads and counterexamples. A field without a recognized cue establishes no absence. Workflow status remains separate from persistence. A field is marked saved only when its supplied value matches the authorized saved node and type at the verified Board revision. Changed or new values are working, and requests without the revision are unverified.

The model is asked for one specific weakness, one first edit and a likely audience effect as a hypothesis. The server verifies cited node IDs, known field paths and exact snippets from supplied text. Patterns require copy evidence from distinct affected nodes. CTA findings must account for an available positive cue and for cues on affected assets. A narrow check rejects common blanket CTA-absence assertions. The transcript gets a short evidence list. Saved node labels use the existing revision-bound navigation. Unsaved nodes can contribute quoted working evidence without acquiring navigable saved references. Invalid evidence produces a localized request for the specific asset and campaign goal. The dedicated Social CTA focus keeps its existing richer contract.

## Customer-facing copy and conversation

The scoped copy instruction resolves the active asset and applies saved campaign constraints, then uses concrete patterns from positive and negative Brand Voice examples, positioning, messaging pillars and communication guidance. It asks for an audience-specific scene, tension or choice. Revisions retain the useful creative premise and strengthen the hook through a different image, contrast or point of view. A verbatim or punctuation-only recycle can fall back to a second draft. Ordinal references and the latest explicit restraint stay in the bounded conversation context. The transcript uses natural copy, with an optional short rationale after it. The existing rationale boundary keeps that explanation out of the selected Canvas copy.

The claim check separates these uses of authorized context.

| Evidence or output | Rule |
| --- | --- |
| Literal offer or confirmed module fact | Factual wording can pass when the draft uses the complete source statement, including its qualifiers. Module facts reuse the accepted lifecycle gate. |
| Positioning, pillars and Brand Voice examples | Guide an idea or style. They cannot substantiate functionality, measurable results or guarantees. |
| Creative opinions and audience situations | Can carry the idea, subject to a check for implied promises in the proposed copy. |
| Benefits needing qualification and capability claims | The model lists the exact factual statement and its source. Bounded EN/DE wording cues catch some unlisted risks, including automation, speed, measurable effects and universal outcomes. |
| Absolutes and restraint | Wording cues require attention in context. A literal approved fact can substantiate a flagged expression where applicable. When the user explicitly requests restraint, absolute outcome promises are excluded and the revision should draw energy from the audience situation. |

Recovery uses a claim-free alternative returned in the same response, if it passes the same wording checks and does not repeat a rejected claim. Otherwise the advisor asks for confirmation of the missing claim. It never rewrites an unsupported promise into a different purported feature on the server. No schema, write, permission, save, publishing or proposal path is added.

## Three-turn comparison

The left column summarizes the reported production failure. The right column is a handwritten sample used in the fictional regression. It demonstrates the intended output and response validation. No provider generated it.

| Turn | Reported production | Fictional target used in tests |
| --- | --- | --- |
| 1 | Unnamed posts and emails supposedly lacked CTAs. | “Lead with chat’s reaction in the main post. Its opening could fit any weekly recap.” Quotes the draft caption, “Here is what happened on stream this week.” Also quotes the email counterexample, “Reply with your pick for the next recap.” |
| 2 | Generic superlatives and upgrade language. | “You remember the play. Chat remembers the reaction.” Caption asks streamers what makes their recap, the play or what chat did right after. The rationale points to that contrast. |
| 3 | More intensity and an unsupported effortless-capture claim. | “You won the round. Chat clipped the silence.” Caption contrasts a clean play with the chaotic pause afterward and asks which belongs in the recap. The action belongs to the audience scene and implies no capture capability on the fictional product's part. |

The SQL-backed suite also covers a fictional operations workshop and a fictional community art studio. The workshop uses named decisions and handoff ownership. The German studio draft uses a low-pressure invitation that makes room for an unfinished attempt. Tests check the different authorized inputs and the handling of editorial samples. They cannot establish that a real model consistently produces that distinction.

## Evaluation, costs and limits

- `npm run check:bw52.2:r1` checks the real Advice handler against disposable SQL, with approved and pending learning fixtures, exact evidence, multiple assets, repeated titles, saved and working fields, EN/DE CTA cues, concrete node links, fabricated sources, unsupported and absolute claims, explicit restraint, recent conversation and exact copy spans available to the existing Canvas handoff. It asserts one provider call and read-only database queries, and checks that mid-request Brand revocation blocks the result.
- `npm run check:bw52.2:r1 -- --compare` reconstructs before/after provider inputs from the baseline and current code. Both sides use the same fixed fictional history. The three fixture inputs measured 3,266 → 3,098, 3,453 → 3,335 and 3,513 → 3,426 serialized tokens. The comparison measures input size and contracts.
- `npm run check:bw52.2:r1 -- --live` requires a separately budget-authorized `BW52_2_R1_EVAL_OPENAI_API_KEY` and makes at most six calls for that paired comparison. It reports actual raw outputs, application-filtered output and provider usage. Live acceptance is unverified in this task.
- Production uses one request, the existing provider, model configuration, `store: false`, timeout and 4,096 output-token ceiling. Recovery uses no follow-up inference. The focused system instruction replaces overlapping general instructions to limit input growth. Actual billed usage, latency and dollar cost were unavailable. Structured response length and input size still vary by request.
- Intent and language checks are bounded EN/DE heuristics. Indirect copy and diagnosis requests can still use the general path. CTA detection cannot infer every action, its intent, or its effectiveness. Exact source validation does not establish semantic entailment, strategic importance, proof outside the authorized sources, or independent product verification. The claim guard relies on the model listing assertions plus a finite wording check. Novel implicit claims may pass and harmless uses may be held back. Exact-phrase matching can withhold sound paraphrases or translations. Material source conflicts still require review. The live quality and false-positive rates need measurement.

## Regression status

The focused regression is included in Runtime Boot Safety for PostgreSQL 17.6 and 18.4. The matrix also runs existing chat-first, personality, evidence, reference, authorization and proposal regressions. Hosted results are available on the review pull request. The application preserves all six focus modes and the original chat, permissions, Learnings and explicit Canvas handoffs.

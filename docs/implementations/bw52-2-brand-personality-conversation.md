# BW-52.2 Brand personality and natural conversation

## Architecture audit before implementation

Baseline `12305fe786e6189b99e580269a5fddc458eb0511` is current `main` and the merge of PR #886.

| Existing owner | Contract and observed gap |
| --- | --- |
| `api/ai-brain/advice.js` | One Responses API call, six focus policies, explicit EN/DE instruction and dominant-language check. Evidence policy and source validation preserve exact Canvas quotations and references. The general instructions call for concise advice but some focus instructions read as unconditional checklists. They lack guidance for disagreeing constructively, varying cadence by Brand, and switching between strategic discussion and customer-facing draft copy. |
| `api/_ai-brain-personality.js`, `api/_approved-brand-dna.js`, `api/_archetype-guidance.js` | Current authorized canonical Core takes precedence for identity, with saved Board Core as the Board-only source. DNA uses a strict approval flag. The projection has approved archetype communication traits and recommended voice plus saved tone. It omits saved voice examples and explicit communication guidance and gives little direction for resolving conflicting style signals. |
| `api/_brand-brain-context.js`, `api/_campaign-generation-context.js` | Generation already separates captured campaign context from independently authorized canonical identity. The broader Brand Brain normalizer includes fallbacks and fields intended for other workflows. Advice already has source-labeled data and does not need that normalizer as an approval mechanism. |
| Advice provider context | Board, Brand and working Canvas strings are described as untrusted but arrive in a system-role message. The JSON boundary preserves structure but the message role gives user-controlled text unnecessary authority. |
| `api/_ai-brain-learning-context.js`, `api/_brand-learnings.js` | Read access uses independent Brand ACL plus active identity. Only approved same-Brand rows are ranked and packed, with token budgeting and pre/post-inference revalidation. Same-source historical statements and lexical matches can still be irrelevant to the specific decision. Coverage is disclosure of supplied inputs. |
| `api/_ai-brain-conversation.js`, `app.js` | Four successful exchanges, per-turn and aggregate caps, and a deterministic clarification for a missing obvious referent. The detector misses common short EN/DE references. A retry can include answers that come after its original question; skipping an oversized exchange can also stitch together nonadjacent context. |
| BW-52.1 app controller | The approved Snapshot Avatar and fallback are captured per request. Transcript formatting, draft/caret, keyboard, loading, scroll and jump controls stay in the BW-52.1 view. Board lifecycle and reference-map checks already invalidate stale context. |
| Canvas and protected Profile writes | Advice offers text and verified references. Existing eligibility, prepared Content/Social proposals and Campaign/Brand Profile handoffs have their own scope and explicit confirmation. Profile/enrichment saves use the existing protected revision-aware controller. Suggestions stay outside the active fields until adopted. |

Reviewed the BW-52.1 chat-first record, BW-36.22B2 Avatar record, BW-37 strategic and conversational contracts, BW-39 evidence, BW-40 reference contracts, BW-46 Profile adoption records and the BW-37–41 and BW-52.1 regression entry points. The gaps above describe the current prompt and code contracts. They do not establish live response quality.

## Personality and source precedence

The existing projection adds bounded examples from `brandVoiceExamples.good` and `.avoid`, four saved `contentGuidelines`, and three entries each from `dosAndDonts.dos` and `.donts`. Entries are capped at 160 characters and examples at 240. The projection uses the same approval helper as the Advice Core serializer for DNA, retains the existing tone and archetype fields, and omits empty optional fields. Examples calibrate wording and rhythm. Any factual claims within an example still need support from the relevant Brand, campaign or working evidence.

Only active canonical fields and fields from the authorized saved Snapshot feed the projection. Preview values, rejected/postponed suggestions, enrichment evidence metadata, unapproved DNA and Avatar drafts cannot supply new style traits. Manual saved fields and adopted fields use the same active Profile surface. There is no separate per-field approval flag for ordinary Profile edits. Mission, values, positioning, messaging pillars and audience remain in their existing context where available. Their presence does not independently verify public claims. Learnings stay supplemental and scoped to relevant approved observations through the existing access checks, ranking and token budget.

Current canonical style remains an independently authorized identity default. The campaign’s captured audience, explicit voice rules, offer and constraints govern campaign work. Direct tone and guidance take precedence over archetype cues within their applicable scope. Unspecified traits fall back to ordinary professional language. Brand and Canvas context values are serialized as a data message below the system role, with the same keys and position. The response-language instruction remains the last system message. The role-order assertions in BW-26.4, BW-26.5, BW-37.1A and BW-37.1B now check the lower role for that exact payload while retaining their other contract assertions.

## Dialogue and actions

The advisor can name the useful part of an idea, challenge a material weakness and make a concrete suggestion without forcing a fixed outline. A short challenge or revision can get one judgment or a rewrite. A compare-or-decide question can get conditions, trade-offs and relevant evidence. A focus mode supplies a lens, while the actual question controls depth within that lens. The response policy preserves required Social evidence format and lets people ask for more detail in EN or DE.

Strategic advice carries a light Brand inflection. Customer-facing draft text can draw more visibly on the approved voice. A labeled Social draft can use the existing post heading and caption affordance. A recommendation or text draft cannot prepare or apply a Canvas change by itself. Existing source selection, action eligibility, review and permission checks still govern all UI handoffs. The request keeps one provider call and no model tools.

The history collector now takes a contiguous bounded suffix of successful exchanges before the active turn. Retry keeps the original turn’s position even when later turns succeed. The prompt looks back past acknowledgments, retains exact option order and recognizes a user correction as current conversation context. It asks for a focused clarification when the available history cannot establish a referent. The deterministic missing-reference path also covers common standalone EN/DE follow-ups such as “Why?”, “Can you make that bolder?” and “Mach daraus einen Social-Media-Post.” It leaves self-contained prompts with a stated object to normal inference.

## Fictional multi-Brand evaluation

`npm run check:bw52.2` sends the same ten requested scenarios to the real Advice handler for each fictional Brand, using a disposable SQL fixture and a mocked provider. It verifies the complete provider input, including a decoy Canvas item called “Second idea”, a real second conversational proposal, a campaign constraint, one relevant approved Learning, a pending Learning and an unrelated approved Learning. It also checks a German correction, balanced history bounds, missing-reference clarification without inference, malformed style fields, lower-role placement of instruction-like text, a missing session, revoked Brand access and read-only database behavior.

All three profiles work from the same workshop campaign. The current headline says “Unlock your potential. Reserve your spot today.” The campaign calls for one organic awareness post, a free workshop, and no signup CTA, discounts, paid distribution or performance claims.

| Fictional Brand | Authorized voice and audience | Expected differentiation for the same strategic question |
| --- | --- | --- |
| Cutroom Club | Energetic, specific, lightly playful. Independent video creators choosing what to cut. | Brisk feedback with a concrete editing image. |
| Relayform Systems | Calm, precise and measured. Operations leads who need a consistent handoff process. | State the observable problem and explain the proposed mechanism. |
| Porchlight Practice | Warm, plainspoken and unhurried. People returning to a hobby who worry about being judged. | Lead with reassurance and lower the perceived barrier to taking part. |

### Handwritten before and after examples

These are illustrative editorial examples. No provider generated them. The generic before example illustrates a failure the baseline prompt could permit. It is not a recorded baseline answer.

**Prompt** “What do you think of this campaign idea?”

- **Illustrative before** “The workshop idea has potential. Make your value proposition clearer and align the CTA with the campaign goal.”
- **Cutroom Club target** “Keep the rough-cut workshop. That’s the hook. ‘Reserve your spot’ asks for a signup the campaign doesn’t need. Try ‘Bring one cut you can’t quite land.’”
- **Relayform Systems target** “The workshop gives participants a specific task. Change the signup line to ‘Bring one handoff example to review.’ That tells operations leads what to expect and keeps the post focused on awareness.”
- **Porchlight Practice target** “The useful part is that people can bring something unfinished. I’d make that permission visible up front. ‘Bring one thing you’ve started, even if it’s just a first try.’”

**Illustrative Relayform follow-up**

> **User** Give me two different creative directions.
>
> **Advisor** 1. Bring an unfinished example and show where you got stuck.  
> 2. Show one choice you changed and invite people to compare how they decide.
>
> **User** Why do you prefer the second one?
>
> **Advisor** One changed decision gives operations leads a specific process to compare. It also sets a clearer expectation for the workshop than a broad invitation.
>
> **User** Korrektur: Der Workshop ist am Sonntag. Mach die zweite Idee mutiger.
>
> **Advisor** Vorschlag für die Überschrift: „Welche Übergabe würdest du anders lösen?“ Die Frage greift die zweite Idee auf. Den Sonntag kannst du in der Einladung nennen.

### Baseline comparison and provider usage

`npm run check:bw52.2 -- --compare` rebuilds the baseline and updated provider inputs from the same 30 fixtures. The existing tokenizer measured 345–354 additional serialized input tokens per case, with a mean of 349. These estimates include prompt and projected fields. Production still uses the configured OpenAI Responses model, one request, `store: false`, the existing 4,096 output-token ceiling and the existing full-context Learning packer. Inputs near capacity can fit fewer supplementary Learnings. Actual output length, billed tokens, latency and dollar cost were unavailable. At the configured input price per million tokens, the fixture mean additional input charge is approximately that price multiplied by 0.000349 per request, before caching or any output change.

Live evaluation was unavailable in this environment. No project test credential or approved provider budget was configured. The opt-in `npm run check:bw52.2 -- --live` takes the separately authorized `BW52_2_EVAL_OPENAI_API_KEY` and compares at most 12 calls outside CI. It uses the same Brand inputs and fixed history for paired strategic and ordinal-follow-up prompts. It records both answers, model ID and reported usage. Review each pair for distinct cadence, preserved facts and constraints, correct ordinal, specific improvement, brevity and any unsupported claim. Record these judgments and failure cases alongside measured usage before claiming a live quality improvement.

## Regression verification and limits

The focused deterministic suite passes. Runtime Boot Safety includes it on both PostgreSQL matrix versions, alongside the existing BW-37–41, BW-52.1, authorization, write protection and handoff regressions. Hosted results are attached to the review pull request.

The prompt directs the model to resolve ambiguous or missing references, while the deterministic clarification is deliberately limited to recognizable short forms. The application cannot reconstruct dropped history. Provider-side interpretation of arbitrary corrections, ambiguity, relevance and injection resistance still needs controlled live observation. A next milestone is a small authorized paired evaluation in EN and DE, including older referenced options, opposing campaign and Brand tone, and unsupported marketing claims. Record human judgments before making model or budget changes.

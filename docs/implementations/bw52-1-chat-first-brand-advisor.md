# BW-52.1 Chat-first Brand Advisor

The redesign starts from `main` at `b9b4eef07356b1a4ba8aba80c4e33be44c8fff02`. BW-41 used a large welcome panel, an always-open context row and a stacked form. Together they consumed vertical space before a user could read or ask a question. The new header shows the Brand Advisor identity and active Brand and Board, the conversation fills the workspace below it, and the composer sits directly below the scrollport.

## Architecture audit

| Contract | Implementation |
| --- | --- |
| Entry and rendering | `#ai-brain-view` and `#ai-brain-summary` still host `renderAiBrain`. The workspace view key stays `ai_brain`. Existing IDs for the form, question, mode, mode descriptions, context region, transcript and jump control remain in use. |
| Turn presentation | `renderAiBrainTranscript` still renders chronological user and advisor messages, safe formatted answers, assumptions, approved Learning disclosures, social evidence, Canvas references and explicit proposal actions. It changes the welcome copy and advisor label. |
| Scroll and viewport | `#ai-brain-transcript` retains its independent vertical scrolling, message anchors, latest-turn detection, jump action and resize observer. `ai-brain-workspace-viewport.js` still fits to `visualViewport` and accounts for fixed navigation. |
| Styling | The BW-41 presentation layer in `ai-brain-visual.css` now sizes the header, transcript and composer as three grid rows. It builds on the BW-37.1A scroll layout in `ai-brain-learning-context.css` and the BW-40.1 shortcut rail. Reference, Learnings, evidence and proposal styles keep their existing selectors. |
| Identity | The header and turns use the approved snapshot Avatar resolver and the existing sparkle fallback. Turns retain the identity captured with each request. The empty state uses the header identity and has no second portrait. |
| Context | The disclosure shows the Board, node count, selected node, saved or unsaved state, read-only status and the scope of potentially available Brand information. Empty Canvas, unsaved changes and reset notices remain visible above the transcript. Access and provider failures stay in the main interface. |

## Reading and composing

The transcript spans the conversation workspace while answers use a bounded reading measure. Advisor replies use open typography and a small avatar. The composer occupies its own grid row, so it remains reachable during scroll and cannot cover the final response. A reply arrives at its exchange for readers following the latest turn. Readers farther up keep their visible turn and offset. Jump to latest moves keyboard focus to the transcript.

Enter inserts a newline. Ctrl+Enter or ⌘+Enter uses the same validated form submission as Send. The textarea grows to a bounded height in supporting browsers. Mode changes preserve the draft. The three suggestions for each mode insert editable text and never submit it. The focus control remains a native select with its existing description and guidance. The context disclosure retains its open state and keyboard focus on same-context rerenders.

## Preserved behavior

| Surface | Regression coverage |
| --- | --- |
| Six focus modes and EN/DE suggestions | BW-37.1A, BW-39.1-R1, BW-40.1 |
| Strategic advice, bounded follow-up history, failure/retry, pending and draft/caret | BW-26.1–26.5, BW-37.1A-R1, BW-37.1B, BW-37.1B-R1, BW-41, BW-52.1 |
| Canvas evidence, exact references and source navigation | BW-39.1, BW-39.2, BW-40, BW-40.1 |
| Explicit Brand Profile, campaign, Content and Social handoffs | BW-37.1C, BW-38.1 |
| Board and Brand authorization, approved Learnings, read-only advice | BW-26, BW-36.20, BW-37.1B-R1, BW-39.1, BW-40, BW-52.1 |
| Approved and fallback Avatar, Board/account transitions, scroll restoration | BW-37.1A-R1, BW-52.1 |

Advice and proposal endpoints, model request payloads, Canvas state ownership, Brand Profile and Campaign Snapshot contracts, and persistence code remain as before. Read-only advice can only hand off to a write through the existing explicit actions and permission checks.

## Application screenshots

Chromium renders the real application with fictional Boards and deterministic Advice responses. The comparison image was captured on the base commit using the existing BW-41 suite.

| State | Capture |
| --- | --- |
| BW-41 desktop before | [BW-41 desktop](bw52-1-visuals/before-bw41-desktop.png) |
| Empty desktop | [Empty desktop](bw52-1-visuals/01-empty-desktop.png) |
| Active conversation | [Active desktop](bw52-1-visuals/02-active-desktop.png) |
| Long formatted answer | [Long answer](bw52-1-visuals/03-long-answer.png) |
| Context disclosure | [Open context](bw52-1-visuals/04-context.png) |
| Focus selector | [Focused native select](bw52-1-visuals/05-focus-selector.png) |
| Pending response | [Loading](bw52-1-visuals/06-loading.png) |
| Provider failure | [Retry](bw52-1-visuals/07-error-retry.png) |
| German desktop | [German](bw52-1-visuals/08-german-desktop.png) |
| Mobile conversation | [Mobile](bw52-1-visuals/09-mobile.png) |
| Mobile keyboard viewport | [Reduced visual viewport](bw52-1-visuals/10-mobile-keyboard-viewport.png) |
| Dark Mode | [Dark Mode](bw52-1-visuals/11-dark-mode.png) |
| Native Chromium 200% zoom | [200% zoom](bw52-1-visuals/12-native-200-percent.png) |

[Measured viewport and transcript geometry](bw52-1-visuals/geometry.json) records the scrollport, workspace, header, composer and Send bounds. The transcript occupies 74% of the conversation workspace at 1440 × 900, 69% at 1366 × 768, 77% at 768 × 1024, 60% at 375 × 812 and 61% at 320 × 740. It checks that Send stays visible and unobstructed, that the transcript ends above the composer, and that the page fits horizontally. Native zoom uses Chromium's own 200% setting and verifies the effective CSS viewport and device pixel ratio.

## Validation and limits

Local Chromium passed BW-52.1, the BW-37.1A advisor test and the BW-37.1A-R1 scroll lifecycle test. BW-52.1 verifies keyboard control labels and focus, reduced motion, draft selection, context disclosure persistence, provider failure, retry, follow-up, approved and missing Avatars, EN/DE, Light/Dark and viewer restrictions.

Runtime Boot Safety runs the new browser check on both PostgreSQL 17.6 and 18.4 and uploads the complete browser evidence. The two jobs also run the existing regression checks. [Hosted results](https://github.com/Funklix/Funklix/pull/886/checks)

The mobile keyboard case triggers the real visual-viewport handler with a simulated 520-pixel visual viewport. The screenshot captures the resulting application layout. Keyboard focus and accessible names are asserted in Chromium. Physical mobile keyboards and spoken screen-reader output require device testing. The focus selector screenshot shows the focused browser control, while the tests exercise the native selector.

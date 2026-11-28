# BW-47.3 Brand Journey UX

## Architecture audit and implementation scope

Audited merged BW-47.2 at `e00b4c2` (PR #869) before implementation.

| Surface | Findings and planned scope |
| --- | --- |
| Navigation and rendering | `brand-profile-setup.js` mounts the authorized session and renders six freely selectable steps. The sidebar contains the guided buttons and a separate Full Brand Profile disclosure. Move the existing guided buttons below the header. Keep Full Brand Profile, its section keys and all advanced and specialized handoffs. |
| Entry and lifecycle | `app.js` resolves the authorized Brand and Workspace and passes the initial route, access and captured context into the controller. Pending enrichment and answers are retained in memory by account, Workspace and Brand. Keep these boundaries. |
| DOM and focus | The shell uses `brand-workspace-detail-content`, `brand-workspace-detail-close` and the existing Advanced editor IDs. Browser fixtures and focus restoration use `data-profile-key`, `data-disclosure`, `data-builder-field` and `data-section-title`. Preserve these hooks and `brand-suggestion-review-title`. The controller rebuilds markup on state changes and restores focused actions and disclosure state. Extend focus handling for chapter and field navigation. |
| Field ownership | `brand-enrichment-contract.js` owns the four field-backed section mappings and typed canonical targets. Mission, Vision and Values resolve from uniquely owned tiles. Founder Story, DNA, Assets and Avatar retain their existing specialized editors. Discover and Review use their existing research and review state. |
| Authority and evidence | `state.brand.brand_core` is the saved surface. `state.core` is mutable manual input and `state.enrichment` carries revision-bound proposals. `acceptedRecord` and `sameValue` establish whether accepted evidence still matches. Use these inputs to derive presentation state without adding persistence. |
| Protected review | Individual and aggregate decisions use the same eligibility planner. `brand-write-contract.js` submits a preview and passes the signed token only after explicit confirmation. The controller waits for authoritative readback before removing reviewed drafts. Keep the existing writers, dialog cancellation and conflict behavior. |
| Coaching | The server accepts only `draft`, `suggest` and `questions`. The optional questions action returns scoped localized prompts without inference and its answers ground a later explicit suggestion. Reuse it. Provide deterministic field explanations and reflection prompts locally. |
| Presentation | `brand-profile-setup.css` uses Tendra One theme tokens, a narrow-viewport grid and native disclosures. `language.js` supplies English keys and German translations. Extend those files for horizontal chapters, compact saved cards, progress and accessible status feedback. |
| Evidence | BW-47.1/R1 covers scope, typed output and evidence. BW-47.2 covers the actual browser workflow, protected writes, viewer access, localization, zoom and campaign isolation. Extend its fixtures for Journey-specific behavior and capture the real application. |

## Brand Journey

The six chapter buttons sit directly below the Brand Profile header. The horizontal strip becomes a compact chapter grid at narrow widths. Every chapter is directly selectable. The sidebar exposes Full Brand Profile for direct access to the existing sections and specialized tools. Chapter headings show the current chapter, its purpose and progress, plus Back and Continue where applicable. Review & Continue uses the established return to the workspace or project.

Field cards show existing content, an editing disclosure, assistance and review decisions. Short saved text stays visible. Longer or structured saved content has a disclosure, with the existing typed editor available alongside it. A field containing unsaved manual changes opens when the user returns to the chapter. Active proposals and their decisions stay visible. Review links focus the destination field heading.

## Progress and evidence

The Journey reads the authorized Brand revision and canonical targets. The overall progress bar measures coverage of key fields. Foundation uses Brand description and Value Proposition, Audience & Offers uses Personas, and Voice & Messaging uses Tone of Voice and Key messages. These are UI milestones and are skippable. Other guided fields can contribute saved details. Specialized or unsupported fields stay out of the denominator. Brand Identity is optional and shows its saved details and any open reviews. A filled progress bar means the key fields are saved. Review availability remains visible independently.

| State | Presentation and evidence |
| --- | --- |
| User-confirmed | Green, labeled **User-confirmed** when the current canonical target matches an accepted record through `acceptedRecord` and `sameValue`. Asset evidence uses the existing accepted-part matching semantics. |
| Saved, confirmation unknown | Neutral **Saved · confirmation unknown** for meaningful canonical content without matching acceptance evidence. Earlier citations remain labeled as historical when the current value has changed. |
| Draft | Purple diamond and **Draft to review** for a current pending review. Drafts contribute to review counts. Saved progress changes only after authoritative readback. An improvement can appear next to an already saved value. |
| Attention | Amber exclamation and **Needs attention** when a proposal is stale, conflicts, is withheld, fails validation, or targets an unavailable value. A known revision conflict is reflected immediately. |
| Empty, optional or specialized | Neutral labels distinguish unfilled key fields, optional fields and fields that use the full Profile. |
| Discover | Uses actual website processing, saved matching website evidence, or successful preparation of a description-based discovery draft. An unsuccessful research attempt can show **Research needs attention**. |
| Review | Shows confirmed and saved fields, active drafts, attention items and optional areas. The review summary distinguishes batch eligibility and field-level needs. Legacy review history and source details remain accessible. |

The Journey adds no stored completion or quality score. Its description-based discovery indicator uses the existing account-, Workspace- and Brand-scoped in-memory session cache. Reloading the application rebuilds canonical coverage and matching acceptance from saved data. Open drafts, optional answers and transient research findings follow the established session lifecycle.

## Coaching and protected review

Each guided field has a localized **Explain it** disclosure with its purpose and practical guidance, plus **Challenge this**, a labeled reflection prompt specific to that field. Both work for viewers and use local copy. **Help me figure it out** reuses the scoped `questions` action and preserves answers when revisited. A later explicit suggestion can use those answers as grounding.

A future live challenge needs a dedicated reviewed action with scoped authorized inputs, clear provenance and explicit user-controlled review. The current assistance contract supports draft, suggest and questions. The reflection UI sends no request and leaves canonical content intact.

BW-47.2 remains responsible for authorization, the eligibility planner, the server preview, the signed review token, explicit confirmation, one protected mutation per section batch and authoritative readback. Individual and global review paths continue to use the existing writer. Campaign snapshots retain their independent update path.

## Accessibility and responsive layout

Named navigation, an ordered chapter list, `aria-current="step"`, visible focus, labeled native progress and a persistent polite status region support navigation and progress announcements. Field coaching uses native disclosures. Direct review links focus the field heading. The existing confirmation dialog retains Cancel, Escape and focus restoration. Status labels and symbols accompany theme colors. The compact grid keeps all six destinations accessible at narrow widths and under native zoom. Journey presentation follows the existing reduced-motion and forced-colors rules.

## Application captures

The browser test uses the real application with a fictional Northstar Toolworks brand and fixture-backed research and inference. Run `node scripts/check-bw47-2-guided-brand-builder-browser.js` to regenerate the captures. Runtime Boot Safety exports them for each PostgreSQL job.

| Screen | Capture |
| --- | --- |
| Desktop Brand Journey | [Desktop](bw47-3-brand-journey/desktop-journey.png) |
| Foundation with mixed field states | [Foundation](bw47-3-brand-journey/foundation-mixed.png) |
| Guided field assistance | [Optional questions](bw47-3-brand-journey/field-assistance.png) |
| Educational explanation and reflection | [Explain and reflect](bw47-3-brand-journey/explain-and-reflect.png) |
| Review & Continue | [Review](bw47-3-brand-journey/review-and-continue.png) |
| German mobile view | [German mobile](bw47-3-brand-journey/mobile-de.png) |
| Dark Mode | [Dark Mode](bw47-3-brand-journey/dark-mode.png) |

## Verification

The expanded BW-47.2/47.3 browser suite covers all six destinations, saved coverage, matching acceptance records, pending drafts and conflicts, optional fields, deterministic coaching, field navigation and focus, protected individual and batch review, and snapshot isolation. It also covers unsaved changes across steps, reload, Brand switching, viewer read-only access, reduced motion, English and German, both themes, 320px reflow and native Chromium 200% zoom. The fixtures verify request scope and mutation behavior using mocked inference.

The focused replay used the workspace's Chromium 151. The BW-43 Insights assertion `Expanded Journey sources reflow` passed intermittently and failed with the same error on the implementation and on detached `e00b4c2` using `npm run check:bw43`. The standalone `node scripts/check-bw43-native-zoom.js` check passed on the base. The BW-47.2/47.3 native zoom test verifies the Brand Journey separately.

The focused command set includes `npm run check:bw36.13r4`, `npm run check:bw36.13r4r1`, `npm run check:bw40.1`, the BW-42 Profile and upload checks, and the BW-46 and BW-47 scripts registered in Runtime Boot Safety. The full-Profile BW-47.1 R1 regression verifies the existing localized Review summary. The extended Journey test also visits all six chapters without requesting inference and checks saved coverage on a fully populated, read-only profile.

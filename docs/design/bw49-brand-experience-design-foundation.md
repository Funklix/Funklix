# BW-49 Brand Experience Design Foundation

Brand Creation guides a team from website discovery to a recognizable Brand Avatar. Brand Profile is the authoritative home for saved knowledge, assets and management. Both open in the current Workspace and Brand. Phase navigation answers what to do next, while Profile navigation answers where to find or change a saved fact.

## Current experience

BW-49.1 introduced the right starting point with a website-first flow and reusable research. Editing and review still require users to sort through three navigation models, two measures of progress and many similarly weighted panels. Saved values, proposals and editor fields can appear at the same level. A user can successfully finish research without knowing which facts are authoritative, what still needs confirmation or why Brand DNA is the next step.

The dashboard reference suggests a clear identity rail, generous space around the active task and small readable summaries. Its layout informs this study. Tendra One’s wordmark, semantic tokens and the Brand’s own approved assets establish identity. The failure reference motivates an inline message in the Avatar action area with room for a concise recovery action and support reference.

## Information architecture and navigation

| Entry | Destination and owner |
| --- | --- |
| New Brand or resume setup from Home | Brand Creation opens at the saved eligible phase. Discovery records, confirmed identity and approved work determine what can be resumed. Saved work remains visible when a later phase needs attention. |
| Brand switcher or an established Brand | Brand Profile opens at the overview for that Workspace and Brand. Include a contextual **Resume Brand Creation** link while setup is active. |
| Specialist deep link or Journey chapter | Resolve into the appropriate Profile destination, focus its heading and respect the current role. Preserve existing route and section aliases, including direct inspection and read-only routes. |
| Campaign Canvas | Retain Campaign context and a clear link to the source Brand Profile. Campaign Brand Snapshot and explicit synchronization remain separate actions available to authorized users. |
| Create together | Make **Open Brand Profile** primary. Offer the existing New Campaign or AI Brain handoff when permissions and prerequisites allow. |

Use the same account, Workspace and Brand identifiers across both surfaces. A Brand switch displays the destination identity as soon as its authorized record is available. If there are unsaved changes, retain the existing save, keep editing or discard decision. Restore only drafts tied to the same account, Workspace, Brand and eligible revision. Browser Back returns to the previous authorized destination.

### Five phases

| Phase | First content | Main action | Contextual actions and exit |
| --- | --- | --- | --- |
| **Meet your brand** | Website input. After discovery, show the company identity, site, business description and review status. | Research website, then Review & confirm identity. | Edit name or website, continue from description, inspect sources, review logo candidate or upload. |
| **Get to know your brand** | Three insights about what you do, value and audience. | Review suggested details when present. Continue to DNA after decisions or an explicit eligible defer. | Topic navigator, manual edits and field assistance. |
| **Discover its DNA** | Primary archetype, supporting archetype and personality summary. | Generate DNA while empty, then Approve Brand DNA when a current draft is ready. | Founder Story preflight, refine, review evidence, keep existing. |
| **Bring it to life** | Portrait stage and approved personality context. | Generate Avatar while empty, then Approve Avatar for a valid current draft. | Optional direction, regenerate, retry image preview, inspect approved portrait. |
| **Create together** | Brand identity, saved milestones and meaningful next steps. | Open Brand Profile. | Explore AI Brain or start a Campaign where authorized. |

Show phase position and selected state. Use saved, pending review and needs attention as explicit text where they affect the next decision. Deferred phases remain resumable. Reuse shared readiness logic and remove parallel progress displays from the future default screen. Preserve all readiness data used by Home.

### Brand Profile destinations and existing Journey mapping

| Profile destination | Existing journey or specialist capability |
| --- | --- |
| **Brand Foundation** | Discover and Foundation. Brand basics, website and identity research, positioning, mission, vision and strategic direction. |
| **Audience and Offers** | Audience & Offers. Segments, personas, offers, proof and differentiators. |
| **Voice and Messaging** | Voice & Values. Voice, tone, pillars, examples and content guidance. |
| **Values and Principles** | Voice & Values. Values, guardrails and do/don’t guidance. |
| **Brand Identity and Assets** | Brand Identity plus specialist Brand Assets. Official logo control, colors, typography and visual references. |
| **Founder Story** | Existing standalone source facts, reviewed narrative and DNA preflight destination. |
| **Brand DNA** and **Brand Avatar** | The corresponding dedicated chapters and specialist routes. Review drafts and current approved assets in their own sections. |
| **Brand Learnings** | Existing approved-only knowledge surface with access-controlled provenance. |
| **Overview and review** | Journey Review and Full Brand Profile summary. Surface attention, synchronization and direct links to relevant fields. |
| **Team and permissions** and **Campaign Sync** | Existing management destinations. Keep permission checks, historical snapshot inspection and explicit sync. |

## Screen hierarchy and component inventory

Use a persistent Brand identity row, one page title, one sentence of immediate context and a single main action for the current state. Desktop uses a 216–248 px navigation rail, a content region up to 1100 px and approximately 24–64 px outer gutters. Start with a two-column layout for a main panel and useful context. Align panel tops. Keep reading lines under about 65 characters. Use 12–16 px gaps between related elements and 24–40 px between distinct groups. DNA and Avatar can use 18–24 px radius to distinguish the personality and portrait surfaces. Use the same border, text, focus, selected and status tokens already defined in `styles.css`.

| Component | Content and interaction | Reuse target |
| --- | --- | --- |
| Brand identity row | Confirmed logo or initials, name, optional domain and current Workspace | Official-logo resolution and Brand switcher in `app.js` and `brand-profile-setup.js` |
| Phase rail and section navigation | Current phase, heading focus on navigation, review status where useful | Existing phase and section routing, `data-profile-key` bindings and focus restoration |
| Insight row | Human-readable label, short saved summary or reviewable proposal, one action | Existing field schema and section renderer |
| Field editor | Native dialog on desktop and a full-width panel or dialog on narrow screens | Existing field assistance, localization, protected review dialog and persisted edit controls |
| Source and proposal review | Evidence excerpts, provenance, before/after, included changes, confirmation | Reusable discovery record and existing section or batch review flow |
| Archetype feature and signal groups | Primary and secondary personality, supporting signals, rationale and recommendations | DNA renderer, preflight and current draft contract |
| Portrait stage | Approved image and draft preview at a readable scale, generation or recovery status | Existing Avatar renderer, safe image retry and acceptance controller |
| Status and empty state | A short next step, category-appropriate recovery, optional request reference | Existing semantic status tokens, live regions and Avatar error contract |

### Field-card interaction

The normal read state is a compact summary with one **Edit** or **Review** action. Example: **What you do** · “TLDR helps creators capture and share livestream highlights.” · **Confirmed**. A long saved value can expand through the field reader without clipping the underlying content. In an edit session, show the current value in its native control with **Review changes** as the main action. Make **Improve with AI**, **Review sources** and **Answer follow-up questions** available through the same editor. Keep existing controls for arrays, personas, custom fields and voice examples. A required follow-up can be marked as a prerequisite only where an existing contract requires it.

Protect the difference between input, proposed output and canonical knowledge. Preview the changes, let the user select or keep individual values, and require the established confirmation before submitting. Cancel returns focus to the originating field and preserves local input where the controller supports it. A failed write keeps editable inputs and the prior saved value. A stale revision offers **Reload latest Brand** and requires a fresh review before approval. A read-only viewer can expand complete saved values and permitted evidence. Approval, uploads and draft generation remain permission-gated.

### AI suggestion states

| State | Visible experience |
| --- | --- |
| No suggestion / no evidence | Show the saved field or “Add a value.” Offer manual edit, source entry or relevant assistance. |
| Preparing | Keep the current field visible, mark its editor busy and announce a single progress message. Allow existing cancellation where supported. |
| Suggestion / incomplete proposal | Show saved and proposed values with source evidence and the field’s specific limitations. Allow edit, accept, keep saved or defer. Unreviewed proposals carry their own label. |
| Needs input / missing evidence | Focus the specific unresolved question or input. Preserve previous answers and use the existing field-assistance infrastructure without imposing a display-driven limit on questions. |
| No improvement / unavailable | Keep saved content. Offer retry or manual edit according to the existing category. Do not mark the field complete because inference ran. |
| Reviewed but stale | Show the inspected draft and conflict. Reload authorized data, compare again and require new approval. |
| Saved | Project authoritative readback and the saved review status. Retain the difference between server acknowledgement and verified readback. |

## Website-first discovery and overview

**Meet your brand** has a persistent website label and a native submit action. Display contextual feedback for an invalid URL, active research, partial results and an unavailable website. Offer description-first recovery and existing Founder Story input when relevant. On successful research, display confirmed logo or initials beside name and website, then one business description, a compact evidence summary and a review action. A discovered logo remains a separate candidate with a preview and explicit confirmation. Show verified identity on readback. A changed website invalidates the relevant proposal context and offers reanalysis while retaining unsaved inputs and official assets under their existing rules.

**Get to know your brand** starts with what the business does, the value it creates, and who it serves. Summaries show confirmed or suggested status and a single action. Use the topic navigator to focus related sections rather than expanding every editor on the overview. Provide one optional entry for relevant questions and keep each question attached to its field and answer draft. When several updates can be reviewed together, show a scannable batch preview with field-level decisions, source evidence and a single explicit save.

## DNA presentation and consistency review

Lead with the primary archetype and a plain-language personality summary. Place the supporting archetype adjacent with its distinct contribution. Group tone and messaging, audience and mission, and visual direction. Show communication recommendations in practical terms with an expandable evidence explanation. Keep confidence and alternatives accessible where provided and give the confidence score a textual label. Persist the full DNA object and existing unknown fields. Founder Story preflight continues to offer the existing review and eligible continue path.

For the future DNA-to-Profile consistency review, show each candidate field with its saved text, proposed text, relevant DNA signal and source. Mark what is eligible for review against the current revision. Let users select individual changes and submit through protected preview, confirmation and authoritative readback. Keep this workflow an explicit follow-up after approval and independently permission-gated.

## Avatar presentation and recovery

Show approved DNA above or beside creative direction. Explain the prerequisite and link to DNA when generation is unavailable. The ready state has a quiet square stage, a short optional direction field and **Generate Avatar**. While generating, disable duplicate submissions, show meaningful status without an estimated completion time, and keep any approved portrait visible. Animate only if the user permits motion.

Reveal a persisted draft at a useful size with a text **Draft** label, **Approve Avatar** and contextual **Regenerate**. Use explicit protected confirmation, then authoritative readback before driving approved-only surfaces. If a replacement draft exists, keep the current approved portrait as a labeled comparison, including during failures. Preserve review and creative direction when retrying, and prevent stale draft approval. Failed image display offers a preview reload without generating another image. When a role cannot edit, show the saved portrait and status with no mutation actions.

Use the current canonical Avatar reference for Home and Brand Profile. Future Brand-aware surfaces can render approved-only thumbnails from their existing scoped Brand reader. Use stable dimensions and existing safe URL handling, falling back to initials or an established neutral placeholder. Keep the official company logo in its own role. Canvas continues to use its authorized Campaign snapshot and explicit sync path. Conversations and Canvas reviews require separate milestones.

| Failure | Treatment |
| --- | --- |
| Missing approved DNA | Inline prerequisite, with **Open Brand DNA**. |
| Service unavailable, busy or timeout | Distinct localized status next to the action. Keep direction and any prior images, and offer retry when appropriate. |
| Credentials or storage configuration | Explain which capability needs administrator attention and show a safe request reference where available. |
| Image validation, write or URL validation | Describe the stage and keep existing images visible. Render a new draft only after receiving a supported persisted URL. |
| Interrupted, lost session or stale revision | Restore focus to the relevant action, keep context where allowed and present retry, sign-in or reload as appropriate. |
| Missing saved material or unreadable image | Use a neutral placeholder with a meaningful reason and a retry or create action reflecting the current state. |

## Accessibility, responsive layout and localization

Use native headings, landmarks, labels, links, forms, disclosures and dialogs. Provide a visible keyboard focus ring and 44 px controls. Use `aria-current="step"` for phase navigation and keep visible text for confirmation and error states. Use live regions for asynchronous results and avoid repeating the same status in multiple regions. Move focus to the active heading after explicit phase navigation, and return it to the originating action after closing a dialog. Keep error or status announcements in visual reading order, retain a visible close action and support Escape for cancelable dialogs. Test keyboard-only, reduced motion and forced colors. Use descriptive image alt text when a portrait conveys identity and empty alt text for redundant decorative assets.

Collapse the contextual column below the main action at narrow widths. Stack insight rows and let actions wrap. At mobile sizes use a compact phase indicator with current phase name and an accessible path to the other phases. Keep the visible Brand identity and **Brand Profile** link. Preserve meaningful DOM order for the 320 px viewport and native 200% zoom. Crop only decorative images. Constrain application dialogs to view height and scroll inside long reviews while keeping confirmation reachable. Use semantic theme variables for both modes and verify contrast on accent-tinted panels, controls and status labels.

Extend `language.js` using full phrases and existing plural handling. Use German labels such as **Lerne deine Marke kennen**, **Entdecke ihre DNA**, **Erwecke sie zum Leben** and **Markenprofil** following the live language vocabulary. Size controls for longer German strings and permit wrapping. Localize accessible names, action feedback, empty states and status text. Leave saved user inputs, evidence and request IDs intact. The visual prototype uses sample English copy. Production layout acceptance includes English and German.

## Implementation sequence and risk controls

| Milestone | Deliverable and exit criteria |
| --- | --- |
| **1. Unify navigation and discovery** | Ship the identity row, single phase navigation and Profile ownership. Preserve every deep link with route mapping tests. Ship website entry, personalized intro and separate protected logo review. Verify reusable records, fallback, reload, roles and Brand switching. |
| **2. Compact overview and focused editor** | Introduce the shared insight row and field editor, then route topic and legacy section entries through it. Verify every existing field class, AI suggestion, source and typed review action in both languages and themes. |
| **3. DNA and Avatar surfaces** | Use the archetype layout and image stage with complete signal/evidence retention, read-only views, explicit approval and image failure recovery. Verify native zoom and existing Home approved-only rendering. |
| **4. Profile and handoff refinement** | Complete Profile management destinations and the eligible campaign handoff. Add reviewable consistency proposals as a separately tested feature. Check Campaign snapshot isolation and Home readiness transitions. |

| Risk | Mitigation or acceptance criteria |
| --- | --- |
| Mapped topic hides a specialist action | Create source-to-destination inventory, preserve legacy routes and verify direct keyboard access for each role. |
| Review suggests generated facts are confirmed | Use explicit labels, per-field decision and protected readback. Drive readiness only from eligible saved knowledge. |
| Draft appears under a different Brand or overwrites approved work | Scope state by account, Workspace, Brand and revision. Cancel or ignore stale work. Use immutable image URLs and explicit replacement approval. |
| High latency or failed upload erodes trust | Keep the saved work visible, expose the verified error category and correlate a request ID. Avoid automatic paid retries. |
| Mobile, German and zoom bury the main action | Validate long translations, text contrast and 320 px reflow, native Chromium 200% zoom and keyboard focus order before replacing a live entry. |

### Functionality preservation checklist

- [ ] Website-first research, manual fallback, reusable discovery records and Brand creation remain accessible.
- [ ] Candidate logo confirmation, official logo upload, removal and readback use the existing asset authority.
- [ ] All Brand Profile field types, AI assistance, questions, sources, section and batch review, and unknown fields survive the presentation change.
- [ ] Founder Story sources, narrative review, DNA preflight and DNA approval remain available.
- [ ] Avatar direction, draft, regeneration, image retry, approved image and protected replacement remain available.
- [ ] Approved-only Brand Learnings, AI Brain and permission-gated Campaign Canvas access remain available.
- [ ] Autosave, existing data ownership, authorized read-only access, protected writes and authoritative readback continue through their existing contracts.
- [ ] Existing snapshots, independent Campaign state and explicit synchronization remain supported.
- [ ] Legacy DOM bindings and direct routes are checked before adapting navigation or markup.

## Visual prototype

Open the [isolated HTML prototype](bw49-brand-experience/index.html) from a local checkout. Use the phase rail to move between concepts and the theme control for Dark Mode. Direct routes include `#discover`, `#discovery`, `#overview`, `#dna`, `#avatar`, `#avatar/ready`, `#avatar/generating`, `#avatar/error` and `#avatar/approved`. The prototype uses an example TLDR description and a generated portrait made for this study. The sample domain and facts are design fixtures. Its interactions are local, with no research, provider, authorization or persistence integrations.

| Concept | Visual evidence |
| --- | --- |
| Website entry and personalized discovery | [Desktop entry](bw49-brand-experience/01-website-entry.webp) · [Discovery review](bw49-brand-experience/02-discovery.webp) · [Mobile entry](bw49-brand-experience/07-mobile-entry.webp) |
| Brand Overview | [Desktop](bw49-brand-experience/03-overview.webp) · [Mobile](bw49-brand-experience/08-mobile-overview.webp) |
| Brand DNA | [Desktop](bw49-brand-experience/04-dna.webp) |
| Brand Avatar | [Light draft reveal](bw49-brand-experience/05-avatar.webp) · [Dark recovery with current Avatar](bw49-brand-experience/06-avatar-dark-recovery.webp) |

The concept makes Brand name, current phase and next action visible at the start of each view. The overview keeps three readable decisions in one panel and retains a path to deeper topics. The DNA and Avatar screens add emotional engagement via a prominent personality statement and portrait. The field editor groups advanced tools around an explicit review. Validate these decisions in the next implementation milestone with representative first-time and returning users. Observe whether they recognize saved knowledge, find an advanced edit, review a logo candidate and keep or replace an approved Avatar without assistance.

# BW-50.2 Brand Profile simplification

## Architecture audit

The audit started from `da9407a`, the merge of BW-50.1 in PR #877. It covered the BW-49 design foundation, the BW-49.3 creation screens, the BW-49.4 discovery and signed reviews, and the BW-50.1 consistency workflow. The previous default in `createSession` selected `discover` unless the caller supplied a section. The ordinary Profile could therefore open on the old eight-chapter Builder. The Profile also offered a separate entry back into that Builder, a coverage tally and a nested directory. Creation had its own five-phase rail.

| Entry or dependency | Behavior |
| --- | --- |
| New Brand from the Workspace sidebar | The sidebar create flow keeps the explicit five-phase entry, including the website or manual input the user already chose. |
| New Brand from a Project | The authoritative Project outcome still opens the existing setup handoff at `/brands/{id}/setup?board={id}`. The Project context and continue action remain with that handoff. |
| Existing Brand | Sidebar, Canvas and ordinary Profile opens land on Overview. A caller that supplies an authorized topic lands on that topic. |
| Home | Home's separate creation and Profile actions keep their authorized Brand and Workspace. The Profile action opens Overview unless Home supplies a specialist destination. The five-phase action keeps its existing resume and discovery logic. |
| Creation and return | Explore opens the five-phase experience. Its Full Brand Profile and final handoff return to Overview. Its DNA, Avatar and Offers links open their own Profile topics. Opening Creation can read a reusable discovery record. It does not start inference. |
| Explicit legacy Builder | The validated `initialBuilder` mount option and Advanced options return preserve an explicitly mounted Builder chapter. There is no ordinary Profile entry into it. |
| Builder navigation consumers | The legacy rail, Back and Continue, legacy Review chapter buttons and field anchors, guided research review, draft guard, and Avatar's legacy DNA prerequisite are confined to the compatibility mount. Creation's existing Avatar-to-DNA transition still uses the Creation phase. |
| Chapter aliases | `discover` and `brand_foundation` resolve to Foundation, `audience_offers` to Audience & Positioning, `voice_messaging` to Voice & Messaging, `brand_identity` to Brand Identity & Assets, `brand_dna` and `brand_avatar` to their specialists, and `review` to Review. The regular entry resolves aliases only after the existing catalog checks. |
| Field navigation | Overview opens a saved field's heading. Review's edit action opens the actual editor. Legacy Review links retain the chapter or `profile-builder-field-*` heading target. Foundation owns Founder Story, its review/import return, and Values. DNA retains Founder Story preflight. |
| AI Brain draft proposal | An authorized staged Value Proposition opens the Foundation editor with the draft visible. The return action, explicit save, original comparison and Campaign snapshot isolation remain with their existing controllers. |
| Brand Learnings | Its existing controller mounts inside the topic. Home and governed-learning links keep the same section identifier and access checks. |
| Team and Campaign Sync | Existing Brand membership permissions gate Team. Campaign Sync links to the authorized Campaign snapshot and retains explicit synchronization. |
| Pending drafts and Brand switching | The current session owns unsaved field inputs, research, proposed changes, questions and the Creation resume state. Leaving Profile still uses the existing guard and account/Workspace/Brand-scoped memory. A new navigation request does not weaken revision checks. |
| DOM and events | The application dialog, close and Advanced controls, section and field keys, active heading, feedback live regions, and legacy Journey IDs remain. The standard directory and its retired entry had no caller outside presentation and historical browser locators. |
| Browser history | Topic changes are in-document, as before. They do not add history entries. The application still owns Project/Board pathname transitions and dialog return focus. |
| Roles | Viewers can inspect saved authorized knowledge. Existing editor, owner and management capabilities continue to gate mutations and membership controls. |
| Breakpoints | A desktop topic rail becomes a labeled native selector at narrow widths. Both use the same section index and move focus to the destination heading. |

## Profile topics and editors

| Topic | Source and controls |
| --- | --- |
| Overview | Canonical description, value proposition and personas. Approved DNA and Avatar use saved approval flags. Long values expand in place. Review appears when actionable suggestions, draft work or conflicts exist. |
| Foundation | Brand name and website, description, value proposition, Mission, Vision, Values, Founder Story, reviewed website research and compatibility analysis. |
| Audience & Positioning | Personas, saved audience and positioning, audience and ICP module content, field assistance and access to specialized modules. |
| Offers & Proof | Existing offer, proof, product, business-plan, pitch-deck and whitepaper content and Advanced access. |
| Voice & Messaging | Tone, key messages, content guidelines, keywords, communication guidelines and voice examples. |
| Brand Identity & Assets | Confirmed logo, logo management, colors, typography, visual references and protected field editing. |
| Brand DNA | Approved result, generation, Founder Story preflight, saved and draft editing, confirmation, and BW-50.1 consistency review. |
| Brand Avatar | Approved portrait, generation or replacement, image recovery, and protected approval. |
| Brand Learnings | Governed Learnings with its existing read and write authority. |
| Team and permissions | Existing Brand member management. |
| Campaign Sync | Existing Campaign Brand Snapshot and explicit synchronization. |
| Review | Pending typed suggestions, evidence and prior decisions, current DNA/Avatar drafts, conflict feedback and protected bulk acceptance. |

The compact identity header uses the shared confirmed-logo renderer and initials fallback. Navigation has an active location and has no progress tally. The Overview has no editable fields. Topic cards reuse the existing field inputs, evidence, question and protected write controllers. Disclosures keep assistance and saved-field editing available when requested. The authorized snapshot remains Board-local. There are no API or database changes.

English and German use `language.js`. The Profile uses existing theme and focus tokens, 44 px navigation controls and native disclosure and selection semantics. The focused browser fixture checks desktop, tablet, 320 px reflow, native Chromium 200% zoom, keyboard focus, reduced motion and forced colors. Risks addressed by regression coverage include losing the old chapter-to-field mapping, showing a draft as approved, incorrectly generating content on open, stranding a specialist editor and discarding a draft during an in-document navigation.

## Regression and evidence

Run `npm run check:bw50.2` with the repository's Chromium installation. The local browser fixture renders the actual app against invented Brand and Workspace records. It saves the 12 requested views under `work/bw50-2/screenshots/`. Runtime Boot Safety uploads those screenshots for PostgreSQL 17.6 and 18.4.

Historical BW-36, BW-42, BW-46, BW-47 and BW-49 browser checks now open the topic that owns the moved editor and expand its disclosure before interacting. The suites for the older Journey mount it through its explicit compatibility option. Assertions for the retired sidebar, default Builder and readiness badges now check the topic rail, Overview and actual approval states. The older technical readiness assertions and the legacy Journey coverage checks still exercise their original calculations. Existing checks still exercise authorization, protected approvals, readback, revision conflicts, Board isolation and Home geometry.

The fixture verifies Overview, prior chapter aliases, saved summaries, field focus, an uncommitted edit surviving topic navigation, on-demand assistance, authorized viewer read-only access, the separate five-phase entry and return, the empty Brand state, localized mobile selection, dark theme and real browser zoom. Existing browser checks exercise the protected writes, data readback, provenance, creation handoff and revision handling. The screenshot records are fixture output. Production records and provider services were outside this verification.

[Fixture screenshot gallery](bw50-2-brand-profile-simplification/)

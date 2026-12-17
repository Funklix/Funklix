# BW-50.3 Brand Profile visual polish

## Design audit

The audit used `98a6d5c`, the merge of PR #878. It covered the BW-49 design foundation, the BW-50.2 implementation and browser fixture, the Profile and Learnings controllers and styles, `language.js`, the shared theme and button rules in `styles.css`, and the application’s Profile mount, route and focus integration.

| Area | Finding and scope |
| --- | --- |
| CSS ownership | Profile, legacy Builder and Brand Creation share a host. Base button and section rules cascade through several generations of selectors. BW-50.2 adds another header and navigation layer near the end of the stylesheet. The ordinary Profile has an explicit `profile-topics-active` class, which gives this work a local cascade boundary. Existing dialog and compatibility selectors have callers outside this view. |
| Typography and spacing | Section, card and control text compete for attention. The shared scale already provides spacing, line height, radius and theme tokens. Saved cards compound grid gaps with default paragraph margins, boxed status and a separate row for every disclosure. |
| Overview and status | Auto-fit distributes brief statuses and longer saved summaries across equal columns. Approved DNA and Avatar already come from the canonical projection. Drafts and actionable conflicts already have a conditional Review entry. The UI can use that projection directly and make the approved work more visible. |
| Fields and navigation | Native disclosures, stable field IDs and keyed controls are used for focus, deep links, test fixtures and draft retention. Edit, source and assistance can share one wrapping action row while preserving each disclosure, including direct access to assistance. The native compact topic picker preserves mobile keyboard navigation. |
| Learnings | Every filter currently looks like a secondary action, summary counts look interactive, and the empty state is a paragraph. The controller owns lifecycle filters, reviewer/edit capability and dialogs. Its client-side active filter translates to the existing `all` request. Advisor and Board-only editing policies have separate controllers. |
| Theme and accessibility | `data-theme` configures semantic surfaces, text, controls and focus tokens. Keep native controls and dialogs, 44 px hit areas, the application’s reduced-motion rule and system colors for selected/focused controls. Main risks are German label wrapping, long saved values, and the compact header’s competition with the close control at zoom. |

## Component and layout decisions

| Role | Treatment |
| --- | --- |
| Primary | Filled action for Explore, active editing and explicitly requested generation or approval. The footer save uses secondary styling on a saved Profile. |
| Secondary | Outlined action for specialist controls, recovery and finding Learning suggestions. |
| Tertiary | Low-emphasis text action or native disclosure for editing, viewing sources, inspecting related topics and canceling. |
| Type and spacing | Brand identity and topic titles lead. Group headings use the shared large type token, field titles use 1 rem and status stays in secondary text at 0.8125 rem or above. Body copy uses the existing 1.5 line height and long summaries use a readable measure. Controls have 44 px minimum targets with shared spacing, radius and focus-ring tokens. |

Overview replaces the equal-width card grid with two named groups. The larger essentials group stacks saved description, value proposition and personas in readable rows. Long summaries reveal their full text in place. Contextual actions open the matching saved field or specialist. The personality group shows the approved archetypes and personality, and the actual stored approved portrait on a theme-aware stage. The conditional Review panel keeps its existing draft and conflict signals.

The saved Foundation card shows title, value and status together. Edit, sources and AI assistance share a row that wraps on small screens. Opening Edit reveals the existing input and protected save, while the adjacent assistance disclosure offers AI improvements, Explain it and Challenge this. Evidence continues to use the original source renderer. Long saved field text has an excerpt and a disclosure for the full value. Editors retain their existing field IDs, draft ownership and review controls.

The active topic uses the existing purple accent, with spacing between specialist and management topics. The native picker remains available at narrow widths. Audience and Offers use restrained dividers, Voice uses an editorial text measure, Identity uses the shared visual asset panels, DNA gives the primary archetype more emphasis, and Avatar gives approved and draft portraits a consistent stage.

Learnings displays compact, noninteractive counts. Add learning is primary and Find Learning Suggestions is secondary. Filter buttons have a group name, selected state and restored focus after keyboard activation. The empty library explains why Learnings matter and places the existing authorized actions beside that explanation. A filtered empty result retains its separate message. The governed data, approved-only retrieval, Board-only editor restriction and advisor remain with their existing controllers.

Light and Dark use shared theme surfaces, warning and success text, and focus colors. Native disclosures, the topic selector and confirmation dialogs keep their semantics. Layout checks cover desktop, tablet, 320 CSS pixels and real Chromium zoom. The app’s reduced-motion rule and system-color focus indicators remain in use.

## Fixture screenshots

These captures use invented Brand data from the existing browser fixture. They show the application UI and its fixture transport. Live provider generation and production data were outside verification.

| View | Capture |
| --- | --- |
| Overview, same 1440 × 1100 viewport | [Before](bw50-3-brand-profile-visual-polish/before-overview.png) · [Light](bw50-3-brand-profile-visual-polish/01-overview-light.png) · [Dark](bw50-3-brand-profile-visual-polish/02-overview-dark.png) |
| Foundation, same 1440 × 1100 viewport | [Before](bw50-3-brand-profile-visual-polish/before-foundation.png) · [Read mode](bw50-3-brand-profile-visual-polish/03-foundation-read.png) · [Edit mode](bw50-3-brand-profile-visual-polish/04-foundation-edit.png) |
| Specialists | [Voice & Messaging](bw50-3-brand-profile-visual-polish/05-voice-and-messaging.png) · [Brand DNA](bw50-3-brand-profile-visual-polish/06-brand-dna.png) · [Brand Avatar](bw50-3-brand-profile-visual-polish/07-brand-avatar.png) |
| Brand Learnings | [Empty](bw50-3-brand-profile-visual-polish/08-learnings-empty.png) · [Populated](bw50-3-brand-profile-visual-polish/09-learnings-populated.png) |
| Responsive | [German, 320 px](bw50-3-brand-profile-visual-polish/10-german-mobile.png) · [Native Chromium 200% zoom](bw50-3-brand-profile-visual-polish/11-native-200-percent.png) |

The after Foundation fixture adds accepted evidence so the source disclosure can be demonstrated. The after editor screenshot shows a temporary manual draft and the expanded explanation.

## Regression coverage

Run `npm run check:bw50.3` with the repository Chromium installation or set `CHROMIUM_PATH` to an installed Chromium binary. The suite captures all 11 after views, verifies overview reflow and approved-only projection, checks field and source disclosure using the keyboard, exercises the unsaved-changes guard and verifies every Learnings filter and viewer access. It checks localized mobile navigation, forced colors, reduced motion and native zoom. The existing BW-50.2 suite still exercises navigation, deep links, Creation handoff and viewer behavior with its original assertions. BW-47, BW-49 and BW-50.1 retain their protected confirmation, role and canonical readback coverage. The Runtime Boot Safety workflow runs the focused suite and uploads screenshots in both PostgreSQL jobs. Existing Living Workspace geometry checks remain in the matrix.

The baseline BW-50.2 capture passed on the merge of PR #878. Local Chromium passed the BW-50.3 fixture and the BW-50.2 navigation regression after the changes. The BW-50.1 server and browser suites passed signed adoption and readback. The live matrix results are available under the branch’s [Runtime Boot Safety runs](https://github.com/Funklix/Funklix/actions/workflows/runtime-boot-safety.yml?query=branch%3Acodex%2Fbw50-3-brand-profile-visual-polish).

The first hosted run passed the initial real PostgreSQL checks on both versions, then stopped in the BW-36.13R4 DOM fixture, which does not implement `classList.replace`. The Profile now assigns the complete button class when changing the footer save role. The original guided setup regression passed locally with its assertions intact.

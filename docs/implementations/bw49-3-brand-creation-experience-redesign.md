# BW-49.3 Brand Creation experience redesign

## Architecture audit

The starting revision was `b3308e6`, the merge of BW-49.2. The audit used the BW-49.2 design foundation, the prototype and its desktop/mobile captures, the BW-49.1 implementation notes, and the Avatar reliability notes. The production screenshots mentioned in the brief were unavailable in the task attachments.

| Owner | Dependency and rendering contract |
| --- | --- |
| `app.js`, `index.html` | The existing Brand detail page mounts one controller after an authorized Brand read. Home and new-Brand entry can request Creation. Regular Profile and explicit section routes share the same host. The saved specialist aliases, host DOM IDs, close, leave guard, Brand switching, Campaign snapshot entry and project continuation depend on this integration. |
| `brand-profile-setup.js` | The session owns the canonical record, local draft, latest discovery, field assistance and review plans, Founder Story preflight, DNA and Avatar drafts. The mount owns Creation, detailed Journey and Profile rendering. `data-profile-key` and disclosure keys connect controls, focus restoration and tests. Existing approved-only readiness is shared with product surfaces. |
| `brand-write-contract.js`, `brand-enrichment-contract.js`, Brand API | Discovery and suggestions are scoped to Brand, Workspace and revision. Identity and evidence review use protected previews, signed tokens, explicit confirmation and canonical readback. Logo review and upload use the existing official asset routes and revision binding. |
| `brand-logo.js` | The renderer accepts only the versioned official logo endpoint and falls back to initials. Discovery candidates are separate review assets. |
| `api/generate-brand-avatar.js`, legacy Campaign controller in `app.js` | One authenticated Images call validates the PNG envelope and uploads it to Blob. The reusable Brand and Campaign paths each have separate draft, approval and readback behavior. Campaign snapshot isolation rests on retaining that split. |
| `brand-profile-setup.css`, `language.js` | Creation shares the host and semantic theme tokens. Creation-specific selectors and full-phrase translations can change its hierarchy without restyling the Profile editor. |
| BW-47, BW-49.1 and BW-49.2 checks | Existing browser and endpoint fixtures cover routed entry, protected review, specialist DNA and Avatar, read-only roles, errors and snapshots. Runtime Boot Safety runs on PostgreSQL 17.6 and 18.4. |

## Production flow

| Phase | Presentation and next action |
| --- | --- |
| Meet your brand | One website form leads to a personalized discovery summary. A description-first path remains available. The live summary distinguishes the discovered name and website from saved identity, describes research coverage, and keeps name, website and logo decisions in contextual disclosures. |
| Get to know your brand | Three compact insight rows cover what the company does, the value it creates, and who it serves. Company identity, purpose, voice, values and offers are available through topic disclosures. Eligible suggestions can be reviewed and accepted together. |
| Discover its DNA | An introduction and the existing Founder Story preflight explain how saved information shapes Brand DNA. The result leads with both archetypes and personality, followed by tone and messaging, mission and audience, visual direction and communication recommendations. Reasoning and alternatives are expandable. |
| Bring it to life | Approved DNA sits beside a portrait stage and optional direction. During generation, progress appears at the action and available images stay visible. A replacement draft includes a labeled comparison with the current approved portrait. Generation, preview reload and approval are separate actions. |
| Create together | The handoff lists only achieved milestones, with routes to the Profile and Workspace. Project setup can continue into its existing campaign. |

Home setup and new Brands use the guided shell. The Brand switcher opens the Profile overview. The Profile includes a route back into Creation and retains the detailed Journey and its specialist sections. Creation links directly to the Profile’s DNA and Avatar sections. These use the existing Brand detail page and IDs. In-app phase navigation keeps the same authorized Brand and Workspace and performs no inference. Browser history continues to reflect the app’s existing page and board routes.

## Interaction and design system

- The desktop rail shows the five phases and the saved Brand identity. Narrow layouts use five numbered controls with accessible phase names and a visible current-phase heading. The normal application shell and semantic Light and Dark Mode tokens provide the outer frame.
- Summary rows show one short saved or proposed value, explicit status and one action. A focused inline editor exposes the existing typed fields, full values, evidence, AI assistance, questions, and proposal decisions. Opening another field closes the previous editor. Escape closes the active editor and restores focus. Closing an editor retains its inputs in the active session.
- The current phase has `aria-current="step"`. Explicit phase navigation focuses its heading. Inputs keep native labels, controls are keyboard reachable, and visible text carries review, approval and error states. The portrait uses a contained image with separate treatment for progress and error. The progress animation respects reduced motion.
- Saved logo rendering uses the official, revisioned URL and initials fallback. Logo candidates appear only during review. A failed portrait preview can be reloaded without another model request.

## Transparent Avatar master

Each generation uses one OpenAI Images request with the existing `gpt-image-2.5-sunburst` model, `size: "1024x1024"`, `quality: "high"`, `output_format: "png"`, `n: 1` and `background: "transparent"`. The prompt asks for an isolated figure with clean edges and no scenery, backdrop or cast shadow. The existing provider response and PNG checks run before uploading the original bytes with `image/png`. A validated HTTPS storage URL is required for a draft. [OpenAI Images API](https://developers.openai.com/api/reference/resources/images/methods/generate)

| Status | Evidence |
| --- | --- |
| Verified deterministically | The exact request shape and prompt are asserted. A PNG containing a fully transparent pixel reaches the existing storage adapter byte-for-byte, and the handler returns a draft with the verified storage URL. The optional compatibility setting and invalid image, storage and URL outcomes are covered. |
| Expected in a configured deployment | The existing model supports the requested PNG transparency. The application preserves alpha when present and also displays valid opaque PNGs and previously approved assets. |
| Unverified live | No paid model or Blob smoke run was performed. Provider-side alpha and visual quality from a real response remain unmeasured. The runtime validates PNG structure and retains the bytes. It does not inspect every pixel for alpha. |

If a deployment cannot accept the transparency parameter, setting `BRAND_AVATAR_OPAQUE_FALLBACK=true` restores the provider-default background request and uses a restrained studio prompt. Each explicit generation still makes one request. Provider failures surface localized recovery and a safe request reference where supplied. A failed attempt retains the direction, current draft and approved asset. Approval continues to use the established write and authoritative readback flow.

## Preserved contracts and limits

Identity and field reviews preserve signed previews, explicit confirmation and canonical readback. The latest discovery record remains reusable across reloads. Phase position, uncommitted inputs and personality drafts use the existing authorized session retention. A full reload resumes from saved milestones and discovery, and the Profile restarts without uncommitted session-only drafts. Brand switches continue through the existing leave and authorization checks.

Founder Story, Profile and specialist routes, viewer roles, AI Brain, approved-only Learnings, Campaign snapshot isolation, and autosave keep their existing controllers and write paths. DNA approval does not propagate into other fields. The handoff exposes current product destinations and no speculative Avatar capabilities.

The next implementation priorities are a separately reviewed DNA-to-Profile consistency proposal, opt-in live sampling and alpha inspection in a configured environment, and Avatar placement on additional authorized brand-aware surfaces.

## Verification

- The extended BW-49 browser check covers discovery, protected identity and logo review, description fallback, returning Brands, canceled research and resume through Profile, Brand switching, compact summaries, focused input and source review, signed batch acceptance, and no generation on navigation. It covers the DNA preflight, grouped draft and approved results, specialist navigation, Avatar progress, preview recovery, approval, readback, failure retention, German errors and viewer access.
- Browser checks cover Light and Dark Mode, English and German, 768px and 320px reflow, native Chromium 200% zoom, keyboard focus and Escape, reduced motion and forced colors. The saved photo and German header have dedicated text-width assertions to catch excessive wrapping within the available width.
- `node scripts/check-bw49-2-avatar.js` passes nine tests for the provider and storage contract. `node scripts/check-brand-dna-generation-preflight.js`, `node scripts/check-founder-story-brand-dna-context.js` and `node scripts/check-bw36-22b2-real-brand-avatar.js` cover shared prerequisites and approved-only projection.
- Runtime Boot Safety was replayed locally through its initial failure and applicable subsequent checks against PostgreSQL 17.6 and 18.4 in disposable official Alpine containers with system Chromium 151. The replays used the same workflow commands with isolated local ports and continued past failures to exercise dependent product areas independently. Hosted checkout, browser installation and artifact steps are handled by GitHub Actions. The database checks cover restricted roles, legacy migration and strict privilege graphs, protected Brand writes, and the persisted discovery and tenant access regressions.

| Verified workflow area | PostgreSQL 17.6 | PostgreSQL 18.4 |
| --- | --- | --- |
| Restricted runtime, legacy upgrade, strict role graph and persisted discovery | Pass | Pass |
| BW-47.1–47.5 quality, guided Journey and specialist workflows | Pass | Pass |
| BW-49.1 and BW-49.3 creation, protected review and browser matrix | Pass | Pass |
| BW-49.2 Avatar generation and storage contract | Pass | Pass |
| BW-42 Brand Profile and independent logo workflow | Pass | Pass |
| BW-46.6 typed review and BW-36.23A protected edits, transactions and concurrency | Pass | Pass |

Additional Chromium and fixture passes cover AI Brain proposals into Brand Profile and Campaign snapshot isolation (BW-37.1C-1), approved-only Brand Learnings in Advice (BW-36.20), Profile entry and Workspace actions (BW-36.13R4R1), Brand lifecycle and project continuation (BW-36.13R5), and profile leave decisions and deletion safeguards (BW-36.13R6).

### Baseline comparison

- BW-43 fails its expanded Journey source reflow assertion on `main` at `b3308e6` and on both feature replays. The standalone BW-43 native Chromium 200% zoom check passes, as does the extended Creation zoom check.
- BW-39.1 passes signed-service checks, then its browser step exceeds the four-minute local limit on `main` and on both feature replays. BW-39.1-R1 passes on both versions.
- BW-40.1 passes deterministic reference checks, then exceeds the same local limit in the browser portion on `main` and on both feature replays.

The local replay continued past the initial BW-43 failure to cover the affected code paths. Other downstream steps in the full hosted workflow were outside this verification run. The complete hosted workflow is pending the separate PR workflow.

## Real application screenshots

The captures use the running application with fictional Northstar Toolworks research and model fixtures. The portrait comes from the approved design study. The captures verify rendering and behavior with controlled inputs.

| Screen | Capture |
| --- | --- |
| Meet your brand | [Website entry](bw49-3-brand-creation-experience-redesign/01-meet-your-brand.png) |
| Discovery result | [Discovery result](bw49-3-brand-creation-experience-redesign/02-discovery-result.png) |
| Get to know your brand | [Compact overview](bw49-3-brand-creation-experience-redesign/03-brand-overview.png) |
| Focused edit | [Field and source review](bw49-3-brand-creation-experience-redesign/04-focused-editor.png) |
| Discover its DNA | [Approved DNA](bw49-3-brand-creation-experience-redesign/05-brand-dna.png) |
| Avatar generation | [Generating](bw49-3-brand-creation-experience-redesign/06-avatar-generating.png) |
| Avatar approval | [Approved portrait](bw49-3-brand-creation-experience-redesign/07-approved-avatar.png) |
| Create together | [Workspace handoff](bw49-3-brand-creation-experience-redesign/08-create-together.png) |
| German mobile | [Overview at 320px](bw49-3-brand-creation-experience-redesign/09-german-mobile.png) |
| Dark Mode | [Approved Avatar in Dark Mode](bw49-3-brand-creation-experience-redesign/10-dark-mode.png) |

Run `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-bw49-1-brand-creation-browser.js` to reproduce them. Set `BW49_3_SCREENSHOTS` to change the output directory.

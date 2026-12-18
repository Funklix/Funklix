# BW-51.1 Smart Brand Kit

## Architecture audit

Audited `96932cb` (PR #879).

### Verified capabilities

- Canonical assets are stored in the Brand Profile's `brands.brand_core` JSONB. `brandAssets.domain`, `colors`, `typography` and `references` retain their existing formats. The working Logo's authority is its own storage key, source and revision, surfaced through the authorized Logo route and renderer. The legacy `brandAssets.logo` string has older consumers.
- Profile and guided Builder render assets through `renderVisualAssets` and the Brand Assets field card. Basic fields edit a draft of Brand Core. Advanced editing and old Canvas flows retain their own consumers, field keys, text controls and context gates. Preserve `[data-brand-visual]`, `[data-builder-field="brandAssets"]`, the legacy field keys and the Logo disclosure.
- `brand-enrichment-contract.js` validates the narrow AI proposal shape. Enrichment uses reviewed drafts, supports fill and explicit acceptance, and records field evidence separately in Brand Core. Website-first discovery also stores a bounded, revision-bound research/identity/Logo projection. A source excerpt or proposed value is evidence until accepted. Existing discovery gathers public text and Logo evidence. Its text extraction omits CSS and does not establish a visual design system.
- Profile canonical writes use the shared command contract, Workspace and Brand authorization, revision and field compare-and-set, a signed review for protected changes, transactionally recorded revisions and authoritative readback. Brand viewers and Board-only collaborators lack canonical write authority. The website endpoint also checks active application identity and accepted Workspace membership.
- Campaign Snapshots copy Brand Core at an explicit revision. Board edits and public sharing have separate boundaries. Existing snapshots remain stable until explicit sync.
- Brand Brain normalizes legacy assets under bounded context budgets. Older records preserve their original lists and strings. Both existing image routes send Brand Brain text to `gpt-image-1` and save PNG outputs to Blob. The generation route requests image-only output. The edit route provides source-image bytes and prompt text. Neither loads a specific font file, composites an official Logo, or guarantees exact type or colors. Provider compatibility and live availability require separate verification.
- Generated image storage uses public Vercel Blob. Logo uses its own private Supabase bucket and revision workflow. Document transfers and Avatar use different access and lifecycle policies. None provides a reusable private draft reference lifecycle as implemented today. The bounded raster validator and safe public retrieval primitives are reusable.

### Missing capabilities and design

The current visual asset panels have legacy swatches and links, without palette roles and ordering, real font pairing, evidence-based visual discovery, or managed media. Add a versioned `visualBrandKit` object to the existing Brand Core. Keep legacy fields editable through their compatibility surface and include compatible summaries in downstream projections. Palette order comes from array order. Font identifiers resolve through a curated, licensed catalog. Reference metadata contains safe links and opaque IDs, while private image bytes belong to a separate Brand-scoped table.

### Preservation and risks

Keep Logo routes, validation, storage, approval and mutation functions intact. Using public generated-image storage would expose private reference uploads. Persisting image bytes in Brand Core would inflate Snapshots and review history. Treat fetched styles and all labels as untrusted text, avoid third-party font downloads at runtime and restrict all website retrieval to bounded public sources. Keep old Snapshot metadata readable, and keep approved image objects available to authorized Brand users until Brand deletion so existing Snapshot references can remain stable.

## Editing and discovery

The saved Profile's existing Brand Identity & Assets topic contains the confirmed Logo and its existing management disclosure, a local identity preview, Brand Colors, Typography and Visual References. Draft edits update the preview immediately. The preview uses the first palette entry in each of the primary, accent, background and text roles. It shows a WCAG relative-luminance contrast ratio when both text and background colors are selected. Low contrast is informational. Unsaved, confirmed and sample states have distinct labels.

Palette colors accept three- or six-digit HEX and save in uppercase `#RRGGBB` form. Colors have optional labels, roles and keyboard-accessible move/remove actions. The native color input is always available. Where Chromium exposes the EyeDropper API, Pick from screen starts it from an explicit click. Unsupported and canceled screen picking leave the native options available.

The font library includes Inter, Lora, Outfit, Source Sans 3, IBM Plex Mono and Archivo Black. Heading, body and optional display roles resolve catalog IDs to real weights and normal-style Latin WOFF2 assets. Library specimens, the pairing preview and the role previews use those local resources. Font load failures have an availability message. The current variants cover English and German. Other scripts may use a system fallback. The license links point to the bundled SIL Open Font License 1.1 notices. The source packages from Fontsource are `@fontsource-variable/inter@5.3.2`, `@fontsource-variable/lora@5.3.1`, `@fontsource-variable/outfit@5.3.1`, `@fontsource-variable/source-sans-3@5.3.2`, `@fontsource/ibm-plex-mono@5.3.2` and `@fontsource/archivo-black@5.3.1`.

Color and font discovery run from explicit actions against the saved Brand website. The server inspects the static public HTML, theme-color metadata, bounded inline styles and up to two eligible same-origin stylesheets. It ranks HEX declarations using evidence such as accent and Brand variables, structural elements, repetition and theme color. Background and neutral values receive lower confidence for primary roles. Font-family declarations distinguish exact catalog matches, recognized families that need availability and licensing checks, and unavailable families. For missing fonts, users can compare bundled alternatives. No remote font binaries are requested. Candidates have source URLs and declaration evidence. Accepting or editing a candidate only changes the draft and preserves existing selections. Replace an occupied font role explicitly in the role selector.

The service enforces HTTPS, public DNS and pinned address checks, redirect policy, robots rules, cancellation, MIME restrictions and bounded reads. It neither renders JavaScript-heavy sites nor follows imports, cross-origin CSS or authenticated pages. Complex CSS values, dynamically injected styles and image-derived palettes remain outside extraction. The browser fixtures use invented CSS and demonstrate the review workflow rather than real-world detection accuracy.

## Data, authorization and deployment

`brand_core.visualBrandKit` stores version 1 with an ordered palette, up to three role-based font selections and reference metadata. Color/font source records hold a public evidence URL and declaration label. Approved status follows canonical revision and signed approval. The authoritative projection resolves font metadata and carries revision, palette, user-provided reference direction and the confirmed Logo URL when the caller provides an authorized Brand record. The original `brandAssets.colors`, `typography` and `references` retain their types and values. The previous fields remain available for review and editing, and known legacy HEX values can be copied into the managed palette individually. Enrichment proposals continue using the legacy contract.

Brand Brain retains its existing legacy fields and can add a bounded palette, a font pairing and up to six short creative-direction entries. Images, private IDs and new reference URLs do not enter that prompt projection. A Campaign Brand Snapshot captures the same kit metadata at its own source revision. Current and backup snapshots keep their copies until normal sync or restoration. Media dereferencing independently requires Brand access, so a Board share or public link does not grant access to uploaded reference bytes.

An owner, admin or editor with accepted membership in the active Workspace can stage a raster upload and submit canonical changes. The reference route stages media, resolves public previews and reads same-origin images without creating a canonical record. Existing signed Profile preview and confirm verify candidate values and referenced images. Successful approval promotes staged image rows in the same PostgreSQL transaction as the protected Brand write. The browser verifies the saved revision and Brand Core through the existing readback. Invalid input, canceled review, failed upload and revision conflict keep the draft. Reload rebases unsaved fields through the existing Profile session. Leaving the Profile uses the existing save/discard guard. Selecting or previewing a reference URL does not save it.

Gallery entries support a public image URL, a public post/page or a private upload. For eligible public pages, the service tries public Open Graph and Twitter image metadata. For an eligible direct image URL, it validates the bounded raster before showing a preview. External thumbnails stay in the current draft session. After reload, use Try public preview to request one again. Blocked sites and unavailable media keep the valid link with an explicit fallback. The service uses no credentials, arbitrary screenshot browsing or public uploads. HTML and CSS are parsed as data, and UI inputs are rendered as text.

Uploads reuse the raster signature and dimension checks used by website media retrieval. The separate private PostgreSQL table stores bounded bytes, uploader, MIME type and lifecycle timestamps. It accepts supported PNG, JPEG, GIF and extended WebP containers up to 2 MB, with dimensions from 16 to 4096 pixels. Authorization determines which Brand can write or read the media. Viewers can read approved images with Brand and Workspace access. Only the uploading editor can read an unapproved image. The service allows up to 20 staged uploads and 100 retained approved uploads per Brand to bound storage. An unapproved image expires after 24 hours and the next staging operation for the same Brand removes expired rows. A failed approval does not promote the image. Removing or replacing an approved reference retains its image for earlier Campaign Snapshots. Brand deletion cascades to its media.

Apply [the additive migration](../../migrations/20261217_bw51_1_brand_kit_media.sql) after the existing runtime-role and Brand Discovery migrations, before making the application release available. Use the existing migration operator. Verify the table, RLS policy, and restricted grants before enabling upload and review in the deployed app.

```sql
SELECT c.relrowsecurity,
       has_table_privilege('brand_knowledge_runtime', c.oid, 'SELECT') AS runtime_read,
       has_table_privilege('anon', c.oid, 'SELECT') AS anonymous_read,
       has_table_privilege('authenticated', c.oid, 'SELECT') AS browser_read
FROM pg_class c
WHERE c.oid = 'public.brand_kit_media'::regclass;

SELECT policyname, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'brand_kit_media';
```

Expect RLS and runtime read to be true and both browser reads to be false. The runtime policy restricts SQL sessions to `tendra_app_runtime`. A deployment rollback can restore the previous application while retaining the additive media table and saved Brand Core. Leave approved media and Snapshots available through the next deployment. An operator can remove only expired unapproved rows in brands that no longer receive uploads with the following maintenance query.

```sql
DELETE FROM public.brand_kit_media
WHERE approved_at IS NULL AND created_at < now() - interval '24 hours';
```

## Visual-generation integration

BW-51.3 can read the authorized Profile kit or the applicable Campaign Snapshot at its source revision. Pass creative guidance such as palette roles, Brand DNA, campaign context, visual mood and approved reference direction as bounded input. Translate deterministic requirements separately into renderer inputs: resolved font file and weight, exact text strings, HEX colors, and an authorized official Logo asset and placement coordinates. Image generation should supply the artwork layer. Deterministic compositing should own text, fonts, color overlays and Logo placement.

The existing generation and posting-visual routes use `gpt-image-1` and upload PNG outputs. Their Brand Brain text can use the bounded kit context, while generated lettering and exact visual identity remain nondeterministic. The image-edit route's existing external source input deserves a separate authorization and bounded retrieval audit. Live provider health was outside this local verification. Custom font upload would need private scoped storage, parser validation, licensing attestation and a glyph/fallback policy. Future work can also add measured website detection coverage and rules for retiring approved media once no retained Snapshot uses it.

## Verification and screenshots

The Chromium flow uses English and German, light and dark themes, keyboard controls, forced colors, reduced motion, a 320 CSS pixel viewport and native 200% zoom. Controls keep visible focus and minimum touch targets, and reference images have accessible labels. `npm run check:bw51.1` runs the focused contract and Chromium suites. The restricted-runtime PostgreSQL suite exercises the migration, signed session, approved versus staged reads, failed and canceled writes, stale revisions, retention, private permissions and unchanged Campaign Snapshots. Existing BW-42 Logo tests cover storage, permissions, upload, replacement and readback. The Browser workflow also checks the independently rendered Logo and verifies its revision and media writes remain unchanged across kit approval.

The local restricted-runtime suite passed all 60 groups on PostgreSQL 17.6 and 18.4. The first hosted run reached the historical Brand Profile entry test, whose unqualified file-input selector selected both Logo and reference uploads. The test now targets the existing Logo field key. Its original upload, retry, permission and Snapshot assertions still apply. Newer Chromium also reproduced a race in the historical replacement fixture when it used an obsolete Logo revision for the controlled error test. The fixture now uses the confirmed revision and dispatches both error events explicitly.

The following images show actual Chromium renders using local, invented Brand and website fixtures. They include an upload and a supported thumbnail through controlled media fixtures. Media policy and database storage are verified separately.

| View | Capture |
| --- | --- |
| Brand Kit overview | [01](bw51-1-smart-brand-kit/01-brand-kit-overview.png) |
| Website color candidates | [02](bw51-1-smart-brand-kit/02-website-color-candidates.png) |
| Palette editor | [03](bw51-1-smart-brand-kit/03-palette-editor.png) |
| Eyedropper fallback | [04](bw51-1-smart-brand-kit/04-eyedropper-fallback.png) |
| Font library | [05](bw51-1-smart-brand-kit/05-type-library.png) |
| Font pairing | [06](bw51-1-smart-brand-kit/06-font-pairing.png) |
| Reference gallery | [07](bw51-1-smart-brand-kit/07-reference-gallery.png) |
| Upload result | [08](bw51-1-smart-brand-kit/08-upload-result.png) |
| Public thumbnail | [09](bw51-1-smart-brand-kit/09-public-thumbnail.png) |
| Link without thumbnail | [10](bw51-1-smart-brand-kit/10-link-without-thumbnail.png) |
| Protected review | [11](bw51-1-smart-brand-kit/11-protected-save-review.png) |
| Confirmed after readback and reload | [12](bw51-1-smart-brand-kit/12-confirmed-after-readback.png) |
| German mobile | [13](bw51-1-smart-brand-kit/13-german-mobile.png) |
| Dark mode | [14](bw51-1-smart-brand-kit/14-dark-mode.png) |
| Native Chromium 200% zoom | [15](bw51-1-smart-brand-kit/15-native-200-percent.png) |

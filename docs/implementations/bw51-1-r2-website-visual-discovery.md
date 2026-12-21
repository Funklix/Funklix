# BW-51.1 R2 website visual discovery

## TLDR reproduction

The investigation started at `404ae0bd88307cada6b98775eaef4ef51de5282a`, the current `main` when work began. The production report for `https://www.tl-dr.tv/` said “Website styling is unavailable. You can still add colors and fonts manually.” On that revision, this message could follow a robots, DNS, transport, redirect, content type, size or timeout error. Failed optional stylesheet requests could also disappear from the response. The message and the checked-in code do not identify which stage failed in production.

The Cloud environment denied outbound HTTP to both public probe destinations. A normal HTTPS request to each site's `robots.txt` returned a CONNECT 403 at the Cloud proxy before an origin response. The application's DNS-pinned probe independently stopped on the robots request before receiving HTML.

| Public probe | First failed stage in this environment | Live color and typography result |
| --- | --- | --- |
| `https://www.tl-dr.tv/` | DNS resolution during the robots request | Neither verified |
| `https://www.wikipedia.org/` | DNS timeout during the robots request | Neither verified |

There was no final HTML URL, origin HTTP status, stylesheet reference list, CSS declaration sample or live candidate score to record. The production failure remains unconfirmed. Robots exclusion, domain redirects, CSS formats and JavaScript-injected styles are distinct possibilities until a permitted live probe or a production trace identifies the stage.

Run `node scripts/probe-bw51-1-r2-discovery.js` in an environment that permits DNS-pinned HTTPS to the two sites and their required public stylesheet hosts. It runs the application scanner with robots checks and no production credentials, strips queries and fragments from logged resource URLs, and reports observed status, content type, redirects, evidence and scores. It exits unsuccessfully if either site fails to yield both colors and a family beyond system defaults.

## Static extraction
A before/after probe against the same synthetic HTML listed `reset.css`, `vendor.css` and `main.css` in that order. The baseline requested the first two files and returned zero colors and zero fonts. R2 requested `main.css` first and returned `#345ED6` (primary, score 12), `#D4896E` (navigation text, score 5), Inter (body, score 9) and Lora (heading, score 8). These are fixture results.


The baseline read up to two linked same-origin stylesheets, recognized simple three- and six-digit HEX colors and looked mainly at direct `font-family` declarations. R2 ranks linked and preloaded styles by their likelihood of carrying site styles, deduplicates URLs and checks up to six candidates. Same-origin assets come first. If those assets and HTML leave a category without usable evidence, discovery can check up to two separately hosted stylesheets. A page may redirect between the saved host and its bare or `www` form after the redirected path is checked against that origin's robots policy. Other cross-origin redirects fail closed. Stylesheets and robots remain pinned to their original origins through redirects.

The document limit is 256 KiB. Each CSS response is limited to 256 KiB compressed and decompressed, and the scanner processes up to 768 KiB of CSS in total. The scanner bounds HTML tags, stylesheet references, redirects, declarations, variable expansion and requests. The discovery deadline is 10.5 seconds inside the route's 14-second deadline. A stylesheet has up to 2.1 seconds to respond, and a crawl delay over 500 ms prevents optional requests from that origin. The retrieval layer validates HTTPS, DNS and each redirect destination. Connections use the validated IP. URLs with credentials, private destinations and sensitive query keys are excluded. The scanner does not load scripts, font binaries, images or CSS-embedded asset URLs.

PostCSS's recovery parser reads structure without executing styles. It reads supported HEX, RGB/RGBA, HSL/HSLA and OKLCH colors, including channel and alpha forms. OKLCH conversion clamps out-of-gamut channels to sRGB. Alpha is preserved in discovery swatches. The existing palette stores solid six-digit HEX, and the review labels the conversion before explicit adoption. Transparent values are excluded. Evidence from brand, primary and accent variables, CTA backgrounds and authored foreground/background usage informs suggested roles. Repetition adds a capped score so ubiquitous black and white surfaces do not automatically outrank brand signals.

Simple variable references can resolve against the same rule, unambiguous `:root` or `html` definitions or a resolvable fallback. Ambiguous values, cycles and unsupported computed values do not become candidates. Typography uses the first declared family, font variables, heading and body selectors and `@font-face` metadata. It distinguishes exact bundled families, known or site-declared families requiring availability and licensing review, unknown families and system defaults. Unsupported families never become an adoptable bundled font.

This is static evidence. The scanner does not evaluate the cascade, media applicability, selector matches, synthetic runtime aliases, stylesheets discovered only through JavaScript, imports declared solely within CSS, gradient stops, advanced color expressions or font licensing. A valid stylesheet can still be unavailable because of content negotiation, access policy, size or timing.

## API and Brand Kit

The response identifies complete, color-only, font-only, empty, restricted, timeout and potentially runtime-rendered outcomes. Safe diagnostics carry the failed stage and category, stylesheet discovery and retrieval counts, parser counts and candidate counts. Fatal failures and partial warnings use a correlation ID. The API validates candidate evidence before responding and the UI validates each candidate before rendering. Discovery is a read at the requested revision. The successful response rechecks authorization, and scanning only updates the suggestion list.

The Brand Assets interface shows the saved website, scan progress and cancel control. It renders available candidates even when the other category is empty or a stylesheet failed. Swatches and font candidates carry website evidence and suggested use. The empty palette offers website discovery and manual addition. An untouched HEX field has no validation error, and invalid input or a save attempt surfaces the associated field error. Adoption updates the selected draft collection. The existing revision check, signed preview, explicit confirmation and authoritative readback protect canonical persistence. The Logo subsystem, existing canonical values and reference paths use their existing implementations.

## Fallback evaluation

A Vercel function that launches an ordinary browser can load target-controlled requests through frames, redirects, scripts, workers and other browser networking. The existing DNS-pinned HTTP helper does not enforce those requests from a browser process. A production renderer would require its own isolated, credential-free worker with enforced egress, robots and redirect handling for each permitted destination, disabled downloads, filesystem and metadata isolation, plus time, memory, network and concurrency limits. A future worker could collect computed foreground, background, font family, font weight and selected variable values for representative elements. Production uses static discovery while this deployment boundary is absent.

Raster reference previews validate image data for their existing purpose. A future image fallback could sample a confirmed Logo or separately approved public raster in an isolated decoder, then label the results as image-derived suggestions. A logo palette can be monochrome or variant-specific, and template or photograph dominants need not be intended brand colors. R2 leaves Logo and reference pathways intact and makes no typography inference from pixels.

## Verification

Run the deterministic API and real-app Chromium fixture with `npm run check:bw51.1:r2`. The CSS fixture puts the primary bundle beyond the baseline's two-link cutoff and covers alpha, modern colors, font variables, metadata, deduplication, separate robots, redirects, malformed input, missing variables, restricted origins, partial results and timeouts. The browser fixture uses the application UI and protected write handlers with a simulated database and local website evidence. Screenshots are labeled as fixtures.

| Application fixture state | Screenshot |
| --- | --- |
| Empty palette and explicit add controls | [Empty palette](bw51-1-r2-website-visual-discovery/01-fixture-empty-palette.png) |
| Rated website color suggestions | [Color discovery](bw51-1-r2-website-visual-discovery/02-fixture-color-discovery.png) |
| Bundled and site-declared font suggestions | [Font suggestions](bw51-1-r2-website-visual-discovery/03-fixture-font-suggestions.png) |
| Signed preview of adopted candidates | [Candidate review](bw51-1-r2-website-visual-discovery/04-fixture-candidate-review.png) |
| Confirmed and read back | [Saved Brand Kit](bw51-1-r2-website-visual-discovery/05-fixture-saved-brand-kit.png) |
| Color-only discovery | [Partial success](bw51-1-r2-website-visual-discovery/06-fixture-partial-status.png) |
| German at 320 pixels | [German mobile](bw51-1-r2-website-visual-discovery/07-fixture-german-320px.png) |
| Restricted styles in dark mode | [Dark mode error](bw51-1-r2-website-visual-discovery/08-fixture-restricted-dark-mode.png) |

Runtime Boot Safety includes the dedicated deterministic and Chromium suite in both PostgreSQL jobs. Its R2 artifacts retain the fixture screenshots, including the native 200% zoom run.

The initial hosted run stopped at the exact package inventory assertion because the CSS parser and converter were new. The dependency checks now enumerate their pinned versions where the inventory is versioned, and the historical test pins cover those revised inventories. Local checks passed for the session, Workspace schema, compact bar, Canvas toolbar and backfill boundaries, plus website URL policy, retrieval, retrieval diagnostics and HTML extraction.

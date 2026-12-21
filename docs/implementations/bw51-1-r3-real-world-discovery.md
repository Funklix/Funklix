# BW-51.1 R3 real-world website discovery

## Root cause and live reproduction

The isolated GitHub Actions runner reached [TLDR](https://www.tl-dr.tv/) on December 21, 2026. Its read-only probe reproduced the size failure against the R2 scanner from `main` at `1e1a9a1f46bcba5220602ac3c3cd30ac30a6c16e`, then ran R3 against the same URL. The Codex Cloud proxy returned CONNECT 403 before reaching TLDR, so it was unsuitable for the live test. The complete measured results are in the [manual workflow run](https://github.com/Funklix/Funklix/actions/runs/50793050766) and [job annotations](https://github.com/Funklix/Funklix/actions/runs/50793050766/job/156747888048).

| Resource | Observation | Result |
| --- | --- | --- |
| `/robots.txt` | HTTP 200, `text/plain` | Public HTML and the same-origin stylesheet were permitted. |
| Main HTML, R2 | 42,153 compressed bytes read. The decoder observed at least 262,145 decompressed bytes. The cap was 262,144 bytes. | `decompressed_too_large` at `decompression` during `html_retrieval`. R2 handed no HTML to the visual extractor, so it had no style evidence and attempted no CSS. |
| Main HTML, R3 | HTTP 200, `text/html`. The decoder reported the same lower bound and retained a 262,144-byte prefix. | The prefix exposed three inline styles and two stylesheet URLs. The response recorded partial coverage. |
| Same-origin Astro stylesheet, R3 | HTTP 200, `text/css`. 31,650 compressed bytes read and 188,530 decoded bytes. | The stylesheet fit within both limits. R3 extracted useful colors and typography. |
| Google Fonts stylesheet | Linked from the HTML prefix. | R3 skipped this optional third-party request because first-party evidence covered both categories. |

The decoder stopped at the bound, so 262,145 is a lower bound for the full HTML size. The original size error came from decompressing the main document before parsing it. The stylesheet was within budget.

## Live candidates

The following declarations all came from the [TLDR Astro stylesheet](https://www.tl-dr.tv/_astro/BaseLayout.S1nddwg3.css).

| Color | Suggested role | CSS declaration |
| --- | --- | --- |
| `#D1B2FF` | Accent | `--color-ext-accent` |
| `#8D7AFF` | Accent | `--color-app-accent` |
| `#8D7AFF1F` | Accent | `--color-app-accent-faint` |
| `#55128A` | Accent | `background-color` |
| `#16161C` | Background | `--color--background` |
| `#F1E8FF` | Text | `--color--text` |
| `#D9C0FF` | Additional | `--color--highlight` |
| `#FAF7FF` | Additional | `--color--superhighlight` |
| `#1B1B20` | Additional | `--color--surface` |
| `#FFFFFF` | Text | `color` |

| Font family | Suggested use | Availability |
| --- | --- | --- |
| Inter Variable | Body and heading | Recognized. The UI can show bundled Inter as a labeled preview. |
| N27 | Body | Recognized. Availability and licensing require review. |
| Quinn | Heading and body | Recognized. Availability and licensing require review. |
| Geist Mono | Body | Website declaration detected. Unavailable in the bundled catalog. |
| Times New Roman | Body | Recognized. Availability and licensing require review. |
| Geist | Body | Website declaration detected. Unavailable in the bundled catalog. |

The probe surfaced eight typography suggestions across six families, all from `font-family` declarations. The accent, background and text colors and the named typography are sufficient for user review. The live result was `colors_and_fonts_partial`. Exact font installation, licensing, the full cascade and the colors and typography outside the analyzed resources remain unverified. These measurements come from the hosted scanner. A deployed Vercel UI session was outside this verification.

## Retrieval and data integrity

Discovery opts into streaming prefixes for HTML and linked CSS. The shared reader still requires full responses for existing research callers and robots policies. Its strict `response_too_large` branch detects a declared or observed transfer above the byte cap. Its strict `decompressed_too_large` branch detects decoded content above its separate cap. In visual-prefix mode, the reader stops or destroys the stream when the transfer or decoded limit is reached, records the triggering boundary, and returns the usable prefix. A truncated compressed stream can yield a prefix only when the reader itself caused the transfer cutoff. Other decoding errors still fail closed.

The HTML and per-stylesheet limits stay at 256 KiB for transfer and decoded content. The aggregate CSS budget stays at 768 KiB. Discovery retains its 10.5-second budget, a maximum of six stylesheet attempts, up to two external attempts, three redirects per resource, six retained font families in the bundled catalog, and the existing per-request and DNS deadlines. The scanner prioritizes relevant same-origin bundles, then considers optional external resources when first-party evidence lacks a category. The CSS parser ignores a clipped terminal declaration and caps traversal at 32,000 nodes, 48 levels and 12,000 declarations. Rules for public DNS, pinned sockets, redirects, robots policy and HTTPS are still enforced. Font binaries, scripts and nested CSS asset URLs are never fetched during discovery.

Partial and failure logs carry the correlation ID, stage, stable size code, resource kind, observed byte counts, configured limits and retained candidate counts when available. They omit response bodies, raw URLs, IP addresses, credentials and query values. The manually dispatched probe has an explicit two-origin HTTPS allowlist, uses no production credentials, and runs independently of normal CI.

The scanner first uses static HTML, metadata and CSS, then bounded CSS prefixes. If an otherwise permitted scan leaves a category empty, a still-current accepted Brand Profile citation can contribute an explicitly historical suggestion. A color needs both a literal quoted HEX and a matching current saved value. A historical font needs an exact quoted family from the bundled catalog. Existing evidence from unrelated origins and edited decisions is excluded. Manual palette and bundled font selection are always available.

The existing reference image pipeline validates upload and thumbnail formats. Logo-derived suggestions would require a separately bounded raster pixel decoder and clear provenance for the sampled approved Logo. A renderer would require a credential-free isolated worker, controlled DNS and per-request egress, robots and redirect enforcement, filesystem and metadata isolation, and bounds on page execution, memory, subrequests and concurrency.

Discovery stays read-only. Adding a candidate edits only the chosen Brand Kit collection in the draft. The existing signed preview, explicit confirmation, revision checks, Brand isolation and authoritative readback apply to saved changes. The Logo approval and upload code, reference write boundaries, and Campaign Snapshot contract were preserved.

## Brand Kit interface

The existing Brand Assets navigation opens a compact palette, rendered font pairing, approved Logo preview and reference gallery. The discovery action shows progress with cancellation. Review uses swatches and known bundled samples, with candidate provenance under disclosures. Larger result sets disclose the remaining candidates on demand. Palette input fields appear in focused edit mode, and an untouched empty HEX field has no invalid styling. The review-and-save action appears when there is a draft to confirm.

These screenshots use the real app and deterministic TLDR fixtures. They are separate from the live network evidence.

| Fixture | Before | After |
| --- | --- | --- |
| Empty Brand Kit | [R2](bw51-1-r3-real-world-discovery/before-empty.png) | [R3](bw51-1-r3-real-world-discovery/after-empty.png) |
| Candidate review | [R2](bw51-1-r3-real-world-discovery/before-review.png) | [R3 partial scan](bw51-1-r3-real-world-discovery/after-review.png) |
| Confirmed state | | [Readback](bw51-1-r3-real-world-discovery/after-saved.png) |
| Responsive checks | | [German at 320px](bw51-1-r3-real-world-discovery/after-german-320px.png), [native 200% zoom](bw51-1-r3-real-world-discovery/after-native-200-percent.png) |

## Regression results

Local checks passed for the shared retrieval and diagnostics contracts, BW-51.1 and R1/R2/R3, BW-50.1 Chromium, BW-50.2, BW-50.3, and Living Workspace BW-36.22B1 and B3. Browser checks exercised keyboard activation, disabled and invalid states, evidence disclosures, draft adoption and signed confirmation, candidate cancellation, light and dark themes, forced colors, English and German, tablet, 320px and native 200% zoom. The R3 network checks cover oversized HTML and optional CSS, the two separate byte limits, compressed streaming, corrupted streams, retained candidates, unavailable results, timeouts, old evidence and cancellation.

Hosted Runtime Boot Safety runs the existing regression matrix and the new R3 checks on PostgreSQL 17.6 and 18.4. The manual [TLDR probe](https://github.com/Funklix/Funklix/actions/runs/50793050766) completed successfully.

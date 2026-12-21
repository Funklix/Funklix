'use strict';

const dns = require('node:dns').promises;
const { setTimeout: delay } = require('node:timers/promises');
const kit = require('../brand-kit-contract');
const enrichment = require('../brand-enrichment-contract');
const { attribute, readTag, decodeEntities } = require('./_html-text-extractor');
const { robotsPolicy } = require('./_brand-domain-research');
const { retrieveWebsiteText, WebsiteRetrievalError, responseSize } = require('./_website-retrieval');
const { retrievePublicImage } = require('./_website-image-retrieval');
const { validateWebsiteUrl, isPublicAddress, resolvePublicAddresses, WebsitePolicyError } = require('./_website-url-policy');
const { parseCandidates, MAX_CSS, TOTAL_CSS, completeCssPrefix } = require('./_brand-kit-css');

const MAX_STYLESHEETS = 6;
const MAX_EXTERNAL = 2;
const DISCOVERY_MS = 10500;
const MAX_DOCUMENT = 256 * 1024;
const bounded = { timeoutMs: 4800, maxRedirects: 3, maxResponseBytes: MAX_DOCUMENT, maxDecompressedBytes: MAX_DOCUMENT };
const evidenceUrl = value => {
  const url = new URL(value);
  url.search = '';
  url.hash = '';
  return url.href;
};
function safeUrl(input) {
  const approved = kit.publicLink(input);
  if (!approved) throw Object.assign(new Error('INVALID_URL'), { code: 'INVALID_URL' });
  return validateWebsiteUrl(approved);
}
async function publicLookup(host, options) {
  const controller = new AbortController();
  let addresses;
  try {
    addresses = await Promise.race([
      dns.lookup(host, options),
      delay(2500, null, { signal: controller.signal }).then(() => { throw Object.assign(new Error('Public DNS lookup timed out'), { code: 'ETIMEDOUT' }); })
    ]);
  } finally { controller.abort(); }
  // Exclude non-global and transition IPv6 ranges in addition to the shared policy.
  if (addresses.some(({ address, family }) => !isPublicAddress(address)
    || family === 6 && (!/^[23][\da-f]{3}:/i.test(address) || /^(?:2001:[0-1]?[\da-f]{1,2}:|2002:)/i.test(address)))) {
    throw Object.assign(new Error('unsafe_destination'), { code: 'unsafe_destination' });
  }
  return addresses;
}
async function permitted(url, deps, signal, discovery = false) {
  const retrieve = deps.retrieve || retrieveWebsiteText;
  const lookup = deps.lookup || publicLookup;
  const options = { ...bounded, allowedOrigin: url.origin, lookup, signal };
  if (discovery) options.isAllowed = target => !!kit.publicLink(target.href);
  let policy;
  try {
    const { internalDocument } = await retrieve(url.origin + '/robots.txt', { ...options, documentType: 'robots' });
    policy = robotsPolicy(internalDocument);
  } catch (error) {
    if (![404, 410].includes(error.httpStatus)) throw error;
    policy = robotsPolicy('');
  }
  // One resource per origin when a site requests a longer crawl delay.
  const allowed = value => value.origin === url.origin && !!kit.publicLink(value.href) && policy.allowed(value);
  if (!discovery && !allowed(url)) throw Object.assign(new Error('robots_disallowed'), { code: 'robots_disallowed' });
  return { ...options, isAllowed: allowed, delay: policy.delay };
}
function htmlStyles(html, partial = false) {
  const styles = [], links = [], theme = [];
  const lower = html.toLowerCase();
  let title = '', thumbnail = '', restricted = false, scripts = false, base = '';
  let cursor = 0, count = 0, bounded = false;
  for (; cursor < html.length && count < 7000; count++) {
    const start = html.indexOf('<', cursor);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      cursor = end < 0 ? html.length : end + 3;
      continue;
    }
    const tag = readTag(html, start);
    cursor = tag.end;
    if (partial && tag.raw.length !== cursor - start - 2) break;
    const name = tag.raw.match(/^\s*([\w-]+)/)?.[1]?.toLowerCase();
    if (name === 'script') scripts = true;
    if (['script', 'style', 'title', 'template', 'noscript'].includes(name)) {
      const end = lower.indexOf('</' + name, cursor);
      const content = html.slice(cursor, end < 0 ? html.length : end);
      if (name === 'style') {
        bounded ||= styles.length >= 24 || content.length > MAX_CSS;
        if (styles.length < 24) {
          const prefix = content.slice(0, MAX_CSS);
          styles.push((partial && end < 0) || prefix.length < content.length ? completeCssPrefix(prefix) : prefix);
        }
      }
      if (name === 'title' && !title) title = content.slice(0, 240);
      cursor = end < 0 ? html.length : end;
    }
    if (!name) continue;
    const inline = attribute(tag.raw, 'style');
    if (inline) {
      bounded ||= inline.length > 2000 || styles.length >= 40;
      if (styles.length < 40) styles.push(`${name} { ${inline.length > 2000 ? completeCssPrefix(inline.slice(0, 2000)) : inline} }`);
    }
    if (name === 'base' && !base) base = attribute(tag.raw, 'href');
    if (name === 'link') {
      const rel = attribute(tag.raw, 'rel').toLowerCase().split(/\s+/);
      const preload = rel.includes('preload') && attribute(tag.raw, 'as').toLowerCase() === 'style';
      const stylesheet = rel.includes('stylesheet') && !rel.includes('alternate');
      const media = attribute(tag.raw, 'media').toLowerCase();
      if ((stylesheet || preload) && !/^print(?:\s|$)/.test(media)) {
        if (links.length < 48) links.push({ href: attribute(tag.raw, 'href'), preload: !stylesheet, media });
        else bounded = true;
      }
    }
    if (name !== 'meta') continue;
    const key = (attribute(tag.raw, 'property') || attribute(tag.raw, 'name')).toLowerCase();
    const content = attribute(tag.raw, 'content');
    if (key === 'theme-color' && theme.length < 4) theme.push(content);
    if (key === 'og:title') title = content.slice(0, 240);
    if (['og:image', 'og:image:secure_url', 'twitter:image'].includes(key) && !thumbnail) thumbnail = content;
    if (['robots','funklix-website-text'].includes(key) && /(?:^|[\s,])(?:none|noimageindex)(?:$|[\s,])/i.test(content)) restricted = true;
  }
  return { styles, links, theme, scripts, base, bounded: bounded || count >= 7000, title: decodeEntities(title).replace(/[\x00-\x1f\x7f<>]/g, ' ').trim().slice(0, 100), thumbnail, restricted };
}
function discoveryIssue(error, stage, signal) {
  const code = error?.code;
  const status = error?.httpStatus;
  const redirect = error?.diagnostics?.stage === 'redirect';
  let category;
  if (code === 'INVALID_URL') category = 'invalid_url';
  else if (signal?.aborted || code === 'timeout' || code === 'request_cancelled' || error?.cause?.code === 'ETIMEDOUT') category = 'timeout';
  else if (['source_restricted', 'robots_disallowed', 'unsafe_destination'].includes(code)
    || error?.cause?.code === 'unsafe_destination' || [401, 403, 429, 451].includes(status)) category = 'restricted';
  else if (['out_of_scope', 'redirect_loop', 'invalid_redirect', 'too_many_redirects'].includes(code)
    || redirect && error instanceof WebsitePolicyError) category = 'redirect_rejected';
  else if (code === 'unsupported_content_type') category = 'unsupported_content_type';
  else if (['response_too_large', 'decompressed_too_large'].includes(code)) category = 'resource_limit';
  else if (code === 'dns_failed') category = 'network';
  else if (error instanceof WebsiteRetrievalError) category = 'network';
  else if (error instanceof WebsitePolicyError) category = 'restricted';
  else category = 'service';
  const failureStage = code === 'dns_failed' || error?.diagnostics?.stage === 'dns_validation' ? 'dns_resolution'
    : category === 'unsupported_content_type' ? 'content_type_validation'
      : (redirect && stage !== 'robots_policy') || category === 'redirect_rejected' ? 'redirect_handling' : stage;
  const sizeIssue = category === 'resource_limit' ? {
    code,
    resourceType: stage === 'robots_policy' ? 'robots' : stage === 'stylesheet_retrieval' ? 'stylesheet' : 'html',
    retrievalStage: error?.diagnostics?.stage,
    ...responseSize(error?.diagnostics)
  } : {};
  return { stage: failureStage, category, ...sizeIssue, ...(Number.isInteger(status) && status >= 100 && status <= 599 ? { httpStatus: status } : {}) };
}

function prefixIssue(response, stage, resourceType, evidenceSourcesBefore) {
  return {
    stage, resourceType, category: 'resource_limit', code: response.limitCode,
    retrievalStage: response.stage, ...responseSize(response), evidenceSourcesBefore,
    prefixRetained: true
  };
}

function stylesheetLinks(links, base, origin) {
  const sheets = new Map();
  for (const { href, preload, media } of links) {
    if (!href) continue;
    let url;
    try { url = safeUrl(new URL(href, base).href); } catch { continue; }
    const sameOrigin = url.origin === origin;
    const asset = url.pathname.toLowerCase();
    const priority = Number(!preload) * 4 + Number(!media || media === 'all' || media === 'screen') * 2
      + Number(/(?:main|global|site|app|style|theme|brand|font|index)/.test(asset)) * 3
      - Number(/(?:vendor|reset|normalize|icons|print)/.test(asset)) * 4;
    const existing = sheets.get(url.href);
    if (!existing || priority > existing.priority) sheets.set(url.href, { url, sameOrigin, priority });
  }
  return [...sheets.values()].sort((a, b) => b.priority - a.priority);
}

async function discover(input, deps = {}, parentSignal) {
  const signal = AbortSignal.any([AbortSignal.timeout(DISCOVERY_MS), ...(parentSignal ? [parentSignal] : [])]);
  const retrieve = deps.retrieve || retrieveWebsiteText;
  const warnings = [];
  const diagnostics = { method: 'static', stylesheetReferences: 0, stylesheetAttempts: 0, stylesheetResponses: 0, warnings };
  let url, page, pageStyles, stage = 'url_normalization';
  const policies = new Map();
  async function policyFor(target) {
    if (!policies.has(target.origin)) {
      // Check destination-independent robots first, then apply its rules to each resource.
      policies.set(target.origin, permitted(target, deps, signal, true));
    }
    const policy = await policies.get(target.origin);
    if (!policy.isAllowed(target)) throw new WebsiteRetrievalError('robots_disallowed', 'The resource is excluded by robots policy.');
    return policy;
  }
  try {
    url = safeUrl(input);
    stage = 'robots_policy';
    const options = await policyFor(url);
    const pagePolicies = new Map([[url.origin, options]]);
    stage = 'html_retrieval';
    const site = url.hostname.replace(/^www\./, '');
    page = await retrieve(url.href, { ...options, includeHtml: true, allowEmpty: true,
      includeResponseMetadata: true, visualPrefix: true,
      isAllowed: target => !!pagePolicies.get(target.origin)?.isAllowed(target),
      async beforeRedirect(target) {
        if (!kit.publicLink(target.href) || target.hostname.replace(/^www\./, '') !== site) {
          throw new WebsiteRetrievalError('out_of_scope', 'The webpage redirects outside the discovery site.');
        }
        stage = 'robots_policy';
        const policy = await policyFor(target);
        pagePolicies.set(target.origin, policy);
        // Keep the redirect within robots limits without waiting on long delays.
        if (policy.delay > 500) throw new WebsiteRetrievalError('source_restricted', 'The crawl delay exceeds the discovery budget.');
        await delay(policy.delay, undefined, { signal });
        stage = 'html_retrieval';
        return true;
      }
    });
    diagnostics.pageResponse = page.internalResponse;
    stage = 'html_parsing';
    pageStyles = htmlStyles(page.internalHtml, !!page.internalResponse?.limitCode);
    if (page.internalResponse?.limitCode) warnings.push(prefixIssue(page.internalResponse, 'html_retrieval', 'html', 0));
    if (pageStyles.bounded) warnings.push({ stage, category: 'resource_limit', code: 'html_parse_budget' });
    diagnostics.inlineStyles = pageStyles.styles.length;
    diagnostics.themeColors = pageStyles.theme.length;
  } catch (error) {
    error.discoveryIssue = discoveryIssue(error, stage, signal);
    if (error.discoveryIssue.category === 'resource_limit') error.discoveryIssue.evidenceSourcesBefore = 0;
    throw error;
  }

  const pageUrl = evidenceUrl(page.source.url);
  const pageOrigin = new URL(pageUrl).origin;
  const sources = pageStyles.styles.map(css => ({ css, url: pageUrl, kind: 'HTML' }));
  const theme = pageStyles.theme.map(value => ({ value, url: pageUrl }));
  let base = page.source.url;
  if (pageStyles.base) {
    try { base = safeUrl(new URL(pageStyles.base, base).href).href; } catch { /* Use the response URL. */ }
  }
  const stylesheets = stylesheetLinks(pageStyles.links, base, pageOrigin);
  diagnostics.stylesheetReferences = stylesheets.length;
  diagnostics.stylesheetHosts = [...new Set(stylesheets.map(({ url }) => url.hostname))].slice(0, 12);
  let remaining = TOTAL_CSS - sources.reduce((sum, { css }) => sum + Buffer.byteLength(css), 0);
  let external = 0;
  const attempted = new Set();
  const evidenceSources = () => sources.length + theme.length;
  const retrieved = new Set();

  async function scanSheets(sheets) {
    for (const { url: sheet, sameOrigin } of sheets) {
      if (diagnostics.stylesheetAttempts >= MAX_STYLESHEETS || remaining <= 0 || signal.aborted) break;
      if (retrieved.has(sheet.href)) continue;
      if (!sameOrigin && external++ >= MAX_EXTERNAL) break;
      attempted.add(sheet.href);
      diagnostics.stylesheetAttempts++;
      let stage = 'robots_policy';
      try {
        const options = await policyFor(sheet);
        if (options.delay > 500) throw new WebsiteRetrievalError('source_restricted', 'The crawl delay exceeds the discovery budget.');
        await delay(options.delay, undefined, { signal });
        stage = 'stylesheet_retrieval';
        const bytes = Math.min(remaining, MAX_CSS);
        const result = await retrieve(sheet.href, { ...options, documentType: 'stylesheet', timeoutMs: 2100,
          maxResponseBytes: bytes, maxDecompressedBytes: bytes, visualPrefix: true, includeResponseMetadata: true,
          isAllowed: target => options.isAllowed(target)
        });
        const response = result.internalResponse;
        const partial = !!response?.limitCode;
        if (partial) warnings.push(prefixIssue(response, stage, 'stylesheet', evidenceSources()));
        remaining -= Math.min(bytes, response?.decompressedBytes ?? Buffer.byteLength(result.internalDocument));
        retrieved.add(result.source.url);
        diagnostics.stylesheetResponses++;
        sources.push({ css: result.internalDocument, url: evidenceUrl(result.source.url), kind: 'CSS', partial });
      } catch (error) {
        const issue = discoveryIssue(error, stage, signal);
        if (issue.category === 'resource_limit') issue.evidenceSourcesBefore = evidenceSources();
        warnings.push(issue);
      }
    }
  }

  await scanSheets(stylesheets.filter(sheet => sheet.sameOrigin));
  let findings = parseCandidates(sources, theme, diagnostics);
  // Only contact third-party stylesheet hosts if first-party evidence is insufficient.
  if (!findings.colors.length || !findings.fonts.some(font => font.status !== 'system')) {
    const before = sources.length;
    await scanSheets(stylesheets.filter(sheet => !sheet.sameOrigin));
    if (sources.length !== before) findings = parseCandidates(sources, theme, diagnostics);
  }
  if (signal.aborted && !warnings.some(warning => warning.category === 'timeout')) {
    warnings.push({ stage: 'stylesheet_retrieval', category: 'timeout' });
  }
  parentSignal?.throwIfAborted();
  const omitted = stylesheets.filter(({ url }) => !attempted.has(url.href) && !retrieved.has(url.href)).length;
  diagnostics.stylesheetOmissions = omitted;
  if (omitted) warnings.push({ stage: 'stylesheet_selection', category: 'resource_limit', code: 'stylesheet_scope', omitted });
  if (diagnostics.bounded) warnings.push({ stage: 'css_parsing', category: 'resource_limit', code: 'css_parse_budget' });
  diagnostics.coverage = warnings.length ? 'partial' : 'all_selected_resources';
  const { colors, fonts } = findings;
  const fontsFound = fonts.some(font => font.status !== 'system');
  const outcome = colors.length && fontsFound ? warnings.length ? 'colors_and_fonts_partial' : 'complete'
    : colors.length ? 'colors_only' : fontsFound ? 'fonts_only'
      : warnings.find(warning => warning.category === 'restricted') ? 'restricted'
        : warnings.find(warning => warning.category === 'timeout') ? 'timeout'
          : warnings.length && !diagnostics.stylesheetResponses && !sources.length ? 'styles_unavailable'
            : pageStyles.scripts && !diagnostics.declarations ? 'rendering_may_be_required' : 'no_candidates';
  return { ...findings, sourceUrl: pageUrl, outcome, diagnostics };
}
const REVIEWED_EVIDENCE = 'Previously reviewed website evidence';

function withReviewedEvidence(result, core) {
  const wantsColors = !result.colors.length;
  const wantsFonts = !result.fonts.some(font => font.status !== 'system');
  if ((!wantsColors && !wantsFonts) || result.outcome === 'restricted' || result.outcome === 'timeout') return result;
  const ledger = core?.[enrichment.KEY];
  if (ledger?.version !== enrichment.VERSION) return result;
  const record = enrichment.acceptedRecord(ledger.fields?.brandAssets);
  if (record?.classification !== 'website_supported' || record.userEdited || !Array.isArray(record.evidence)) return result;

  const sameSite = url => new URL(url).hostname.replace(/^www\./, '');
  const host = sameSite(result.sourceUrl);
  const claims = record.evidence.slice(0, 10).flatMap(entry => {
    const link = kit.publicLink(entry?.url);
    if (!link || sameSite(link) !== host || entry.origin !== 'brand-domain-research/v1' || entry.classification !== 'website_supported'
      || typeof entry.excerpt !== 'string' || entry.excerpt.length > 300) return [];
    return [{ excerpt: entry.excerpt, source: { url: evidenceUrl(link), evidence: REVIEWED_EVIDENCE } }];
  });
  const retainedColors = record.value?.colors;
  const currentColors = core.brandAssets?.colors;
  const colors = [];
  if (wantsColors && Array.isArray(retainedColors) && Array.isArray(currentColors)) {
    const saved = new Set(currentColors.slice(0, 100).map(kit.hex));
    for (const claim of claims) {
      for (const token of claim.excerpt.match(/#[\da-f]{3}(?:[\da-f]{3})?\b/gi) || []) {
        const hex = kit.hex(token);
        if (!saved.has(hex) || !retainedColors.slice(0, 100).some(value => kit.hex(value) === hex)
          || colors.some(candidate => candidate.hex === hex)) continue;
        colors.push({ hex, role: 'additional', source: claim.source, score: 1 });
        if (colors.length === 10) break;
      }
      if (colors.length === 10) break;
    }
  }
  const typography = record.value?.typography;
  const font = typeof typography === 'string' && typography === core.brandAssets?.typography && kit.fontMatch(typography.trim());
  const claim = wantsFonts && font && claims.find(({ excerpt }) => excerpt.trim().toLowerCase() === typography.trim().toLowerCase());
  if (!colors.length && !claim) return result;
  return { ...result, outcome: 'historical_evidence',
    colors: colors.length ? colors : result.colors,
    fonts: claim ? [{ family: font.name, fontId: font.id, status: 'supported', role: 'body', source: claim.source, score: 1 }] : result.fonts };
}

async function reference(input, type, deps = {}, signal) {
  const url = safeUrl(input);
  const lookup = deps.lookup || publicLookup;
  const retrieve = deps.retrieve || retrieveWebsiteText;
  const image = deps.image || retrievePublicImage;
  try { await resolvePublicAddresses(url.hostname, lookup); }
  catch (error) {
    if (error.code !== 'dns_failed' || error.cause?.code === 'unsafe_destination') throw error;
    return { url: url.href, title: '', thumbnail: null };
  }
  let title = '', thumbnail = null;
  try {
    const options = await permitted(url, deps, signal);
    let target = url;
    if (type === 'page') {
      const page = await retrieve(url.href, { ...options, includeHtml: true, allowEmpty: true, includeImagePolicy: true });
      const meta = htmlStyles(page.internalHtml);
      title = meta.title;
      if (!meta.thumbnail || meta.restricted || page.internalPolicy?.noimageindex) return { url: url.href, title, thumbnail };
      target = safeUrl(new URL(meta.thumbnail, page.source.url).href);
    }
    // Page and image retrieval use separate policy checks for different origins.
    const approved = target.origin === url.origin ? options : await permitted(target, deps, signal);
    if (!approved.isAllowed(target) || type === 'page' && approved.delay > 500) return { url: url.href, title, thumbnail };
    if (type === 'page') await delay(approved.delay, undefined, { signal });
    const result = await image(target.href, { lookup, signal, isAllowed: approved.isAllowed });
    thumbnail = { mime: result.mimeType, base64: result.buffer.toString('base64') };
  } catch { signal?.throwIfAborted(); }
  return { url: url.href, title, thumbnail };
}
module.exports = { discover, withReviewedEvidence, reference, parseCandidates, htmlStyles, safeUrl, discoveryIssue };

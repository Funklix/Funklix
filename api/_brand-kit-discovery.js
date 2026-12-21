'use strict';

const dns = require('node:dns').promises;
const { setTimeout: delay } = require('node:timers/promises');
const kit = require('../brand-kit-contract');
const { attribute, readTag, decodeEntities } = require('./_html-text-extractor');
const { robotsPolicy } = require('./_brand-domain-research');
const { retrieveWebsiteText } = require('./_website-retrieval');
const { retrievePublicImage } = require('./_website-image-retrieval');
const { validateWebsiteUrl, isPublicAddress, resolvePublicAddresses } = require('./_website-url-policy');

const MAX_CSS = 128 * 1024;
const TOTAL_CSS = 384 * 1024;
const MAX_DOCUMENT = 256 * 1024;
const bounded = { timeoutMs: 4800, maxRedirects: 3, maxResponseBytes: MAX_DOCUMENT, maxDecompressedBytes: MAX_DOCUMENT };
const evidenceUrl = value => {
  const url = new URL(value);
  url.search = '';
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
      delay(2500, null, { signal: controller.signal }).then(() => { throw new Error('Public DNS lookup timed out'); })
    ]);
  } finally { controller.abort(); }
  // Exclude non-global and transition IPv6 ranges in addition to the shared policy.
  if (addresses.some(({ address, family }) => !isPublicAddress(address)
    || family === 6 && (!/^[23][\da-f]{3}:/i.test(address) || /^(?:2001:[0-1]?[\da-f]{1,2}:|2002:)/i.test(address)))) {
    throw Object.assign(new Error('unsafe_destination'), { code: 'unsafe_destination' });
  }
  return addresses;
}
async function permitted(url, deps, signal) {
  const retrieve = deps.retrieve || retrieveWebsiteText;
  const lookup = deps.lookup || publicLookup;
  const options = { ...bounded, allowedOrigin: url.origin, lookup, signal };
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
  if (!allowed(url)) throw Object.assign(new Error('robots_disallowed'), { code: 'robots_disallowed' });
  return { ...options, isAllowed: allowed, delay: policy.delay };
}
function htmlStyles(html) {
  const styles = [], links = [], theme = [];
  const lower = html.toLowerCase();
  let title = '', thumbnail = '', restricted = false;
  for (let cursor = 0, count = 0; cursor < html.length && count < 7000; count++) {
    const start = html.indexOf('<', cursor);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      cursor = end < 0 ? html.length : end + 3;
      continue;
    }
    const tag = readTag(html, start);
    cursor = tag.end;
    const name = tag.raw.match(/^\s*([\w-]+)/)?.[1]?.toLowerCase();
    if (['script', 'style', 'title', 'template', 'noscript'].includes(name)) {
      const end = lower.indexOf('</' + name, cursor);
      const content = html.slice(cursor, end < 0 ? html.length : end);
      if (name === 'style' && styles.length < 24) styles.push(content.slice(0, MAX_CSS));
      if (name === 'title' && !title) title = content.slice(0, 240);
      cursor = end < 0 ? html.length : end;
    }
    if (!name) continue;
    const inline = attribute(tag.raw, 'style');
    if (inline && styles.length < 40) styles.push(`${name} { ${inline.slice(0, 2000)} }`);
    if (name === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(attribute(tag.raw, 'rel')) && links.length < 12) {
      links.push(attribute(tag.raw, 'href'));
    }
    if (name !== 'meta') continue;
    const key = (attribute(tag.raw, 'property') || attribute(tag.raw, 'name')).toLowerCase();
    const content = attribute(tag.raw, 'content');
    if (key === 'theme-color' && theme.length < 4) theme.push(content);
    if (key === 'og:title') title = content.slice(0, 240);
    if (['og:image', 'og:image:secure_url', 'twitter:image'].includes(key) && !thumbnail) thumbnail = content;
    if (['robots','funklix-website-text'].includes(key) && /(?:^|[\s,])(?:none|noimageindex)(?:$|[\s,])/i.test(content)) restricted = true;
  }
  return { styles, links, theme, title: decodeEntities(title).replace(/[\x00-\x1f\x7f<>]/g, ' ').trim().slice(0, 100), thumbnail, restricted };
}
function withoutComments(css) {
  const segments = [];
  let cursor = 0;
  while (cursor < css.length) {
    const start = css.indexOf('/*', cursor);
    if (start < 0) { segments.push(css.slice(cursor)); break; }
    segments.push(css.slice(cursor, start));
    const end = css.indexOf('*/', start + 2);
    if (end < 0) break;
    cursor = end + 2;
  }
  return segments.join(' ');
}
function parseCandidates(sources, theme = []) {
  const colors = new Map(), fonts = new Map();
  function add(map, key, item, score) {
    const existing = map.get(key);
    if (!existing) map.set(key, { item, score, strongest: score });
    else {
      existing.score += Math.min(score, 2);
      if (score > existing.strongest) {
        existing.item = item;
        existing.strongest = score;
      }
    }
  }
  for (const { value, url } of theme) {
    const color = /^#[a-f\d]{3,6}$/i.test(value) && kit.hex(value);
    if (color) add(colors, color, { hex: color, role: 'additional', source: { url, evidence: 'theme-color' } }, 6);
  }
  let remaining = TOTAL_CSS;
  for (const { css, url, kind } of sources) {
    // Declarations are evidence only. No CSS is injected, interpreted, or followed.
    if (remaining <= 0) break;
    const source = css.slice(0, Math.min(remaining, MAX_CSS));
    remaining -= source.length;
    const content = withoutComments(source);
    for (const match of content.matchAll(/([^{}]{0,180})\{([^{}]{1,3000})\}/g)) {
      const [, selector, body] = match;
      const structural = /(?:\bnav\b|\bheader\b|\bbutton\b|\bbtn\b)/i.test(selector);
      for (const declaration of body.split(';')) {
        const colon = declaration.indexOf(':');
        if (colon < 0) continue;
        const property = declaration.slice(0, colon).trim().toLowerCase();
        const value = declaration.slice(colon + 1).replace(/\s*!important\s*$/i, '').trim();
        if (property === 'font-family' && !/@font-face/i.test(selector)) {
          const family = value.split(',')[0].trim().replace(/^(['"])(.*?)\1$/, '$2');
          if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(family)
            || /^(?:inherit|initial|unset|revert|sans-serif|serif|monospace|system-ui|cursive|fantasy|ui-\w+)$/i.test(family)) continue;
          const match = kit.fontMatch(family);
          const role = /(?:\bh[1-6]\b|heading|title)/i.test(selector) ? 'heading' : 'body';
          add(fonts, family.toLowerCase(), { family, fontId: match?.id ?? null,
            status: match ? 'supported' : /^(?:Arial|Helvetica|Georgia|Verdana|Times New Roman|Roboto|Open Sans|Montserrat)$/i.test(family) ? 'recognized' : 'unavailable',
            role, source: { url, evidence: 'font-family' } }, role === 'heading' || /\bbody\b/.test(selector) ? 5 : 2);
          continue;
        }
        const custom = property.startsWith('--') && /color|brand|primary|accent|background/.test(property);
        if (!custom && !['color', 'background', 'background-color', 'border-color'].includes(property)) continue;
        const color = /^#[a-f\d]{3,6}$/i.test(value) && kit.hex(value);
        if (!color) continue;
        const role = /accent/.test(property) || structural && property.startsWith('background') ? 'accent'
          : /primary|brand/.test(property) ? 'primary' : /secondary/.test(property) ? 'secondary'
          : /background/.test(property) ? 'background' : property === 'color' ? 'text' : 'additional';
        const neutral = ['#FFFFFF', '#000000'].includes(color);
        add(colors, color, { hex: color, role, source: { url, evidence: kind + ' · ' + property.slice(0, 70) } },
          Math.max(1, (custom ? 8 : structural ? 5 : 2) - (neutral ? 3 : 0)));
      }
    }
  }
  const top = map => [...map.values()].sort((a, b) => b.score - a.score).slice(0, 10).map(entry => entry.item);
  return { colors: top(colors), fonts: top(fonts) };
}
async function discover(input, deps = {}, signal) {
  const url = safeUrl(input);
  const retrieve = deps.retrieve || retrieveWebsiteText;
  const options = await permitted(url, deps, signal);
  const page = await retrieve(url.href, { ...options, includeHtml: true, allowEmpty: true });
  const pageUrl = evidenceUrl(page.source.url);
  const pageStyles = htmlStyles(page.internalHtml);
  const sources = pageStyles.styles.map(css => ({ css, url: pageUrl, kind: 'HTML' }));
  const visited = new Set();
  for (const href of pageStyles.links) {
    if (!href || visited.size >= 2 || options.delay > 500) break;
    let sheet;
    try { sheet = safeUrl(new URL(href, page.source.url).href); } catch { continue; }
    if (!options.isAllowed(sheet) || visited.has(sheet.href)) continue;
    visited.add(sheet.href);
    try {
      await delay(options.delay, undefined, { signal });
      const result = await retrieve(sheet.href, { ...options, documentType: 'stylesheet',
        maxResponseBytes: MAX_CSS, maxDecompressedBytes: MAX_CSS });
      sources.push({ css: result.internalDocument, url: evidenceUrl(result.source.url), kind: 'CSS' });
    } catch { signal?.throwIfAborted(); }
  }
  return { ...parseCandidates(sources, pageStyles.theme.map(value => ({ value, url: pageUrl }))), sourceUrl: pageUrl };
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
module.exports = { discover, reference, parseCandidates, htmlStyles, safeUrl };

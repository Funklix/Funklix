'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { gzipSync, deflateSync, brotliCompressSync } = require('node:zlib');
const { discover, parseCandidates, withReviewedEvidence } = require('../api/_brand-kit-discovery');
const { retrieveWebsiteText } = require('../api/_website-retrieval');

const site = 'https://brand.example/';
const cap = 256 * 1024;
const css = ':root{--brand-primary:oklch(62.7955% 0.257683 29.2339)}body{font-family:Inter,sans-serif}';
const type = (body, contentType = 'text/html', headers = {}) => ({ body, headers: { 'content-type': contentType, ...headers } });

function transport(routes) {
  const calls = [];
  const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
  const deps = {
    lookup,
    retrieve(href, options) {
      return retrieveWebsiteText(href, {
        lookup, ...options,
        requestImpl(requestOptions, respond) {
          const url = 'https://' + requestOptions.hostname + requestOptions.path;
          const spec = url === site + 'robots.txt' ? type('User-agent: *\nAllow: /', 'text/plain') : routes[url];
          assert(spec, 'Unexpected destination ' + url);
          const request = new EventEmitter();
          request.end = () => {
            calls.push(url);
            if (spec.wait) {
              requestOptions.signal.addEventListener('abort', () => request.emit('error', requestOptions.signal.reason), { once: true });
              return;
            }
            const raw = Buffer.from(spec.body);
            const chunks = [];
            for (let offset = 0; offset < raw.length; offset += 16384) chunks.push(raw.subarray(offset, offset + 16384));
            const response = Readable.from(chunks);
            response.headers = spec.headers;
            response.statusCode = 200;
            respond(response);
          };
          return request;
        }
      });
    }
  };
  return { calls, ...deps };
}

async function prefixes() {
  const head = '<meta name="theme-color" content="#135"><link rel="stylesheet" href="/main.css">';
  const html = head + ' '.repeat(cap - head.length - 8) + '<link rel="stylesheet" href="/never.css">';
  const before = css + 'h1{color:';
  const bigCss = css + ' '.repeat(cap - before.length - 4) + 'h1{color:#abcdefff}';
  const f = transport({
    [site]: type(html, 'text/html', { 'content-length': Buffer.byteLength(html) }),
    [site + 'main.css']: type(gzipSync(bigCss), 'text/css', { 'content-encoding': 'gzip' })
  });
  const result = await discover(site, f);
  assert.deepEqual(f.calls, [site + 'robots.txt', site, site + 'main.css']);
  assert.equal(result.outcome, 'colors_and_fonts_partial');
  assert.equal(result.diagnostics.coverage, 'partial');
  assert(result.fonts.some(font => font.family === 'Inter' && font.source.url === site + 'main.css'));
  assert(result.colors.some(color => color.hex === '#FF0000'));
  assert(!result.colors.some(color => color.hex === '#AABBCC'));
  const [htmlWarning, cssWarning] = result.diagnostics.warnings;
  assert.equal(htmlWarning.code, 'response_too_large');
  assert.equal(htmlWarning.resourceType, 'html');
  assert.equal(htmlWarning.retrievalStage, 'response_stream');
  assert.equal(htmlWarning.declaredBytes, Buffer.byteLength(html));
  assert.equal(htmlWarning.maxResponseBytes, cap);
  assert.equal(cssWarning.resourceType, 'stylesheet');
  assert.equal(cssWarning.retrievalStage, 'decompression');
  assert.equal(cssWarning.code, 'decompressed_too_large');
  assert.equal(cssWarning.evidenceSourcesBefore, 1);
  assert.equal(cssWarning.decompressedBytes, cap + 1);
  assert.equal(cssWarning.maxDecompressedBytes, cap);

  await assert.rejects(f.retrieve(site, { maxResponseBytes: cap }), { code: 'response_too_large' });
  await assert.rejects(f.retrieve(site + 'main.css', { documentType: 'stylesheet', maxDecompressedBytes: cap }),
    { code: 'decompressed_too_large' });
}

async function encodings() {
  for (const [encoding, compress] of [['gzip', gzipSync], ['deflate', deflateSync], ['br', brotliCompressSync]]) {
    const compact = compress(css + 'x'.repeat(cap));
    const f = transport({ [site]: type(compact, 'text/css', { 'content-encoding': encoding }) });
    const output = await f.retrieve(site, { documentType: 'stylesheet', visualPrefix: true,
      includeResponseMetadata: true, maxResponseBytes: cap, maxDecompressedBytes: cap });
    assert(output.internalDocument.startsWith(css), encoding);
    assert.equal(Buffer.byteLength(output.internalDocument), cap, encoding);
    assert.equal(output.internalResponse.limitCode, 'decompressed_too_large', encoding);
  }
  const raw = gzipSync(css + Array.from({ length: 3000 }, (_, i) => i.toString(36)).join(' '));
  const f = transport({ [site]: type(raw, 'text/css', { 'content-encoding': 'gzip' }) });
  const output = await f.retrieve(site, { documentType: 'stylesheet', visualPrefix: true,
    includeResponseMetadata: true, maxResponseBytes: raw.length - 10, maxDecompressedBytes: cap });
  assert(output.internalDocument.startsWith(css));
  assert.equal(output.internalResponse.limitCode, 'response_too_large');

  const invalid = transport({ [site]: type(raw.subarray(0, -10), 'text/css', { 'content-encoding': 'gzip' }) });
  await assert.rejects(invalid.retrieve(site, { documentType: 'stylesheet', visualPrefix: true }), { code: 'invalid_encoding' });
}

async function unavailableAndCancel() {
  const html = '<link rel="stylesheet" href="/optional.css">';
  const optional = type('/*' + 'x'.repeat(cap), 'text/css');
  const f = transport({ [site]: type(html), [site + 'optional.css']: optional });
  const result = await discover(site, f);
  assert.equal(result.diagnostics.coverage, 'partial');
  assert.deepEqual(result.colors, []);
  assert.deepEqual(result.fonts, []);
  assert.equal(result.diagnostics.warnings[0].code, 'response_too_large');

  const g = transport({ [site]: { wait: true } });
  const controller = new AbortController();
  const task = discover(site, g, controller.signal);
  const cancel = setTimeout(() => controller.abort(), 50);
  try { await assert.rejects(task, error => error.discoveryIssue?.category === 'timeout' || error.name === 'AbortError'); }
  finally { clearTimeout(cancel); }
  await assert.rejects(g.retrieve(site, { timeoutMs: 20, visualPrefix: true }), { code: 'timeout' });
}

function candidateQualityAndFallback() {
  const hints = parseCandidates([{ url: site, kind: 'CSS', css: `
    :root{--color-brand-facebook:#1877f2;--color-app-accent:#8d7aff;--font-weight-normal:400;
      --font-body:"Inter Variable",sans-serif}body{font-family:400}
  ` }]);
  assert.deepEqual(hints.colors.map(item => item.hex), ['#8D7AFF']);
  assert.deepEqual(hints.fonts.map(item => item.family), ['Inter Variable']);
  const result = { colors: [], fonts: [], sourceUrl: site, outcome: 'no_candidates' };
  const assets = { colors: ['#CBA', '#123456'], typography: 'Inter' };
  const entry = { classification: 'website_supported', origin: 'brand-domain-research/v1', url: site + 'style?discard=1' };
  const record = { decision: 'accepted', classification: 'website_supported', value: structuredClone(assets),
    evidence: [{ ...entry, excerpt: 'Accent #CBA' }, { ...entry, url: 'https://other.example/', excerpt: '#123456' },
      { ...entry, excerpt: 'Inter' }] };
  const core = { brandAssets: assets, _profileEvidence: { version: 'brand-enrichment/v1', fields: { brandAssets: record } } };
  const initial = structuredClone(core);
  const review = withReviewedEvidence(result, core);
  assert.equal(review.outcome, 'historical_evidence');
  assert.deepEqual(review.colors.map(color => color.hex), ['#CCBBAA']);
  assert.equal(review.fonts[0].family, 'Inter');
  assert.equal(review.colors[0].source.url, site + 'style');
  assert.equal(review.colors[0].source.evidence, 'Previously reviewed website evidence');
  assert.deepEqual(core, initial);
  assert.deepEqual(withReviewedEvidence({ ...result, outcome: 'restricted' }, core).colors, []);
  record.userEdited = true;
  assert.equal(withReviewedEvidence(result, core), result);
}

(async () => {
  await prefixes();
  await encodings();
  await unavailableAndCancel();
  candidateQualityAndFallback();
  console.log('BW-51.1 R3 transfer and decoding boundaries, partial candidates and cancellation passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

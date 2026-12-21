'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { discover, parseCandidates } = require('../api/_brand-kit-discovery');
const { retrieveWebsiteText } = require('../api/_website-retrieval');
const { createHandler } = require('../api/brands/[id]/brand-kit');
const { B, W } = require('./fixtures/bw36-13r5-local-runtime');

const site = 'https://brand.example/';
const www = 'https://www.brand.example/';
const cdn = 'https://assets.example/';
const content = (body, type = 'text/html') => ({ body, headers: { 'content-type': type } });
const css = body => content(body, 'text/css');
const robots = (rules = '') => content('User-agent: *\n' + rules, 'text/plain');
const redirect = location => ({ status: 301, headers: { location } });

function fixture(routes, customLookup) {
  const calls = [];
  const lookups = [];
  const get = (href, options) => retrieveWebsiteText(href, {
    ...options,
    timeoutMs: 700,
    requestImpl(requestOptions, respond) {
      const url = 'https://' + requestOptions.hostname + requestOptions.path;
      const response = routes[url];
      assert(response, 'Unexpected destination ' + url);
      calls.push(url);
      const req = new EventEmitter();
      req.end = () => {
        if (response.timeout) {
          requestOptions.signal.addEventListener('abort', () => req.emit('error', requestOptions.signal.reason), { once: true });
        } else if (response.error) {
          req.emit('error', Object.assign(new Error('fixture transport'), { code: response.error }));
        } else {
          const stream = Readable.from([Buffer.from(response.body || '')]);
          stream.headers = response.headers || {};
          stream.statusCode = response.status || 200;
          respond(stream);
        }
      };
      return req;
    }
  });
  const deps = {
    retrieve: get,
    async lookup(host, options) {
      assert(options.all);
      lookups.push(host);
      return customLookup?.(host) || [{ address: '93.184.216.34', family: 4 }];
    }
  };
  return { calls, lookups, deps };
}

async function parse() {
  const f = fixture({
    [site + 'robots.txt']: robots(),
    [site]: content(`<meta name="theme-color" content="#c83">
      <link rel="stylesheet" href="/reset.css">
      <link rel="stylesheet" href="/vendor.css">
      <link rel="stylesheet" href="/styles/main.css">
      <link rel="preload" as="style" href="/styles/main.css">
      <link rel="stylesheet" href="/optional.css">
      <link rel="stylesheet" href="/print.css" media="print">
      <script><link rel="stylesheet" href="/hidden.css"></script>`),
    [site + 'reset.css']: css('body{margin:0}'),
    [site + 'vendor.css']: css('main{padding:0}'),
    [site + 'optional.css']: { status: 403 },
    [site + 'styles/main.css']: css(`
      :root {
        --brand-base: #123456;
        --brand-primary: var(--brand-base);
        --brand-accent: rgb(10 20 30 / 75%);
        --brand-secondary: rgba(25, 45, 70, .5);
        --font-body: "Inter", sans-serif;
        --brand-broken: var(--missing);
        --brand-loop: var(--brand-loop);
      }
      @font-face { font-family: "Studio Sans"; src: url(/private.woff2); }
      body { background: hsl(120deg 100% 50%); color: #12345688; font-family: var(--font-body); }
      h1 { font-family: Lora, serif; color: hsla(240, 100%, 50%, .5); }
      .promo { font-family: AnotherFamily, Arial; }
      nav { color: oklch(70% 0.1 40); }
      button.primary { background-color: var(--missing, rgb(220, 100, 25)); }
      footer { color: var(--scoped); font-family: system-ui; }
      .elsewhere { --scoped: #ffccfe; }
      .local { --local: #aabbcc; color: var(--local) }
      .transparent { color: #1230; }
      .malformed { bad; color: rgb(1 2); color: #ff00ff; /* unfinished
    `)
  });
  const result = await discover(site, f.deps);
  assert.equal(result.outcome, 'colors_and_fonts_partial');
  assert.equal(result.diagnostics.pageResponse.contentType, 'text/html');
  assert.equal(result.diagnostics.stylesheetReferences, 4);
  assert.equal(result.diagnostics.stylesheetAttempts, 4);
  assert.equal(result.diagnostics.stylesheetResponses, 3);
  assert.deepEqual(result.diagnostics.warnings, [{ stage: 'stylesheet_retrieval', category: 'restricted', httpStatus: 403 }]);
  assert.equal(f.calls[2], site + 'styles/main.css', 'Main bundle outranks the first two links');
  assert.equal(f.calls.filter(url => url.endsWith('main.css')).length, 1, 'Preloaded links are deduplicated');
  const finds = Object.fromEntries(result.colors.map(item => [item.hexWithAlpha || item.hex, item]));
  for (const value of ['#CC8833', '#123456', '#0A141EBF', '#192D4680', '#00FF00', '#0000FF80', '#12345688', '#DC6419', '#AABBCC']) {
    assert(finds[value], value);
  }
  assert.equal(finds['#123456'].role, 'primary');
  assert(finds['#123456'].score > finds['#00FF00'].score);
  assert(result.fonts.some(font => font.family === 'Inter' && font.status === 'supported' && font.role === 'body'));
  assert(result.fonts.some(font => font.family === 'Lora' && font.status === 'supported' && font.role === 'heading'));
  assert(result.fonts.some(font => font.family === 'Studio Sans' && font.status === 'recognized'));
  assert(result.fonts.some(font => font.family === 'AnotherFamily' && font.status === 'unavailable'));
  assert(result.fonts.some(font => font.family === 'system-ui' && font.status === 'system'));
  assert(result.fonts.every(font => font.family !== 'Arial'), 'Only the first family supplies name evidence');

  const modern = parseCandidates([{ url: site, kind: 'CSS', css: 'nav{color: oklch(62.7955% 0.257683 29.2339)}' }]);
  assert.equal(modern.colors[0].hex, '#FF0000');
  const malformed = parseCandidates([{ url: site, kind: 'CSS',
    css: '.one{bad; color:rgb(1 2); background-color:#123; color:var(--unknown); border-color:#00ff0000;' }]);
  assert.deepEqual(malformed.colors.map(color => color.hex), ['#112233']);
  const scoped = parseCandidates([{ url: site, kind: 'CSS',
    css: ':root{--x:#faa}@media (prefers-color-scheme:dark){:root{--x:#dee}} body{color:var(--x)}.scope{--y:#ada}.other{color:var(--y)}' }]);
  assert.deepEqual(scoped.colors, []);
  const layered = parseCandidates([{ url: site, kind: 'CSS',
    css: '@layer theme{:root,:host{--tone:#baf}}.primary{background:var(--tone)}' }]);
  assert.equal(layered.colors[0].hex, '#BBAAFF');
}

async function retrieval() {
  let f = fixture({
    [site + 'robots.txt']: robots(),
    [site]: redirect(www),
    [www + 'robots.txt']: robots(),
    [www]: content(`<link rel="stylesheet" href="${cdn}style.css?rev=12"><style>body{color:#112233}</style>`),
    [cdn + 'robots.txt']: { status: 404 },
    [cdn + 'style.css?rev=12']: css('@font-face{font-family: Studio Serif;src:url(/never.woff2)}')
  });
  let result = await discover(site, f.deps);
  assert.equal(result.sourceUrl, www);
  assert.equal(result.outcome, 'complete');
  assert.equal(result.diagnostics.pageResponse.redirects, 1);
  assert.deepEqual(result.diagnostics.stylesheetHosts, ['assets.example']);
  assert.equal(result.fonts[0].source.url, cdn + 'style.css');
  assert.deepEqual(f.calls, [site + 'robots.txt', site, www + 'robots.txt', www, cdn + 'robots.txt', cdn + 'style.css?rev=12']);

  f = fixture({ [site + 'robots.txt']: robots('Disallow: /private') });
  await assert.rejects(discover(site + 'private', f.deps), { discoveryIssue: { category: 'restricted', stage: 'robots_policy' } });
  assert.equal(f.calls.length, 1);

  f = fixture({ [site + 'robots.txt']: robots(), [site]: redirect('https://unrelated.example/') });
  await assert.rejects(discover(site, f.deps), { discoveryIssue: { category: 'redirect_rejected', stage: 'redirect_handling' } });
  assert.deepEqual(f.lookups, ['brand.example', 'brand.example']);

  f = fixture({ [site + 'robots.txt']: robots(), [site]: content('{}', 'application/json') });
  await assert.rejects(discover(site, f.deps), { discoveryIssue: { category: 'unsupported_content_type', stage: 'content_type_validation' } });
  f = fixture({ [site + 'robots.txt']: robots(), [site]: { error: 'ECONNRESET' } });
  await assert.rejects(discover(site, f.deps), { discoveryIssue: { category: 'network', stage: 'html_retrieval' } });
  f = fixture({}, () => { throw Object.assign(new Error('fixture'), { code: 'ENOTFOUND' }); });
  await assert.rejects(discover(site, f.deps), { discoveryIssue: { category: 'network', stage: 'dns_resolution' } });
  f = fixture({ [site + 'robots.txt']: { timeout: true } });
  await assert.rejects(discover(site, f.deps), { discoveryIssue: { category: 'timeout', stage: 'robots_policy' } });

  f = fixture({
    [site + 'robots.txt']: robots(),
    [site]: content(`<link rel="stylesheet" href="${cdn}style.css"><link rel="stylesheet" href="/slow.css"><style>a{color:#020}</style>`),
    [site + 'slow.css']: { timeout: true }
  }, host => host === 'assets.example' ? [{ address: '10.0.0.2', family: 4 }] : null);
  result = await discover(site, f.deps);
  assert.equal(result.outcome, 'colors_only');
  assert(result.diagnostics.warnings.some(warning => warning.category === 'timeout'));
  assert(result.diagnostics.warnings.some(warning => warning.category === 'restricted'));
  assert(!f.calls.some(url => url.startsWith(cdn)));

  for (const [body, outcome] of [
    ['<script src="/runtime.js"></script>', 'rendering_may_be_required'],
    ['<style>body{font-family:Inter}</style>', 'fonts_only'],
    ['<style>body{color:var(--unknown)}</style>', 'no_candidates']
  ]) {
    f = fixture({ [site + 'robots.txt']: robots(), [site]: content(body) });
    assert.equal((await discover(site, f.deps)).outcome, outcome);
  }
}

async function responseBoundary() {
  const canonical = { brand_core: { website: site, visualBrandKit: {
    version: 1, palette: [{ hex: '#abcdef' }], fonts: [{ id: 'inter' }], references: [{ id: B }]
  } } };
  const saved = structuredClone(canonical);
  async function invoke(deps) {
    const headers = {};
    const res = {
      setHeader(key, value) { headers[key] = value; }, status(status) { this.statusCode = status; return this; },
      json(body) { this.body = body; }
    };
    const handler = createHandler({
      authorize: async () => canonical,
      session: () => ({ email: 'editor@example.test' }),
      website: deps
    });
    await handler({ method: 'POST', query: { id: B }, body: { action: 'discover', workspaceId: W, revision: 1 } }, res);
    assert.match(headers['X-Brand-Kit-Discovery-Id'], /^[a-f\d-]{36}$/);
    return res;
  }
  const f = fixture({ [site + 'robots.txt']: robots(), [site]: content('<style>main{background:#ffe}</style>') });
  for (let run = 0; run < 2; run++) {
    const res = await invoke(f.deps);
    assert.equal(res.body.outcome, 'colors_only');
    assert.deepEqual(canonical, saved);
  }
  const res = await invoke(fixture({ [site + 'robots.txt']: { status: 403 } }).deps);
  assert.equal(res.statusCode, 422);
  assert.equal(res.body.issue.category, 'restricted');
  assert.deepEqual(canonical, saved);
}

(async () => {
  await parse();
  await retrieval();
  await responseBoundary();
  console.log('BW-51.1 R2 CSS extraction, bounded retrieval, diagnostics and read-only responses passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

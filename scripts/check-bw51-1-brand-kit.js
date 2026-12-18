'use strict';

const assert = require('node:assert/strict');
const { B, W, png } = require('./fixtures/bw36-13r5-local-runtime');
const kit = require('../brand-kit-contract');
const { discover, reference, safeUrl } = require('../api/_brand-kit-discovery');
const { uploadBuffer } = require('../api/_brand-kit-media');
const { createHandler } = require('../api/brands/[id]/brand-kit');
const writes = require('../brand-write-contract');
const { normalizeBrandBrainData, buildBrandBrainContext } = require('../api/_brand-brain-context');
const enrichment = require('../brand-enrichment-contract');

const imageId = '12345678-4321-4321-8321-000000000001';
const website = 'https://brand.example/';
const html = `<html><title>Fixture Brand</title><meta name="theme-color" content="#431877">
  <meta property='og:image' content='/example.png'>
  <link rel="stylesheet" href="/brand.css"><link rel="stylesheet" href="https://other.example/unsafe.css">
  <style>body { color: #242424; background-color: #fff; font-family: "Inter", sans-serif; }
  .primary-btn { background: #e58b24; } h1 { font-family: "Lora"; } .theme {font-family: UnknownFace; }
  :root { --brand-primary: #235a87; --brand-accent: #1dd2a5; } </style>
  <script>body { color: #FF0000; }</script>
  <h2 style="font-family: Georgia"></h2></html>`;
function fixture() {
  const calls = [];
  return {
    calls,
    async lookup() { return [{ address: '93.184.216.34', family: 4 }]; },
    async retrieve(url, options) {
      calls.push(url);
      assert.equal(new URL(url).origin, options.allowedOrigin);
      assert(options.maxResponseBytes <= 256 * 1024);
      if (url.endsWith('robots.txt')) return { internalDocument: 'User-agent: *\nDisallow: /internal' };
      assert(options.isAllowed(new URL(url)));
      if (options.documentType === 'stylesheet') return { source: { url }, internalDocument: ':root { --brand-primary: #235a87; }' };
      return { source: { url }, internalHtml: html };
    },
    async image(url, options) {
      calls.push(url);
      assert(options.isAllowed(new URL(url)));
      assert(!options.isAllowed(new URL('https://different.example/image.png')));
      assert(!options.isAllowed(new URL('https://brand.example/internal/image.png')));
      return { mimeType: 'image/png', buffer: png };
    }
  };
}
async function invoke(handler, body, options = {}) {
  const res = {
    code: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; }, json(value) { this.value = value; return this; },
    send(value) { this.value = value; return this; }
  };
  await handler({ method: options.method || 'POST', query: { id: options.brandId || B, ...options.query }, body, user: options.user }, res);
  return res;
}
async function run() {
  const deps = fixture();
  const colors = await discover(website, deps);
  assert.deepEqual(deps.calls, [website + 'robots.txt', website, website + 'brand.css']);
  assert.equal(colors.sourceUrl, website);
  assert.equal(colors.colors[0].hex, '#235A87');
  assert.equal(colors.colors[0].role, 'primary');
  assert(colors.colors.some(color => color.hex === '#431877' && color.source.evidence === 'theme-color'));
  assert(!colors.colors.some(color => color.hex === '#FF0000'));
  assert(colors.fonts.some(font => font.fontId === 'lora' && font.role === 'heading'));
  assert(colors.fonts.some(font => font.fontId === 'inter' && font.role === 'body'));
  assert(colors.fonts.some(font => font.family === 'Georgia' && font.status === 'recognized'));
  assert(colors.fonts.some(font => font.family === 'UnknownFace' && font.status === 'unavailable'));
  await assert.rejects(() => discover(website + 'internal', fixture()), { code: 'robots_disallowed' });
  assert.equal(kit.hex('#aBs'), null);
  assert.equal(kit.hex('abc'), '#AABBCC');
  assert.equal(kit.contrast('#000', '#fff'), 21);
  for (const unsafe of ['http://example.test', 'https://169.254.169.254/a', 'https://private.internal/a',
    'https://[::1]/a', 'https://xn--abc.example:444/', 'https://user:pass@example.test/', 'https://example.test/a?token=x',
    'https://example.test/login']) assert.throws(() => safeUrl(unsafe));
  await assert.rejects(() => reference(website, 'page', { ...fixture(), lookup: async () => [{ address: '10.0.0.2', family: 4 }] }),
    { code: 'unsafe_destination' });
  const result = await reference(website, 'page', fixture());
  assert.equal(result.title, 'Fixture Brand');
  assert.equal(result.thumbnail.base64, png.toString('base64'));
  const deniedPreview = await reference(website, 'page', { ...fixture(), image: async () => { throw new Error('private upstream details'); } });
  assert.deepEqual(deniedPreview, { url: website, title: 'Fixture Brand', thumbnail: null });
  assert.deepEqual(uploadBuffer(png.toString('base64'), 'image/png'), png);
  assert.throws(() => uploadBuffer(png.toString('base64'), 'image/gif'));
  assert.throws(() => uploadBuffer('A'.repeat(3 * 1024 * 1024), 'image/png'));

  const item = { id: imageId, type: 'upload', url: null, title: 'Photo', description: 'Photo brief', notes: 'Cool daylight', category: 'photography' };
  const draft = { ...kit.empty(), palette: [{ hex: '#235A87', label: 'Blue', role: 'primary', source: colors.colors[0].source }],
    fonts: [{ id: 'lora', role: 'heading', weight: 600, source: null }], references: [item] };
  assert(kit.valid(draft));
  assert(!kit.valid({ ...draft, secret: 'invalid' }));
  assert(!kit.valid({ ...draft, fonts: [...draft.fonts, ...draft.fonts] }));
  assert(!kit.valid({ ...draft, fonts: [{ ...draft.fonts[0], weight: 999 }] }));
  assert(!kit.valid({ ...draft, references: [{ ...item, url: 'https://elsewhere.test' }] }));
  const legacy = { colors: ['cobalt'], typography: 'Old serif', references: ['https://legacy.example/'] };
  const core = { brandAssets: legacy, [kit.KEY]: draft };
  const normalized = normalizeBrandBrainData(core);
  for (const prop of Object.keys(legacy)) assert.deepEqual(normalized.visualStyle[prop], legacy[prop]);
  assert.match(buildBrandBrainContext(B, core).text, /Cool daylight/);
  assert(!buildBrandBrainContext(B, core).text.includes(imageId));
  assert.deepEqual(enrichment.publicCore(core), core);
  assert.deepEqual(enrichment.target(core, 'brandAssets'), legacy);
  assert.equal(kit.project(core).fonts[0].license, 'OFL-1.1');
  const brand = { name: 'Fixture', revision: 1, brand_core: { brandAssets: legacy } };
  const command = writes.command(brand, { name: brand.name, brand_core: core }, W, 'profile_edit', imageId);
  assert(writes.changesBrandKit(command));
  assert.deepEqual(writes.apply(brand, command).brand_core, core);
  const transport = [];
  await assert.rejects(() => writes.submit({
    brandId: B, command, confirmReview: async () => false,
    fetchImpl: async path => {
      transport.push(path);
      return { ok: true, json: async () => ({ changes: command.changes, review_token: 'fixture' }) };
    }
  }), { code: 'REVIEW_CANCELLED' });
  assert.deepEqual(transport, ['/api/brands/' + B + '/write-preview']);

  let accesses = 0, staged = 0;
  const handler = createHandler({
    session: req => req.user,
    async authorize(input, user) {
      accesses++;
      if (input.brandId !== B || input.workspaceId !== W || user.email !== 'editor@example.test') {
        throw Object.assign(new Error('Sensitive details'), { code: 'PERMISSION_DENIED' });
      }
      if (input.revision !== 2) throw Object.assign(new Error('Stale'), { code: 'STALE_UPDATE' });
      return { brand_core: { brandAssets: { domain: website } } };
    },
    discover: async url => { assert.equal(url, website); return colors; },
    async stage(db, params) {
      assert.deepEqual(params.bytes, png);
      assert.equal(params.brandId, B);
      assert.equal(params.id, imageId);
      await params.reauthorize();
      if (staged++ === 0) throw new Error('Private database error');
    },
    readAccess: async (db, id) => {
      if (id !== B) throw Object.assign(new Error(), { code: 'PERMISSION_DENIED' });
      return { canEditCanonicalBrand: false };
    },
    read: async (db, id, media, email, editor) => {
      assert.equal(id, B);
      assert.equal(editor, false);
      if (media === imageId) return { mime_type: 'image/png', content: png };
    }
  });
  const user = { email: 'editor@example.test' };
  const input = { action: 'discover', workspaceId: W, revision: 2 };
  assert.equal((await invoke(handler, input)).code, 401);
  assert.equal((await invoke(handler, { ...input, url: website }, { user })).code, 422);
  assert.equal((await invoke(handler, input, { user: { email: 'viewer@example.test' } })).code, 403);
  assert.equal((await invoke(handler, input, { user, brandId: imageId })).code, 403);
  assert.equal((await invoke(handler, { ...input, revision: 1 }, { user })).code, 409);
  assert.equal((await invoke(handler, { ...input, workspaceId: imageId }, { user })).code, 403);
  const before = accesses;
  assert.deepEqual((await invoke(handler, input, { user })).value, { version: 1, ...colors });
  assert.equal(accesses, before + 2, 'Discovery rechecks authorization before sending evidence');
  const upload = { ...input, action: 'upload', mediaId: imageId, mime: 'image/png', base64: png.toString('base64') };
  assert.deepEqual((await invoke(handler, upload, { user })).value, { code: 'BRAND_KIT_UNAVAILABLE' });
  assert.deepEqual((await invoke(handler, upload, { user })).value, { version: 1, mediaId: imageId });
  const image = await invoke(handler, null, { user, method: 'GET', query: { media: imageId } });
  assert.equal(image.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(image.value, png);
  assert.equal((await invoke(handler, null, { user, method: 'GET', brandId: imageId, query: { media: imageId } })).code, 403);
  console.log('BW-51.1 contract, deterministic website evidence, media bounds, authorization, compatibility and review passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });

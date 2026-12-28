'use strict';

const assert = require('node:assert/strict');
const { readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { chromium } = require('playwright-core');
const { setup, open, options, fit } = require('./check-bw50-2-brand-profile-browser');
const { openFullBrandProfile } = require('./fixtures/home-browser');
const { B, W } = require('./fixtures/bw36-13r5-local-runtime');
const kit = require('../brand-kit-contract');
const { parseCandidates } = require('../api/_brand-kit-discovery');

const dir = process.env.BW51_1_SCREENSHOTS || 'work/bw51-1/screenshots';
const photo = readFileSync('scripts/fixtures/brand-avatar-original.png');
const colorEvidence = 'https://tldr.example/brand.css';
const candidates = parseCandidates([{ url: colorEvidence, kind: 'CSS', css: `
  :root { --brand-primary: #235a87; --brand-accent: #ffd166; }
  body { color: #242424; background-color: #fff; font-family: Inter; }
  h1 { font-family: Lora; } nav {font-family: StudioGrotesk;}
` }], []);
const key = (page, id) => page.locator('[data-kit-key="' + id + '"]');
const panel = (page, id) => page.locator('.smart-brand-kit [data-brand-visual="' + id + '"]');

async function assetRoutes(f) {
  const { page, r } = f;
  const images = new Map(), writes = [];
  let failUpload = true, held = null;
  r.db.fixtureQuery = (sql, args) => {
    if (sql.includes('SELECT id, approved_at FROM public.brand_kit_media')) {
      assert.equal(args[0], B);
      return { rows: args[1].filter(id => images.has(id)).map(id => ({ id, approved_at: images.get(id).approved })) };
    }
    if (sql.includes('SELECT count(*)::int AS count FROM public.brand_kit_media')) {
      return { rows: [{ count: [...images.values()].filter(item => item.approved).length }] };
    }
    if (sql.includes('UPDATE public.brand_kit_media SET approved_at')) {
      for (const id of args[1]) images.get(id).approved = true;
      return { rows: [] };
    }
    return null;
  };
  await page.route('**/assets/brand-kit/fonts/*.woff2', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    return route.fulfill({ contentType: 'font/woff2', body: readFileSync(join('assets/brand-kit/fonts', name)) });
  });
  await page.route(`**/api/brands/${B}/brand-kit*`, async route => {
    const req = route.request();
    if (req.method() === 'GET') {
      const media = new URL(req.url()).searchParams.get('media');
      return route.fulfill({ status: images.has(media) ? 200 : 404, contentType: 'image/png', body: images.get(media)?.bytes || '' });
    }
    const input = req.postDataJSON();
    assert.equal(input.workspaceId, W);
    assert([1, 2].includes(input.revision));
    writes.push(input);
    if (held) { const barrier = held; held = null; barrier.received(); await barrier.promise; }
    if (input.action === 'discover') return route.fulfill({ json: { version: 1, ...candidates } }).catch(() => {});
    if (input.action === 'upload') {
      if (failUpload) { failUpload = false; return route.fulfill({ status: 503, json: { code: 'BRAND_KIT_UNAVAILABLE' } }); }
      assert.equal(input.mime, 'image/png');
      assert.deepEqual(Buffer.from(input.base64, 'base64'), photo);
      images.set(input.mediaId, { bytes: photo, approved: false });
      return route.fulfill({ json: { version: 1, mediaId: input.mediaId } });
    }
    assert.equal(input.action, 'reference');
    return route.fulfill({ json: {
      version: 1, title: input.type === 'image' ? 'Color and light study' : 'Studio layout collection', url: input.url,
      thumbnail: input.type === 'image' ? { mime: 'image/png', base64: photo.toString('base64') } : null
    } });
  });
  return { writes, hold() {
    let release, received;
    const ready = new Promise(resolve => { received = resolve; });
    const promise = new Promise(resolve => { release = resolve; });
    held = { promise, received };
    return { ready, release };
  } };
}

async function shot(page, name, locator, crop = false) {
  await page.evaluate(() => document.fonts.ready);
  if (locator) await locator.scrollIntoViewIfNeeded();
  else await page.locator('#brand-workspace-detail').evaluate(node => { node.scrollTop = 0; });
  await (crop ? locator : page).screenshot({ path: join(dir, name + '.png'), animations: 'disabled' });
}

async function run(browser) {
  const f = await setup(browser);
  const { page, r } = f;
  const transport = await assetRoutes(f);
  const before = structuredClone(r.db.brands[0].brand_core);
  function openKit() { return openFullBrandProfile(page, 'Brand Assets'); }
  try {
    await open(page);
    await openKit();
    assert.equal(await page.locator('[data-profile-render-error]').count(), 0);
    assert.equal(transport.writes.length, 0, 'Navigation makes no discovery requests');
    await page.waitForFunction(() => document.querySelector('.brand-kit-sample-mark img')?.naturalWidth > 0);
    await shot(page, '01-brand-kit-overview');

    await key(page, 'add-color').press('Enter');
    assert(await key(page, 'color-hex-0').evaluate(element => document.activeElement === element));
    await key(page, 'color-hex-0').fill('#ggg');
    await key(page, 'save-brand-kit').click();
    await page.getByRole('status').filter({ hasText: 'Check the Brand Kit fields.' }).waitFor();
    assert.deepEqual(r.db.brands[0].brand_core, before);
    await key(page, 'color-hex-0').fill('#235a87');
    await key(page, 'color-role-0').selectOption('primary');
    await key(page, 'color-label-0').fill('Studio Blue');

    await key(page, 'refresh-website').click();
    await key(page, 'candidates-colors').press('Enter');
    await shot(page, '02-website-color-candidates', panel(page, 'colors').locator('.brand-kit-candidates'));
    const candidate = value => panel(page, 'colors').locator('.brand-kit-candidate').filter({ hasText: value });
    await candidate('#FFD166').getByRole('button', { name: 'Edit and add' }).click();
    assert(await key(page, 'color-hex-1').evaluate(element => document.activeElement === element));
    await key(page, 'color-label-1').fill('Sunlight');
    for (const value of ['#FFFFFF', '#242424']) await candidate(value).getByRole('button', { name: 'Add color', exact: true }).click();
    await candidate('#235A87').getByRole('button', { name: 'Ignore' }).click();
    await panel(page, 'colors').locator('.brand-kit-color').nth(1).getByRole('button', { name: 'Move earlier' }).click();
    assert.equal(await key(page, 'color-hex-0').inputValue(), '#FFD166');
    await key(page, 'add-color').click();
    await key(page, 'color-picker-4').fill('#fabada');
    assert.equal(await key(page, 'color-hex-4').inputValue(), '#FABADA');
    await panel(page, 'colors').locator('.brand-kit-color').last().getByRole('button', { name: 'Remove color' }).click();
    await shot(page, '03-palette-editor', panel(page, 'colors').locator('.brand-kit-palette'));
    await page.evaluate(() => { window.EyeDropper = undefined; brandProfileController.render(); });
    assert.equal(await page.getByRole('button', { name: 'Pick from screen' }).count(), 0);
    await panel(page, 'colors').getByText('Use the color picker or enter a HEX value.').waitFor();
    await shot(page, '04-eyedropper-fallback', panel(page, 'colors').getByText('Use the color picker or enter a HEX value.'));

    await key(page, 'edit-fonts').click();
    await panel(page, 'typography').getByText('Browse font library', { exact: true }).click();
    await shot(page, '05-type-library', panel(page, 'typography').locator('[data-disclosure="brand-kit-font-library"]'));
    await key(page, 'refresh-website').click();
    await key(page, 'candidates-fonts').press('Enter');
    await panel(page, 'typography').getByText('Website font unavailable').waitFor();
    await panel(page, 'typography').locator('.brand-kit-candidate').filter({ hasText: 'Lora' })
      .getByRole('button', { name: 'Accept', exact: true }).click();
    await key(page, 'font-body').selectOption('source-sans-3');
    await key(page, 'weight-heading').selectOption('600');
    assert(await panel(page, 'preview').locator('.brand-kit-sample-heading').evaluate(async node => {
      const loaded = await document.fonts.load('600 16px "Kit Lora"');
      return loaded.length === 1 && getComputedStyle(node).fontFamily.includes('Kit Lora') && getComputedStyle(node).fontWeight === '600';
    }));
    assert(await panel(page, 'preview').locator('.brand-kit-sample-body').evaluate(async node => {
      const loaded = await document.fonts.load('400 16px "Kit Source Sans 3"');
      return loaded.length === 1 && getComputedStyle(node).fontFamily.includes('Kit Source Sans 3');
    }));
    await shot(page, '06-font-pairing', panel(page, 'preview'));

    const gallery = panel(page, 'references');
    await key(page, 'add-reference-image').click();
    await gallery.locator('input[type=file]').setInputFiles({ name: 'studio-light.png', mimeType: 'image/png', buffer: photo });
    await key(page, 'reference-upload').click();
    await page.getByText('Brand Kit request failed. Your inputs are retained. Try again.').waitFor();
    await key(page, 'reference-upload').click();
    await gallery.getByRole('img').waitFor();
    await gallery.getByLabel('Reference title').fill('Studio light');
    await gallery.getByLabel('What do you like about this?').selectOption('photography');
    await gallery.getByLabel('Creative direction notes').fill('Use directional daylight.');
    await shot(page, '08-upload-result', gallery.locator('.brand-kit-reference').first(), true);
    await key(page, 'add-reference-link').click();
    await key(page, 'reference-url').fill('http://127.0.0.1/');
    await gallery.getByRole('button', { name: 'Add reference link' }).click();
    await page.getByText('Enter a public HTTPS link.').waitFor();
    await gallery.getByLabel('Reference link type').selectOption('image');
    await key(page, 'reference-url').fill('https://public.example/studio.png');
    await gallery.getByRole('button', { name: 'Add reference link' }).click();
    await gallery.getByRole('img', { name: 'Color and light study' }).waitFor();
    await shot(page, '09-public-thumbnail', gallery.locator('.brand-kit-reference').nth(1), true);
    await key(page, 'add-reference-link').click();
    await gallery.getByLabel('Reference link type').selectOption('page');
    await key(page, 'reference-url').fill('https://public.example/studio-collection');
    await gallery.getByRole('button', { name: 'Add reference link' }).click();
    await gallery.getByText('Preview unavailable', { exact: true }).waitFor();
    await shot(page, '10-link-without-thumbnail', gallery.locator('.brand-kit-reference').nth(2), true);
    await shot(page, '07-reference-gallery', gallery.locator('.brand-kit-gallery'));
    await gallery.locator('.brand-kit-reference').nth(2).getByRole('button', { name: 'Remove reference' }).click();
    assert.equal(await gallery.locator('.brand-kit-reference').count(), 2);

    await key(page, 'save-brand-kit').click();
    const dialog = page.getByRole('dialog', { name: 'Review Brand Profile changes' });
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /Studio Blue/);
    assert.match(await dialog.innerText(), /Lora/);
    assert.match(await dialog.innerText(), /Use directional daylight/);
    await shot(page, '11-protected-save-review');
    await page.keyboard.press('Escape');
    await page.getByText('Review canceled. Your drafts are retained.').waitFor();
    assert.deepEqual(r.db.brands[0].brand_core, before);
    await key(page, 'save-brand-kit').click();
    await dialog.locator('.fk-btn-primary').click();
    await page.getByText('Confirmed Brand Kit', { exact: true }).waitFor();
    await page.locator('[data-profile-key="Reload latest Brand"]').click();
    await page.waitForFunction(() => !brandProfileController.busy());
    assert.match(await gallery.innerText(), /Studio light|Reference title/);
    const details = gallery.locator('.brand-kit-reference details').first();
    if (!await details.evaluate(node => node.open)) await details.locator('summary').click();
    assert.equal(await details.getByLabel('Creative direction notes').inputValue(), 'Use directional daylight.');
    assert.equal(r.storageRequests.filter(method => method !== 'GET').length, 0);
    assert.deepEqual(r.db.brands[0].brand_core.brandAssets, before.brandAssets);
    assert.equal(r.db.brands[0].logo_revision, 1);
    assert.equal(r.db.brands[0].brand_core[kit.KEY].references.length, 2);
    await shot(page, '12-confirmed-after-readback', panel(page, 'preview'));

    await page.evaluate(() => {
      state.uiLanguage = 'de';
      brandProfileController.render();
    });
    await page.setViewportSize({ width: 320, height: 900 });
    await fit(page);
    assert(await panel(page, 'colors').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.getByRole('button', { name: 'Markenfarben und Schriften entdecken' }).waitFor();
    await shot(page, '13-german-mobile', panel(page, 'preview'));
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => {
      state.uiLanguage = 'en';
      document.documentElement.dataset.theme = 'dark';
      brandProfileController.render();
    });
    await shot(page, '14-dark-mode');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await key(page, 'add-color').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    const accessible = await key(page, 'add-color').evaluate(node => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, duration: parseFloat(style.transitionDuration), height: node.getBoundingClientRect().height };
    });
    assert.equal(accessible.outline, 'solid');
    assert(accessible.duration <= 0.00001);
    assert(accessible.height >= 44);

    const held = transport.hold();
    await key(page, 'refresh-website').click();
    await held.ready;
    await page.getByRole('button', { name: 'Cancel request' }).click();
    held.release();
    await page.getByText('Request canceled or timed out.').waitFor();
    assert.equal(await panel(page, 'colors').locator('.brand-kit-candidates').count(), 0);
    assert(transport.writes.every(input => Object.keys(input).includes('revision')));
    assert(f.writes.every(write => write.path === '/api/brands/' + B + '/write-preview' || write.path === '/api/brands/' + B));
  } finally {
    f.writes.length = 0;
    await f.close();
  }
}

async function viewer(browser) {
  const f = await setup(browser, true, runtime => {
    runtime.db.brands[0].brand_core[kit.KEY] = { ...kit.empty(), palette: [{ hex: '#235A87', role: 'primary', label: 'Studio Blue', source: null }] };
  });
  try {
    await open(f.page);
    await openFullBrandProfile(f.page, 'Brand Assets');
    await panel(f.page, 'colors').getByText('Studio Blue').waitFor();
    assert.equal(await f.page.locator('.smart-brand-kit input,.smart-brand-kit button,.smart-brand-kit select').count(), 0);
    await f.page.getByText('Review legacy asset fields').waitFor();
  } finally { await f.close(); }
}

async function zoom() {
  const temp = mkdtempSync(join(tmpdir(), 'bw51-zoom-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(temp, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await context.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await setup({ newPage: () => context.newPage() });
    try {
      await open(f.page);
      await openFullBrandProfile(f.page, 'Brand Assets');
      await fit(f.page);
      assert(await f.page.evaluate(() => devicePixelRatio === 2 && Math.abs(outerWidth - innerWidth * 2) <= 2));
      await panel(f.page, 'preview').scrollIntoViewIfNeeded();
      const session = await context.newCDPSession(f.page);
      const capture = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(dir, '15-native-200-percent.png'), Buffer.from(capture.data, 'base64'));
    } finally { await f.close(); }
  } finally {
    await context?.close();
    rmSync(temp, { recursive: true, force: true });
  }
}

(async () => {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch(options);
  try { await run(browser); await viewer(browser); } finally { await browser.close(); }
  await zoom();
  console.log('BW-51.1 Chromium editing, real WOFF2 rendering, signed review, readback, Logo preservation and responsive screenshots passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

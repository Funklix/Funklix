'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const home = require('./fixtures/home-browser');
const { B, D } = require('./fixtures/bw36-13r5-local-runtime');
const { NOW, BEFORE, core, visual, social, background, logo, invoke } = require('./fixtures/bw51-3-visual');
const { createHandler } = require('../api/generate-posting-visual');
const options = { executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox'] };
const output = process.env.BW51_3_EVIDENCE || 'work/bw51-3/evidence';
const source = background();
const imageUrl = 'https://localhost/existing-render-fixture.png';
const savedUrl = 'https://localhost/saved-render-fixture.png';

async function setup(browser, { incomplete = false, viewer = false } = {}) {
  const f = await home(browser)({ viewer, prepare(runtime) {
    const board = runtime.db.boards[0];
    const saved = board.canvas_json.nodes.find(node => node.id === social.id);
    Object.assign(saved, structuredClone(social), { images: social.images.map(image => ({ ...image, url: imageUrl })) });
    Object.assign(board, { updated_at: NOW, brand_core_snapshot: incomplete ? {} : core, brand_core_source_revision: 3,
      brand_core_source_updated_at: BEFORE, brand_core_snapshot_copied_at: NOW });
    runtime.db.brands[0].name = 'TLDR fixture';
    runtime.db.brands[0].brand_core = { visualBrandKit: { ...visual, palette: [{ role: 'text', hex: '#123456', label: '', source: null }] } };
  } });
  const { page } = f;
  const board = f.r.db.boards[0];
  const access = { role: viewer ? 'viewer' : 'owner', canView: true, canEdit: !viewer, canViewBoardBrandCore: !viewer, canViewPresence: false };
  f.uploads = [];
  f.saves = [];
  f.readsVisual = 0;
  f.generate = 0;
  const handler = createHandler({ session: () => ({ email: 'fixture@example.test' }), async readContext(scope) {
    assert.equal(scope.boardId, D);
    assert.equal(scope.nodeId, social.id);
    assert.equal(scope.expectedRevision, board.updated_at);
    const node = board.canvas_json.nodes.find(item => item.id === scope.nodeId);
    return { boardRevision: board.updated_at, brandId: B, logoRevision: '1', node, sourceNodes: [node],
      display: { brandName: 'TLDR fixture', brandId: B, sourceRevision: 3,
        fonts: incomplete ? [] : visual.fonts.map(({ id, role, weight }) => ({ id, role, weight })),
        palette: incomplete ? [] : visual.palette.map(({ hex, role }) => ({ hex, role })),
        logo: incomplete ? null : `/api/brands/${B}/logo?revision=1` } };
  }, async retrieve() { return { buffer: source, mimeType: 'image/png' }; }, async upload(asset) { f.uploads.push(asset.buffer); return { imageUrl: savedUrl }; } });
  await page.route('**/api/generate-posting-visual', async route => {
    f.readsVisual++;
    if (f.holdContext && route.request().postDataJSON().action === 'context') await f.holdContext;
    const result = await invoke(handler, route.request().postDataJSON());
    const body = Buffer.isBuffer(result.body) ? { body: result.body } : { json: result.body };
    await route.fulfill({ status: result.statusCode, headers: result.headers, ...body }).catch(() => {});
  });
  await page.route('**/api/generate-image', route => {
    f.generate++;
    assert.equal(route.request().postDataJSON().purpose, 'social-source');
    return route.fulfill({ json: { mimeType: 'image/png', imageBase64: source.toString('base64') } });
  });
  await page.route(`**/api/brands/${B}/logo?revision=1`, route => route.fulfill({ body: logo, contentType: 'image/png' }));
  await page.route(`**/api/boards/${D}`, async route => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      f.saves.push(body);
      assert.equal(body.lastKnownUpdatedAt, board.updated_at);
      if (f.failSave) return route.fulfill({ status: f.failSave, json: { error: 'Fixture persistence unavailable' } });
      board.canvas_json = body.canvas_json;
      board.updated_at = new Date(Date.parse(board.updated_at) + 1000).toISOString();
    }
    return route.fulfill({ json: { ...board, access } });
  });
  await page.route(imageUrl, route => route.fulfill({ body: source, contentType: 'image/png' }));
  await page.route(savedUrl, route => route.fulfill({ body: f.uploads.at(-1), contentType: 'image/png' }));
  await selectSocial(page);
  return f;
}

async function selectSocial(page) {
  await page.evaluate(id => {
    setActiveView('board');
    selectCanvasNode(getNode(id));
    synchronizeAppShell({ forceInspectorOpen: true });
    clearAutosaveTimer();
    stopBoardRefreshPolling();
  }, social.id);
}
const entry = page => page.locator('#generate-posting-visual-btn');
const dialog = page => page.locator('.social-visual-dialog[open]');
async function open(page) {
  await entry(page).click();
  const panel = dialog(page);
  await panel.locator('textarea').first().waitFor();
  await page.waitForFunction(() => document.querySelector('.social-visual-dialog[open]')?.getAttribute('aria-busy') === 'false');
  return panel;
}
const shot = (handle, name) => handle.screenshot({ path: join(output, name + '.png'), animations: 'disabled', timeout: 10000 });
async function readPixels(page) {
  return page.evaluate(async () => {
    const image = document.querySelector('.social-visual-stage img');
    await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    const y = image.naturalHeight - Math.round(image.naturalHeight * .43);
    const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    const region = ctx.getImageData(65, y + 100, 940, 280).data;
    let glyphPixels = 0;
    for (let i = 0; i < region.length; i += 4) if (region[i] === 241 && region[i + 1] === 232 && region[i + 2] === 255) glyphPixels++;
    const blob = await (await fetch(image.src)).blob();
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { width: canvas.width, height: canvas.height, background: pixel(8, canvas.height - 8), accent: pixel(30, y + 3),
      logoSolid: pixel(915, y + 57), logoClear: pixel(891, y + 36), glyphPixels,
      png: base64, fonts: [...document.fonts].filter(font => font.family.startsWith('BW51Render')).map(font => [font.family, font.weight, font.status]) };
  });
}

async function workflow(browser) {
  const f = await setup(browser);
  const { page } = f;
  try {
    await shot(page, '01-social-entry');
    let panel = await open(page);
    assert.match(await panel.innerText(), /Campaign snapshot.*Revision 3/);
    assert(!await panel.getByText('#123456', { exact: true }).count());
    await shot(panel, '02-campaign-brand-context');
    await panel.getByRole('button', { name: 'Generate background' }).click();
    await panel.getByRole('img', { name: 'Creative background' }).waitFor();
    await shot(panel, '03-creative-background');
    assert.equal(f.generate, 1);
    assert.deepEqual(f.uploads, []);
    assert.deepEqual(f.saves, []);
    await panel.getByLabel('Supporting text').fill('Turn livestream highlights into shareable stories.');
    await panel.getByLabel('Headline').fill('Ä'.repeat(160));
    await panel.getByRole('button', { name: 'Render preview' }).click();
    await panel.getByText('This text does not fit.', { exact: false }).waitFor();
    await panel.getByLabel('Headline').fill('創作');
    await panel.getByRole('button', { name: 'Render preview' }).click();
    await panel.getByText('Some characters are outside', { exact: false }).waitFor();
    await panel.getByLabel('Headline').fill('Make your best moments count');
    let final;
    for (const [format, height, prefix] of [['1:1', 1080, 'square'], ['4:5', 1350, 'portrait'], ['9:16', 1920, 'vertical']]) {
      await panel.getByLabel('Format', { exact: true }).selectOption(format);
      await panel.getByRole('button', { name: 'Render preview' }).press('Enter');
      await panel.getByRole('img', { name: 'Branded visual preview' }).waitFor();
      const pixels = await readPixels(page);
      assert.deepEqual([pixels.width, pixels.height], [1080, height]);
      assert.deepEqual(pixels.background, [22, 22, 28, 255]);
      assert.deepEqual(pixels.accent, [209, 178, 255, 255]);
      assert.deepEqual(pixels.logoSolid, [209, 178, 255, 255]);
      assert.deepEqual(pixels.logoClear, [22, 22, 28, 255]);
      assert(pixels.glyphPixels > 500, 'Text is present in the exact approved color');
      assert(pixels.fonts.some(([family, weight, state]) => family === 'BW51Render-inter-500' && weight === '500' && state === 'loaded'));
      assert(pixels.fonts.some(([family, weight, state]) => family === 'BW51Render-inter-400' && weight === '400' && state === 'loaded'));
      final = Buffer.from(pixels.png, 'base64');
      writeFileSync(join(output, `${prefix}.png`), final);
      if (format === '1:1') {
        await shot(panel, '04-branded-preview');
        await panel.getByLabel('Logo position').selectOption('hide');
        await panel.getByRole('button', { name: 'Render preview' }).click();
        await panel.getByRole('img', { name: 'Branded visual preview' }).waitFor();
        assert.deepEqual((await readPixels(page)).logoSolid, [22, 22, 28, 255]);
        await panel.getByLabel('Logo position').selectOption('right');
        await panel.getByRole('button', { name: 'Render preview' }).click();
        await panel.getByRole('img', { name: 'Branded visual preview' }).waitFor();
        assert.deepEqual(Buffer.from((await readPixels(page)).png, 'base64'), final, 'Re-render uses equivalent output bytes');
      }
    }
    assert.equal(f.uploads.length, 0);
    assert.equal(f.saves.length, 0);
    f.failSave = 503;
    await panel.getByRole('button', { name: 'Use visual' }).click();
    await panel.getByRole('button', { name: 'Retry save' }).waitFor();
    assert.equal(f.uploads.length, 1);
    assert.deepEqual(f.uploads[0], final, 'Saved bytes match the reviewed preview');
    f.failSave = 0;
    await panel.getByRole('button', { name: 'Retry save' }).click();
    await panel.getByText('Visual saved to the campaign.').waitFor();
    assert.equal(f.uploads.length, 1, 'Retry does not upload twice');
    assert.equal(f.saves.length, 2);
    const images = f.saves[1].canvas_json.nodes.find(node => node.id === social.id).images;
    assert.deepEqual(images.map(image => image.url), [imageUrl, savedUrl]);
    await shot(panel, '05-save-confirmation');
    await panel.getByRole('button', { name: 'Done' }).press('Enter');
    await panel.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement?.id === 'generate-posting-visual-btn');
    await page.reload();
    await page.waitForFunction(id => !state.isBoardLoading && getNode(id)?.images?.length === 2, social.id);
    assert.equal(await page.evaluate(id => getNode(id).images[1].url, social.id), savedUrl);
    await selectSocial(page);
    panel = await open(page);
    await panel.getByLabel('Campaign image').selectOption('0');
    await panel.getByRole('img', { name: 'Creative background' }).waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert.equal(f.saves.length, 2);
    assert.equal(f.uploads.length, 1);
    assert.deepEqual(f.errors, []);
    // Existing Board conflict controls must remain reachable from the native dialog.
    panel = await open(page);
    await panel.getByLabel('Campaign image').selectOption('0');
    await panel.getByRole('img', { name: 'Creative background' }).waitFor();
    await panel.getByRole('button', { name: 'Render preview' }).click();
    await panel.getByRole('img', { name: 'Branded visual preview' }).waitFor();
    f.failSave = 409;
    await panel.getByRole('button', { name: 'Use visual' }).click();
    await panel.waitFor({ state: 'detached' });
    await page.locator('#board-conflict-cancel').click();
    assert.equal(f.saves.length, 3);
    assert.equal(f.r.db.boards[0].canvas_json.nodes.find(node => node.id === social.id).images.length, 2);
  } finally { await f.close(); }
}

async function responsive(browser) {
  const f = await setup(browser, { incomplete: true });
  const { page } = f;
  try {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await page.evaluate(() => { FunklixLanguage.setUiLanguage('de'); document.documentElement.dataset.theme = 'dark'; });
    const panel = await open(page);
    await panel.getByLabel('Bilddatei auswählen').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: source });
    await panel.getByRole('img', { name: 'Kreativer Hintergrund' }).waitFor();
    await panel.getByRole('button', { name: 'Vorschau rendern' }).press('Enter');
    await panel.getByRole('img', { name: 'Vorschau des Markenmotivs' }).waitFor();
    assert.match(await panel.innerText(), /Vorlage|Ersatzschrift/);
    assert(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= 321));
    await shot(page, '06-german-mobile-dark');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    for (let i = 0; i < 21; i++) {
      await page.keyboard.press('Tab');
      assert(await panel.evaluate(node => node.contains(document.activeElement) || document.activeElement === document.body));
    }
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert.equal(f.uploads.length, 0);
  } finally { await f.close(); }
}

async function nativeZoom() {
  const dir = mkdtempSync(join(tmpdir(), 'bw51-3-zoom-'));
  let browser;
  try {
    browser = await chromium.launchPersistentContext(dir, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await browser.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await setup(browser);
    try {
      const panel = await open(f.page);
      assert.equal(await f.page.evaluate(() => devicePixelRatio), 2);
      assert(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await shot(f.page, '07-native-200-percent');
    } finally { await f.close(); }
  } finally { await browser?.close(); rmSync(dir, { recursive: true, force: true }); }
}

async function staleAndReadOnly(browser) {
  const viewer = await setup(browser, { viewer: true });
  try { assert(await entry(viewer.page).isDisabled()); assert.equal(viewer.readsVisual, 0); }
  finally { await viewer.close(); }
  const f = await setup(browser);
  try {
    let release;
    f.holdContext = new Promise(resolve => { release = resolve; });
    await entry(f.page).click();
    await dialog(f.page).waitFor();
    await f.page.evaluate(() => retireBoardForWorkspaceSwitch());
    release();
    await dialog(f.page).waitFor({ state: 'detached' });
    assert.equal(f.uploads.length, 0);
    assert.equal(f.saves.length, 0);
  } finally { await f.close(); }
}

(async () => {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch(options);
  try { await workflow(browser); await responsive(browser); await staleAndReadOnly(browser); }
  finally { await browser.close(); }
  await nativeZoom();
  console.log('BW-51.3 Chromium Social preview, PNG pixels, confirmed save/reload, responsive and lifecycle checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

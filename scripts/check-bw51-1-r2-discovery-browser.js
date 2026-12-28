'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { chromium } = require('playwright-core');
const { setup, open, options, fit } = require('./check-bw50-2-brand-profile-browser');
const { openFullBrandProfile } = require('./fixtures/home-browser');
const { B, W } = require('./fixtures/bw36-13r5-local-runtime');
const { discover } = require('../api/_brand-kit-discovery');
const { createHandler } = require('../api/brands/[id]/brand-kit');
const kit = require('../brand-kit-contract');

const dir = process.env.BW51_1_R2_SCREENSHOTS || 'work/bw51-1-r2/screenshots';
const key = (page, id) => page.locator('[data-kit-key="' + id + '"]');
const panel = (page, id) => page.locator('.smart-brand-kit [data-brand-visual="' + id + '"]');
const candidate = (page, section, value) => panel(page, section).locator('.brand-kit-candidate').filter({ hasText: value });

async function showKit(page) {
  await open(page);
  await openFullBrandProfile(page, 'Brand Assets');
}

async function shot(locator, name) {
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: join(dir, name + '.png'), animations: 'disabled' });
}

async function run(browser) {
  const f = await setup(browser);
  const { page, r } = f;
  const brand = r.db.brands[0];
  const before = structuredClone(brand.brand_core);
  let mode = 'complete';
  let requests = 0;
  let hold;
  const handler = createHandler({
    session: () => ({ email: 'editor@example.test' }),
    authorize: async context => {
      assert.equal(context.workspaceId, W);
      const current = r.db.brands[0];
      assert.equal(context.revision, current.revision);
      return current;
    },
    discover: url => discover(url, {
      async retrieve(href, options) {
        if (options.documentType === 'robots') {
          if (mode === 'restricted') throw Object.assign(new Error('Fixture restriction'), { httpStatus: 403 });
          return { internalDocument: 'User-agent: *\nAllow: /' };
        }
        assert.equal(href, 'https://tldr.example/');
        const colors = ':root{--brand-primary:rgb(52 94 214);--brand-accent:oklch(90% .14 90)}body{background:#fff;color:#212121}';
        const fonts = '@font-face{font-family:"Studio Display";src:url(/fonts/studio.woff2)}body{font-family:Inter,system-ui}h1{font-family:Lora,serif}';
        const styles = ['complete', 'limited'].includes(mode) ? colors + fonts : mode === 'partial' ? colors : '';
        const internalResponse = mode === 'limited' ? { status: 200, limitCode: 'decompressed_too_large', stage: 'decompression' } : undefined;
        return { source: { url }, internalHtml: '<style>' + styles + '</style>', internalResponse };
      }
    })
  });
  await page.route(`**/api/brands/${B}/brand-kit`, async route => {
    requests++;
    if (hold) { const barrier = hold; hold = null; await barrier; }
    const headers = {};
    const res = {
      setHeader(key, value) { headers[key] = value; }, status(status) { this.statusCode = status; return this; },
      json(body) { this.body = body; }
    };
    await handler({ method: 'POST', query: { id: B }, body: route.request().postDataJSON() }, res);
    await route.fulfill({ status: res.statusCode, json: res.body, headers }).catch(() => {});
  });

  try {
    await showKit(page);
    const colors = panel(page, 'colors');
    const status = page.locator('.brand-kit-toolbar [role="status"]');
    await colors.getByText('No brand colors saved yet').waitFor();
    assert.equal(await colors.locator('input').count(), 0);
    assert.equal(requests, 0);
    await page.getByRole('button', { name: 'Discover brand colors & fonts', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Discover brand colors & fonts', exact: true }).count(), 1);
    await shot(page.locator('.smart-brand-kit'), '10-fixture-brand-kit-empty');
    await shot(colors, '01-fixture-empty-palette');

    await key(page, 'add-color').press('Enter');
    const hex = key(page, 'color-hex-0');
    assert(await hex.evaluate(node => node === document.activeElement));
    assert.equal(await hex.getAttribute('aria-invalid'), 'false');
    await hex.fill('#xyz');
    assert.equal(await hex.getAttribute('aria-invalid'), 'true');
    await colors.getByText('Enter a three- or six-digit HEX color.').waitFor();
    await colors.getByRole('button', { name: 'Remove color' }).press('Enter');

    let release;
    hold = new Promise(resolve => { release = resolve; });
    await key(page, 'refresh-website').press('Enter');
    await status.getByText('Scanning website…').waitFor();
    await page.getByRole('progressbar', { name: 'Scanning website…' }).waitFor();
    assert(await key(page, 'kit-cancel').evaluate(node => node === document.activeElement));
    release();

    await status.getByText('Colors and fonts found. Review the suggestions below.').waitFor();
    assert.deepEqual(brand.brand_core, before);
    await key(page, 'candidates-colors').press('Enter');
    await key(page, 'candidates-fonts').press('Enter');
    await shot(colors.locator('.brand-kit-candidates'), '02-fixture-color-discovery');
    const typography = panel(page, 'typography');
    await typography.getByText('Recognized font · check availability and license').waitFor();
    await shot(typography.locator('.brand-kit-candidates'), '03-fixture-font-suggestions');
    const swatchCandidate = candidate(page, 'colors', '#345ED6');
    const evidence = swatchCandidate.locator('.brand-kit-source');
    assert.equal(await evidence.getByRole('link').isVisible(), false);
    await evidence.getByText('Website evidence', { exact: true }).press('Enter');
    assert.equal(await evidence.getByRole('link').getAttribute('href'), 'https://tldr.example/');
    await evidence.getByText('Website evidence', { exact: true }).press('Enter');
    assert(await candidate(page, 'typography', 'Lora').locator('.brand-kit-type-sample').evaluate(node => getComputedStyle(node).fontFamily.includes('Kit Lora')));

    mode = 'limited';
    await key(page, 'refresh-website').click();
    await status.getByText('Colors and fonts found. Some website styles could not be reviewed.').waitFor();
    await key(page, 'candidates-colors').press('Enter');
    await key(page, 'candidates-fonts').press('Enter');
    await swatchCandidate.waitFor();
    assert.deepEqual(brand.brand_core, before);
    await page.setViewportSize({ width: 820, height: 1100 });
    await fit(page);
    await page.setViewportSize({ width: 1440, height: 1800 });
    await shot(page.locator('.smart-brand-kit'), '11-fixture-brand-kit-review');

    await candidate(page, 'colors', '#345ED6').getByRole('button', { name: 'Add color', exact: true }).press('Enter');
    await candidate(page, 'typography', 'Lora').getByRole('button', { name: 'Accept', exact: true }).click();
    assert.deepEqual(brand.brand_core, before);
    await key(page, 'save-brand-kit').click();
    const dialog = page.getByRole('dialog', { name: 'Review Brand Profile changes' });
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /#345ED6/);
    await shot(dialog, '04-fixture-candidate-review');
    await page.keyboard.press('Escape');
    await page.getByText('Review canceled. Your drafts are retained.').waitFor();
    assert.deepEqual(brand.brand_core, before);
    await key(page, 'save-brand-kit').click();
    await dialog.locator('.fk-btn-primary').click();
    await page.getByText('Confirmed Brand Kit', { exact: true }).waitFor();
    const saved = structuredClone(r.db.brands[0]);
    assert(kit.valid(saved.brand_core[kit.KEY]));
    assert.equal(saved.brand_core[kit.KEY].palette[0].hex, '#345ED6');
    assert.equal(saved.brand_core[kit.KEY].fonts[0].id, 'lora');
    await shot(panel(page, 'preview'), '05-fixture-saved-brand-kit');
    await shot(page.locator('.smart-brand-kit'), '12-fixture-brand-kit-saved');

    mode = 'partial';
    await key(page, 'refresh-website').click();
    await status.getByText('Colors found. No website fonts could be identified.').waitFor();
    await key(page, 'candidates-colors').press('Enter');
    await colors.getByText('#345ED6', { exact: false }).first().waitFor();
    assert.deepEqual(r.db.brands[0], saved);
    assert.equal(await typography.locator('.brand-kit-candidates').count(), 0);
    await shot(page.locator('.brand-kit-toolbar'), '06-fixture-partial-status');

    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { state.uiLanguage = 'de'; brandProfileController.render(); });
    await page.getByText('Farben gefunden. Die Schriften der Website konnten nicht erkannt werden.').waitFor();
    await fit(page);
    assert(await colors.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await shot(colors, '07-fixture-german-320px');

    mode = 'restricted';
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => { state.uiLanguage = 'en'; document.documentElement.dataset.theme = 'dark'; brandProfileController.render(); });
    await key(page, 'refresh-website').click();
    await status.getByText('Access to public website styles is restricted. Add colors or fonts manually.').waitFor();
    assert.equal(await colors.locator('.brand-kit-candidates').count(), 0);
    assert.deepEqual(r.db.brands[0], saved);
    await shot(page.locator('.brand-kit-toolbar'), '08-fixture-restricted-dark-mode');
    assert(f.writes.every(write => write.path === '/api/brands/' + B + '/write-preview' || write.path === '/api/brands/' + B));
  } finally {
    f.writes.length = 0;
    await f.close();
  }
}

async function zoom() {
  const temp = mkdtempSync(join(tmpdir(), 'bw51-r2-zoom-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(temp, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await context.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await setup({ newPage: () => context.newPage() });
    try {
      await showKit(f.page);
      await fit(f.page);
      assert(await f.page.evaluate(() => devicePixelRatio === 2 && Math.abs(outerWidth - innerWidth * 2) <= 2));
      await panel(f.page, 'colors').scrollIntoViewIfNeeded();
      const session = await context.newCDPSession(f.page);
      const capture = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(dir, '09-fixture-native-200-percent.png'), Buffer.from(capture.data, 'base64'));
    } finally { await f.close(); }
  } finally {
    await context?.close();
    rmSync(temp, { recursive: true, force: true });
  }
}

(async () => {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch(options);
  try { await run(browser); } finally { await browser.close(); }
  await zoom();
  console.log('BW-51.1 R2 Chromium empty state, keyboard, discovery, signed persistence and responsive layouts passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

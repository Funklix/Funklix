'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const homeFixture = require('./fixtures/home-browser');
const { B, EMAIL, clone } = require('./fixtures/bw36-13r5-local-runtime');
const { invoke, core, fixture } = require('./check-bw50-1-brand-dna-consistency');

const brandApi = `/api/brands/${B}`;
const screenshots = process.env.BW50_1_SCREENSHOTS || 'work/bw50-1/screenshots';
const options = { executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox'] };

async function setup(browser, language = 'en', viewer = false) {
  const f = await homeFixture(browser)({ empty: true, viewer, prepare(r) {
    const brand = r.db.brands[0];
    brand.name = 'Northstar Toolworks';
    brand.brand_core = core(language);
    if (viewer) {
      brand.owner_email = 'other@example.test';
      r.db.workspaceRole = r.db.brandRole = 'viewer';
    }
  } });
  const { page, r } = f;
  const traffic = { reviews: [], previews: [], commits: [], native: 0 };
  page.on('dialog', () => traffic.native++);
  await page.route('https://example.test/workshop-avatar.png', route => route.fulfill({ path: join(__dirname, 'fixtures/brand-avatar-original.png') }));
  await page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
  await page.route('**/api/enrich-brand-profile', async route => {
    const input = route.request().postDataJSON();
    traffic.reviews.push(input);
    const result = await invoke(r, input, { onProvider: () => traffic.gate });
    const payload = traffic.malformed && result.status === 200 ? { ...result.payload, workspaceId: 'other-workspace' } : result.payload;
    await route.fulfill({ status: result.status, json: payload }).catch(() => {});
  });
  await page.route('**' + brandApi + '/write-preview', async route => {
    const input = route.request().postDataJSON();
    traffic.previews.push(input);
    const res = await r.request('POST', brandApi + '/write-preview', input);
    await route.fulfill({ status: res.statusCode, json: res.body });
  });
  await page.route('**' + brandApi, async route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fallback();
    const token = req.headers()['x-brand-review'];
    traffic.commits.push({ token: !!token, discovery: req.headers()['x-brand-discovery'] });
    const res = await r.request(req.method(), brandApi, req.postDataJSON(), { email: EMAIL }, req.headers());
    await route.fulfill({ status: res.statusCode, json: res.body });
  });
  await page.evaluate(({ id, language }) => {
    state.uiLanguage = language;
    selectSessionBrand(id);
  }, { id: B, language });
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const home = page.locator('.home-creation-entry');
  const enter = async () => {
    await home.locator(`[data-home-id="${B}"]`).waitFor();
    await home.getByRole('button').click();
    await key('creation-phase-2').click();
    await page.locator('.brand-creation').waitFor();
  };
  const idle = () => page.waitForFunction(() => brandProfileController && !brandProfileController.busy());
  const shot = async (name, area, crop = false) => {
    await page.evaluate(() => document.fonts.ready);
    const target = area || page.locator('.profile-consistency h4').first();
    await target.scrollIntoViewIfNeeded();
    await (crop ? target : page).screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
  };
  const cleanClose = async () => { await f.close(); assert.equal(traffic.native, 0); };
  return { ...f, key, enter, idle, shot, traffic, cleanClose };
}

async function desktop(browser) {
  const f = await setup(browser);
  const { page, r, key, enter, idle, shot, traffic } = f;
  const review = page.locator('.profile-consistency');
  const field = name => review.locator(`[data-consistency-field="${name}"]`);
  const saved = () => clone(r.db.brands.find(brand => brand.id === B));
  const dialog = page.locator('.brand-suggestion-dialog[open]');
  try {
    const original = saved();
    const snapshot = clone(r.db.boards);
    await enter();
    await key('review-brand-consistency').waitFor();
    assert.equal(traffic.reviews.length, 0);
    await shot('01-approved-dna-entry', key('review-brand-consistency'));
    let release;
    traffic.gate = new Promise(resolve => { release = resolve; });
    await key('review-brand-consistency').click();
    await key('cancel-brand-consistency').click();
    release(); traffic.gate = null;
    await idle();
    await page.getByText('Consistency review canceled.', { exact: true }).waitFor();
    assert.equal(await field('values').count(), 0);
    await key('review-brand-consistency').focus();
    await page.keyboard.press('Enter');
    await idle();
    await field('values').waitFor();
    await shot('02-summary-and-alignment', field('messagingPillars'));
    assert.match(await field('messagingPillars').innerText(), /Already aligned/);
    await field('toneOfVoice').getByText('View DNA and Profile evidence').click();
    assert.match(await field('toneOfVoice').innerText(), /Approved Brand DNA/);
    await shot('03-tone-and-evidence', field('toneOfVoice'), true);
    await shot('04-values', field('values'), true);
    assert.deepEqual(saved(), original);
    await key('keep-consistency-values').click();
    await field('values').getByText('Existing value kept').waitFor();
    await key('reconsider-consistency-values').click();
    await key('later-consistency-values').click();
    await field('values').getByText('Deferred').waitFor();
    await key('reconsider-consistency-values').click();
    await field('values').getByText('Edit suggestion').click();
    const editor = key('enrichment-values');
    await key('select-consistency-values').check();
    await key('select-consistency-toneOfVoice').check();
    await editor.fill('');
    await key('review-selected-consistency').click();
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /Skipped suggestions/);
    await page.keyboard.press('Escape');
    await idle();
    assert.deepEqual(saved(), original);
    const revised = fixture.en.values + '\nShow workshop owners the trade-offs in writing.';
    await editor.fill(revised);
    await shot('05-bulk-selection', key('select-consistency-values'));
    await key('review-selected-consistency').click();
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /Review Brand Profile changes.*2 suggestions will be saved/s);
    assert.doesNotMatch(await dialog.innerText(), /review_token|\/brand_core\/|"expected"/);
    await shot('06-protected-approval', dialog);
    assert.equal(traffic.commits.length, 0);
    await dialog.getByRole('button', { name: 'Confirm changes' }).click();
    await idle();
    await review.getByText('This review uses an earlier Brand Profile.', { exact: false }).waitFor();
    assert.equal(saved().revision, original.revision + 1);
    assert.deepEqual(saved().brand_core.brandDNA, original.brand_core.brandDNA);
    assert.deepEqual(clone(r.db.boards), snapshot);
    assert.deepEqual(saved().brand_core.toneOfVoice, fixture.en.suggestion);
    assert.equal(saved().brand_core.customTiles.find(tile => tile.moduleType === 'values').content, revised);
    assert.equal(saved().brand_core._profileEvidence.fields.values.origin, 'approved_brand_dna');
    assert.match(saved().brand_core._profileEvidence.fields.values.dnaFingerprint, /^[a-f0-9]{64}$/);
    assert.deepEqual(traffic.commits, [{ token: true, discovery: undefined }]);
    await shot('07-canonical-readback', field('values').getByText('Brand Profile saved'));

    traffic.malformed = true;
    await key('review-brand-consistency').click();
    await idle();
    await page.getByText('Brand consistency could not be reviewed. Try again when ready.', { exact: true }).waitFor();
    assert.equal(traffic.commits.length, 1);
    await key('creation-next').click();
    await page.locator('[data-profile-key="creation-phase-3"][aria-current="step"]').waitFor();
  } finally { await f.cleanClose(); }
}

async function presentation(browser, { mobile = false, viewer = false, zoom = false } = {}) {
  const f = await setup(browser, mobile ? 'de' : 'en', viewer);
  try {
    const { page, key, idle, traffic, shot } = f;
    if (mobile) {
      await page.setViewportSize({ width: 320, height: 760 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    }
    if (viewer) {
      await page.locator(`[data-home-action="profile"][data-home-id="${B}"]`).click();
      await homeFixture.openFullBrandProfile(page, 'Brand DNA');
      assert.equal(await key('review-brand-consistency').count(), 0);
      assert.equal(traffic.reviews.length, 0);
      return;
    }
    if (mobile) {
      await page.locator(`[data-home-action="profile"][data-home-id="${B}"]`).click();
      await homeFixture.openFullBrandProfile(page, 'Brand DNA');
    } else await f.enter();
    await key('review-brand-consistency').click();
    await idle();
    const card = page.locator('.profile-consistency');
    await card.locator('[data-consistency-field="toneOfVoice"]').waitFor();
    assert(await card.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    if (mobile) {
      assert.match(await card.innerText(), /Deine Marke im Einklang/);
      assert.equal(traffic.reviews[0].language, 'de');
      await shot('08-german-mobile-dark', card.locator('[data-consistency-field="toneOfVoice"] h6'));
      await page.emulateMedia({ forcedColors: 'active' });
      assert(await card.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    }
    if (zoom) {
      const dimensions = await page.evaluate(() => ({ ratio: devicePixelRatio, css: innerWidth, native: outerWidth }));
      assert.equal(dimensions.ratio, 2);
      assert(Math.abs(dimensions.css * 2 - dimensions.native) <= 2);
      await key('select-consistency-toneOfVoice').check();
      await key('review-selected-consistency').click();
      const dialog = page.locator('.brand-suggestion-dialog[open]');
      await dialog.waitFor();
      assert(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await page.keyboard.press('Escape');
      await idle();
    }
  } finally { await f.cleanClose(); }
}

(async () => {
  mkdirSync(screenshots, { recursive: true });
  const browser = await chromium.launch(options);
  try { await desktop(browser); await presentation(browser, { mobile: true }); await presentation(browser, { viewer: true }); }
  finally { await browser.close(); }
  const profile = mkdtempSync(join(tmpdir(), 'bw50-1-zoom-'));
  let zoom;
  try {
    zoom = await chromium.launchPersistentContext(profile, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await zoom.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    await presentation(zoom, { zoom: true });
  } finally { await zoom?.close(); rmSync(profile, { recursive: true, force: true }); }
  console.log('BW-50.1 Chromium checks passed for Brand Creation, Brand Profile, signed bulk adoption, narrow layouts and native 200% zoom.');
})().catch(error => { console.error(error); process.exitCode = 1; });

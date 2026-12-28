'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const { setup, open, options } = require('./check-bw50-2-brand-profile-browser');
const { openFullBrandProfile } = require('./fixtures/home-browser');
const { B, W } = require('./fixtures/bw36-13r5-local-runtime');
const kit = require('../brand-kit-contract');
const writes = require('../brand-write-contract');

const output = process.env.BW51_1_R1_EVIDENCE || 'work/bw51-1-r1/evidence';
const endpoint = '/api/brands/' + B;
const source = { url: 'https://tldr.example/styles.css', evidence: 'CSS · --brand-accent' };
const color = { hex: '#FFD166', label: '', role: 'accent', source };
const palette = [{ hex: '#235A87', label: 'Studio Blue', role: 'primary', source: null }];
const reference = { id: '239d180e-0b29-4d81-88fd-ba8f11307d30', type: 'page', url: 'https://tldr.example/studio',
  title: 'Studio light', description: '', notes: 'Directional daylight', category: 'photography' };
const section = (page, id) => page.locator('.smart-brand-kit [data-brand-visual="' + id + '"]');
async function capture(locator, name, fullKit = false) {
  const page = locator.page(), viewport = page.viewportSize();
  if (fullKit) await page.setViewportSize({ width: viewport.width, height: 2450 });
  try {
    await locator.evaluate(() => document.fonts.ready);
    await locator.screenshot({ path: join(output, name + '.png'), animations: 'disabled' });
  } finally { if (fullKit) await page.setViewportSize(viewport); }
}
const key = (page, id) => page.locator('[data-kit-key="' + id + '"]');

async function run(browser, initialKit) {
  const { page, r, close, writes: capturedWrites } = await setup(browser, false, runtime => {
    const core = runtime.db.brands[0].brand_core;
    core.brandAssets.references = ['https://tldr.example/archive'];
    if (initialKit) core[kit.KEY] = { ...kit.empty(), palette, references: [reference] };
  });
  const read = async () => {
    const response = await r.request('GET', endpoint);
    assert.equal(response.statusCode, 200);
    return response.body;
  };
  const draft = () => page.evaluate(() => brandProfileController.state.core.visualBrandKit);
  const review = page.getByRole('dialog', { name: 'Review Brand Profile changes' });
  const openKit = async () => {
    await open(page);
    await openFullBrandProfile(page, 'Brand Assets');
  };
  const save = async () => {
    await key(page, 'save-brand-kit').click();
    await review.locator('.fk-btn-primary').click();
    await page.getByText('Confirmed Brand Kit', { exact: true }).waitFor();
  };
  try {
    let discovery = { version: 1, colors: [color], sourceUrl: source.url };
    let scanStatus = 200, holdScan, scanReturned;
    await page.route('**/api/brands/' + B + '/brand-kit', async route => {
      const input = route.request().postDataJSON();
      if (input.action === 'reference') return route.fulfill({ json: { version: 1, url: input.url, title: 'Light and color collection' } });
      assert.equal(input.action, 'discover');
      if (holdScan) await holdScan();
      await route.fulfill({ status: scanStatus, json: discovery }).catch(() => {});
      scanReturned?.();
    });
    await openKit();
    if (initialKit) {
      const initial = await read();
      await page.evaluate(() => { brandProfileController.state.name = 'Unsaved name'; });
      await key(page, 'edit-fonts').click();
      await key(page, 'font-heading').selectOption('lora');
      await key(page, 'font-body').selectOption('inter');
      await save();
      const saved = await read();
      assert.equal(saved.name, initial.name);
      assert.equal(await page.evaluate(() => brandProfileController.state.name), 'Unsaved name');
      await page.evaluate(() => { brandProfileController.state.name = brandProfileController.state.brand.name; });
      const initialFonts = saved.brand_core[kit.KEY].fonts;
      assert.deepEqual(initialFonts.map(font => [font.role, font.id]), [['heading', 'lora'], ['body', 'inter']]);
      assert.deepEqual(saved.brand_core, { ...initial.brand_core, [kit.KEY]: { ...initial.brand_core[kit.KEY], fonts: initialFonts } });
      await page.reload();
      await page.waitForFunction(() => state.workspaceCatalog.status === "ready" && !state.isBoardLoading && !state.isBoardHydrating);
      await openKit();
      assert.deepEqual((await draft()).fonts, initialFonts);
      await capture(section(page, 'typography'), '01-saved-typography');
      await key(page, 'refresh-website').click();
      await key(page, 'candidates-colors').press('Enter');
      const candidate = page.locator('.brand-kit-candidate').filter({ hasText: color.hex });
      await candidate.waitFor();
      await page.getByText('New suggestions found', { exact: true }).waitFor();
      await page.getByText('Website scanned · ' + source.url, { exact: true }).waitFor();
      await capture(page.locator('.smart-brand-kit'), '02-fonts-retained-during-color-discovery', true);
      assert.deepEqual((await draft()).fonts, initialFonts);
      assert.deepEqual((await read()).brand_core, saved.brand_core);
      await candidate.getByRole('button', { name: 'Add color', exact: true }).click();
      assert.deepEqual(await draft(), { ...saved.brand_core[kit.KEY], palette: [...palette, color] });
      await key(page, 'save-brand-kit').click();
      await review.waitFor();
      assert.doesNotMatch(await review.innerText(), /Heading font|Body font|Typography/);
      assert.deepEqual((await read()).brand_core, saved.brand_core);
      await page.keyboard.press('Escape');
      await page.getByText('Review canceled. Your drafts are retained.').waitFor();
      assert.deepEqual((await draft()).fonts, initialFonts);
      await save();
      const after = await read();
      assert.deepEqual(after.brand_core, { ...saved.brand_core, [kit.KEY]: { ...saved.brand_core[kit.KEY], palette: [...palette, color] } });
      assert.equal(after.logo_revision, saved.logo_revision);
      assert.equal(after.logo_url, saved.logo_url);
      await page.reload();
      await page.waitForFunction(() => state.workspaceCatalog.status === "ready" && !state.isBoardLoading && !state.isBoardHydrating);
      await openKit();
      assert.deepEqual(await draft(), after.brand_core[kit.KEY]);
      await capture(page.locator('.smart-brand-kit'), '03-saved-colors-fonts-references-and-preview', true);
      writeFileSync(join(output, 'canonical-snapshots.json'), JSON.stringify({ initial, saved, after }, null, 2) + '\n');

      async function changeSection(field, action) {
        const before = await read();
        await action();
        const intended = await draft();
        assert.notDeepEqual(intended[field], before.brand_core[kit.KEY][field]);
        await save();
        await page.locator('[data-profile-key="Reload latest Brand"]').click();
        await page.waitForFunction(() => !brandProfileController.busy());
        const confirmed = await read();
        assert.deepEqual(confirmed.brand_core, { ...before.brand_core, [kit.KEY]: { ...before.brand_core[kit.KEY], [field]: intended[field] } });
        assert.deepEqual(await draft(), confirmed.brand_core[kit.KEY]);
      }
      const gallery = section(page, 'references');
      await changeSection('references', async () => {
        await key(page, 'add-reference-link').click();
        await key(page, 'reference-url').fill('https://tldr.example/lookbook');
        await gallery.getByRole('button', { name: 'Add reference link' }).click();
        await gallery.getByText('Light and color collection', { exact: true }).waitFor();
      });
      await changeSection('palette', async () => {
        discovery = { version: 1, colors: [{ ...color, hex: '#90CAF9' }], sourceUrl: source.url };
        await key(page, 'refresh-website').click();
        await key(page, 'candidates-colors').press('Enter');
        const replacement = section(page, 'colors').locator('.brand-kit-candidate');
        await replacement.getByText('Replace a color', { exact: true }).click();
        await replacement.getByLabel('Color to replace').selectOption('1');
        await replacement.getByRole('button', { name: 'Replace selected color' }).click();
        assert.equal((await draft()).palette[1].hex, '#90CAF9');
        await key(page, 'edit-palette').click();
        await key(page, 'color-label-0').fill('Deep Blue');
        await section(page, 'colors').getByRole('button', { name: 'Move earlier' }).last().click();
      });
      await changeSection('fonts', async () => {
        discovery = { version: 1, fonts: [{ family: 'Outfit', role: 'heading', status: 'supported', source }] };
        await key(page, 'refresh-website').click();
        await key(page, 'candidates-fonts').press('Enter');
        const candidate = section(page, 'typography').locator('.brand-kit-candidate');
        await candidate.waitFor();
        assert.equal(await candidate.getByRole('button', { name: 'Accept', exact: true }).count(), 0);
        await candidate.getByRole('button', { name: 'Replace Lora', exact: true }).press('Enter');
        assert(await key(page, 'edit-fonts').evaluate(element => document.activeElement === element));
      });
      await changeSection('references', async () => {
        const details = gallery.locator('details').last();
        if (!await details.evaluate(element => element.open)) await details.locator('summary').click();
        await details.getByRole('button', { name: 'Remove reference' }).click();
      });
      await changeSection('fonts', async () => {
        await key(page, 'edit-fonts').click();
        await key(page, 'font-display').selectOption('outfit');
        await key(page, 'font-heading').selectOption('');
      });

      const unchanged = await read();
      const incomplete = structuredClone(unchanged);
      delete incomplete.brand_core[kit.KEY].fonts;
      await page.route('**' + endpoint, route => route.fulfill({ json: incomplete }), { times: 1 });
      await page.locator('[data-profile-key="Reload latest Brand"]').click();
      await page.getByText('The saved Brand Kit could not be verified. Your inputs are retained.', { exact: true }).waitFor();
      assert.deepEqual(await draft(), unchanged.brand_core[kit.KEY]);
      discovery = { version: 1, colors: [], fonts: [] };
      await key(page, 'refresh-website').click();
      await page.getByText(/No usable website styling was found/).waitFor();
      scanStatus = 422;
      discovery = { code: 'WEBSITE_STYLES_UNAVAILABLE' };
      await key(page, 'refresh-website').click();
      await page.getByText(/Website styling is unavailable/).waitFor();
      assert.deepEqual(await draft(), unchanged.brand_core[kit.KEY]);
      assert.deepEqual(await read(), unchanged);

      const other = r.db.brands[1].id;
      let release, started;
      const returned = new Promise(resolve => { release = resolve; });
      const startedScan = new Promise(resolve => { started = resolve; });
      const finishedScan = new Promise(resolve => { scanReturned = resolve; });
      holdScan = () => { started(); return returned; };
      scanStatus = 200;
      discovery = { version: 1, colors: [color] };
      await key(page, 'refresh-website').click();
      await startedScan;
      await page.evaluate(({ id, workspace_id }) => openRegularBrandProfile({ id, workspace_id, section: 'Brand Assets' }), { id: other, workspace_id: W });
      await page.waitForFunction(id => brandProfileController?.state.brand.id === id, other);
      release();
      await finishedScan;
      assert.equal(await page.locator('.brand-kit-candidate').count(), 0);
      assert.deepEqual(await read(), unchanged);
      console.log('Exact sequence: confirmed fonts, browser reload, website discovery, acceptance, preview/cancel, confirmation and reload retained both font roles, Logo and reference.');
    } else {
      const original = await read();
      await key(page, 'refresh-website').click();
      await key(page, 'candidates-colors').press('Enter');
      await page.locator('.brand-kit-candidate').getByRole('button', { name: 'Add color', exact: true }).click();
      const fonts = [{ id: 'lora', role: 'heading', weight: 600, source: null }, { id: 'inter', role: 'body', weight: 400, source: null }];
      const input = writes.command(original, { name: original.name,
        brand_core: { ...original.brand_core, [kit.KEY]: { ...kit.empty(), fonts } } }, W);
      const preview = await r.request('POST', endpoint + '/write-preview', input);
      assert.equal(preview.statusCode, 200);
      const result = await r.request('PUT', endpoint, input, undefined, { 'X-Brand-Review': preview.body.review_token });
      assert.equal(result.statusCode, 200);
      await key(page, 'save-brand-kit').click();
      await page.getByText(/This Brand changed elsewhere/).first().waitFor();
      assert.deepEqual((await read()).brand_core[kit.KEY].fonts, fonts);
      await page.locator('[data-profile-key="Reload latest Brand"]').click();
      await page.waitForFunction(() => !brandProfileController.busy());
      const rebased = await draft();
      await save();
      assert.deepEqual({ draft: rebased.fonts, saved: (await read()).brand_core[kit.KEY].fonts }, { draft: fonts, saved: fonts });
      console.log('Concurrent first save: stale preview blocked, reload rebased palette only, confirmation preserved concurrently saved fonts.');
    }
  } finally { capturedWrites.length = 0; await close(); }
}

async function onboarding(browser) {
  const { r, page, close } = await setup(browser);
  const website = 'https://tldr.example/';
  const before = (await r.request('GET', endpoint)).body;
  try {
    await page.route('**' + endpoint + '/discovery?*', route => route.fulfill({ json: { discovery: {
      domain: website, revision: before.revision, identity: {}, review: { name: 'accepted', website: 'accepted', logo: 'accepted' }
    } } }));
    let scans = 0;
    await page.route('**' + endpoint + '/brand-kit', route => {
      scans++;
      assert.deepEqual(route.request().postDataJSON(), { action: 'discover', revision: before.revision, workspaceId: W });
      return route.fulfill({ json: { version: 1, sourceUrl: website, colors: [color] } });
    });
    await page.evaluate(({ id, workspace_id }) => openRegularBrandProfile({ id, workspace_id }, null, true), { id: B, workspace_id: W });
    await page.locator('[data-profile-key="creation-phase-0"]').click();
    const action = page.getByRole('button', { name: 'Review website colors and fonts' });
    await action.waitFor();
    assert.equal(scans, 0);
    await action.click();
    await page.getByText('New suggestions found', { exact: true }).waitFor();
    await key(page, 'candidates-colors').press('Enter');
    await page.locator('.brand-kit-candidate').getByText(color.hex + ' · Accent').waitFor();
    assert.equal(scans, 1);
    assert.deepEqual((await r.request('GET', endpoint)).body, before);
    console.log('Brand Creation reached visual suggestions from the confirmed website without a canonical write.');
  } finally { await close(); }
}

(async () => {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch(options);
  try { await run(browser, true); await run(browser, false); await onboarding(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

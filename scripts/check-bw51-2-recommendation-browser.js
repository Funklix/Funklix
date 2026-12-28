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
const writes = require('../brand-write-contract');
const kit = require('../brand-kit-contract');

const directory = process.env.BW51_2_SCREENSHOTS || 'work/bw51-2/screenshots';
const endpoint = '/api/brands/' + B;
const scanUrl = 'https://tldr.example/';
const key = (page, id) => page.locator('[data-kit-key="' + id + '"]');
const panel = (page, id) => page.locator('.smart-brand-kit [data-brand-visual="' + id + '"]');
const review = page => page.getByRole('dialog', { name: 'Review Brand Profile changes' });
const reference = { id: 'a684ca61-7111-4aa3-8ef2-610c540f36d0', type: 'page', url: scanUrl,
  title: 'Editorial reference', description: '', notes: '', category: 'typography' };
const cssColors = ':root{--brand-primary:#5433A9;--brand-accent:#F2BB77}body{background:#1B1627;color:#F4EBFF}';
const cssFonts = 'h1{font-family:Lora,serif;font-weight:700}body{font-family:"Inter Variable",sans-serif;font-weight:400}';

async function fixture(browser, viewer = false) {
  const f = await setup(browser, viewer, runtime => {
    runtime.db.brands[0].brand_core[kit.KEY] = { ...kit.empty(), references: [reference] };
  });
  f.page.on('pageerror', error => console.error(error.stack));
  const control = { partial: false, insufficient: false, hold: null, scanCount: 0 };
  const handler = createHandler({
    session: () => ({ email: 'editor@example.test' }),
    async authorize(context) {
      const current = f.r.db.brands[0];
      assert.equal(context.workspaceId, W);
      assert.equal(context.revision, current.revision);
      return current;
    },
    discover: url => discover(url, {
      async retrieve(href, options) {
        if (options.documentType === 'robots') return { internalDocument: 'User-agent: *\nAllow: /' };
        assert.equal(href, scanUrl);
        const styles = control.insufficient ? 'body{font-family:system-ui}' : cssColors + (control.partial ? '' : cssFonts);
        return { source: { url }, internalHtml: '<style>' + styles + '</style>' };
      }
    })
  });
  await f.page.route('**' + endpoint + '/brand-kit', async route => {
    control.scanCount++;
    assert.equal(route.request().method(), 'POST');
    if (control.hold) await control.hold;
    const res = {
      setHeader() {},
      status(status) { this.statusCode = status; return this; },
      json(body) { this.body = body; }
    };
    await handler({ method: 'POST', query: { id: B }, body: route.request().postDataJSON() }, res);
    await route.fulfill({ status: res.statusCode, json: res.body }).catch(() => {});
  });
  return { ...f, control };
}

async function showKit(page) {
  await open(page);
  await openFullBrandProfile(page, 'Brand Assets');
}

async function scan(page) {
  await key(page, 'refresh-website').press('Enter');
  await panel(page, 'recommendation').waitFor();
}

async function shot(locator, name) {
  await locator.page().evaluate(() => document.fonts.ready.then(() => undefined));
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: join(directory, name + '.png'), animations: 'disabled' });
}

async function committed(f, edit) {
  const brand = (await f.r.request('GET', endpoint)).body;
  const core = structuredClone(brand.brand_core);
  edit(core[kit.KEY]);
  const command = writes.command(brand, { name: brand.name, brand_core: core }, W);
  const preview = await f.r.request('POST', endpoint + '/write-preview', command);
  assert.equal(preview.statusCode, 200);
  const result = await f.r.request('PUT', endpoint, command, undefined, { 'X-Brand-Review': preview.body.review_token });
  assert.equal(result.statusCode, 200);
}

async function run(browser) {
  const f = await fixture(browser);
  const { page, control } = f;
  const current = () => structuredClone(f.r.db.brands[0]);
  const draft = () => page.evaluate(() => brandProfileController.state.core.visualBrandKit);
  const recommendation = panel(page, 'recommendation');
  try {
    await showKit(page);
    const original = current();
    control.insufficient = true;
    await scan(page);
    await recommendation.getByRole('heading', { name: 'Website styling review' }).waitFor();
    assert.equal(await key(page, 'use-recommended-kit').count(), 0);
    await key(page, 'keep-current-kit').press('Enter');
    control.insufficient = false;
    await scan(page);
    assert.deepEqual(current(), original);
    assert.deepEqual(await draft(), original.brand_core[kit.KEY]);
    assert.equal(await page.getByRole('region', { name: 'Your recommended Brand Kit ✨' }).count(), 1);
    assert.equal(await recommendation.getAttribute('aria-labelledby'), 'brand-kit-recommendation-title');
    assert.equal(await panel(page, 'colors').locator('.brand-kit-candidate').first().isVisible(), false);
    await page.waitForFunction(() => {
      const heading = document.querySelector('[data-brand-visual=recommendation] .brand-kit-sample-heading');
      const body = document.querySelector('[data-brand-visual=recommendation] .brand-kit-sample-body');
      return heading && body && !heading.dataset.fontPreview && !body.dataset.fontPreview
        && getComputedStyle(heading).fontFamily.includes('Kit Lora')
        && getComputedStyle(heading).fontWeight === '700' && getComputedStyle(body).fontFamily.includes('Kit Inter');
    });
    await shot(recommendation, '01-fixture-recommended-kit');
    await shot(recommendation.getByRole('list', { name: 'Recommended color palette' }), '02-fixture-color-palette');
    await shot(recommendation.locator('.brand-kit-sample'), '03-fixture-typography');
    const sources = recommendation.getByText('Recommendation sources', { exact: true });
    await sources.press('Enter');
    assert(await recommendation.getByRole('link').first().isVisible());
    assert.match(await recommendation.innerText(), /Inter Variable is unavailable/);
    await sources.press('Enter');

    await key(page, 'keep-current-kit').press('Enter');
    await recommendation.waitFor({ state: 'detached' });
    assert(await key(page, 'refresh-website').evaluate(node => node === document.activeElement));
    assert.deepEqual(await draft(), original.brand_core[kit.KEY]);
    assert.equal(f.writes.length, 0);

    await panel(page, 'references').getByText('Reference details', { exact: true }).press('Enter');
    const manualReference = { ...reference, title: 'Manual reference draft' };
    await key(page, 'reference-title-' + reference.id).fill(manualReference.title);
    await scan(page);
    await key(page, 'use-recommended-kit').press('Enter');
    const dialog = review(page);
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /#5433A9/);
    assert.match(await dialog.innerText(), /Lora/);
    assert.deepEqual(f.writes, [{ path: endpoint + '/write-preview', method: 'POST' }]);
    assert.deepEqual(current(), original);
    assert.equal((await draft()).palette.length, 4);
    assert.equal((await draft()).fonts.length, 2);
    assert.deepEqual((await draft()).references, [manualReference]);
    assert.doesNotMatch(await dialog.innerText(), /Manual reference draft/);
    await shot(dialog, '07-fixture-protected-confirmation');
    await page.keyboard.press('Escape');
    await page.getByText('Review canceled. Your drafts are retained.').waitFor();
    assert.deepEqual(current(), original);
    await shot(panel(page, 'preview'), '06-fixture-one-click-draft');
    await key(page, 'save-brand-kit').click();
    await dialog.locator('.fk-btn-primary').click();
    await page.getByText('Colors and fonts saved. Your reference edits are still in the draft.').waitFor();
    const saved = current();
    const afterSave = await draft();
    assert.deepEqual(afterSave.references, [manualReference]);
    assert.deepEqual(saved.brand_core, { ...original.brand_core, [kit.KEY]: { ...afterSave, references: [reference] } });
    assert.equal(saved.logo_revision, original.logo_revision);
    assert.equal(saved.logo_object_path, original.logo_object_path);
    assert.equal(saved.revision, original.revision + 1);
    assert.deepEqual(f.writes.map(write => [write.method, write.path]), [
      ['POST', endpoint + '/write-preview'], ['POST', endpoint + '/write-preview'], ['PUT', endpoint]
    ]);
    await page.reload();
    await page.waitForFunction(() => state.workspaceCatalog.status === 'ready');
    await showKit(page);
    assert.deepEqual(await draft(), saved.brand_core[kit.KEY]);
    await shot(panel(page, 'preview'), '08-fixture-saved-reload');

    // Alter the existing pairing so that the scan proposes explicit role replacements.
    await committed(f, value => {
      value.palette.find(color => color.role === 'primary').hex = '#365E81';
      value.fonts.find(font => font.role === 'heading').id = 'outfit';
    });
    await page.evaluate(() => brandProfileController.reload());
    await scan(page);
    assert.equal(await key(page, 'replace-recommended-primary').isChecked(), false);
    assert.equal(await key(page, 'replace-recommended-heading').isChecked(), false);
    await shot(recommendation, '04-fixture-existing-versus-proposed');
    await key(page, 'replace-recommended-heading').press('Space');
    assert.equal(await key(page, 'replace-recommended-heading').isChecked(), true);
    assert(await key(page, 'replace-recommended-heading').evaluate(node => node === document.activeElement));
    await key(page, 'customize-recommended-kit').press('Enter');
    await key(page, 'font-heading').waitFor();
    assert.equal(await key(page, 'font-heading').inputValue(), 'lora');
    assert.equal((await draft()).palette.find(color => color.role === 'primary').hex, '#365E81');
    await key(page, 'weight-heading').selectOption('600');
    assert.equal((await draft()).fonts.find(font => font.role === 'heading').weight, 600);
    await shot(page.locator('.brand-kit-identity'), '05-fixture-customize');

    // A second editor changes the same collection. Restoring it leaves the palette and references alone.
    await committed(f, value => { value.fonts.find(font => font.role === 'heading').weight = 500; });
    const concurrent = current();
    await key(page, 'save-brand-kit').click();
    await page.getByText(/This Brand changed elsewhere/).first().waitFor();
    assert.deepEqual(current(), concurrent);
    await page.locator('[data-profile-key="Reload latest Brand"]').click();
    await key(page, 'restore-recommendation-conflict').waitFor();
    assert.equal((await draft()).fonts.find(font => font.role === 'heading').weight, 600);
    const writesBefore = f.writes.length;
    await key(page, 'save-brand-kit').click();
    await page.waitForFunction(() => !brandProfileController.busy());
    assert.equal(f.writes.length, writesBefore);
    await key(page, 'restore-recommendation-conflict').click();
    assert.deepEqual(await draft(), concurrent.brand_core[kit.KEY]);

    // A rejected confirmation retains the complete draft and can be re-reviewed.
    await scan(page);
    await key(page, 'replace-recommended-primary').press('Space');
    await key(page, 'use-recommended-kit').press('Enter');
    await dialog.waitFor();
    await page.route('**' + endpoint, route => route.request().method() === 'PUT'
      ? route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }) : route.fallback(), { times: 1 });
    await dialog.locator('.fk-btn-primary').click();
    await page.getByText('The save was not confirmed. Your inputs are retained. Retry safely.', { exact: true }).waitFor();
    assert.deepEqual(current(), concurrent);
    assert.equal((await draft()).palette.find(color => color.role === 'primary').hex, '#5433A9');

    control.partial = true;
    await scan(page);
    await recommendation.getByText(/could not support a complete font pairing/).waitFor();
    await shot(recommendation, '09-fixture-partial-evidence');
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { state.uiLanguage = 'de'; brandProfileController.render(); });
    await recommendation.getByRole('heading', { name: 'Dein empfohlenes Marken-Kit ✨' }).waitFor();
    await fit(page);
    assert(await recommendation.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await recommendation.evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: join(directory, '10-fixture-german-320px.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1200, height: 1000 });
    await page.evaluate(() => { state.uiLanguage = 'en'; document.documentElement.dataset.theme = 'dark'; brandProfileController.render(); });
    await shot(recommendation, '11-fixture-dark-mode');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await fit(page);
    assert(await recommendation.locator('.brand-kit-swatch').first().evaluate(node => {
      const style = getComputedStyle(node);
      return style.forcedColorAdjust === 'none' && style.animationName === 'none';
    }));

    let release;
    control.hold = new Promise(resolve => { release = resolve; });
    const newRequest = page.waitForRequest(request => request.url().endsWith('/brand-kit') && request.method() === 'POST');
    await key(page, 'refresh-website').click();
    const started = await newRequest;
    assert.equal(started.postDataJSON().revision, concurrent.revision);
    const other = f.r.db.brands[1].id;
    await page.evaluate(({ id, workspace_id }) => {
      void openRegularBrandProfile({ id, workspace_id, section: 'Brand Assets' });
    }, { id: other, workspace_id: W });
    const leave = page.locator('#brand-leave-dialog');
    if (await leave.isVisible()) await leave.locator('.brand-leave-discard').click();
    release();
    await page.waitForFunction(id => brandProfileController?.state.brand.id === id, other);
    assert.equal(await recommendation.count(), 0);
    assert.deepEqual(current(), concurrent);
  } finally {
    f.writes.length = 0;
    await f.close();
  }
}

async function viewer(browser) {
  const f = await fixture(browser, true);
  try {
    await showKit(f.page);
    assert.equal(await key(f.page, 'refresh-website').count(), 0);
    assert.equal(await key(f.page, 'use-recommended-kit').count(), 0);
    assert.equal(f.control.scanCount, 0);
  } finally { await f.close(); }
}

async function zoom() {
  const temp = mkdtempSync(join(tmpdir(), 'bw51-2-zoom-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(temp, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await context.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await fixture({ newPage: () => context.newPage() });
    try {
      await showKit(f.page);
      await scan(f.page);
      await fit(f.page);
      assert(await f.page.evaluate(() => devicePixelRatio === 2 && Math.abs(outerWidth - innerWidth * 2) <= 2));
      await panel(f.page, 'recommendation').scrollIntoViewIfNeeded();
      const session = await context.newCDPSession(f.page);
      const capture = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(directory, '12-fixture-native-200-percent.png'), Buffer.from(capture.data, 'base64'));
    } finally { await f.close(); }
  } finally {
    await context?.close();
    rmSync(temp, { recursive: true, force: true });
  }
}

(async () => {
  mkdirSync(directory, { recursive: true });
  const browser = await chromium.launch(options);
  try {
    await run(browser);
    await viewer(browser);
  } finally { await browser.close(); }
  await zoom();
  console.log('BW-51.2 Chromium previews, combined signed adoption, conflicts, readback and accessibility passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

'use strict';

const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const { options, setup, open, fit, nativeZoom } = require('./check-bw50-2-brand-profile-browser');
const { B, W } = require('./fixtures/bw36-13r5-local-runtime');
const enrichment = require('../brand-enrichment-contract');

const screenshots = process.env.BW50_3_SCREENSHOTS || 'work/bw50-3/screenshots';
const rows = [
  ['proposed', 'Show the source clip before opening the editor.'],
  ['approved', 'Lead with the moment viewers will want to share.'],
  ['rejected', 'Lead every clip with a brand animation.'],
  ['archived', 'Publish the weekly recap on Monday.']
].map(([status, statement]) => ({
  id: status, status, statement, source_type: 'manual', proposer: 'Alex',
  created_at: '2026-10-12T10:00:00Z', updated_at: '2026-10-12T10:00:00Z',
  evidence_summary: status === 'approved' ? 'Reviewed during the October campaign retrospective.' : ''
}));

const key = (page, id) => page.locator(`[data-profile-key="${id}"]`);
const action = (page, id) => page.locator(`[data-learning-action="${id}"]`);
const layout = (page, selector) => page.locator(selector).evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length);

async function shot(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelector('#brand-workspace-detail').scrollTop = 0;
  });
  await page.screenshot({ path: join(screenshots, name+'.png'), animations: 'disabled' });
}

async function learningFixture(page, canWrite) {
  let records = [];
  const statuses = [];
  await page.route(`**/api/brands/${B}/learnings?*`, route => {
    assert.equal(route.request().method(), 'GET');
    const status = new URL(route.request().url()).searchParams.get('status');
    statuses.push(status);
    const counts = Object.fromEntries(rows.map(row => [row.status, records.filter(item => item.status === row.status).length]));
    return route.fulfill({ json: {
      contract: 'brand_learnings_v1', brand: { id: B, name: 'TLDR', revision: 1 },
      can_write: canWrite, counts, learnings: records.filter(row => status === 'all' || row.status === status), has_more: false
    } });
  });
  return { statuses, populate: () => { records = rows; } };
}

async function verifyLearnings(page, fixture) {
  await key(page, 'Brand Learnings').click();
  await page.getByRole('heading', { name: 'No learnings yet.' }).waitFor();
  assert(await action(page, 'add').evaluate(node => node.classList.contains('fk-btn-primary')));
  assert(await page.locator('[data-learning-advisor-open]').evaluate(node => node.classList.contains('fk-btn-secondary')));
  await shot(page, '08-learnings-empty');
  await action(page, 'add').press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add learning' });
  assert(await dialog.getByRole('textbox').first().evaluate(node => node === document.activeElement));
  await page.keyboard.press('Escape');
  assert(await action(page, 'add').evaluate(node => node === document.activeElement));

  fixture.populate();
  const filters = page.getByRole('group', { name: 'Filter learnings' });
  const cards = page.locator('.learning-card');
  const cases = [
    ['active', 'all', ['proposed', 'approved']], ['review', 'proposed', ['proposed']],
    ['approved', 'approved', ['approved']], ['rejected', 'rejected', ['rejected']],
    ['archived', 'archived', ['archived']], ['all', 'all', ['proposed', 'approved', 'rejected', 'archived']]
  ];
  for (const [id, status, visible] of cases) {
    const filter = filters.locator(`[data-learning-action="${id}"]`);
    await filter.press('Enter');
    await page.waitForFunction(({ id, count }) => {
      const current = document.querySelector(`.learning-filters [data-learning-action="${id}"]`);
      return current === document.activeElement && !current.disabled && document.querySelectorAll('.learning-card').length === count;
    }, { id, count: visible.length });
    assert.equal(fixture.statuses.at(-1), status);
    assert.deepEqual(await cards.evaluateAll(items => items.map(item => item.dataset.learningId)), visible);
    assert.equal(await filter.getAttribute('aria-pressed'), 'true');
    if (id === 'active') await shot(page, '09-learnings-populated');
  }
}

async function verifyProfile(browser) {
  const f = await setup(browser, false, runtime => {
    const core = runtime.db.brands[0].brand_core;
    core[enrichment.KEY] = { version: enrichment.VERSION, fields: {
      brandCore: { decision: 'accepted', value: core.brandCore, evidence: [
        { url: 'https://tldr.example/about', excerpt: 'Capture the best moments from their livestreams.' }
      ] }
    } };
    runtime.db.brands[1].brand_core.brandDNA = {
      userApproved: false, primaryArchetype: 'Unapproved example',
      avatar: { userApproved: false, imageUrl: '/docs/design/bw49-brand-experience/avatar-study.webp' }
    };
    runtime.db.brands.push({
      ...runtime.db.brands[1], id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', name: 'Long Profile',
      brand_core: { brandCore: 'Our team serves independent creators. '.repeat(30) + 'Full description marker.' }
    });
  });
  const { page } = f;
  const learnings = await learningFixture(page, true);
  try {
    await open(page);
    assert.equal(await layout(page, '.profile-overview-grid'), 2);
    assert(await key(page, 'open-brand-creation').evaluate(node => node.classList.contains('fk-btn-primary')));
    assert.equal(await page.locator('.profile-actions .fk-btn-primary').count(), 0);
    assert.equal(await page.locator('.profile-overview-essentials article').count(), 3);
    await page.waitForFunction(() => document.querySelector('.profile-overview-portrait img')?.naturalWidth > 0);
    assert.match(await page.locator('.profile-overview-personality').innerText(), /Creator.*Sage/s);
    await shot(page, '01-overview-light');
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await shot(page, '02-overview-dark');
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

    await key(page, 'overview-open-brandCore').press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'profile-builder-field-brandCore');
    const card = page.locator('[data-builder-field="brandCore"]');
    assert.match(await card.innerText(), /User-confirmed.*TLDR helps creators/s);
    const edit = key(page, 'builder-edit-brandCore');
    const source = card.getByText('View sources', { exact: true });
    const assistance = key(page, 'assistance-brandCore');
    assert(await card.evaluate(node => node.getBoundingClientRect().height <= 160));
    assert(Math.abs((await edit.boundingBox()).y - (await assistance.boundingBox()).y) <= 1);
    assert(!await key(page, 'suggest-brandCore').isVisible());
    await shot(page, '03-foundation-read');
    await source.press('Enter');
    assert.equal(await card.getByRole('link').getAttribute('href'), 'https://tldr.example/about');
    await source.press('Enter');
    await edit.press('Enter');
    await key(page, 'Brand description').fill('Keep this draft when I move between topics.');
    await assistance.press('Enter');
    assert(await key(page, 'suggest-brandCore').isVisible());
    await key(page, 'Explain it:brandCore').press('Enter');
    assert.equal(await card.locator('[data-disclosure="Explain it:brandCore"]').evaluate(node => node.open), true);
    assert(await key(page, 'Challenge this:brandCore').isVisible());
    await shot(page, '04-foundation-edit');

    await key(page, 'Voice & Messaging').click();
    await shot(page, '05-voice-and-messaging');
    await key(page, 'Foundation').click();
    assert.equal(await key(page, 'Brand description').inputValue(), 'Keep this draft when I move between topics.');
    assert.equal(await page.evaluate(id => selectSessionBrand(id), f.r.db.brands[1].id), false);
    await page.getByRole('button', { name: 'Keep editing' }).click();
    assert.equal(await key(page, 'Brand description').inputValue(), 'Keep this draft when I move between topics.');
    await key(page, 'discard-profile-changes').click();
    await key(page, 'Brand DNA').click();
    assert(await key(page, 'review-brand-consistency').isVisible());
    await shot(page, '06-brand-dna');
    await key(page, 'Brand Avatar').click();
    await page.waitForFunction(() => document.querySelector('[data-avatar-result="approved"] img')?.naturalWidth > 0);
    await shot(page, '07-brand-avatar');
    await verifyLearnings(page, learnings);

    const [, empty, long] = f.r.db.brands;
    for (const brand of [empty, long]) {
      assert(await page.evaluate(id => selectSessionBrand(id), brand.id));
      await open(page);
      if (brand === empty) {
        assert(await key(page, 'overview-open-foundation').isVisible());
        assert.equal(await page.locator('.profile-overview-portrait').count(), 0);
        assert.doesNotMatch(await page.locator('.profile-overview-grid').innerText(), /Unapproved example/);
      } else {
        const value = page.locator('[data-disclosure="overview-value:brandCore"]');
        assert(await page.locator('.profile-overview-excerpt').isVisible());
        assert(!await value.getByText(/Full description marker/).isVisible());
        await value.locator('summary').press('Enter');
        assert(await value.getByText(/Full description marker/).isVisible());
      }
    }

    assert(await page.evaluate(id => selectSessionBrand(id), B));
    await open(page);
    await page.setViewportSize({ width: 768, height: 1000 });
    await fit(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => {
      state.uiLanguage = FunklixLanguage.setUiLanguage('de'); translateInterface(); brandProfileController.render();
    });
    await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
    assert.equal(await layout(page, '.profile-overview-grid'), 1);
    assert.equal(await key(page, 'open-brand-creation').evaluate(node => getComputedStyle(node).transitionDuration), '0s');
    await fit(page);
    const select = key(page, 'profile-topic-picker');
    await select.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-section-title]').textContent(), 'Fundament');
    assert(await page.locator('[data-section-title]').evaluate(node => node === document.activeElement));
    await fit(page);
    await page.emulateMedia({ forcedColors: 'none' });
    await shot(page, '10-german-mobile');
    await select.selectOption('7');
    await page.getByRole('group', { name: 'Learnings filtern' }).waitFor();
    await fit(page);
  } finally { await f.close(); }
}

async function verifyViewer(browser) {
  const f = await setup(browser, true);
  try {
    const fixture = await learningFixture(f.page, false);
    fixture.populate();
    await open(f.page, { id: B, workspace_id: W, section: 'Brand Learnings' });
    await f.page.getByText(/Your access is read-only/).last().waitFor();
    assert.equal(await action(f.page, 'add').count(), 0);
    assert.equal(await f.page.locator('.learning-card .learning-actions').count(), 0);
    assert.equal(await f.page.locator('.learning-card').count(), 2);
  } finally { await f.close(); }
}

(async () => {
  mkdirSync(screenshots, { recursive: true });
  const browser = await chromium.launch(options);
  try {
    await verifyProfile(browser);
    await verifyViewer(browser);
  } finally { await browser.close(); }
  await nativeZoom(screenshots, '11-native-200-percent');
  console.log('BW-50.3 Profile visual hierarchy, disclosures, Learnings, roles, themes and responsive fixtures passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

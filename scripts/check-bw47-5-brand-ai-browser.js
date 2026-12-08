'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const homeFixture = require('./fixtures/home-browser');
const { EMAIL } = require('./fixtures/bw36-13r5-local-runtime');
const fixtures = require('./fixtures/bw47-5-field-quality.json');

const output = 'work/bw47-5/screenshots';
fs.mkdirSync(output, { recursive: true });

async function check(browser, language) {
  const scenario = fixtures[language];
  const quote = scenario.description.split('. ')[0];
  const [goodValues, wrongValues] = scenario.fields.values;
  const brandFixture = await homeFixture(browser)({ empty: true, prepare(runtime) {
    runtime.db.brands[0].brand_core.brandCore = scenario.description;
    runtime.db.brands[0].brand_core.valueProposition = scenario.fields.valueProposition[0];
  } });
  const { page, r } = brandFixture;
  const de = language === 'de';
  let mode = 'wrong', calls = 0, release, requestCount = 0;
  const fixtureValue = value => ({ value, classification: 'ai_interpretation', evidence: [{ sourceId: 'canonical', excerpt: quote }] });
  const handler = r.load('api/enrich-brand-profile.js').createHandler({
    getSessionUser: () => ({ email: EMAIL }), logDiagnostic() {},
    async fetch(_url, init) {
      calls++;
      const key = Object.keys(JSON.parse(init.body).response_format.json_schema.schema.properties.fields.properties)[0];
      if (mode === 'provider') return { ok: false, status: 503, json: async () => ({}) };
      if (mode === 'delayed') await new Promise(resolve => { release = resolve; });
      const fields = ['missing', 'delayed', 'render-error', 'merge-error'].includes(mode) ? {} : key === 'valueProposition'
        ? { [key]: { value: null, classification: 'no_improvement', evidence: [] } }
        : { [key]: fixtureValue(mode === 'valid' ? goodValues : wrongValues) };
      return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ fields }) } }] }) };
    }
  });
  await page.route('**/api/enrich-brand-profile', async route => {
    requestCount++;
    const result = { statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    const body = route.request().postDataJSON();
    if (mode === 'malformed') {
      await route.fulfill({ json: { version: 'brand-enrichment/v1', brandId: body.brandId, revision: body.revision, questions: [], fields: [] } });
      return;
    }
    await handler({ method: 'POST', body }, result);
    if (mode === 'merge-error') await page.evaluate(() => {
      const stringify = JSON.stringify;
      JSON.stringify = function (value, ...args) {
        if (value?.id === 'vision' && typeof value.question === 'string') {
          JSON.stringify = stringify;
          throw new Error('Fixture state merge error');
        }
        return stringify.call(this, value, ...args);
      };
    });
    if (mode === 'render-error') await page.evaluate(() => {
      const create = document.createElement;
      document.createElement = function (tag, options) {
        if (tag === 'section') {
          document.createElement = create;
          throw new Error('Fixture render error');
        }
        return create.call(this, tag, options);
      };
    });
    await route.fulfill({ status: result.statusCode, json: result.body });
  });
  const button = key => page.locator(`[data-profile-key="${key}"]`);
  const card = field => page.locator(`[data-builder-field="${field}"]`);
  const values = card('values');
  const idle = () => page.waitForFunction(() => !brandProfileController.busy());
  const capture = async (field, name) => {
    if (de && name !== '02-withheld') return;
    await card(field).screenshot({ path: `${output}/${name}${de ? '-de-dark-mobile' : ''}.png`, animations: 'disabled' });
  };
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(locale => { state.uiLanguage = FunklixLanguage.setUiLanguage(locale); translateInterface(); openRegularBrandProfile(); }, language);
    await page.waitForFunction(() => brandProfileController && canonicalBrandDetail.status === 'ready');
    await require('./fixtures/home-browser').openLegacyBrandBuilder(page);
    await button('builder-brand_foundation').click();
    if (de) {
      await page.setViewportSize({ width: 375, height: 900 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; brandProfileController.render(); });
    }

    await button('suggest-values').focus();
    await page.keyboard.press('Enter');
    await idle();
    assert.equal(calls, 2);
    assert.equal(await button('accept-enrichment-values').count(), 0);
    assert.match(await values.textContent(), de ? /keinen passenden Inhalt/ : /could not prepare content that fits/);
    assert(!((await values.textContent()).includes(wrongValues)));
    assert(await button('suggest-values').evaluate(node => node === document.activeElement));
    await capture('values', '02-withheld');

    mode = 'provider';
    await button('suggest-values').click();
    await idle();
    assert.match(await values.locator('.profile-field-result').textContent(), de ? /vorübergehend nicht verfügbar/ : /provider is temporarily unavailable/);
    await capture('values', '04-provider-error');

    mode = 'valid';
    await button('suggest-values').click();
    await idle();
    assert(await button('accept-enrichment-values').isEnabled());
    assert.equal(await values.locator('.profile-values-proposal p').textContent(), goodValues);
    await capture('values', '01-valid-values');

    await values.locator('[data-disclosure="proposal-edit:values"]>summary').click();
    await button('enrichment-values').fill(goodValues + '\nReviewed edit');
    mode = 'missing';
    await button('questions-values').click();
    await idle();
    await button('answer-values').fill(de ? 'Reparatur vor Austausch.' : 'Repair before replacement.');
    await button('Prepare my suggestion').click();
    await idle();
    assert.match(await values.locator('.profile-field-result').textContent(), de ? /Entwurf bleibt verfügbar/ : /current draft is still available/);
    assert.equal(await button('enrichment-values').inputValue(), goodValues + '\nReviewed edit');
    await capture('values', '05-retained-draft');

    await button('suggest-mission').click();
    await idle();
    assert.match(await card('mission').textContent(), de ? /Es wurde kein Wert erstellt/ : /No value was generated/);
    assert.match(await card('mission').textContent(), de ? /Welche Veränderung/ : /What change/);
    assert(await button('accept-enrichment-values').isEnabled());

    mode = 'malformed';
    await button('suggest-mission').click();
    await idle();
    assert.equal(await card('mission').locator('.profile-field-result').count(), 1);
    assert(await button('accept-enrichment-values').isEnabled());

    mode = 'valid';
    await button('suggest-valueProposition').click();
    await idle();
    assert.match(await card('valueProposition').textContent(), de ? /Inhalt kann so bleiben/ : /Keep your saved value/);
    await capture('valueProposition', '03-keep-saved');

    mode = 'merge-error';
    await button('suggest-vision').click();
    await idle();
    assert.match(await card('vision').locator('.profile-field-result').textContent(), de ? /Vorschläge konnten nicht erstellt/ : /Suggestions could not be prepared/);
    assert.equal(await card('vision').locator('.profile-enrichment-proposal').count(), 0);
    assert(await button('accept-enrichment-values').isEnabled());

    mode = 'render-error';
    await button('suggest-mission').click();
    await idle();
    const fallback = page.locator('[data-profile-render-error]');
    assert(await fallback.isVisible());
    await fallback.getByRole('button').click();
    assert.equal(await fallback.count(), 0);
    assert(await button('accept-enrichment-values').isEnabled());

    mode = 'delayed';
    const before = requestCount;
    await button('suggest-mission').click();
    await card('mission').locator('.profile-field-result').waitFor();
    const limit = Date.now() + 5000;
    while (!release && Date.now() < limit) await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(typeof release, 'function');
    await page.evaluate(() => {
      const controller = brandProfileController;
      void controller.enrichProfile({ action: 'suggest', field: 'vision', section: 'brand_foundation', targetFields: ['vision'] }, { guided: true });
      controller.state.builder = 'voice_messaging';
      controller.render();
    });
    release();
    await idle();
    assert.equal(requestCount, before + 1, 'single flight prevents parallel inference');
    assert.equal(await card('values').count(), 0);
    await button('builder-brand_foundation').click();
    assert(await button('accept-enrichment-values').isEnabled());
    assert(await page.locator('.guided-brand-profile').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    assert.equal(brandFixture.writes.filter(write => write.method === 'PUT').length, 0);
    console.log(`BW-47.5 browser PASS ${language}: semantic withholding, repair, error, retry, no result, no improvement, draft edits, merge and render recovery, keyboard focus, scoped navigation and single flight.`);
  } finally {
    release?.();
    await brandFixture.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try { for (const language of ['en','de']) await check(browser, language); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

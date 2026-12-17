'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const makeFixture = require('./fixtures/home-browser');
const { B, W, png } = require('./fixtures/bw36-13r5-local-runtime');

const screenshots = process.env.BW50_2_SCREENSHOTS || 'work/bw50-2/screenshots';
const options = { executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox'] };
const topics = [
  'Overview', 'Foundation', 'Audience', 'Offers & Proof', 'Voice & Messaging',
  'Brand Assets', 'Brand DNA', 'Brand Avatar', 'Brand Learnings', 'Team and permissions', 'Campaign Sync', 'Review'
];

async function setup(browser, viewer = false, prepare = null) {
  const fixture = await makeFixture(browser)({ empty: true, viewer, prepare(runtime) {
    const [brand, empty] = runtime.db.brands;
    brand.name = 'TLDR';
    brand.logo_revision = 1;
    brand.logo_object_path = B+'/1.png';
    brand.logo_source = 'uploaded';
    brand.logo_mime_type = 'image/png';
    runtime.objects.set(brand.logo_object_path, png);
    brand.brand_core = {
      brandCore: 'TLDR helps creators capture and share the best moments from their livestreams.',
      valueProposition: 'Turn hours of live video into highlights that communities can share.',
      personas: [{ name: 'Livestream creators', note: 'Small teams publishing clips across channels.' }],
      toneOfVoice: ['Clear', 'Encouraging'],
      messagingPillars: ['Make every stream count'],
      brandAssets: { domain: 'https://tldr.example/', colors: ['#39286e'], typography: 'Inter' },
      brandDNA: { userApproved: true, primaryArchetype: 'Creator', secondaryArchetype: 'Sage',
        personality: 'Curious, inventive and practical.',
        avatar: { userApproved: true, imageUrl: '/docs/design/bw49-brand-experience/avatar-study.webp' } }
    };
    empty.name = 'New Brand';
    empty.brand_core = {};
    prepare?.(runtime);
    if (viewer) {
      brand.owner_email = 'other@example.test';
      runtime.db.workspaceRole = runtime.db.brandRole = 'viewer';
    }
  } });
  await fixture.page.route(`**/api/brands/${B}/logo?revision=*`, async route => {
    const url = new URL(route.request().url());
    const response = await fixture.r.request('GET', url.pathname+url.search);
    await route.fulfill({ status: response.statusCode, contentType: 'image/png', body: Buffer.isBuffer(response.body) ? response.body : '' });
  });
  return fixture;
}

async function open(page, target = null) {
  await page.evaluate(target => openRegularBrandProfile(target), target);
  await page.waitForFunction(() => brandProfileController && canonicalBrandDetail.status === 'ready');
  assert.equal(await page.locator('[data-profile-render-error]').count(), 0);
}

async function shot(page, name, selector) {
  await page.evaluate(async () => { await document.fonts.ready; document.querySelector('#brand-workspace-detail').scrollTop = 0; });
  const image = selector ? page.locator(selector) : page;
  await image.screenshot({ path: join(screenshots, name+'.png'), animations: 'disabled' });
}

async function fit(page) {
  for (const selector of ['.guided-brand-profile', '.profile-header', '.profile-topic-nav', '.profile-section']) {
    assert(await page.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1), selector+' reflows');
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}

async function run(browser) {
  const f = await setup(browser);
  const { page } = f;
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const heading = page.locator('[data-section-title]');
  const nav = page.locator('.profile-topic-nav');
  const select = key('profile-topic-picker');
  await page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
  try {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await open(page);
    assert.equal(await heading.textContent(), 'Overview');
    assert.equal(await page.locator('.profile-builder-nav, .profile-coverage, .profile-chapter-number').count(), 0);
    assert.doesNotMatch(await page.locator('.guided-brand-profile').innerText(), /key fields saved|Detailed Brand Journey/);
    assert.match(await page.locator('.profile-overview-grid').innerText(), /TLDR helps creators.*Approved/s);
    assert.equal(await page.locator('.profile-overview-grid textarea').count(), 0);
    assert.equal(await key('Overview').getAttribute('aria-current'), 'location');
    await page.waitForFunction(() => document.querySelector('.profile-header .profile-logo img')?.naturalWidth > 0
      && document.querySelector('.profile-overview-portrait img')?.naturalWidth > 0);
    await shot(page, '01-tldr-overview');
    await shot(page, '02-compact-header', '.profile-header');
    await shot(page, '03-topic-navigation', '.profile-topic-nav');

    assert.deepEqual(await nav.locator('button').evaluateAll(buttons => buttons.map(button => button.dataset.profileKey)), topics);
    for (const topic of topics) {
      await nav.locator(`[data-profile-key="${topic}"]`).press('Enter');
      assert(await heading.evaluate(node => node === document.activeElement), topic+' focuses its heading');
      assert.equal(await nav.locator(`[data-profile-key="${topic}"]`).getAttribute('aria-current'), 'location');
    }
    await key('Overview').click();
    await key('overview-open-brandCore').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'profile-builder-field-brandCore');
    await key('builder-edit-brandCore').click();
    await key('Brand description').fill('Uncommitted description');
    await key('Voice & Messaging').click();
    assert(await key('assistance-toneOfVoice').isVisible());
    assert(!await key('suggest-toneOfVoice').isVisible(), 'AI action is disclosed on demand');
    await key('assistance-toneOfVoice').click();
    assert(await key('suggest-toneOfVoice').isVisible());
    await key('assistance-toneOfVoice').click();
    await shot(page, '05-voice-and-messaging');
    await key('Foundation').click();
    assert.equal(await key('Brand description').inputValue(), 'Uncommitted description');
    assert(await page.locator('.profile-founder summary').isVisible());
    await key('discard-profile-changes').click();
    await shot(page, '04-foundation');

    for (const [section, title] of [
      ['discover', 'Foundation'], ['brand_foundation', 'Foundation'], ['audience_offers', 'Audience & Positioning'],
      ['voice_messaging', 'Voice & Messaging'], ['brand_identity', 'Brand Identity & Assets'],
      ['brand_dna', 'Brand DNA'], ['brand_avatar', 'Brand Avatar'], ['review', 'Review']
    ]) {
      await open(page, { id: B, workspace_id: W, section });
      assert.equal(await heading.textContent(), title);
      assert.equal(await page.locator('.profile-builder-nav').count(), 0);
    }

    await key('Brand DNA').click();
    assert(await key('review-brand-consistency').isVisible());
    await shot(page, '06-dna-and-consistency');
    await key('Brand Avatar').click();
    await page.waitForFunction(() => document.querySelector('[data-avatar-result="approved"] img')?.naturalWidth > 0);
    await shot(page, '07-approved-avatar');
    await key('open-brand-creation').press('Enter');
    assert.equal(await page.locator('.creation-nav li').count(), 5);
    await shot(page, '08-brand-creation');
    await key('creation-full-profile').click();
    assert.equal(await heading.textContent(), 'Overview');

    const empty = f.r.db.brands[1];
    assert(await page.evaluate(id => selectSessionBrand(id), empty.id));
    await open(page);
    assert(await key('overview-open-foundation').isVisible());
    assert(await key('open-brand-creation').isVisible());
    await shot(page, '09-empty-brand');
    await key('open-brand-creation').click();
    assert.equal(await key('creation-phase-0').getAttribute('aria-current'), 'step');
    await key('creation-full-profile').click();

    assert(await page.evaluate(id => selectSessionBrand(id), B));
    await open(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => {
      state.uiLanguage = FunklixLanguage.setUiLanguage('de'); translateInterface(); brandProfileController.render();
    });
    await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
    assert(await select.isVisible());
    assert.match(await select.evaluate(node => node.labels[0].textContent), /Bereiche des Markenprofils/);
    await fit(page);
    await select.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await heading.textContent(), 'Fundament');
    assert(await heading.evaluate(node => node === document.activeElement));
    await page.emulateMedia({ forcedColors: 'none' });
    await shot(page, '10-german-mobile');
    await page.setViewportSize({ width: 768, height: 1000 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await select.selectOption('0');
    await fit(page);
    await shot(page, '11-dark-tablet');
    assert.equal(f.requests.filter(request => request.method !== 'GET' &&
      /discover|generate|suggest|enrich|write-preview/.test(request.path)).length, 0);
  } finally { await f.close(); }
}

async function verifyViewer(browser) {
  const f = await setup(browser, true);
  try {
    const { page } = f;
    await open(page, { id: B, workspace_id: W, section: 'Foundation' });
    assert.match(await page.locator('.profile-header').innerText(), /read-only/);
    assert.equal(await page.locator('[data-profile-key="builder-edit-brandCore"], [data-profile-key="suggest-brandCore"]').count(), 0);
    assert.match(await page.locator('[data-builder-field="brandCore"]').innerText(), /TLDR helps creators/);
  } finally { await f.close(); }
}

async function nativeZoom(output = screenshots, name = '12-native-200-percent') {
  const dir = mkdtempSync(join(tmpdir(), 'bw50-2-zoom-'));
  let session;
  try {
    session = await chromium.launchPersistentContext(dir, { ...options, viewport: null,
      args: [...options.args, '--window-size=1440,1100'] });
    const settings = await session.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await setup({newPage: () => session.newPage()});
    try {
      await open(f.page);
      const geometry = await f.page.evaluate(() => ({ css: innerWidth, native: outerWidth, dpr: devicePixelRatio }));
      assert.equal(geometry.dpr, 2);
      assert(Math.abs(geometry.css * 2 - geometry.native) <= 2);
      await fit(f.page);
      assert(await f.page.evaluate(() => {
        const explore = document.querySelector('.profile-header .profile-explore').getBoundingClientRect();
        const close = document.querySelector('#brand-workspace-detail-close').getBoundingClientRect();
        return explore.right <= close.left || close.right <= explore.left ||
          explore.bottom <= close.top || close.bottom <= explore.top;
      }), 'Explore and Close stay separate at 200% zoom');
      await f.page.evaluate(() => document.fonts.ready);
      const cdp = await session.newCDPSession(f.page);
      const capture = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const image = Buffer.from(capture.data, 'base64');
      assert(Math.abs(image.readUInt32BE(16) - geometry.native) <= 2, 'The screenshot includes the full native viewport');
      writeFileSync(join(output, name+'.png'), image);
    } finally { await f.close(); }
  } finally {
    await session?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) (async () => {
  mkdirSync(screenshots, { recursive: true });
  const browser = await chromium.launch(options);
  try { await run(browser); await verifyViewer(browser); }
  finally { await browser.close(); }
  await nativeZoom();
  console.log('BW-50.2 Profile navigation, authorization, reflow and Chromium screenshots passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { options, setup, open, fit, nativeZoom };

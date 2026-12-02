'use strict';

const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const homeFixture = require('./fixtures/home-browser');
const { B, W, EMAIL, clone } = require('./fixtures/bw36-13r5-local-runtime');

const destination = process.env.BW49_SCREENSHOTS || 'work/bw49-1/screenshots';
const redesignDestination = process.env.BW49_3_SCREENSHOTS || 'work/bw49-3/screenshots';
const site = 'https://example.test/';
const quote = 'Northstar repairs hand tools for independent workshops.';
const org = 'Northstar Toolworks';
const logo = 'https://example.test/logo.png';
const actualType = 'image/png';
const png = readFileSync(join(__dirname, 'fixtures/bw47-4-northstar-logo.png'));

function fixtureDiscovery(r) {
  r.db.fixtureLogo = png;
  const records = new Map();
  const handlers = r.load('api/enrich-brand-profile.js');
  const { observation } = require('../api/_brand-discovery');
  const states = { requestCount: 0, crawlCount: 0, hold: null, failure: null, records };
  const handler = handlers.createHandler({
    logDiagnostic() {},
    getSessionUser: () => ({ email: EMAIL }),
    async researchDomain(url) {
      states.crawlCount++;
      assert.equal(url, site);
      if (states.hold) await states.hold;
      const sources = [
        { id: 's1', url, finalUrl: url, retrieval: 'fetched', extraction: 'extracted', processing: 'prepared', evidenceKind: 'visible_text' },
        { id: 's2', url: url+'about', retrieval: 'unavailable', reason: 'http_error' }
      ];
      const research = {
        version: 'brand-domain-research/v1', sources, state: 'partial',
        selectedEvidence: states.failure === 'empty' ? [] : [{ sourceId: 's1', url, excerpt: quote }],
        counts: { fetched: 1, processed: 0, unavailable: 1, discovered: 2, extracted: 1 }, remaining: { omittedUnits: 0 }
      };
      if (states.failure === 'offline') {
        throw Object.assign(new Error('fictional outage'), { code: 'http_error', research: { ...research, selectedEvidence: [] } });
      }
      const website = { source: { url }, internalHtml: '<title>Page title</title><link rel="logo" href="/logo.png">'
        + '<meta name="description" content="Repair services for independent workshops.">'
        + '<script type="application/ld+json">{"@graph":[{"@type":"Organization","name":"Northstar Toolworks"},{"@type":"Service","name":"Hand tool repair"}]}</script>' };
      assert.equal(observation(website, research).name, org);
      return { research, website };
    },
    retrievePublicImage: async url => {
      assert.equal(url, logo);
      return { buffer: png, mimeType: actualType };
    },
    async saveDiscovery(_db, brand, id, _time, record, replace) {
      assert(!JSON.stringify(record).includes('image_base64'));
      assert(!JSON.stringify(record).includes('selectedEvidence'));
      if (records.has(brand.id) && !replace) return null;
      const saved = { ...clone(record), id, revision: brand.revision, researchedAt: new Date().toISOString(), review: {} };
      records.set(brand.id, saved);
      return saved;
    },
    async fetch(_url, init) {
      const prompt = JSON.parse(init.body).messages[1].content;
      const source = prompt.includes(quote) ? quote : 'We restore hand tools for local shops.';
      const sourceId = source === quote ? 's1' : 'user';
      const field = (value, classification) => ({ value, classification, evidence: [{ sourceId, excerpt: source }] });
      const fields = {
        brandCore: field(source, sourceId === 's1' ? 'website_supported' : 'user_provided'),
        valueProposition: field('Keep useful tools in service.', 'ai_interpretation'),
        personas: field([{ name: 'Independent workshops', note: 'Choose a local repair service.' }], 'website_supported')
      };
      if (sourceId === 'user') { delete fields.valueProposition; delete fields.personas; }
      return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ fields }) } }] }) };
    }
  });
  return { states, handler };
}
const response = () => ({ statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

async function run(browser) {
  const f = await homeFixture(browser)({
    empty: true, root: true, prepare: r => {
      Object.assign(r.db.brands[0], { name: 'Starter Brand' });
      Object.assign(r.db.brands[0].brand_core, { brandCore: '', valueProposition: '', customTiles: [], personas: [] });
    }
  });
  const { page, r } = f;
  const { states, handler } = fixtureDiscovery(r);
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const ready = () => page.waitForFunction(() => brandProfileController && !brandProfileController.busy());
  const shot = async (name, selector = '.brand-creation') => {
    await page.evaluate(() => document.fonts.ready);
    await page.locator(selector).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${destination}/${name}.png`, animations: 'disabled' });
  };
  const redesignShot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.brand-creation').evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${redesignDestination}/${name}.png`, animations: 'disabled' });
  };
  const open = async (brandId = B) => {
    await page.evaluate(async ({ brandId, workspaceId }) => {
      if (state.workspaceCatalog.activeWorkspaceId !== workspaceId) await selectSessionWorkspace(workspaceId);
      if (state.session.brandId !== brandId) selectSessionBrand(brandId);
      return openRegularBrandProfile({ id: brandId, workspace_id: workspaceId }, null, true);
    }, { brandId, workspaceId: W });
    try { await ready(); }
    catch (error) {
      console.error(await page.evaluate(() => ({
        id: canonicalBrandDetail.brandId, status: canonicalBrandDetail.status, activeWorkspace: state.workspaceCatalog.activeWorkspaceId,
        catalog: state.workspaceCatalog.value, user: state.user, activeView: state.activeView
      })), f.errors);
      throw error;
    }
    assert.equal(await page.locator('[data-profile-render-error]').count(), 0);
  };
  await page.route('**/api/enrich-brand-profile', async route => {
    states.requestCount++;
    const body = route.request().postDataJSON(), res = response();
    await handler({ method: 'POST', body }, res);
    await route.fulfill({ status: res.statusCode, json: res.body }).catch(() => {});
  });
  await page.route('**/api/brands/*/discovery?*', async route => {
    const url = new URL(route.request().url()), brandId = url.pathname.split('/')[3];
    const record = states.records.get(brandId), brand = r.db.brands.find(item => item.id === brandId);
    if (!brand || url.searchParams.get('workspaceId') !== W) return route.fulfill({ status: 403, json: { code: 'PERMISSION_DENIED' } });
    const stale = record && record.revision !== brand.revision;
    if (route.request().method() === 'POST') {
      const { action } = route.request().postDataJSON();
      if (action === 'preview_logo') return route.fulfill({ json: { candidate: { ...record.candidate, image_base64: png.toString('base64') } } });
      record.review.logo = 'initials';
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: { discovery: record ? { ...record, stale, draft: !stale && record.draft ? { ...record.draft, revision: record.revision } : null } : null } });
  });
  await page.route(/\/api\/brands\/[^/]+\/logo\?revision=\d+$/, async route => {
    const url = new URL(route.request().url());
    const res = await r.request('GET', url.pathname + url.search);
    return route.fulfill(Buffer.isBuffer(res.body) ? { status: res.statusCode, contentType: actualType, body: res.body }
      : { status: res.statusCode, json: res.body });
  });
  await page.route('**/api/brands/*/logo', async route => {
    const q = route.request(), pathname = new URL(q.url()).pathname;
    if (q.method() !== 'POST' || !q.headers()['x-brand-discovery']) return route.fallback();
    const headers = { ...q.headers() }; delete headers['x-brand-discovery'];
    const res = await r.request('POST', pathname, q.postDataJSON(), undefined, headers);
    if (res.statusCode === 200) {
      const record = states.records.get(res.body.logo.brand_id);
      if (record) record.review.logo = q.postDataJSON().action === 'remove' ? null : 'accepted';
    }
    return route.fulfill({ status: res.statusCode, json: res.body });
  });
  await page.route('**/api/brands/*', async route => {
    const q = route.request(), pathname = new URL(q.url()).pathname;
    if (q.method() !== 'PUT' || !q.headers()['x-brand-discovery']) return route.fallback();
    // Browser requests still use the production protected command. The fixture
    // updates the independent research storage in memory. SQL is checked separately.
    const headers = { ...q.headers() }; delete headers['x-brand-discovery'];
    const res = await r.request('PUT', pathname, q.postDataJSON(), undefined, headers);
    if (res.statusCode === 200) {
      const record = states.records.get(res.body.id);
      if (record) {
        record.revision = res.body.revision;
        if (q.postDataJSON().changes.some(change => change.path === '/name')) record.review.name = 'accepted';
      }
    }
    return route.fulfill({ status: res.statusCode, json: res.body });
  });
  const confirm = async () => {
    const modal = page.locator('.brand-suggestion-dialog[open]');
    await modal.getByRole('button', { name: 'Confirm changes' }).click();
    await ready();
  };
  const snapshot = clone(r.db.boards);
  const avatarImages = [1, 2].map(n => `https://storage.example.test/northstar-avatar-${n}.png`);
  const draftDna = {
    primaryArchetype: 'Creator', secondaryArchetype: 'Sage', primaryConfidence: 90, secondaryConfidence: 82,
    personality: 'A practical craftsperson who brings useful things back to life and shares what they learn.',
    reasoning: 'Northstar pairs repair craftsmanship with clear guidance for independent workshops.',
    positioning: 'An experienced partner for workshops that choose repair.',
    recommendedVoice: 'Explain each repair in direct language and show why it matters.',
    recommendedVisualDirection: 'Soft workshop light, tactile materials and restrained violet accents.',
    signals: { toneSignals: ['Practical and direct'], missionSignals: ['Keep useful tools in service'], audienceSignals: ['Independent workshops'],
      messagingSignals: ['Repair before replacing'], visualSignals: ['Tool marks and honest materials'] },
    alternatives: [{ archetype: 'Caregiver', why: 'Repair supports people who rely on their tools every day.' }]
  };
  let dnaCalls = 0;
  const avatarRequests = [];
  let avatarImage = 0, avatarFailure, avatarHold, unavailableImage;
  const reference = '539bf688-57e6-41f2-acd1-1dc8e7cb6bcb';
  await page.route('**/api/discover-brand-dna', route => {
    dnaCalls++;
    assert.equal(route.request().postDataJSON().brandId, B);
    return route.fulfill({ json: draftDna });
  });
  await page.route('**/api/generate-brand-avatar', async route => {
    const request = route.request().postDataJSON();
    avatarRequests.push(request);
    assert.equal(request.brandId, B);
    assert.equal(request.brandDNA.userApproved, true);
    if (avatarHold) await avatarHold;
    if (avatarFailure) return route.fulfill({ status: 502, json: { code: avatarFailure, requestId: reference } });
    return route.fulfill({ json: { imageUrl: avatarImages[avatarImage], prompt: 'Workshop portrait. '+request.optionalUserDirection } });
  });
  for (const url of avatarImages) await page.route(url, route => url === unavailableImage ? route.fulfill({ status: 404 }) : route.fulfill({
    path: join(__dirname, '../docs/design/bw49-brand-experience/avatar-study.webp'), contentType: 'image/webp', headers: { 'Cache-Control': 'no-store' }
  }));
  const checkChanges = operation => r.requests.filter(request => request.method === 'PUT' && request.body?.operation === operation);
  try {
    await open();
    assert.equal(states.requestCount, 0);
    assert.equal(await page.locator('[aria-current="step"]').getAttribute('data-profile-key'), 'creation-phase-0');
    assert.equal(await page.locator('.creation-nav li').count(), 5);
    await shot('01-welcome');
    await key('creation-website').fill('example.test');
    await shot('02-website-entry');
    await redesignShot('01-meet-your-brand');
    let release;
    states.hold = new Promise(resolve => { release = resolve; });
    await key('creation-research').click();
    await page.locator('.creation-progress').waitFor();
    await shot('03-researching');
    release();
    await ready();
    assert.equal(states.crawlCount, 1);
    assert.equal(r.db.brands[0].name, 'Starter Brand');
    assert.equal(r.db.brands[0].logo_revision, 0);
    assert.equal(await key('creation-name').isVisible(), false);
    assert.match(await page.locator('.creation-panel').innerText(), /Hand tool repair/);
    assert.match(await page.locator('.creation-panel').innerText(), /Domain ownership is unverified/);
    await shot('04-discovered-brand');
    await redesignShot('02-discovery-result');
    await key('creation-review-identity').click();
    assert.equal(await key('creation-name').inputValue(), org);
    await key('creation-name').fill('Northstar Repair Co.');
    await key('creation-confirm-name').click();
    await confirm();
    assert.equal(r.db.brands[0].name, 'Northstar Repair Co.');
    await key('creation-confirm-site').click();
    await confirm();
    assert.equal(r.db.brands[0].brand_core.brandAssets.domain, site);
    await key('creation-review-logo').click();
    await shot('05-logo-candidate');
    await key('creation-use-logo').click();
    await ready();
    assert.equal(r.db.brands[0].logo_revision, 1);
    assert.equal(r.db.brands[0].logo_source, 'discovered');
    await key('creation-next').click();
    await shot('06-brand-knowledge');
    assert.match(await page.locator('.creation-summary').innerText(), /Website-supported/);
    assert.equal(await page.locator('.creation-editor').count(), 0);
    assert.equal(await key('suggest-brandCore').count(), 0);
    assert.equal(await key('creation-detailed-journey').count(), 0);
    await redesignShot('03-brand-overview');
    await key('builder-edit-brandCore').press('Enter');
    assert.equal(await key('builder-edit-brandCore').getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.profileKey), 'creation-editor-title-brandCore');
    await page.locator('[data-disclosure="proposal-sources:brandCore"] > summary').click();
    assert.equal(await page.locator('[data-disclosure="proposal-sources:brandCore"] a').getAttribute('href'), site);
    await shot('07-review-cards', '[data-builder-field="brandCore"]');
    await key('creation-editor-title-brandCore').press('Escape');
    assert.equal(await page.locator('.creation-editor').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.profileKey), 'builder-edit-brandCore');
    await page.locator('[data-disclosure="creation-group:purpose"] > summary').click();
    await key('builder-edit-mission').click();
    await key('questions-mission').click();
    await key('answer-mission').waitFor();
    await shot('08-optional-question', '[data-builder-field="mission"]');
    const unchanged = r.db.brands[0].revision;
    await key('creation-review-batch').click();
    await page.locator('.brand-suggestion-dialog[open]').getByRole('button', { name: 'Cancel' }).click();
    await ready();
    assert.equal(r.db.brands[0].revision, unchanged);
    await key('creation-review-batch').click();
    await confirm();
    assert.equal(r.db.brands[0].brand_core.brandCore, quote);
    assert.deepEqual(r.db.boards, snapshot);
    await key('builder-edit-brandCore').click();
    assert(await key('suggest-brandCore').isVisible());
    await page.locator('[data-disclosure="proposal-sources:builder-saved:brandCore"] > summary').click();
    assert.equal(await page.locator('[data-disclosure="proposal-sources:builder-saved:brandCore"] a').getAttribute('href'), site);
    await redesignShot('04-focused-editor');
    await key('Brand description').fill('An unsaved workshop description.');
    await key('Brand description').press('Escape');
    assert.equal(r.db.brands[0].brand_core.brandCore, quote);
    await key('builder-edit-brandCore').click();
    assert.equal(await key('Brand description').inputValue(), 'An unsaved workshop description.');
    await key('Brand description').fill(quote);
    await key('Brand description').press('Escape');
    const beforeNav = states.requestCount;
    await key('creation-phase-2').click();
    await key('Generate Brand DNA').waitFor();
    await shot('09-dna-handoff');
    await key('creation-phase-3').click();
    await key('avatar-open-dna').waitFor();
    await shot('10-avatar-handoff');
    assert.equal(await key('Generate Avatar').count(), 0);
    await key('avatar-open-dna').click();
    assert.equal(await page.locator('[aria-current="step"]').getAttribute('data-profile-key'), 'creation-phase-2');
    assert.equal(states.requestCount, beforeNav);
    assert.equal(dnaCalls, 0);
    assert.equal(avatarRequests.length, 0);
    await key('Generate Brand DNA').click();
    assert.equal(dnaCalls, 0);
    await key('Continue anyway').click();
    await key('Save Brand DNA').waitFor();
    assert.equal(dnaCalls, 1);
    assert.notEqual(r.db.brands[0].brand_core.brandDNA?.userApproved, true);
    assert.deepEqual(await page.locator('.creation-dna-signals h4').allTextContents(),
      ['Tone & messaging', 'Mission & audience', 'Visual direction', 'Communication recommendations']);
    await page.locator('[data-disclosure="journey-dna-evidence:draft"] > summary').click();
    assert.match(await page.locator('[data-disclosure="journey-dna-evidence:draft"]').innerText(), /Northstar pairs repair craftsmanship/);
    await key('Save Brand DNA').click();
    await ready();
    const savedCore = () => r.db.brands[0].brand_core;
    assert.equal(savedCore().brandDNA.userApproved, true);
    assert.equal(savedCore().brandCore, quote);
    assert.equal(savedCore().toneOfVoice?.length || 0, 0, 'DNA approval does not propose or fill profile fields');
    await redesignShot('05-brand-dna');
    await key('creation-dna-specialist').click();
    assert.equal(await page.locator('[data-section-title]').textContent(), 'Brand DNA');
    await key('open-brand-creation').click();
    assert.equal(await page.locator('.creation-nav [aria-current="step"]').getAttribute('data-profile-key'), 'creation-phase-2');
    await key('creation-next').click();
    await key('Avatar direction').fill('Soft workshop light and a violet apron');
    avatarHold = new Promise(resolve => { release = resolve; });
    await key('Generate Avatar').click();
    await page.getByText('Creating your portrait', { exact: true }).waitFor();
    assert(await key('Generate Avatar').isDisabled());
    await redesignShot('06-avatar-generating');
    release(); avatarHold = null;
    await key('Save Avatar').waitFor();
    assert.equal(savedCore().brandDNA.avatar, undefined);
    assert.equal(avatarRequests[0].optionalUserDirection, 'Soft workshop light and a violet apron');
    await key('Save Avatar').click();
    await ready();
    assert.equal(savedCore().brandDNA.avatar.imageUrl, avatarImages[0]);
    assert.equal(savedCore().brandDNA.avatar.userApproved, true);
    assert.equal(checkChanges('accept_avatar').length, 1);
    await page.waitForFunction(() => document.querySelector('.creation-portrait img')?.naturalWidth > 0);
    await redesignShot('07-approved-avatar');
    const approved = clone(savedCore().brandDNA.avatar);
    await key('Avatar direction').fill('A brighter, more open expression');
    avatarImage = 1;
    unavailableImage = avatarImages[1];
    await key('Regenerate Avatar').click();
    await key('Save Avatar').waitFor();
    await key('retry-journey-avatar-draft').waitFor();
    const generationCalls = avatarRequests.length;
    unavailableImage = undefined;
    await key('retry-journey-avatar-draft').click();
    await page.waitForFunction(() => document.querySelector('.creation-portrait img')?.naturalWidth > 0);
    assert.equal(avatarRequests.length, generationCalls);
    assert.equal(await page.locator('.creation-current-avatar img').getAttribute('src'), avatarImages[0]);
    assert.equal(await page.locator('[data-avatar-result="draft"] img').getAttribute('src'), avatarImages[1]);
    for (const failure of ['AVATAR_PERSISTENCE_FAILED', 'PROVIDER_UNAVAILABLE']) {
      avatarFailure = failure;
      await key('Regenerate Avatar').click();
      await ready();
      assert.match(await page.locator('.profile-avatar-feedback').textContent(), new RegExp(reference));
      assert.equal(await key('Avatar direction').inputValue(), 'A brighter, more open expression');
      assert.equal(await page.locator('[data-avatar-result="draft"] img').getAttribute('src'), avatarImages[1]);
      assert.equal(await page.locator('.creation-current-avatar img').getAttribute('src'), avatarImages[0]);
      assert.deepEqual(savedCore().brandDNA.avatar, approved);
      assert.equal(checkChanges('accept_avatar').length, 1);
    }
    avatarFailure = null;
    await key('Save Avatar').click();
    await ready();
    assert.equal(savedCore().brandDNA.avatar.imageUrl, avatarImages[1]);
    assert.equal(checkChanges('accept_avatar').length, 2);
    assert.deepEqual(r.db.boards, snapshot);
    await key('creation-next').click();
    assert.match(await page.locator('.creation-handoff').innerText(), /Brand Avatar approved/);
    assert(await page.locator('.creation-handoff h4').evaluate(node => node.clientWidth > 100));
    assert(await key('creation-open-workspace').isVisible());
    await redesignShot('08-create-together');
    assert.equal(states.requestCount, beforeNav);
    await key('creation-full-profile').click();
    assert(await key('Brand DNA').count());
    await key('open-brand-creation').click();
    assert.equal(await page.locator('.creation-nav [aria-current="step"]').getAttribute('data-profile-key'), 'creation-phase-4');
    await page.reload();
    await page.waitForFunction(() => state.workspaceCatalog.status === 'ready' && !state.isBoardLoading);
    await page.evaluate(() => setActiveView('home'));
    await open();
    assert.equal(await page.locator('.creation-nav [aria-current="step"]').getAttribute('data-profile-key'), 'creation-phase-4');
    await key('creation-phase-3').click();
    assert.equal(await page.locator('[data-avatar-result="approved"] img').getAttribute('src'), avatarImages[1]);
    await key('creation-phase-0').click();
    await page.getByText('Saved website · '+site, { exact: true }).waitFor();
    assert.match(await page.locator('.creation-header').innerText(), /Northstar Repair Co/);
    assert.equal(await page.locator('.creation-header img').count(), 1);
    assert.equal(await key('creation-use-logo').count(), 0);
    assert.equal(states.requestCount, beforeNav);
    await shot('11-returning-brand');
    await page.evaluate(() => { state.uiLanguage = FunklixLanguage.setUiLanguage('de'); translateInterface(); brandProfileController.render(); });
    await page.setViewportSize({ width: 320, height: 820 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await key('creation-phase-1').click();
    await page.getByRole('heading', { name: 'Entdecke, was deine Marke ausmacht' }).waitFor();
    assert.equal(await page.locator('#brand-workspace-detail-close').textContent(), 'Schließen');
    assert(await page.locator('.brand-creation').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    assert(await page.locator('.creation-header > div:last-child').evaluate(node => node.clientWidth > 100));
    assert(await page.locator('.creation-header').evaluate(node =>
      node.getBoundingClientRect().top >= document.getElementById('brand-workspace-detail-close').getBoundingClientRect().bottom));
    assert.equal(await page.evaluate(() => document.activeElement.dataset.sectionTitle), '');
    await shot('12-german-mobile');
    await redesignShot('09-german-mobile');
    await key('builder-edit-brandCore').press('Enter');
    assert(await page.locator('.creation-editor').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await key('creation-editor-title-brandCore').press('Escape');
    await page.setViewportSize({ width: 768, height: 1000 });
    for (let phase = 0; phase < 5; phase++) {
      await key('creation-phase-'+phase).click();
      assert(await page.locator('.brand-creation').evaluate(node => node.scrollWidth <= node.clientWidth + 1), `Phase ${phase+1} at 768px`);
    }
    await key('creation-phase-1').click();
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await shot('13-dark-mode');
    await key('creation-phase-3').click();
    await page.waitForFunction(() => document.querySelector('.creation-portrait img')?.naturalWidth > 0);
    await redesignShot('10-dark-mode');
    avatarFailure = 'AVATAR_PERSISTENCE_FAILED';
    await key('Avatar direction').fill('Warm light');
    await key('Regenerate Avatar').click();
    await ready();
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /Das Avatar-Bild konnte nicht gespeichert werden.*Referenz/);
    assert.equal(await key('Avatar direction').inputValue(), 'Warm light');
    assert.equal(savedCore().brandDNA.avatar.imageUrl, avatarImages[1]);
    avatarFailure = null;
    await page.evaluate(() => { state.uiLanguage = FunklixLanguage.setUiLanguage('en'); translateInterface(); brandProfileController.render(); });
    await key('creation-phase-0').click();
    const upload = page.locator('[data-disclosure="creation-logo-upload"]');
    if (!await upload.isVisible()) await key('creation-review-logo').click();
    await upload.locator('summary').click();
    await key('file').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') });
    await page.getByText('Choose PNG, JPEG, WebP or GIF, up to 2 MB.', { exact: true }).waitFor();
    await key('file').setInputFiles({ name: 'replacement.png', mimeType: actualType, buffer: png });
    await upload.getByRole('button', { name: 'Change logo' }).click();
    await ready();
    assert.equal(r.db.brands[0].logo_source, 'uploaded');
    assert.equal(r.db.brands[0].logo_revision, 2);
    await page.emulateMedia({ forcedColors: 'active' });
    assert.equal(await page.locator('[aria-current="step"]').evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
    assert.deepEqual(f.errors, []);
  } finally { await page.close(); }
}

async function runCreationAndRecovery(browser) {
  const f = await homeFixture(browser)({ empty: true, root: true, noBrand: true });
  const { page, r } = f;
  const { states, handler } = fixtureDiscovery(r);
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const form = page.locator('#brand-create-dialog');
  let release;
  await page.route('**/api/enrich-brand-profile', async route => {
    states.requestCount++;
    const res = response();
    await handler({ method: 'POST', body: route.request().postDataJSON() }, res);
    await route.fulfill({ status: res.statusCode, json: res.body }).catch(() => {});
  });
  await page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
  try {
    await page.evaluate(id => selectSessionWorkspace(id), W);
    const start = page.locator('[data-home-action="brand-create"]');
    await start.click();
    assert.equal(states.requestCount, 0);
    await form.locator('input[name="brand-website"]').fill('not a domain');
    await form.getByRole('button', { name: 'Discover my brand' }).click();
    assert.match(await form.locator('[role="status"]').innerText(), /public HTTPS/);
    assert.equal(states.requestCount, 0);
    const existing = r.db.brands.length;
    states.hold = new Promise(resolve => { release = resolve; });
    await form.locator('input[name="brand-website"]').fill('example.test');
    await form.getByRole('button', { name: 'Discover my brand' }).click();
    await key('creation-cancel-research').waitFor();
    assert.equal(r.db.brands.length, existing + 1);
    const created = r.db.brands.at(-1);
    assert.equal(created.name, 'New brand');
    await key('creation-cancel-research').click();
    release(); states.hold = null;
    await page.getByRole('alert').filter({ hasText: 'Research was interrupted' }).waitFor();
    assert.equal(await key('creation-website').inputValue(), site);
    assert.equal(created.brand_core.brandAssets?.domain || '', '');
    const requestsBeforeResume = states.requestCount;
    await page.locator('#brand-workspace-detail-close').click();
    await page.evaluate(target => openRegularBrandProfile(target), { id: created.id, workspace_id: W, section: 'Overview' });
    await key('open-brand-creation').click();
    await key('creation-website').waitFor();
    assert.equal(await key('creation-website').inputValue(), site);
    assert.equal(states.requestCount, requestsBeforeResume);
    states.failure = 'empty';
    await key('creation-research').click();
    await page.getByRole('alert').filter({ hasText: 'No usable website excerpts' }).waitFor();
    await key('creation-manual-recovery').click();
    await key('creation-description').fill('We restore hand tools for local shops.');
    await key('creation-research').click();
    await page.getByRole('heading', { name: 'Get to know your brand' }).waitFor();
    assert.equal(created.brand_core.brandCore, '');
    assert.match(await page.locator('.creation-summary').innerText(), /Based on your description/);
    await key('creation-phase-4').click();
    await key('creation-open-workspace').click();
    await page.waitForFunction(id => state.activeView === 'home' && state.session.brandId === id, created.id);

    await page.locator('#workspace-brand-manage').click();
    await page.getByRole('menuitem', { name: 'Create Brand' }).click();
    await form.getByRole('button', { name: 'I don’t have a website' }).click();
    await form.locator('input[name="brand-name"]').fill('Fictional Workshop');
    await form.getByRole('button', { name: 'Create Brand' }).click();
    await key('creation-description').waitFor();
    const manual = r.db.brands.at(-1);
    assert.equal(manual.name, 'Fictional Workshop');
    await key('creation-manual').click();
    states.failure = null;
    states.hold = new Promise(resolve => { release = resolve; });
    await key('creation-website').fill('example.test');
    await key('creation-research').click();
    await key('creation-cancel-research').waitFor();
    assert(await page.evaluate(id => selectSessionBrand(id), created.id));
    release(); states.hold = null;
    await page.waitForFunction(id => state.session.brandId === id && !brandProfileController, created.id);
    assert.equal(manual.brand_core.brandCore, '');
    assert.deepEqual(f.errors, []);
  } finally { release?.(); await page.close(); }
}

async function runViewer(browser) {
  const f = await homeFixture(browser)({ empty: true, root: true, prepare: r => {
    const brand = r.db.brands[0];
    brand.owner_email = 'other@example.test';
    brand.brand_core.brandCore = quote;
    brand.brand_core.brandDNA = { userApproved: true, primaryArchetype: 'Creator',
      avatar: { userApproved: true, imageUrl: '/scripts/fixtures/brand-avatar-original.png' } };
    r.db.brandRole = 'viewer';
  } });
  const { page } = f;
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  try {
    await page.evaluate(async ({ brandId, workspaceId }) => {
      if (state.workspaceCatalog.activeWorkspaceId !== workspaceId) await selectSessionWorkspace(workspaceId);
      return openRegularBrandProfile({ id: brandId, workspace_id: workspaceId }, null, true);
    }, { brandId: B, workspaceId: W });
    await key('creation-phase-1').click();
    assert.match(await page.locator('.creation-summary').innerText(), new RegExp(quote));
    await key('builder-edit-brandCore').click();
    assert.match(await page.locator('.creation-editor').innerText(), new RegExp(quote));
    assert.equal(await page.locator('.creation-editor button, .creation-editor input, .creation-editor textarea').count(), 0);
    // Drafts can still exist in a session after a permission change.
    await page.evaluate(() => {
      brandProfileController.state.dnaDraft = { primaryArchetype: 'Explorer' };
      brandProfileController.state.avatarDraft = { imageUrl: '/scripts/fixtures/brand-avatar-original.png', userApproved: false };
      brandProfileController.render();
    });
    await key('creation-phase-2').click();
    assert.equal(await page.locator('.creation-dna-result [data-journey-state="draft"]').count(), 0);
    await key('creation-phase-3').click();
    await page.waitForFunction(() => document.querySelector('.creation-portrait img')?.naturalWidth > 0);
    assert.equal(await page.locator('[data-avatar-result="draft"]').count(), 0);
    assert.equal(await key('Regenerate Avatar').count(), 0);
    assert.equal(await key('Avatar direction').count(), 0);
    assert.equal(await key('Save Avatar').count(), 0);
    assert.deepEqual(f.writes, []);
    assert.deepEqual(f.errors, []);
  } finally { await page.close(); }
}

async function runNativeZoom() {
  const profile = mkdtempSync(join(tmpdir(), 'bw49-zoom-'));
  let session;
  try {
    session = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(),
      viewport: null, args: ['--no-sandbox', '--window-size=1440,1100']
    });
    const settings = await session.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await homeFixture({ newPage: () => session.newPage() })({ empty: true });
    await f.page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
    await f.page.evaluate(() => openRegularBrandProfile(null, null, true));
    await f.page.locator('.brand-creation').waitFor();
    const geometry = await f.page.evaluate(() => ({ css: innerWidth, native: outerWidth, dpr: devicePixelRatio }));
    assert.equal(geometry.dpr, 2);
    assert(Math.abs(geometry.css * 2 - geometry.native) <= 2);
    for (let phase = 0; phase < 5; phase++) {
      const control = f.page.locator(`[data-profile-key="creation-phase-${phase}"]`);
      await control.focus();
      await f.page.keyboard.press('Enter');
      assert.equal(await control.getAttribute('aria-current'), 'step');
      for (const selector of ['.brand-creation', '.creation-panel', '.creation-nav']) {
        assert(await f.page.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1), selector+' at 200%');
      }
    }
    await f.close();
  } finally {
    await session?.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

(async () => {
  mkdirSync(destination, { recursive: true });
  mkdirSync(redesignDestination, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox'] });
  try { await run(browser); await runCreationAndRecovery(browser); await runViewer(browser); }
  finally { await browser.close(); }
  await runNativeZoom();
  console.log('BW-49.1 and BW-49.3 Chromium creation, focused reviews, DNA, Avatar, reload, localization and screenshots passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

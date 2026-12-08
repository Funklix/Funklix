'use strict';

const assert = require('node:assert/strict');
const { readFileSync, mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const homeFixture = require('./fixtures/home-browser');
const { B, W, clone } = require('./fixtures/bw36-13r5-local-runtime');
const { command } = require('../brand-write-contract');

const Y = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const Z = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';
const savedImage = 'https://storage.example.test/northstar-current.webp';
const draftImage = 'https://storage.example.test/northstar-draft.png';
const prompt = 'PRIVATE_PROVIDER_PROMPT_FIXTURE';
const logoPath = `/api/brands/${B}/logo`;
const brandPath = `/api/brands/${B}`;
const logoPng = readFileSync(join(__dirname, 'fixtures/bw47-4-northstar-logo.png'));
const screenshots = process.env.BW49_4_SCREENSHOTS || 'work/bw49-4/screenshots';
const options = { executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), args: ['--no-sandbox'] };

async function setup(browser, viewer = false) {
  const f = await homeFixture(browser)({ empty: true, viewer, prepare(r) {
    const [brand, empty] = r.db.brands;
    brand.name = 'Northstar Toolworks';
    brand.brand_core = {
      brandCore: 'We restore hand tools for independent workshops.',
      toneOfVoice: ['Clear', 'Practical'],
      brandAssets: { domain: 'https://northstar.example/', colors: ['#30235b'], typography: 'Inter' },
      brandDNA: { userApproved: true, primaryArchetype: 'Sage', secondaryArchetype: 'Creator',
        personality: 'Patient and practical', avatar: { userApproved: true, imageUrl: savedImage, prompt: 'Old ' + prompt } }
    };
    brand.logo_revision = 1;
    brand.logo_object_path = B + '/1.png';
    brand.logo_source = 'uploaded';
    brand.logo_mime_type = 'image/png';
    r.objects.set(brand.logo_object_path, logoPng);
    empty.name = 'Juniper Workshop'; empty.brand_core = {};
    r.db.brands.push({ ...clone(empty), id: Z, name: 'Harbor Studio', brand_core: {
      brandCore: 'Illustration and branding for coastal businesses.',
      brandDNA: { primaryArchetype: 'Creator', secondaryArchetype: 'Explorer', userApproved: true }
    } });
    if (viewer) {
      brand.owner_email = 'other@example.test';
      r.db.workspaceRole = r.db.brandRole = 'viewer';
    }
  } });
  const { page, r } = f;
  const traffic = { generation: 0, native: 0, commits: [], previews: [], tamper: false, fail: false };
  page.on('dialog', () => traffic.native++);
  await page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
  await page.route(savedImage, route => route.fulfill({ contentType: 'image/webp',
    path: join(__dirname, '../docs/design/bw49-brand-experience/avatar-study.webp') }));
  await page.route(draftImage, route => route.fulfill({ contentType: 'image/png',
    path: join(__dirname, 'fixtures/brand-avatar-original.png') }));
  await page.route('**/api/generate-brand-avatar', route => {
    traffic.generation++;
    return route.fulfill({ json: { imageUrl: draftImage, prompt, providerRequestId: 'private-provider-reference' } });
  });
  await page.route('**' + logoPath + '?revision=*', async route => {
    const result = await r.request('GET', new URL(route.request().url()).pathname + new URL(route.request().url()).search);
    await route.fulfill({ status: result.statusCode, contentType: 'image/png', body: Buffer.isBuffer(result.body) ? result.body : '' });
  });
  await page.route('**' + brandPath + '/write-preview', async route => {
    const request = route.request();
    const result = await r.request('POST', brandPath + '/write-preview', request.postDataJSON(), undefined, request.headers());
    traffic.previews.push({ request: request.postDataJSON(), response: clone(result.body), status: result.statusCode });
    if (traffic.tamper && result.statusCode === 200) result.body.changes.push({
      path: '/brand_core/mission', action: 'add', expected: { exists: false }, value: 'Unexpected server preview'
    });
    await route.fulfill({ status: result.statusCode, json: result.body });
  });
  await page.route('**' + brandPath, async route => {
    const request = route.request();
    if (request.method() === 'GET') {
      if (traffic.readGate) await traffic.readGate;
      return route.fallback();
    }
    const input = request.postDataJSON();
    traffic.commits.push({ input, token: request.headers()['x-brand-review'] });
    if (traffic.fail) return route.fulfill({ status: 503, json: { code: 'DATABASE_UNAVAILABLE' } });
    const result = await r.request('PUT', brandPath, input, undefined, request.headers());
    await route.fulfill({ status: result.statusCode, json: result.body });
  });
  const home = page.locator('.home-creation-entry');
  const dialog = page.locator('.brand-suggestion-dialog[open]');
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const idle = () => page.waitForFunction(() => brandProfileController && !brandProfileController.busy());
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
  };
  const select = async id => {
    assert(await page.evaluate(id => selectSessionBrand(id), id));
    await home.locator(`[data-home-id="${id}"]`).waitFor();
  };
  const enter = async () => {
    await home.getByRole('button').click();
    await page.locator('.brand-creation').waitFor();
    await idle();
  };
  const closeProfile = async () => {
    await page.locator('#brand-workspace-detail-close').click();
    await home.waitFor();
  };
  return { ...f, traffic, home, dialog, key, idle, shot, select, enter, closeProfile };
}

async function checkDialogGeometry(dialog) {
  assert(await dialog.evaluate(node => {
    const box = node.getBoundingClientRect();
    const actions = node.querySelector('.profile-review-actions').getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && actions.bottom <= box.bottom
      && node.scrollWidth <= node.clientWidth + 1
      && node.querySelector('.profile-confirm-changes').clientHeight > 0;
  }), 'the modal reflows with reachable confirmation and scrollable changes');
}

async function run(browser) {
  const f = await setup(browser);
  const { page, r, traffic, home, dialog, key, idle, shot, select, enter, closeProfile } = f;
  const saved = () => r.db.brands.find(brand => brand.id === B);
  const avatar = () => saved().brand_core.brandDNA.avatar;
  const currentAvatar = () => page.evaluate(() => brandProfileController.state.brand.brand_core.brandDNA.avatar.imageUrl);
  const heading = name => dialog.getByRole('heading', { name, exact: true }).waitFor();
  const confirm = () => dialog.locator('.fk-btn-primary').click();
  const openAvatarReview = async () => {
    await key('Save Avatar').click();
    await dialog.waitFor();
  };
  const snapshot = clone(r.db.boards);
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await select(Z);
    assert.equal(await home.getByRole('button').textContent(), 'Continue Brand Creation');
    assert.match(await home.innerText(), /Harbor Studio.*Bring it to life/s);
    await shot('01-brand-home');
    await enter();
    assert.equal(await key('creation-phase-3').getAttribute('aria-current'), 'step');
    await closeProfile();

    await select(Y);
    assert.equal(await home.getByRole('button').textContent(), 'Start Brand Creation');
    await shot('03-new-brand-entry');
    await enter();
    assert.equal(await key('creation-phase-0').getAttribute('aria-current'), 'step');
    await key('creation-phase-1').click();
    await closeProfile();
    assert.equal(await home.getByRole('button').textContent(), 'Continue Brand Creation');
    await enter();
    assert.equal(await key('creation-phase-1').getAttribute('aria-current'), 'step');
    await closeProfile();

    await select(B);
    assert.equal(await home.getByRole('button').textContent(), 'Explore your brand');
    await home.locator('img').waitFor();
    await page.waitForFunction(() => document.querySelector('.home-creation-entry img')?.naturalWidth > 0);
    await shot('04-completed-brand-entry');
    await page.locator(`[data-home-action="profile"][data-home-id="${B}"]`).click();
    await key('open-brand-creation').waitFor();
    assert.equal(await key('open-brand-creation').textContent(), 'Explore your brand');
    await shot('02-brand-profile');
    await key('open-brand-creation').click();
    assert.equal(await key('creation-phase-4').getAttribute('aria-current'), 'step');
    await key('creation-phase-3').click();
    assert.equal(traffic.generation, 0);
    assert.equal(f.requests.filter(request => request.method !== 'GET'
      && /discovery|discover-brand-dna|analyze-brand-domain|generate|enrich/.test(request.path)).length, 0);

    await key('Avatar direction').fill('Warm light and an indigo workshop apron');
    await key('Regenerate Avatar').click();
    await idle();
    await page.evaluate(() => {
      brandProfileController.state.core.toneOfVoice = ['Warm', 'Direct'];
    });
    await openAvatarReview();
    await heading('Replace your Brand Avatar?');
    assert.equal(await dialog.getAttribute('aria-describedby'), 'brand-suggestion-review-description');
    assert.deepEqual(await dialog.locator('img').evaluateAll(images => images.map(image => image.getAttribute('src'))), [savedImage, draftImage]);
    await page.waitForFunction(() => [...document.querySelectorAll('.brand-suggestion-dialog img')].every(image => image.naturalWidth > 0));
    const reviewText = await dialog.innerText();
    assert.match(reviewText, /Current approved Avatar.*New Avatar draft.*Tone of Voice.*Clear.*Warm/s);
    assert.doesNotMatch(reviewText, new RegExp(prompt + '|/brand_core/|review_token|private-provider-reference|"expected"'));
    assert.equal(avatar().imageUrl, savedImage);
    assert.equal(traffic.commits.length, 0);
    await shot('05-avatar-replacement');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Keep current Avatar');
    await page.keyboard.press('Tab');
    assert(await dialog.locator('.fk-btn-primary').evaluate(node => node === document.activeElement));
    await page.keyboard.press('Tab');
    assert(await dialog.locator('.profile-confirm-changes').evaluate(node => node === document.activeElement));
    await page.keyboard.press('Escape');
    await idle();
    assert.equal(traffic.commits.length, 0);
    assert.equal(await currentAvatar(), savedImage);
    assert(await key('Save Avatar').evaluate(node => node === document.activeElement));
    assert.equal(await key('Avatar direction').inputValue(), 'Warm light and an indigo workshop apron');
    await shot('06-avatar-canceled');

    await page.evaluate(() => { state.uiLanguage = FunklixLanguage.setUiLanguage('de'); translateInterface(); brandProfileController.render(); });
    await openAvatarReview();
    await heading('Deinen Markenavatar ersetzen?');
    await shot('07-german-review');
    await page.keyboard.press('Escape');
    await idle();
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await openAvatarReview();
    await shot('08-dark-mode');
    await page.keyboard.press('Escape');
    await idle();
    await page.setViewportSize({ width: 320, height: 760 });
    await openAvatarReview();
    await checkDialogGeometry(dialog);
    await shot('09-mobile-review');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).borderStyle), 'solid');
    await page.keyboard.press('Escape');
    await idle();
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
    await page.evaluate(() => { state.uiLanguage = FunklixLanguage.setUiLanguage('en'); translateInterface(); brandProfileController.render(); });

    traffic.tamper = true;
    await key('Save Avatar').click();
    await idle();
    assert.equal(await dialog.count(), 0);
    assert.equal(traffic.commits.length, 0);
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /review could not be verified/);
    traffic.tamper = false;
    await key('Reload latest Brand').click();
    await idle();

    await openAvatarReview();
    // A different editor updates the revision between the signed preview and PUT.
    const latest = (await r.request('GET', brandPath)).body;
    assert.equal((await r.request('PUT', brandPath, command(latest, { name: 'Northstar Toolworks Co.' }, W))).statusCode, 200);
    await confirm();
    await idle();
    assert.equal(await currentAvatar(), savedImage);
    assert.equal(traffic.commits.at(-1).token, traffic.previews.at(-1).response.review_token);
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /changed elsewhere/);
    await key('Reload latest Brand').click();
    await idle();

    traffic.fail = true;
    await openAvatarReview();
    assert.equal(traffic.previews.at(-1).request.expected_revision, String(saved().revision), 'fresh signed preview after conflict');
    await dialog.getByRole('img', { name: 'New Avatar draft', exact: true }).dispatchEvent('error');
    await dialog.getByText('Image preview unavailable', { exact: true }).waitFor();
    await confirm();
    await idle();
    assert.equal(await currentAvatar(), savedImage);
    assert.equal(avatar().imageUrl, savedImage);
    assert.equal(await page.locator('[data-avatar-result="draft"]').count(), 1);
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /database is temporarily unavailable/);

    traffic.fail = false;
    let releaseRead;
    traffic.readGate = new Promise(resolve => { releaseRead = resolve; });
    const readback = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).pathname === brandPath);
    await key('Save Avatar').click();
    await readback;
    assert.equal(await currentAvatar(), savedImage, 'the committed response does not promote the portrait before canonical readback');
    assert.equal(avatar().imageUrl, draftImage);
    releaseRead();
    traffic.readGate = null;
    await idle();
    assert.equal(await currentAvatar(), draftImage);
    assert.equal(traffic.commits.at(-1).token, traffic.previews.at(-1).response.review_token);
    assert.deepEqual(saved().brand_core.toneOfVoice, ['Warm', 'Direct']);
    assert.equal(traffic.generation, 1, 'opening, cancellation, failure, and retry never regenerate');

    await key('creation-phase-0').click();
    await key('creation-full-profile').click();
    await key('Brand Assets').click();
    await key('file').setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: logoPng });
    await page.getByRole('button', { name: 'Change logo', exact: true }).click();
    await heading('Replace your Brand logo?');
    assert.doesNotMatch(await dialog.innerText(), /1\.png|review_token|^selected image$/m);
    await page.keyboard.press('Escape');
    await idle();
    assert.equal(saved().logo_revision, 1);
    await page.getByRole('button', { name: 'Change logo', exact: true }).click();
    await confirm();
    await idle();
    assert.equal(saved().logo_revision, 2);

    await key('Overview').click();
    await homeFixture.openFullBrandProfile(page, 'Foundation');
    await (await homeFixture.revealProfileControl(key('Brand description'))).fill('');
    await key('Confirm and save Brand Profile').click();
    await heading('Review Brand Profile changes');
    assert.match(await dialog.innerText(), /Brand description.*We restore hand tools.*Empty/s);
    await confirm();
    await idle();
    assert.equal(saved().brand_core.brandCore, '');

    await page.evaluate(() => {
      const core = brandProfileController.state.core;
      core.brandAssets.colors = ['#155f80'];
      core.futureSettings = { level: { label: 'private unknown label', token: 'private unknown token' } };
    });
    await key('Confirm and save Brand Profile').click();
    await heading('Review Brand Profile changes');
    const nested = await dialog.innerText();
    assert.match(nested, /Colors.*#30235b.*#155f80.*One additional detail will change/s);
    assert.doesNotMatch(nested, /futureSettings|private unknown|\{"|token/);
    await confirm();
    await idle();
    assert.equal(saved().brand_core.brandAssets.colors[0], '#155f80');
    assert.equal(saved().brand_core.futureSettings.level.label, 'private unknown label');

    await key('open-brand-creation').click();
    await key('creation-phase-3').click();
    // Simulate an existing in-session draft after a fresh generation.
    await page.evaluate(url => {
      brandProfileController.state.avatarDraft = { imageUrl: url, userApproved: false };
      brandProfileController.state.avatarDraftRevision = brandProfileController.state.brand.revision;
      brandProfileController.render();
    }, savedImage);
    await openAvatarReview();
    const commits = traffic.commits.length;
    await page.evaluate(id => { canonicalBrandDetail.brandId = id; }, Y);
    await dialog.waitFor({ state: 'detached' });
    assert.equal(traffic.commits.length, commits, 'switching Brand context closes the dialog before a write');
    assert.equal(traffic.native, 0);
    assert.deepEqual(r.db.boards, snapshot);
  } finally { f.writes.length = 0; await f.close(); }
}

async function runViewer(browser) {
  const f = await setup(browser, true);
  try {
    await f.select(B);
    assert.equal(await f.home.getByRole('button').textContent(), 'View Brand Creation');
    await f.enter();
    await f.key('creation-phase-3').click();
    const saved = await f.page.evaluate(url => {
      brandProfileController.state.avatarDraft = { imageUrl: url, userApproved: false };
      brandProfileController.state.avatarDraftRevision = brandProfileController.state.brand.revision;
      brandProfileController.render();
      return brandProfileController.acceptAvatar();
    }, draftImage);
    assert.equal(await f.key('Save Avatar').count(), 0);
    assert.equal(await f.key('Regenerate Avatar').count(), 0);
    assert.equal(saved, false);
    assert.deepEqual(f.traffic.previews, []);
    assert.deepEqual(f.traffic.commits, []);
  } finally { await f.close(); }
}

async function runNativeZoom() {
  const profile = mkdtempSync(join(tmpdir(), 'bw49-4-zoom-'));
  let session;
  try {
    session = await chromium.launchPersistentContext(profile, { ...options, viewport: null, args: [...options.args, '--window-size=1440,1100'] });
    const settings = await session.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const f = await setup({ newPage: () => session.newPage() });
    try {
      await f.select(B);
      await f.enter();
      await f.key('creation-phase-3').click();
      await f.key('Regenerate Avatar').click();
      await f.idle();
      await f.key('Save Avatar').click();
      await f.dialog.waitFor();
      const geometry = await f.page.evaluate(() => ({ css: innerWidth, native: outerWidth, dpr: devicePixelRatio }));
      assert.equal(geometry.dpr, 2);
      assert(Math.abs(geometry.css * 2 - geometry.native) <= 2);
      await checkDialogGeometry(f.dialog);
      await f.page.keyboard.press('Escape');
      await f.idle();
    } finally { f.writes.length = 0; await f.close(); }
  } finally {
    await session?.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

(async () => {
  mkdirSync(screenshots, { recursive: true });
  const browser = await chromium.launch(options);
  try { await run(browser); await runViewer(browser); }
  finally { await browser.close(); }
  await runNativeZoom();
  console.log('BW-49.4 Brand Creation entry and signed reviews passed in Chromium, including native 200% zoom.');
})().catch(error => { console.error(error); process.exitCode = 1; });

'use strict';

const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { B, D, W, EMAIL, clone } = require('./fixtures/bw36-13r5-local-runtime');
const { sections } = require('../brand-enrichment-contract');
const homeFixture = require('./fixtures/home-browser');
const output = 'work/bw47-2/screenshots';
const journeyOutput = 'work/bw47-3/screenshots';
const personalityOutput = 'work/bw47-4/screenshots';
const chapters = ['discover', 'brand_foundation', 'audience_offers', 'voice_messaging', 'brand_identity', 'brand_dna', 'brand_avatar', 'review'];
const Y = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const quote = 'Northstar repairs hand tools for independent workshops.';
const sourceUrl = 'https://northstar.example/';

function prepare(r, populated = false) {
  r.db.brands[0].name = 'Northstar Toolworks';
  const core = r.db.brands[0].brand_core;
  Object.assign(core, { brandCore: '', valueProposition: '', toneOfVoice: [], personas: [], customTiles: [],
    brandAssets: { domain: '', colors: [], typography: '', references: [] } });
  if (populated) Object.assign(core, {
    brandCore: quote,
    valueProposition: 'Keep useful tools working.',
    personas: [{ name: 'Workshop owner', note: 'Chooses the repair service.' }],
    toneOfVoice: ['Patient and specific'],
    messagingPillars: ['Repair locally and keep tools in use'],
    contentGuidelines: ['Describe the repair process in everyday language'],
    keywords: ['hand tool repair'],
    dosAndDonts: { dos: ['Name the part being repaired'], donts: ['Promise an unverified turnaround'] },
    brandVoiceExamples: { good: 'The handle can be replaced.', avoid: 'Your tool will be as good as new.' },
    brandAssets: { domain: sourceUrl, colors: ['#623db5'], typography: 'Inter', references: [sourceUrl] },
    customTiles: [
      { id: 'km_mission_fixture', moduleType: 'mission', content: 'Keep workshop tools useful.', title: 'Mission' },
      { id: 'km_vision_fixture', moduleType: 'vision', content: 'Make local repair widely available.', title: 'Vision' },
      { id: 'km_values_fixture', moduleType: 'values', content: 'Be clear about what can be repaired.', title: 'Values' }
    ]
  });
}

const activateLegacyBuilder = homeFixture.openLegacyBrandBuilder;

async function open(f, language, target) {
  await f.page.evaluate(({ language, target }) => {
    state.uiLanguage = FunklixLanguage.setUiLanguage(language);
    translateInterface();
    return openRegularBrandProfile(target);
  }, { language, target });
  await f.page.waitForFunction(() => brandProfileController && canonicalBrandDetail.status === 'ready');
  if (!target?.section) await activateLegacyBuilder(f.page);
}

async function runJourney(browser, language) {
  const f = await homeFixture(browser)({ empty: true, prepare: r => prepare(r) });
  const { page, r } = f;
  const key = value => page.locator(`[data-profile-key="${value}"]`);
  const card = value => page.locator(`[data-builder-field="${value}"]`);
  const chapterState = value => key('builder-'+value).locator('.profile-journey-state').getAttribute('data-journey-state');
  const progress = () => page.locator('.profile-builder-nav progress').evaluate(bar => [bar.value, bar.max]);
  const idle = () => page.waitForFunction(() => !brandProfileController.busy());
  const dialog = page.locator('.brand-suggestion-dialog[open]');
  const writes = () => r.requests.filter(item => item.method === 'PUT');
  const snapshot = clone(r.db.boards);
  const initial = clone(r.db.brands[0]);
  const requests = [];
  const processed = [];
  const reviewHeaders = [];
  page.on('request', request => {
    if (request.method() === 'PUT' && new URL(request.url()).pathname === '/api/brands/'+B) {
      reviewHeaders.push(Object.hasOwn(request.headers(), 'x-brand-review'));
    }
  });
  let crawls = 0;
  const de = language === 'de';
  const modelDraft = (value, sourceId, excerpt, classification = 'ai_interpretation') =>
    ({ value, classification, evidence: [{ sourceId, excerpt }] });
  const handler = r.load('api/enrich-brand-profile.js').createHandler({
    getSessionUser: () => ({ email: EMAIL }),
    logDiagnostic() {},
    researchDomain: async url => {
      crawls++;
      assert.equal(url, sourceUrl);
      return { research: {
        version: 'brand-domain-research/v1',
        sources: [
          { id: 'site', url: sourceUrl, retrieval: 'fetched', extraction: 'extracted', processing: 'prepared', evidenceKind: 'visible_text' },
          { id: 'about', url: sourceUrl+'about', retrieval: 'unavailable', extraction: 'not_started', processing: 'not_started', reason: 'http_error' }
        ],
        selectedEvidence: [{ sourceId: 'site', url: sourceUrl, excerpt: quote }],
        counts: { discovered: 2, fetched: 1, extracted: 1, unavailable: 1, deferred: 0 }, remaining: { omittedUnits: 0 }
      } };
    },
    fetch: async (url, init) => {
      assert.equal(new URL(url).hostname, 'api.openai.com');
      const request = requests.at(-1);
      const prompt = JSON.parse(init.body);
      const fields = {};
      processed.push(request);
      if (request.domainUrl) {
        fields.brandCore = modelDraft(de ? 'Northstar repariert Handwerkzeuge.' : 'Northstar repairs hand tools.', 'site', quote, 'website_supported');
        fields.valueProposition = modelDraft(de ? 'Werkzeuge länger nutzen.' : 'Keep useful tools in service.', 'site', quote);
        fields.personas = modelDraft([{ name: de ? 'Werkstätten' : 'Independent workshops', note: de ? 'Nutzen den Reparaturdienst.' : 'Use the repair service.' }], 'site', quote, 'website_supported');
      } else if (request.field === 'mission' && request.answers?.length) {
        fields.mission = modelDraft(request.answers[0].answer, 'user', request.answers[0].answer, 'user_provided');
      } else if (request.field === 'brandCore') {
        assert.equal(request.intent, 'improve');
        assert.match(prompt.messages[1].content, /savedValuesForImprovement/);
        fields.brandCore = { value: null, classification: 'no_improvement', evidence: [] };
      } else if (request.section === 'voice_messaging') {
        assert.match(prompt.messages[1].content, /"sourceId":"reviewed:brandCore:0"/);
        assert(prompt.messages[1].content.includes(quote));
        fields.toneOfVoice = modelDraft(de ? ['Klar und nahbar'] : ['Clear and approachable'], 'reviewed:brandCore:0', quote);
        fields.messagingPillars = modelDraft(de ? ['Handwerkzeuge länger nutzen'] : ['Keep hand tools working longer'], 'reviewed:brandCore:0', quote);
        fields.contentGuidelines = modelDraft(de ? ['Beispiele aus dem Werkstattalltag verwenden.'] : ['Use examples from everyday workshop repairs.'], 'reviewed:brandCore:0', quote, 'conflicting');
        fields.keywords = { value: { invalid: true }, classification: 'ai_interpretation', evidence: [] };
      } else if (request.section === 'brand_identity') {
        fields.brandAssets = modelDraft({ colors: [r.db.brands[0].brand_core.brandAssets.colors.length ? '#433b92' : '#623db5'], typography: 'Geist', references: [] }, 'reviewed:brandCore:0', quote);
      }
      return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ fields }) } }] }) };
    }
  });
  await page.route('**/api/brands/*/discovery?*', route => route.fulfill({ json: { discovery: null } }));
  await page.route('**/api/enrich-brand-profile', async route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const res = { statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(value) { this.body = clone(value); return this; } };
    await handler({ method: 'POST', body }, res);
    await route.fulfill({ status: res.statusCode, json: res.body });
  });
  const shot = async name => {
    if (de && name !== 'mobile-dark-de') return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${output}/${name}.png`, fullPage: true, animations: 'disabled' });
  };
  const journeyShot = async (name, target = '.profile-header') => {
    await page.locator(target).evaluate(async element => {
      await document.fonts.ready;
      element.scrollIntoView({block: 'start'});
    });
    await page.screenshot({ path: `${journeyOutput}/${name}.png`, animations: 'disabled' });
  };
  const confirm = async () => {
    await page.waitForFunction(() => !brandProfileController.busy() || document.querySelector('.brand-suggestion-dialog[open]'));
    if (await dialog.count()) await dialog.locator('.fk-btn-primary').click();
    await idle();
  };
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(f, language);
    await key('open-brand-creation').click();
    assert.equal(await page.locator('.creation-nav li').count(), 5);
    assert.equal(requests.length, 0);
    assert.equal(await key('creation-detailed-journey').count(), 0);
    await key('creation-full-profile').click();
    await activateLegacyBuilder(page);
    assert.equal(await page.locator('[data-section-title]').textContent(), de ? 'Entdecken' : 'Discover');
    assert(await key('research-domain').isVisible());
    assert.equal(requests.length, 0);
    assert.deepEqual(await progress(), [0, 5]);
    const navigation = page.locator('.profile-builder-nav');
    assert.deepEqual(await navigation.locator('li > button').evaluateAll(buttons => buttons.map(button => button.dataset.chapter)), chapters);
    assert(await navigation.evaluate(nav => nav.previousElementSibling.matches('.profile-header') &&
      nav.getBoundingClientRect().bottom <= document.querySelector('.profile-section').getBoundingClientRect().top));
    assert.equal(await chapterState('discover'), 'explore');
    assert.equal(await chapterState('brand_identity'), 'optionalChapter');
    assert.equal(await chapterState('review'), 'reviewOpen');
    if (!de) await journeyShot('desktop-journey');
    for (const step of [...chapters].reverse()) {
      await key('builder-'+step).click();
      assert.equal(await key('builder-'+step).getAttribute('aria-current'), 'step');
    }
    assert.equal(requests.length, 0);
    assert.equal(writes().length, 0);
    await shot('overview');
    await key('builder-continue').focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('[data-section-title]').evaluate(node => document.activeElement === node));
    assert.equal(await page.locator('[data-builder-field]').count(), 5);
    assert.equal(await card('mission').locator('.profile-builder-status').textContent(), de ? 'Leer und optional' : 'Empty and optional');
    assert.equal(requests.length, 0);
    await shot('foundation');

    await key('Explain it:mission').focus();
    await page.keyboard.press('Enter');
    assert(await key('Explain it:mission').locator('..').evaluate(details => details.open));
    assert.match(await key('Explain it:mission').locator('..').textContent(), de ? /Eine Mission beschreibt/ : /A mission explains/);
    await key('Challenge this:mission').click();
    assert.match(await key('Challenge this:mission').locator('..').textContent(), de ? /Frage zum Nachdenken/ : /Reflection prompt/);
    assert.equal(requests.length, 0);
    assert.equal(writes().length, 0);
    if (!de) await journeyShot('explain-and-reflect', '[data-builder-field="mission"]');
    await key('Challenge this:mission').click();
    await key('Explain it:mission').click();

    await key('questions-mission').click();
    await idle();
    assert.equal(requests.at(-1).action, 'questions');
    assert.equal(processed.length, 0);
    await key('answer-mission').fill(de ? 'Werkzeuge länger nutzbar machen.' : 'Keep tools useful for longer.');
    if (!de) await journeyShot('field-assistance', '[data-builder-field="mission"]');
    await key('skip-question-mission').click();
    assert.equal(processed.length, 0);
    assert.equal(await key('answer-mission').count(), 0);
    await key('builder-audience_offers').click();
    assert.deepEqual(await page.locator('[data-builder-field]').evaluateAll(nodes => nodes.map(node => node.dataset.builderField)), ['personas']);
    assert(await key('builder-open-offers').isVisible());
    await shot('audience');
    await key('builder-brand_foundation').click();
    await key('questions-mission').click();
    assert.equal(await key('answer-mission').inputValue(), de ? 'Werkzeuge länger nutzbar machen.' : 'Keep tools useful for longer.');
    await key('Prepare my suggestion').click();
    await idle();
    assert.deepEqual(requests.at(-1).targetFields, ['mission']);
    assert.equal(requests.at(-1).section, 'brand_foundation');
    assert.equal(requests.at(-1).answers.length, 1);
    assert(await key('accept-enrichment-mission').isEnabled());
    assert.deepEqual(await progress(), [0, 5]);
    assert.equal(await chapterState('brand_foundation'), 'draft');
    await key('builder-review').click();
    assert.equal(await chapterState('review'), 'draft');
    await key('journey-review:Drafts to review:mission').click();
    assert(await page.locator('#profile-builder-field-mission').evaluate(field => field === document.activeElement));
    await key('builder-review').click();
    await key('Discard enrichment draft').click();
    assert.equal(writes().length, 0);

    await key('builder-discover').click();
    await key('research-domain').fill('northstar.example');
    await key('research-start').click();
    await idle();
    assert.equal(crawls, 1);
    assert.equal(await chapterState('discover'), 'research');
    assert.equal(await key('builder-brand_foundation').getAttribute('aria-current'), 'step');
    assert(await page.locator('.profile-research-results').textContent().then(value => /1/.test(value)));
    assert.equal(r.db.brands[0].brand_core.brandCore, initial.brand_core.brandCore);
    await card('brandCore').locator('[data-disclosure="proposal-edit:brandCore"] > summary').click();
    const edited = de ? 'Northstar repariert Handwerkzeuge für Werkstätten.' : 'Northstar repairs tools for independent workshops.';
    await key('enrichment-brandCore').fill(edited);
    await shot('suggestions');

    const beforeBulk = writes().length;
    const beforeRevision = r.db.brands[0].revision;
    const [preview] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/brands/'+B+'/write-preview'),
      key('accept-section-enrichment').click()
    ]);
    assert.equal((await preview.json()).requires_review, false, 'empty additions still get a server preview');
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('heading', { level: 3 }).count(), 2);
    assert(await dialog.getByRole('button', { name: de ? 'Abbrechen' : 'Cancel' }).evaluate(node => document.activeElement === node));
    await dialog.locator('.profile-confirm-changes').focus();
    await page.keyboard.press('Shift+Tab');
    assert(await dialog.locator('.fk-btn-primary').evaluate(node => document.activeElement === node));
    await shot('confirmation');
    await page.keyboard.press('Escape');
    await idle();
    assert.equal(writes().length, beforeBulk);
    assert(await key('accept-section-enrichment').evaluate(node => document.activeElement === node));
    assert.equal(await key('enrichment-brandCore').inputValue(), edited);
    await key('accept-section-enrichment').click();
    await confirm();
    assert.equal(writes().length, beforeBulk + 1);
    assert.equal(reviewHeaders.at(-1), true);
    assert.equal(r.db.brands[0].revision, beforeRevision + 1);
    assert.equal(r.db.brands[0].brand_core.brandCore, edited);
    assert.equal(r.db.brands[0].brand_core._profileEvidence.fields.brandCore.evidence[0].excerpt, quote);
    assert.equal(r.db.brands[0].brand_core._profileEvidence.fields.brandCore.userEdited, true);
    assert.equal(r.db.brands[0].brand_core.personas.length, 0);
    assert.deepEqual(await progress(), [2, 5]);
    assert.equal(await chapterState('brand_foundation'), 'complete');
    assert.equal(await card('brandCore').locator('.profile-builder-status').getAttribute('data-journey-state'), 'confirmed');
    assert.equal(await card('mission').locator('.profile-builder-status').getAttribute('data-journey-state'), 'optional');

    await key('suggest-brandCore').click();
    await idle();
    assert.equal(requests.at(-1).intent, 'improve');
    assert(await card('brandCore').textContent().then(value => value.includes(de ? 'Dein gespeicherter Inhalt kann so bleiben' : 'Keep your saved value')));
    assert.equal(await card('brandCore').locator('[data-profile-key="accept-enrichment-brandCore"]').count(), 0);

    await key('builder-voice_messaging').click();
    assert.deepEqual(await page.locator('[data-builder-field]').evaluateAll(nodes => nodes.map(node => node.dataset.builderField)), sections.voice_messaging);
    await shot('voice');
    await key('generate-section-enrichment').click();
    await idle();
    assert.deepEqual(requests.at(-1), { action: 'draft', section: 'voice_messaging', targetFields: [...sections.voice_messaging],
      intent: 'improve', brandId: B, workspaceId: W, revision: r.db.brands[0].revision, language });
    assert(await card('contentGuidelines').locator('.profile-suggestion-kind').isVisible());
    assert.equal(await card('contentGuidelines').locator('[data-profile-key="accept-enrichment-contentGuidelines"]').count(), 0);
    assert.equal(await key('accept-enrichment-keywords').count(), 0);
    await card('toneOfVoice').locator('[data-disclosure="proposal-edit:toneOfVoice"] > summary').click();
    await key('enrichment-toneOfVoice-0').fill('x'.repeat(5001));
    assert(await key('accept-enrichment-toneOfVoice').isDisabled());
    const voiceWrites = writes().length;
    await key('accept-section-enrichment').click();
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('heading', { level: 3 }).count(), 1);
    assert.match(await dialog.locator('details').textContent(), /Content guidelines|Inhaltsrichtlinien|Content-Richtlinien/i);
    await page.keyboard.press('Escape');
    await idle();
    assert.equal(writes().length, voiceWrites);

    await key('builder-brand_identity').click();
    for (const destination of ['builder-open-founder', 'builder-open-1', 'builder-open-5', 'builder-open-6']) assert(await key(destination).isVisible());
    assert.deepEqual(await page.locator('[data-builder-field]').evaluateAll(nodes => nodes.map(node => node.dataset.builderField)), ['brandAssets']);
    await shot('identity');
    await key('generate-section-enrichment').click();
    await idle();
    assert.deepEqual(requests.at(-1).targetFields, ['brandAssets']);
    await key('builder-voice_messaging').click();
    assert(await key('accept-enrichment-toneOfVoice').isDisabled(), 'invalid manual edit is retained across other sections');
    await card('toneOfVoice').locator('[data-disclosure="proposal-edit:toneOfVoice"] > summary').click();
    await key('enrichment-toneOfVoice-0').fill(de ? 'Ruhig und nahbar' : 'Calm and approachable');
    await key('accept-enrichment-toneOfVoice').click();
    await confirm();
    await key('reject-enrichment-contentGuidelines').click();
    await confirm();
    assert.equal(r.db.brands[0].brand_core._profileEvidence.fields.contentGuidelines.decision, 'rejected');
    await key('postpone-enrichment-messagingPillars').click();
    await confirm();
    assert.equal(r.db.brands[0].brand_core._profileEvidence.fields.messagingPillars.decision, 'postponed');
    assert.equal(crawls, 1);

    await key('builder-review').click();
    if (!de) await journeyShot('review-and-continue', '.profile-builder-nav');
    await key('accept-all-enrichment').click();
    await confirm();
    assert.deepEqual(r.db.brands[0].brand_core.brandAssets.colors, ['#623db5']);
    assert.equal(r.db.brands[0].brand_core.personas.length, 1);
    await key('Reload latest Brand').click();
    await idle();
    await key('builder-brand_foundation').click();
    assert(await card('brandCore').textContent().then(value => value.includes(edited)));

    // A different server revision invalidates pending proposals; it also prevents
    // a new request using the old controller revision from reaching inference.
    await key('builder-brand_identity').click();
    await key('generate-section-enrichment').click();
    await idle();
    const beforeStale = processed.length;
    r.db.brands[0].revision++;
    await key('builder-brand_foundation').click();
    await key('suggest-brandCore').click();
    await idle();
    assert.equal(processed.length, beforeStale);
    assert.equal(await chapterState('review'), 'attention');
    await key('Reload latest Brand').click();
    await idle();
    await key('builder-brand_identity').click();
    assert(await key('accept-section-enrichment').isDisabled());
    assert.equal(await chapterState('brand_identity'), 'attention');
    assert.equal(await chapterState('review'), 'attention');

    await key('builder-brand_foundation').click();
    await card('brandCore').locator('[data-disclosure="builder-edit:brandCore"] > summary').click();
    await key('Brand description').fill(de ? 'Manuell bearbeitet.' : 'Manually edited after reload.');
    await key('builder-voice_messaging').click();
    await key('builder-brand_foundation').click();
    assert.equal(await key('Brand description').inputValue(), de ? 'Manuell bearbeitet.' : 'Manually edited after reload.');
    assert(await key('Brand description').isVisible(), 'a field with unsaved edits stays expanded on return');
    await key('builder-save-brandCore').click();
    await idle();
    assert.equal(r.db.brands[0].brand_core.brandCore, de ? 'Manuell bearbeitet.' : 'Manually edited after reload.');
    assert.equal(await card('brandCore').locator('.profile-builder-status').getAttribute('data-journey-state'), 'saved');
    assert.equal(await card('valueProposition').locator('.profile-builder-status').getAttribute('data-journey-state'), 'confirmed');
    if (!de) {
      await key('builder-edit-brandCore').click();
      await journeyShot('foundation-mixed', '.profile-chapter-header');
    }
    await key('builder-brand_identity').click();
    await key('builder-open-founder').click();
    assert(await page.locator('.profile-founder').evaluate(node => node.open));
    await activateLegacyBuilder(page);
    await key('builder-brand_identity').click();
    await key('builder-open-1').click();
    assert(await key('Generate Brand DNA').isVisible());
    await activateLegacyBuilder(page);
    await key('builder-brand_identity').click();
    await key('builder-open-5').click();
    await key('builder-edit-brandAssets').click();
    assert(await key('brandAssets-colors').isVisible());
    await activateLegacyBuilder(page);
    await key('builder-brand_identity').click();
    await key('builder-open-6').click();
    assert(await key('avatar-open-dna').isVisible());
    await key('Advanced options').click();
    await page.locator('#brand-workspace-edit-open').click();
    assert(await page.locator('#brand-workspace-edit-core').isVisible());
    await page.locator('#brand-workspace-edit-cancel').click();

    await open(f, language, { id: Y, workspace_id: W });
    await key('builder-brand_foundation').click();
    assert(await card('brandCore').textContent().then(value => value.includes('Original positioning') && !value.includes(edited)));
    assert.equal(await key('accept-section-enrichment').count(), 0);
    await open(f, language, { id: B, workspace_id: W });
    await key('builder-brand_identity').click();
    if (de) {
      await page.setViewportSize({ width: 375, height: 1000 });
      await journeyShot('mobile-de');
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.locator('[data-section-title]').evaluate(node => node.scrollIntoView({ block: 'start' }));
      await shot('mobile-dark-de');
    } else {
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await key('builder-brand_foundation').click();
      await journeyShot('dark-mode', '.profile-builder-nav');
    }
    for (const width of [1280, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const selector of ['.guided-brand-profile', '.profile-section', '.profile-builder-nav']) {
        const overflow = await page.locator(selector).evaluate(node => {
          const edge = node.getBoundingClientRect().right;
          return node.scrollWidth <= node.clientWidth + 1 ? null : {
            client: node.clientWidth, scroll: node.scrollWidth,
            children: [...node.querySelectorAll('*')].filter(child => child.getBoundingClientRect().right > edge + 1)
              .slice(0, 8).map(child => [child.tagName, child.className, child.textContent.slice(0, 60), child.getBoundingClientRect().right - edge])
          };
        });
        assert.equal(overflow, null, `${selector} at ${width}px: ${JSON.stringify(overflow)}`);
      }
    }
    assert.deepEqual(r.db.boards, snapshot);
    assert.deepEqual(f.errors, []);
  } finally {
    f.writes.length = 0;
    await f.close();
  }
}

async function runViewer(browser) {
  const f = await homeFixture(browser)({ empty: true, prepare(r) {
    prepare(r, true);
    r.db.brands[0].brand_core.brandDNA = { userApproved: true, primaryArchetype: 'Sage', secondaryArchetype: 'Creator',
      avatar: { userApproved: true, imageUrl: '/scripts/fixtures/brand-avatar-original.png' } };
    r.db.brands[0].owner_email = 'another-owner@example.test';
    r.db.brandRole = 'viewer';
  } });
  try {
    await open(f, 'en');
    const progress = f.page.locator('.profile-builder-nav progress');
    assert.deepEqual(await progress.evaluate(bar => [bar.value, bar.max]), [5, 5]);
    assert.equal(await f.page.locator('[data-profile-key="builder-review"] .profile-journey-state').getAttribute('data-journey-state'), 'reviewClear');
    await f.page.locator('[data-profile-key="builder-brand_foundation"]').click();
    assert(await f.page.locator('[data-builder-field="brandCore"]').textContent().then(value => value.includes(quote)));
    for (const key of ['brandCore', 'valueProposition', 'mission', 'vision', 'values']) {
      assert.equal(await f.page.locator(`[data-builder-field="${key}"] .profile-builder-status`).getAttribute('data-journey-state'), 'saved');
    }
    assert.equal(await f.page.locator('.profile-builder-tools button, [data-profile-key^="suggest-"], [data-disclosure^="builder-edit:"], .profile-actions .fk-btn-primary').count(), 0);
    for (const chapter of ['brand_identity', 'brand_dna', 'brand_avatar']) {
      await f.page.locator(`[data-profile-key="builder-${chapter}"]`).click();
      assert.equal(await f.page.locator('[data-profile-key="file"], [data-profile-key="Generate Brand DNA"], [data-profile-key="Generate Avatar"], [data-profile-key="Save Brand DNA"], [data-profile-key="Save Avatar"]').count(), 0);
    }
    await f.page.locator('[data-avatar-result="approved"] img').waitFor();
    assert.equal(await f.page.evaluate(async () => {
      const s = brandProfileController;
      return [await s.generateDna(), await s.generateAvatar(), await s.acceptDna(), await s.acceptAvatar()].every(result => result === false);
    }), true);
    for (const endpoint of ['/api/discover-brand-dna', '/api/generate-brand-avatar']) {
      const response = await f.r.request('POST', endpoint, { brandId: B, revision: 1 });
      assert.equal(response.statusCode, 403);
    }
    await open(f, 'en', { id: B, workspace_id: W, section: 'Review' });
    assert.equal(await f.page.locator('.profile-coverage progress').count(), 0);
    await activateLegacyBuilder(f.page);
    assert.deepEqual(await f.page.locator('.profile-builder-nav progress').evaluate(bar => [bar.value, bar.max]), [5, 5]);
  } finally {
    await f.close();
  }
}

async function runPersonalityJourney(browser) {
  const f = await homeFixture(browser)({ empty: true, prepare: r => prepare(r) });
  const { page, r } = f;
  const key = id => page.locator(`[data-profile-key="${id}"]`);
  const chapter = id => key('builder-'+id).click();
  const state = id => key('builder-'+id).locator('.profile-journey-state').getAttribute('data-journey-state');
  const idle = () => page.waitForFunction(() => !brandProfileController.busy());
  const canonical = () => r.db.brands[0].brand_core;
  const coverage = selector => page.locator(selector+' progress').evaluate(bar => [bar.value, bar.max, bar.getAttribute('aria-label')]);
  const profileWrites = () => r.requests.filter(item => item.method === 'PUT' && item.path === '/api/brands/'+B);
  const calls = [];
  const snapshot = clone(r.db.boards);
  const avatarUrl = 'https://example.test/generated-avatar.png';
  const recoveryUrl = avatarUrl + '?image=unavailable';
  let failDna = true, failAvatar = true, failImage = false;
  for (const [kind, endpoint] of [['dna', '/api/discover-brand-dna'], ['avatar', '/api/generate-brand-avatar']]) {
    await page.route('**'+endpoint, async route => {
      const body = route.request().postDataJSON();
      calls.push({ kind, body });
      assert.equal(body.brandId, B);
      if (kind === 'dna' && failDna) return route.fulfill({ status: 503, json: { error: 'Fixture provider failure' } });
      if (kind === 'avatar' && failAvatar) {
        return route.fulfill({ status: 502, json: {
          code: 'AVATAR_PERSISTENCE_FAILED', requestId: '539bf688-57e6-41f2-acd1-1dc8e7cb6bcb', retryable: true
        } });
      }
      const response = await r.request('POST', endpoint, body);
      return route.fulfill({ status: response.statusCode, json: response.body });
    });
  }
  for (const url of [avatarUrl, recoveryUrl]) await page.route(url, route => failImage ? route.fulfill({ status: 404, body: '' })
    : route.fulfill({ path: path.join(__dirname, 'fixtures/brand-avatar-original.png'), contentType: 'image/png', headers: { 'Cache-Control': 'no-store' } }));
  await page.route(/\/api\/brands\/[^/]+\/logo\?revision=\d+$/, async route => {
    const url = new URL(route.request().url());
    const response = await r.request('GET', url.pathname + url.search);
    return Buffer.isBuffer(response.body) ? route.fulfill({ status: response.statusCode, contentType: 'image/png', body: response.body })
      : route.fulfill({ status: response.statusCode, json: response.body });
  });
  const shot = async (name, target = '.profile-chapter-header') => {
    await page.locator(target).evaluate(async element => {
      await document.fonts.ready;
      element.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    await page.screenshot({ path: `${personalityOutput}/${name}.png`, animations: 'disabled' });
  };
  try {
    await open(f, 'en');
    await shot('01-journey-overview', '.profile-header');
    const emptyCoverage = await coverage('.profile-builder-nav');
    await open(f, 'en', { id: B, workspace_id: W, section: 'Brand Assets' });
    assert.equal(await page.locator('.profile-coverage').count(), 0);
    assert.deepEqual(emptyCoverage.slice(0, 2), [0, 5]);
    assert.equal(await page.locator('.profile-completion-ring').count(), 0);
    assert.equal(await page.locator('[data-section-title]').textContent(), 'Brand Identity & Assets');
    await activateLegacyBuilder(page);
    await chapter('brand_identity');
    assert.equal(await page.locator('.profile-visual-empty').count(), 4);
    await shot('03-brand-identity-empty');
    await key('builder-continue').press('Enter');
    assert.equal(await state('brand_dna'), 'dnaReady');
    assert(await key('builder-brand_dna').evaluate(button => button.getAttribute('aria-current') === 'step'));
    await key('builder-continue').click();
    assert.equal(await state('brand_avatar'), 'avatarBlocked');
    assert.equal(await key('Generate Avatar').count(), 0);
    await key('builder-continue').click();
    assert.equal(await page.locator('[data-review-chapter]').count(), 6);
    for (const id of ['brand_avatar', 'brand_dna', 'brand_identity']) {
      await key('builder-back').click();
      assert.equal(await key('builder-'+id).getAttribute('aria-current'), 'step');
    }
    assert.deepEqual(calls, []);
    assert.equal(profileWrites().length, 0);

    await page.locator('[data-disclosure="journey-logo"] > summary').click();
    await key('file').setInputFiles(path.join(__dirname, 'fixtures/bw47-4-northstar-logo.png'));
    await key('Upload logo').click();
    await idle();
    await page.waitForFunction(() => document.querySelector('[data-brand-visual="logo"] img')?.naturalWidth > 0);
    assert.equal(r.db.brands[0].logo_revision, 1);
    assert.equal(await state('brand_identity'), 'optionalSaved');
    await key('builder-edit-brandAssets').click();
    await key('brandAssets-colors').fill('#623db5\n#2e2155\n#ece4ff');
    await key('brandAssets-typography').fill('Inter');
    await key('brandAssets-references').fill('https://northstar.example/guidelines\nProduct photography guide');
    await key('builder-save-brandAssets').click();
    await idle();
    assert.deepEqual(canonical().brandAssets.colors, ['#623db5','#2e2155','#ece4ff']);
    assert.equal(await page.locator('.profile-color-swatches li > span').count(), 3);
    assert.match(await page.locator('[data-brand-visual="typography"]').innerText(), /Inter/);
    assert.equal(await page.locator('[data-brand-visual="references"] a').getAttribute('href'), 'https://northstar.example/guidelines');
    await page.locator('[data-disclosure="journey-logo"][open] > summary').click();
    await shot('02-brand-identity-saved');
    await chapter('brand_foundation');
    await key('builder-edit-brandCore').click();
    await key('Brand description').fill(quote);
    await chapter('brand_dna');
    assert(await page.locator('.profile-founder').isVisible());
    await chapter('brand_foundation');
    assert.equal(await key('Brand description').inputValue(), quote);
    await key('builder-save-brandCore').click();
    await idle();
    const partialCoverage = await coverage('.profile-builder-nav');
    assert.deepEqual(partialCoverage.slice(0, 2), [1, 5]);
    await open(f, 'en', { id: B, workspace_id: W, section: 'Brand DNA' });
    assert.equal(await page.locator('.profile-coverage').count(), 0);
    await page.locator('[data-disclosure="edit-saved-dna"] > summary').click();
    assert(await key('dna-primaryArchetype').isVisible());
    await activateLegacyBuilder(page);
    await chapter('brand_avatar');
    await key('avatar-open-dna').press('Enter');
    assert(await page.locator('[data-section-title]').evaluate(title => title === document.activeElement));
    await shot('04-brand-dna-start');
    await key('Generate Brand DNA').click();
    assert.deepEqual(calls, [], 'Founder Story preflight waits for a user choice');
    assert(await key('Continue anyway').isVisible());
    await key('Continue anyway').click();
    await idle();
    assert.equal(await state('brand_dna'), 'attention');
    assert.match(await page.locator('.profile-feedback').textContent(), /generation failed/);
    failDna = false;
    await key('Continue anyway').click();
    await idle();
    assert.equal(await state('brand_dna'), 'draft');
    assert.equal(await state('brand_avatar'), 'avatarBlocked');
    assert.notEqual(canonical().brandDNA?.userApproved, true);
    assert.deepEqual(await page.locator('.profile-archetype-cards h4').allTextContents(), ['Sage', 'Creator']);
    assert.doesNotMatch(await page.locator('.profile-personality-result').textContent(), /90%|80%/);
    await page.locator('[data-disclosure="journey-dna-evidence:draft"] > summary').press('Enter');
    assert.match(await page.locator('[data-disclosure="journey-dna-evidence:draft"]').innerText(), /Local reasoning/);
    await shot('05-brand-dna-draft');
    await page.locator('[data-disclosure="journey-dna-reflection"] > summary').press('Enter');
    await key('dna-positioning').fill('Hands-on guide for independent workshops');
    await chapter('review');
    assert(await key('journey-review:Drafts to review:brand_dna').isVisible());
    assert.equal(await page.locator('[data-review-chapter="brand_dna"] [data-journey-state=approved]').count(), 0);
    await key('journey-review:Drafts to review:brand_dna').click();
    assert.equal(await key('dna-positioning').inputValue(), 'Hands-on guide for independent workshops');
    await key('Save Brand DNA').click();
    await page.waitForFunction(() => !brandProfileController.busy() || document.querySelector('.brand-suggestion-dialog[open]'));
    if (await page.locator('.brand-suggestion-dialog[open]').count()) await page.locator('.brand-suggestion-dialog[open] .fk-btn-primary').click();
    await idle();
    assert.equal(canonical().brandDNA.userApproved, true);
    assert.equal(canonical().brandDNA.primaryConfidence, 90);
    assert.equal(canonical().brandDNA.positioning, 'Hands-on guide for independent workshops');
    assert.equal(profileWrites().at(-1).body.operation, 'accept_dna');
    assert.equal(await state('brand_dna'), 'approved');
    assert.equal(await state('brand_avatar'), 'avatarReady');
    assert(await page.locator('[data-section-title]').evaluate(title => title === document.activeElement));
    await shot('06-brand-dna-approved');

    await chapter('brand_avatar');
    await key('Avatar direction').fill('Warm workshop lighting, violet apron');
    await shot('07-brand-avatar-create');
    await key('Generate Avatar').click();
    await idle();
    assert.equal(await state('brand_avatar'), 'attention');
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /We could not save the Avatar image.*539bf688/);
    failAvatar = false;
    await key('Generate Avatar').click();
    await idle();
    assert.equal(calls.at(-1).body.optionalUserDirection, 'Warm workshop lighting, violet apron');
    await page.waitForFunction(() => document.querySelector('[data-avatar-result="draft"] img')?.naturalWidth > 0);
    assert.equal(await state('brand_avatar'), 'draft');
    assert.equal(canonical().brandDNA.avatar, undefined);
    await shot('08-brand-avatar-draft');
    const external = await r.request('GET', '/api/brands/'+B);
    const { command } = require('../brand-write-contract');
    const changed = await r.request('PUT', '/api/brands/'+B, command(external.body, { name: external.body.name, brand_core: { ...canonical(), valueProposition: 'Extend the useful life of workshop tools.' } }, W));
    assert.equal(changed.statusCode, 200);
    await key('Save Avatar').click();
    await page.waitForFunction(() => !brandProfileController.busy() || document.querySelector('.brand-suggestion-dialog[open]'));
    if (await page.locator('.brand-suggestion-dialog[open]').count()) await page.locator('.brand-suggestion-dialog[open] .fk-btn-primary').click();
    await idle();
    assert.equal(await state('brand_avatar'), 'attention');
    assert.equal(canonical().brandDNA.avatar, undefined);
    await key('Reload latest Brand').click();
    await idle();
    assert(await page.locator('[data-avatar-result="draft"] img').isVisible());
    assert(await key('Save Avatar').isDisabled());
    await key('Regenerate Avatar').click();
    await idle();
    await key('Save Avatar').click();
    await page.waitForFunction(() => !brandProfileController.busy() || document.querySelector('.brand-suggestion-dialog[open]'));
    if (await page.locator('.brand-suggestion-dialog[open]').count()) await page.locator('.brand-suggestion-dialog[open] .fk-btn-primary').click();
    await idle();
    assert.equal(profileWrites().at(-1).body.operation, 'accept_avatar');
    assert.equal(canonical().brandDNA.avatar.userApproved, true);
    assert.equal(await state('brand_avatar'), 'approved');
    await page.waitForFunction(() => document.querySelector('[data-avatar-result="approved"] img')?.naturalWidth > 0);
    await shot('09-brand-avatar-approved');
    const approvedAvatar = clone(canonical().brandDNA.avatar);
    await chapter('brand_dna');
    await key('Generate Brand DNA').click();
    await key('Continue anyway').click();
    await idle();
    await key('Save Brand DNA').click();
    await page.waitForFunction(() => !brandProfileController.busy() || document.querySelector('.brand-suggestion-dialog[open]'));
    if (await page.locator('.brand-suggestion-dialog[open]').count()) await page.locator('.brand-suggestion-dialog[open] .fk-btn-primary').click();
    await idle();
    assert.deepEqual(canonical().brandDNA.avatar, approvedAvatar);

    failImage = true;
    canonical().brandDNA.avatar.imageUrl = recoveryUrl;
    r.db.brands[0].revision++;
    await open(f, 'en', { id: B, workspace_id: W, section: 'Brand Avatar', brainProposal: true });
    assert.equal(await page.locator('[data-section-title]').textContent(), 'Brand Avatar');
    await activateLegacyBuilder(page);
    await chapter('brand_avatar');
    const retry = key('retry-journey-avatar-saved');
    await retry.waitFor();
    assert.equal(await state('brand_avatar'), 'attention');
    failImage = false;
    await retry.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-avatar-result="approved"] img')?.naturalWidth > 0);
    assert.equal(await state('brand_avatar'), 'approved');
    assert.equal(canonical().brandDNA.avatar.imageUrl, recoveryUrl);
    await chapter('review');
    await page.waitForFunction(() => document.querySelector('[data-review-chapter="brand_avatar"] img')?.naturalWidth > 0);
    assert.match(await page.locator('[data-review-chapter="brand_dna"]').innerText(), /Approved.*Sage/s);
    await shot('10-journey-review');
    await page.reload();
    await page.waitForFunction(() => state.workspaceCatalog.status === 'ready');
    await open(f, 'en', { id: B, workspace_id: W });
    await chapter('brand_avatar');
    assert.equal(await page.locator('[data-avatar-result="approved"] img').getAttribute('src'), recoveryUrl);
    assert.equal(await page.locator('[data-avatar-result="draft"]').count(), 0);
    await chapter('brand_identity');
    assert.equal(await page.locator('.profile-color-swatches li > span').count(), 3);
    assert.equal(await page.locator('[data-brand-visual="logo"] img').getAttribute('src'), `/api/brands/${B}/logo?revision=1`);
    await open(f, 'en', { id: Y, workspace_id: W });
    await chapter('brand_identity');
    assert.equal(await page.locator('.profile-color-swatches li > span').count(), 0);
    assert.equal(await page.locator('[data-brand-visual="logo"] img').count(), 0);
    assert.equal(await state('brand_avatar'), 'avatarBlocked');
    await open(f, 'de', { id: B, workspace_id: W });
    await page.setViewportSize({ width: 375, height: 1000 });
    await chapter('brand_avatar');
    assert.equal(await page.locator('[data-section-title]').textContent(), 'Lerne deine Marke kennen ✨');
    const beforeReplacement = clone(canonical().brandDNA.avatar);
    const writesBeforeReplacement = profileWrites().length;
    await key('Avatar direction').fill('Warm replacement direction');
    await key('Regenerate Avatar').press('Enter');
    await idle();
    assert.equal(await page.locator('[data-avatar-result="draft"] img').getAttribute('src'), avatarUrl);
    failAvatar = true;
    await key('Regenerate Avatar').press('Enter');
    await idle();
    assert.match(await page.locator('.profile-avatar-feedback').textContent(), /Das Avatar-Bild konnte nicht gespeichert werden.*Referenz/);
    assert.equal(await key('Avatar direction').inputValue(), 'Warm replacement direction');
    assert.equal(await page.locator('[data-avatar-result="approved"] img').getAttribute('src'), recoveryUrl);
    assert.equal(await page.locator('[data-avatar-result="draft"] img').getAttribute('src'), avatarUrl);
    assert.deepEqual(canonical().brandDNA.avatar, beforeReplacement);
    assert.equal(profileWrites().length, writesBeforeReplacement);
    failAvatar = false;
    await key('Regenerate Avatar').press('Enter');
    await idle();
    assert.equal(calls.at(-1).body.optionalUserDirection, 'Warm replacement direction');
    assert.equal(await page.locator('.profile-avatar-feedback').textContent(), '');
    assert.equal(profileWrites().length, writesBeforeReplacement);
    await shot('11-german-mobile', '.profile-builder-nav');
    for (const width of [1440, 768, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const id of chapters) {
        await chapter(id);
        for (const selector of ['.guided-brand-profile', '.profile-section', '.profile-builder-nav']) {
          assert(await page.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${selector} ${id} at ${width}px`);
        }
      }
    }
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await chapter('brand_avatar');
    assert.equal(await key('builder-brand_avatar').evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
    await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await chapter('brand_dna');
    await shot('12-dark-mode', '.profile-builder-nav');
    assert.deepEqual(calls.map(call => call.kind), ['dna', 'dna', 'avatar', 'avatar', 'avatar', 'dna', 'avatar', 'avatar', 'avatar'], 'Every personality inference request came from an explicit action');
    assert.deepEqual(r.db.boards, snapshot);
    assert.deepEqual(f.errors, []);
  } finally {
    f.writes.length = 0;
    await f.close();
  }
}

async function runLegacyBoardAvatar(browser) {
  const saved = 'https://localhost/saved-avatar.png';
  const draft = 'https://localhost/draft-avatar.png';
  const f = await homeFixture(browser)({ empty: true, prepare: runtime => {
    runtime.db.boards[0].brand_core_snapshot.brandDNA = { userApproved: true, primaryArchetype: 'Creator', secondaryArchetype: 'Sage',
      avatar: { imageUrl: saved, userApproved: true } };
  } });
  const { page } = f;
  let failGeneration = false;
  let approvalResponse = 'failed';
  const directions = [];
  const writes = [];
  for (const url of [saved, draft]) await page.route(url, route => route.fulfill({
    contentType: 'image/png', path: path.join(__dirname, 'fixtures/brand-avatar-original.png')
  }));
  await page.route('**/api/generate-brand-avatar', async route => {
    directions.push(route.request().postDataJSON().optionalUserDirection);
    await route.fulfill(failGeneration
      ? { status: 502, json: { code: 'AVATAR_PERSISTENCE_FAILED' } }
      : { status: 200, json: { imageUrl: draft, prompt: 'Draft direction' } });
  });
  await page.route('**/api/boards/'+D, async route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const snapshot = route.request().postDataJSON().brand_core_snapshot;
    writes.push(snapshot);
    if (approvalResponse === 'failed') return route.fulfill({ status: 500, json: { error: 'Fixture declined save' } });
    const readback = approvalResponse === 'mismatched' ? f.r.db.boards[0].brand_core_snapshot : snapshot;
    return route.fulfill({ status: 200, json: { id: D, updated_at: new Date().toISOString(), brand_core_snapshot: readback,
      access: { role: 'owner', canEdit: true, canView: true, canViewBoardBrandCore: true } } });
  });
  try {
    await page.evaluate(() => setActiveView('brand-core'));
    const controls = page.locator('.brand-dna-avatar-section');
    await controls.waitFor();
    const currentAvatar = () => page.evaluate(() => state.brandCore.brandDNA.avatar.imageUrl);
    const images = () => controls.locator('img').evaluateAll(elements => elements.map(image => image.getAttribute('src')));
    assert.deepEqual(await images(), [saved]);
    await page.evaluate(() => generateBrandAvatar('Warm studio light'));
    assert.equal(await currentAvatar(), saved);
    assert.deepEqual(await images(), [saved, draft]);
    assert.ok(await controls.locator('figure img').evaluate(image => image.getBoundingClientRect().width <= 132));
    assert.equal(writes.length, 0);

    failGeneration = true;
    await controls.locator('#brand-avatar-generate').press('Enter');
    await page.waitForFunction(() => !state.brandAvatarLoading);
    assert.match(await controls.locator('[role=status]').innerText(), /could not save the Avatar image/);
    assert.deepEqual(directions, ['Warm studio light', 'Warm studio light']);
    assert.deepEqual(await images(), [saved, draft]);

    for (const result of ['failed', 'mismatched', 'confirmed']) {
      approvalResponse = result;
      await controls.locator('#brand-avatar-accept').press('Enter');
      await page.waitForFunction(() => !state.brandFoundationTransitionInFlight);
      assert.equal(await currentAvatar(), result === 'confirmed' ? draft : saved);
      if (result !== 'confirmed') {
        assert.match(await controls.locator('[role=status]').innerText(), /draft is retained/);
        assert.deepEqual(await images(), [saved, draft]);
      }
    }
    assert.equal(writes.length, 3);
    assert.ok(writes.every(snapshot => snapshot.brandDNA.avatar.userApproved === true && snapshot.brandDNA.avatar.imageUrl === draft));
    assert.equal(await page.evaluate(() => state.brandAvatarDraft), null);
    assert.equal(f.r.db.brands[0].brand_core.brandDNA?.avatar, undefined);
  } finally { await f.close(); }
}

async function runNativeZoom() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bw47-2-zoom-'));
  let context, f;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
      viewport: null, args: ['--no-sandbox', '--window-size=1440,1100']
    });
    const settings = await context.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    f = await homeFixture({ newPage: () => context.newPage() })({ empty: true, prepare: r => prepare(r, true) });
    await open(f, 'en');
    const geometry = await f.page.evaluate(() => ({ css: innerWidth, native: outerWidth, dpr: devicePixelRatio }));
    assert.equal(geometry.dpr, 2);
    assert(Math.abs(geometry.css * 2 - geometry.native) <= 2);
    const next = f.page.locator('[data-profile-key="builder-continue"]');
    await next.focus();
    await f.page.keyboard.press('Enter');
    for (const selector of ['.guided-brand-profile', '.profile-section', '.profile-builder-nav']) {
      assert(await f.page.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1), selector+' at 200%');
    }
    await f.page.locator('[data-builder-field="brandCore"] [data-disclosure="builder-edit:brandCore"] > summary').focus();
    await f.page.keyboard.press('Enter');
    assert(await f.page.locator('[data-profile-key="Brand description"]').isVisible());
    for (const chapter of ['brand_identity', 'brand_dna', 'brand_avatar', 'review']) {
      await f.page.locator(`[data-profile-key="builder-${chapter}"]`).press('Enter');
      for (const selector of ['.guided-brand-profile', '.profile-section', '.profile-builder-nav']) {
        assert(await f.page.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${selector} ${chapter} at 200%`);
      }
    }
  } finally {
    if (f) await f.close();
    if (context) await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  fs.mkdirSync(journeyOutput, { recursive: true });
  fs.mkdirSync(personalityOutput, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const language of ['en', 'de']) await runJourney(browser, language);
    await runViewer(browser);
    await runPersonalityJourney(browser);
    await runLegacyBoardAvatar(browser);
  } finally {
    await browser.close();
  }
  await runNativeZoom();
  console.log('BW-47.2–47.4 browser PASS: eight chapters, shared progress, visual assets, DNA and Avatar, protected reviews, read-only access, reload, snapshot isolation and responsive keyboard flow.');
})().catch(error => { console.error(error); process.exitCode = 1; });

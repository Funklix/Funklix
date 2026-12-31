'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const openFixture = require('./fixtures/home-browser');

const output = 'work/bw52-1';
const launchOptions = { executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] };
const avatar = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#5041a8"/><circle cx="32" cy="24" r="13" fill="#eac3a2"/><path d="M11 64v-7a21 21 0 0142 0v7" fill="#d2c8fa"/></svg>');

async function openAdvisor(browser, options = {}) {
  const fixture = await openFixture(browser)(options);
  await fixture.page.evaluate(avatarUrl => {
    setSidebarCollapsed(true);
    setAppMode('canvas');
    setActiveView('ai_brain');
    state.brandCore = { ...state.brandCore, brandName: 'Northstar Studio', brandDNA: { userApproved: true, avatar: { userApproved: true, imageUrl: avatarUrl } } };
    refreshLastSavedSnapshot();
    renderAiBrain();
  }, avatar);
  return fixture;
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function measure(page) {
  await settle(page);
  return page.evaluate(() => {
    const rect = selector => {
      const { x, y, width, height, bottom } = document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height, bottom };
    };
    return {
      viewport: { width: innerWidth, height: innerHeight, visualHeight: visualViewport.height, outerWidth, dpr: devicePixelRatio },
      workspace: rect('.ai-brain-conversation'), transcript: rect('#ai-brain-transcript'),
      header: rect('.ai-brain-header'), composer: rect('#ai-brain-form'),
      send: rect('#ai-brain-form [type=submit]')
    };
  });
}

async function checkGeometry(page, geometry, majority = true) {
  const { viewport, workspace, transcript, composer, send } = geometry;
  assert(transcript.width >= workspace.width - 1, JSON.stringify(geometry));
  if (majority) assert(transcript.height > workspace.height / 2, JSON.stringify(geometry));
  assert(transcript.bottom <= composer.y + 1, 'Composer stays below the transcript');
  assert(send.bottom <= viewport.visualHeight + 1, 'Send stays in the visible viewport');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert(await page.locator('#ai-brain-form [type=submit]').evaluate(button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }), 'Send stays clear of workspace navigation');
}

async function nativeZoom() {
  const profile = fs.mkdtempSync(output + '/zoom-');
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      ...launchOptions, viewport: null, args: [...launchOptions.args, '--window-size=1440,1200']
    });
    const settings = await context.newPage();
    await settings.goto('chrome://settings/appearance');
    await settings.evaluate(() => chrome.settingsPrivate.setDefaultZoom(2));
    await settings.close();
    const fixture = await openAdvisor({ newPage: () => context.newPage() });
    const page = fixture.page;
    await page.route('**/api/ai-brain/advice', route => reply(route));
    await page.locator('#ai-brain-question').fill('Review the workshop invitation');
    await page.locator('#ai-brain-form [type=submit]').click();
    await page.locator('.ai-brain-formatted-answer').waitFor();
    const geometry = await measure(page);
    assert.equal(geometry.viewport.dpr, 2);
    assert.equal(geometry.viewport.width * 2, geometry.viewport.outerWidth);
    await checkGeometry(page, geometry);
    // Capture the compositor surface. A CSS-pixel screenshot clip at native
    // browser zoom would crop the right and bottom of the physical viewport.
    const cdp = await context.newCDPSession(page);
    const screenshot = await cdp.send('Page.captureScreenshot', { captureBeyondViewport: false });
    await cdp.detach();
    const png = Buffer.from(screenshot.data, 'base64');
    assert.equal(png.readUInt32BE(16), geometry.viewport.outerWidth, 'Capture spans the native viewport');
    assert(png.readUInt32BE(20) >= Math.floor(geometry.viewport.visualHeight * 2) - 1);
    fs.writeFileSync(output + '/12-native-200-percent.png', png);
    await fixture.close();
    return geometry;
  } finally {
    await context?.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

function reply(route, long = false) {
  const { response_language: language } = route.request().postDataJSON();
  const passage = 'Invite a small group to the first workshop. Tell them what they will make, how long it takes, and what they can take home.';
  const recommendation = '## Make the invitation specific\n\n' + passage + '\n\n- Name the audience.\n- Give them **one clear next step**.';
  const answer = language === 'de' ? '## Die Einladung konkret machen\n\nNenne die Zielgruppe und gib ihr **einen klaren nächsten Schritt**.'
    : long ? recommendation + '\n\n' + [
      'Connect the invitation to the brand', 'Give people a reason to join', 'Set up a small test',
      'Review what worked', 'Decide what to do next'
    ].map(heading => '## ' + heading + '\n\n' + passage + '\n\n1. Write a short invitation.\n2. Ask five people for feedback.').join('\n\n')
    : recommendation;
  return route.fulfill({ json: { answer, nodeReferences: [], context: { response_language: language, canvasNodes: 7 }, disclaimer: 'Qualitative advice.' } });
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch(launchOptions);
  const geometry = {};
  try {
    const f = await openAdvisor(browser);
    const page = f.page;
    const transcript = page.locator('#ai-brain-transcript');
    const question = page.getByRole('textbox', { name: 'Your strategic question' });
    const mode = page.getByRole('combobox', { name: 'Conversation focus' });
    const contextToggle = page.locator('#ai-brain-context-toggle');
    const capture = name => page.screenshot({ path: output + '/' + name + '.png' });
    const requests = [];
    let releaseFirst;
    const firstResponse = new Promise(resolve => { releaseFirst = resolve; });
    await page.route('**/api/ai-brain/advice', async route => {
      requests.push(route.request().postDataJSON());
      if (requests.length === 1) {
        await firstResponse;
        return route.fulfill({ status: 503, json: { code: 'generic' } });
      }
      return reply(route, requests.length === 4);
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('.ai-brain-empty h4').textContent(), 'What shall we work on?');
    assert.equal(await page.locator('.ai-brain-advisor-avatar img').count(), 1);
    assert.equal(await page.locator('.ai-brain-header img').getAttribute('src'), avatar);
    assert.equal(await page.locator('.ai-brain-empty').evaluate(n => getComputedStyle(n).animationName), 'none');
    geometry.emptyDesktop = await measure(page);
    await checkGeometry(page, geometry.emptyDesktop);
    await capture('01-empty-desktop');

    await page.evaluate(() => { state.isDirty = true; renderAiBrain(); });
    assert.match(await page.locator('.ai-brain-warnings').textContent(), /Includes unsaved Canvas changes/);
    await contextToggle.focus();
    await page.keyboard.press('Enter');
    assert(await contextToggle.evaluate(node => getComputedStyle(node).outlineStyle !== 'none'));
    await page.evaluate(() => renderAiBrain());
    assert(await contextToggle.evaluate(node => node === document.activeElement && node.parentElement.open));
    assert.match(await page.getByRole('region', { name: 'Advice context' }).textContent(), /Northstar Studio[\s\S]*Autumn Launch[\s\S]*approved Learnings/);
    await capture('04-context');
    await page.keyboard.press('Space');
    assert(!await page.locator('#ai-brain-context').isVisible());
    await page.evaluate(() => { state.isDirty = false; renderAiBrain(); });
    const domainBefore = await page.evaluate(() => JSON.stringify([state.nodes, state.edges, state.brandCore, state.isDirty]));

    await mode.focus();
    await mode.selectOption('review_strategy');
    await capture('05-focus-selector');
    await page.getByRole('button', { name: 'Review my campaign priorities' }).click();
    assert.equal(await question.inputValue(), 'Review my campaign priorities');
    await question.press('End');
    await question.press('Enter');
    await question.pressSequentially('Focus on the invitation.');
    assert.equal(await question.inputValue(), 'Review my campaign priorities\nFocus on the invitation.');
    assert.equal(requests.length, 0, 'Enter inserts a newline, suggestions only insert text');
    await question.press('Control+Enter');
    await page.locator('.ai-brain-message.is-loading').waitFor();
    assert.equal(await transcript.getAttribute('aria-busy'), 'true');
    assert(await page.locator('#ai-brain-form [type=submit]').isDisabled());
    await capture('06-loading');
    releaseFirst();
    await page.getByRole('button', { name: 'Retry' }).waitFor();
    await capture('07-error-retry');
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.locator('.ai-brain-formatted-answer').waitFor();
    assert.equal(requests[0].advice_mode, 'review_strategy');
    assert.equal(requests[0].question, requests[1].question);
    assert.equal(await page.locator('.ai-brain-empty').count(), 0);

    const ask = async text => {
      await page.locator('#ai-brain-question').fill(text);
      await page.locator('#ai-brain-form [type=submit]').click();
      await page.waitForFunction(() => state.aiBrain.status === 'success');
    };
    await ask('Help me make that first step stronger.');
    assert.equal(requests[2].conversation_history.length, 1);
    await capture('02-active-desktop');
    await ask('Walk me through a detailed plan.');
    const answer = page.locator('.ai-brain-formatted-answer').last();
    assert.equal(await answer.locator('h4').count(), 6);
    assert.equal(await answer.locator('ol').count(), 5);
    assert.equal(await answer.locator('strong').textContent(), 'one clear next step');
    assert.equal(await page.locator('.ai-brain-message.is-advisor img').last().getAttribute('src'), avatar);
    await capture('03-long-answer');

    await transcript.evaluate(node => { node.scrollTop = 90; node.dispatchEvent(new Event('scroll')); });
    await question.fill('A new draft');
    await question.evaluate(node => node.setSelectionRange(2, 6, 'backward'));
    const readingTop = await transcript.evaluate(node => node.scrollTop);
    await page.evaluate(() => renderAiBrain());
    assert.equal(await transcript.evaluate(node => node.scrollTop), readingTop);
    assert.deepEqual(await question.evaluate(node => [node.value, node.selectionStart, node.selectionEnd, node.selectionDirection]),
      ['A new draft', 2, 6, 'backward']);
    await page.getByRole('button', { name: 'Jump to latest' }).press('Enter');
    assert(await transcript.evaluate(node => node === document.activeElement && node.scrollHeight - node.clientHeight - node.scrollTop < 4));

    for (const [width, height] of [[1440, 900], [1366, 768], [768, 1024], [375, 812], [320, 740]]) {
      await page.setViewportSize({ width, height });
      geometry[width + 'x' + height] = await measure(page);
      await checkGeometry(page, geometry[width + 'x' + height]);
      if (width === 375) await capture('09-mobile');
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await question.focus();
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 520 });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    geometry.mobileKeyboard = await measure(page);
    await checkGeometry(page, geometry.mobileKeyboard, false);
    await capture('10-mobile-keyboard-viewport');
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => { state.uiLanguage = window.FunklixLanguage.setUiLanguage('de'); refreshInterfaceLanguage(); });
    assert.equal(await page.locator('.ai-brain-header h3').textContent(), 'Markenberatung');
    await ask('Wie können wir unsere Einladung verbessern?');
    assert.equal(requests.at(-1).response_language, 'de');
    assert.equal(await page.locator('.ai-brain-formatted-answer h4').last().textContent(), 'Die Einladung konkret machen');
    await capture('08-german-desktop');
    await page.evaluate(() => window.FunklixTheme.setPreference('dark'));
    await capture('11-dark-mode');
    assert.equal(await page.evaluate(() => JSON.stringify([state.nodes, state.edges, state.brandCore, state.isDirty])), domainBefore);

    await page.evaluate(() => {
      state.brandCore.brandDNA.avatar.userApproved = false;
      renderAiBrain();
    });
    assert.equal(await page.locator('.ai-brain-header img').count(), 0);
    assert.equal(await page.locator('.ai-brain-header .ai-brain-advisor-avatar').textContent(), '✦');
    await f.close();

    const viewer = await openFixture(browser)({ viewer: true, empty: true });
    await viewer.page.evaluate(() => { setAppMode('canvas'); setActiveView('ai_brain'); });
    assert(await viewer.page.locator('.ai-brain-unavailable').isVisible());
    assert.equal(await viewer.page.locator('#ai-brain-form').count(), 0);
    await viewer.close();
  } finally {
    await browser.close();
  }
  geometry.nativeZoom = await nativeZoom();
  fs.writeFileSync(output + '/geometry.json', JSON.stringify(geometry, null, 2) + '\n');
  console.log('PASS BW-52.1 real app, transcript majority, keyboard and native zoom. Evidence: ' + output);
})().catch(error => { console.error(error); process.exitCode = 1; });

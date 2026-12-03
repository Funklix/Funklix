'use strict';

const path = require('node:path');
const { chromium } = require('playwright-core');

async function measure(browser, root, variant) {
  const fixture = require(path.join(root, 'scripts/fixtures/home-browser'));
  const f = await fixture(browser)();
  const p = f.page;
  try {
    await p.waitForFunction(() => document.querySelector('[data-home-module=brand] dl'));
    await p.locator('[data-avatar-state=ready]').waitFor();
    for (const [width, height, theme, language, collapsed] of [
      [1600, 900, 'light', 'en', true], [1440, 900, 'dark', 'de', false]
    ]) {
      await p.setViewportSize({ width, height });
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.evaluate(({ theme, language, collapsed }) => {
        FunklixTheme.setPreference(theme);
        setSidebarCollapsed(collapsed);
        state.uiLanguage = FunklixLanguage.setUiLanguage(language);
        refreshDashboardIfVisible();
      }, { theme, language, collapsed });
      await p.locator('.home-hero').evaluate(node => node.scrollIntoView({ block: 'start' }));
      const bounds = await p.evaluate(() => {
        const rect = selector => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const { y, height, bottom } = element.getBoundingClientRect();
          return { y, height, bottom };
        };
        return {
          hero: rect('.home-hero'), creation: rect('.home-creation-entry'), living: rect('.home-living'),
          avatar: rect('.home-avatar-stage'), continue: rect('.home-living-continue'), quick: rect('.home-quick-actions'),
          work: rect('.home-living-work'), scrollHeight: document.querySelector('#dashboard-view').scrollHeight,
          scrollWidth: document.documentElement.scrollWidth
        };
      });
      console.log('::notice title=BW-49.4 R1 ' + variant + ' ' + width + ' ' + language + '::'
        + JSON.stringify({ browser: browser.version(), width, height, theme, language, collapsed, bounds }));
    }
    await f.close();
  } catch (error) {
    await p.close();
    throw error;
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    await measure(browser, process.argv[2], 'main');
    await measure(browser, process.argv[3], 'before');
    await measure(browser, process.cwd(), 'fix');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

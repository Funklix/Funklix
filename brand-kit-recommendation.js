(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./brand-kit-contract'));
  else root.FunklixBrandKitRecommendation = factory(root.FunklixBrandKitContract);
})(globalThis, function (kit) {
  'use strict';
  const historical = 'Previously reviewed website evidence';
  const minimumContrast = 4.5;
  const colorRoles = ['background', 'text', 'primary', 'accent', 'secondary', 'additional'];
  const score = item => Number.isFinite(item.score) ? Math.min(20, Math.max(0, item.score)) : 5;
  const same = (left, right) => left < right ? -1 : left > right ? 1 : 0;
  const channels = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  const chroma = hex => Math.max(...channels(hex)) - Math.min(...channels(hex));
  const distance = (a, b) => Math.hypot(...channels(a).map((value, i) => value - channels(b)[i]));
  const coreKit = core => kit.valid(core?.[kit.KEY]) ? core[kit.KEY] : kit.empty();

  function dnaPreferences(dna) {
    if (dna?.userApproved !== true) return '';
    const values = [dna.recommendedVisualDirection, ...(Array.isArray(dna.signals?.visualSignals)
      ? dna.signals.visualSignals.slice(0, 8) : [dna.signals?.visualSignals])];
    return values.filter(value => typeof value === 'string')
      .flatMap(value => value.slice(0, 400).toLowerCase().split(/[;.!?\n]/))
      .filter(value => !/\b(?:avoid|not|never|exclude|kein\w*|nicht|vermeide\w*)\b/.test(value))
      .join(' ');
  }

  function order(items, rating, preferred, key) {
    return items.slice().sort((a, b) => rating(b) - rating(a) || Number(preferred(b)) - Number(preferred(a))
      || same(key(a), key(b)) || same(a.source.url, b.source.url) || same(a.source.evidence, b.source.evidence));
  }

  function recommend(discovery, core = {}) {
    const saved = coreKit(core);
    const direction = dnaPreferences(core.brandDNA);
    const prefersColor = item => direction.match(/#[0-9a-f]{6}\b/g)?.includes(item.hex.toLowerCase()) ?? false;
    const words = value => ' ' + value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
    const visualWords = words(direction);
    const prefersFont = item => visualWords.includes(words(item.family));
    const colors = (discovery.colors || []).slice(0, 10).filter(item => kit.discoveryColor(item)
      && !item.hexWithAlpha && !item.clipped && item.source.evidence !== historical);
    const fonts = (discovery.fonts || []).slice(0, 10).filter(item => kit.discoveryFont(item)
      && item.status !== 'system' && item.source.evidence !== historical);
    const palette = [];
    let dnaUsed = false;
    const isSavedColor = item => saved.palette.some(color => color.hex === item.hex);
    const colorScore = item => score(item) + (item.usage === 'root' ? 6 : item.usage === 'page' ? 2 : 0)
      + Number(isSavedColor(item)) * 0.5;
    const orderedColors = order(colors, colorScore, prefersColor, item => item.hex);
    const distinct = item => !palette.some(entry => entry.value.hex === item.hex);
    const compatible = item => !palette.some(entry => ['primary', 'accent', 'secondary'].includes(entry.value.role)
      && distance(entry.value.hex, item.hex) < 40);
    const takeColor = (pool, role, reason) => {
      const first = pool[0];
      if (!first) return;
      dnaUsed ||= prefersColor(first) && pool.some(item => item.hex !== first.hex && !prefersColor(item)
        && colorScore(item) === colorScore(first));
      palette.push({ value: { hex: first.hex, label: '', role, source: first.source }, observed: first, reason });
    };
    const screenColor = role => orderedColors.filter(item => item.role === role
      && (['root', 'page'].includes(item.usage) || /--/.test(item.source.evidence) || score(item) >= 5));
    const backgrounds = screenColor('background');
    const texts = screenColor('text');
    takeColor(backgrounds, 'background', 'Observed in website backgrounds.');
    const background = saved.palette.find(color => color.role === 'background')?.hex || palette[0]?.value.hex;
    const distinctTexts = texts.filter(distinct);
    const readable = background && distinctTexts.find(item => kit.contrast(background, item.hex) >= minimumContrast);
    const text = readable || distinctTexts[0];
    const alternative = !!readable && readable !== distinctTexts[0];
    takeColor(text ? [text, ...distinctTexts.filter(item => item !== text)] : [], 'text',
      alternative ? 'An observed text color with stronger contrast.' : 'Observed in website text.');
    for (const role of colorRoles.slice(2)) {
      const pool = orderedColors.filter(item => distinct(item) && compatible(item) && (
        item.role === role && (role === 'additional'
          ? item.source.evidence === 'theme-color' && chroma(item.hex) >= 24
          : score(item) >= 5 && (chroma(item.hex) >= 24 || /--|cta/i.test(item.source.evidence) || item.usage === 'cta'))
      ));
      const reason = pool[0]?.usage === 'cta' ? 'Observed in a website call to action.'
        : role === 'additional' ? 'Declared as the website theme color.' : 'Supported by website color declarations.';
      takeColor(pool, role, reason);
    }

    const fontChoices = [];
    for (const role of ['heading', 'body']) {
      const fitting = fonts.filter(item => item.role === role && item.source.evidence !== '@font-face'
        && (item.usage === 'page' || item.usage === 'heading' || score(item) >= 6 || (item.status === 'supported' && score(item) >= 4)));
      const resolve = item => {
        const exact = kit.fontMatch(item.family);
        const alias = !exact && / Variable$/i.test(item.family) && kit.fontMatch(item.family.replace(/ Variable$/i, ''));
        const fallback = !exact && !alias && kit.fontMatch(item.fallback || '');
        const category = { 'sans-serif': 'inter', 'serif': 'lora', 'monospace': 'ibm-plex-mono' }[item.fallback];
        const available = exact || alias || fallback || (category && kit.font(category));
        return available && { available, kind: exact ? 'exact' : alias ? 'alias' : fallback ? 'stack' : 'generic' };
      };
      const usable = fitting.filter(resolve);
      const rating = item => score(item) + (role === 'heading' ? item.usage === 'heading' : item.usage === 'page' ? 2 : 0)
        + ({ exact: 3, alias: 2, stack: 1, generic: 0 })[resolve(item).kind]
        + Number(saved.fonts.some(font => font.role === role && font.id === resolve(item).available.id)) * 0.5;
      const ordered = order(usable, rating, prefersFont, item => item.family.toLowerCase());
      const observed = ordered[0];
      if (!observed) continue;
      dnaUsed ||= prefersFont(observed) && ordered.some(item => item.family !== observed.family
        && rating(item) === rating(observed) && !prefersFont(item));
      const { available, kind } = resolve(observed);
      const intended = observed.weight || (role === 'heading' ? 600 : 400);
      const weight = available.weights.reduce((closest, value) =>
        Math.abs(value - intended) < Math.abs(closest - intended) ? value : closest);
      const reason = {
        exact: observed.usage === 'heading' ? 'Declared for website headings.'
          : observed.usage === 'page' ? 'Declared for website text.' : 'Suggested by website font declarations.',
        alias: 'A bundled edition of the declared font family.',
        stack: 'A bundled fallback declared in the website font stack.',
        generic: 'A bundled alternative from the declared font category.'
      }[kind];
      fontChoices.push({ value: { id: available.id, role, weight, source: kind === 'exact' ? observed.source
        : { url: observed.source.url, evidence: ('Bundled alternative to ' + observed.family).slice(0, 100) } },
        observed, reason, kind, weightAdjusted: !!observed.weight && weight !== observed.weight });
    }
    const unsupported = [...new Map(fonts.filter(item => item.status !== 'supported')
      .map(item => [item.family.toLowerCase(), item])).values()];
    return { palette, fonts: fontChoices, unsupported, dnaUsed, textCandidates: texts };
  }

  function plan(recommendation, draft, saved, replacements = new Set()) {
    const next = { ...draft, palette: draft.palette.slice(), fonts: draft.fonts.slice() };
    const decisions = [];
    for (const section of ['palette', 'fonts']) {
      for (const entry of recommendation[section]) {
        const { value } = entry;
        const isColor = section === 'palette';
        const list = next[section];
        const equal = item => isColor ? kit.hex(item.hex) === value.hex
          : item.role === value.role && item.id === value.id && item.weight === value.weight;
        const match = list.find(equal);
        const confirmedMatch = saved[section].find(equal);
        const roleMatches = item => value.role !== 'additional' && item.role === value.role;
        const occupied = list.filter(roleMatches);
        const confirmed = saved[section].filter(roleMatches);
        const current = occupied[0] || confirmed[0];
        const key = value.role;
        const choice = JSON.stringify([section, current, value]);
        let action = 'keep';
        if (match || confirmedMatch) action = 'match';
        else if (current && occupied.length === 1 && confirmed.length <= 1) {
          action = replacements.has(choice) ? 'replace' : 'choice';
          if (action === 'replace') list[list.indexOf(occupied[0])] = value;
        } else if (!current && (!isColor || list.length < kit.MAX_COLORS)) {
          action = 'add';
          list.push(value);
        }
        decisions.push({ ...entry, section, key, choice, action, current, match, confirmedMatch });
      }
    }
    const role = name => kit.hex(next.palette.find(color => color.role === name)?.hex);
    const background = role('background'), text = role('text');
    const contrast = kit.contrast(background, text);
    const alternatives = contrast !== null && contrast < minimumContrast
      ? recommendation.textCandidates
        .filter(item => item && kit.contrast(background, item.hex) >= minimumContrast) : [];
    return { next, decisions, background, text, contrast, alternative: alternatives[0] || null,
      changed: decisions.some(decision => decision.action === 'replace' || decision.action === 'add') };
  }

  function conflicts(staged, brand, draft, equal) {
    if (!staged || !draft) return [];
    const saved = coreKit(brand.brand_core);
    const website = brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || brand.domain || '';
    return Object.keys(staged.base).filter(section => !equal(saved[section], draft[section])
      && !equal(staged.base[section], draft[section])
      && (website !== staged.website || !equal(saved[section], staged.base[section])));
  }

  return { recommend, plan, conflicts, coreKit, minimumContrast };
});

'use strict';

const parse = require('postcss-safe-parser');
const values = require('postcss-value-parser');
const { parse: parseColor, converter } = require('culori');
const kit = require('../brand-kit-contract');

const MAX_CSS = 256 * 1024;
const TOTAL_CSS = 768 * 1024;
const MAX_DECLARATIONS = 12000;
const MAX_NODES = 32000;
const MAX_NESTING = 48;
const rgb = converter('rgb');
const generic = /^(?:inherit|initial|unset|revert(?:-layer)?|default)$/i;
const system = /^(?:sans-serif|serif|monospace|system-ui|cursive|fantasy|math|fangsong|emoji|ui-[\w-]+|-apple-system|BlinkMacSystemFont|Segoe UI)$/i;
const known = /^(?:Arial|Helvetica(?: Neue)?|Georgia|Verdana|Times New Roman|Roboto|Open Sans|Montserrat|Poppins|DM Sans|Lato|Manrope|Playfair Display)$/i;
const swatchNames = /^(?:black|white|transparent)$/i;
const colorFunctions = /^(?:rgba?|hsla?|oklch)\(/i;
const custom = /^--[\w-]+$/;
const brandedColor = /(?:^|[-_])(?:color|brand|primary|accent|secondary|bg|background|foreground|text)(?:[-_]|$)/i;
const typography = /(?:^|[-_])(?:font|typeface|family)(?:[-_]|$)/i;
const fontMetric = /(?:^|[-_])(?:weight|size|style|stretch|variation|feature|spacing|leading|line-height)(?:[-_]|$)/i;
const socialToken = /(?:^|[-_])(?:facebook|instagram|tiktok|youtube|linkedin|twitter|whatsapp|pinterest|reddit|discord|snapchat|mastodon|bluesky|threads)(?:[-_]|$)/i;
const colorVariant = /(?:^|[-_])(?:faint|soft|wash|border|hover|active|muted|subtle)(?:[-_]|$)/i;
const channel = value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, '0').toUpperCase();

function colorValue(value) {
  if (!/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)
    && !colorFunctions.test(value) && !swatchNames.test(value)) return null;
  const parsed = rgb(parseColor(value));
  if (!parsed || ![parsed.r, parsed.g, parsed.b, parsed.alpha ?? 1].every(Number.isFinite)) return null;
  const alpha = parseInt(channel(parsed.alpha ?? 1), 16);
  if (!alpha) return null;
  const hex = '#' + [parsed.r, parsed.g, parsed.b].map(channel).join('');
  const clipped = [parsed.r, parsed.g, parsed.b].some(value => value < -0.00001 || value > 1.00001);
  return { hex, ...(alpha < 255 ? { hexWithAlpha: hex + channel(parsed.alpha) } : {}),
    ...(clipped ? { clipped: true } : {}) };
}

function resolveValue(value, definitions, seen = new Set()) {
  if (!value || value.length > 512 || seen.size > 8) return null;
  const tokens = values(value).nodes;
  const expand = nodes => {
    let output = '';
    for (const token of nodes) {
      if (token.unclosed) return null;
      if (token.type !== 'function') output += values.stringify(token);
      else if (token.value.toLowerCase() === 'var') {
        const comma = token.nodes.findIndex(node => node.type === 'div' && node.value === ',');
        const name = values.stringify(comma < 0 ? token.nodes : token.nodes.slice(0, comma)).trim();
        if (!custom.test(name) || seen.has(name)) return null;
        const definition = definitions(name);
        // Ambiguous or cyclic definitions cannot establish a specific value.
        const replacement = definition === undefined
          ? comma < 0 ? null : expand(token.nodes.slice(comma + 1))
          : resolveValue(definition, definitions, new Set([...seen, name]));
        if (replacement === null) return null;
        output += replacement;
      } else {
        const inner = expand(token.nodes);
        if (inner === null) return null;
        output += token.value + '(' + token.before + inner + token.after + ')';
      }
      if (output.length > 512) return null;
    }
    return output;
  };
  return expand(tokens)?.trim() ?? null;
}

function fallbackFamily(value) {
  const tokens = values(value).nodes;
  const comma = tokens.findIndex(token => token.type === 'div' && token.value === ',');
  if (comma < 0) return null;
  let group = [], genericFallback = null;
  for (const token of [...tokens.slice(comma + 1), { type: 'div', value: ',' }]) {
    if (token.type !== 'div' || token.value !== ',') {
      group.push(token);
      continue;
    }
    const family = firstFamily(values.stringify(group));
    group = [];
    if (!family) continue;
    if (kit.fontMatch(family)) return family;
    const generic = family.toLowerCase();
    if (['sans-serif', 'serif', 'monospace'].includes(generic)) genericFallback ||= generic;
  }
  return genericFallback;
}

function firstFamily(value) {
  if (!value) return null;
  const tokens = values(value).nodes;
  const comma = tokens.findIndex(token => token.type === 'div' && token.value === ',');
  const first = (comma < 0 ? tokens : tokens.slice(0, comma)).filter(token => token.type !== 'space');
  const family = first.length === 1 && first[0].type === 'string' && !first[0].unclosed
    ? first[0].value
    : first.every(token => token.type === 'word' && /^(?:-?[\p{L}_]|--)[\p{L}\p{N}_-]*$/u.test(token.value))
      ? first.map(token => token.value).join(' ') : '';
  return /^[\p{L}\p{N}-][\p{L}\p{N} ._-]{0,79}$/u.test(family) && !generic.test(family) ? family : null;
}

// A clipped declaration can still look valid (for example #abc from #abcdef).
// Retain only boundaries outside strings, comments and component values.
function completeCssPrefix(css) {
  let quote = '', depth = 0, end = 0;
  for (let i = 0; i < css.length; i++) {
    const char = css[i];
    if (char === '\\') { i++; continue; }
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      if (close < 0) break;
      i = close + 1;
    } else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    else if (!depth && (char === ';' || char === '}')) end = i + 1;
  }
  return css.slice(0, end);
}

function collect(sources) {
  const declarations = [];
  const global = new Map(), local = new Map();
  let remaining = TOTAL_CSS;
  let parsedSources = 0;
  let visited = 0;
  let bounded = false;
  function setDefinition(map, prop, value) {
    if (!map.has(prop)) map.set(prop, value);
    else if (map.get(prop) !== value) map.set(prop, null);
  }
  for (const { css, url, kind, partial } of sources) {
    if (remaining <= 0 || visited >= MAX_NODES || declarations.length >= MAX_DECLARATIONS) { bounded = true; break; }
    const source = css.slice(0, Math.min(remaining, MAX_CSS));
    bounded ||= source.length < css.length;
    remaining -= source.length;
    const root = parse(partial || source.length < css.length ? completeCssPrefix(source) : source);
    if (root.nodes.length) parsedSources++;
    const frames = [{ nodes: root.nodes, index: 0 }];
    while (frames.length) {
      const frame = frames.at(-1);
      const declaration = frame.nodes[frame.index++];
      if (!declaration) { frames.pop(); continue; }
      if (++visited > MAX_NODES || declarations.length >= MAX_DECLARATIONS) {
        bounded = true;
        break;
      }
      if (declaration.nodes?.length) {
        if (frames.length < MAX_NESTING) frames.push({ nodes: declaration.nodes, index: 0 });
        else bounded = true;
      }
      if (declaration.type !== 'decl') continue;
      const { prop, value, parent } = declaration;
      if (value.length > 512 || !['rule', 'atrule'].includes(parent.type)) continue;
      if (parent.type === 'atrule' && parent.name.toLowerCase() !== 'font-face') continue;
      declarations.push({ prop, value, parent, url, kind });
      if (!custom.test(prop) || parent.type !== 'rule') continue;
      if (!local.has(parent)) local.set(parent, new Map());
      setDefinition(local.get(parent), prop, value);
      if (parent.selector.split(',').some(selector => /^(?::root|html)$/i.test(selector.trim()))) {
        // Conditional definitions can override the root. Resolve them only within their rule.
        let scope = parent.parent;
        while (scope.type === 'atrule' && scope.name.toLowerCase() === 'layer') scope = scope.parent;
        setDefinition(global, prop, scope === root ? value : null);
      }
    }
  }
  return { declarations, global, local, parsedSources, bounded };
}

function add(map, key, item, score) {
  const previous = map.get(key);
  if (!previous) map.set(key, { item, strongest: score, repetition: 0 });
  else {
    previous.repetition = Math.min(6, previous.repetition + 1);
    if (score > previous.strongest) {
      previous.item = item;
      previous.strongest = score;
    }
  }
}

function colorRole(prop, selector) {
  if (/(?:^|-)accent(?:-|$)/.test(prop)) return ['accent', 11];
  if (/(?:^|-)secondary(?:-|$)/.test(prop) && !/foreground|text/.test(prop)) return ['secondary', 10];
  if (/(?:^|-)primary(?:-|$)/.test(prop) && !/foreground|text/.test(prop)) return ['primary', 12];
  const click = /\b(?:button|btn|cta)\b/i.test(selector);
  if (prop === 'background' || /(?:^|-)(?:bg|background)(?:-|$)/.test(prop)) {
    if (click) return /\bprimary\b/i.test(selector) ? ['primary', 10] : ['accent', 8];
    return ['background', /\b(?:body|html|main|nav|header)\b/i.test(selector) ? 5 : 2];
  }
  if (prop === 'color' && /(?:^|[,\s])a(?:\b|:)/i.test(selector)) return ['accent', 6];
  if (prop === 'color' || /foreground|(?:^|-)text(?:-|$)/.test(prop)) return ['text', /\b(?:body|h[1-6]|nav|header)\b/i.test(selector) ? 5 : 2];
  if (/(?:^|-)brand(?:-|$)/.test(prop)) return ['primary', 9];
  return ['additional', 2];
}

function parseCandidates(sources, theme = [], diagnostics) {
  const colors = new Map(), fonts = new Map();
  const collected = collect(sources);
  const ruleWeights = new Map();
  const faces = new Set(collected.declarations
    .filter(({ prop, parent }) => prop.toLowerCase() === 'font-family' && parent.type === 'atrule')
    .map(({ value }) => firstFamily(value)?.toLowerCase()).filter(Boolean));
  for (const { value, url } of theme) {
    const color = colorValue(value.trim());
    if (color) add(colors, color.hexWithAlpha || color.hex, { ...color, role: 'additional', source: { url, evidence: 'theme-color' } }, 8);
  }
  for (const { prop, value, parent } of collected.declarations) {
    if (prop.toLowerCase() === 'font-weight' && parent.type === 'rule') ruleWeights.set(parent, value.trim());
  }
  for (const { prop, value, parent, url, kind } of collected.declarations) {
    const selector = parent.selector || '';
    const property = prop.toLowerCase();
    const variable = custom.test(prop);
    const isFont = property === 'font-family' || variable && typography.test(prop) && !fontMetric.test(prop);
    const isColor = ['color', 'background', 'background-color', 'border-color'].includes(property)
      || variable && brandedColor.test(prop) && !socialToken.test(prop);
    if (!isFont && !isColor) continue;
    const resolved = resolveValue(value, name => collected.local.get(parent)?.has(name)
      ? collected.local.get(parent).get(name) : collected.global.get(name));
    if (!resolved) continue;
    if (isFont) {
      const family = firstFamily(resolved);
      if (!family) continue;
      const match = kit.fontMatch(family);
      const role = /\b(?:h[1-6]|heading|title)\b/i.test(selector + ' ' + property) ? 'heading' : 'body';
      const face = parent.type === 'atrule';
      const status = match ? 'supported' : system.test(family) ? 'system'
        : known.test(family) || faces.has(family.toLowerCase()) ? 'recognized' : 'unavailable';
      const evidence = face ? '@font-face' : variable ? property.slice(0, 70) : 'font-family';
      const score = status === 'system' ? 1 : face || variable ? 3 : role === 'heading' || /\bbody\b/i.test(selector) ? 8 : 4;
      const usage = face || variable ? null : role === 'heading' ? 'heading'
        : /\b(?:html|body|main|p)\b/i.test(selector) ? 'page' : null;
      const weightValue = !face && !variable ? ruleWeights.get(parent) : null;
      const weight = weightValue?.toLowerCase() === 'normal' ? 400 : weightValue?.toLowerCase() === 'bold' ? 700
        : /^\d{1,4}$/.test(weightValue) && +weightValue >= 1 && +weightValue <= 1000 ? +weightValue : null;
      const fallback = fallbackFamily(resolved);
      add(fonts, family.toLowerCase() + ':' + role, { family, fontId: match?.id ?? null, status, role,
        source: { url, evidence }, ...(usage ? { usage } : {}), ...(weight ? { weight } : {}),
        ...(fallback ? { fallback } : {}) }, score);
    } else {
      const color = colorValue(resolved);
      if (!color) continue;
      const [role, score] = colorRole(property, selector);
      const usage = !variable && /\b(?:button|btn|cta)\b/i.test(selector) ? 'cta'
        : !variable && /(?:^|,)\s*(?:body|html)(?:[\s,.:#\[]|$)/i.test(selector) ? 'root'
          : !variable && /(?:^|,)\s*main(?:[\s,.:#\[]|$)/i.test(selector) ? 'page' : null;
      const variant = Number(variable && colorVariant.test(property)) * 3;
      const evidence = kind + ' · ' + property.slice(0, 65) + (color.hexWithAlpha ? ' · ' + color.hexWithAlpha : '');
      const neutral = ['#FFFFFF', '#000000'].includes(color.hex) ? 3 : 0;
      add(colors, color.hexWithAlpha || color.hex, { ...color, role, source: { url, evidence }, ...(usage ? { usage } : {}) },
        Math.max(1, score - neutral - variant - (color.hexWithAlpha ? 3 : 0)));
    }
  }
  const rank = map => [...map.values()].sort((a, b) => b.strongest + b.repetition - a.strongest - a.repetition);
  const alphaColors = new Set();
  const rankedColors = rank(colors).filter(({ item }) => {
    if (!item.hexWithAlpha) return true;
    if (alphaColors.has(item.hex)) return false;
    alphaColors.add(item.hex);
    return true;
  });
  const rankedFonts = rank(fonts);
  if (diagnostics) Object.assign(diagnostics, {
    parsedSources: collected.parsedSources,
    declarations: collected.declarations.length,
    bounded: collected.bounded,
    colors: rankedColors.length,
    fonts: rankedFonts.length
  });
  const top = entries => entries.slice(0, 10).map(({ item, strongest, repetition }) => ({ ...item, score: strongest + repetition }));
  return { colors: top(rankedColors), fonts: top(rankedFonts) };
}

module.exports = { parseCandidates, MAX_CSS, TOTAL_CSS, completeCssPrefix };

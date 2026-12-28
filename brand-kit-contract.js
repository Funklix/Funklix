(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FunklixBrandKitContract = api;
})(globalThis, function () {
  'use strict';
  const VERSION = 1;
  const KEY = 'visualBrandKit';
  const MAX_COLORS = 32;
  const MAX_REFERENCES = 20;
  const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  const COLOR_ROLES = Object.freeze(['primary', 'secondary', 'accent', 'background', 'text', 'additional']);
  const FONT_ROLES = Object.freeze(['heading', 'body', 'display']);
  const CATEGORIES = Object.freeze(['colors', 'typography', 'composition', 'photography', 'illustration', 'mood', 'overall']);
  // These IDs resolve to the bundled Latin WOFF2 assets and their OFL notices.
  const FONTS = Object.freeze([
    ['inter', 'Inter', 'sans-serif', [400, 500, 600, 700]],
    ['lora', 'Lora', 'serif', [400, 500, 600, 700]],
    ['outfit', 'Outfit', 'sans-serif', [400, 500, 600, 700]],
    ['source-sans-3', 'Source Sans 3', 'sans-serif', [400, 500, 600, 700]],
    ['ibm-plex-mono', 'IBM Plex Mono', 'monospace', [400, 600]],
    ['archivo-black', 'Archivo Black', 'sans-serif', [400]]
  ].map(([id, name, fallback, weights]) => Object.freeze({
    id, name, fallback, weights: Object.freeze(weights), style: 'normal', license: 'OFL-1.1', source: 'Fontsource'
  })));
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const keys = (value, names) => value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key));
  const text = (value, max) => typeof value === 'string' && value.length <= max && !/[\x00-\x1f\x7f]/u.test(value);
  const font = id => FONTS.find(item => item.id === id);
  const fontMatch = family => FONTS.find(item => item.name.toLowerCase() === family.toLowerCase());
  const empty = () => ({ version: VERSION, palette: [], fonts: [], references: [] });
  function hex(value) {
    if (typeof value !== 'string') return null;
    const match = /^#?([a-f\d]{3}|[a-f\d]{6})$/i.exec(value.trim());
    if (!match) return null;
    const digits = match[1].length === 3 ? [...match[1]].map(digit => digit.repeat(2)).join('') : match[1];
    return '#' + digits.toUpperCase();
  }
  function publicLink(value) {
    if (!text(value, 2048) || !/^https:\/\//i.test(value)) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.')
        || url.hostname.endsWith('.') || /(?:^|\.)(?:localhost|local|internal)$/i.test(url.hostname)
        || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)
        || /(?:^|\/)(?:login|logout|signin|signup|account|admin|checkout|cart|wp-admin|auth)(?:\/|$)/i.test(url.pathname)
        || [...url.searchParams.keys()].some(key => /(?:token|secret|password|signature|^sig$|^key$|^auth$|^code$)/i.test(key))) return null;
      return url.href;
    } catch { return null; }
  }
  function source(value) {
    return value === null || (keys(value, ['url', 'evidence']) && publicLink(value.url) === value.url
      && text(value.evidence, 100) && !!value.evidence);
  }
  function discoveryColor(item) {
    return !!(item && hex(item.hex) === item.hex && typeof item.hex === 'string'
      && COLOR_ROLES.includes(item.role) && item.source && source(item.source)
      && (item.usage === undefined || ['root', 'page', 'cta'].includes(item.usage))
      && (item.clipped === undefined || typeof item.clipped === 'boolean')
      && (item.hexWithAlpha === undefined || /^#[\dA-F]{8}$/.test(item.hexWithAlpha)
        && item.hexWithAlpha.startsWith(item.hex)));
  }
  function discoveryFont(item) {
    return !!(item && text(item.family, 80) && item.family.trim() && FONT_ROLES.includes(item.role)
      && ['supported', 'recognized', 'unavailable', 'system'].includes(item.status)
      && (item.usage === undefined || ['page', 'heading'].includes(item.usage))
      && (item.weight === undefined || Number.isInteger(item.weight) && item.weight >= 1 && item.weight <= 1000)
      && (item.fallback === undefined || typeof item.fallback === 'string'
        && (['serif', 'sans-serif', 'monospace'].includes(item.fallback) || !!fontMatch(item.fallback)))
      && (item.status === 'supported') === !!fontMatch(item.family) && item.source && source(item.source));
  }
  function valid(value) {
    return !!(keys(value, ['version', 'palette', 'fonts', 'references']) && value.version === VERSION
      && Array.isArray(value.palette) && value.palette.length <= MAX_COLORS
      && value.palette.every(item => keys(item, ['hex', 'label', 'role', 'source']) && hex(item.hex) && item.hex === hex(item.hex)
        && text(item.label, 80) && COLOR_ROLES.includes(item.role) && source(item.source))
      && Array.isArray(value.fonts) && value.fonts.length <= FONT_ROLES.length
      && value.fonts.every(item => keys(item, ['id', 'role', 'weight', 'source']) && FONT_ROLES.includes(item.role)
        && font(item.id)?.weights.includes(item.weight) && source(item.source))
      && new Set(value.fonts.map(item => item.role)).size === value.fonts.length
      && Array.isArray(value.references) && value.references.length <= MAX_REFERENCES
      && value.references.every(item => keys(item, ['id', 'type', 'url', 'title', 'description', 'notes', 'category'])
        && typeof item.id === 'string' && UUID.test(item.id) && ['upload', 'image', 'page'].includes(item.type)
        && (item.type === 'upload' ? item.url === null : !!publicLink(item.url) && publicLink(item.url) === item.url)
        && text(item.title, 100) && text(item.description, 240) && text(item.notes, 240)
        && (item.category === '' || CATEGORIES.includes(item.category)))
      && new Set(value.references.map(item => item.id)).size === value.references.length);
  }
  function contrast(first, second) {
    function luminance(value) {
      return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
        const channel = parseInt(value.slice(1 + index * 2, 3 + index * 2), 16) / 255;
        return sum + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      }, 0);
    }
    const a = hex(first), b = hex(second);
    if (!a || !b) return null;
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }
  function project(core, brand = {}) {
    const kit = core?.[KEY];
    if (!valid(kit)) return null;
    const logo = typeof brand.logo_url === 'string' && /^\/api\/brands\/[0-9a-f-]{36}\/logo\?revision=[1-9]\d*$/i.test(brand.logo_url)
      ? brand.logo_url : null;
    return {
      version: VERSION, revision: brand.revision ?? null, logo,
      palette: kit.palette.map(color => ({ ...color, source: color.source && { ...color.source } })),
      fonts: kit.fonts.map(selection => ({ ...font(selection.id), ...selection, source: selection.source && { ...selection.source } })),
      references: kit.references.map(reference => ({ ...reference }))
    };
  }
  return Object.freeze({ KEY, VERSION, UUID, MAX_COLORS, MAX_REFERENCES, MAX_IMAGE_BYTES,
    COLOR_ROLES, FONT_ROLES, CATEGORIES, FONTS, font, fontMatch, empty, hex, publicLink, valid, contrast, project,
    discoveryColor, discoveryFont });
});

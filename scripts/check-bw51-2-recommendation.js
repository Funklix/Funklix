'use strict';

const assert = require('node:assert/strict');
const kit = require('../brand-kit-contract');
const { equal } = require('../brand-write-contract');
const { parseCandidates } = require('../api/_brand-kit-css');
const { recommend, plan, conflicts } = require('../brand-kit-recommendation');

const url = 'https://tldr.example/';
const scan = css => parseCandidates([{ url, kind: 'CSS', css }]);
const style = `
  :root { --brand-primary: #6754B2; --brand-accent: #FAC580; --brand-secondary: #1D7D64; }
  body { background: #16161C; color: #F1E8FF; font-family: Inter, sans-serif; font-weight: normal; }
  h1, h2 { font-family: Lora, serif; font-weight: 700; }
  button.primary { background-color: #6754B2; }
`;
const evidence = scan(style);
const recommended = recommend(evidence);
const palette = value => Object.fromEntries(value.palette.map(item => [item.value.role, item.value.hex]));
assert.deepEqual(palette(recommended), { background: '#16161C', text: '#F1E8FF', primary: '#6754B2', accent: '#FAC580', secondary: '#1D7D64' });
assert.deepEqual(recommended.fonts.map(item => [item.value.role, item.value.id, item.value.weight]), [
  ['heading', 'lora', 700], ['body', 'inter', 400]
]);
assert.equal(recommended.fonts[0].observed.source.evidence, 'font-family');
const fresh = plan(recommended, kit.empty(), kit.empty());
assert(fresh.contrast > 4.5 && fresh.changed && kit.valid(fresh.next));
assert(recommended.palette.every(choice => choice.observed.hex === choice.value.hex));
assert.deepEqual(recommend({ ...evidence, colors: evidence.colors.slice().reverse(), fonts: evidence.fonts.slice().reverse() }), recommended);

const gray = recommend(scan('body{background:#fff;color:#111} main{background:#eee} footer{border-color:#ddd}'));
assert.deepEqual(palette(gray), { background: '#FFFFFF', text: '#111111' });
assert.equal(gray.fonts.length, 0);
const onDark = recommend(scan('body{background:#111;color:#222} .reading h1{color:#eee}'));
assert.equal(palette(onDark).text, '#EEEEEE');
assert.match(onDark.palette.find(entry => entry.value.role === 'text').reason, /stronger contrast/);
const low = recommend(scan('body{background:#eee;color:#ddd}'));
assert(plan(low, kit.empty(), kit.empty()).contrast < 4.5);
const vivid = recommend(scan('body{background:#fff;color:#111} .cta{background:#ff6600}'));
assert.equal(vivid.palette.find(entry => entry.value.role === 'accent').reason, 'Observed in a website call to action.');

const mixed = scan(':root{--brand-primary:#603AB9;--brand-accent:#603AB9}.button{background:#603AB9}');
const repeated = scan(style + 'nav{color:#fff}'.repeat(40) +
  ':root{--brand-accent-faint:#FAC5801F;--brand-secondary-muted:#1F7D65;--brand-accent-high:oklch(90% .4 48)}');
assert.equal(recommend(mixed).palette.length, 1);
const many = recommend(repeated).palette;
assert.equal(new Set(many.map(entry => entry.value.hex)).size, many.length);
assert(many.length <= 6 && many.every(entry => !entry.observed.hexWithAlpha && !entry.observed.clipped));

const fallback = recommend(scan(`
  @font-face { font-family: "Proprietary Studio"; src: url(/private.woff2); }
  @font-face { font-family: Outfit; src: url(/outfit.woff2); }
  h1 { font-family: "Proprietary Studio", Lora, serif; font-weight: 650; }
  body { font-family: "Other Private", sans-serif; font-weight: 450; }
`));
assert.deepEqual(fallback.fonts.map(entry => [entry.kind, entry.value.id, entry.value.weight, entry.weightAdjusted]), [
  ['stack', 'lora', 600, true], ['generic', 'inter', 400, true]
]);
assert(fallback.fonts.every(entry => entry.value.source.evidence.startsWith('Bundled alternative to ')));
assert(fallback.unsupported.some(item => item.family === 'Proprietary Studio'));
const unavailable = recommend(scan('@font-face{font-family:Private;src:url(/private.woff2)}h1{font-family:Private}'));
assert.equal(unavailable.fonts.length, 0);
assert.equal(unavailable.unsupported[0].family, 'Private');
const alias = recommend(scan('body{font-family:"Inter Variable", sans-serif}'));
assert.equal(alias.fonts[0].kind, 'alias');
assert.equal(alias.fonts[0].value.id, 'inter');
assert.equal(recommend(scan('body{font-family:system-ui}')).fonts.length, 0);
assert.equal(recommend(scan('body{border-color:#888}.quiet{background:#aaa}')).palette.length, 0);

const tie = scan(':root{--brand-accent-a:#6754B2;--brand-accent-b:#CA5188}h1{font-family:Inter}h2{font-family:Lora}');
const dna = { recommendedVisualDirection: 'Use #CA5188 and Lora.', signals: { visualSignals: ['Lora'] } };
const approved = recommend(tie, { brandDNA: { ...dna, userApproved: true } });
assert.equal(palette(approved).accent, '#CA5188');
assert.equal(approved.fonts[0].value.id, 'lora');
assert.equal(approved.dnaUsed, true);
assert.deepEqual(recommend(tie, { brandDNA: { ...dna, userApproved: false } }), recommend(tie));
assert.deepEqual(recommend(evidence, { brandDNA: { recommendedVisualDirection: '#FF0000', userApproved: true } }), recommended);
const historical = recommend({ colors: [{ ...evidence.colors[0], source: { url, evidence: 'Previously reviewed website evidence' } }] });
assert.deepEqual(historical.palette, []);

const color = (hex, role) => ({ hex, role, label: '', source: null });
const font = (id, role, weight) => ({ id, role, weight, source: null });
const saved = {
  ...kit.empty(), palette: [color('#204684', 'primary'), color('#F1E8FF', 'additional')],
  fonts: [font('outfit', 'heading', 600)],
  references: [{ id: 'a684ca61-7111-4aa3-8ef2-610c540f36d0', type: 'page', url, title: '', description: '', notes: '', category: '' }]
};
const keep = plan(recommended, saved, saved);
assert.equal(keep.decisions.find(entry => entry.key === 'primary').action, 'choice');
assert.equal(keep.decisions.find(entry => entry.key === 'text').action, 'match');
assert.strictEqual(keep.next.references, saved.references);
assert(keep.next.palette.includes(saved.palette[0]) && keep.next.fonts.includes(saved.fonts[0]));
const selected = new Set(keep.decisions.filter(entry => ['primary', 'heading'].includes(entry.key)).map(entry => entry.choice));
const replace = plan(recommended, saved, saved, selected);
const changedTarget = { ...saved, fonts: [font('outfit', 'heading', 500)] };
assert.equal(plan(recommended, changedTarget, saved, selected).decisions.find(entry => entry.key === 'heading').action, 'choice');
const otherCandidate = { ...recommended, fonts: [{ ...recommended.fonts[0], value: font('inter', 'heading', 700) }] };
assert.equal(plan(otherCandidate, saved, saved, selected).decisions.find(entry => entry.key === 'heading').action, 'choice');
assert(!replace.next.palette.includes(saved.palette[0]) && !replace.next.fonts.includes(saved.fonts[0]));
assert(kit.valid(replace.next));
assert.equal(replace.next.palette.filter(item => item.hex === '#F1E8FF').length, 1);
const unsaved = { ...saved, fonts: [font('lora', 'heading', 700)] };
assert.equal(plan(recommended, unsaved, saved).decisions.find(entry => entry.key === 'heading').action, 'match');
const newer = { ...saved, palette: [...saved.palette, color('#426255', 'accent')] };
const staged = { base: { palette: saved.palette, fonts: saved.fonts }, website: url };
const brand = {
  brand_core: { [kit.KEY]: newer, brandAssets: { domain: url } }
};
assert.deepEqual(conflicts(staged, brand, replace.next, equal), ['palette']);
assert.deepEqual(conflicts(staged, brand, { ...replace.next, palette: newer.palette }, equal), []);
assert.deepEqual(conflicts(staged, { ...brand, brand_core: { ...brand.brand_core, website: url, brandAssets: { domain: 'https://new.example/' } } },
  replace.next, equal), ['palette', 'fonts']);

console.log('BW-51.2 deterministic recommendations, candidate evidence, contrast, bundled substitutions, approved DNA and draft conflicts passed.');

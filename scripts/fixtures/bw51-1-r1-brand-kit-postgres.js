'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const kit = require('../../brand-kit-contract');
const { command } = require('../../brand-write-contract');
const { createHandler } = require('../../api/brands/[id]/brand-kit');
const writes = require('../../api/_brand-knowledge-write');

module.exports = async function checkIntegrity({ db, root, email, workspaceId }) {
  const brandId = randomUUID(), user = { email };
  const website = 'https://fixture.example/';
  const initialCore = {
    brandCore: 'Independent field',
    brandAssets: { domain: website, colors: ['#39286E'], typography: 'Original serif', references: [website] }
  };
  await writes.create({ client: db, email, brandId, workspaceId, name: 'Studio Brand Kit', core: initialCore });
  const read = async () => (await db.query('SELECT name,revision,brand_core,logo_revision FROM public.brands WHERE id=$1', [brandId])).rows[0];
  const edit = (before, patch) => command(before, { name: before.name, brand_core: {
    ...before.brand_core, [kit.KEY]: { ...(before.brand_core[kit.KEY] || kit.empty()), ...patch }
  } }, workspaceId);
  const review = input => writes.write({ db, user, brandId, input, preview: true });
  const commit = (input, token) => writes.write({ db, user, brandId, input, token });
  const apply = async (before, patch, paths) => {
    const input = edit(before, patch);
    if (paths) assert.deepEqual(input.changes.map(change => change.path), paths.map(key => '/brand_core/' + kit.KEY + '/' + key));
    const { review_token } = await review(input);
    assert.deepEqual(await read(), before, 'A protected preview cannot mutate authority');
    await commit(input, review_token);
    const after = await read();
    assert.equal(Number(after.revision), Number(before.revision) + 1);
    assert.equal(after.logo_revision, before.logo_revision);
    assert.deepEqual(after.brand_core, { ...before.brand_core, [kit.KEY]: { ...(before.brand_core[kit.KEY] || kit.empty()), ...patch } });
    return after;
  };

  const primary = { hex: '#235A87', label: 'Studio Blue', role: 'primary', source: null };
  const accent = { hex: '#FFD166', label: '', role: 'accent', source: { url: website, evidence: 'theme-color' } };
  const reference = { id: randomUUID(), type: 'page', url: website, title: 'Color and light', description: '', notes: '', category: 'photography' };
  const heading = { role: 'heading', id: 'lora', weight: 600, source: null };
  const body = { role: 'body', id: 'inter', weight: 400, source: null };
  const initial = await apply(await read(), { palette: [primary], references: [reference] });
  const savedFonts = await apply(initial, { fonts: [heading, body] }, ['fonts']);

  const scan = createHandler({ db, session: () => user, discover: async url => {
    assert.equal(url, website);
    return { colors: [accent], fonts: [], sourceUrl: website };
  } });
  const response = {
    statusCode: 0, setHeader() {}, status(code) { this.statusCode = code; return this; },
    json(value) { this.payload = value; return this; }
  };
  await scan({ method: 'POST', query: { id: brandId },
    body: { action: 'discover', workspaceId, revision: Number(savedFonts.revision) } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.payload.colors, [accent]);
  assert.deepEqual(await read(), savedFonts, 'Authorized discovery performs no canonical mutation');
  const savedColors = await apply(savedFonts, { palette: [primary, response.payload.colors[0]] }, ['palette']);
  assert.deepEqual(savedColors.brand_core[kit.KEY].fonts, savedFonts.brand_core[kit.KEY].fonts);

  const changedRef = { ...reference, notes: 'Cool directional daylight' };
  const reordered = [accent, { ...primary, label: 'Deep Blue' }];
  const display = { ...heading, role: 'display' };
  const edits = [
    { references: [reference, { ...changedRef, id: randomUUID() }] },
    { palette: reordered },
    { fonts: [body, display] },
    { references: [changedRef] },
    { fonts: [body] }
  ];
  let latest = savedColors;
  for (const patch of edits) latest = await apply(latest, patch, Object.keys(patch));

  const tabB = edit(latest, { palette: [primary] });
  const oldReview = await review(tabB);
  const tabA = await apply(latest, { fonts: [heading, body] }, ['fonts']);
  await assert.rejects(() => review(tabB), { code: 'STALE_UPDATE' });
  await assert.rejects(() => commit(tabB, oldReview.review_token), { code: 'STALE_UPDATE' });
  assert.deepEqual(await read(), tabA);
  const combined = await apply(tabA, { palette: [primary] }, ['palette']);

  const legacy = { ...initialCore.brandAssets, colors: ['#8899AA'], typography: 'Legacy type', references: ['https://legacy.example/'] };
  const input = command(combined, { name: combined.name, brand_core: { ...combined.brand_core, brandAssets: legacy } }, workspaceId);
  const preview = await review(input);
  await commit(input, preview.review_token);
  const savedLegacy = await read();
  assert.deepEqual(savedLegacy.brand_core[kit.KEY], combined.brand_core[kit.KEY]);
  assert.deepEqual(savedLegacy.brand_core.brandAssets, legacy);
  const history = (await root.query(`SELECT before_state,after_state,intent FROM public.brand_knowledge_history
    WHERE brand_id=$1 AND result_revision=$2 AND previous_revision=$3`, [brandId, savedColors.revision, savedFonts.revision])).rows[0];
  assert.deepEqual(history.before_state.brand_core, savedFonts.brand_core);
  assert.deepEqual(history.after_state.brand_core, savedColors.brand_core);
  assert.deepEqual(history.intent, [{ path: '/brand_core/visualBrandKit/palette', action: 'replace' }]);
  console.log('BW-51.1 R1 PostgreSQL discovery, six ordered cross-section edits, verified readback, history and stale signed confirmation passed.');
};

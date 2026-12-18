'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { png } = require('./bw36-13r5-local-runtime');
const kit = require('../../brand-kit-contract');
const { command } = require('../../brand-write-contract');
const media = require('../../api/_brand-kit-media');

module.exports = async function checkBrandKit({ db, root, email, workspaceId, boardId }) {
  const write = require('../../api/_brand-knowledge-write');
  const { execute } = require('../../api/_project-command');
  const brandId = randomUUID(), id = randomUUID(), expired = randomUUID(), abortId = randomUUID();
  await root.query(fs.readFileSync('migrations/20261217_bw51_1_brand_kit_media.sql', 'utf8'));
  const sql = await root.query(`SELECT relrowsecurity,
    has_table_privilege('anon','public.brand_kit_media','SELECT') AS anon,
    has_table_privilege('authenticated','public.brand_kit_media','INSERT') AS authenticated
    FROM pg_class WHERE oid='public.brand_kit_media'::regclass`);
  assert.deepEqual(sql.rows[0], { relrowsecurity: true, anon: false, authenticated: false });
  const user = { email };
  const initialCore = { brandAssets: { domain: 'https://fixture.example/', colors: ['Cobalt'], typography: 'Original serif',
    references: ['https://legacy.example/'] } };
  await write.create({ client: db, email, brandId, workspaceId, name: 'Visual Kit fixture', core: initialCore });
  const route = require('../../api/brands/[id]/brand-kit');
  const auth = require('../../api/_auth-session');
  async function invoke(uid, query, method = 'GET', body = null, signedUser = user) {
    const res = {
      statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; },
      json(value) { this.payload = value; return this; }, send(value) { this.payload = value; return this; }
    };
    await route({ method, query: { id: uid, ...query }, body,
      headers: { cookie: signedUser ? 'funklix_session=' + auth.createSessionToken(signedUser) : '' } }, res);
    return res;
  }
  const get = () => invoke(brandId, { media: id });
  const upload = mediaId => ({ action: 'upload', workspaceId, revision: 1, mediaId, mime: 'image/png', base64: png.toString('base64') });
  assert.equal((await invoke(brandId, {}, 'POST', upload(id), null)).statusCode, 401);
  assert.equal((await invoke(brandId, {}, 'POST', upload(id), { email: 'unrelated@example.test' })).statusCode, 403);
  const old = await root.query(`INSERT INTO public.brand_kit_media (brand_id,id,uploader,mime_type,content,created_at)
    VALUES ($1,$2,$3,'image/png',$4,now()-interval '25 hours')`, [brandId, expired, email, png]);
  assert.equal(old.rowCount, 1);
  assert.equal((await invoke(brandId, {}, 'POST', upload(id))).statusCode, 200);
  assert.equal((await invoke(brandId, {}, 'POST', upload(id))).statusCode, 200, 'Retry stages only one immutable image');
  const abort = new AbortController();
  await assert.rejects(() => media.stage(db, { brandId, id: abortId, email, mime: 'image/png', bytes: png,
    signal: abort.signal, reauthorize: async () => { abort.abort(); } }));
  const rows = () => root.query('SELECT id, approved_at FROM public.brand_kit_media WHERE brand_id=$1', [brandId]).then(result => result.rows);
  assert.deepEqual(await rows(), [{ id, approved_at: null }], 'Expired and canceled media stay out of authority');
  assert.deepEqual((await get()).payload, png);
  assert.equal((await invoke(brandId, { media: id }, 'GET', null, { email: 'unrelated@example.test' })).statusCode, 403);

  const profile = () => db.query('SELECT name,revision,brand_core,logo_revision FROM public.brands WHERE id=$1', [brandId])
    .then(result => result.rows[0]);
  const originalBoard = () => db.query('SELECT brand_core_snapshot FROM public.boards WHERE id=$1', [boardId])
    .then(result => result.rows[0].brand_core_snapshot);
  const before = await profile(), snapshot = await originalBoard();
  const next = { ...kit.empty(), palette: [{ hex: '#235A87', role: 'primary', label: 'Cobalt', source: null }],
    fonts: [{ id: 'lora', role: 'heading', weight: 600, source: null }],
    references: [{ id, type: 'upload', title: 'Sample', url: null, description: '', notes: 'Cool daylight', category: 'photography' }] };
  const input = command(before, { name: before.name, brand_core: { ...initialCore, [kit.KEY]: next } }, workspaceId, 'profile_edit');
  const request = { db, user, brandId, input };
  await assert.rejects(() => write.write(request), { code: 'DESTRUCTIVE_REVIEW_REQUIRED' });
  assert.deepEqual(await profile(), before);
  const bad = structuredClone(input);
  bad.changes[0].value.references[0].id = randomUUID();
  await assert.rejects(() => write.write({ ...request, input: bad, preview: true }), { code: 'BRAND_KIT_MEDIA_UNAVAILABLE' });
  const badValue = structuredClone(input);
  badValue.changes[0].value.palette[0].hex = 'invalid';
  await assert.rejects(() => write.write({ ...request, input: badValue, preview: true }), { code: 'INVALID_BRAND_KIT' });
  const preview = await write.write({ ...request, preview: true });
  assert.equal(preview.requires_review, true);
  assert.deepEqual(await rows(), [{ id, approved_at: null }]);
  assert.deepEqual(await profile(), before);
  await assert.rejects(() => write.write({ ...request, token: preview.review_token.replace(/.$/, '!' ) }), { code: 'INVALID_REVIEW' });
  await write.write({ ...request, token: preview.review_token });
  const after = await profile();
  assert.equal(Number(after.revision), Number(before.revision) + 1);
  assert.equal(after.logo_revision, before.logo_revision);
  assert.deepEqual(after.brand_core, { ...initialCore, [kit.KEY]: next });
  assert.equal((await rows())[0].id, id);
  assert((await rows())[0].approved_at instanceof Date);
  assert.deepEqual(await originalBoard(), snapshot);
  assert.deepEqual((await get()).payload, png);
  assert.equal((await write.write({ ...request, token: preview.review_token })).replay, true);
  const stale = { ...input, mutation_id: randomUUID() };
  await assert.rejects(() => write.write({ ...request, input: stale, preview: true }), { code: 'STALE_UPDATE' });

  const withKit = await execute({ db, user, canonicalEmail: email, input: {
    contract: 'project_command_v1', request_id: randomUUID(), workspace_id: workspaceId,
    project_name: 'Snapshot with visual kit', brand: { existing_id: brandId }
  } });
  assert.deepEqual(withKit.board.brand_core_snapshot[kit.KEY], next);
  assert.equal((await invoke(withKit.brand.id, { media: randomUUID() })).statusCode, 404);

  const remove = command(after, { name: after.name, brand_core: { ...initialCore, [kit.KEY]: { ...next, references: [] } } }, workspaceId);
  const removal = await write.write({ db, user, brandId, input: remove, preview: true });
  await write.write({ db, user, brandId, input: remove, token: removal.review_token });
  assert.deepEqual((await profile()).brand_core[kit.KEY].references, []);
  assert.deepEqual((await get()).payload, png, 'Published historical media stays available for Snapshot reuse');
  const readSnapshot = await db.query('SELECT brand_core_snapshot FROM public.boards WHERE id=$1', [withKit.board.id]);
  assert.deepEqual(readSnapshot.rows[0].brand_core_snapshot[kit.KEY], next);

  const cleanupBrand = randomUUID();
  await write.create({ client: db, email, brandId: cleanupBrand, workspaceId, name: 'Kit cleanup fixture', core: {} });
  assert.equal((await invoke(cleanupBrand, {}, 'POST', upload(id))).statusCode, 200);
  assert.equal(await media.read(db, cleanupBrand, id, 'another-editor@example.test', true), undefined);
  const clean = await db.connect();
  try {
    await clean.query('BEGIN');
    await write.lifecycle({ client: clean, email, brandId: cleanupBrand, command: {
      contract: 'canonical-brand-write/v1', operation: 'delete', mutation_id: randomUUID(), workspace_id: workspaceId,
      expected_revision: '1', expected_logo_revision: 0, confirmation_name: 'Kit cleanup fixture'
    } });
    await clean.query('COMMIT');
  } finally { clean.release(); }
  assert.equal((await root.query('SELECT id FROM public.brand_kit_media WHERE brand_id=$1', [cleanupBrand])).rowCount, 0);
};

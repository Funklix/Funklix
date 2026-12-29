'use strict';

const assert = require('node:assert/strict');
const { fixture } = require('./fixtures/bw36-20-database');
const { W, NOW, BEFORE, COLORS, core, social, imageUrl, background, png, invoke } = require('./fixtures/bw51-3-visual');
const { palette } = require('../brand-visual-renderer');
const { pngSize } = require('../api/_visual-raster');

async function main() {
  const f = await fixture({ goals: true, signedSession: true, boardsReady: true });
  const { pg, BOARD, BRAND, OTHER, ACTOR, IDENTITY } = f;
  f.onRows = (_sql, result) => ({ ...result, rowCount: result.rows.length });
  try {
    await pg.exec(`ALTER TABLE brands ADD COLUMN logo_object_path text, ADD COLUMN logo_mime_type text, ADD COLUMN logo_source text,
      ADD COLUMN logo_revision bigint DEFAULT 0, ADD COLUMN logo_updated_at timestamptz, ADD COLUMN logo_source_host text;
      ALTER TABLE boards ADD COLUMN brand_core_snapshot_copied_at timestamptz,
        ADD COLUMN brand_core_snapshot_backup jsonb, ADD COLUMN brand_core_backup_source_revision bigint,
        ADD COLUMN brand_core_backup_source_updated_at timestamptz, ADD COLUMN brand_core_backup_snapshot_copied_at timestamptz,
        ADD COLUMN brand_core_snapshot_backup_created_at timestamptz, ADD COLUMN created_at timestamptz,
        ADD COLUMN order_index int, ADD COLUMN owner_name text, ADD COLUMN owner_avatar text, ADD COLUMN created_by text;`);
    await pg.query("INSERT INTO workspaces(id,status) VALUES ($1,'active')", [W]);
    await pg.query("INSERT INTO workspace_memberships VALUES ($1,$2,'accepted','editor')", [W, IDENTITY]);
    await pg.query("UPDATE brands SET workspace_id=$1,brand_core=$2,revision=9,name='TLDR',logo_object_path=id::text || '/1.png',logo_mime_type='image/png',logo_source='uploaded',logo_revision=1,logo_updated_at=$3 WHERE id=$4", [W, { visualBrandKit: { ...core.visualBrandKit, palette: [] }, positioning: 'Private live Brand' }, BEFORE, BRAND]);
    await pg.query('UPDATE boards SET workspace_id=$1, canvas_json=$2, brand_core_snapshot=$3, brand_core_source_revision=3, brand_core_source_updated_at=$4, brand_core_snapshot_copied_at=$5, updated_at=$5 WHERE id=$6',
      [W, { nodes: [social], edges: [] }, core, BEFORE, NOW, BOARD]);
    f.env.AUTH_SECRET = 'fixture-only-visual-authentication';
    f.env.POSTGRES_URL = 'postgres://fixture.invalid/visual';
    const auth = f.load('api/_auth-session.js');
    const headers = { cookie: `funklix_session=${auth.createSessionToken({ email: ACTOR })}` };
    const scope = { boardId: BOARD, nodeId: social.id, boardRevision: NOW };
    const request = (action, data) => ({ contract: 'social_visual_v1', action, ...scope, ...data });
    let uploads = 0, calls = 0, retrieved = 0, failStorage = false;
    const source = background();
    const upload = async value => {
      uploads++;
      assert.equal(f.active, 0, 'No transaction across image storage');
      assert.equal(value.mimeType, 'image/png');
      assert(pngSize(value.buffer));
      if (failStorage) throw new Error('test-only secret');
      return { imageUrl };
    };
    const posting = f.load('api/generate-posting-visual.js').createHandler({ upload, async retrieve(url, { signal, isAllowed }) {
      retrieved++;
      assert.equal(url, imageUrl);
      assert(signal);
      assert(!isAllowed(new URL('https://elsewhere.test/')));
      return { buffer: source, mimeType: 'image/png' };
    } });
    const post = (body, options = headers) => invoke(posting, body, options);
    assert.equal((await post(request('context'), {})).statusCode, 401);
    assert.equal((await post(request('context'), { cookie: 'funklix_session=invalid.signature' })).statusCode, 401);
    const result = await post(request('context'));
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.sourceRevision, 3);
    assert.deepEqual(Array.from(result.body.palette, item => item.hex), COLORS);
    assert.equal(result.body.logo, `/api/brands/${BRAND}/logo?revision=1`);
    assert(!JSON.stringify(result.body).includes('Private live Brand'));
    assert.equal((await post(request('context', { brandBrainData: {} }))).statusCode, 400);
    assert.equal((await post(request('source', { sourceNodeId: 'unrelated', imageId: 'existing' }))).statusCode, 422);
    assert.equal(retrieved, 0);
    assert.equal((await post(request('source', { sourceNodeId: social.id, imageId: 'existing' }))).statusCode, 200);
    assert.equal(retrieved, 1);
    assert.equal((await post(request('context', { boardRevision: BEFORE }))).statusCode, 409);
    assert.equal((await post(request('store', { format: '1:1', logoRevision: '0', imageBase64: '' }))).statusCode, 409);
    assert.equal((await post(request('store', { format: '1:1', logoRevision: '1', imageBase64: source.toString('base64') }))).statusCode, 422);
    const resultPng = png(1080, 1080, () => [22, 22, 28, 255]);
    const store = request('store', { format: '1:1', logoRevision: '1', imageBase64: resultPng.toString('base64') });
    assert.equal((await post(store)).statusCode, 200);
    assert.equal(uploads, 1);
    failStorage = true;
    assert.equal((await post(store)).body.code, 'VISUAL_STORAGE_UNAVAILABLE');
    failStorage = false;
    await pg.query("UPDATE brands SET logo_revision=2,logo_updated_at=$1::timestamptz + interval '1 day' WHERE id=$2", [NOW, BRAND]);
    assert.equal((await post(request('context'))).body.logo, null);
    assert.equal((await post(store)).statusCode, 409);
    await pg.query("UPDATE boards SET brand_id=$1 WHERE id=$2", [OTHER, BOARD]);
    assert.equal((await post(request('context'))).statusCode, 403);
    await pg.query("UPDATE boards SET brand_id=$1 WHERE id=$2", [BRAND, BOARD]);
    await pg.query("UPDATE brands SET workspace_id=NULL WHERE id=$1", [BRAND]);
    assert.equal((await post(request('context'))).statusCode, 403);
    await pg.query('UPDATE brands SET workspace_id=$1 WHERE id=$2', [W, BRAND]);
    await pg.query("UPDATE workspace_memberships SET status='invited'");
    assert.equal((await post(request('context'))).statusCode, 403);
    await pg.query("UPDATE workspace_memberships SET status='accepted'");
    await pg.query("UPDATE board_editors SET role='viewer'");
    assert.equal((await post(request('context'))).statusCode, 403);
    await pg.query("UPDATE board_editors SET role='editor'");
    await pg.query("UPDATE app_identities SET status='disabled'");
    assert.equal((await post(request('context'))).statusCode, 403);
    await pg.query("UPDATE app_identities SET status='active'");
    assert.equal(uploads, 2);
    assert.equal(f.active, 0);

    const generateBody = { ...scope, purpose: 'social-source', contentFormat: '1:1' };
    let transport = () => new Response(JSON.stringify({ data: [{ b64_json: source.toString('base64') }] }));
    const generate = f.load('api/generate-image.js').createHandler({ upload, apiKey: () => 'fixture-only', requestImage: async (url, options) => {
      calls++;
      assert.equal(f.active, 0, 'No transaction across inference');
      assert.equal(url, 'https://api.openai.com/v1/images/generations');
      assert.equal(options.redirect, 'error');
      const payload = JSON.parse(options.body);
      assert.equal(payload.model, 'gpt-image-2.5-sunburst');
      assert.equal(payload.size, '1024x1024');
      assert.equal(payload.output_format, 'png');
      assert.match(payload.prompt, /Editorial purple lighting/);
      assert(!payload.prompt.includes('Private live Brand'));
      return transport();
    } });
    const gen = data => invoke(generate, data, headers);
    assert.equal((await gen({ ...generateBody, brandBrainData: {} })).statusCode, 400);
    assert.equal(calls, 0);
    assert.equal((await gen(generateBody)).body.imageBase64, source.toString('base64'));
    assert.equal(uploads, 2, 'Source image stays staged');
    transport = () => new Response('private provider error', { status: 500 });
    assert.equal((await gen(generateBody)).body.code, 'PROVIDER_UNAVAILABLE');
    transport = () => new Response('{}', { status: 504 });
    assert.equal((await gen(generateBody)).body.code, 'PROVIDER_TIMEOUT');
    transport = () => new Response(JSON.stringify({ data: [{ b64_json: 'bm90LXBuZw==' }] }));
    assert.equal((await gen(generateBody)).body.code, 'INVALID_GENERATED_IMAGE');
    assert.equal(uploads, 2);
    assert.equal((await pg.query('SELECT canvas_json FROM boards WHERE id=$1', [BOARD])).rows[0].canvas_json.nodes[0].images.length, 1);
    assert.equal(pngSize(source.subarray(0, -4)), null);
    // The existing Board route owns persistence and must retain the captured kit on an ordinary save.
    await pg.query('UPDATE boards SET owner_email=$1 WHERE id=$2', [ACTOR, BOARD]);
    const boardHandler = f.load('api/boards/[id].js');
    const fakeKit = { ...core.visualBrandKit, palette: [] };
    const write = data => invoke((req, res) => boardHandler({ ...req, query: { id: BOARD } }, res), data, headers, 'PUT');
    const saved = await write({ canvas_json: { nodes: [social], edges: [] }, brand_core_snapshot: { visualBrandKit: fakeKit, campaign: 'Local note' }, lastKnownUpdatedAt: NOW });
    assert.equal(saved.statusCode, 200, JSON.stringify(saved.body));
    assert.deepEqual(saved.body.brand_core_snapshot.visualBrandKit, core.visualBrandKit);
    assert.equal(saved.body.brand_core_snapshot.campaign, 'Local note');
    assert.equal((await write({ canvas_json: { nodes: [] }, lastKnownUpdatedAt: NOW })).statusCode, 409);
    const savedTime = new Date(saved.body.updated_at).toISOString();
    let interleaved = false;
    f.onQuery = async sql => {
      if (!interleaved && /UPDATE boards\s+SET name/.test(sql)) {
        interleaved = true;
        await pg.query("UPDATE boards SET updated_at=updated_at + interval '1 second' WHERE id=$1", [BOARD]);
      }
    };
    const raced = await write({ canvas_json: { nodes: [] }, lastKnownUpdatedAt: savedTime });
    assert(interleaved);
    assert.equal(raced.statusCode, 409);
    f.onQuery = null;
    const persisted = (await pg.query('SELECT updated_at,canvas_json FROM boards WHERE id=$1', [BOARD])).rows[0];
    assert.equal(persisted.canvas_json.nodes[0].id, social.id);
    await pg.query('UPDATE brands SET owner_email=$1 WHERE id=$2', [ACTOR, BRAND]);
    const sync = await invoke((req, res) => boardHandler({ ...req, query: { id: BOARD } }, res), {
      operation: 'refresh_brand_core_from_canonical', brand_id: BRAND, canonical_revision: 9,
      board_updated_at: new Date(persisted.updated_at).toISOString()
    }, headers, 'PATCH');
    assert.equal(sync.statusCode, 200, JSON.stringify(sync.body));
    const synced = await post(request('context', { boardRevision: new Date(sync.body.updated_at).toISOString() }));
    assert.equal(synced.statusCode, 200);
    assert.equal(synced.body.sourceRevision, 9);
    assert.equal(synced.body.palette.length, 0);
    const low = { palette: [{ role: 'text', hex: '#FFFFFF' }, { role: 'background', hex: '#FAFAFA' }] };
    assert(palette(low).contrast < 4.5);
    assert.equal(palette(low, { readable: true }).text.origin, 'derived');
    assert(palette(low, { readable: true }).contrast > 4.5);
    assert.equal(palette(low).accent.origin, 'template');
    console.log('BW-51.3 signed session, Board/Brand/Workspace isolation, snapshot, source retrieval, provider and storage checks passed.');
  } finally { await pg.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

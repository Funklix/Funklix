'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createSessionToken } = require('../../api/_auth-session');
const { createWorkspaceBrand } = require('../../api/_brand-creation');
const { lifecycle } = require('../../api/_brand-knowledge-write');
const discovery = require('../../api/_brand-discovery');
const setup = require('../../brand-profile-setup');
const sessionToken = email => ({ cookie: 'funklix_session='+createSessionToken({ email }) });

module.exports = async function checkDiscovery({ db, root, email, workspaceId }) {
  await root.query(readFileSync('migrations/20261129_bw49_1_brand_discovery.sql', 'utf8'));
  for (const role of ['anon', 'authenticated']) {
    await root.query('SET ROLE '+role);
    try { await assert.rejects(() => root.query('SELECT * FROM public.brand_discoveries'), { code: '42501' }); }
    finally { await root.query('RESET ROLE'); }
  }
  assert.equal((await root.query("SELECT has_table_privilege('brand_knowledge_runtime','public.brand_discoveries','DELETE') allowed")).rows[0].allowed, false);
  const id = randomUUID(), other = randomUUID();
  const create = brandId => createWorkspaceBrand({ db, email, input: { id: brandId, name: 'Unreviewed brand', workspace_id: workspaceId } });
  const { brand } = await create(id);
  await create(other);
  const description = 'We restore hand tools for local workshops.';
  let modelCalls = 0, waitForModel;
  const enrich = require('../../api/enrich-brand-profile').createHandler({
    logDiagnostic() {},
    fetch: async () => {
      modelCalls += 1;
      await waitForModel?.();
      return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
        fields: { brandCore: { classification: 'user_provided', value: description, evidence: [{ sourceId: 'user', excerpt: description }] } }
      }) } }] }));
    }
  });
  const brandHandler = require('../../api/brands/[id]');
  const read = require('../../api/brands/[id]/discovery');
  const preview = require('../../api/brands/[id]/write-preview');
  const fetchImpl = async (path, init = {}) => {
    const url = new URL(path, 'http://localhost');
    const handlers = url.pathname === '/api/enrich-brand-profile' ? enrich : url.pathname.endsWith('/discovery') ? read
      : url.pathname.endsWith('/write-preview') ? preview : brandHandler;
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([key, value]) => [key.toLowerCase(), value]));
    const req = { method: init.method || 'GET', query: { id: url.pathname.split('/')[3], ...Object.fromEntries(url.searchParams) },
      body: init.body && JSON.parse(init.body), headers: { ...headers, ...sessionToken(init.email || email) } };
    const res = { statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(data) { this.data = data; return this; } };
    await handlers(req, res);
    return { status: res.statusCode, ok: res.statusCode === 200, json: async () => res.data };
  };
  const endpoint = (target, revision, workspace = workspaceId) => `/api/brands/${target}/discovery?workspaceId=${workspace}&revision=${revision}`;
  const request = (extra = {}) => fetchImpl('/api/enrich-brand-profile', { method: 'POST', body: JSON.stringify({
    action: 'draft', discovery: 'website-first', brandId: id, workspaceId, revision: 1, description, ...extra
  }) });
  assert.equal((await request({ workspaceId: randomUUID() })).status, 403);
  assert.equal(modelCalls, 0);
  const newSession = value => setup.createSession({
    brand: value, creationJourney: true, language: () => 'en', getContext: () => ({ workspaceId, brandId: id, authorized: true }),
    fetchImpl, requestId: randomUUID, confirmReview: async () => true, onSave() {}, validateBrand: value => value.id === id
  });
  let session = newSession(brand);
  assert(await session.discover({ description }), session.state.message);
  const first = session.state.discovery;
  assert(first.id);
  assert.equal(first.revision, 1);
  assert.equal((await (await fetchImpl('/api/brands/'+id)).json()).brand_core.brandCore, '');
  const loaded = await fetchImpl(endpoint(id, 1));
  assert.equal(loaded.status, 200);
  assert.equal((await loaded.json()).discovery.draft.fields.brandCore.evidence[0].excerpt, description);
  assert.equal((await (await fetchImpl(endpoint(other, 1))).json()).discovery, null);
  assert.equal((await fetchImpl(endpoint(id, 1, randomUUID()))).status, 403);

  session = newSession(brand);
  await session.loadDiscovery();
  assert.equal(session.state.enrichment.fields.brandCore.value, description);
  session.state.creationName = 'Reviewed workshop';
  assert(await session.approveIdentity('name'), session.state.message);
  assert.equal(session.state.brand.revision, 2);
  const updated = (await (await fetchImpl(endpoint(id, 2))).json()).discovery;
  assert.equal(updated.review.name, 'accepted');
  assert.equal(updated.draft.revision, 2);
  const initials = await fetchImpl(endpoint(id, 2), { method: 'POST', body: JSON.stringify({ action: 'initials', discoveryId: first.id }) });
  assert.equal(initials.status, 200);
  assert.equal((await (await fetchImpl(endpoint(id, 2))).json()).discovery.review.logo, 'initials');
  assert(await session.decideEnrichment('brandCore', 'accepted'), session.state.message);

  session = newSession(session.state.brand);
  await session.loadDiscovery();
  assert.equal(session.state.brand.brand_core.brandCore, description);
  assert.equal(session.state.enrichment.fields.brandCore, undefined);
  assert.equal(session.state.discovery.revision, 3);
  assert.equal((await request()).status, 409);
  const changed = require('../../brand-write-contract').command(session.state.brand, { name: 'Independent update' }, workspaceId);
  await require('../../api/_brand-knowledge-write').write({ db, user: { email }, brandId: id, input: changed });
  const stale = (await (await fetchImpl(endpoint(id, 4))).json()).discovery;
  assert.equal(stale.stale, true);
  assert.equal(stale.draft, null);
  assert.equal((await request({ revision: 4 })).status, 200);
  const newer = (await (await fetchImpl(endpoint(id, 4))).json()).discovery;
  assert.notEqual(newer.id, first.id);
  assert.equal(newer.stale, false);
  assert.equal((await (await fetchImpl('/api/brands/'+id)).json()).brand_core.brandCore, description);

  const brandRow = (await db.query('SELECT * FROM brands WHERE id=$1', [id])).rows[0];
  assert.equal(await discovery.save(db, brandRow, randomUUID(), new Date(0), {}, true), null);
  await root.query("UPDATE brand_discoveries SET researched_at=now()-interval '31 days' WHERE brand_id=$1", [id]);
  assert.equal((await (await fetchImpl(endpoint(id, 4))).json()).discovery.stale, true);

  const editor = 'discovery-editor@example.test', editorId = randomUUID();
  await root.query("INSERT INTO app_identities(id,canonical_email,status,revision) VALUES($1,$2,'active',1)", [editorId, editor]);
  await root.query("INSERT INTO workspace_memberships(workspace_id,identity_id,status,role) VALUES($1,$2,'accepted','member')", [workspaceId, editorId]);
  await root.query("INSERT INTO brand_members(brand_id,email,role) VALUES($1,$2,'editor')", [id, editor]);
  assert.equal((await fetchImpl(endpoint(id, 4), { email: editor })).status, 200);
  await root.query('DELETE FROM workspace_memberships WHERE workspace_id=$1 AND identity_id=$2', [workspaceId, editorId]);
  assert.equal((await fetchImpl(endpoint(id, 4), { email: editor })).status, 403);
  assert.equal((await fetchImpl('/api/enrich-brand-profile', { method: 'POST', email: editor, body: JSON.stringify({
    action: 'draft', discovery: 'website-first', brandId: id, workspaceId, revision: 4, description
  }) })).status, 403);
  await root.query('DELETE FROM brand_members WHERE brand_id=$1 AND email=$2', [id, editor]);

  let started, release;
  const modelStarted = new Promise(resolve => { started = resolve; });
  const proceed = new Promise(resolve => { release = resolve; });
  waitForModel = async () => { started(); await proceed; };
  const pending = request({ revision: 4 });
  try {
    await modelStarted;
    const active = await (await fetchImpl('/api/brands/'+id)).json();
    const racing = require('../../brand-write-contract').command(active, { name: 'Latest workshop' }, workspaceId);
    await require('../../api/_brand-knowledge-write').write({ db, user: { email }, brandId: id, input: racing });
  } finally { release(); }
  assert.equal((await pending).status, 409);
  assert.equal((await (await fetchImpl(endpoint(id, 5))).json()).discovery.id, newer.id);

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await lifecycle({ client, email, brandId: id, command: {
      contract: 'canonical-brand-write/v1', operation: 'delete', mutation_id: randomUUID(), workspace_id: workspaceId,
      expected_revision: '5', expected_logo_revision: 0, confirmation_name: 'Latest workshop'
    } });
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  assert.equal((await root.query('SELECT * FROM brand_discoveries WHERE brand_id=$1', [id])).rowCount, 0);
};

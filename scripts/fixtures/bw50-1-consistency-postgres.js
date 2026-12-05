'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { core, invoke } = require('../check-bw50-1-brand-dna-consistency');
const { adopt, KEY } = require('../../brand-enrichment-contract');
const { command } = require('../../brand-write-contract');

module.exports = async function checkConsistency({ db, root, email, workspaceId, boardId }) {
  const write = require('../../api/_brand-knowledge-write');
  const brandId = randomUUID();
  const initialCore = core('en');
  await write.create({ client: db, email, brandId, workspaceId, name: 'Northstar Toolworks', core: initialCore });
  const profile = async () => (await db.query('SELECT name,revision,brand_core FROM public.brands WHERE id=$1', [brandId])).rows[0];
  const historyCount = async () => (await root.query('SELECT count(*)::int AS n FROM public.brand_knowledge_history WHERE brand_id=$1', [brandId])).rows[0].n;
  const snapshot = async () => (await db.query('SELECT brand_core_snapshot FROM public.boards WHERE id=$1', [boardId])).rows[0].brand_core_snapshot;
  const before = await profile(), board = await snapshot(), events = await historyCount();
  const { status, payload } = await invoke({ load: path => require('../../' + path) }, {
    intent: 'dna_consistency', action: 'draft', brandId, workspaceId, language: 'en', revision: Number(before.revision)
  }, { email });
  assert.equal(status, 200);
  assert.equal(await historyCount(), events);
  assert.deepEqual(await profile(), before);

  const next = adopt(before.brand_core, payload, 'toneOfVoice', 'accepted', payload.fields.toneOfVoice.value);
  const { [KEY]: evidence, ...fields } = next;
  const input = command(before, { name: before.name, brand_core: fields }, workspaceId, 'profile_edit');
  input.changes.push({ path: '/brand_core/' + KEY, action: 'add', expected: { exists: false }, value: evidence });
  const request = { db, user: { email }, brandId, input };
  await assert.rejects(() => write.write(request), error => error.code === 'DESTRUCTIVE_REVIEW_REQUIRED');
  const forged = structuredClone(input);
  forged.changes.at(-1).value.fields.toneOfVoice.dnaFingerprint = '0'.repeat(64);
  await assert.rejects(() => write.write({ ...request, input: forged, preview: true }), error => error.code === 'STALE_UPDATE');
  const preview = await write.write({ ...request, preview: true });
  assert.equal(preview.requires_review, true);
  const committed = await write.write({ ...request, token: preview.review_token });
  assert.equal(committed.replay, false);
  const readback = await profile();
  assert.equal(Number(readback.revision), Number(before.revision) + 1);
  assert.deepEqual(readback.brand_core, next);
  assert.deepEqual(readback.brand_core.brandDNA, initialCore.brandDNA);
  assert.deepEqual(await snapshot(), board);
  assert.equal((await write.write({ ...request, token: preview.review_token })).replay, true);
  assert.equal(await historyCount(), events + 1);
};

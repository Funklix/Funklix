'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { enrich } = require('../api/_brand-enrichment');
const { createHandler } = require('../api/enrich-brand-profile');
const { assess } = require('../api/_brand-enrichment-quality');
const contract = require('../brand-enrichment-contract');
const fixtures = require('./fixtures/bw47-5-field-quality.json');

const brand = {
  id: '11111111-1111-4111-8111-111111111111', revision: 7,
  name: 'Fixture', brand_core: { customTiles: [] }
};
const base = { brandId: brand.id, workspaceId: '22222222-2222-4222-8222-222222222222', revision: 7 };

function model(fields) {
  return { ok: true, status: 200, json: async () => ({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ fields }) } }]
  }) };
}
const item = (value, excerpt = fixtures.en.description.slice(0, 126)) =>
  ({ value, classification: 'ai_interpretation', evidence: [{ sourceId: 'user', excerpt }] });

async function request(input, fetch, overrides = {}) {
  const events = [], headers = {};
  const req = Object.assign(new EventEmitter(), {
    method: 'POST', body: { ...base, action: 'suggest', field: 'values', description: fixtures.en.description, ...input }
  });
  const res = Object.assign(new EventEmitter(), {
    setHeader(name, value) { headers[name] = value; },
    status(status) { this.statusCode = status; return this; },
    json(body) { this.body = body; return this; }
  });
  const options = {
    fetch: (...args) => fetch(req, ...args), authorize: async () => brand, getSessionUser: () => ({ email: 'owner@example.test' }),
    logDiagnostic: event => events.push(event), ...overrides
  };
  await createHandler(options)(req, res);
  return { ...res, events, headers };
}

async function deterministic() {
  const fieldKeys = Object.keys(contract.validators).filter(key => key !== 'brandAssets').sort();
  for (const [language, fixture] of Object.entries(fixtures)) {
    assert.deepEqual(Object.keys(fixture.fields).sort(), fieldKeys);
    const excerpts = [{ excerpt: fixture.description }];
    for (const [key, [good, wrong]] of Object.entries(fixture.fields)) {
      const context = { language, sources: excerpts, evidence: excerpts, name: 'Fixture' };
      assert.deepEqual(assess(key, good, context), [], language + ' ' + key);
      assert(assess(key, wrong, context).some(issue => ['field_semantic_mismatch', 'field_purpose_review'].includes(issue)), language + ' ' + key);
    }
  }
  for (const value of ['Speed — Real-time video clips for broadcasters.', 'Care — We offer sports clipping.', 'Quality\nInnovation']) {
    assert(assess('values', value, { language: 'en' }).includes('field_semantic_mismatch'));
  }
  assert.deepEqual(assess('values', 'Repair before replacement.', { language: 'en' }), []);
  assert(assess('vision', fixtures.en.fields.brandCore[0], { language: 'en', comparisonValues: { brandCore: fixtures.en.fields.brandCore[0] } }).includes('field_semantic_mismatch'));
  assert(assess('brandVoiceExamples', { good: 'Our award-winning workshop saves riders 50% on maintenance.', avoid: 'Please see us.' }, { language: 'en' }).includes('claim_grounding_review'));

  const [good, wrong] = fixtures.en.fields.values;
  const tldr = await request({ action: 'draft', field: undefined, description: wrong },
    async () => model({ values: item(wrong, wrong) }));
  assert.equal(tldr.body.fields.values.outcome, 'quality_withheld');
  assert.equal(tldr.body.fields.values.evidence[0].excerpt, wrong);
  let calls = 0;
  const fixed = await request({ section: 'brand_foundation', targetFields: ['values'] }, async (_req, _url, init) => {
    calls++;
    const payload = JSON.parse(init.body);
    assert.deepEqual(Object.keys(payload.response_format.json_schema.schema.properties.fields.properties), ['values']);
    if (calls === 2) {
      assert(payload.messages.at(-1).content.includes('previous draft failed'));
      assert(!payload.messages.at(-1).content.includes(wrong));
    }
    return model({ values: item(calls === 1 ? wrong : good) });
  });
  assert.equal(calls, 2);
  assert.equal(fixed.body.fields.values.value, good);
  assert.equal(fixed.body.fields.values.classification, 'ai_interpretation');
  assert.deepEqual(fixed.events.map(e => e.code), [
    'REQUEST_ACCEPTED', 'INFERENCE_STARTED', 'MODEL_RETURNED', 'RESPONSE_PARSED', 'VALIDATION_FAILED',
    'REPAIR_ATTEMPTED', 'INFERENCE_STARTED', 'MODEL_RETURNED', 'RESPONSE_PARSED', 'VALIDATION_PASSED',
    'REPAIR_SUCCEEDED', 'PROPOSAL_DELIVERED', 'DRAFT_READY'
  ]);
  assert(fixed.events.every(e => e.requestId === fixed.headers['X-Request-ID']));
  assert(!JSON.stringify(fixed.events).includes(fixtures.en.description.slice(0, 25)));

  calls = 0;
  const withheld = await request({}, async () => { calls++; return model({ values: item(wrong) }); });
  assert.equal(calls, 2);
  assert.equal(withheld.body.fields.values.outcome, 'quality_withheld');
  assert(!withheld.events.some(e => e.code === 'PROPOSAL_DELIVERED'));
  assert.throws(() => contract.adopt(brand.brand_core, withheld.body, 'values', 'accepted', wrong));
  const repairFailure = await request({}, async () => ++calls % 2 ? model({ values: item(wrong) }) : { ok: false, status: 503 });
  assert.equal(repairFailure.body.fields.values.outcome, 'quality_withheld');
  assert(repairFailure.events.some(e => e.code === 'REPAIR_FAILED' && e.category === 'PROVIDER_UNAVAILABLE'));

  calls = 0;
  const partial = await request({ action: 'draft', field: undefined, section: 'brand_foundation', targetFields: ['values', 'brandCore'] },
    async () => { calls++; return model({ values: item(wrong), brandCore: item(fixtures.en.fields.brandCore[0]) }); });
  assert.equal(calls, 1);
  assert.equal(partial.body.fields.brandCore.outcome, 'suggestion');
  assert.equal(partial.body.fields.values.outcome, 'quality_withheld');

  const missing = await request({}, async () => model({}));
  assert.equal(missing.body.fields.values.outcome, 'no_value_generated');
  assert(missing.body.questions.some(q => q.id === 'values'));
  assert(missing.events.some(e => e.code === 'PROPOSAL_WITHHELD'));
  const irrelevantEvidence = await request({ description: '' }, async () => model({ values: item(good, 'inaccessible') }));
  assert.equal(irrelevantEvidence.body.fields.values.outcome, 'no_usable_evidence');
  const unsupported = await request({ field: 'founder_story' }, async () => assert.fail('Unsupported field must not infer'));
  assert.equal(unsupported.body.code, 'INVALID_INPUT');

  const saved = { ...brand, brand_core: { customTiles: [{ moduleType: 'values', content: good }] } };
  const adequate = await request({ intent: 'improve' }, async () => model({ values: { classification: 'no_improvement', value: null, evidence: [] } }),
    { authorize: async () => saved });
  assert.equal(adequate.body.fields.values.outcome, 'no_improvement');
  assert.deepEqual(adequate.body.fields.values.originalValue, good);
  let checks = 0;
  calls = 0;
  const revoked = await request({}, async () => { calls++; return model({ values: item(wrong) }); }, {
    authorize: async () => {
      if (++checks > 1) throw Object.assign(new Error(), { code: 'PERMISSION_DENIED' });
      return brand;
    }
  });
  assert.equal(calls, 1);
  assert.equal(revoked.body.code, 'PERMISSION_DENIED');
  assert.deepEqual(Object.keys(revoked.body.diagnostics), ['requestId']);
  const aborted = await request({}, async req => { req.emit('aborted'); return model({ values: item(good) }); });
  assert.equal(aborted.body.code, 'REQUEST_CANCELLED');
  assert(!aborted.events.some(e => e.code === 'PROPOSAL_DELIVERED'));
  console.log('BW-47.5 PASS: 12 field contracts in EN/DE, TLDR Values, claims, no evidence, retain saved, bounded repair, scope, diagnostics, revocation and cancellation. Fixture-backed inference.');
}

async function live(language) {
  if (!Object.hasOwn(fixtures, language) || !process.env.OPENAI_API_KEY) {
    throw new Error('Live mode requires --live en or --live de and OPENAI_API_KEY. No inference was requested.');
  }
  const fixture = fixtures[language];
  const draft = await enrich(brand, { ...base, action: 'draft', language, description: fixture.description });
  for (const key of Object.keys(fixture.fields)) {
    const field = draft.fields[key];
    console.log(JSON.stringify({ field: key, outcome: field.outcome, value: field.value, classification: field.classification,
      citationCount: field.evidence.length, flags: draft.diagnostics.fieldIssues.filter(issue => issue.fieldKey === key).map(issue => issue.category) }));
  }
}

const args = process.argv.slice(2);
const run = !args.length ? deterministic : args.length === 2 && args[0] === '--live'
  ? () => live(args[1]) : () => { throw new Error('Use no arguments for fixtures or --live en|de for one real request.'); };
Promise.resolve().then(run).catch(error => { console.error(error instanceof assert.AssertionError ? error : error.code || error.message); process.exitCode = 1; });

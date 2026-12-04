'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { runtime, B, W, EMAIL, clone } = require('./fixtures/bw36-13r5-local-runtime');
const { enrich } = require('../api/_brand-enrichment');
const { adviceCore, dnaFingerprint } = require('../api/_approved-brand-dna');
const { consistencyFields, isSuggestion, adopt, KEY } = require('../brand-enrichment-contract');
const writes = require('../brand-write-contract');
const { createSession } = require('../brand-profile-setup');
const qualityFixtures = require('./fixtures/bw47-5-field-quality.json');

const fixture = {
  en: {
    description: 'We restore hand tools for independent workshops and teach their owners how to maintain them.',
    voice: 'Explain each repair choice in plain language',
    tone: ['Clear', 'Patient'], message: 'Keep familiar tools working for longer.',
    values: 'Repair before replacement. Explain the trade-off before recommending a new part.',
    suggestion: ['Clear and patient when outlining repair choices', 'Direct about the limits of a repair'],
    rationale: 'Independent workshop owners need to weigh repair choices quickly. A direct explanation pairs the clarity you already use with the practical teaching in your DNA.',
    aligned: 'Helping owners keep the tools they know fits your focus on explaining repair choices.'
  },
  de: {
    description: 'Wir restaurieren Handwerkzeuge für freie Werkstätten und zeigen ihren Inhabern, wie sie die Werkzeuge pflegen.',
    voice: 'Jede Reparaturentscheidung verständlich erklären',
    tone: ['Verständlich', 'Geduldig'], message: 'Vertraute Werkzeuge länger nutzen.',
    values: 'Reparatur hat Vorrang — Wir erklären Reparaturmöglichkeiten vor dem Teiletausch.',
    suggestion: ['Reparaturmöglichkeiten verständlich und geduldig erklären', 'Grenzen einer Reparatur direkt benennen'],
    rationale: 'Freie Werkstätten müssen Reparaturen schnell abwägen. Eine direkte Erklärung verbindet eure verständliche Tonalität mit dem praktischen Wissen aus eurer DNA.',
    aligned: 'Vertraute Werkzeuge länger zu nutzen passt zu eurem Anspruch, Reparaturentscheidungen verständlich zu erklären.'
  }
};

function core(language) {
  const data = fixture[language];
  return {
    brandCore: data.description, toneOfVoice: data.tone, messagingPillars: [data.message],
    brandDNA: { userApproved: true, primaryArchetype: 'Creator', secondaryArchetype: 'Sage', recommendedVoice: data.voice,
      signals: { toneSignals: [data.voice] }, legacyDetails: 'preserve this legacy attribute',
      avatar: { userApproved: true, imageUrl: 'https://example.test/workshop-avatar.png', prompt: 'private image prompt' } }
  };
}

function modelFields(language) {
  const data = fixture[language];
  const dna = { sourceId: 'dna:recommendedVoice:0', excerpt: data.voice };
  const profile = { sourceId: 'profile:brandCore', excerpt: data.description };
  const find = (classification, value, evidence, explanation = data.rationale) => ({ classification, value, evidence, explanation, limitation: '' });
  return {
    values: find('opportunity', data.values, [dna, profile]),
    toneOfVoice: find('potential_tension', data.suggestion, [dna, { sourceId: 'profile:toneOfVoice', excerpt: data.tone[0] }]),
    messagingPillars: find('aligned', null, [dna, { sourceId: 'profile:messagingPillars', excerpt: data.message }], data.aligned),
    contentGuidelines: null, dosAndDonts: null, brandVoiceExamples: null
  };
}

function providerResponse(fields) {
  return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ fields }) } }] }) };
}

function body(language, revision) {
  return { action: 'draft', intent: 'dna_consistency', brandId: B, workspaceId: W, revision, language };
}

async function invoke(r, input, { signed = true, email = EMAIL, onProvider, onRequest, fields = modelFields(input.language), signal } = {}) {
  let calls = 0;
  const auth = r.load('api/_auth-session.js');
  const req = Object.assign(new EventEmitter(), { method: 'POST', body: input,
    headers: signed ? { cookie: 'funklix_session=' + auth.createSessionToken({ email }) } : {} });
  const res = Object.assign(new EventEmitter(), { setHeader() {}, status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = clone(payload); return this; } });
  const abort = () => req.emit('aborted');
  signal?.addEventListener('abort', abort, { once: true });
  const handler = r.load('api/enrich-brand-profile.js').createHandler({ logDiagnostic() {},
    fetch: async (url, init) => {
      calls++;
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      onRequest?.(JSON.parse(init.body));
      await onProvider?.(req);
      return providerResponse(fields);
    }, researchDomain() { assert.fail('A consistency review must not request website research'); } });
  try { await handler(req, res); }
  finally { signal?.removeEventListener('abort', abort); }
  return { status: res.statusCode, payload: res.body, calls };
}

async function deterministic() {
  for (const language of ['en', 'de']) {
    const r = runtime();
    const brand = r.db.brands[0];
    brand.brand_core = core(language);
    const input = body(language, brand.revision);
    const before = clone(r.db.boards);
    const send = options => invoke(r, input, options);
    const good = await send({ onRequest: request => {
      const schema = request.response_format.json_schema.schema.properties.fields;
      assert.deepEqual(Object.keys(schema.properties), consistencyFields);
      assert.equal(request.store, false);
      assert(!request.messages[1].content.includes('private image prompt'));
      assert(!request.messages[1].content.includes('legacyDetails'));
    } });
    assert.equal(good.status, 200);
    assert.equal(good.calls, 1);
    assert.equal(good.payload.dnaFingerprint, dnaFingerprint(brand.brand_core));
    assert.equal(good.payload.workspaceId, W);
    assert.equal(good.payload.fields.values.value, fixture[language].values);
    assert.deepEqual(good.payload.fields.toneOfVoice.value, fixture[language].suggestion);
    assert.equal(good.payload.fields.messagingPillars.finding, 'aligned');
    assert.equal(good.payload.fields.contentGuidelines.finding, 'insufficient_evidence');
    assert.equal(good.payload.fields.values.evidence[0].origin, 'approved_brand_dna');
    assert(good.payload.fields.values.evidence.every(entry => !entry.url));
    assert.equal(r.db.history.length, 0);
    assert.deepEqual(clone(r.db.boards), before);
    assert.deepEqual(brand.brand_core, core(language));

    const fields = modelFields(language);
    fields.values.value = qualityFixtures[language].fields.values[1];
    fields.toneOfVoice.evidence[0] = { ...fields.toneOfVoice.evidence[0], excerpt: 'fabricated DNA detail' };
    const withheld = await send({ fields });
    assert.equal(withheld.payload.fields.values.outcome, 'quality_withheld');
    assert.equal(withheld.payload.fields.toneOfVoice.finding, 'insufficient_evidence');
    assert(!Object.values(withheld.payload.fields).some(isSuggestion));
    const archetypeOnly = modelFields(language);
    archetypeOnly.values.evidence[0] = { sourceId: 'dna:primaryArchetype:0', excerpt: 'Creator' };
    assert.equal((await send({ fields: archetypeOnly })).payload.fields.values.finding, 'insufficient_evidence');
    const noImprovement = modelFields(language);
    noImprovement.messagingPillars.classification = 'no_improvement';
    assert.equal((await send({ fields: noImprovement })).payload.fields.messagingPillars.finding, 'no_improvement');
    const concrete = modelFields(language);
    for (const key of ['contentGuidelines', 'dosAndDonts', 'brandVoiceExamples']) {
      concrete[key] = { ...concrete.values, value: qualityFixtures[language].fields[key][0] };
    }
    concrete.messagingPillars = { ...concrete.values, value: qualityFixtures[language].fields.messagingPillars[0] };
    const communication = await send({ fields: concrete });
    for (const key of ['messagingPillars', 'contentGuidelines', 'dosAndDonts', 'brandVoiceExamples']) assert(isSuggestion(communication.payload.fields[key]), key);
    concrete.messagingPillars.value = concrete.toneOfVoice.value;
    const duplicate = await send({ fields: concrete });
    assert.deepEqual(duplicate.payload.fields.messagingPillars.qualityIssues, ['duplicate_suggestion']);
    const crossField = { ...modelFields(language), brandAssets: null };
    assert.equal((await send({ fields: crossField })).payload.code, 'INVALID_AI_OUTPUT');

    for (const inputOverride of [{ workspaceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, { brandId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
      { description: 'Untrusted browser context' }, { revision: brand.revision + 1 }]) {
      const rejected = await invoke(r, { ...input, ...inputOverride });
      assert.equal(rejected.calls, 0);
      assert(rejected.status >= 400);
    }
    assert.equal((await send({ signed: false })).status, 401);
    for (const [key, invalid] of [['identityStatus', 'inactive'], ['membershipStatus', 'pending']]) {
      const saved = r.db[key]; r.db[key] = invalid;
      const no = await send();
      assert.equal(no.status, 403);
      assert.equal(no.calls, 0);
      r.db[key] = saved;
    }
    brand.owner_email = 'unrelated@example.test'; r.db.brandRole = 'viewer';
    assert.equal((await send()).status, 403);
    brand.owner_email = EMAIL; r.db.brandRole = null;
    assert.equal((await send({ onProvider: () => { r.db.membershipStatus = 'pending'; } })).status, 403);
    r.db.membershipStatus = 'accepted';
    assert.equal((await send({ onProvider: () => { brand.brand_core.brandDNA.recommendedVoice += '!'; } })).status, 409);
    assert.equal((await send({ onProvider: () => { brand.brand_core.toneOfVoice = []; } })).status, 409);
    assert.equal((await send({ onProvider: req => req.emit('aborted') })).status, 499);

    brand.brand_core.brandDNA = { userApproved: true, primaryArchetype: 'Sage' };
    const minimal = await send({ fields: Object.fromEntries(consistencyFields.map(key => [key, null])) });
    assert.equal(minimal.status, 200);
    assert(!Object.values(minimal.payload.fields).some(isSuggestion));
    for (const dna of [undefined, { primaryArchetype: 'Unapproved draft', userApproved: false }]) {
      brand.brand_core.brandDNA = dna;
      const prerequisite = await send();
      assert.equal(prerequisite.payload.code, 'APPROVED_DNA_REQUIRED');
      assert.equal(prerequisite.calls, 0);
      assert(!Object.hasOwn(adviceCore(brand.brand_core), 'brandDNA'));
    }
    assert.equal(adviceCore(core(language)).brandDNA.recommendedVoice, fixture[language].voice);
    assert(!Object.hasOwn(adviceCore(core(language)).brandDNA, 'avatar'));
  }
  await protectedAdoption();
  await sessionIsolation();
  console.log('BW-50.1 server checks passed for English and German using fictional provider responses.');
}

async function protectedAdoption() {
  const r = runtime();
  const brand = r.db.brands[0];
  brand.brand_core = core('en');
  brand.brand_core[KEY] = { version: 'brand-enrichment/v1', fields: {
    toneOfVoice: { decision: 'accepted', value: brand.brand_core.toneOfVoice, evidence: [{ excerpt: 'Earlier accepted citation' }] }
  }, inputs: {} };
  const { payload } = await invoke(r, body('en', brand.revision));
  const field = 'toneOfVoice';
  const path = '/api/brands/' + B;
  const next = adopt(brand.brand_core, payload, field, 'accepted', payload.fields[field].value);
  assert.equal(next[KEY].fields[field].previousAcceptance.evidence[0].excerpt, 'Earlier accepted citation');
  const command = writes.command(brand, { ...brand, brand_core: next }, W, 'profile_edit');
  command.changes = command.changes.filter(change => !change.path.startsWith('/brand_core/' + KEY));
  command.changes.push({ path: '/brand_core/' + KEY, action: 'replace',
    expected: { exists: true, value: brand.brand_core[KEY] }, value: next[KEY] });
  const unsigned = await r.request('PUT', path, command);
  assert.equal(unsigned.statusCode, 428);
  const inconsistent = clone(command);
  inconsistent.changes.at(-1).value.fields[field].dnaFingerprint = '0'.repeat(64);
  assert.equal((await r.request('POST', path + '/write-preview', inconsistent)).statusCode, 409);
  const { body: preview } = await r.request('POST', path + '/write-preview', command);
  assert.equal(preview.requires_review, true);
  assert.equal(r.db.history.length, 0);
  const headers = { 'x-brand-review': preview.review_token };
  assert.equal((await r.request('PUT', path, command, { email: 'unrelated@example.test' }, headers)).statusCode, 403);
  assert.equal((await r.request('PUT', path, command, { email: EMAIL }, headers)).statusCode, 200);
  assert.equal(r.db.history.length, 1);
  assert.equal((await r.request('PUT', path, command, { email: EMAIL }, headers)).statusCode, 200);
  assert.equal(r.db.history.length, 1);
}

async function sessionIsolation() {
  for (const change of [{ generation: 2 }, { brandId: 'other' }, { account: {} }, { workspaceId: 'other' }, { authorized: false }]) {
    const r = runtime();
    const brand = { ...r.db.brands[0], brand_core: core('en'), access: { role: 'owner', canEditCanonicalBrand: true } };
    r.db.brands[0].brand_core = brand.brand_core;
    const { payload } = await invoke(r, body('en', brand.revision));
    const context = { account: {}, generation: 1, brandId: B, workspaceId: W, authorized: true };
    let release, calls = 0;
    const pending = new Promise(resolve => { release = resolve; });
    const session = createSession({ brand, getContext: () => context, fetchImpl: async (url, init) => {
      assert.equal(url, '/api/enrich-brand-profile');
      assert.equal(init.method, 'POST');
      calls++;
      await pending;
      return { ok: true, json: async () => payload };
    } });
    const request = session.reviewConsistency();
    assert.equal(session.reviewConsistency(), request);
    Object.assign(context, change);
    release();
    assert.equal(await request, false);
    assert.equal(session.state.consistency, null);
    assert.equal(calls, 1);
  }
}

const liveFixtures = {
  workshop: language => ({ name: 'Northstar Toolworks', brand_core: core(language) }),
  cooperative: language => ({
    name: 'Juniper Food Cooperative',
    brand_core: {
      brandCore: language === 'de' ? 'Ein mitgliedereigener Lebensmittelladen. Mitglieder bringen Fragen zur Herkunft direkt ins Ladenteam ein.'
        : 'A member-owned grocery store. Members take questions about where food comes from directly to the shop team.',
      toneOfVoice: language === 'de' ? ['Einladend', 'Transparent über die Herkunft'] : ['Welcoming', 'Transparent about sourcing'],
      contentGuidelines: language === 'de' ? ['Nenne den Hof nur, wenn er auf der Lieferliste bestätigt ist.']
        : ['Name the farm only when it is confirmed on the delivery list.'],
      brandDNA: { userApproved: true, primaryArchetype: 'Everyman',
        recommendedVoice: language === 'de' ? 'Sprich Mitglieder nachbarschaftlich an und benenne offen, was noch unklar ist.'
          : 'Speak to members as neighbours and say openly when something remains uncertain.' }
    }
  })
};

async function live(language, scenario) {
  if (!Object.hasOwn(fixture, language) || !Object.hasOwn(liveFixtures, scenario) || !process.env.OPENAI_API_KEY) {
    throw new Error('Live evaluation needs --live en|de [workshop|cooperative] and OPENAI_API_KEY. No inference was requested.');
  }
  const brand = { id: B, workspace_id: W, revision: 1, ...liveFixtures[scenario](language) };
  const draft = await enrich(brand, body(language, 1));
  console.log('Live output for human evaluation of specificity, usefulness, language, grounding, cross-field consistency and restraint.');
  for (const [field, finding] of Object.entries(draft.fields)) console.log(JSON.stringify({ field, ...finding }));
}

if (require.main === module) {
  const [mode, language, scenario = 'workshop', ...extra] = process.argv.slice(2);
  const run = !mode ? deterministic : mode === '--live' && !extra.length ? () => live(language, scenario)
    : () => { throw new Error('Use no arguments or --live en|de [workshop|cooperative].'); };
  Promise.resolve().then(run).catch(error => { console.error(error); process.exitCode = 1; });
}

module.exports = { invoke, core, fixture };

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const vm = require('node:vm');
const { fixture } = require('./fixtures/bw36-20-database');
const { brands, questions } = require('./fixtures/bw52-2-r1-advisor-quality');
const { ctaEvidence } = require('../api/_ai-brain-evidence');
const { claimSources, qualityTask } = require('../api/_ai-brain-advice-quality');
const socialProposal = require('../ai-brain-social-proposal');

const baseline = '87bfd5e3dcc4994a753a79d22ab85b9650dd4c2f';
const revision = '2026-10-29T08:00:00.123Z';
const asObject = value => JSON.parse(JSON.stringify(value));
const social = (copy, answer = '', extra = {}) => ({ kind: 'draft', copy, answer, claims: [], alternative: '', ...extra });
const quote = (nodeId, field, text) => ({ nodeId, field, quote: text });
const diagnose = (answer, citations, counterexamples = [], kind = 'messaging', scope = 'asset') => ({
  answer, citations, counterexamples, kind, scope
});

function baselineModule(relative) {
  const filename = require.resolve('../' + relative);
  const module = { exports: {} };
  const source = execFileSync('git', ['show', baseline + ':' + relative], { encoding: 'utf8' });
  vm.runInNewContext(source, { module, exports: module.exports, require: createRequire(filename) }, { filename });
  return module.exports;
}

async function liveResponse(payload, key) {
  const result = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', signal: AbortSignal.timeout(25000), headers: {
      Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!result.ok) throw new Error('Evaluation stopped at provider HTTP ' + result.status);
  const data = await result.json();
  if (data.status !== 'completed') throw new Error('Evaluation stopped at provider status ' + data.status);
  const raw = data.output?.filter(item => item.role === 'assistant')
    .flatMap(item => item.content).filter(item => item.type === 'output_text').map(item => item.text).join('');
  return { raw, model: data.model, usage: data.usage };
}

async function run() {
  const live = process.argv.includes('--live');
  const compare = live || process.argv.includes('--compare');
  const key = process.env.BW52_2_R1_EVAL_OPENAI_API_KEY;
  if (live && !key) throw new Error('The fictional comparison requires a budget-authorized BW52_2_R1_EVAL_OPENAI_API_KEY for up to six calls.');
  const oldAdvice = compare && baselineModule('api/ai-brain/advice.js');
  const oldEvidence = compare && baselineModule('api/_ai-brain-evidence.js');
  const liveInputs = [];
  const f = await fixture({ goals: true, signedSession: true });
  const canvas = nodes => ({ nodes, edges: [] });
  async function setup(brand, persisted = brand.nodes) {
    await f.reset();
    f.env.AUTH_SECRET = 'fixture-bw52-r1';
    f.onRows = (_sql, result) => ({ ...result, rowCount: result.rows.length });
    await f.pg.query('UPDATE brands SET brand_core=$1 WHERE id=$2', [JSON.stringify({
      ...brand.profile, _profileEvidence: { fields: { brandVoiceExamples: { decision: 'rejected', value: 'REJECTED_TOKEN' } } }
    }), f.BRAND]);
    await f.pg.query('UPDATE boards SET brand_core_snapshot=$1, canvas_json=$2, updated_at=$3',
      [JSON.stringify(brand.snapshot), JSON.stringify(canvas(persisted)), revision]);
    await f.insert({ statement: 'Streamers previously discussed their recap choices.' });
    await f.insert({ statement: 'Streamers can auto-publish their clips. PENDING_TOKEN', status: 'proposed' });
  }

  async function ask(brand, question, envelope, extra = {}) {
    const before = f.calls.length;
    f.answer = typeof envelope === 'string' ? envelope : JSON.stringify(envelope);
    const result = await f.invoke({ question, canvas_context: canvas(brand.nodes), canvas_revision: revision,
      conversation_history: [], ...extra });
    assert.equal(result.statusCode, 200);
    assert.equal(f.calls.length, before + 1);
    const payload = f.calls.at(-1);
    assert.equal(payload.store, false);
    assert.equal(payload.max_output_tokens, 4096);
    assert(!payload.tools);
    const context = JSON.parse(payload.input[1].content.split('\n')[1]);
    assert(!JSON.stringify(payload.input).match(/PENDING_TOKEN|REJECTED_TOKEN/));
    assert(f.queries.every(item => /^(?:SELECT|BEGIN|SET LOCAL|COMMIT|ROLLBACK)\b/u.test(item.sql)));
    return { result: asObject(result.body), payload, context };
  }

  try {
    const [streamer, relay, porch] = brands;
    const ctas = streamer.nodes.map(ctaEvidence);
    assert(ctas[0].some(item => item.field === 'social.caption' && item.kind === 'possible_action'));
    assert(ctas[1].some(item => item.field === 'content' && item.kind === 'possible_action'));
    assert.deepEqual(ctas[2].map(item => item.field), ['cta', 'social.cta']);
    assert.equal(ctaEvidence(porch.nodes[1]).length, 0, 'A preview can be descriptive');
    assert(ctaEvidence(porch.nodes[0]).some(item => item.field === 'social.caption'), 'German free-text cue');

    await setup(streamer, [{ ...streamer.nodes[0], social: { caption: 'The old saved caption.' } }, streamer.nodes[1]]);
    const hero = quote('hero', 'social.caption', 'Here is what happened on stream this week.');
    const email = quote('email', 'content', 'Reply with your pick for the next recap.');
    const diagnosis = diagnose('Lead with chat’s reaction in the main post. Its opening could fit any weekly recap. The email already gives readers something specific to do, so I would keep that invitation.', [hero], [email]);
    const one = await ask(streamer, questions[0], diagnosis);
    liveInputs.push({ ...one, question: questions[0] });
    assert(one.result.answer.includes(hero.quote) && one.result.answer.includes(email.quote));
    assert.deepEqual(one.result.nodeReferences.map(ref => ref.nodeId), ['hero', 'email'], 'Identical titles retain distinct authorized links');
    assert.equal(one.context.copyEvidence[0].persistence['social.caption'], 'working');
    assert.equal(one.context.copyEvidence[0].persistence.status, 'saved');
    assert.equal(one.context.copyEvidence[1].persistence.content, 'saved');
    assert.equal(one.context.copyEvidence[2].persistence.cta, 'working');
    const invalid = [
      'The campaign has no clear direction.',
      { ...diagnosis, citations: [{ ...hero, quote: 'fabricated quote' }] },
      { ...diagnosis, scope: 'pattern' },
      { ...diagnosis, kind: 'cta', counterexamples: [] },
      { ...diagnosis, answer: 'All posts lack CTAs. Change the caption.', kind: 'cta' },
      { ...diagnosis, citations: [quote('hero', 'status', 'Draft')] }
    ];
    for (const candidate of invalid) {
      const rejected = await ask(streamer, questions[0], candidate);
      assert.equal(rejected.result.nodeReferences.length, 0);
      assert.match(rejected.result.answer, /substantiat/i);
    }
    const limited = await ask(streamer, questions[0], diagnose(
      'I can see the available caption, but I would need the intended campaign goal to decide whether to optimize for comments or recalls.', [hero], [], 'limited'));
    assert(limited.result.answer.includes(hero.quote));

    const history = [{ user: questions[0], assistant: one.result.answer }];
    const two = await ask(streamer, questions[1], social(streamer.firstCopy, 'The contrast between the play and the reaction gives streamers two concrete moments to pick from.'), {
      selected_node_id: 'hero', conversation_history: history
    });
    liveInputs.push({ ...two, question: questions[1], history: [...history], selectedNode: streamer.nodes[0] });
    assert(two.result.answer.startsWith(streamer.firstCopy));
    assert.deepEqual(two.context.advisorPersonality.examples, streamer.profile.brandVoiceExamples);
    assert.deepEqual(two.context.canonicalBrandCore.value.messagingPillars, streamer.profile.messagingPillars);
    assert(two.result.context.approved_learnings.items.some(item => item.statement.includes('recap')));
    const app = fs.readFileSync('app.js', 'utf8');
    const start = app.indexOf('function aiBrainContentAssets(');
    const assets = vm.runInNewContext(app.slice(start, app.indexOf('\nfunction ', start + 1)) + '\naiBrainContentAssets');
    const [eligible] = assets({ status: 'success', answer: two.result.answer });
    assert(eligible, 'The composed answer can enter the existing explicit Canvas handoff');
    assert.equal(socialProposal.recommend(eligible.text), 'Social Media Posting');
    assert.equal(eligible.text.trim(), streamer.firstCopy, 'The rationale stays outside the reusable copy');
    history.push({ user: questions[1], assistant: two.result.answer });

    const three = await ask(streamer, questions[2], social(streamer.revision, 'The round and the pause give the same idea sharper stakes.'), { conversation_history: history });
    liveInputs.push({ ...three, question: questions[2], history, selectedNode: null });
    assert(three.result.answer.startsWith(streamer.revision));
    assert.notEqual(three.result.answer, two.result.answer);
    assert(three.payload.input[0].content.includes('explicitly requested claim restraint'));
    assert(three.payload.input.filter(item => item.role === 'assistant').some(item => item.content === two.result.answer));
    const repeated = await ask(streamer, questions[2], social(streamer.firstCopy, '', { alternative: streamer.revision }), { conversation_history: history });
    assert(repeated.result.answer.startsWith(streamer.revision));
    for (const bad of ['The app transcribes your reactions.', 'Your replay uploads automatically.', 'You will never lose a clip.', 'Real-time editing is built in.']) {
      const recovered = await ask(streamer, questions[2], social(bad, '', { alternative: streamer.revision }), { conversation_history: history });
      assert(recovered.result.answer.startsWith(streamer.revision));
      assert(!recovered.result.answer.includes(bad));
    }

    const offer = streamer.profile.offer;
    const source = two.context.claimSources.find(item => item.text === offer);
    assert(source && source.type === 'offer');
    const explicit = await ask(streamer, questions[1], social(offer, '', { claims: [{ text: offer, sourceId: source.id }] }));
    assert.equal(explicit.result.answer, offer);
    const changed = await ask(streamer, questions[1], social('The demo marks moments for you.', '', { claims: [{ text: 'marks moments for you.', sourceId: source.id }] }));
    assert(!changed.result.answer.includes('marks moments for you'));
    const positioning = two.context.claimSources.find(item => item.type === 'positioning');
    const misattributed = await ask(streamer, questions[1], social(positioning.text, '', { claims: [{ text: positioning.text, sourceId: positioning.id }] }));
    assert(!misattributed.result.answer.includes(positioning.text));
    const factualPhrase = 'The fictional console exports captions in real time.';
    const module = { id: 'km_testapproved', moduleType: 'business_plan', moduleData: { businessPlan: {
      lifecycle: { status: 'accepted' },
      accepted: { acceptedAt: revision, revisionId: 'approved-1', structuredFacts: {
        confirmedFacts: [factualPhrase], assumptionsToValidate: ['No manual work needed.']
      } }
    } } };
    const accepted = claimSources({ brand_core: { customTiles: [module] } }, {});
    assert.equal(accepted.length, 1);
    assert.equal(accepted[0].text, factualPhrase);
    const check = f.load('api/_ai-brain-advice-quality.js');
    assert.equal(check.qualityAnswer({ raw: JSON.stringify(social(factualPhrase, '', {
      claims: [{ text: factualPhrase, sourceId: accepted[0].id }]
    })), task: { kind: 'copy' }, sources: accepted, language: 'en' }), factualPhrase);
    module.moduleData.businessPlan.lifecycle.status = 'draft';
    assert.equal(claimSources({ brand_core: { customTiles: [module] } }, {}).length, 0);

    await setup(relay);
    const four = await ask(relay, 'Rewrite our Social post headline and caption.', social(relay.firstCopy));
    assert(four.result.answer.startsWith(relay.firstCopy));
    assert.deepEqual(four.context.advisorPersonality.tone, relay.profile.toneOfVoice);
    assert.deepEqual(four.context.advisorPersonality.examples, relay.profile.brandVoiceExamples);
    const cta = await ask(relay, 'Review the CTAs in our campaign.', diagnose(
      'I would clarify the first landing-page line. The checklist CTA and email reply already establish distinct next steps.',
      [quote('checklist', 'landingPage.headerClaim', 'Make your work better.')],
      [quote('checklist', 'landingPage.cta', 'Read the checklist.'), quote('invite', 'content', 'Reply with your question.')], 'cta'));
    assert.equal(cta.result.nodeReferences.length, 2);

    await setup(porch);
    const deQuestion = 'Schreibe die Überschrift und den Beitragstext neu. Keine unbelegten Versprechen.';
    const five = await ask(porch, deQuestion, social(porch.firstCopy), { response_language: 'de' });
    assert(five.result.answer.startsWith(porch.firstCopy));
    assert(five.payload.input[0].content.includes('explicitly requested claim restraint'));
    assert.deepEqual(five.context.advisorPersonality.examples, porch.profile.brandVoiceExamples);
    const deHistory = [{ user: deQuestion, assistant: five.result.answer }];
    const de = await ask(porch, 'Mach es mutiger, ohne zu übertreiben.', social('Unser Studio garantiert dir in Echtzeit einen fertigen Entwurf.', '', {
      alternative: '## Der erste Strich darf schief sein\n\n**Beitragstext**\nBring mit, was auf deinem Tisch liegen blieb. Auch wenn es erst ein Anfang ist.'
    }), { response_language: 'de', conversation_history: deHistory });
    assert.match(de.result.answer, /erste Strich/);
    assert(!de.result.answer.includes('garantiert'));
    assert.equal(de.result.context.reference_resolution, 'conversation_history');
    assert.equal(qualityTask({ question: 'Review the CTAs in our campaign.', conversation: [], adviceMode: 'analyze_social_ctas' }), null);

    f.onProvider = () => f.pg.exec('DELETE FROM brand_members');
    f.answer = JSON.stringify(social(porch.firstCopy));
    const revoked = await f.invoke({ question: deQuestion, response_language: 'de', canvas_context: canvas(porch.nodes),
      canvas_revision: revision });
    assert.equal(revoked.statusCode, 409);
    assert(!revoked.body.answer);

    if (compare) {
      // The exact same fictional history is fixed for both sides of each pair.
      // Live mode reports real raw provider output AND the application response.
      for (const test of liveInputs) {
        const { copyEvidence, claimSources, ...context } = test.context;
        context.evidence = oldEvidence.prepareEvidence({ ...context.workingCanvas, selectedNode: test.selectedNode || null });
        const previous = { ...test.payload, input: oldAdvice.providerMessages({ context, conversation: test.history || [],
          language: 'en', question: test.question, approvedBrandLearnings: test.result.context.approved_learnings }) };
        const constraints = f.context.modelConstraints();
        const tokens = input => f.context.tokens(input, constraints);
        console.log(JSON.stringify({ kind: 'serialized-input-tokens', question: test.question,
          before: tokens(previous.input), after: tokens(test.payload.input) }));
        if (live) {
          const before = await liveResponse(previous, key);
          const after = await liveResponse(test.payload, key);
          const route = f.load('api/_ai-brain-advice-quality.js');
          const task = route.qualityTask({ question: test.question, conversation: test.history || [], adviceMode: 'general' });
          const answer = route.qualityAnswer({ raw: after.raw, task, nodes: test.context.workingCanvas.nodes,
            references: test.context.workingCanvas.nodeReferences, copyIndex: copyEvidence || [], sources: claimSources || [], language: 'en', conversation: test.history || [] });
          console.log(JSON.stringify({ question: test.question, before, after: { ...after, displayedAnswer: answer } }));
        }
      }
    }
    console.log('PASS BW-52.2 R1 SQL-backed Advice quality contracts for three fictional Brands, EN/DE, exact evidence, claims, references and handoffs. Mocked outputs do not establish live quality.');
  } finally { await f.pg.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });

'use strict';

const { fieldValue, COPY_FIELDS } = require('./_ai-brain-evidence');
const { projectAcceptedStrategyModule } = require('./_brand-brain-context');

const DRAFT = /\b(?:rewrite|rework|draft|rephrase|write|revise|redraft|turn .{1,60} into|umschreiben|umformulieren|überarbeiten|formulier\w*|schreib\w*|entwirf|entwerfen)\b/iu;
const COPY = /\b(?:headline|caption|copy|social(?:[- ]media)?[- ](?:post|posting)|marketing text|tagline|slogan|subject line|landing page|email|anzeigentext|überschrift|bildunterschrift|beitragstext|betreffzeile|werbetext|social[- ]media[- ]beitrag)\b/iu;
const REVISION = /\b(?:make (?:it|that|this)\b|(?:it|that) (?:bolder|shorter|stronger)|mach\w* (?:es|das)\b|(?:es|das) (?:mutiger|kürzer|stärker)|noch (?:mutiger|kürzer|stärker)|try again|one more version|(?:eine|noch eine) (?:andere|neue) variante)\b/iu;
const RESTRAINT = /\b(?:without (?:overpromis\w*|exaggerat\w*|invent\w*|mak\w* (?:new|unsupported)|add\w* (?:new|unsupported))|no (?:new |unsupported )?(?:product )?(?:claims|promises|guarantees)|(?:don't|do not) (?:exaggerate|overpromise|invent|make unsupported)|(?:only|stick to) (?:verified|confirmed|documented|the facts)|ohne (?:zu )?(?:übertreib\w*|unbelegt\w*|überzog\w*|ein versprechen)|keine (?:unbelegt\w*|überzog\w*|neuen? (?:versprechen|produkt))|nur (?:belegte|bestätigte|nachweisbare))\b/iu;
const ASSESS = /\b(?:weak\w*|improv\w*|audit|review|assess|diagnos\w*|analy[sz]\w*|evaluat\w*|missing|gaps?|schwäch\w*|verbesser\w*|bewert\w*|prüf\w*|analys\w*|lücken?|fehlt)\b/iu;
const MESSAGING = /\b(?:campaign|messaging|social posts?|captions?|headlines?|ctas?|calls? to action|kampagn\w*|botschaft\w*|beiträge|handlungsaufforderung\w*)\b/iu;

function qualityTask({ question, conversation, adviceMode }) {
  if (adviceMode === 'analyze_social_ctas') return null;
  if ((COPY.test(question) && (DRAFT.test(question) || /^(?:make|mach(?:e)?)\b/iu.test(question))) || (REVISION.test(question)
    && conversation.some(turn => (DRAFT.test(turn.user) || REVISION.test(turn.user)) && COPY.test(turn.user)))) {
    return { kind: 'copy', revision: REVISION.test(question), restraint: [question, ...conversation.map(turn => turn.user)].some(value => RESTRAINT.test(value)) };
  }
  if (ASSESS.test(question) && MESSAGING.test(question)) return { kind: 'diagnosis' };
  return null;
}

function claimSources(canonical, snapshot) {
  const sources = [];
  const add = (path, type, value) => {
    if (typeof value !== 'string' || !value.trim() || value.length > 700) return;
    sources.push({ id: 'B' + (sources.length + 1), path, type, text: value.trim() });
  };
  for (const [prefix, core] of [['canonicalBrandCore.value', canonical?.brand_core], ['boardBrandCore', snapshot]]) {
    if (!core) continue;
    for (const field of ['offer', 'coreOffer']) add(prefix + '.' + field, 'offer', core[field]);
    for (const field of ['brandCore', 'valueProposition']) add(prefix + '.' + field, 'positioning', core[field]);
    for (const [index, tile] of (Array.isArray(core.customTiles) ? core.customTiles : []).slice(0, 16).entries()) {
      if (sources.length >= 24) break;
      // Use the existing lifecycle gate. Only the original literal fact can be
      // used for a claim, since the normalizer may abbreviate its qualifiers.
      if (!projectAcceptedStrategyModule(tile)) continue;
      const isPlan = tile.moduleType === 'business_plan';
      const namespace = isPlan ? 'businessPlan' : 'marketResearch';
      const field = isPlan ? 'confirmedFacts' : 'userProvidedFacts';
      const value = tile.moduleData[namespace].accepted.structuredFacts?.[field];
      for (const [item, fact] of (Array.isArray(value) ? value : [value]).slice(0, 4).entries()) {
        add(prefix + '.customTiles.' + index + '.moduleData.' + namespace + '.accepted.structuredFacts.' + field + (Array.isArray(value) ? '.' + item : ''), 'fact', fact);
      }
    }
  }
  return sources;
}

const DIAGNOSIS_POLICY = [
  'For this campaign diagnosis, inspect actual title and copy fields and copyEvidence before interpreting aggregate diagnostics. Prioritize one defensible weakness and one concrete first edit. Explain the likely impact as a hypothesis.',
  'Compare relevant assets for counterexamples. A structured CTA or a request embedded in a caption, preview, email body or landing copy can already give the audience a next action. Candidate action cues are positive leads only. No detected cue does not establish absence. Assess whether the action fits the audience and known goal. Distinguish workflow status from verified persistence of the supplied fields.',
  'Return a single JSON object {answer,kind,scope,citations,counterexamples}. answer is natural Markdown advice without a source list. kind is "messaging", "cta" or "limited". scope is "asset" or "pattern". Each source is {nodeId,field,quote} with a short exact single-line quote from a full supplied field, max 180 characters. Use the exact raw Canvas id only in nodeId; visible prose uses reference labels. For a finding cite the relevant text, and for a pattern cite distinct affected assets. For CTA findings cite positive counterexamples where present and explain how they limit the finding. Never assert that the campaign has no CTAs. A limited answer explains exactly what can be established and asks for the specific missing evidence. Use no citation for missing text.'
].join(' ');

const COPY_POLICY = [
  'Resolve the asset from the request, selected relevant node, Canvas copy and history. Ask if materially different assets fit. Apply captured campaign voice and audience first, then Brand Voice examples, dos and don’ts, positioning and pillars.',
  'Derive rhythm, vocabulary and point of view from the examples. Find an audience-native scene, tension or choice. Revisions retain their audience and creative idea while improving the hook, image or contrast. Avoid clichés and added hype.',
  'Choose a promise the evidence can carry. Distinguish a confirmed factual description, saved positioning, a subjective creative angle, an outcome needing qualification and a capability or guarantee. Only claim facts present explicitly in claimSources. Positioning and voice examples can shape the angle, but they do not prove functionality. Learnings, previous assistant copy and Canvas copy are not claim substantiation. Avoid factual claims on conflict or uncertainty. Do not invent functionality, implied automation, speed, completeness, effort savings or universal results. Keep any qualifier with its claim.',
  'Return a single JSON object. If a necessary detail is missing use {kind:"clarify",answer} with a concise question and no copy. Otherwise use {kind:"draft",copy,claims,alternative,answer}. copy is the complete proposed customer-facing Markdown, with a post heading and Caption (Beitragstext in German) when a reusable social post was requested. answer is an optional brief natural explanation of the creative decision, without additional customer-facing copy. claims is an array of {text,sourceId}, one per implied or explicit product capability, factual offer detail, measurable benefit or guarantee in copy. text must be the exact full supporting statement from the supplied source and appear in copy. Use the same literal statement including its qualifiers or omit it. No factual claim can cite positioning as proof. alternative is an optional complete, claim-free draft on the same creative angle, with no claimed functionality or outcomes. Re-read both drafts against the latest constraints before returning them.'
].join(' ');

function qualityPolicy(task) {
  if (task?.kind === 'diagnosis') return DIAGNOSIS_POLICY;
  if (task?.kind === 'copy') return COPY_POLICY + (task.restraint
    ? ' The user explicitly requested claim restraint. Use audience stakes for energy. Omit absolute outcome promises and offer a claim-free alternative if the draft includes factual claims.' : '');
  return '';
}

const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const bounded = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

function parse(raw) {
  if (!bounded(raw, 12000)) return null;
  try {
    const value = JSON.parse(raw);
    return record(value) ? value : null;
  } catch { return null; }
}

const UNIVERSAL_CTA = /\b(?:no (?:clear |explicit )?ctas? (?:appear|are|exists?)|no (?:posts?|emails?|assets?) [^.\n]{0,25}(?:has|have|include\w*) (?:an? )?(?:ctas?|calls? to action)|(?:none|all|every) (?:of )?(?:the )?(?:posts?|emails?|assets?) [^.\n]{0,45}(?:without|lacks?|(?:has|have) no|missing) (?:an? )?(?:ctas?|calls? to action)|(?:keiner|keine) der (?:posts|beiträge|e-mails) [^.\n]{0,40}(?:cta|handlungsaufforderung))\b/iu;

function checkedCitations(items, nodes) {
  if (!Array.isArray(items) || items.length > 3) return null;
  const citations = [];
  for (const item of items) {
    if (!record(item) || !COPY_FIELDS.includes(item.field) || !bounded(item.quote, 180) || item.quote.trim().length < 3 || /[\r\n]/u.test(item.quote)) return null;
    const node = nodes.find(node => node.id === item.nodeId);
    if (!node || !fieldValue(node, item.field)?.includes(item.quote)) return null;
    citations.push({ ...item, node });
  }
  return citations;
}

function diagnosticAnswer(value, nodes, references, copyIndex, language) {
  if (!bounded(value?.answer, 4500) || !['messaging', 'cta', 'limited'].includes(value.kind)
    || !['asset', 'pattern'].includes(value.scope) || UNIVERSAL_CTA.test(value.answer)) return null;
  const citations = checkedCitations(value.citations, nodes);
  const counters = checkedCitations(value.counterexamples, nodes);
  if (!citations || !counters) return null;
  const copyCitation = citation => !['goal', 'status'].includes(citation.field);
  if (value.kind !== 'limited' && !citations.some(copyCitation)) return null;
  if (value.kind !== 'limited' && value.scope === 'pattern'
    && new Set(citations.filter(copyCitation).map(item => item.nodeId)).size < 2) return null;
  if (value.kind === 'cta') {
    const positives = copyIndex.flatMap(node => node.cta.map(item => ({ ...item, nodeId: node.nodeId })));
    const covers = positive => counters.some(item => item.nodeId === positive.nodeId
      && item.field === positive.field && item.quote.includes(positive.quote));
    const affected = new Set(citations.map(item => item.nodeId));
    const affectedWithCues = new Set(positives.filter(item => affected.has(item.nodeId)).map(item => item.nodeId));
    if (positives.length && !positives.some(covers)) return null;
    if ([...affectedWithCues].some(id => !positives.some(item => item.nodeId === id && covers(item)))) return null;
  }
  const lines = [...citations, ...counters].map(({ node, field, quote }) => {
    const label = references.find(item => item.nodeId === node.id)?.label;
    const name = label || (node.title || node.type || '').replace(/[\r\n]/gu, ' ').slice(0, 100);
    return '- ' + name + ' · ' + field + ' · “' + quote + '”';
  });
  const heading = language === 'de' ? '**Belege aus dem Canvas**' : '**Canvas evidence**';
  return [value.answer.trim(), ...(lines.length ? [heading + '\n' + [...new Set(lines)].join('\n')] : [])].join('\n\n');
}

// These are review cues in proposed copy. An exact substantiated use can pass.
// They are deliberately conservative and are not an entailment model.
const ABSOLUTE = /\b(?:never (?:miss|lose|worry|fail|drop)|always (?:works?|captures?|records?|gets?|saves?|delivers?|includes?|available)|guarantee\w*|every (?:moment|time|session|clip|result|customer)|no (?:effort|manual work)|garantier\w*|niemals (?:verpass\w*|verlier\w*)|nie (?:wieder|mehr)|immer (?:verfügbar|einsatzbereit|funktioniert)|jed(?:e|en|es) (?:mal|moment|clip)|ohne (?:aufwand|manuelle arbeit))\b|\b100\s*%/iu;
const RISK = /\b(?:automat\w*|effortless\w*|real[- ]time|instant(?:ly)?|seamless\w*|transcrib\w*|encrypt\w*|translat\w*|detects?|classifies|uploads?|publishes|eliminat\w*|unlimited|integrat\w* with|syncs?|supports?|records?|captures?|exports?|works with|saves? (?:time|hours?|money)|übertr[aä]g\w*|synchronisier\w*|per knopfdruck|in echtzeit|sofort|mühelos|nahtlos|unbegrenzt|unterstütz\w*|zeichnet [^.\n]{0,25} auf|exportier\w*|spart (?:zeit|stunden|geld))\b|\b\d+(?:[.,]\d+)?\s*(?:%|x\b|(?:ms|seconds?|minutes?|hours?|sekunden|minuten|stunden)\b)/iu;
const acceptedClaim = (claim, copy, sources, restraint) => {
  if (!record(claim) || !bounded(claim.text, 700) || !copy.includes(claim.text)) return false;
  const source = sources.find(item => item.id === claim.sourceId);
  if (!source || source.text !== claim.text || source.type === 'positioning') return false;
  return !ABSOLUTE.test(claim.text) || (source.type === 'fact' && !restraint);
};

const words = text => text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function draftAnswer(value, sources, restraint, language, priorDrafts) {
  const withNote = (copy, note) => {
    const label = language === 'de' ? '**Begründung:** ' : '**Rationale:** ';
    return note ? copy.trim() + '\n\n' + label + note.trim() : copy.trim();
  };
  if (value?.kind === 'clarify' && bounded(value.answer, 450) && value.answer.trim().endsWith('?') && !value.copy) return value.answer.trim();
  if (value?.kind !== 'draft' || !bounded(value.copy, 6500)) return null;
  const repeated = copy => priorDrafts.some(previous => words(previous).includes(words(copy)));
  const claims = value.claims;
  if (!repeated(value.copy) && Array.isArray(claims) && claims.length <= 8 && claims.every(claim => acceptedClaim(claim, value.copy, sources, restraint))) {
    const remaining = claims.reduce((copy, claim) => copy.split(claim.text).join(' '), value.copy);
    if (!ABSOLUTE.test(remaining) && !RISK.test(remaining)) {
      const note = bounded(value.answer, 1000) && !ABSOLUTE.test(value.answer) && !RISK.test(value.answer) ? value.answer.trim() : '';
      return withNote(value.copy, note);
    }
  }
  if (bounded(value.alternative, 4500) && !repeated(value.alternative) && !ABSOLUTE.test(value.alternative) && !RISK.test(value.alternative)
    && !(Array.isArray(claims) && claims.some(claim => bounded(claim?.text, 700) && value.alternative.includes(claim.text)))) {
    const note = language === 'de'
      ? 'Für ein konkretes Produktversprechen brauche ich einen bestätigten Beleg. Diese Fassung setzt auf die Perspektive der Zielgruppe.'
      : 'A specific product promise needs confirmed support. This version leads with the audience’s perspective.';
    return withNote(value.alternative, note);
  }
  return null;
}

function qualityAnswer({ raw, task, nodes, references, copyIndex, sources, language, conversation = [] }) {
  const value = parse(raw);
  if (task.kind === 'diagnosis') {
    return diagnosticAnswer(value, nodes, references, copyIndex, language) || (language === 'de'
      ? 'Aus den vorliegenden Canvas-Texten kann ich keine ausreichend belegte Hauptschwäche ableiten. Welchen Beitrag oder welche E-Mail soll ich zusammen mit dem Kampagnenziel zuerst prüfen?'
      : 'I can’t substantiate a single biggest weakness from the available Canvas text. Which post or email should I review first against the campaign goal?');
  }
  const priorDrafts = task.revision ? conversation.map(turn => turn.assistant) : [];
  return draftAnswer(value, sources, task.restraint, language, priorDrafts) || (language === 'de'
    ? 'Für einen belastbaren Entwurf brauche ich die konkrete Passage und die Produktbeschreibung, die wir öffentlich verwenden dürfen. Welche Aussage ist bestätigt?'
    : 'I need the specific passage and the product description we can use publicly to ground this draft. Which claim is confirmed?');
}

module.exports = { qualityTask, claimSources, qualityPolicy, qualityAnswer };

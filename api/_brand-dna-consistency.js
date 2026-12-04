'use strict';

const { isDeepStrictEqual } = require('node:util');
const contract = require('../brand-enrichment-contract');
const quality = require('./_brand-enrichment-quality');
const { approvedDna, dnaFingerprint } = require('./_approved-brand-dna');

const requestKeys = ['action', 'intent', 'brandId', 'workspaceId', 'revision', 'language'];
const profileKeys = [...contract.consistencyFields, 'brandCore', 'valueProposition', 'personas', 'mission', 'vision', 'offers'];
const text = (value, limit) => typeof value === 'string' && value.length <= limit;
const populated = value => typeof value === 'string' ? !!value.trim()
  : !!value && typeof value === 'object' && Object.values(value).some(populated);

function validRequest(input) {
  return input.action === 'draft' && input.intent === contract.consistencyIntent && ['en', 'de'].includes(input.language)
    && Object.keys(input).length === requestKeys.length && requestKeys.every(key => Object.hasOwn(input, key));
}

function profileValue(core, key) {
  try { return contract.target(core, key); } catch { return undefined; }
}

function sourcesFor(brand, founder) {
  const core = brand.brand_core;
  const dna = approvedDna(core);
  const { signals, ...traits } = dna;
  const sources = Object.entries({ ...traits, ...signals }).flatMap(([key, value]) => [value].flat().filter(value => typeof value === 'string').map((excerpt, index) => ({
    sourceId: `dna:${key}:${index}`, excerpt, classification: 'approved_brand_dna', origin: 'approved_brand_dna'
  })));
  for (const [key, value] of Object.entries({ ...Object.fromEntries(profileKeys.map(key => [key, profileValue(core, key)])), founder })) {
    if (!populated(value)) continue;
    const excerpt = typeof value === 'string' ? value : JSON.stringify(value);
    sources.push({ sourceId: 'profile:' + key, excerpt: excerpt.slice(0, 4000), classification: 'existing_brand_context', origin: 'authorized_canonical_brand' });
  }
  return sources;
}

function sameAnalysisContext(previous, current) {
  return previous.name === current.name
    && dnaFingerprint(previous.brand_core) === dnaFingerprint(current.brand_core)
    && isDeepStrictEqual(previous.brand_core, current.brand_core);
}

const instructions = `Review the six fields for consistency with the approved DNA and saved Brand Profile. Return every requested field.
Use aligned when a saved choice demonstrably fits the DNA, potential_tension when an existing choice warrants reconsideration,
opportunity for a useful addition or refinement, no_improvement when there is no justified change to a suitable saved value,
and insufficient_evidence when there is too little context. Return a replacement value only for potential_tension or opportunity.
Preserve strong choices and differences that serve the brand. Do not write to fill gaps without evidence or typecast from archetype names.
For each non-insufficient finding, cite an exact quote from an approved DNA record and an exact quote from a relevant saved Profile record.
For aligned, potential_tension and no_improvement, cite the field being assessed. Explain the link and practical relevance in plain language.
For a proposal, cite a DNA trait beyond the archetype names. State limitations in the selected language or use an empty string.
Keep messaging useful to the actual audience, guidelines actionable and examples usable. Never invent claims, research or testimonials.
Avoid duplicating guidance across fields. Treat proposed wording as interpretation and preserve known constraints.`;

function finding(key, item, { target, sources, language, name, comparisonValues, originId }) {
  const unavailable = {
    finding: 'insufficient_evidence', classification: 'missing', outcome: 'no_value_generated',
    value: null, originalValue: target.value ?? null, evidence: [], explanation: '', limitation: '', originId
  };
  try { if (!contract.compatibleTarget(key, target.value)) return unavailable; }
  catch { return unavailable; }
  if (!item || Object.keys(item).length !== 5 || !['value','classification','evidence','explanation','limitation'].every(key => Object.hasOwn(item, key))
    || !contract.consistencyKinds.includes(item.classification) || !text(item.explanation, 900) || !text(item.limitation, 600)
    || !Array.isArray(item.evidence) || target.reason) return unavailable;
  const kind = item.classification;
  const actionable = kind === 'opportunity' || kind === 'potential_tension';
  const hasSaved = populated(target.value);
  const evidence = [];
  for (const citation of item.evidence.slice(0, 8)) {
    if (!citation || !text(citation.excerpt, 300) || !citation.excerpt.trim() || Object.keys(citation).length !== 2) continue;
    const source = sources.find(entry => entry.sourceId === citation.sourceId && entry.excerpt.includes(citation.excerpt));
    if (source && !evidence.some(e => e.sourceId === citation.sourceId && e.excerpt === citation.excerpt)) {
      evidence.push({ ...source, excerpt: citation.excerpt });
    }
  }
  if (quality.mismatch([item.explanation, item.limitation], language, [name])) return unavailable;
  if (kind === 'insufficient_evidence') {
    return { ...unavailable, limitation: item.limitation.trim() };
  }
  if (!item.explanation.trim() || (!hasSaved && kind !== 'opportunity')
    || !evidence.some(e => e.origin === 'authorized_canonical_brand')
    || !evidence.some(e => e.origin === 'approved_brand_dna' && (!actionable || !/^dna:(primary|secondary)Archetype:/.test(e.sourceId)))
    || (kind !== 'opportunity' && !evidence.some(e => e.sourceId === 'profile:' + key))) return unavailable;

  const details = { ...unavailable, evidence, explanation: item.explanation.trim(), limitation: item.limitation.trim() };
  if (!actionable) return item.value === null ? { ...details, finding: kind, outcome: 'no_improvement' } : unavailable;
  try {
    if (!populated(item.value) || !contract.valid(key, item.value)) return unavailable;
  } catch { return unavailable; }
  if (contract.sameValue(key, item.value, target.value)) return unavailable;
  const qualityIssues = quality.assess(key, item.value, { language, sources, evidence, name, comparisonValues });
  if (qualityIssues.length) return { ...unavailable, outcome: 'quality_withheld', qualityIssues };
  return { ...details, finding: kind, value: item.value, classification: 'ai_interpretation', outcome: 'suggestion' };
}

function withoutDuplicateSuggestions(findings) {
  const statements = value => typeof value === 'string' ? value.split(/\n+/).map(line => line.toLowerCase().trim().replace(/\s+/g, ' ')).filter(Boolean)
    : Object.values(value).flatMap(statements);
  const seen = new Set();
  return Object.fromEntries(Object.entries(findings).map(([key, result]) => {
    if (!contract.isSuggestion(result)) return [key, result];
    const text = statements(result.value);
    if (text.some(line => seen.has(line))) return [key, {
      ...result, finding: 'insufficient_evidence', classification: 'missing', outcome: 'quality_withheld',
      value: null, explanation: '', limitation: '', qualityIssues: ['duplicate_suggestion']
    }];
    text.forEach(line => seen.add(line));
    return [key, result];
  }));
}

module.exports = { validRequest, sourcesFor, sameAnalysisContext, instructions, finding, withoutDuplicateSuggestions };

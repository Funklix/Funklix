'use strict';
const { approvedDna } = require('./_approved-brand-dna');
const { getArchetypeGuidance } = require('./_archetype-guidance');
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const list = (value, maxItems) => {
  return (Array.isArray(value) ? value : []).map(item => text(item, 160)).filter(Boolean).slice(0, maxItems);
};
// Inputs come exclusively from independently authorized, freshness-checked Advice
// context. Persistence alone does not approve generated DNA. Never inspect drafts.
function advisorPersonality({ canonical, snapshot }) {
  const core = canonical ? canonical.brand_core : snapshot;
  if (!core || typeof core !== 'object' || Array.isArray(core)) return null;
  const dna = approvedDna(core);
  const archetypes = ['primaryArchetype', 'secondaryArchetype'].flatMap(key => {
    const name = dna?.[key], guidance = name && getArchetypeGuidance(name);
    return Array.isArray(guidance?.communicationStyle) ? [{ role: key, name, communicationStyle: guidance.communicationStyle }] : [];
  });
  const tone = list(Array.isArray(core.toneOfVoice) ? core.toneOfVoice : [core.toneOfVoice], 8);
  const voice = text(dna?.recommendedVoice, 500);
  // These are active Profile fields or their captured values. Enrichment
  // proposals and their decision metadata are not sources for the projection.
  const examples = Object.fromEntries(['good', 'avoid'].flatMap(key => {
    const example = text(core.brandVoiceExamples?.[key], 240);
    return example ? [[key, example]] : [];
  }));
  const guidance = Object.fromEntries([
    ['contentGuidelines', list(core.contentGuidelines, 4)],
    ['dos', list(core.dosAndDonts?.dos, 3)],
    ['donts', list(core.dosAndDonts?.donts, 3)]
  ].filter(([, values]) => values.length));
  if (!archetypes.length && !tone.length && !voice && !Object.keys(examples).length && !Object.keys(guidance).length) return null;
  return {
    source: canonical ? 'canonicalBrandCore' : 'boardBrandCore', archetypes, tone, voice,
    ...(Object.keys(examples).length ? { examples } : {}),
    ...(Object.keys(guidance).length ? { guidance } : {})
  };
}
module.exports = { advisorPersonality };

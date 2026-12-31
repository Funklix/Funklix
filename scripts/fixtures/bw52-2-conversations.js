'use strict';

const brands = [
  {
    name: 'Cutroom Club', audience: 'Independent video creators who struggle to choose what to cut',
    archetypes: ['Creator', 'Jester'], tone: ['Energetic', 'Playful', 'Specific'],
    voice: 'Short beats, concrete verbs, light humor about editing mishaps.',
    examples: { good: 'Rough cuts welcome. Bring the take that got away.', avoid: 'Unlock your full creative potential.' },
    guidance: ['Keep the invitation brisk and use concrete editing language.']
  },
  {
    name: 'Relayform Systems', audience: 'Operations leads who need a consistent handoff process',
    archetypes: ['Sage', 'Ruler'], tone: ['Precise', 'Calm', 'Measured'],
    voice: 'Name the mechanism clearly and make trade-offs explicit.',
    examples: { good: 'Review one handoff with the people who use it.', avoid: 'Revolutionize your workflows overnight.' },
    guidance: ['Lead with the process and keep benefits conditional.']
  },
  {
    name: 'Porchlight Practice', audience: 'Adults returning to a hobby who worry that beginners will be judged',
    archetypes: ['Caregiver', 'Everyman'], tone: ['Warm', 'Reassuring', 'Unhurried'],
    voice: 'Personal invitations, plain language and gentle encouragement.',
    examples: { good: 'Come as you are. A first try is plenty.', avoid: 'Only our best work makes the cut.' },
    guidance: ['Use inviting language and make participation feel optional.']
  }
];

const snapshot = {
  constraints: 'Awareness only. One organic social post. Invite participants to bring one unfinished example to a free workshop. No signup CTA, discounts, performance claims or paid distribution.',
  toneOfVoice: ['No urgency or pressure.']
};
const canvas = { nodes: [
  { id: 'invitation', type: 'Content', title: 'Workshop invitation', content: 'Unlock your potential. Reserve your spot today.' },
  { id: 'canvas-option', type: 'Idea', title: 'Second idea: run an ad campaign' }
], edges: [] };
const directions = '1. Bring an unfinished example and show where you got stuck.\n2. Show one choice you changed and invite people to compare how they decide.';
const optionsTurn = { user: 'Give me two different creative directions.', assistant: directions };
const explanationTurn = { user: 'Why do you prefer the second one?', assistant: 'One real decision gives the audience something specific to discuss.' };
const cases = [
  { question: 'What do you think of this campaign idea?', mode: 'general' },
  { question: 'Make this headline stronger.', mode: 'review_strategy' },
  { question: 'Does this sound like us?', mode: 'general' },
  { question: 'Challenge this concept.', mode: 'review_strategy' },
  { question: optionsTurn.user, mode: 'explore_ideas' },
  { question: explanationTurn.user, mode: 'evaluate_options', history: [optionsTurn] },
  { question: 'Make it bolder.', mode: 'explore_ideas', history: [optionsTurn, explanationTurn] },
  { question: 'What would you change for our target audience?', mode: 'general' },
  { question: 'Turn that into a social post.', mode: 'general', history: [optionsTurn, explanationTurn] },
  { question: 'What evidence are you missing?', mode: 'find_gaps' }
];

function coreFor(brand) {
  return {
    brandCore: 'A workshop built around practical examples and peer discussion.',
    personas: [{ name: brand.audience, note: 'Primary audience for public Brand communication.' }],
    toneOfVoice: brand.tone,
    brandVoiceExamples: brand.examples,
    contentGuidelines: brand.guidance,
    dosAndDonts: { dos: ['Use a concrete invitation.'], donts: ['Avoid unsupported outcomes.'] },
    brandDNA: { userApproved: true, primaryArchetype: brand.archetypes[0],
      secondaryArchetype: brand.archetypes[1], recommendedVoice: brand.voice }
  };
}

module.exports = { brands, snapshot, canvas, cases, optionsTurn, coreFor };

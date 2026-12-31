'use strict';

// All three campaigns, product facts, profile examples and editorial samples
// are invented for this evaluation. Nothing here describes TLDR's real product.
const questions = [
  'Look at our current campaign. What is the weakest part of our messaging, and what would you improve first?',
  "Rewrite our main social post headline and caption in TLDR's authentic brand voice. Explain briefly why your version fits our brand.",
  'I like the direction, but make it bolder and more engaging for streamers without exaggerating what our product can do.'
];

const streamer = {
  name: 'Fictional TLDR stand-in',
  profile: {
    brandCore: 'A practical companion for streamers deciding what is worth revisiting.',
    valueProposition: 'Give the moment a second look.',
    offer: 'The demo lets streamers manually mark a moment during a stream.',
    personas: [{ name: 'Variety streamers', note: 'Think in chat reactions, decisions and memorable moments.' }],
    toneOfVoice: ['Brisk', 'Dry', 'Specific'],
    messagingPillars: ['The reaction is part of the story.'],
    contentGuidelines: ['Start inside the stream, with a choice or reaction.'],
    brandVoiceExamples: { good: 'Chat had notes. Chat always has notes.', avoid: 'Revolutionize the way you create.' },
    dosAndDonts: { dos: ['Use short sentences and concrete situations.'], donts: ['No hands-free, speed or capture guarantees.'] },
    brandDNA: { userApproved: true, primaryArchetype: 'Creator', recommendedVoice: 'Dry observations and short beats.' }
  },
  snapshot: { constraints: 'Organic awareness for variety streamers. No paid offer. Use the existing conversation prompt where it fits.' },
  nodes: [
    { id: 'hero', type: 'Social Media Posting', title: 'The stream in focus', status: 'Draft',
      social: { platform: 'Instagram', caption: 'Here is what happened on stream this week. Tell us which moment would make your recap.' } },
    { id: 'email', type: 'Email Campaign', title: 'The stream in focus', status: 'Ready',
      content: 'The weekly recap is ready. Reply with your pick for the next recap.' },
    { id: 'followup', type: 'Social Media Posting', title: 'After the stream',
      cta: 'Comment with your pick.', social: { cta: 'Tell us what you would replay.' } }
  ],
  concept: 'the difference between what the streamer remembers and what chat remembers',
  firstCopy: '## Instagram post: You remember the play. Chat remembers the reaction.\n\n**Caption**\nOne play, two stories. Tell us what makes your recap: the play, or what chat did right after?',
  revision: '## Instagram post: You won the round. Chat clipped the silence.\n\n**Caption**\nThe play was clean. The pause afterward was chaos. Which one belongs in the recap?'
};

const brands = [streamer, {
  name: 'Fictional Relayform',
  profile: {
    brandCore: 'A place to document deliberate handoffs.',
    offer: 'The workshop uses one anonymized handoff example per group.',
    personas: [{ name: 'Operations leads' }],
    toneOfVoice: ['Measured', 'Specific'],
    messagingPillars: ['Make the owner of the next step visible.'],
    brandVoiceExamples: { good: 'Name the owner. Write down what happens next.', avoid: 'Transform everything overnight.' }
  },
  snapshot: { constraints: 'Workshop awareness. No conversion prediction.' },
  nodes: [
    { id: 'checklist', type: 'Landing Page', title: 'Handoff checklist', landingPage: { headerClaim: 'Make your work better.', cta: 'Read the checklist.' } },
    { id: 'invite', type: 'Email Campaign', title: 'Handoff workshop', content: 'Bring one handoff example. Reply with your question.' }
  ],
  firstCopy: '## Who owns the next step?\n\n**Caption**\nBring an anonymized handoff from your team. Start with the decision that had no clear owner.'
}, {
  name: 'Fictional Porchlight',
  profile: {
    brandCore: 'A low-pressure community studio for people coming back to a hobby.',
    offer: 'Participants can bring an unfinished project to the open studio.',
    personas: [{ name: 'People returning to a hobby after a long break' }],
    toneOfVoice: ['Warm', 'Unhurried'],
    messagingPillars: ['An unfinished first try belongs here.'],
    brandVoiceExamples: { good: 'A few pencil lines are enough to get started.', avoid: 'Only our best work makes the cut.' }
  },
  snapshot: { constraints: 'Open studio participation is optional.' },
  nodes: [
    { id: 'studio', type: 'Social Media Posting', title: 'Offenes Atelier', social: { caption: 'Unser Atelier ist offen. Schreib uns, wenn du eine Frage hast.' } },
    { id: 'draft', type: 'Social Media Posting', title: 'Erster Entwurf', status: 'Draft', social: { preview: 'Ein ruhiger Nachmittag im Atelier.' } }
  ],
  firstCopy: '## Bring mit, was du angefangen hast\n\n**Beitragstext**\nEin paar Linien auf Papier reichen. Wenn du magst, bring deinen ersten Versuch ins offene Atelier mit.'
}];

module.exports = { brands, questions };

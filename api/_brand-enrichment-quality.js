'use strict';
// Field intent is centralized here; shapes and protected adoption remain in the
// shared v1 contract. Deterministic checks flag recognizable quality failures.
const c=require('../brand-enrichment-contract');
const specs=Object.freeze(Object.fromEntries(Object.entries({
  "brandCore": {
    "purpose": "Describe what the organization does, whom it serves and which problem it addresses when supported.",
    "expectedContent": "An intelligible factual overview that connects the organization, its activity and intended audience. Omit details the sources cannot support.",
    "structure": "string",
    "sourceRequirements": "Confirmed identity, services and supported audiences.",
    "relevantContext": "positioning, offers, accepted foundation",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Never invent history, locations, certifications or customer segments.",
    "missingInformation": "Return missing if core activity is unknown.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "valueProposition": {
    "purpose": "Explain the relevant customer outcome and the supported brand contribution.",
    "expectedContent": "Connect the evidenced audience and its need to the specific benefit and the outcome the offer helps it achieve.",
    "structure": "string",
    "sourceRequirements": "Confirmed services and customer needs; differentiators require evidence.",
    "relevantContext": "positioning, offers, personas",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Avoid unsupported superiority, unique advantages or guarantees.",
    "missingInformation": "Ask which customer problem the company is particularly equipped to solve when unclear.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "mission": {
    "purpose": "Describe the present organizational purpose.",
    "expectedContent": "State why the company exists today, whom it helps and what it contributes. Use explicit evidence of purpose, including direct user answers.",
    "structure": "string",
    "sourceRequirements": "Explicit purpose from a source or a direct user answer. Any strategic phrasing remains reviewable.",
    "relevantContext": "accepted foundation, accepted Founder facts",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not confuse a service list with purpose or invent an official mission.",
    "missingInformation": "Return missing and optionally ask what positive change the company wants to create.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "vision": {
    "purpose": "Describe a future-oriented ambition.",
    "expectedContent": "Describe a meaningful future state the organization wants to help create. Distinguish a desired future from current operations and near-term promises.",
    "structure": "string",
    "sourceRequirements": "Explicit ambition from a source or a direct user answer. Do not infer an official ambition from a list of current services.",
    "relevantContext": "accepted foundation, accepted Founder vision",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not invent aspirations or present a proposed ambition as a public statement.",
    "missingInformation": "Return missing and ask about the desired future if unknown.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "values": {
    "purpose": "Propose meaningful organizational principles.",
    "expectedContent": "Write distinguishable guiding principles with a practical decision or behavior for each. Use one principle per line (Principle — how it guides a decision). One well-supported principle is useful when evidence is limited.",
    "structure": "string",
    "sourceRequirements": "Confirmed practices; inferred principles are strategic suggestions.",
    "relevantContext": "accepted foundation, accepted Founder facts",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "A company description, feature, benefit, mission or list of generic virtues is unsuitable. Explain what the team prioritizes or does in practice. Always label inferred principles ai_interpretation.",
    "missingInformation": "Return missing if no relevant behavior or principles are supplied.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "personas": {
    "purpose": "Identify evidence-supported customer segments and buying roles.",
    "expectedContent": "Name each distinct audience group; describe its situation, need and relevant decision factor in the note. Distinguish observations from inferences and omit unsupported demographics.",
    "structure": "array of {name,note}",
    "sourceRequirements": "Direct audience or buyer evidence, not guesses from the service category.",
    "relevantContext": "accepted personas, accepted strategy modules, offers",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not infer homeowners, enterprises or decision-makers merely from technical services. Speculative targets are not confirmed segments.",
    "missingInformation": "Return missing and ask who typically decides to purchase the services.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "toneOfVoice": {
    "purpose": "Define how the brand communicates.",
    "expectedContent": "Connect each useful voice trait to a writing choice, such as explaining uncertainty in plain language or opening with the audience’s next step.",
    "structure": "string array",
    "sourceRequirements": "Supported positioning and communication preferences; interpretations are suggestions.",
    "relevantContext": "accepted foundation, personas, approved DNA, accepted Founder",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Experienced staff, quality equipment and emergency availability are company attributes, not voice characteristics.",
    "missingInformation": "Ask whether communication should feel technical, personal, premium or approachable if context is insufficient.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "messagingPillars": {
    "purpose": "Express the main ideas customers should remember.",
    "expectedContent": "Distinct, audience-facing takeaways connecting confirmed services and positioning to customer needs. Each entry should add a different idea.",
    "structure": "string array",
    "sourceRequirements": "Exact supporting facts; no invented competitive claims.",
    "relevantContext": "accepted foundation, personas, offers",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not turn unsupported advantages into facts or confuse messages with editorial rules.",
    "missingInformation": "Return missing if no supported positioning or services are known.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "contentGuidelines": {
    "purpose": "Define practical editorial and communication rules.",
    "expectedContent": "Actionable instructions: explain technical topics clearly, use customer benefits, support claims with evidence.",
    "structure": "string array",
    "sourceRequirements": "Confirmed services and suggested communication approach.",
    "relevantContext": "accepted foundation, tone, personas, approved DNA",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Standalone advertising claims such as We are your reliable partner are not editorial guidelines.",
    "missingInformation": "Use supported context to suggest rules; otherwise ask about communication needs.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "keywords": {
    "purpose": "Provide relevant topic and search vocabulary.",
    "expectedContent": "Individual search phrases and domain terms audiences use. Use a separate array item for each term; avoid sentences, slogans, duplicates and unrelated trends.",
    "structure": "string array",
    "sourceRequirements": "Terms grounded in known services or positioning.",
    "relevantContext": "offers, positioning, personas",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not invent product names, certification terms or unrelated trending words.",
    "missingInformation": "Return missing if topics are unknown.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "dosAndDonts": {
    "purpose": "Define actionable communication behaviors.",
    "expectedContent": "Practical behaviors in dos and patterns to avoid in donts. Tie each to a situation or illustrate it with a concrete example when useful.",
    "structure": "{dos:string[],donts:string[]}",
    "sourceRequirements": "Supported facts and suggested communication preferences.",
    "relevantContext": "accepted tone, guidelines, foundation, approved DNA",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not swap positive/negative classifications or mix English instructions into German output.",
    "missingInformation": "Return missing if there is insufficient communication context.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "brandVoiceExamples": {
    "purpose": "Demonstrate the suggested communication style concretely.",
    "expectedContent": "Write realistic sample copy someone could read in an actual brand interaction. good demonstrates the desired voice; avoid demonstrates the same interaction phrased poorly.",
    "structure": "{good:string,avoid:string}",
    "sourceRequirements": "Confirmed brand facts and suggested tone only.",
    "relevantContext": "accepted tone, guidelines, foundation, offers",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not introduce unproven company facts, guarantees or testimonials, including in the avoid example.",
    "missingInformation": "Return missing if service and style context are absent.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  },
  "brandAssets": {
    "purpose": "Describe existing visual identity.",
    "expectedContent": "Only evidenced colors, typography and visual references.",
    "structure": "subset of {colors:string[],typography:string,references:string[]}",
    "sourceRequirements": "Explicit visual identity evidence.",
    "relevantContext": "accepted brand assets",
    "qualityCriteria": "Serve the field purpose, remain useful and coherent, preserve unknowns, do not contradict accepted knowledge.",
    "commonErrors": "Do not generate logos, approved DNA or Founder Story, or invent fonts and colors.",
    "missingInformation": "Return missing for unknown assets; use established specialized workflows for Founder/DNA.",
    "language": "All prose, list entries, persona names/notes and nested values must use the requested output language. Preserve proper brand/product names and established technical terms; JSON keys stay unchanged."
  }
}).map(([key,spec])=>[key,Object.freeze(spec)])));
function scope(input){
 if(input.discovery==='website-first' && input.action==='draft' && !input.field && !input.section && !input.targetFields) return c.onboardingFields;
 if(input.section!==undefined){
  if(!Object.hasOwn(c.sections,input.section)||!Array.isArray(input.targetFields)||!input.targetFields.length||new Set(input.targetFields).size!==input.targetFields.length||input.targetFields.some(k=>!c.sections[input.section].includes(k))||input.field&&!input.targetFields.includes(input.field)||input.action==='questions'&&!input.field)throw Object.assign(new Error('INVALID_INPUT'),{code:'INVALID_INPUT',status:422});
  if(input.field&&input.targetFields.length!==1)throw Object.assign(new Error('INVALID_INPUT'),{code:'INVALID_INPUT',status:422});
  return [...input.targetFields];
 }
 if(input.targetFields!==undefined)throw Object.assign(new Error('INVALID_INPUT'),{code:'INVALID_INPUT',status:422});
 return input.field?[input.field]:Object.keys(c.validators);
}
function instructions(keys){return JSON.stringify(Object.fromEntries(keys.map(k=>[k,specs[k]])));}
const improvementCriteria=Object.freeze({
 toneOfVoice:'Make voice characteristics more usable in customer communication. Distinguish how the brand speaks from attributes of staff, equipment or service availability.',
 contentGuidelines:'Turn confirmed communication preferences into actionable editorial instructions. Specify what a writer should do in a real situation without inserting advertising copy.',
 messagingPillars:'Give customers distinct and memorable takeaways connected to supported services and needs. Preserve what already works and avoid invented advantages.',
 valueProposition:'Clarify the supported offer and how it helps the customer achieve a relevant outcome. Preserve material limits and avoid promises the sources do not support.',
 personas:'Refine known audiences or buying decisions using direct evidence. Omit assumed segments, roles, motivations and demographics.'
});
function improvementInstructions(keys){
 return JSON.stringify(Object.fromEntries(keys.map(key=>[key,improvementCriteria[key]||'Make the saved value more useful for its specified field purpose using confirmed details.'])));
}
function strings(value){return typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(strings):value&&typeof value==='object'?Object.values(value).flatMap(strings):[];}
const words={en:new Set('the and we our your you with for are is to of that this should do not use explain claims customers their'.split(' ')),de:new Set('der die das und wir unser unsere unserer ihr ihre sie mit für sind ist zu von dass diese soll sollen nicht verwenden erkläre kunden aussagen'.split(' '))};
const clauses={en:new Set('are is should do use explain'.split(' ')),de:new Set('sind ist soll sollen verwenden erkläre'.split(' '))};
// Conservative sentence-level evidence, not a general language detector. Short
// labels, proper nouns and technical terms alone never establish a mismatch.
function mismatch(value,language,names=[]){
 const other=language==='de'?'en':'de';
 return strings(value).some(raw=>{
  let text=raw;for(const name of names.filter(n=>typeof n==='string'&&n.trim()))text=text.split(name).join(' ');
  const originalTokens=text.match(/\p{L}+/gu)||[];
  // Short title-cased labels may be international product/font/reference names.
  // Treat them as ambiguous rather than rejecting a name as foreign prose.
  if(originalTokens.length<=8&&originalTokens.every(w=>/^\p{Lu}/u.test(w)))return false;
  const tokens=originalTokens.map(w=>w.toLowerCase());
  const requested=tokens.filter(w=>words[language].has(w)).length,foreign=tokens.filter(w=>words[other].has(w)).length;
  return tokens.some(w=>clauses[other].has(w))&&foreign>=3&&foreign>=requested+3&&foreign/Math.max(tokens.length,1)>=0.2;
 });
}
const generic = /^(?:(?:quality|innovation|excellence|professional|friendly|clear|customer[- ]focused|reliable|authentic|engaging|dynamic|modern|integrity|teamwork|success|sustainability|qualität|innovation|exzellenz|professionell|freundlich|klar|kundenorientiert|zuverlässig|authentisch|ansprechend|dynamisch|modern|integrität|teamarbeit|erfolg|nachhaltigkeit)[.! ]*)$/iu;
const companyReport = /\b(?:(?:we|it|the (?:company|brand|platform)|das unternehmen|die plattform|wir|es)\s+(?:is|are|offers?|provides?|develops?|features?|biete[nrt]|entwickel[nt]|ist|sind)|(?:is|ist)\s+(?:an? |ein(?:e|en)? )?(?:platform|plattform|company|unternehmen|anbieter)|(?:offers?|provides?|delivers?|biete[nrt]|liefer[nt])\s+(?!help\b|hilfe\b))/iu;
const purpose = /\b(?:purpose|mission|exist to|so (?:that )?|committed to|to (?:help|enable|empower|make|give|protect|improve|reduce|keep|support)|damit|um [^.!?\n]{1,160} zu|auftrag|zweck|ermöglich\p{L}*|zugänglich machen|stärken|fördern|helfen)\b/iu;
const future = /\b(?:future|world|vision|will|should|aspire|aim|envision|become|one day|zukunft|welt|vision|werden|soll\p{L}*|streben|möchten|wollen|langfristig)\b/iu;
const editorialMeta = /^(?:(?:good|bad|avoid|recommended|example|tone of voice|voice example|style|gutes? beispiel|schlechtes? beispiel|vermeiden|tonalität|schreibstil)\s*[:—–-]|(?:the (?:tone|voice|brand|writing)|die (?:tonalität|stimme|marke))\s+(?:should|is|soll|ist)|(?:use|avoid|write in|verwende\p{L}*|vermeide\p{L}*|schreibe\p{L}*)\s+(?:a\s+|eine[nr]?\s+)?(?:friendly|clear|professional|technical|positive|plain|jargon|language|tone|voice|style|simple|freundlich\p{L}*|klar\p{L}*|professionell\p{L}*|fachjargon|sprache|stil|einfach\p{L}*))/iu;
const duplicate = entries => new Set(entries.map(s => s.toLowerCase().replace(/[\p{P}\s]+/gu, ' ').trim())).size < entries.length;

function guidingPrinciple(raw) {
 const line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/u, '').trim();
 const divider = /[:–—]| - /u.exec(line);
 const label = divider ? line.slice(0, divider.index).trim() : '';
 const behavior = divider ? line.slice(divider.index + divider[0].length).trim() : line;
 if (companyReport.test(behavior) && !/\b(?:prioriti[sz]e|choose|prefer|before|over|only when|verpflichten|priorisieren|bevor|vorrang|entscheiden|nur wenn)\b/iu.test(behavior)) return false;
 if (/^\p{L}/u.test(label) && !/[.!?]/u.test(label)) {
   return /^(?:we|wir)\s+\p{L}+\s+\S/iu.test(behavior) ||
     /\b(?:before|first|only when|over|bevor|zuerst|nur wenn|statt|vorrang)\b/iu.test(behavior) ||
     /^\p{L}+\s+(?:each|every|your|the|jede[nrms]?|deine[nrms]?|den|die|das)\s+\S/iu.test(behavior) ||
     /^(?:explain|show|ask|share|protect|respect|credit|build|make|keep|check|give|support|use|choose|erkläre\p{L}*|zeige\p{L}*|frage\p{L}*|teile\p{L}*|schütze\p{L}*|prüfe\p{L}*|mache\p{L}*|halte\p{L}*|nutze\p{L}*)\s+\S/iu.test(behavior);
 }
 return /\b(?:value|prioriti[sz]e|choose|prefer|believe in|commit to|take responsibility|respect|put [^.!?\n]{1,100} first|before|legen wert|setzen auf|stehen für|bevorzugen|priorisieren|übernehmen verantwortung|achten auf|verpflichten uns|hat vorrang)\b/iu.test(behavior) && /\s/u.test(behavior);
}

function purposeMismatch(key,value,entries,citedContext,comparisonValues) {
 const repeatsAnotherField = (keys) => entries.some(entry => keys.some(other =>
   strings(comparisonValues?.[other]).some(text => text.trim().length > 0 && entry.trim().toLowerCase() === text.trim().toLowerCase())));
 switch (key) {
 case 'brandCore':
   return generic.test(value.trim()) || /^(?:our (?:mission|vision|values)|unsere (?:mission|vision|werte))\s*[:—–]/iu.test(value.trim());
 case 'valueProposition':
   return generic.test(value.trim()) || repeatsAnotherField(['brandCore','mission','vision']) && !purpose.test(value);
 case 'mission':
   return generic.test(value.trim()) || !purpose.test(value) && (
     repeatsAnotherField(['brandCore','valueProposition']) ||
     companyReport.test(value) && /[,;]|\b(?:and|und|platform|plattform|company|unternehmen)\b/iu.test(value) ||
     /^(?:features|our (?:products|services)|funktionen|unsere (?:produkte|leistungen))\s*[:—–]/iu.test(value.trim()));
 case 'vision':
   return generic.test(value.trim()) || !future.test(value) && (companyReport.test(value) || repeatsAnotherField(['brandCore','mission','valueProposition']));
 case 'values': {
   const principles = value.split(/\n+|;\s*/u).map(line => line.trim()).filter(Boolean);
   return !principles.length || duplicate(principles) || principles.some(line => !guidingPrinciple(line)) ||
     repeatsAnotherField(['brandCore','valueProposition','mission','vision']);
 }
 case 'personas':
   return value.some(persona => !persona.name.trim() || !persona.note.trim() ||
     /^(?:everyone|anyone|all customers|potential customers|alle|jeder|alle kunden|potenzielle kunden)$/iu.test(persona.name.trim())) ||
     duplicate(value.map(persona => persona.name));
 case 'toneOfVoice':
   return entries.every(entry => generic.test(entry)) || entries.every(entry => /^\s*(?:we |wir |the company |das unternehmen )/iu.test(entry) && companyReport.test(entry));
 case 'messagingPillars':
   return duplicate(entries) || entries.every(entry => generic.test(entry)) || entries.every(entry => editorialMeta.test(entry));
 case 'contentGuidelines':
   return entries.every(entry => generic.test(entry) || /^(?:high quality content|hochwertige inhalte|relevant content|relevante inhalte)$/iu.test(entry));
 case 'keywords': {
   if (duplicate(entries) || entries.some(entry => /[!?\n]|https?:\/\/|[,;].*[,;]/iu.test(entry) || companyReport.test(entry)) || entries.every(entry => generic.test(entry))) return true;
   const termAppears = entry => (entry.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).some(word => citedContext.includes(word));
   // Only flag broad topical disconnection when the citations give us something
   // to compare and every multi-word phrase lacks even a recognizable term.
   return !!citedContext && entries.every(entry => /^\S+\s+\S/u.test(entry) && !termAppears(entry));
 }
 case 'dosAndDonts':
   return entries.every(entry => generic.test(entry) || companyReport.test(entry)) ||
     value.dos.some(entry => /^(?:avoid|never|do not|don’t|vermeide\p{L}*|niemals)\s/iu.test(entry.trim()));
 case 'brandVoiceExamples':
   return !value.good.trim() || !!value.avoid.trim() && duplicate(entries) ||
     entries.some(entry => editorialMeta.test(entry.trim()) || /^\s*[“"„][^”"“]+[”"“]\s+(?:says?|said|sagt\p{L}*)\b/iu.test(entry));
 default:
   return false;
 }
}

function assess(key,value,{language,sources,name,evidence,comparisonValues}={}){
 const issues=[];
 if(mismatch(value,language,[name]))issues.push('language_mismatch');
 // Narrow recognizable patterns are review flags, never semantic certainty.
 const entries=strings(value).map(s=>s.trim()).filter(Boolean);
 if(!issues.includes('language_mismatch')&&entries.length&&purposeMismatch(key,value,entries,(evidence||[]).map(e=>e.excerpt.toLowerCase()).join(' '),comparisonValues))issues.push('field_semantic_mismatch');
 if(key==='contentGuidelines'&&entries.length&&entries.some(s=>/^(?:wir (?:sind|bieten|haben)|we (?:are|offer|have))\b/i.test(s.trim())))issues.push('field_purpose_review');
 if(key==='toneOfVoice'&&entries.length&&entries.every(s=>/^(?:(?:erfahrene|erfahrenes|hochwertige|hochwertiges)\s+(?:servicemitarbeiter|mitarbeiter|geräte|ausstattung)|(?:experienced|quality|high-quality)\s+(?:staff|equipment|service staff))\.?$/i.test(s.trim())))issues.push('field_purpose_review');
 // Unseen quantified claims require human review. Matching source text does not
 // prove entailment; broader unsupported claims remain a qualitative limitation.
 if(!['keywords','brandAssets'].includes(key)){
  const sourceText=(sources||[]).map(s=>s.excerpt).join(' ').toLowerCase();
  const missingClaim = pattern => entries.some(entry => [...entry.matchAll(pattern)].some(match => !sourceText.includes(match[0].toLowerCase())));
  if(missingClaim(/\b\d+(?:[.,]\d+)?\s*(?:%(?!\w)|(?:prozent|percent|years?|jahre[n]?|customers?|kunden)\b)/giu))issues.push('claim_grounding_review');
  if(missingClaim(/\b(?:ISO[ -]?\d{4,5}[ -]certified|ISO[ -]?\d{4,5}[ -]zertifiziert|award[- ]winning|preisgekrönt|market leader|marktführer|fastest on the market|schnellste\p{L}* am markt)\b/giu))issues.push('factual_claim_grounding_review');
 }
 return issues;
}
module.exports={specs,scope,instructions,improvementInstructions,assess,mismatch};

(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FunklixBrandProfileSetup = api;
}(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';
  const writes = typeof module === 'object' && module.exports ? require('./brand-write-contract') : root.BrandWriteContract;
  const enrichment = typeof module === 'object' && module.exports ? require('./brand-enrichment-contract') : root.BrandEnrichmentContract;
  const clone = value => JSON.parse(JSON.stringify(value));
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const REVISION_CONFLICT = 'This Brand changed elsewhere. Your inputs are retained. Reload latest before retrying.';
  const SECTIONS = ['Overview', 'Brand DNA', 'Audience', 'Voice & Messaging', 'Offers & Proof', 'Brand Assets', 'Brand Avatar', 'Brand Learnings', 'Team and permissions', 'Campaign Sync', 'Review'];
  const BUILDER = [
    ['discover', 'Discover', 'Start with your website or a short description.', 0],
    ['brand_foundation', 'Foundation', 'Define what you do, why it matters and what guides you.', 0],
    ['audience_offers', 'Audience & Offers', 'Clarify who you serve and what you offer them.', 2],
    ['voice_messaging', 'Voice & Messaging', 'Shape how your brand sounds and what it says.', 3],
    ['brand_identity', 'Brand Identity', 'Shape the visual details people recognize as yours.', 5],
    ['brand_dna', 'Brand DNA', 'Explore the character, values and motivations that shape your brand.', 1],
    ['brand_avatar', 'Brand Avatar', 'Give your brand’s personality a face and bring it into your team’s world.', 6],
    ['review', 'Review & Continue', 'Review drafts or continue with what you have saved.', 10]
  ];
  const CREATION_PHASES = [
    ['Meet your brand', '🌍'], ['Get to know your brand', '💡'], ['Discover its DNA', '🧬'],
    ['Bring it to life', '✨'], ['Create together', '🚀']
  ];
  const ONBOARDING_GROUPS = ['brand_foundation', 'audience_offers', 'voice_messaging'];
  const savedWebsite = brand => brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || '';
  function creationStart(brand) {
    const core = brand.brand_core || {};
    const moduleContent = Array.isArray(core.customTiles) ? core.customTiles.map(tile => tile?.content) : [];
    return core.brandDNA?.userApproved === true || meaningful([core.brandCore, core.valueProposition, core.personas,
      core.toneOfVoice, core.messagingPillars, core.offers, moduleContent]) ? 1 : 0;
  }
  const FIELD_HELP = {
    brandCore: 'Explain what your brand does and who it serves.',
    valueProposition: 'Describe the outcome customers get from choosing you.',
    mission: 'Describe the change you work toward today.',
    vision: 'Describe the future you want to help create.',
    values: 'Name the principles that guide your decisions.',
    personas: 'Capture who uses or buys what you offer, and what matters to them.',
    toneOfVoice: 'Describe how your brand should sound.',
    messagingPillars: 'Capture the main ideas your audience should remember.',
    contentGuidelines: 'Give writers practical guidance for everyday decisions.',
    keywords: 'List terms your team uses to describe your work.',
    dosAndDonts: 'Give examples of what to do and what to avoid.',
    brandVoiceExamples: 'Show what sounds like your brand in practice.',
    brandAssets: 'Keep your colors, typography and visual references together.'
  };
  // Chapter milestones use a small set of starter fields. Users can skip every field.
  const JOURNEY_STARTERS = {
    brand_foundation: ['brandCore', 'valueProposition'],
    audience_offers: ['personas'],
    voice_messaging: ['toneOfVoice', 'messagingPillars'],
    brand_identity: []
  };
  const FIELD_COACHING = {
    brandCore: ['A brand description gives people a quick way to understand your work. Include what you offer, who it helps and the problem it addresses.', 'Could someone new to your brand tell what you offer after reading the first sentence?'],
    valueProposition: ['A value proposition explains why someone would choose your offer. Name the audience, the outcome they want and how your offer helps them reach it.', 'What specific outcome could a customer describe in their own words?'],
    mission: ['A mission explains what you do today and why it matters. Include who benefits and the contribution your team makes through its work.', 'Which decision would your mission help your team make this week?'],
    vision: ['A vision describes the future your brand wants to help create. Show what would change for people if your work succeeds over time.', 'What would people be able to do in that future that they struggle to do today?'],
    values: ['Values are principles that guide decisions. Give each principle a practical meaning so your team knows how to act on it.', 'When would one of these values lead you to turn down an opportunity?'],
    personas: ['A persona summarizes the needs of a group you serve. Capture their situation, what they need to achieve and what shapes their decisions.', 'Which of these needs have you heard directly from customers?'],
    toneOfVoice: ['Tone of voice guides how your brand comes across. Include a few specific traits and how they show up in everyday writing.', 'How would these traits change the way you respond to a frustrated customer?'],
    messagingPillars: ['Key messages are the ideas you want people to remember across channels. Give each message a distinct point and a reason to believe it.', 'What evidence or example could you use to support each message?'],
    contentGuidelines: ['Content guidelines help writers make consistent choices. Include practical direction on topics, formats or how to handle claims.', 'Could a new writer use this guidance to decide whether a draft is ready?'],
    keywords: ['Keywords give your team a shared vocabulary. Include the terms your audience uses for its problems and the outcomes it wants.', 'Which terms would customers type when looking for this kind of help?'],
    dosAndDonts: ['Communication guidelines turn preferences into usable rules. Pair a specific writing choice with the wording or behavior to use instead.', 'Which rule would resolve a choice your team often has to make?'],
    brandVoiceExamples: ['Voice examples show how your guidelines read in practice. Compare two ways of handling a familiar moment such as a welcome email.', 'What makes the preferred example sound like your brand?'],
    brandAssets: ['Visual assets help people recognize your brand across materials. Record color values, typeface names and references your team can use.', 'Could a collaborator use these references to design a new page consistently?']
  };
  const JOURNEY_STATES = {
    confirmed: ['✓', 'User-confirmed'], saved: ['●', 'Saved · confirmation unknown'],
    draft: ['◇', 'Draft to review'], attention: ['!', 'Needs attention'],
    empty: ['○', 'Empty'], optional: ['–', 'Empty and optional'],
    unavailable: ['–', 'Use the Full Brand Profile'],
    complete: ['✓', 'Complete'], started: ['◐', 'In progress'],
    explore: ['○', 'Ready to explore'], optionalChapter: ['–', 'Optional chapter'], optionalSaved: ['●', 'Saved'],
    research: ['✓', 'Website excerpts processed'], researchFailed: ['!', 'Research needs attention'],
    researchPending: ['◇', 'Discovery draft prepared'], researchSaved: ['✓', 'Website evidence saved'], reviewClear: ['✓', 'No open reviews'],
    reviewOpen: ['○', 'Ready when you are'], approved: ['✓', 'Approved'],
    dnaReady: ['○', 'Ready to discover'], avatarReady: ['○', 'Ready to create'],
    avatarBlocked: ['○', 'Requires approved Brand DNA']
  };
  const ARCHETYPE_MEANINGS = {
    Explorer: 'Seeks freedom and new possibilities.', Sage: 'Seeks understanding and shares what it learns.',
    Hero: 'Meets challenges with courage and determination.', Ruler: 'Creates order and sets direction.',
    Magician: 'Imagines what could change and makes it possible.', Caregiver: 'Supports and protects others.',
    Creator: 'Turns original ideas into something tangible.', Everyman: 'Finds common ground and builds belonging.',
    Jester: 'Uses humor and play to connect.', Innocent: 'Looks for simplicity and possibility.',
    Rebel: 'Questions conventions and pushes for change.', Lover: 'Values connection, beauty and appreciation.'
  };
  const DNA_FIELDS = {
    primaryArchetype: 'Primary archetype', secondaryArchetype: 'Secondary archetype', personality: 'Brand personality',
    positioning: 'Positioning', reasoning: 'Reasoning', recommendedVoice: 'Recommended voice',
    recommendedVisualDirection: 'Recommended visual direction'
  };
  const FIELDS = Object.freeze({
    brandAssets: ['Brand Basics', 'Brand assets', 'assets'],
    brandCore: ['Foundation', 'Brand description', 'text'],
    valueProposition: ['Foundation', 'Value Proposition', 'text'],
    personas: ['Audience', 'Personas', 'personas'],
    toneOfVoice: ['Voice & Messaging', 'Tone of Voice', 'list'],
    messagingPillars: ['Voice & Messaging', 'Key messages', 'list'],
    contentGuidelines: ['Voice & Messaging', 'Content guidelines', 'list'],
    keywords: ['Voice & Messaging', 'Keywords', 'list'],
    dosAndDonts: ['Voice & Messaging', 'Communication guidelines', 'rules'],
    brandVoiceExamples: ['Voice & Messaging', 'Voice examples', 'examples']
  });
  function meaningful(value) {
    if (typeof value === 'string') return !!value.trim();
    if (Array.isArray(value)) return value.some(meaningful);
    return object(value) && Object.values(value).some(meaningful);
  }
  function emptyValue(value) {
    if (value == null) return true;
    if (typeof value === 'string') return !value.trim();
    if (Array.isArray(value)) return value.every(emptyValue);
    return object(value) && Object.values(value).every(emptyValue);
  }
  const STATUS = Object.freeze({ complete: 'Complete', partial: 'Needs attention', empty: 'Not started', neutral: 'Not applicable' });
  function confirmedValue(value) {
    if (typeof value === 'string') return !!value.trim() && !/^(?:not provided|not started|placeholder|n\/a|tbd|unknown|nicht angegeben|noch nicht begonnen)$/i.test(value.trim());
    if (Array.isArray(value)) return value.some(confirmedValue);
    return object(value) && Object.entries(value).some(([key, item]) => !['userApproved', 'revision', 'source', 'prompt'].includes(key) && confirmedValue(item));
  }
  function hasAvatarImage(avatar) {
    return typeof avatar?.imageUrl === 'string' && /^(https:\/\/|\/(?!\/))/.test(avatar.imageUrl);
  }
  function validGeneratedAvatarUrl(value) {
    if (typeof value !== 'string' || !/^https:\/\/[^/\\]/.test(value) || /[\s\\]/.test(value)) return false;
    try {
      const url = new URL(value);
      return !!url.hostname && !url.username && !url.password;
    } catch { return false; }
  }
  const AVATAR_ERROR_MESSAGES = Object.freeze({
    PROVIDER_NOT_CONFIGURED: 'The Avatar image service needs to be configured. Contact your workspace administrator.',
    PROVIDER_AUTH_FAILED: 'The Avatar image service rejected its credentials. Contact your workspace administrator.',
    PROVIDER_UNAVAILABLE: 'The Avatar image service is temporarily unavailable. Your Brand DNA is saved. Try again.',
    AVATAR_MODEL_UNAVAILABLE: 'The Avatar image model is unavailable. Contact your workspace administrator.',
    PROVIDER_RATE_LIMITED: 'The Avatar image service is busy. Wait a little before trying again.',
    PROVIDER_TIMEOUT: 'Avatar generation timed out. Your Brand DNA is saved. Try again.',
    INVALID_PROVIDER_RESPONSE: 'The Avatar image service returned an unreadable response. Try again.',
    AVATAR_IMAGE_INVALID: 'The Avatar image service returned no usable image. Try again.',
    AVATAR_REQUEST_REJECTED: 'The Avatar image service declined the request. Adjust the optional direction or contact support.',
    AVATAR_STORAGE_NOT_CONFIGURED: 'Avatar image storage needs to be configured. Contact your workspace administrator.',
    AVATAR_PERSISTENCE_FAILED: 'We could not save the Avatar image. Your Brand DNA is saved. Try again.',
    AVATAR_STORAGE_URL_INVALID: 'We could not verify the saved Avatar image link. Try again.',
    AVATAR_DNA_REQUIRED: 'Save and confirm Brand DNA before generating an avatar.',
    REQUEST_CANCELLED: 'Avatar generation was interrupted. Your direction is retained. Try again when ready.',
    AUTHENTICATION_REQUIRED: 'Your session expired. Sign in again. Your inputs are retained.',
    PERMISSION_DENIED: 'You do not have permission to change this Brand. Your inputs are retained.',
    STALE_UPDATE: REVISION_CONFLICT
  });
  const AVATAR_FALLBACK = 'Avatar generation could not be confirmed. Your direction is retained. Try again.';
  function avatarErrorMessage(code, status) {
    if (Object.hasOwn(AVATAR_ERROR_MESSAGES, code)) return AVATAR_ERROR_MESSAGES[code];
    if (status === 504) return 'The Avatar request timed out. Your Brand DNA is saved. Try again.';
    if (status === 429) return AVATAR_ERROR_MESSAGES.PROVIDER_RATE_LIMITED;
    return AVATAR_FALLBACK;
  }
  function avatarErrorReference(response, payload) {
    const id = payload?.requestId || response?.headers?.get('X-Request-ID');
    return typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id) ? id : '';
  }
  function acceptedAvatar(brand) {
    const dna = brand?.brand_core?.brandDNA, avatar = dna?.avatar;
    return dna?.userApproved === true && avatar?.userApproved === true && hasAvatarImage(avatar) ? avatar : null;
  }
  function hasOfficialLogo(brand) {
    return brand?.logo_url === `/api/brands/${brand?.id}/logo?revision=${brand?.logo_revision}`
      && Number.isSafeInteger(brand?.logo_revision) && brand.logo_revision > 0;
  }
  function avatarCanGenerate(dna) {
    return dna?.userApproved === true && meaningful(dna.primaryArchetype);
  }
  function stalePersonalityDraft(state, kind) {
    return state.revisionConflict || state[`${kind}DraftRevision`] != null
      && state[`${kind}DraftRevision`] !== state.brand.revision;
  }
  // Home uses this detailed onboarding checklist to suggest its next section.
  function readiness(brand) {
    const c = brand?.brand_core || {}, assets = c.brandAssets || {}, dna = c.brandDNA || {};
    const logo = hasOfficialLogo(brand);
    const module = type => Array.isArray(c.customTiles) && c.customTiles.find(tile => tile?.moduleType === type)?.content;
    const groups = [
      [brand?.name, assets.domain || c.website, c.brandCore, c.valueProposition],
      [dna.userApproved === true && dna.primaryArchetype, dna.userApproved === true && dna.secondaryArchetype],
      [Array.isArray(c.personas) && c.personas.some(p => confirmedValue(p?.name) && confirmedValue(p?.note || p?.description)) ? c.personas : null, module('icp') || module('audience')],
      [c.toneOfVoice, c.messagingPillars, c.contentGuidelines, c.keywords, c.dosAndDonts, c.brandVoiceExamples],
      [c.offers || module('product_knowledge'), c.proof || module('pitch_deck') || module('whitepaper')],
      [logo ? 'persisted logo' : null, assets.colors, assets.typography],
      [acceptedAvatar(brand)?.imageUrl]
    ];
    // Learnings has its own review counts; it does not change Brand setup readiness.
    return SECTIONS.filter(section => section !== 'Brand Learnings').map((section, index) => {
      const required = groups[index];
      const count = required?.filter(confirmedValue).length || 0;
      // Unaccepted DNA/Avatar information is partial, never complete.
      const optional = [null, [dna.primaryArchetype, dna.secondaryArchetype, dna.personality, dna.positioning], [c.personas, module('audience'), module('icp')], null, [c.valueProposition, module('business_plan')], assets.references, dna.avatar?.imageUrl];
      const any = count || confirmedValue(optional[index]);
      const status = !required ? 'neutral' : count === required.length ? 'complete' : any ? 'partial' : 'empty';
      return Object.freeze({ section, status, label: STATUS[status] });
    });
  }
  function website(value) {
    const text = String(value || '').trim();
    if (!text || text.length > 2048) throw new Error('website');
    let url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { throw new Error('website'); }
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')
      || !url.hostname.includes('.') || /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.)/i.test(url.hostname)) throw new Error('website');
    url.hash = '';
    return url.href;
  }
  function filteredSuggestions(raw) {
    if (!object(raw)) return {};
    const result = {};
    for (const [key, [, , type]] of Object.entries(FIELDS)) {
      const value = raw[key];
      if (type === 'assets' && object(value)) {
        const assets = {};
        for (const part of ['colors', 'references']) if (Array.isArray(value[part]) && value[part].length <= 100 && value[part].every(item => typeof item === 'string' && item.length <= 5000)) assets[part] = value[part].slice();
        if (typeof value.typography === 'string' && value.typography.length <= 5000) assets.typography = value.typography;
        // Domain comes from the user's website. Logos use their separate private boundary.
        if (Object.keys(assets).length) result[key] = assets;
      }
      if (type === 'text' && typeof value === 'string' && value.length <= 50000) result[key] = value;
      if (type === 'list' && Array.isArray(value) && value.length <= 100 && value.every(item => typeof item === 'string' && item.length <= 5000)) result[key] = value.slice();
      if (type === 'personas' && Array.isArray(value) && value.length <= 100 && value.every(item => object(item) && typeof item.name === 'string' && typeof item.note === 'string')) result[key] = value.map(item => ({ name: item.name.slice(0, 500), note: item.note.slice(0, 5000) }));
      if (type === 'rules' && object(value) && ['dos','donts'].every(k => Array.isArray(value[k]) && value[k].length <= 100 && value[k].every(item => typeof item === 'string' && item.length <= 5000))) result[key] = { dos: value.dos.slice(), donts: value.donts.slice() };
      if (type === 'examples' && object(value) && ['good','avoid'].every(k => typeof value[k] === 'string' && value[k].length <= 50000)) result[key] = { good: value.good, avoid: value.avoid };
    }
    return result;
  }
  function validCandidate(value) {
    return value?.status === 'candidate_found' && ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value.mime_type)
      && typeof value.image_base64 === 'string' && value.image_base64.length > 0 && value.image_base64.length <= 2 * 1024 * 1024 * 1.4 + 16
      && /^[A-Za-z0-9+/]+={0,2}$/.test(value.image_base64) && /^[a-f0-9]{64}$/.test(value.image_sha256 || '')
      && typeof value.candidate_url === 'string' && value.candidate_url.startsWith('https://');
  }
  // Resolve only within the already authorized Workspace catalog. A Board never
  // falls back to a different Brand, including when its association is unavailable.
  function resolveEntry(input) {
    const workspaces = input.catalog?.workspaces || [];
    if (!input.signedIn || input.publicToken || input.status !== 'ready') return { kind: 'empty', brands: [] };
    if (input.boardId) {
      const workspace = workspaces.find(w => w.boards.some(b => b.id === input.boardId));
      const board = workspace?.boards.find(b => b.id === input.boardId);
      const brand = input.boardAuthorized && workspace?.brands.find(b => b.id === board?.brand_id);
      return brand ? { kind: 'brand', brand, workspace } : { kind: 'empty', brands: [] };
    }
    const workspace = workspaces.find(w => w.id === input.workspaceId) || (workspaces.length === 1 ? workspaces[0] : null);
    const brands = workspace?.brands || [];
    const brand = brands.find(b => b.id === input.brandId) || (brands.length === 1 ? brands[0] : null);
    return brand ? { kind: 'brand', brand, workspace } : { kind: brands.length > 1 ? 'choice' : 'empty', brands, workspace };
  }
  function createSession(options) {
    const { getContext, fetchImpl = root.fetch.bind(root), validateBrand, onSave, onLogo } = options;
    const captured = { ...getContext() };
    let alive = true, flight = null;
    const pendingWrite = {};
    let pendingLogo = null;
    let brainDraft = null, enrichmentController = null, discoveryLoad = null, avatarController = null;
    const enrichmentTiles = new WeakMap();
    const initialStep = BUILDER.find(([id]) => id === options.initialBuilder);
    const state = {
      brand: options.brand, name: options.brand.name, core: clone(options.brand.brand_core),
      website: options.website || options.brand.brand_core?.brandAssets?.domain || options.brand.brand_core?.website || '',
      builder: initialStep?.[0] || (options.initialSection ? null : 'discover'), editField: null,
      discovery: clone(options.pendingData?.discovery || null),
      creationPhase: options.creationJourney ? options.pendingData?.creationPhase ?? creationStart(options.brand) : null,
      creationManual: options.creationManual === true || options.pendingData?.creationManual === true,
      creationName: options.pendingData?.creationName ?? '',
      creationRescan: false, discoveryError: '', discovering: false,
      discoveryDraft: options.pendingData?.discoveryDraft === true, revisionConflict: false,
      research: clone(options.pendingData?.research || null), researchEntry: options.creationJourney && options.pendingData?.creationInput ? clone(options.pendingData.creationInput) : { domain: options.website || options.brand.brand_core?.brandAssets?.domain || options.brand.brand_core?.website || '', description: '', founderUrl: '' }, questions: null, questionByField: clone(options.pendingData?.questionByField || {}), laterFields: clone(options.pendingData?.laterFields || {}),
      enrichment: clone(options.pendingData?.enrichment || null), enrichmentEdits: clone(options.pendingData?.enrichmentEdits || {}), enrichmentEditErrors: clone(options.pendingData?.enrichmentEditErrors || {}), founderDraft: null, founderDraftBase: null, section: initialStep?.[3] ?? Math.max(0, SECTIONS.indexOf(options.initialSection)), message: '', analysis: 'Not analyzed', logo: options.brand.logo_url ? 'Logo saved' : 'No logo yet. Initials are shown.',
      proposals: clone(options.pendingData?.proposals || {}), candidate: clone(options.pendingData?.candidate || null),
      dnaPreflight: null, dnaDraft: clone(options.pendingData?.dnaDraft || null), avatarDraft: clone(options.pendingData?.avatarDraft || null), avatarDirection: options.pendingData?.avatarDirection || '', file: options.pendingData?.file || null, fileData: options.pendingData?.fileData || null, syncRequired: false, reconciliationWarning: false, pending: '', deferred: false,
      dnaDraftRevision: options.pendingData?.dnaDraftRevision, avatarDraftRevision: options.pendingData?.avatarDraftRevision,
      personalityErrors: {}, avatarErrorReference: '', enrichmentFeedback: {}, enrichmentField: null,
      readOnly: options.brand.access?.canEditCanonicalBrand !== true || !['owner','admin','editor'].includes(options.brand.access?.role)
    };
    function editableCore(core) {
      const value = clone(core);
      for (const [key, [, , type]] of Object.entries(FIELDS)) {
        if (type !== 'assets' && !Object.hasOwn(value, key)) value[key] = type === 'text' ? '' : type === 'rules' ? { dos: [], donts: [] } : type === 'examples' ? { good: '', avoid: '' } : [];
      }
      return value;
    }
    state.core = editableCore(state.core);
    let baseline = stable({ name: state.name.trim(), website: normalizedWebsite(options.brand.brand_core?.brandAssets?.domain || options.brand.brand_core?.website || ''), core: state.core });
    function draftSignature() { return stable({ name: state.name.trim(), website: normalizedWebsite(state.website), core: editableCore(state.core) }); }
    function rebaseDraft(previous, local, confirmed) {
      if (stable(local) === stable(previous)) return confirmed === undefined ? undefined : clone(confirmed);
      if (!object(local) || !object(confirmed)) return local;
      const next = clone(local);
      for (const key of new Set([...Object.keys(previous || {}), ...Object.keys(confirmed)])) {
        const value = rebaseDraft(previous?.[key], local[key], confirmed[key]);
        if (value === undefined) delete next[key]; else next[key] = value;
      }
      return next;
    }
    function normalizedWebsite(value) { try { return website(value); } catch { return String(value || '').trim(); } }
    // Compatibility writes cannot latch the leaving guard after a confirmed save.
    Object.defineProperty(state, 'dirty', { get: () => contentDirty(), set() {}, enumerable: true });
    state.proposalErrors = clone(options.pendingData?.proposalErrors || {}); state.proposalChoices = clone(options.pendingData?.proposalChoices || {});
    state.autoKeys = (options.pendingData?.autoKeys || []).slice(); state.autoValues = clone(options.pendingData?.autoValues || {}); state.addedCount = 0;
    function contentDirty() { return draftSignature() !== baseline; }
    let notify = () => {};
    function current() {
      const live = getContext();
      return alive && live.account === captured.account && live.generation === captured.generation
        && live.brandId === captured.brandId && live.workspaceId === captured.workspaceId && live.authorized !== false;
    }
    function changed() { if (current()) { try { notify(); } catch { state.message = state.dirty ? 'The view could not be updated. Your inputs are retained.' : 'Brand Profile saved. Refresh the view if the update is not visible everywhere yet.'; } } }
    function errorText(response, fallback, payload) {
      if (response.status === 409) {
        state.revisionConflict = true;
        return REVISION_CONFLICT;
      }
      if (response.status === 401) { state.readOnly = true; return 'Your session expired. Sign in again. Your inputs are retained.'; }
      if (response.status === 403) { state.readOnly = true; return 'You do not have permission to change this Brand. Your inputs are retained.'; }
      if (response.status === 404) { state.readOnly = true; return 'This Brand or workspace is no longer available. Your inputs are retained.'; }
      const code = payload?.error?.code || payload?.code;
      if (['BRAND_PROTECTION_UNAVAILABLE','WRITE_CONTRACT_REQUIRED'].includes(code)) return 'Protected Brand saving is unavailable. Reload after the update; your inputs are retained.';
      if (code === 'STORAGE_UNAVAILABLE') return 'Logo storage is temporarily unavailable. Your Brand information can still be saved.';
      if (['UNSUPPORTED_FILE', 'FILE_TOO_LARGE'].includes(code)) return 'Choose PNG, JPEG, WebP or GIF, up to 2 MB.';
      if (code === 'DATABASE_UNAVAILABLE') return 'The database is temporarily unavailable. Your inputs are retained. Try again.';
      const enrichmentErrors = {
        PROVIDER_UNAVAILABLE: 'The AI provider is temporarily unavailable. Retry, or continue editing manually.',
        PROVIDER_SCHEMA_REJECTED: 'The AI service rejected the response schema. Continue manually and contact support.',
        PROVIDER_NOT_CONFIGURED: 'The AI service is not configured. Continue editing manually and contact support.',
        PROVIDER_AUTH_FAILED: 'The AI service credentials were rejected. Continue editing manually and contact support.',
        PROVIDER_RATE_LIMITED: 'The AI service is busy. Retry later or continue editing manually.',
        PROVIDER_CONTEXT_TOO_LARGE: 'The AI service could not process this much context. Your inputs are retained. Use a shorter description or field assistance.',
        MODEL_RESPONSE_TRUNCATED: 'The AI response was incomplete. Your inputs are retained. Retry or continue manually.',
        MODEL_RESPONSE_REFUSED: 'The AI service declined this request. Your inputs are retained. Continue manually.',
        UNSUPPORTED_MODEL_RESPONSE: 'The AI service returned an unsupported response format. Your inputs are retained.',
        INVALID_PROVIDER_RESPONSE: 'The AI service returned an unreadable response. Your inputs are retained.',
        INVALID_MODEL_JSON: 'The AI response could not be validated. Retry, or continue editing manually.',
        MODEL_RESPONSE_TOO_LARGE: 'The AI response exceeded the processing limit. Your inputs are retained.',
        PROVIDER_TIMEOUT: 'The AI provider timed out. Retry, or continue editing manually.',
        INVALID_AI_OUTPUT: 'The AI response could not be validated. Retry, or continue editing manually.',
        NO_USABLE_WEBSITE_EVIDENCE: 'No usable website excerpts were selected. Edit the website or add a brand description.',
        ENRICHMENT_FAILED: 'Draft processing failed. Your inputs are retained. Retry or continue manually.',
        REQUEST_CANCELLED: 'Research was interrupted. Your inputs are retained. Retry when ready.'
      };
      if (enrichmentErrors[code]) return enrichmentErrors[code];
      if (['empty_content','http_error','dns_failed','timeout','retrieval_failed','unsupported_content_type','robots_disallowed'].includes(code)) return 'Website research was unsuccessful. Edit the website or use a brand description.';
      if (['invalid_url','unsupported_scheme','unsafe_destination','invalid_host','credentials_not_allowed','port_not_allowed'].includes(code)) return 'Enter a valid public HTTPS website, or continue with a brand description.';
      return fallback;
    }
    function run(kind, operation, field = null) {
      if (!current()) { state.message = 'Workspace or Brand context is no longer available.'; notify(); return Promise.resolve(false); }
      if (state.readOnly) return Promise.resolve(false);
      if (flight) return flight;
      if (state.syncRequired && kind !== 'Loading Brand Profile…') { state.message = 'Saved on the server. Reload saved Brand to synchronize.'; changed(); return Promise.resolve(false); }
      if (state.pending || state.returning) return Promise.resolve(false);
      state.pending = kind; state.enrichmentField = field;
      if (field) delete state.enrichmentFeedback[field];
      changed();
      flight = (async () => {
        try { return await operation(); }
        catch { if (current()) { if (kind === 'Analyzing website…') state.analysis = 'Analysis failed'; state.message = kind === 'Analyzing website…' ? 'Website analysis failed. Retry or continue manually.' : kind === 'Preparing enrichment draft…' ? 'Suggestions could not be prepared. Try again or continue editing.' : kind === 'Preparing Founder Story…' ? 'Founder Story could not be prepared. Your inputs are retained.' : kind === 'Uploading logo…' ? 'Logo upload failed. Your file is retained. Retry the upload.' : 'The save was not confirmed. Your inputs are retained. Retry safely.'; if (field) state.enrichmentFeedback[field] = state.message; } return false; }
        finally { flight = null; state.pending = ''; state.enrichmentField = null; if (!current()) refreshContext(); changed(); }
      })();
      return flight;
    }
    async function jsonRequest(url, method, body, signal) {
      const response = await fetchImpl(url, { ...(signal ? { signal } : {}), method, credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!current()) return null;
      const payload = await response.json().catch(() => null);
      if (!current()) return null;
      return { response, payload };
    }
    function proposalValue(core, key, value) {
      return object(core[key]) && object(value) ? { ...clone(core[key]), ...clone(value) } : clone(value);
    }
    function keepProposal(key) {
      if (!current() || state.readOnly || state.pending) return;
      delete state.proposals[key]; delete state.proposalErrors[key]; delete state.proposalChoices[key];
      state.autoKeys = state.autoKeys.filter(item => item !== key);
      changed();
    }
    async function canonicalMutation(previous, draft, operation, atomicEvidence = false, review = null) {
      const command = writes.command(previous, draft, captured.workspaceId, operation);
      if (atomicEvidence) {
        const path='/brand_core/'+enrichment.KEY, exists=Object.hasOwn(previous.brand_core,enrichment.KEY);
        command.changes=command.changes.filter(c=>c.path!==path&&!c.path.startsWith(path+'/'));
        command.changes.push({path,action:exists?'replace':'add',expected:exists?{exists:true,value:previous.brand_core[enrichment.KEY]}:{exists:false},value:draft.brand_core[enrichment.KEY]});
      }
      if (operation === 'domain_fill') for (const change of command.changes) change.action = 'fill_empty';
      const result = await writes.submit({ fetchImpl, brandId: previous.id, command, pending: pendingWrite, current,
        discoveryId: (atomicEvidence || review?.identity) && state.discovery?.revision === previous.revision && !state.discovery.stale ? state.discovery.id : null,
        requireReview: !!review?.section || !!review?.identity || atomicEvidence && state.creationPhase !== null,
        confirmReview: review && options.confirmEnrichmentReview ? (message, preview) => options.confirmEnrichmentReview(preview, { ...review, previous, command }) : options.confirmReview || root.confirm?.bind(root) });
      if (!current()) return null;
      return result;
    }
    async function persistSuggestions(keys, values = state.proposals) {
      const previous = state.brand, core = clone(previous.brand_core);
      keys = keys.filter(key => {
        if (stable(proposalValue(core, key, values[key])) !== stable(core[key])) return true;
        keepResolved(key); return false;
      });
      if (!keys.length) return true;
      for (const key of keys) core[key] = proposalValue(core, key, values[key]);
      let result;
      try { result = await canonicalMutation(previous, { name: previous.name, brand_core: core }, values === state.autoValues ? 'domain_fill' : 'domain_accept'); }
      catch {
        state.message = 'The save was not confirmed. Your inputs are retained. Retry safely.';
        for (const key of keys) state.proposalErrors[key] = state.message;
        return false;
      }
      if (!result) return false;
      if (!result.response.ok) {
        state.message = errorText(result.response, 'The save was not confirmed. Your inputs are retained. Retry safely.', result.payload);
        for (const key of keys) state.proposalErrors[key] = state.message;
        if (result.response.status === 409) {
          const latest = await verifyBrand();
          if (latest) {
            // Rebase only untouched draft fields. Keep genuine manual edits for their own save.
            const prior = editableCore(previous.brand_core), local = editableCore(state.core), fresh = editableCore(latest.brand_core);
            state.core = rebaseDraft(prior, local, fresh);
            if (state.name.trim() === previous.name.trim()) state.name = latest.name;
            if (normalizedWebsite(state.website) === normalizedWebsite(previous.brand_core?.brandAssets?.domain || previous.brand_core?.website)) state.website = latest.brand_core?.brandAssets?.domain || latest.brand_core?.website || '';
            state.brand = latest;
            baseline = stable({ name: latest.name.trim(), website: normalizedWebsite(latest.brand_core?.brandAssets?.domain || latest.brand_core?.website), core: fresh });
            state.autoKeys = []; // Current values now require a deliberate new decision.
            for (const key of keys) if (stable(proposalValue(latest.brand_core, key, state.proposals[key])) === stable(latest.brand_core[key])) keepResolved(key);
            try { await onSave(latest); } catch { state.reconciliationWarning = true; }
          }
        }
        return false;
      }
      const confirmed = await verifyBrand();
      if (!validateBrand(result.payload, previous.id) || !confirmed || confirmed.revision !== previous.revision + 1
        || confirmed.name !== previous.name || stable(confirmed.brand_core) !== stable(core)) {
        state.syncRequired = true;
        state.message = 'Brand Profile saved on the server. Reload saved Brand to synchronize. Your inputs are retained.';
        for (const key of keys) state.proposalErrors[key] = state.message;
        return false;
      }
      for (const key of keys) {
        state.core[key] = rebaseDraft(editableCore(previous.brand_core)[key], state.core[key], confirmed.brand_core[key]);
        if (key === 'brandAssets' && object(state.proposals[key])) {
          for (const part of Object.keys(values[key])) if (stable(state.proposals[key][part]) === stable(values[key][part])) delete state.proposals[key][part];
          if (!Object.keys(state.proposals[key]).length) keepResolved(key);
        } else keepResolved(key);
      }
      state.brand = confirmed;
      baseline = stable({ name: confirmed.name.trim(), website: normalizedWebsite(confirmed.brand_core?.brandAssets?.domain || confirmed.brand_core?.website), core: editableCore(confirmed.brand_core) });
      try { await onSave(confirmed); } catch { state.reconciliationWarning = true; }
      state.message = 'Brand Profile saved';
      return true;
    }
    function keepResolved(key) { delete state.proposals[key]; delete state.proposalErrors[key]; delete state.proposalChoices[key]; }
    function applyProposal(key) {
      if (!Object.hasOwn(state.proposals, key)) return Promise.resolve(false);
      return run('Saving website suggestion…', async () => {
        state.proposalChoices[key] = 'website'; changed();
        return persistSuggestions([key]);
      });
    }
    function retryAutomatic() {
      return run('Saving website suggestion…', async () => {
        const keys = state.autoKeys.filter(key => Object.hasOwn(state.proposals, key));
        if (!keys.length) return false;
        const saved = await persistSuggestions(keys, state.autoValues);
        if (saved) { state.addedCount = keys.reduce((count, key) => count + (key === 'brandAssets' ? Object.keys(state.autoValues[key]).length : 1), 0); state.autoKeys = []; }
        return saved;
      });
    }
    function analyze() {
      return run('Analyzing website…', async () => {
        let domain;
        try { domain = website(state.website); } catch { state.message = 'Enter a valid public HTTPS website.'; return false; }
        state.deferred = false; state.analysis = 'Analyzing website…'; state.message = '';
        const result = await jsonRequest('/api/analyze-brand-domain', 'POST', { domainUrl: domain, brandId: state.brand.id });
        if (!result) return false;
        state.research = result.payload?.research?.version === 'brand-domain-research/v1' ? result.payload.research : null;
        if (!result.response.ok) {
          const code = result.payload?.error?.code;
          state.analysis = code === 'empty_content' ? 'No usable information found' : 'Analysis failed';
          const fallback = ['invalid_url','unsupported_scheme','credentials_not_allowed','invalid_host','port_not_allowed','unsafe_destination'].includes(code) ? 'Enter a valid public HTTPS website.'
            : code === 'empty_content' ? 'No usable information found. You can fill in your Brand Profile manually.' : 'Website analysis failed. Retry or continue manually.';
          state.message = errorText(result.response, fallback, result.payload); return false;
        }
        const suggestions = filteredSuggestions(result.payload?.suggestions);
        state.proposals = {}; state.proposalErrors = {}; state.proposalChoices = {}; state.autoKeys = []; state.autoValues = {}; state.addedCount = 0;
        for (const [key, value] of Object.entries(suggestions)) {
          if (!meaningful(value)) continue;
          const proposed = proposalValue(state.brand.brand_core, key, value);
          if (stable(proposed) === stable(state.brand.brand_core[key])) continue;
          state.proposals[key] = value;
          // Assets contain independent details; never replace existing colors or typography.
          if (key === 'brandAssets') {
            const empty = {}, conflict = {};
            for (const [part, item] of Object.entries(value)) {
              if (!meaningful(item)) continue;
              if (emptyValue(state.brand.brand_core[key]?.[part]) && emptyValue(state.core[key]?.[part])) empty[part] = item;
              else if (stable(item) !== stable(state.brand.brand_core[key]?.[part])) conflict[part] = item;
            }
            delete state.proposals[key];
            if (Object.keys(empty).length) { state.proposals[key] = empty; state.autoKeys.push(key); }
            state.assetConflicts = conflict;
          } else if (emptyValue(state.brand.brand_core[key]) && emptyValue(state.core[key])) state.autoKeys.push(key);
        }
        state.analysis = Object.values(suggestions).some(meaningful) ? 'Review website suggestions' : 'No usable information found'; state.section = SECTIONS.indexOf('Review');
        if (state.autoKeys.length) {
          const keys = state.autoKeys.slice();
          state.autoValues = Object.fromEntries(keys.map(key => [key, clone(state.proposals[key])]));
          if (await persistSuggestions(keys, state.autoValues)) { state.addedCount = keys.reduce((count, key) => count + (key === 'brandAssets' ? Object.keys(state.autoValues[key]).length : 1), 0); state.autoKeys = []; }
        }
        if (state.assetConflicts && Object.keys(state.assetConflicts).length) state.proposals.brandAssets = { ...(state.proposals.brandAssets || {}), ...state.assetConflicts };
        state.assetConflicts = null;
        state.candidate = validCandidate(result.payload?.logoDiscovery) ? clone(result.payload.logoDiscovery) : null;
        state.logo = state.candidate ? state.brand.logo_source === 'uploaded' ? 'Your uploaded logo has priority. It was kept.' : 'Review the suggested logo' : 'No suitable logo found. Upload your own logo.';
        return true;
      });
    }
    // Explicit BW-46.2 workflow: no empty-field automatic adoption.
    function discoveryEndpoint() {
      return '/api/brands/'+state.brand.id+'/discovery?'+new URLSearchParams({
        workspaceId: captured.workspaceId, revision: String(state.brand.revision)
      });
    }
    function updateDiscovery(record, research, candidate = record?.candidate) {
      if (!object(record) || !Number.isSafeInteger(record.revision)) return;
      const { draft, candidate: logo, ...details } = record;
      const reference = logo ? { status: logo.status, candidate_url: logo.candidate_url, mime_type: logo.mime_type, image_sha256: logo.image_sha256 } : null;
      state.discovery = { ...details, candidate: reference, ...(research ? { research } : {}), originId: record.originId || draft?.originId };
      state.creationName = record.review?.name === 'accepted' ? state.brand.name : record.identity?.name || state.brand.name;
      if (record.domain) state.researchEntry.domain = record.domain;
      if (research) state.research = research;
      state.candidate = !record.stale && !record.review?.logo && validCandidate(candidate)
        ? { ...candidate, discoveryDomain: record.domain } : null;
    }
    async function loadDiscovery() {
      if (!current() || state.readOnly || state.discovery || state.pending || discoveryLoad) return;
      const revision = state.brand.revision;
      const controller = new AbortController();
      discoveryLoad = controller;
      try {
        const result = await jsonRequest(discoveryEndpoint(), 'GET', undefined, controller.signal);
        if (!result?.response.ok || state.pending || state.discovery || state.readOnly || revision !== state.brand.revision) return;
        const record = result.payload?.discovery;
        if (!record) return;
        updateDiscovery(record, record.research);
        const draft = record.draft;
        if (draft?.version === enrichment.VERSION && draft.revision === revision && !state.enrichment) {
          const reviewed = state.brand.brand_core[enrichment.KEY]?.fields || {};
          draft.fields = Object.fromEntries(Object.entries(draft.fields).filter(([key, field]) =>
            reviewed[key]?.originId !== field.originId));
          state.enrichment = draft;
          for (const item of draft.questions) {
            state.questionByField[item.id] ||= { field: item.id, language: draft.language, items: [item], answers: {} };
          }
        }
        if (!record.domain) state.creationManual = true;
        changed();
      } catch { /* Saved Brand Profile remains available independently of discovery. */ }
      finally { discoveryLoad = null; }
    }
    function discover(input, { replace = false } = {}) {
      if (!current() || state.readOnly || state.pending) return Promise.resolve(false);
      discoveryLoad?.abort();
      if (input.domainUrl && !state.researchEntry.domain) state.researchEntry.domain = input.domainUrl;
      state.discoveryError = '';
      state.discovering = true;
      return enrichProfile({ ...input, discovery: 'website-first' }, { guided: true, discovery: true, onboarding: true, replace })
        .finally(() => { state.discovering = false; changed(); });
    }
    function cancelDiscovery() {
      if (!state.discovering || !enrichmentController) return false;
      state.discoveryError = 'Research was interrupted. Your inputs are retained. Retry when ready.';
      enrichmentController.abort();
      return true;
    }
    function changeDiscovery(action) {
      return run(action === 'initials' ? 'Saving your review…' : 'Checking the logo preview…', async () => {
        const record = state.discovery;
        if (!record || record.stale || record.revision !== state.brand.revision) return false;
        if (!record.id && action === 'initials') {
          state.candidate = null; record.review.logo = 'initials'; return true;
        }
        if (!record.id || !current()) return false;
        const result = await jsonRequest(discoveryEndpoint(), 'POST', { action, discoveryId: record.id });
        if (!result?.response.ok) {
          state.message = action === 'preview_logo' ? 'The logo preview is unavailable. You can upload a logo or continue with initials.' : 'Your choice could not be saved. Try again.';
          return false;
        }
        if (action === 'initials') {
          record.review.logo = 'initials';
          state.candidate = null;
        } else if (validCandidate(result.payload?.candidate)) {
          state.candidate = { ...result.payload.candidate, discoveryDomain: record.domain };
        }
        return true;
      });
    }
    function approveIdentity(part) {
      return run('Saving Brand Profile…', async () => {
        const previous = state.brand, record = state.discovery;
        if (state.revisionConflict || record?.stale || record && record.revision !== previous.revision) {
          state.message = 'These discoveries use an earlier Brand Profile. Refresh research to review new suggestions.';
          return false;
        }
        if (contentDirty()) { state.message = 'Save your profile edits before deciding on suggestions.'; return false; }
        const name = part === 'name' ? (state.creationName || previous.name).trim() : previous.name;
        if (!name || name.length > 160 || /[\u0000-\u001f\u007f]/.test(name)) {
          state.message = 'Enter a Brand name between 1 and 160 characters.'; return false;
        }
        const core = part === 'website' ? { ...previous.brand_core, brandAssets: { ...previous.brand_core.brandAssets, domain: record.domain }} : previous.brand_core;
        const draft = { name, brand_core: core };
        if (name === previous.name && writes.equal(core, previous.brand_core)) return true;
        let result;
        try { result = await canonicalMutation(previous, draft, 'profile_edit', false, { identity: part }); }
        catch (error) {
          if (error.message !== 'REVIEW_CANCELLED') throw error;
          state.message = 'Review canceled. Your drafts are retained.';
          return false;
        }
        if (!result?.response.ok) {
          if (result) state.message = errorText(result.response, 'The save was not confirmed. Your inputs are retained. Retry safely.', result.payload);
          return false;
        }
        const confirmed = await verifyBrand();
        if (!confirmed || confirmed.revision !== previous.revision + 1 || confirmed.name !== name || !writes.equal(confirmed.brand_core, core)) {
          state.syncRequired = true; state.message = 'Brand Profile saved on the server. Reload saved Brand to synchronize. Your inputs are retained.'; return false;
        }
        state.brand = confirmed; state.name = confirmed.name; state.core = editableCore(confirmed.brand_core);
        state.website = savedWebsite(confirmed); baseline = draftSignature();
        if (state.enrichment?.revision === previous.revision && record && record.revision === previous.revision) state.enrichment.revision = confirmed.revision;
        if (record) { record.revision = confirmed.revision; record.review[part] = 'accepted'; }
        state.message = 'Brand Profile saved';
        try { await onSave(confirmed); } catch { state.reconciliationWarning = true; }
        return true;
      });
    }
    function enrichProfile(input = {}, { guided = false, discovery = false, onboarding = false, replace = false } = {}) {
      const sectionRequest = guided && !discovery;
      const failed = sectionRequest ? 'Suggestions could not be prepared. Try again or continue editing.' : 'The research request could not be completed. Your inputs are retained. Retry or continue manually.';
      const action = input.action || 'draft';
      const field = input.field;
      return run('Preparing enrichment draft…', async () => {
        function fail(message) {
          if (field) state.enrichmentFeedback[field] = message;
          state.message = message;
          return false;
        }
        if (contentDirty()) return fail('Save Brand Profile before enrichment.');
        const revision = state.brand.revision;
        const scoped = input.targetFields || (field ? [field] : onboarding ? enrichment.onboardingFields : Object.keys(enrichment.validators));
        const previous = state.enrichment?.revision === revision ? state.enrichment : null;
        const refining = guided && action === 'suggest' && (input.answers || []).some(entry => entry.answer.trim());
        if (guided && action !== 'questions' && !refining && !(onboarding && replace) && scoped.some(key => (onboarding ? enrichment.isReviewItem : enrichment.isSuggestion)(previous?.fields[key]))) {
          return fail('Review or discard the current draft before generating again.');
        }
        const controller = new AbortController();
        enrichmentController = controller;
        let result;
        try {
          result = await jsonRequest('/api/enrich-brand-profile', 'POST', {
            ...input, action, brandId: state.brand.id, workspaceId: captured.workspaceId,
            revision, language: options.language?.() || 'en'
          }, controller.signal);
        } finally { enrichmentController = null; }
        if (!current() || state.readOnly) return false;
        const draft = result?.payload;
        const diagnostics = draft?.diagnostics;
        state.enrichmentDiagnostics = object(diagnostics) &&
          (diagnostics.fieldIssues === undefined || Array.isArray(diagnostics.fieldIssues) && diagnostics.fieldIssues.every(object)) ? diagnostics : null;
        if (!result?.response.ok) {
          if (onboarding) {
            state.discoveryError = result ? errorText(result.response, failed, draft) : failed;
            if ((!state.discovery || !state.discovery.domain) && draft?.discovery) updateDiscovery(draft.discovery, draft.research);
            else if (!state.discovery && draft?.research) state.research = draft.research;
          } else if (!sectionRequest) {
            state.analysis = 'Research unsuccessful';
            state.research = draft?.research || null;
            state.discoveryDraft = false;
          }
          return fail(result ? errorText(result.response, failed, draft) : failed);
        }
        const questions = draft?.questions;
        const responseValid = draft?.version === enrichment.VERSION && draft.brandId === state.brand.id &&
          draft.revision === revision && state.brand.revision === revision &&
          Array.isArray(questions) && questions.every(q => object(q) && scoped.includes(q.id) && typeof q.question === 'string') &&
          object(draft.fields) && Object.entries(draft.fields).every(([key, proposal]) => {
            if (!scoped.includes(key) || !object(proposal) || !Array.isArray(proposal.evidence) ||
              !proposal.evidence.every(object) || proposal.qualityIssues !== undefined && !Array.isArray(proposal.qualityIssues)) return false;
            try { return proposal.value === null || enrichment.valid(key, proposal.value); }
            catch { return false; }
          });
        if (!responseValid || action === 'questions' && !questions.length) {
          if (!sectionRequest) state.analysis = 'Research unsuccessful';
          return fail('The enrichment response could not be validated. Retry or continue manually.');
        }
        if (onboarding && draft.discovery) {
          updateDiscovery({ ...draft.discovery, originId: draft.originId }, draft.research);
          delete draft.discovery;
          state.creationRescan = false;
          if (!input.domainUrl) state.creationPhase = 1;
        }
        if (action === 'questions') {
          const guide = { field, language: draft.language, items: clone(questions), answers: state.questionByField[field]?.answers || {} };
          if (guided) state.questionByField[field] = guide;
          state.questions = guide;
          state.message = 'Questions are optional. Answer what you can.'; return true;
        }
        const incoming = Object.fromEntries(scoped.map(key => [key, draft.fields[key] ||
          { classification: 'missing', outcome: 'no_value_generated', value: null, evidence: [] }]));
        const useResearch = input.domainUrl || !guided || discovery;
        const research = useResearch ? draft.research || null : state.research;
        const fields = Object.values(incoming);
        const preserved = refining && enrichment.isSuggestion(previous?.fields[field]) && !enrichment.isSuggestion(incoming[field]);
        if (guided) {
          const fieldInputs = { ...previous?.fieldInputs };
          for (const key of Object.keys(previous?.fields || {})) {
            fieldInputs[key] ||= { origin: previous.origin, originId: previous.originId, input: previous.input };
          }
          if (preserved) delete incoming[field];
          for (const key of Object.keys(incoming)) {
            fieldInputs[key] = { origin: draft.origin, originId: draft.originId, input: draft.input };
          }
          const edits = previous ? { ...state.enrichmentEdits } : {};
          const editErrors = previous ? { ...state.enrichmentEditErrors } : {};
          const laterFields = { ...state.laterFields };
          const guides = { ...state.questionByField };
          for (const key of Object.keys(incoming)) {
            delete edits[key];
            delete editErrors[key];
            delete laterFields[key];
          }
          for (const item of questions) {
            guides[item.id] ||= { field: item.id, language: draft.language, items: [clone(item)], answers: {} };
          }
          state.enrichment = { ...draft, research, fields: { ...previous?.fields, ...incoming }, fieldInputs };
          state.enrichmentEdits = edits;
          state.enrichmentEditErrors = editErrors;
          state.laterFields = laterFields;
          state.questionByField = guides;
          if (discovery && !onboarding) {
            state.discoveryDraft = Object.values(incoming).some(enrichment.isSuggestion);
            const next = BUILDER.find(([id]) => enrichment.sections[id]?.some(key => enrichment.isReviewItem(incoming[key])));
            state.builder = next?.[0] || 'brand_foundation';
            state.section = next?.[3] ?? 0;
          }
        } else {
          state.enrichment = { ...draft, fields: incoming };
          state.enrichmentEdits = {};
          state.enrichmentEditErrors = {};
          state.builder = null;
          state.section = SECTIONS.indexOf('Review');
        }
        state.questions = null;
        if (useResearch) {
          state.research = research;
          state.analysis = draft.sourceIssue ? 'Website unavailable. Review the description-based draft.' : input.domainUrl ? 'Review website suggestions' : 'Not analyzed';
        }
        if (preserved) {
          state.enrichmentFeedback[field] = 'Your current draft is still available. AI could not prepare a suitable refinement.';
          state.message = state.enrichmentFeedback[field];
        } else if (draft.sourceIssue) state.message = 'Website unavailable. Review the description-based draft.';
        else if (fields.some(enrichment.isSuggestion)) state.message = 'Review enrichment suggestions';
        else if (fields.length === 1 && enrichment.outcomeLabels[enrichment.outcome(fields[0])]) state.message = enrichment.outcomeLabels[enrichment.outcome(fields[0])];
        else state.message = 'No suggestions are ready to accept. See the generation results.';
        return true;
      }, field);
    }
    function editEnrichment(key, value) {
      if (!current() || state.readOnly || state.pending || !state.enrichment?.fields?.[key]) return false;
      let valid=false;try { valid=enrichment.valid(key,value); } catch { /* unsafe shape */ }
      (state.enrichmentEditErrors ||= {})[key]=!valid;
      if (value !== undefined) (state.enrichmentEdits ||= {})[key] = clone(value);
      return valid;
    }
    function createEnrichmentTile(type) {
      let tiles=enrichmentTiles.get(state.enrichment);
      if(!tiles){tiles=new Map();enrichmentTiles.set(state.enrichment,tiles);}
      if(!tiles.has(type))tiles.set(type,options.createTile?.(type));
      const tile=tiles.get(type);return tile?clone(tile):undefined;
    }
    function enrichmentPlan(section) {
      return enrichment.plan(state.brand.brand_core,state.enrichment,{revision:state.brand.revision,
        authorized:current()&&!state.readOnly&&state.brand.access?.canEditCanonicalBrand===true&&['owner','admin','editor'].includes(state.brand.access?.role),
        dirty:contentDirty(),edits:state.enrichmentEdits,errors:state.enrichmentEditErrors,createTile:createEnrichmentTile,targetFields:enrichment.sections[section]});
    }
    function decideEnrichment(key, decision) { return saveEnrichment([{key,decision}]); }
    function acceptAllEnrichment() { return saveEnrichment(null); }
    function acceptSectionEnrichment(section) {
      if (state.builder !== section || !Object.hasOwn(enrichment.sections, section)) return Promise.resolve(false);
      return saveEnrichment(null, section);
    }
    function clearEnrichment() {
      state.enrichmentFeedback = {};
      state.enrichment = null;
      state.enrichmentEdits = {};
      state.enrichmentEditErrors = {};
      state.questions = null;
    }
    function saveEnrichment(decisions, section) {
      return run('Saving enrichment decision…', async () => {
        const draft = state.enrichment;
        if (!draft || draft.revision !== state.brand.revision) { state.message = 'This proposal is stale. Reload and generate again.'; return false; }
        if (contentDirty()) { state.message = 'Save your profile edits before deciding on suggestions.'; return false; }
        const previous = state.brand, plan=enrichmentPlan(section);
        let core=previous.brand_core;
        const selected=decisions || plan.accepted.map(key=>({key,decision:'accepted'}));
        if (!selected.length) { state.message='No eligible suggestions. Review the items needing attention.'; return false; }
        if (!decisions) core=plan.core;
        for (const {key,decision} of decisions || []) {
          if (decision==='accepted'&&!plan.accepted.includes(key)) { state.message=plan.excluded.find(item=>item.key===key)?.reason || 'Enter a valid suggested value.'; return false; }
          const value=Object.hasOwn(state.enrichmentEdits || {},key)?state.enrichmentEdits[key]:draft.fields[key]?.value;
          core=enrichment.adopt(core,draft,key,decision,value,createEnrichmentTile);
        }
        let result;
        try {
          result = await canonicalMutation(previous,{name:previous.name,brand_core:core},'profile_edit',true,
            {section,keys:selected.map(item=>item.key),decisions:selected,excluded:section ? plan.excluded : plan.excluded.filter(({key})=>enrichment.isReviewItem(draft.fields[key]))});
        } catch (error) {
          if (error.message !== 'REVIEW_CANCELLED') throw error;
          state.message = 'Review canceled. Your drafts are retained.';
          return false;
        }
        if (!result?.response.ok) { state.message = result ? errorText(result.response,'Enrichment decision could not be saved.',result.payload) : 'Enrichment decision could not be saved.'; return false; }
        const confirmed = await verifyBrand();
        if (!confirmed || !writes.equal(confirmed.brand_core,core) || confirmed.name!==previous.name || confirmed.revision !== previous.revision + 1) {
          state.syncRequired=true;state.message='Brand Profile saved on the server. Reload saved Brand to synchronize. Your inputs are retained.';return false;
        }
        state.brand=confirmed;state.core=editableCore(confirmed.brand_core);baseline=draftSignature();
        // Only this confirmed own mutation can carry the remaining proposals forward.
        draft.revision=confirmed.revision;
        if (state.discovery?.revision === previous.revision && !state.discovery.stale &&
          selected.some(({ key }) => draft.fields[key]?.originId === state.discovery.originId)) state.discovery.revision = confirmed.revision;
        for (const { key } of selected) {
          delete draft.fields[key];
          delete draft.fieldInputs?.[key];
          delete state.enrichmentEdits[key];
          delete state.enrichmentEditErrors[key];
        }
        try { await onSave(confirmed); } catch { state.reconciliationWarning=true; }
        state.message='Brand Profile saved';return true;
      });
    }
    function founderTile(create = false) {
      const tiles = (state.core.customTiles || []).filter(t => t.moduleType === 'founder_story');
      if (tiles.length > 1) return null;
      if (tiles[0] || !create) return tiles[0] || null;
      const tile = options.createTile('founder_story'); (state.core.customTiles ||= []).push(tile); return tile;
    }
    function founderSignature(tile) {
      return stable({ source: tile?.moduleData?.founderStory || {}, narrative: tile?.content || '' });
    }
    function stageFounderNarrative() {
      if (!current() || state.readOnly || state.pending) return false;
      const tile = founderTile(); if (!tile?.content?.trim()) return false;
      state.founderDraft = tile.content;
      state.founderDraftBase = { revision: state.brand.revision, tileId: tile.id, signature: founderSignature(tile) };
      return true;
    }
    function generateFounder() {
      return run('Preparing Founder Story…', async () => {
        const tile = founderTile();
        const source = tile?.moduleData?.founderStory || {};
        if (!tile || !options.validateFounder?.(source, { brandName: state.name })?.ok) {
          state.message = 'Add founder identity and at least two story details first.'; return false;
        }
        const expected = { revision: state.brand.revision, tileId: tile.id, signature: founderSignature(tile) };
        const result = await jsonRequest('/api/generate-founder-story', 'POST', { moduleType: 'founder_story', source,
          brandContext: { brandName: state.name, positioning: state.core.brandCore || '' }, existingNarrative: tile.content || '' });
        if (!result?.response.ok || typeof result.payload?.narrative !== 'string' || !result.payload.narrative.trim() || result.payload.narrative.length > (options.founderNarrativeMax || 6000)) {
          state.message = 'Founder Story could not be prepared. Your inputs are retained.'; return false;
        }
        if (state.brand.revision !== expected.revision || founderTile()?.id !== expected.tileId || founderSignature(founderTile()) !== expected.signature) {
          state.message = 'This proposal is stale. Reload and generate again.'; return false;
        }
        state.founderDraftBase = expected;
        state.founderDraft = result.payload.narrative; state.message = 'Review the narrative before accepting.'; return true;
      });
    }
    async function acceptFounder() {
      if (!current() || state.readOnly || state.pending || !state.founderDraft?.trim() || state.founderDraft.length > (options.founderNarrativeMax || 6000)) return false;
      const tile = founderTile(); if (!tile || !options.validateFounder?.(tile.moduleData?.founderStory || {}, {brandName: state.name})?.ok) { state.message = 'Add founder identity and at least two story details first.'; changed(); return false; }
      const base = state.founderDraftBase;
      if (!base || base.revision !== state.brand.revision || base.tileId !== tile.id || base.signature !== founderSignature(tile)) {
        state.message = 'This proposal is stale. Reload and generate again.'; changed(); return false;
      }
      const previous = clone(tile);
      tile.content = state.founderDraft;
      tile.moduleData = { ...tile.moduleData, founderStoryLifecycle: { status: 'accepted', acceptedAt: new Date().toISOString() } };
      const saved = await save();
      if (saved) { state.founderDraft = null; state.founderDraftBase = null; }
      else Object.assign(tile, previous);
      changed(); return saved;
    }
    // This destination-owned seam deliberately does not use website adoption.
    // The canonical record establishes baseline before any draft value changes.
    async function stageValueProposition(input) {
      const ready = () => current() && !state.readOnly && !flight && !state.pending && !state.returning
        && !state.deferred && !state.syncRequired && !state.reconciliationWarning && !contentDirty()
        && !Object.keys(state.proposals).length && !state.file && !state.candidate && !state.dnaDraft && !state.avatarDraft && !state.avatarDirection;
      if (!ready() || input?.path !== '/brand_core/valueProposition' || typeof input.value !== 'string'
        || !input.value.trim() || input.value.length > 2000 || typeof input.revalidate !== 'function') return false;
      const matches = brand => brand?.id === state.brand.id && brand.revision === input.revision
        && brand.access?.canEditCanonicalBrand === true && ['owner','admin','editor'].includes(brand.access.role)
        && writes.equal(Object.hasOwn(brand.brand_core, 'valueProposition')
          ? { exists: true, value: brand.brand_core.valueProposition } : { exists: false }, input.expected);
      const comparison = { revision: input.revision, expected: clone(input.expected) };
      if (!matches(state.brand) || !await input.revalidate(comparison)) return false;
      const fresh = await verifyBrand();
      if (!ready() || !fresh || !matches(fresh) || !await input.revalidate(comparison) || !ready()) return false;
      if (writes.equal(fresh.brand_core.valueProposition, input.value)) return false;
      brainDraft = { revision: input.revision, expected: clone(input.expected), revalidate: input.revalidate };
      state.core.valueProposition = input.value;
      state.builder = null;
      state.section = 0;
      changed();
      return true;
    }
    function save(acceptance = null) {
      return run('Saving Brand Profile…', async () => {
        if (brainDraft && (state.brand.revision !== brainDraft.revision
          || !writes.equal(Object.hasOwn(state.brand.brand_core, 'valueProposition')
            ? { exists: true, value: state.brand.brand_core.valueProposition } : { exists: false }, brainDraft.expected)
          || !await brainDraft.revalidate())) {
          state.message = options.language?.() === 'de'
            ? 'Der Vorschlag ist veraltet. Kehre zum Gespräch zurück und vergleiche erneut. Deine Eingaben bleiben erhalten.'
            : 'This proposal is stale. Return to the conversation and compare again. Your inputs are retained.';
          return false;
        }
        const name = brainDraft && state.name === state.brand.name ? state.brand.name : state.name.trim();
        if (!name.trim() || name.length > 160) { state.message = 'Enter a Brand name between 1 and 160 characters.'; return false; }
        let domain = '';
        if (state.website.trim()) { try { domain = website(state.website); } catch { state.message = 'Enter a valid public HTTPS website.'; return false; } }
        const submitted = draftSignature();
        const core = clone(state.core);
        if (acceptance) core.brandDNA = acceptance.dna;
        const unchangedBrainWebsite = brainDraft && normalizedWebsite(state.website)
          === normalizedWebsite(state.brand.brand_core?.brandAssets?.domain || state.brand.brand_core?.website || '');
        if (!unchangedBrainWebsite && (object(core.brandAssets) || domain)) core.brandAssets = { ...(object(core.brandAssets) ? core.brandAssets : {}), domain };
        const websiteChanged = normalizedWebsite(state.website) !== normalizedWebsite(state.brand.brand_core?.brandAssets?.domain || state.brand.brand_core?.website || '');
        if (websiteChanged && !domain && typeof core.website === 'string') core.website = '';
        const revision = state.brand.revision;
        // UI defaults are presentation; unchanged defaults never become write intent.
        const editableBaseline = editableCore(state.brand.brand_core);
        for (const key of Object.keys(core)) if (!Object.hasOwn(state.brand.brand_core, key) && writes.equal(core[key], editableBaseline[key])) delete core[key];
        const operation = acceptance?.operation || 'profile_edit';
        const command = writes.command(state.brand, { name, brand_core: core }, captured.workspaceId, operation);
        const expectedCore = writes.apply(state.brand, command).brand_core;
        const result = await canonicalMutation(state.brand, { name, brand_core: core }, operation);
        if (!result) return false;
        if (!result.response.ok) { state.message = errorText(result.response, 'The save was not confirmed. Your inputs are retained. Retry safely.', result.payload); return false; }
        if (!validateBrand(result.payload, state.brand.id)) { state.message = 'The save response could not be verified. Your inputs are retained.'; return false; }
        const brand = await verifyBrand();
        if (!brand || !validateBrand(brand, state.brand.id) || brand.revision !== revision + (command.changes.length ? 1 : 0) || brand.name !== name
          || !writes.equal(brand.brand_core, expectedCore) || brand.logo_revision !== state.brand.logo_revision || brand.logo_url !== state.brand.logo_url) {
          // Reload must rebase an unverified approval from the last confirmed revision.
          if (!acceptance) state.brand = result.payload;
          state.syncRequired = true;
          state.message = 'Brand Profile saved on the server. Reload saved Brand to synchronize. Your inputs are retained.';
          return false;
        }
        state.brand = brand;
        brainDraft = null;
        // Inputs may change during an in-flight save. Clear only the submitted draft.
        if (draftSignature() === submitted) { state.name = brand.name; state.core = editableCore(brand.brand_core); state.website = domain; }
        baseline = stable({ name: brand.name.trim(), website: domain, core: editableCore(brand.brand_core) });
        state.dirty = contentDirty();
        state.message = state.dirty ? 'Brand Profile saved. Your newer edits are retained.' : 'Brand Profile saved';
        // Confirmation is authoritative. A later projection failure cannot undo it.
        try { await onSave(brand); state.reconciliationWarning = false; }
        catch { state.reconciliationWarning = true; state.message = 'Brand Profile saved. Refresh the view if the update is not visible everywhere yet.'; }
        return true;
      });
    }
    async function verifyBrand() {
      const controller = new root.AbortController();
      const timeout = root.setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetchImpl(`/api/brands/${state.brand.id}`, { signal: controller.signal, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
        const brand = await response.json().catch(() => null);
        return current() && response.ok && validateBrand(brand, state.brand.id) ? brand : null;
      } catch { return null; } finally { root.clearTimeout(timeout); }
    }
    function stable(value) {
      if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
      if (object(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
      return JSON.stringify(typeof value === 'string' ? value.trim() : value);
    }
    function logoMutation(action, extra) {
      return run('Uploading logo…', async () => {
        const revision = state.brand.logo_revision || 0;
        const requestId = options.requestId();
        let input = { contract: 'brand_logo_v1', action, expected_revision: revision, request_id: requestId, workspace_id: captured.workspaceId, ...extra };
        if (pendingLogo && writes.equal({...pendingLogo,request_id:input.request_id},input)) input=pendingLogo; else pendingLogo=input;
        const discoveryId = state.discovery?.revision === state.brand.revision && !state.discovery.stale ? state.discovery.id : null;
        const result = await writes.submitLogo({fetchImpl,brandId:state.brand.id,input,current,discoveryId,confirmReview:options.confirmReview || root.confirm?.bind(root)});
        if (!result) return false;
        if (!result.response.ok) {
          state.logo = 'Logo upload failed';
          state.message = result.payload?.error?.code === 'UPLOADED_LOGO_PRESERVED' ? 'Your uploaded logo has priority. It was kept.'
            : result.payload?.error?.code === 'CANDIDATE_CHANGED' ? 'The suggested logo changed. Analyze the website again before confirming.'
            : errorText(result.response, 'Logo upload failed. Your file is retained. Retry the upload.', result.payload);
          return false;
        }
        const logo = result.payload?.logo;
        if (!current()) return false;
        if ((logo?.brand_id != null && logo.brand_id !== state.brand.id) || (logo?.changed != null && typeof logo.changed !== 'boolean') || result.payload?.contract !== 'brand_logo_v1' || result.payload.request_id !== input.request_id || !logo
          || logo.logo_revision !== revision + 1 || (action === 'remove' ? logo.logo_url !== null : logo.logo_url !== `/api/brands/${state.brand.id}/logo?revision=${logo.logo_revision}`)) {
          state.message = 'The logo save could not be verified. Retry or reload the latest Brand.'; return false;
        }
        pendingLogo = null;
        // A valid committed response owns this logo revision even if the next read fails.
        state.brand = { ...state.brand, ...logo, logo_source: logo.source, logo_updated_at: logo.updated_at };
        state.file = null; state.fileData = null; state.candidate = null;
        state.dirty = contentDirty();
        const confirmed = await verifyBrand();
        if (!confirmed || confirmed.logo_revision !== logo.logo_revision || confirmed.logo_url !== logo.logo_url) {
          state.syncRequired = true; state.logo = 'Logo saved. Synchronization needed.';
          state.message = 'Logo saved on the server. Reload saved Brand to synchronize.'; return false;
        }
        state.brand = confirmed;
        if (state.discovery) state.discovery.review.logo = action === 'remove' ? '' : 'accepted';
        try { await onLogo(state.brand.id, logo, confirmed); }
        catch { state.reconciliationWarning = true; state.message = 'Logo saved. Refresh the view if the update is not visible everywhere yet.'; }
        if (action !== 'remove' && !await verifyLogo(confirmed.logo_url)) {
          state.syncRequired = true; state.logo = 'Logo saved. Synchronization needed.';
          state.message = 'Logo saved on the server. Reload saved Brand to synchronize.'; return false;
        }
        state.logo = action === 'remove' ? 'No logo yet. Initials are shown.' : 'Logo saved';
        if (!state.syncRequired && !state.reconciliationWarning) state.message = action === 'remove' ? 'Logo removed' : 'Logo saved';
        return true;
      });
    }
    async function verifyLogo(url) {
      if (!root.Image) {
        try { return (await fetchImpl(url, { credentials: 'same-origin', cache: 'no-store' })).ok; } catch { return false; }
      }
      return new Promise(resolve => {
        const image = new root.Image();
        const timer = root.setTimeout(() => finish(false), 12000);
        const finish = ok => { root.clearTimeout(timer); image.onload = image.onerror = null; resolve(current() && ok); };
        image.onload = () => finish(image.naturalWidth > 0); image.onerror = () => finish(false); image.src = url;
      });
    }
    function upload() {
      if (!state.fileData) { state.message = 'Choose a logo file first.'; changed(); return Promise.resolve(false); }
      return logoMutation('upload', { image_base64: state.fileData.base64, mime_type: state.fileData.mime });
    }
    function removeLogo() {
      if (!state.brand.logo_url || !current() || state.readOnly) return Promise.resolve(false);
      return logoMutation('remove', {});
    }
    function useLogo() {
      const candidate = state.candidate;
      if (!candidate || candidate.discoveryDomain && (state.discovery.stale || state.discovery.revision !== state.brand.revision)) return Promise.resolve(false);
      let domain;
      try { domain = website(candidate.discoveryDomain || state.website); } catch { state.message = 'Enter a valid public HTTPS website.'; changed(); return Promise.resolve(false); }
      return logoMutation('discover', { website: domain, candidate_url: candidate.candidate_url, image_sha256: candidate.image_sha256 });
    }
    async function chooseFile(file, read = file => new Promise((resolve, reject) => {
      const reader = new root.FileReader(); reader.onerror = reject; reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.readAsDataURL(file);
    })) {
      if (!current() || state.readOnly || state.pending) return false;
      if (!file || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size <= 0 || file.size > 2 * 1024 * 1024) {
        state.message = 'Choose PNG, JPEG, WebP or GIF, up to 2 MB.'; changed(); return false;
      }
      state.deferred = false; state.file = file; state.fileData = null; state.pending = 'Reading logo…'; changed();
      try {
        const base64 = await read(file);
        if (!current() || state.file !== file) return false;
        state.fileData = { mime: file.type, base64 }; state.message = 'Logo preview ready. Choose Upload logo to save it.'; return true;
      } catch { if (current()) state.message = 'The file could not be read. Choose the file again.'; return false; }
      finally { if (current()) { state.pending = ''; changed(); } }
    }
    async function reload() {
      return run('Loading Brand Profile…', async () => {
        const response = await fetchImpl(`/api/brands/${state.brand.id}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        if (!current()) return false;
        const brand = await response.json().catch(() => null);
        if (!current()) return false;
        if (!response.ok || !validateBrand(brand, state.brand.id)) { state.message = errorText(response, 'Brand Profile could not be loaded. Retry.'); return false; }
        // Refresh untouched fields; preserve only genuine local edits against the latest baseline.
        const previous = state.brand;
        state.core = rebaseDraft(editableCore(previous.brand_core), state.core, editableCore(brand.brand_core));
        if (state.name.trim() === previous.name.trim()) state.name = brand.name;
        if (normalizedWebsite(state.website) === normalizedWebsite(previous.brand_core?.brandAssets?.domain || previous.brand_core?.website)) state.website = brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || '';
        for (const [key, value] of Object.entries(state.proposals)) if (stable(proposalValue(brand.brand_core, key, value)) === stable(brand.brand_core[key])) keepResolved(key);
        pendingWrite.command = null; pendingWrite.token = null;
        state.brand = brand; baseline = stable({ name: brand.name.trim(), website: normalizedWebsite(brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || ''), core: editableCore(brand.brand_core) }); state.dirty = contentDirty(); state.readOnly = brand.access.canEditCanonicalBrand !== true || !['owner','admin','editor'].includes(brand.access.role);
        state.revisionConflict = false;
        if (state.personalityErrors.avatar === REVISION_CONFLICT) {
          state.personalityErrors.avatar = '';
          state.avatarErrorReference = '';
        }
        state.syncRequired = !!brand.logo_url && !await verifyLogo(brand.logo_url);
        state.logo = state.syncRequired ? 'Logo saved. Synchronization needed.' : brand.logo_url ? 'Logo saved' : 'No logo yet. Initials are shown.';
        state.message = 'Latest Brand loaded. Your unsaved inputs are retained; review them before saving.';
        try { await onSave(brand); state.reconciliationWarning = false; } catch { state.reconciliationWarning = true; state.message = 'Latest Brand loaded. Refresh the view if the update is not visible everywhere yet.'; }
        return true;
      });
    }
    function requestDna() {
      if (!current() || state.readOnly || state.pending) return;
      if (contentDirty()) { state.message = 'Save Brand Profile before generating DNA.'; changed(); return; }
      state.dnaPreflight = options.dnaPreflight?.(state.core) || { status: 'usable' };
      if (state.dnaPreflight.status === 'usable') return generateDna();
      state.message = 'Review your Founder Story'; changed();
    }
    function generateDna() {
      return generatePersonality('dna', 'Generating Brand DNA…', async () => {
        if (contentDirty()) { state.message = 'Save Brand Profile before generating DNA.'; return false; }
        const result = await jsonRequest('/api/discover-brand-dna', 'POST', { brandId: state.brand.id, revision: state.brand.revision,
          brandBrainData: clone(state.core), refineGuidance: '', ...(options.founderContext?.(state.core, state.dnaPreflight) ? { founderStoryContext: options.founderContext(state.core, state.dnaPreflight) } : {}) });
        if (!result?.response.ok || !result.payload?.primaryArchetype || !result.payload?.secondaryArchetype) {
          state.message = result ? errorText(result.response, 'Brand DNA generation failed. Retry safely.', result.payload) : 'Brand DNA generation failed. Retry safely.'; return false;
        }
        state.dnaPreflight = null; state.dnaDraft = clone(result.payload); state.dnaDraftRevision = state.brand.revision;
        state.message = 'Review generated Brand DNA'; return true;
      });
    }
    function generateAvatar() {
      return generatePersonality('avatar', 'Generating Brand Avatar…', async () => {
        if (contentDirty() || !avatarCanGenerate(state.brand.brand_core?.brandDNA)) { state.message = 'Save and confirm Brand DNA before generating an avatar.'; return false; }
        const controller = new root.AbortController();
        avatarController = controller;
        state.avatarErrorReference = '';
        let result;
        try {
          result = await jsonRequest('/api/generate-brand-avatar', 'POST', { brandId: state.brand.id, revision: state.brand.revision,
            brandBrainData: clone(state.brand.brand_core), brandDNA: clone(state.brand.brand_core.brandDNA), optionalUserDirection: state.avatarDirection }, controller.signal);
        } catch {
          if (current()) state.message = avatarErrorMessage(controller.signal.aborted ? 'REQUEST_CANCELLED' : '');
          return false;
        } finally { avatarController = null; }
        if (!result) return false;
        const { response, payload } = result;
        if (!response.ok || !validGeneratedAvatarUrl(payload?.imageUrl)) {
          state.avatarErrorReference = avatarErrorReference(response, payload);
          const fallback = avatarErrorMessage(response.ok ? 'AVATAR_STORAGE_URL_INVALID' : payload?.error?.code || payload?.code, response.status);
          const sharedError = [401, 403, 404, 409].includes(response.status) || payload?.code === 'DATABASE_UNAVAILABLE';
          state.message = sharedError ? errorText(response, fallback, payload) : fallback;
          return false;
        }
        state.avatarDraft = { ...clone(payload), userApproved: false }; state.avatarDraftRevision = state.brand.revision;
        state.message = 'Review generated Brand Avatar'; return true;
      });
    }
    async function generatePersonality(kind, label, generate) {
      if (!current() || state.readOnly || state.pending) return false;
      if (kind === 'avatar') { state.avatarErrorReference = ''; state.personalityErrors.avatar = ''; }
      const success = await run(label, generate);
      state.personalityErrors[kind] = success ? '' : state.message;
      changed();
      return success;
    }
    async function acceptPersonality(kind) {
      const key = `${kind}Draft`, draft = state[key];
      if (!current() || state.readOnly || state.pending || !draft) return false;
      if (stalePersonalityDraft(state, kind)) {
        state.message = state.revisionConflict ? REVISION_CONFLICT : 'This draft uses an earlier Brand Profile. Generate a fresh draft before approving.';
        changed(); return false;
      }
      const previous = state.core.brandDNA || {};
      const canonical = state.brand.brand_core.brandDNA;
      if (kind === 'avatar' && !avatarCanGenerate(canonical)) return false;
      // Keep approval data out of the manual edit buffer until authoritative readback.
      const dna = kind === 'dna' ? { ...previous, ...draft, userApproved: true }
        : { ...previous, avatar: { ...canonical?.avatar, ...draft, userApproved: true } };
      if (kind === 'dna') {
        if (canonical?.avatar) dna.avatar = canonical.avatar;
        else delete dna.avatar;
      }
      if (kind === 'avatar') state.avatarErrorReference = '';
      const saved = await save({ operation: `accept_${kind}`, dna });
      state.personalityErrors[kind] = saved ? '' : state.message;
      if (saved) {
        state[key] = null;
        state[`${kind}DraftRevision`] = undefined;
        if (kind === 'avatar') state.avatarDirection = '';
        if (!state.reconciliationWarning) state.message = kind === 'dna' ? 'Brand DNA approved' : 'Brand Avatar approved';
      }
      changed();
      return saved;
    }
    function discard() {
      brainDraft = null;
      state.name = state.brand.name; state.core = editableCore(state.brand.brand_core); state.website = state.core.brandAssets?.domain || state.core.website || '';
      baseline = draftSignature(); clearEnrichment(); state.questionByField = {}; state.founderDraft = null; state.founderDraftBase = null; state.dirty = false; state.file = null; state.fileData = null; state.candidate = null; state.proposals = {}; state.dnaDraft = null; state.avatarDraft = null; state.avatarDirection = ''; state.dnaPreflight = null;
    }
    function refreshContext() {
      const live = getContext();
      if (!alive || flight || live.account !== captured.account || live.brandId !== captured.brandId || live.workspaceId !== captured.workspaceId || live.authorized !== true) return false;
      captured.generation = live.generation;
      return true;
    }
    return { state, current, discover, loadDiscovery, cancelDiscovery, changeDiscovery, approveIdentity, belongsToAccount(account) { return account === captured.account; }, refreshContext, founderTile, stageFounderNarrative, generateFounder, acceptFounder, analyze, enrichProfile, editEnrichment, decideEnrichment, enrichmentPlan, acceptAllEnrichment, acceptSectionEnrichment, clearEnrichment, save: () => save(), upload, removeLogo, useLogo, chooseFile, applyProposal, keepProposal, retryAutomatic, reload,
      discard, stageValueProposition, requestDna, generateDna, acceptDna: () => acceptPersonality('dna'),
      generateAvatar, acceptAvatar: () => acceptPersonality('avatar'), contentDirty,
      subscribe(fn) { notify = fn; }, invalidate() { alive = false; avatarController?.abort(); discoveryLoad?.abort(); enrichmentController?.abort(); state.discovery = null; brainDraft = null; state.questions = null; state.questionByField = {}; state.founderDraft = null; state.founderDraftBase = null; state.researchEntry = { domain: '', description: '', founderUrl: '' }; state.enrichment = null; state.enrichmentEdits = {}; state.file = null; state.fileData = null; state.candidate = null; state.proposals = {}; state.dnaDraft = null; state.avatarDraft = null; state.avatarDirection = ''; state.core = {}; state.website = ''; state.name = ''; },
      dirty() { return contentDirty(); }, busy() { return !!state.pending; } };
  }

  function mount(container, options) {
    const doc = container.ownerDocument;
    const session = createSession({...options,confirmEnrichmentReview: (preview, review) => confirmEnrichmentReview(preview,review)}), s = session.state;
    let fileInput = null, lastFocusKey = null, hasRendered = false, updateWebsiteDraft = () => {};
    const failedAvatarImages = new Set();
    let refreshJourney = () => {};
    const learnings = root.FunklixBrandLearnings?.create({ brand: s.brand, workspaceId:options.getContext().workspaceId, document: doc, language: options.language, fetchImpl: options.fetchImpl, current: session.current });
    const t = key => root.FunklixLanguage.t(key, options.language());
    function node(tag, text, parent) { const n = doc.createElement(tag); if (text) n.textContent = text; if (parent) parent.append(n); return n; }
    const announcement = node('div', '', container);
    announcement.className = 'sr-only';
    announcement.setAttribute('role', 'status');
    announcement.setAttribute('aria-atomic', 'true');
    function button(key, parent, action, id = key) {
      const b = node('button', t(key), parent); b.type = 'button'; b.dataset.profileKey = id;
      if (key === 'Save Brand Profile and continue' || key === 'Confirm and save Brand Profile') b.className = 'fk-btn fk-btn-primary';
      b.disabled = !!s.pending || !!s.returning; b.addEventListener('click', action); return b;
    }
    // Decorative section marks; text, status descriptions and button contracts stay authoritative.
    function sectionIcon(index, parent) {
      const paths = [
        'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
        'M9 3c12 6-6 12 6 18M15 3C3 9 21 15 9 21M8 7h8M8 17h8',
        'M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 3a4 4 0 0 1 0 8M22 21v-3a4 4 0 0 0-3-4',
        'M21 11a8 8 0 0 1-8 8H7l-5 3 2-6a8 8 0 1 1 17-5ZM8 9h8M8 13h5',
        'M12 3 3 7l2 9 7 5 7-5 2-9-9-4ZM8 12l3 3 5-6',
        'M3 3h18v18H3ZM3 16l5-5 4 4 3-3 6 6M15 7h1',
        'M4 21v-3a8 8 0 0 1 16 0v3M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
        'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
        'M3 21v-3a5 5 0 0 1 10 0v3M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 12h5v8h-5ZM17 12V9a2 2 0 0 1 4 0v3',
        'M20 7a9 9 0 0 0-15-1L2 9M2 3v6h6M4 17a9 9 0 0 0 15 1l3-3M22 21v-6h-6',
        'M8 4H4v17h16V4h-4M8 2h8v5H8ZM8 12h8M8 16h6'
      ];
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); svg.classList.add('profile-section-icon');
      const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', paths[index]); svg.append(path); parent.prepend(svg);
    }
    function textField(label, value, parent, update, multiline = false, id = label) {
      const wrap = node('label', '', parent); wrap.className = 'profile-field'; node('span', t(label), wrap);
      const input = node(multiline ? 'textarea' : 'input', '', wrap); input.value = value || ''; input.dataset.profileKey = id;
      if (multiline) input.rows = 4;
      input.disabled = s.readOnly || !!s.pending || !!s.returning;
      input.addEventListener('input', () => {
        update(input.value);
        s.dirty = true;
        const status = input.closest('.profile-field-card')?.querySelector('.profile-field-status');
        if (status && !s.builder) status.textContent = t('Unsaved changes');
        if (s.builder && input.closest('[data-builder-field]')) refreshJourney();
      }); return input;
    }
    function readable(value, parent) {
      if (Array.isArray(value)) { const list = node('ul', '', parent); value.forEach(item => readable(item, node('li', '', list))); }
      else if (object(value)) { Object.entries(value).forEach(([key, item]) => { if (meaningful(item)) { const line = node('div', '', parent); node('strong', t({ colors: 'Colors', typography: 'Typography', references: 'References', domain: 'Website', name: 'Name', note: 'Description', description: 'Description', benefit: 'Benefit', evidence: 'Evidence', good: 'Good example', avoid: 'Avoid', dos: 'Do', donts: 'Avoid', toneSignals: 'Tone signals', missionSignals: 'Mission signals', audienceSignals: 'Audience signals', messagingSignals: 'Messaging signals', visualSignals: 'Visual signals' }[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')), line); readable(item, line); } }); }
      else if (meaningful(value)) node('p', String(value), parent);
    }
    function enrichmentLabel(key) {
      return t(FIELDS[key]?.[1] || { mission: 'Mission', vision: 'Vision', values: 'Values' }[key] || key);
    }
    function enrichmentCurrent(key) {
      try { return { available: true, value: enrichment.target(s.brand.brand_core, key) }; }
      catch { return { available: false, value: null }; }
    }
    const classificationLabel = key => t({ai_interpretation:'AI suggestion',website_supported:'Website-supported',user_provided:'Based on your description',conflicting:'Conflicting information',missing:'Needs more information',unavailable:'Current value unavailable'}[key] || 'Unsupported suggestion');
    function outcomeLabel(field) {
      const label=enrichment.outcomeLabels[enrichment.outcome(field)];
      return label?t(label):classificationLabel(field.classification);
    }
    const diagnosticLabels = {
      invalid_value:'Suggestion excluded: invalid field value.',
      unsupported_field:'Suggestion excluded: unsupported field.',
      invalid_classification:'Suggestion excluded: invalid classification.',
      invalid_evidence:'Unsupported citations were excluded; factual suggestions require valid evidence.',
      language_mismatch:'Suggestion withheld: output language differs. Edit manually or explicitly generate again.',
      field_semantic_mismatch:'AI could not prepare content that fits this field. Try again or edit the field yourself.',
      field_purpose_review:'Suggestion withheld: review whether it serves this field.',
      claim_grounding_review:'Suggestion withheld: a quantified claim needs supporting evidence.',
      factual_claim_grounding_review:'Suggestion withheld: a factual claim needs supporting evidence.'
    };
    function sourceDetails(field,parent,key,label='View sources') {
      if (!field.evidence?.length) return;
      const details=node('details','',parent);details.dataset.disclosure='proposal-sources:'+key;
      node('summary',t(label),details);
      for(const e of field.evidence) {
        const quote=node('blockquote',e.excerpt,details);
        node('p',t({explicit_user_input:'Based on your description',authorized_canonical_brand:'Saved value',accepted_field_evidence:'Previously reviewed evidence'}[e.origin] || (e.url?'Website evidence':'User-provided information')),quote);
        if(e.url) { const url=enrichment.url(e.url);if(url){const link=node('a',url,quote);link.href=url;link.target='_blank';link.rel='noopener noreferrer';} }
      }
    }
    // One native modal, scoped to enrichment only. The writer retains the server token.
    function confirmEnrichmentReview(preview,review) {
      if(!session.current()||!preview?.review_token||!Array.isArray(preview.changes)||!writes.equal(preview.changes,review.command.changes))return Promise.resolve(false);
      const applied=writes.apply(review.previous,{...review.command,changes:preview.changes});
      const after=applied.brand_core;
      return new Promise(resolve=>{
        const focus=doc.activeElement,dialog=node('dialog','',doc.body);dialog.className='brand-suggestion-dialog';
        const title=node('h2',t('Review Brand Profile changes'),dialog);title.id='brand-suggestion-review-title';dialog.setAttribute('aria-labelledby',title.id);
        if (review.identity) node('p', t(review.identity === 'name' ? 'Confirm this brand name' : 'Confirm this website'), dialog);
        else node('p',review.decisions.every(item=>item.decision==='accepted')?(review.keys.length===1?t('1 suggestion will be saved'):review.keys.length+' '+t('suggestions will be saved')):t('Your review decision will be saved.'),dialog);
        const changes=node('div','',dialog);changes.className='profile-confirm-changes';changes.tabIndex=0;changes.setAttribute('role','region');changes.setAttribute('aria-labelledby',title.id);
        if (review.identity) {
          const oldValue = review.identity === 'name' ? review.previous.name : savedWebsite(review.previous);
          const newValue = review.identity === 'name' ? applied.name : after.brandAssets.domain;
          node('strong', t('Saved value'), changes); node('p', oldValue || t('Empty'), changes);
          node('strong', t('After confirmation'), changes); node('p', newValue, changes);
        }
        for(const key of review.keys || []) {
          const row=node('section','',changes);node('h3',enrichmentLabel(key),row);
          node('strong',t('Saved value'),row);
          try {const value=enrichment.target(review.previous.brand_core,key);if(meaningful(value))readable(value,row);else node('p',t('Empty'),row);} catch {node('p',t('Current value unavailable'),row);}
          const decision=review.decisions.find(item=>item.key===key)?.decision;
          if(decision!=='accepted')node('p',t(decision),row);
          node('strong',t('After confirmation'),row);try {const value=enrichment.target(after,key);if(meaningful(value))readable(value,row);else node('p',t('Empty'),row);} catch {node('p',t('Current value unavailable'),row);}
        }
        if(review.excluded?.length) {const details=node('details','',changes);node('summary',t('Skipped suggestions')+' ('+review.excluded.length+')',details);for(const item of review.excluded)node('p',enrichmentLabel(item.key)+': '+t(item.reason),details);}
        const actions=node('div','',dialog);actions.className='profile-review-actions';
        const close=value=>{root.clearInterval(contextWatch);dialog.close();dialog.remove();if(focus?.isConnected)focus.focus();resolve(value);};
        const cancel=node('button',t('Cancel'),actions);cancel.type='button';cancel.addEventListener('click',()=>close(false));
        const confirm=node('button',t('Confirm changes'),actions);confirm.type='button';confirm.className='fk-btn fk-btn-primary';confirm.addEventListener('click',()=>close(session.current()&&!s.readOnly));
        dialog.addEventListener('cancel',event=>{event.preventDefault();close(false);});
        dialog.addEventListener('keydown',event=>{
          if(event.key!=='Tab')return;
          const focusable=[...dialog.querySelectorAll('button,summary,a[href],[tabindex="0"]')].filter(n=>!n.disabled&&n.getClientRects().length);
          const next=event.shiftKey&&doc.activeElement===focusable[0]?focusable.at(-1):!event.shiftKey&&doc.activeElement===focusable.at(-1)?focusable[0]:null;
          if(next){event.preventDefault();next.focus();}
        });
        const contextWatch=root.setInterval(()=>{if(!session.current()||s.readOnly)close(false);},100);
        dialog.showModal();cancel.focus();
      });
    }
    function proposalShape(key,value) {
      const type=FIELDS[key]?.[2] || (enrichment.modules.includes(key)?'text':null);
      const list=v=>Array.isArray(v)&&v.every(item=>typeof item==='string');
      if(type==='text')return typeof value==='string';
      if(type==='list')return list(value);
      if(type==='personas')return Array.isArray(value)&&value.every(p=>object(p)&&Object.keys(p).every(k=>['name','note'].includes(k))&&typeof p.name==='string'&&typeof p.note==='string');
      if(!object(value))return false;
      if(type==='rules')return Object.keys(value).every(k=>['dos','donts'].includes(k))&&list(value.dos)&&list(value.donts);
      if(type==='examples')return Object.keys(value).every(k=>['good','avoid'].includes(k))&&typeof value.good==='string'&&typeof value.avoid==='string';
      return type==='assets'&&Object.entries(value).every(([key,item])=>['colors','typography','references'].includes(key)&&(key==='typography'?typeof item==='string':list(item)));
    }
    function proposalEditor(key,value,parent,onChange) {
      // Shapes already validated by the shared adoption contract; no JSON parser UI.
      const wrap=node('div','',parent);wrap.className='profile-proposal-editor';
      const update=next=>{value=next;onChange(next);};
      const input=(label,text,change,id,multi=true)=>textField(label,text,wrap,change,multi,id);
      function list(label,items,change,id) {
        const group=node('fieldset','',wrap);node('legend',t(label),group);
        const draw=()=>{
          group.querySelectorAll(':scope > :not(legend)').forEach(n=>n.remove());
          items.forEach((item,index)=>{
            const row=node('div','',group);row.className='profile-list-row';
            const field=textField(t(label)+' '+(index+1),item,row,text=>{items[index]=text;change(items.slice());},false,id+'-'+index);
            field.setAttribute('aria-label',t(label)+' '+(index+1));
            for(const [label,offset] of [['Move up',-1],['Move down',1]]) {
              const move=button(label,row,()=>{[items[index],items[index+offset]]=[items[index+offset],items[index]];change(items.slice());draw();group.querySelector('[data-profile-key="'+id+'-'+(index+offset)+'"]')?.focus();},id+'-'+index+'-'+offset);
              move.disabled ||= s.readOnly||index+offset<0||index+offset>=items.length;
            }
            const remove=button('Remove item',row,()=>{items.splice(index,1);change(items.slice());draw();group.querySelector('input,button')?.focus();},id+'-remove-'+index);remove.disabled ||=s.readOnly;
          });
          const add=button('Add item',group,()=>{items.push('');change(items.slice());draw();group.querySelector('[data-profile-key="'+id+'-'+(items.length-1)+'"]')?.focus();},id+'-add');add.disabled ||=s.readOnly;
        };draw();
      }
      const type=FIELDS[key]?.[2] || 'text',id='enrichment-'+key;
      if(type!=='text')wrap.dataset.profileKey=id;
      if(type==='text')input('Suggested value',value,update,id);
      else if(type==='list')list('Suggested value',value.slice(),update,id);
      else if(type==='personas') {
        const draw=()=>{
          wrap.replaceChildren();
          value.forEach((persona,index)=>{
            input('Name',persona.name,text=>{value[index]={...value[index],name:text};update(value.slice());},id+'-'+index+'-name',false);
            input('Description',persona.note,text=>{value[index]={...value[index],note:text};update(value.slice());},id+'-'+index+'-note');
            button('Remove audience',wrap,()=>{value.splice(index,1);update(value.slice());draw();},id+'-remove-'+index).disabled ||=s.readOnly;
          });
          button('Add audience',wrap,()=>{value.push({name:'',note:''});update(value.slice());draw();wrap.querySelector('input')?.focus();},id+'-add').disabled ||=s.readOnly;
        };draw();
      } else for(const part of type==='rules'?['dos','donts']:type==='examples'?['good','avoid']:Object.keys(value)) {
        const label={dos:'Do',donts:'Avoid',good:'Good example',avoid:'Avoid',colors:'Colors',typography:'Typography',references:'References'}[part];
        const change=item=>update({...value,[part]:item});
        if(Array.isArray(value[part]))list(label,value[part].slice(),change,id+'-'+part);
        else input(label,value[part],change,id+'-'+part);
      }
      return wrap;
    }
    function requestEnrichment(input, transition) {
      // Preserve the reusable BW-46.2 controller contract. The visible UI asks
      // users to review/discard actionable drafts before replacing them.
      if (input.action !== 'questions' && s.enrichment?.revision===s.brand.revision && Object.values(s.enrichment.fields || {}).some(enrichment.isReviewItem)) {
        s.builder = transition?.guided ? 'review' : null; s.section = SECTIONS.indexOf('Review'); s.message = 'Review or discard the current draft before generating again.'; render(); return;
      }
      void session.enrichProfile(input, transition);
    }
    function fieldEnrichmentFeedback(key, parent) {
      const message = s.pending && s.enrichmentField === key ? 'Preparing your suggestion…' : s.enrichmentFeedback[key];
      if (message) {
        const status = node('p', t(message), parent);
        status.className = 'profile-field-result';
        status.setAttribute('role', 'status');
      }
    }
    function fieldActions(key, parent) {
      const current = enrichmentCurrent(key);
      const record = s.brand.brand_core[enrichment.KEY]?.fields?.[key];
      let local; try { local = enrichment.target(s.core, key); } catch { local = current.value; }
      const accepted = enrichment.acceptedRecord(record);
      const hasSavedValue = meaningful(current.value);
      const changed = (meaningful(local) || hasSavedValue) && !writes.equal(local, current.value);
      const status = changed ? 'Unsaved changes' : !current.available ? 'Current value unavailable' :
        hasSavedValue ? (accepted && enrichment.sameValue(key, accepted.value, current.value) ? 'User-confirmed' : 'Saved') :
        s.laterFields[key] || record?.decision === 'postponed' ? 'Optional / complete later' : 'Empty';
      node('p', t(status), parent).className = 'profile-field-status';
      fieldEnrichmentFeedback(key, parent);
      const result = s.enrichment?.fields?.[key];
      if (result) {
        const label = enrichment.isSuggestion(result) ? t(s.enrichment.revision===s.brand.revision?'AI suggestion available':'Proposal is stale') : outcomeLabel(result);
        node('p', label, parent).className = 'profile-field-result';
      }
      if (s.readOnly || !current.available) return;
      const emptyPersonas = key === 'personas' && Array.isArray(s.core.personas) && !s.core.personas.length;
      if (!parent.querySelector('textarea,input') && !emptyPersonas) { button('Advanced options', parent, () => options.onAdvanced(session), 'advanced-'+key); return; }
      if (enrichment.modules.includes(key) && (s.core.customTiles || []).some(tile => tile.moduleType === key && tile.moduleData && Object.keys(tile.moduleData).length)) {
        node('p', t('Specialized module. Use its existing editor in Advanced options.'), parent); return;
      }
      const menu = node('details', '', parent); menu.className = 'profile-field-menu'; menu.dataset.disclosure = 'field-assistance:'+key;
      node('summary', t('Field assistance'), menu);
      button('Write myself', menu, () => {
        if (key === 'personas' && Array.isArray(s.core.personas) && !s.core.personas.length) {
          s.core.personas.push({ name: '', note: '' }); render(); container.querySelector('[data-profile-key="persona-0-name"]')?.focus();
        } else parent.querySelector('textarea,input')?.focus();
      }, 'write-'+key);
      const canImprove = enrichment.improvementValue(key,current.value)!==null;
      button(canImprove ? 'Improve with AI' : 'Suggest with AI', menu, () => {
        requestEnrichment({ action: 'suggest', field: key, ...(canImprove ? { intent: 'improve' } : {}) });
      }, 'suggest-'+key);
      button('Help me figure it out', menu, () => { requestEnrichment({ action: 'questions', field: key }); }, 'questions-'+key);
      button('Complete later', menu, () => { s.laterFields[key] = true; render(); }, 'later-'+key);
    }
    function researchEntry(parent, guided = false) {
      if (s.readOnly) return;
      const entry = node('details', '', parent); entry.className = 'profile-discovery'; entry.dataset.disclosure = 'research-entry';
      const core = s.brand.brand_core, assets = core.brandAssets || {};
      const populated = Object.keys(FIELDS).filter(key => key !== 'brandAssets').some(key => confirmedValue(core[key]))
        || confirmedValue([assets.colors, assets.typography, assets.references, core.brandDNA]) || !!s.brand.logo_url
        || (Array.isArray(core.customTiles) && core.customTiles.some(tile => confirmedValue(tile.content) || confirmedValue(tile.moduleData?.founderStory)));
      // A creation-time website alone still gets the invitation. Other saved
      // profile content, including Foundation/Founder/DNA, comes first on return.
      entry.open = guided || !populated;
      node('summary', t(entry.open ? "Let's build your brand ✨" : 'Enrich your Brand Profile'), entry);
      node('p', t('Start with your website or tell us about your business. You can refine everything later.'), entry);
      const form = node('form', '', entry); form.className = 'profile-discovery-form';
      const domain = textField('Your website', s.researchEntry.domain, form, value => { s.researchEntry.domain = value; updateWebsiteDraft(); }, false, 'research-domain');
      domain.type = 'text'; domain.inputMode = 'url'; domain.placeholder = 'https://example.com'; domain.autocomplete = 'url';
      const helper = node('p', t('We research public pages and prepare suggestions for your review.'), form); helper.id = 'profile-research-help'; domain.setAttribute('aria-describedby', helper.id);
      const founder = textField('Founder Story / About Us', s.researchEntry.founderUrl, form, value => { s.researchEntry.founderUrl = value; }, false, 'research-founder-url');
      founder.inputMode = 'url'; founder.placeholder = 'https://example.com/about';
      node('p', t('Optional. Import and review Founder facts separately; you can add them later.'), form);
      button('Review Founder facts', form, () => openFounderImport(), 'research-founder-import');
      const description = textField('Tell AI about your brand', s.researchEntry.description, form, value => { s.researchEntry.description = value; }, true, 'research-description');
      description.addEventListener('input', () => domain.setCustomValidity(''));
      founder.addEventListener('input', () => founder.setCustomValidity(''));
      node('p', t('Describe what your company does, who it serves and what makes it special.'), form);
      const submit = button('Research my brand', form, () => {}, 'research-start'); submit.type = 'submit'; submit.className = 'fk-btn fk-btn-primary';
      form.addEventListener('submit', event => {
        event.preventDefault(); domain.setCustomValidity(''); founder.setCustomValidity('');
        for (const input of [domain, founder]) if (input.value.trim()) {
          try { website(input.value); } catch { input.setCustomValidity(t('Enter a valid public HTTPS website.')); input.reportValidity(); return; }
        }
        if (!domain.value.trim() && !s.researchEntry.description.trim()) {
          domain.setCustomValidity(t('Add a website or a short description to begin.')); domain.reportValidity(); return;
        }
        requestEnrichment({ description: s.researchEntry.description, ...(domain.value.trim() ? { domainUrl: website(domain.value) } : {}) }, { guided, discovery: guided });
      });
      button('Use description only', form, () => {
        if (!s.researchEntry.description.trim()) { description.setCustomValidity(t('Add a short brand description first.')); description.reportValidity(); return; }
        description.setCustomValidity(''); requestEnrichment({description:s.researchEntry.description}, { guided, discovery: guided });
      }, 'research-description-only');
      description.addEventListener('input', () => description.setCustomValidity(''));
      domain.addEventListener('input', () => domain.setCustomValidity(''));
      if (Object.keys(s.enrichment?.fields || {}).length) button('Review enrichment suggestions', entry, () => { if (guided) goToBuilder('review'); else { s.section = SECTIONS.indexOf('Review'); render(); } });
    }
    function openFounderImport() {
      if (s.readOnly || s.pending || !session.current()) return;
      if (session.contentDirty()) { s.message = 'Save Brand Profile before enrichment.'; render(); return; }
      const matches = (s.core.customTiles || []).filter(tile => tile.moduleType === 'founder_story');
      if (matches.length > 1) { s.message = 'Current value unavailable. Review modules in Advanced options.'; render(); return; }
      const existing = matches[0], tile = existing || options.createTile('founder_story');
      // Preview-only until the user applies reviewed facts. Cancel/fetch failure
      // must not insert an empty canonical module or dirty the profile.
      options.openFounderImport?.(tile, s.researchEntry.founderUrl, {
        current: () => session.current() && !s.readOnly && !s.pending && (existing
          ? session.founderTile() === tile : !(s.core.customTiles || []).some(t => t.moduleType === 'founder_story')),
        save: async () => {
          if (!existing) (s.core.customTiles ||= []).push(tile);
          let saved = false;
          try { saved = await session.save(); return saved; }
          finally { if (!existing && !saved) { const index = s.core.customTiles?.indexOf(tile); if (index >= 0) s.core.customTiles.splice(index, 1); } }
        },
        onFailure: render,
        restoreFocus: () => { if (session.current()) container.querySelector('.profile-founder>summary')?.focus(); },
        onSaved: () => { goToProfile(0); container.querySelector('.profile-founder>summary')?.focus(); }
      });
    }
    function founderWorkspace(parent) {
      const details = node('details', '', parent); details.className = 'profile-founder'; details.dataset.disclosure = 'founder-workspace';
      node('summary', t('Founder Story — facts and narrative'), details);
      node('p', t('Optional. Accepted facts and narrative support Brand DNA; plain text alone does not complete this dependency.'), details);
      const tiles = (s.core.customTiles || []).filter(t => t.moduleType === 'founder_story');
      if (tiles.length > 1) { node('p', t('Current value unavailable. Review modules in Advanced options.'), details); return; }
      for (const field of options.founderFields || []) { const input = textField(field.label, tiles[0]?.moduleData?.founderStory?.[field.key] || '', details, value => {
        const tile = session.founderTile(true); if (!tile) return;
        tile.moduleData ||= {}; (tile.moduleData.founderStory ||= {})[field.key] = value;
        tile.moduleData.founderStoryLifecycle = { status: 'draft' };
      }, true, 'founder-'+field.key); input.maxLength = options.founderFieldMax || 1600; }
      if (s.readOnly) return;
      button('Review Founder facts', details, openFounderImport, 'founder-import');
      button('Generate Founder Story', details, () => { void session.generateFounder(); });
      if (!s.founderDraft && tiles[0]?.content?.trim()) button('Accept Founder Story', details, () => { if (session.stageFounderNarrative()) void session.acceptFounder(); });
      if (s.founderDraft) {
        const narrative = textField('Suggested value', s.founderDraft, details, value => { s.founderDraft = value; }, true, 'founder-narrative-draft'); narrative.maxLength = options.founderNarrativeMax || 6000;
        button('Accept Founder Story', details, () => { narrative.setCustomValidity(s.founderDraft?.trim() ? '' : t('Enter a Founder Story before accepting.')); if (narrative.reportValidity()) void session.acceptFounder(); });
        narrative.addEventListener('input', () => narrative.setCustomValidity(''));
        button('Keep current narrative', details, () => { s.founderDraft = null; s.founderDraftBase = null; render(); });
      }
    }
    function editSavedField(key) {
      if (s.builder && sectionForField(key)) { s.editField = key; goToBuilder(sectionForField(key), false); focusSavedEditor(key); return; }
      const group = FIELDS[key]?.[0] || 'Foundation';
      s.section = group === 'Foundation' ? 0 : SECTIONS.indexOf(group==='Brand Basics'?'Brand Assets':group);
      render();
      const card = [...container.querySelectorAll('.profile-field-card[data-field]')].find(node => node.dataset.field === key);
      const input = card?.querySelector('textarea, input, [data-profile-key="Add audience"]');
      if (input) input.focus();
      else if (key==='personas' && card?.querySelector('summary')) card.querySelector('summary').focus();
      else options.onAdvanced(session);
    }
    function fields(section, parent, only = null) {
      let count = 0;
      for (const [key, [group, label, type]] of Object.entries(FIELDS)) {
        if (group !== section || only && key !== only) continue;
        count++;
        const card = node('section', '', parent); card.className = 'profile-field-card'; card.dataset.field = key;
        const destination = parent; parent = card;
        if (type === 'assets') {
          for (const part of ['colors', 'typography', 'references']) {
            const assets = object(s.core[key]) ? s.core[key] : {};
            const value = assets[part];
            if (value !== undefined && (part === 'typography' ? typeof value !== 'string' : !Array.isArray(value) || value.some(item => typeof item !== 'string'))) { readable(value, parent); continue; }
            textField({ colors: 'Colors', typography: 'Typography', references: 'References' }[part], part === 'typography' ? value : (value || []).join('\n'), parent, text => {
              if (!object(s.core[key])) s.core[key] = {};
              s.core[key][part] = part === 'typography' ? text : text.split('\n').map(line => line.trim()).filter(Boolean);
            }, true, `brandAssets-${part}`);
          }
        } else if (type === 'personas') {
          node('h4', t(label), parent);
          if (!Array.isArray(s.core[key])) { readable(s.core[key], parent); parent = destination; continue; }
          s.core[key].forEach((persona, index) => {
            const card = node('section', '', parent); card.className = 'profile-persona';
            if (object(persona)) {
              textField('Name', persona.name, card, value => { persona.name = value; }, false, `persona-${index}-name`);
              textField('Description', persona.note || persona.description, card, value => { persona[Object.hasOwn(persona, 'description') && !Object.hasOwn(persona, 'note') ? 'description' : 'note'] = value; }, true, `persona-${index}-note`);
              if (!s.readOnly) button('Remove audience', card, () => { s.core[key].splice(index, 1); render(); }, 'remove-persona-'+index);
              const rest = { ...persona }; delete rest.name; delete rest.note; delete rest.description; readable(rest, card);
            } else readable(persona, card);
          });
          if (!s.readOnly) button('Add audience', parent, () => { s.core[key].push({ name: '', note: '' }); s.dirty = true; render(); });
        } else if (type === 'rules' || type === 'examples') {
          node('h4', t(label), parent);
          if (!object(s.core[key])) { readable(s.core[key], parent); parent = destination; continue; }
          for (const part of type === 'rules' ? ['dos','donts'] : ['good','avoid']) {
            const value = s.core[key]?.[part];
            if ((type === 'rules' && value !== undefined && (!Array.isArray(value) || value.some(item => typeof item !== 'string'))) || (type === 'examples' && value !== undefined && typeof value !== 'string')) { readable(value, parent); continue; }
            textField({ dos: 'Do', donts: 'Avoid', good: 'Good example', avoid: 'Avoid' }[part], type === 'rules' ? (value || []).join('\n') : value, parent, text => {
              if (!object(s.core[key])) s.core[key] = {};
              s.core[key][part] = type === 'rules' ? text.split('\n').map(line => line.trim()).filter(Boolean) : text;
            }, true, `${key}-${part}`);
          }
        } else if ((type === 'list' && (!Array.isArray(s.core[key]) || s.core[key].some(item => typeof item !== 'string'))) || (type === 'text' && typeof s.core[key] !== 'string')) {
          node('h4', t(label), parent); readable(s.core[key], parent);
        } else textField(label, type === 'list' ? (s.core[key] || []).join('\n') : s.core[key], parent, value => { s.core[key] = type === 'list' ? value.split('\n').map(line => line.trim()).filter(Boolean) : value; }, true);
        if (!only) fieldActions(key, card); parent = destination;
      }
      const modules = section === 'Foundation' ? ['mission', 'vision', 'values', 'founder_story'] : section === 'Audience' ? ['audience', 'icp'] : section === 'Offers & Proof' ? ['product_knowledge', 'business_plan', 'pitch_deck', 'whitepaper'] : [];
      for (const type of modules) {
        if (only && type !== only) continue;
        const definition = options.moduleDefinition(type);
        if (!definition) continue;
        const tile = s.core.customTiles?.find(tile => tile.moduleType === type);
        if (section === 'Foundation') {
          count++;
          const moduleCard = node('section', '', parent); moduleCard.className = 'profile-field-card'; moduleCard.dataset.field = type;
          textField(definition.label, tile?.content || '', moduleCard, value => {
            let target = s.core.customTiles?.find(tile => tile.moduleType === type);
            if (!target && value.trim()) { target = options.createTile(type); (s.core.customTiles ||= []).push(target); }
            if (target) target.content = value;
          }, true);
          if (!only && enrichment.modules.includes(type)) fieldActions(type, moduleCard);
          if (type === 'founder_story') founderWorkspace(parent);
        } else if (tile && meaningful(tile.content)) { count++; node('h4', t(definition.label), parent); readable(tile.content, parent); if (!s.readOnly) button('Edit in Advanced options', parent, () => options.onAdvanced(session), 'advanced-module-'+type); }
      }
      if (section === 'Offers & Proof') for (const [key, label] of [['offers', 'Offers'], ['proof', 'Proof']]) if (meaningful(s.core[key])) { count++; node('h4', t(label), parent); readable(s.core[key], parent); }
      if (section === 'Offers & Proof' && meaningful(s.core.valueProposition)) { count++; node('h4', t('Value Proposition'), parent); readable(s.core.valueProposition, parent); }
      if (!count && !only) node('p', t('No information in this section yet. Existing knowledge modules remain available in advanced options.'), parent);
    }
    function logo(parent, { showCandidate = true } = {}) {
      const status = node('p', t(s.logo), parent); status.setAttribute('role', 'status');
      if (s.readOnly) return;
      if (!fileInput) {
        fileInput = node('input'); fileInput.type = 'file'; fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif'; fileInput.dataset.profileKey = 'file';
        fileInput.addEventListener('change', () => { void session.chooseFile(fileInput.files?.[0]); });
      }
      fileInput.disabled = !!s.pending || !!s.returning;
      if (!s.file) fileInput.value = '';
      node('label', t('Choose logo file'), parent).append(fileInput);
      if (s.file) node('p', s.file.name, parent);
      if (s.fileData) { const img = node('img', '', parent); img.className = 'profile-logo-candidate'; img.alt = t('Local logo preview'); img.src = `data:${s.fileData.mime};base64,${s.fileData.base64}`; }
      const upload = button(s.brand.logo_url ? 'Change logo' : 'Upload logo', parent, () => { void session.upload(); }); upload.disabled ||= !s.fileData;
      if (s.brand.logo_url) button('Remove logo', parent, () => { void session.removeLogo(); });
      if (showCandidate && s.candidate) {
        const img = node('img', '', parent); img.className = 'profile-logo-candidate'; img.alt = t('Suggested logo'); img.src = `data:${s.candidate.mime_type};base64,${s.candidate.image_base64}`;
        const use = button('Use this logo', parent, () => { void session.useLogo(); }); use.disabled ||= s.brand.logo_source === 'uploaded';
      }
    }
    function researchCoverage(parent) {
      const r=s.research;
      if (!r || !r.counts) return;
      const hasSuggestions = !s.enrichment || Object.values(s.enrichment.fields || {}).some(enrichment.isSuggestion);
      const status=node('p',t(s.pending ? 'Research is running. Suggestions will need your review.' : r.counts.processed > 0 ? hasSuggestions ? 'Website excerpts processed. Review available suggestions.' : 'Website excerpts processed. No supported suggestions were returned.' : 'Website research did not prepare suggestions. Retry or add a brand description.'),parent);
      status.className = 'profile-research-status'; status.setAttribute('role','status');
      const details=node('details','',parent); details.className = 'profile-research-results'; details.dataset.disclosure = 'research-coverage'; details.open = false;
      node('summary',t('Website research coverage'),details);
      node('p',t(r.counts.processed > 0 ? 'Selected excerpts were analyzed. Website coverage may be partial.' : 'No website excerpts were successfully processed. Retrieved sources are listed below.'),details);
      if (s.enrichment || s.creationPhase !== null) node('p',t('Suggestions stay drafts until you explicitly accept them. Reviewed evidence is saved with your decision.'),details);
      else if (r.counts.processed > 0) { node('p',t('Source grounding is available for this analysis only and is not retained with saved Brand fields.'),details); node('p',t('Suggestions for empty fields follow the existing automatic save flow. Existing values require review.'),details); }
      const processingStage = {provider_request:'Provider request',provider_response:'Provider response',model_json:'Model JSON',model_fields:'Field validation',draft_ready:'Draft prepared'}[r.processing?.stage];
      if (processingStage) node('p',t(processingStage),details);
      for(const [key,label] of Object.entries({discovered:'Discovered',fetched:'Retrieved',extracted:'Extracted',processed:'Processed excerpts',unavailable:'Unavailable',rejected:'Excluded',deferred:'Remaining sources'})) node('p',`${t(label)}: ${Number(r.counts[key]) || 0}`,details);
      if(r.rejectedFields?.length) node('p',t('Unsupported suggestion fields were excluded.'),details);
      if(r.remaining?.omittedUnits || r.discoveryOmitted) node('p',t('Additional evidence remains outside this analysis.'),details);
      const list=node('ul','',details);
      const labels={pending:'Remaining sources',deferred:'Remaining sources',unavailable:'Unavailable',rejected:'Excluded',fetched:'Retrieved',extracted:'Extracted',not_started:'Not processed',prepared:'Not processed',provider_failed:'Not processed',not_selected:'Not processed',duplicate:'Duplicate content',processed_selected_excerpts:'Processed excerpts'};
      for(const source of r.sources || []) node('li',`${source.id || ''}: ${source.url}${source.finalUrl && source.finalUrl!==source.url ? ' → '+source.finalUrl : ''} — ${t(labels[source.retrieval] || 'Unavailable')} / ${t(labels[source.extraction] || 'Not processed')} / ${t(labels[source.processing] || 'Not processed')}${source.reason ? ' ('+t(({robots_disallowed:'Excluded by website access rules',robots_unavailable:'Website access rules unavailable',source_restricted:'Restricted source',not_relevant:'Outside brand research topics',out_of_scope:'Outside this website',http_error:'Source could not be retrieved',empty_content:'No readable page content',research_deadline:'Research time boundary reached',evidence_memory:'Evidence preparation boundary reached'})[source.reason] || 'Source could not be processed')+')' : ''}`,list);
      for(const source of r.documents || []) node('p',`${source.url}: ${t(source.retrieval==='fetched'?'Retrieved':'Unavailable')}`,details);
      for(const draft of r.moduleSuggestions?.drafts || []) {
        const row=node('section','',details);node('h4',t(options.moduleDefinition(draft.moduleType)?.label || draft.moduleType),row);
        node('p',t('Module draft — review and edit manually before saving.'),row);readable(draft.content,row);
        for(const e of draft.evidence || []) node('p',`${e.sourceId}: ${e.excerpt}`,row);
      }
      for(const [path,field] of Object.entries(r.fields || {})) {
        const key=path.split('/').pop();
        const row=node('section','',details);node('h4',t(FIELDS[key]?.[1] || key),row);
        node('p',t({website_supported:'Website-supported suggestion',ai_interpretation:'AI interpretation',missing:'Missing information',conflicting:'Conflicting evidence'}[field.classification] || 'Missing information'),row);
        for(const e of field.evidence || []) node('p',`${e.sourceId}: ${e.excerpt}`,row);
      }
    }
    function renderDraftField([key,field],parent,standalone,plan,refreshEligibility,inContext=false) {
      const result=enrichment.outcome(field);
      const suggestion=enrichment.isSuggestion(field);
      const collapsible=!suggestion&&result!=='conflicting'&&!standalone;
      const proposal=node(collapsible?'details':'section','',parent);proposal.className='profile-proposal profile-enrichment-proposal';proposal.dataset.field=key;
      if(collapsible){proposal.dataset.disclosure='proposal-attention:'+key;node('summary',enrichmentLabel(key)+' — '+outcomeLabel(field),proposal);}
      if (!inContext) node('h4',enrichmentLabel(key),proposal);
      if (!collapsible) {
        const contextualLabel = inContext && (result === 'no_improvement' || result === 'unchanged') ? 'Keep your saved value'
          : inContext && suggestion && meaningful(enrichmentCurrent(key).value) ? 'Improvement suggested' : null;
        node('p', contextualLabel ? t(contextualLabel) : outcomeLabel(field), proposal).className = 'profile-suggestion-kind';
      }
      const comparison=node('div','',proposal);comparison.className='profile-proposal-comparison';
      const current=enrichmentCurrent(key);
      const accepted=enrichment.acceptedRecord(s.brand.brand_core[enrichment.KEY]?.fields?.[key]);
      if (!inContext) {
        const saved=node('div','',comparison);node('strong',t('Saved value'),saved);
        if(current.available&&meaningful(current.value)){
          if(accepted&&enrichment.sameValue(key,accepted.value,current.value))node('p',t('User-confirmed'),saved);
          readable(current.value,saved);
        }else node('p',t(current.available?'Empty':'Current value unavailable. Review modules in Advanced options.'),saved);
      }
      const value=Object.hasOwn(s.enrichmentEdits || {},key)?s.enrichmentEdits[key]:field.value;
      const suggested=meaningful(field.value)&&!['unchanged','no_improvement','no_value_generated','no_usable_evidence'].includes(result)&&
        !field.qualityIssues?.includes('field_semantic_mismatch')?node('div','',comparison):null;
      if(suggested){
        if(key==='values')suggested.className='profile-values-proposal';
        node('strong',t(suggestion?'Suggested value':'Generated draft'),suggested);readable(value,suggested);
      }
      if (result === 'no_value_generated' || result === 'no_usable_evidence') {
        const question = s.questionByField[key]?.items[0]?.question;
        node('p', t(question || 'Add more context or fill in the field yourself.'), proposal);
      }
      if (suggestion && field.classification === 'ai_interpretation') node('p', t('AI interpretation'), proposal).className = 'profile-field-status';
      sourceDetails(field,proposal,key);
      for(const issue of field.qualityIssues || [])if(diagnosticLabels[issue])node('p',t(diagnosticLabels[issue]),proposal);
      for(const issue of s.enrichmentDiagnostics?.fieldIssues || [])if(result==='invalid_field'&&issue.fieldKey===key&&diagnosticLabels[issue.category])node('p',t(diagnosticLabels[issue.category]),proposal);
      const supported=proposalShape(key,value);
      const excluded=plan.excluded.find(item=>item.key===key);
      const needsAdvanced=['specialized_module_unavailable','current_value_unavailable'].includes(result)||['Specialized module. Use its existing editor in Advanced options.','Use the existing editor in Advanced options'].includes(excluded?.reason);
      const adoptable=current.available&&suggestion&&supported&&!needsAdvanced;
      if(adoptable) {
        const editor=node('details','',proposal);editor.open=!inContext&&typeof value==='string';editor.dataset.disclosure='proposal-edit:'+key;node('summary',t('Edit suggestion'),editor);
        const error=node('p',t('Enter a valid suggested value.'),editor);error.className='profile-proposal-error';error.setAttribute('role','alert');error.hidden=!s.enrichmentEditErrors?.[key];
        proposalEditor(key,clone(value),editor,next=>{error.hidden=session.editEnrichment(key,next);suggested.replaceChildren();node('strong',t('Suggested value'),suggested);readable(next,suggested);refreshEligibility();if(s.builder)refreshJourney();});
      }
      if(suggestion)node('p','',proposal).className='profile-proposal-exclusion';
      const actions=node('div','',proposal);actions.className='profile-review-actions';
      if(!s.readOnly) {
        if(adoptable){const accept=button('Accept suggestion',actions,()=>{void session.decideEnrichment(key,'accepted');},'accept-enrichment-'+key);accept.className='fk-btn fk-btn-primary';}
        if(!inContext&&!suggestion&&!needsAdvanced)button('Edit saved field',actions,()=>editSavedField(key),'edit-saved-enrichment-'+key);
        if(result==='quality_withheld'||needsAdvanced||suggestion&&!supported)button('Edit in Advanced options',actions,()=>options.onAdvanced(session),'advanced-enrichment-'+key);
        if(enrichment.isReviewItem(field)){
          const reject = button('Reject suggestion',actions,()=>{void session.decideEnrichment(key,'rejected');},'reject-enrichment-'+key);
          const postpone = button('Complete later',actions,()=>{void session.decideEnrichment(key,'postponed');},'postpone-enrichment-'+key);
          reject.disabled ||= s.enrichment.revision !== s.brand.revision;
          postpone.disabled ||= s.enrichment.revision !== s.brand.revision;
        }
      }
    }
    function sectionForField(key) {
      return Object.keys(enrichment.sections).find(section => enrichment.sections[section].includes(key));
    }
    function goToBuilder(step, focus = true) {
      if (s.creationPhase !== null && ['brand_dna', 'brand_avatar'].includes(step)) {
        goToCreation(step === 'brand_dna' ? 2 : 3);
        return;
      }
      s.creationPhase = null;
      s.builder = step;
      s.section = BUILDER.find(([id]) => id === step)[3];
      s.questions = null;
      s.message = s.revisionConflict ? REVISION_CONFLICT : '';
      render();
      if (focus) container.querySelector('[data-section-title]')?.focus();
    }
    function openJourneyField(key) {
      goToBuilder(sectionForField(key), false);
      container.querySelector('#profile-builder-field-'+key)?.focus();
    }
    function goToProfile(index) {
      s.creationPhase = null;
      s.builder = null;
      s.section = index;
      s.questions = null;
      render();
      container.querySelector('[data-section-title]')?.focus();
    }
    function focusSavedEditor(key) {
      const editor = container.querySelector('[data-disclosure="builder-edit:'+key+'"]');
      if (editor) {
        editor.open = true;
        editor.querySelector('textarea,input,button')?.focus();
      }
    }
    function savedBuilderValue(key, current) {
      if (key !== 'brandAssets' || !object(current.value)) return current.value;
      return Object.fromEntries(['colors', 'typography', 'references'].filter(part => Object.hasOwn(current.value, part)).map(part => [part, current.value[part]]));
    }
    function generatorAvailable(key, current) {
      if (!current.available) return false;
      if (enrichment.modules.includes(key) && (s.brand.brand_core.customTiles || []).some(tile =>
        tile.moduleType === key && tile.moduleData && Object.keys(tile.moduleData).length)) return false;
      try { return enrichment.compatibleTarget(key, current.value); }
      catch { return false; }
    }
    function builderFieldState(key, chapter, dirty) {
      const current = enrichmentCurrent(key);
      const value = savedBuilderValue(key, current);
      const saved = confirmedValue(value);
      const supported = generatorAvailable(key, current);
      const record = s.brand.brand_core[enrichment.KEY]?.fields?.[key];
      const accepted = enrichment.acceptedRecord(record);
      const confirmed = saved && !!accepted && enrichment.sameValue(key, accepted.value, current.value);
      const proposal = s.enrichment?.fields?.[key];
      const outcome = proposal && enrichment.outcome(proposal);
      const hasDraft = enrichment.isSuggestion(proposal);
      const attention = !current.available || !!proposal && (
        ['conflicting', 'quality_withheld', 'invalid_field', 'current_value_unavailable', 'no_usable_evidence'].includes(outcome)
        || (hasDraft || enrichment.isReviewItem(proposal)) && (s.revisionConflict || s.enrichment.revision !== s.brand.revision)
        || hasDraft && (!supported || !!s.enrichmentEditErrors[key]
          || !meaningful(s.enrichmentEdits[key] ?? proposal.value))
      ) || !!s.proposals[key] && !!s.proposalErrors[key];
      const draft = !attention && (hasDraft || enrichment.isReviewItem(proposal) || !!s.proposals[key]);
      const applicable = !!JOURNEY_STARTERS[chapter]?.includes(key);
      const status = confirmed ? 'confirmed' : saved ? 'saved' : !supported ? 'unavailable' : applicable ? 'empty' : 'optional';
      let unsaved = false;
      if (dirty && current.available) {
        try {
          const local = savedBuilderValue(key, { value: enrichment.target(s.core, key) });
          unsaved = !writes.equal(local, value) && (meaningful(local) || meaningful(value));
        } catch { /* An ambiguous local module has no inline editor. */ }
      }
      return { key, chapter, current, value, saved, accepted, confirmed, supported, attention, draft, applicable, status, unsaved };
    }
    function journeyState() {
      const chapters = {};
      const dirty = s.dirty;
      const core = s.brand.brand_core;
      const logoSaved = hasOfficialLogo(s.brand);
      const hasModule = (...types) => Array.isArray(core.customTiles) && core.customTiles.some(tile => types.includes(tile?.moduleType) && confirmedValue(tile.content));
      const audienceSaved = confirmedValue(core.personas) || hasModule('audience', 'icp');
      const offersSaved = [core.offers, core.proof].some(confirmedValue) || hasModule('product_knowledge', 'business_plan', 'pitch_deck', 'whitepaper');
      const dna = core.brandDNA;
      const avatar = acceptedAvatar(s.brand);
      const fields = Object.entries(enrichment.sections).flatMap(([chapter, keys]) => keys.map(key => builderFieldState(key, chapter, dirty)));
      const count = (entries, state) => entries.filter(entry => entry[state]).length;
      const coverage = entries => {
        const starters = entries.filter(entry => entry.applicable);
        const saved = count(starters, 'saved');
        return { saved, total: starters.length, confirmedStarters: count(starters, 'confirmed'), optionalSaved: count(entries, 'saved') - saved,
          drafts: count(entries, 'draft'), attention: count(entries, 'attention') };
      };
      const knownKeys = new Set(fields.map(field => field.key));
      const additionalReviews = Object.entries(s.enrichment?.fields || {}).filter(([key, proposal]) =>
        !knownKeys.has(key) && enrichment.isReviewItem(proposal));
      const overall = coverage(fields);
      const otherDrafts = additionalReviews.filter(([, proposal]) => !s.revisionConflict && s.enrichment.revision === s.brand.revision && enrichment.isSuggestion(proposal)).length;
      overall.drafts += otherDrafts;
      overall.attention += additionalReviews.length - otherDrafts;
      if (s.syncRequired || s.reconciliationWarning || s.revisionConflict && !overall.attention) overall.attention++;
      for (const chapter of Object.keys(enrichment.sections)) {
        const progress = coverage(fields.filter(field => field.chapter === chapter));
        const hasOtherSaved = chapter === 'brand_identity' && logoSaved || chapter === 'audience_offers' && (audienceSaved || offersSaved);
        const hasOptional = progress.optionalSaved || hasOtherSaved;
        let status = 'explore';
        if (progress.attention) status = 'attention';
        else if (progress.drafts) status = 'draft';
        else if (!progress.total) status = hasOptional ? 'optionalSaved' : 'optionalChapter';
        else if (progress.confirmedStarters === progress.total) status = 'complete';
        else if (progress.saved === progress.total) status = 'optionalSaved';
        else if (progress.saved || hasOptional) status = 'started';
        chapters[chapter] = { ...progress, status };
      }
      for (const [kind, approved, ready] of [
        ['dna', dna?.userApproved === true, 'dnaReady'],
        ['avatar', !!avatar, avatarCanGenerate(dna) ? 'avatarReady' : 'avatarBlocked']
      ]) {
        const draft = !!s[`${kind}Draft`];
        const stale = draft && stalePersonalityDraft(s, kind);
        const attention = Boolean(stale || s.personalityErrors[kind] || (kind === 'avatar' && (
          draft && !avatarCanGenerate(dna) || dna?.avatar?.userApproved === true && !avatar
          || failedAvatarImages.has(avatar?.imageUrl) || failedAvatarImages.has(s.avatarDraft?.imageUrl))));
        const progress = { drafts: Number(draft && !stale), attention: Number(attention), stale, approved,
          status: attention ? 'attention' : draft ? 'draft' : approved ? 'approved' : ready };
        chapters[`brand_${kind}`] = progress;
        overall.drafts += progress.drafts;
        overall.attention += progress.attention;
      }
      const hasWebsiteEvidence = fields.some(field => field.confirmed && field.accepted.evidence?.some(source => enrichment.url(source?.url)));
      chapters.discover = { status: s.analysis === 'Research unsuccessful' || s.research?.counts && !s.research.counts.processed
        ? 'researchFailed' : s.research?.counts?.processed > 0 ? 'research' : s.discoveryDraft ? 'researchPending'
          : hasWebsiteEvidence ? 'researchSaved' : 'explore' };
      chapters.review = { status: overall.attention ? 'attention' : overall.drafts ? 'draft'
        : overall.saved || overall.optionalSaved || logoSaved || dna?.userApproved === true || avatar ? 'reviewClear' : 'reviewOpen',
        drafts: overall.drafts, attention: overall.attention };
      const foundation = chapters.brand_foundation.status;
      const audience = chapters.audience_offers;
      const sections = [
        foundation === 'explore' && confirmedValue([s.brand.name, core.brandAssets?.domain, core.website]) ? 'started' : foundation,
        chapters.brand_dna.status,
        audience.drafts || audience.attention || audience.saved ? audience.status : audienceSaved ? 'optionalSaved' : 'explore',
        chapters.voice_messaging.status, offersSaved ? 'optionalSaved' : 'explore', chapters.brand_identity.status,
        chapters.brand_avatar.status, null, null, null, chapters.review.status
      ];
      return { chapters, fields, logoSaved, dna, avatar, sections, ...overall };
    }
    function countLabel(label, count) {
      return t(label).replace('{count}', count);
    }
    function starterProgress({ saved, total }) {
      return t('{saved} of {total} key fields saved').replace('{saved}', saved).replace('{total}', total);
    }
    function chapterProgress(progress) {
      return [
        progress.total ? starterProgress(progress) : '',
        progress.optionalSaved === 1 ? t('1 additional field saved')
          : progress.optionalSaved ? countLabel('{count} additional fields saved', progress.optionalSaved) : '',
        progress.drafts ? countLabel('Drafts: {count}', progress.drafts) : '',
        progress.attention ? countLabel('Needs attention: {count}', progress.attention) : ''
      ].filter(Boolean).join(' · ');
    }
    function showJourneyState(parent, status, mark = true) {
      if (parent.dataset.journeyState === status) return;
      const [icon, label] = JOURNEY_STATES[status];
      parent.dataset.journeyState = status;
      parent.replaceChildren();
      if (mark) {
        const symbol = node('span', icon, parent);
        symbol.setAttribute('aria-hidden', 'true');
      }
      node('span', t(label), parent);
    }
    function renderCoverage(parent) {
      const summary = node('div', '', parent);
      summary.className = 'profile-journey-summary';
      const track = node('progress', '', summary);
      const count = node('span', '', summary);
      return model => {
        const label = starterProgress(model);
        track.max = model.total;
        track.value = model.saved;
        track.setAttribute('aria-label', label);
        count.textContent = label;
      };
    }
    function renderBuilderNavigation(parent) {
      const nav = node('nav', '', parent);
      nav.className = 'profile-builder-nav';
      nav.setAttribute('aria-label', t('Brand Journey'));
      const header = node('div', '', nav);
      header.className = 'profile-journey-overview';
      node('h3', t('Brand Journey'), header);
      const updateCoverage = renderCoverage(header);
      const chapters = node('ol', '', nav);
      chapters.className = 'profile-journey-chapters';
      BUILDER.forEach(([step, label], index) => {
        const item = node('li', '', chapters);
        const entry = button(label, item, () => goToBuilder(step), 'builder-'+step);
        entry.dataset.chapter = step;
        entry.setAttribute('aria-current', s.builder === step ? 'step' : 'false');
        entry.replaceChildren();
        const marker = node('span', String(index + 1), entry);
        marker.className = 'profile-journey-marker';
        marker.setAttribute('aria-hidden', 'true');
        node('span', t(label), entry).className = 'profile-journey-label';
        node('small', '', entry).className = 'profile-journey-state';
        node('small', '', entry).className = 'profile-journey-counts';
      });
      return model => {
        updateCoverage(model);
        [...chapters.children].forEach((item, index) => {
          const chapter = model.chapters[BUILDER[index][0]];
          showJourneyState(item.querySelector('.profile-journey-state'), chapter.status);
          const counts = item.querySelector('.profile-journey-counts');
          counts.textContent = chapterProgress(chapter);
          counts.hidden = !counts.textContent;
        });
      };
    }
    function renderBuilderQuestion(key, parent, scope, canImprove) {
      const guide = s.questionByField[key];
      if (s.questions?.field !== key || !guide) return;
      const panel = node('section', '', parent);
      panel.className = 'profile-question-guide';
      node('p', t('Questions are optional. Answer what you can.'), panel);
      for (const question of guide.items) {
        textField(question.question, guide.answers[question.id] || '', panel, value => {
          guide.answers[question.id] = value;
          submit.disabled = !Object.values(guide.answers).some(answer => answer.trim());
        }, true, 'answer-'+question.id);
      }
      const submit = button('Prepare my suggestion', panel, () => {
        const answers = Object.entries(guide.answers).filter(([, answer]) => answer.trim()).map(([id, answer]) => ({ id, answer }));
        void session.enrichProfile({ ...scope, action: 'suggest', field: key, ...(canImprove ? { intent: 'improve' } : {}), answers }, { guided: true });
      });
      submit.disabled ||= !Object.values(guide.answers).some(answer => answer.trim());
      button('Skip question', panel, () => {
        s.questions = null;
        s.laterFields[key] = true;
        render();
        container.querySelector('[data-profile-key="questions-'+key+'"]')?.focus();
      }, 'skip-question-'+key);
    }
    function renderBuilderFields(step, section, model) {
      const toolbar = node('div', '', section);
      toolbar.className = 'profile-builder-tools';
      if (s.pending === 'Preparing enrichment draft…' && !s.enrichmentField) {
        const progress = node('p', t(s.pending), toolbar);
        progress.setAttribute('role', 'status');
      }
      const entries = model.fields.filter(field => field.chapter === step && (s.creationPhase === null || enrichment.onboardingFields.includes(field.key)));
      const keys = entries.map(field => field.key);
      const generatable = entries.filter(field => field.supported).map(field => field.key);
      const activeDraft = s.enrichment?.revision === s.brand.revision ? s.enrichment : null;
      const results = keys.filter(key => s.enrichment?.fields[key]);
      const targets = generatable.filter(key => !enrichment.isReviewItem(activeDraft?.fields[key]));
      if (!s.readOnly && generatable.length) {
        const generate = button('Generate suggestions for this section', toolbar, () => {
          void session.enrichProfile({ action: 'draft', section: step, targetFields: targets, intent: 'improve' }, { guided: true });
        }, 'generate-section-enrichment');
        generate.disabled ||= !targets.length;
        if (targets.length !== generatable.length) node('p', t('Current drafts stay available while you work on other fields.'), toolbar);
      }
      const plan = session.enrichmentPlan(step);
      const hasReview = results.some(key => enrichment.isReviewItem(s.enrichment.fields[key]));
      const bulk = !s.readOnly && hasReview ? button('Accept section suggestions', toolbar, () => {
        void session.acceptSectionEnrichment(step);
      }, 'accept-section-enrichment') : null;
      const skipped = node('details', '', toolbar);
      skipped.className = 'profile-review-skipped';
      skipped.dataset.disclosure = 'builder-skipped:'+step;
      const skippedSummary = node('summary', '', skipped);
      const exclusions = node('ul', '', skipped);
      function refreshEligibility() {
        const latest = session.enrichmentPlan(step);
        if (bulk) {
          bulk.textContent = t('Accept section suggestions')+' ('+latest.accepted.length+')';
          bulk.disabled = s.readOnly || !!s.pending || !latest.accepted.length;
        }
        skipped.hidden = s.readOnly || !hasReview || !latest.excluded.length;
        skippedSummary.textContent = t('Skipped suggestions')+' ('+latest.excluded.length+')';
        exclusions.replaceChildren();
        for (const {key, reason} of latest.excluded) node('li', enrichmentLabel(key)+' · '+t(reason), exclusions);
        for (const key of results) {
          const accept = section.querySelector('[data-profile-key="accept-enrichment-'+key+'"]');
          if (accept) accept.disabled = s.readOnly || !!s.pending || !latest.accepted.includes(key);
          const feedback = section.querySelector('.profile-enrichment-proposal[data-field="'+key+'"] .profile-proposal-exclusion');
          if (feedback) {
            const reason = latest.excluded.find(item => item.key === key)?.reason;
            feedback.textContent = reason ? t(reason) : '';
            feedback.hidden = !reason;
          }
        }
      }
      const cards = node('div', '', section);
      cards.className = 'profile-builder-fields';
      const nextField = entries.find(field => field.attention || field.draft)
        || entries.find(field => field.applicable && !field.saved && !s.laterFields[field.key]);
      for (const entry of entries) {
        const { key, value, saved: populated, accepted, current, unsaved } = entry;
        const card = node('article', '', cards);
        card.className = 'profile-builder-field';
        card.dataset.builderField = key;
        if (nextField === entry) card.classList.add('profile-builder-field-next');
        const heading = node('div', '', card);
        heading.className = 'profile-builder-field-heading';
        const fieldTitle = node('h4', enrichmentLabel(key), heading);
        fieldTitle.id = 'profile-builder-field-'+key;
        fieldTitle.tabIndex = -1;
        card.setAttribute('aria-labelledby', fieldTitle.id);
        const record = s.brand.brand_core[enrichment.KEY]?.fields?.[key];
        const field = s.enrichment?.fields[key];
        const deferred = s.laterFields[key] || record?.decision === 'postponed';
        const statuses = node('div', '', heading); statuses.className = 'profile-builder-statuses';
        if (s.creationPhase !== null) {
          const draftStatus = entry.attention ? 'attention' : entry.draft ? 'draft' : null;
          showJourneyState(node('span', '', statuses), entry.saved ? entry.status : draftStatus || entry.status);
          if (entry.saved && draftStatus) showJourneyState(node('span', '', statuses), draftStatus);
        }
        if (!populated) node('p', t(FIELD_HELP[key]), card).className = 'profile-builder-description';
        if (populated && key !== 'brandAssets') {
          const compact = !field && !unsaved && (typeof value !== 'string' || value.length > 180);
          const saved = node(compact ? 'details' : 'div', '', card);
          saved.className = 'profile-builder-saved';
          if (compact) {
            saved.dataset.disclosure = 'builder-value:'+key;
            node('summary', t('View saved value'), saved);
          }
          readable(value, saved);
        }
        if (deferred) node('p', t('Deferred for later'), card).className = 'profile-builder-description';
        if (accepted) sourceDetails(accepted, card, 'builder-saved:'+key,
          entry.confirmed ? 'View sources' : 'View historical sources');
        if (!s.readOnly && current.available && (generatable.includes(key) || !enrichment.modules.includes(key))) {
          const edit = node('details', '', card);
          edit.dataset.disclosure = 'builder-edit:'+key;
          edit.open = s.editField === key || unsaved;
          if (edit.open) edit.dataset.keepOpen = '';
          node('summary', t(populated ? 'Edit saved field' : 'Write myself'), edit).dataset.profileKey = 'builder-edit-'+key;
          fields(FIELDS[key]?.[0] || 'Foundation', edit, key);
          button('Confirm and save Brand Profile', edit, () => { void session.save(); }, 'builder-save-'+key);
        }
        fieldEnrichmentFeedback(key, card);
        if (field && (enrichment.isReviewItem(field) || activeDraft)) {
          renderDraftField([key,field], card, true, plan, refreshEligibility, true);
        }
        if (enrichment.isReviewItem(field) && !activeDraft) node('p', t('Proposal is stale'), card);
        const coaching = node('div', '', card);
        coaching.className = 'profile-field-coaching';
        const [explanation, reflection] = FIELD_COACHING[key];
        for (const [action, copy] of [['Explain it', explanation], ['Challenge this', reflection]]) {
          const info = node('details', '', coaching);
          info.dataset.disclosure = action+':'+key;
          node('summary', t(action), info).dataset.profileKey = action+':'+key;
          if (action === 'Challenge this') node('p', t('Reflection prompt'), info).className = 'profile-coaching-label';
          node('p', t(copy), info);
        }
        if (s.readOnly) continue;
        const actions = node('div', '', card);
        actions.className = 'profile-review-actions';
        if (!generatable.includes(key)) {
          button('Edit in Advanced options', actions, () => options.onAdvanced(session), 'builder-advanced-'+key);
          continue;
        }
        const scope = { section: step, targetFields: [key] };
        const canImprove = enrichment.improvementValue(key, current.value) !== null;
        const pendingSuggestion = enrichment.isSuggestion(activeDraft?.fields[key]);
        if (pendingSuggestion) node('p', t('Review the current draft before requesting a replacement.'), card);
        const outcome = activeDraft?.fields[key] && enrichment.outcome(activeDraft.fields[key]);
        const needsRetry = !!s.enrichmentFeedback[key] || ['quality_withheld', 'invalid_field'].includes(outcome);
        if (!pendingSuggestion) button(needsRetry ? 'Try AI again' : canImprove ? 'Improve with AI' : 'Suggest with AI', actions, () => {
          const answers = needsRetry && (s.questionByField[key]?.answers || {});
          const input = answers ? Object.entries(answers).filter(([, answer]) => answer.trim()).map(([id, answer]) => ({ id, answer })) : [];
          void session.enrichProfile({ ...scope, action: 'suggest', field: key, ...(canImprove ? { intent: 'improve' } : {}), ...(input.length ? { answers: input } : {}) }, { guided: true });
        }, 'suggest-'+key);
        const label = pendingSuggestion ? 'Refine with AI' : 'Help me figure it out';
        button(label, actions, () => {
          if (s.questionByField[key]?.language === options.language()) { s.questions = s.questionByField[key]; render(); }
          else void session.enrichProfile({ ...scope, action: 'questions', field: key }, { guided: true });
        }, 'questions-'+key);
        if (!field && !deferred) button('Complete later', actions, () => { s.laterFields[key] = true; render(); }, 'later-'+key);
        renderBuilderQuestion(key, card, scope, canImprove);
      }
      s.editField = null;
      refreshEligibility();
      if (s.creationPhase === null && (step === 'audience_offers' || step === 'brand_identity')) renderBuilderDestinations(step, section);
    }
    function renderBuilderDestinations(step, section) {
      const panel = node('aside', '', section);
      panel.className = 'profile-builder-destinations';
      node('h4', t('Specialized workflows'), panel);
      const links = node('div', '', panel);
      links.className = 'profile-review-actions';
      if (step === 'audience_offers') {
        button('Audience', links, () => goToProfile(2), 'builder-open-audience');
        button('Offers & Proof', links, () => goToProfile(4), 'builder-open-offers');
        button('Advanced options', links, () => options.onAdvanced(session), 'builder-open-knowledge');
      } else {
        button('Founder Story', links, () => {
          goToProfile(0);
          const founder = container.querySelector('.profile-founder');
          if (founder) {
            founder.open = true;
            founder.querySelector('summary')?.focus();
          }
        }, 'builder-open-founder');
        for (const index of [1,5,6]) button(SECTIONS[index], links, () => goToProfile(index), 'builder-open-'+index);
      }
    }
    function renderVisualAssets(section, model) {
      const grid = node('div', '', section);
      grid.className = 'profile-visual-assets';
      const assets = model.fields.find(field => field.key === 'brandAssets').value || {};
      for (const [key, label, note, empty] of [
        ['logo', 'Brand Logo', '', 'Add your logo when it’s ready.'],
        ['colors', 'Brand colors', 'These colors help people recognize your brand.', 'No colors saved yet.'],
        ['typography', 'Typography', 'Type sets the tone before someone reads a word.', 'No typography saved yet.'],
        ['references', 'Visual references', 'Keep examples and guidelines your team can use.', 'No visual references saved yet.']
      ]) {
        const card = node('section', '', grid);
        card.dataset.brandVisual = key;
        node('h4', t(label), card);
        if (note) node('p', t(note), card).className = 'profile-builder-description';
        if (key === 'logo') {
          if (model.logoSaved) {
            const mark = node('div', '', card); mark.className = 'profile-official-logo';
            root.FunklixBrandLogo.render(mark, s.brand, { label: t('Brand Logo') });
          } else node('p', t(empty), card).className = 'profile-visual-empty';
          if (!s.readOnly) {
            const edit = node('details', '', card); edit.dataset.disclosure = 'journey-logo'; edit.open = !!s.file;
            if (s.file) edit.dataset.keepOpen = '';
            node('summary', t('Manage Brand Logo'), edit);
            logo(edit);
          }
        } else if (!confirmedValue(assets[key])) node('p', t(empty), card).className = 'profile-visual-empty';
        else if (key === 'colors' && Array.isArray(assets.colors)) {
          const list = node('ul', '', card); list.className = 'profile-color-swatches';
          for (const color of assets.colors.filter(confirmedValue)) {
            const item = node('li', '', list);
            if (typeof color === 'string' && root.CSS?.supports('color', color) && !/^(?:currentcolor|inherit|initial|unset|revert|transparent|var\()/i.test(color.trim())) {
              const sample = node('span', '', item); sample.style.backgroundColor = color; sample.setAttribute('aria-hidden', 'true');
            }
            readable(color, item);
          }
        } else if (key === 'references' && Array.isArray(assets.references)) {
          const list = node('ul', '', card); list.className = 'profile-visual-references';
          for (const reference of assets.references.filter(confirmedValue)) {
            const item = node('li', '', list);
            if (typeof reference === 'string' && enrichment.url(reference)) {
              const link = node('a', reference, item); link.href = reference; link.target = '_blank'; link.rel = 'noopener noreferrer';
            } else readable(reference, item);
          }
        } else readable(assets[key], card);
      }
    }
    function renderDnaFields(dna, parent) {
      for (const [key, label] of Object.entries(DNA_FIELDS)) {
        const value = dna[key];
        if (value !== undefined && typeof value !== 'string') {
          node('h4', t(label), parent); readable(value, parent);
        } else textField(label, value, parent, text => {
          if (s.dnaDraft) s.dnaDraft[key] = text;
          else (s.core.brandDNA ||= {})[key] = text;
        }, true, `dna-${key}`);
      }
    }
    function renderDnaResult(parent, dna, status) {
      if (!dna || !Object.keys(DNA_FIELDS).some(key => meaningful(dna[key]))) return null;
      const result = node('article', '', parent); result.className = 'profile-personality-result';
      showJourneyState(node('p', '', result), status);
      const cards = node('div', '', result); cards.className = 'profile-archetype-cards';
      for (const [key, label] of Object.entries(DNA_FIELDS).slice(0, 2)) {
        const name = dna[key];
        if (typeof name !== 'string' || !name.trim()) continue;
        const archetype = node('section', '', cards);
        archetype.dataset.archetype = key;
        node('p', t(label), archetype);
        sectionIcon(1, node('h4', t(name), archetype));
        if (Object.hasOwn(ARCHETYPE_MEANINGS, name)) node('p', t(ARCHETYPE_MEANINGS[name]), archetype);
      }
      if (meaningful(dna.personality)) readable(dna.personality, result);
      const explanation = node('details', '', result);
      explanation.dataset.disclosure = 'journey-dna-evidence:'+status;
      node('summary', t('Why this personality fits'), explanation);
      for (const key of ['reasoning', 'positioning', 'recommendedVoice', 'recommendedVisualDirection']) {
        if (!meaningful(dna[key])) continue;
        node('h4', t(DNA_FIELDS[key]), explanation); readable(dna[key], explanation);
      }
      if (meaningful(dna.signals)) {
        node('h4', t('Brand signals'), explanation); readable(dna.signals, explanation);
      }
      if (Array.isArray(dna.alternatives) && dna.alternatives.some(item => meaningful(item?.archetype))) {
        node('h4', t('Alternatives'), explanation);
        const list = node('ul', '', explanation);
        for (const item of dna.alternatives.filter(item => meaningful(item?.archetype))) {
          const entry = node('li', '', list); node('strong', t(item.archetype), entry); readable(item.why, entry);
        }
      }
      return result;
    }
    function renderJourneyDna(section, model) {
      const { dna } = model;
      const progress = model.chapters.brand_dna;
      if (s.dnaDraft) {
        const draft = renderDnaResult(section, s.dnaDraft, 'draft');
        if (draft) {
          const reflection = node('details', '', draft); reflection.dataset.disclosure = 'journey-dna-reflection';
          node('summary', t('Does this feel like your brand?'), reflection);
          node('p', t('Think of a recent choice your brand made. Which archetype helps explain it? What would your team describe differently?'), reflection);
          if (!s.readOnly) renderDnaFields(s.dnaDraft, reflection);
          if (progress.stale) node('p', t('This draft uses an earlier Brand Profile. Generate a fresh draft before approving.'), draft);
          if (!s.readOnly) {
            const approve = button('Approve Brand DNA', draft, () => { void session.acceptDna(); }, 'Save Brand DNA');
            approve.className = 'fk-btn fk-btn-primary'; approve.disabled ||= progress.stale;
          }
        }
      }
      renderDnaResult(section, dna, progress.approved ? 'approved' : 'saved');
      if (s.personalityErrors.dna && s.personalityErrors.dna !== s.message && !progress.stale) node('p', t(s.personalityErrors.dna), section);
      const inputs = node('section', '', section); inputs.className = 'profile-personality-inputs';
      node('h4', t('What shapes your Brand DNA'), inputs);
      node('p', t('Brand DNA describes the patterns in how your brand thinks, speaks and shows up. It draws on your saved profile and any approved Founder Story.'), inputs);
      const contributors = model.fields.filter(field => field.saved && ['brandCore', 'valueProposition', 'mission', 'vision', 'values', 'personas', 'toneOfVoice', 'messagingPillars', 'brandAssets'].includes(field.key));
      if (contributors.length) {
        const details = node('details', '', inputs); details.dataset.disclosure = 'journey-dna-inputs';
        node('summary', t('Saved inputs'), details);
        const list = node('ul', '', details);
        for (const field of contributors) node('li', `${enrichmentLabel(field.key)} · ${t(JOURNEY_STATES[field.status][1])}`, list);
      }
      const founder = options.dnaPreflight?.(s.brand.brand_core);
      node('p', t(founder?.status === 'usable' ? 'Your approved Founder Story can inform your Brand DNA.'
        : 'Your Founder Story can add context to your brand’s personality. Add it now or return to it later.'), inputs);
      founderWorkspace(inputs);
      if (!s.readOnly) {
        const actions = node('div', '', inputs); actions.className = 'profile-review-actions';
        const generate = button(s.dnaDraft || progress.approved ? 'Discover Brand DNA again' : 'Discover my Brand DNA ✨', actions, () => { void session.requestDna(); }, 'Generate Brand DNA');
        generate.className = 'fk-btn '+(s.dnaDraft ? 'fk-btn-secondary' : 'fk-btn-primary');
        if (s.dnaPreflight && s.dnaPreflight.status !== 'usable') {
          node('p', t('Your Founder Story helps explain your Brand DNA. Review it first or continue with the available information.'), inputs);
          button('Continue anyway', inputs, () => { void session.generateDna(); });
        }
      }
    }
    function renderJourneyAvatarImage(parent, avatar, { draft = false, compact = false } = {}) {
      const preview = node('div', '', parent); preview.className = 'profile-avatar-picture';
      const feedback = node('p', '', preview); feedback.setAttribute('role', 'status');
      const retry = button('Retry Brand Avatar', preview, () => load(doc.activeElement === retry), 'retry-journey-avatar-'+(draft ? 'draft' : 'saved'));
      const url = avatar.imageUrl;
      let image;
      function load(restoreFocus = false) {
        image?.remove();
        image = node('img'); image.className = 'profile-brand-avatar'; image.alt = t('Brand Avatar');
        preview.prepend(image);
        feedback.textContent = '';
        retry.hidden = true;
        image.addEventListener('error', () => {
          if (!preview.isConnected) return;
          image.remove();
          feedback.textContent = t(compact ? 'The avatar image could not be loaded. Open Brand Avatar to review your options.'
            : 'The avatar image could not be loaded. Try loading it again.');
          retry.hidden = false;
          if (restoreFocus && doc.activeElement === doc.body) retry.focus();
          failedAvatarImages.add(url);
          refreshJourney();
        }, { once: true });
        image.addEventListener('load', () => {
          if (!preview.isConnected) return;
          if (restoreFocus && doc.activeElement === doc.body) {
            image.tabIndex = -1; image.focus();
          }
          if (failedAvatarImages.delete(url)) refreshJourney();
        }, { once: true });
        image.src = url;
      }
      if (compact) preview.classList.add('profile-avatar-picture-compact');
      load();
    }
    function renderAvatarFeedback(parent) {
      const feedback = node('p', '', parent);
      feedback.className = 'profile-avatar-feedback';
      feedback.setAttribute('role', 'status');
      const message = s.pending === 'Generating Brand Avatar…' ? s.pending : s.personalityErrors.avatar;
      if (!message) return;
      feedback.textContent = t(message);
      if (s.avatarErrorReference) feedback.append(' ', t('Reference'), ' ', s.avatarErrorReference);
    }
    function renderJourneyAvatar(section, model) {
      const { dna, avatar } = model;
      const progress = model.chapters.brand_avatar;
      const canGenerate = avatarCanGenerate(dna);
      const stage = node('div', '', section); stage.className = 'profile-avatar-stage';
      for (const [value, draft] of [[s.avatarDraft, true], [avatar, false]]) {
        if (!value) continue;
        const result = node('article', '', stage); result.className = 'profile-personality-result';
        result.dataset.avatarResult = draft ? 'draft' : 'approved';
        node('h4', t(draft ? 'Review generated Brand Avatar' : 'Saved Brand Avatar'), result);
        showJourneyState(node('p', '', result), draft ? 'draft' : 'approved');
        renderJourneyAvatarImage(result, value, { draft });
        if (value.prompt) {
          const details = node('details', '', result); details.dataset.disclosure = 'journey-avatar-direction:'+draft;
          node('summary', t('Avatar direction'), details); readable(value.prompt, details);
        }
        if (draft && progress.stale) node('p', t('This draft uses an earlier Brand Profile. Generate a fresh draft before approving.'), result);
        if (draft && !s.readOnly && canGenerate) {
          const approve = button('Approve Avatar', result, () => { void session.acceptAvatar(); }, 'Save Avatar');
          approve.className = 'fk-btn fk-btn-primary'; approve.disabled ||= progress.stale;
        }
      }
      const actions = node('section', '', stage); actions.className = 'profile-personality-inputs';
      if (!canGenerate) {
        node('h4', t('Requires approved Brand DNA'), actions);
        node('p', t(dna?.userApproved === true ? 'Add a primary archetype to your saved Brand DNA before creating an avatar.'
          : 'Discover and approve your brand’s personality to create its avatar.'), actions);
        showJourneyState(node('p', '', actions), model.chapters.brand_dna.status);
        button('Open Brand DNA chapter', actions, () => goToBuilder('brand_dna'), 'avatar-open-dna');
      } else {
        const names = [dna.primaryArchetype, dna.secondaryArchetype].filter(name => typeof name === 'string' && name.trim()).map(t).join(' · ');
        node('h4', t('Your approved Brand DNA'), actions);
        node('p', names, actions);
        if (avatar) node('p', t('New portraits draw on this personality.'), actions);
        if (dna.avatar?.userApproved === true && !avatar) node('p', t('Brand Avatar unavailable. Retry safely.'), actions);
        else if (!avatar && !s.avatarDraft) node('p', t('Create a portrait that reflects your brand’s personality.'), actions);
        if (!s.readOnly) {
          textField('Avatar direction (optional)', s.avatarDirection, actions, value => { s.avatarDirection = value; }, true, 'Avatar direction');
          const generate = button(avatar || s.avatarDraft ? 'Regenerate Avatar' : 'Generate Avatar', actions, () => { void session.generateAvatar(); });
          generate.className = 'fk-btn '+(s.avatarDraft ? 'fk-btn-secondary' : 'fk-btn-primary');
        }
      }
      renderAvatarFeedback(actions);
      const future = node('details', '', section); future.className = 'profile-avatar-future';
      node('summary', t('What’s next for your Brand Avatar?'), future);
      node('p', t('Your approved avatar appears on Home. Future releases aim to let it answer brand questions, brainstorm with your team and give brand-aligned feedback in Campaign Canvas.'), future);
    }
    function renderJourneyReview(section, initial) {
      const overview = node('section', '', section);
      overview.className = 'profile-journey-review';
      const summary = node('div', '', overview); summary.className = 'profile-journey-review-chapters';
      for (const [id, label] of BUILDER.slice(1, -1)) {
        const card = node('article', '', summary); card.dataset.reviewChapter = id;
        node('h4', t(label), card);
        const progress = initial.chapters[id];
        showJourneyState(node('p', '', card), progress.approved ? 'approved' : progress.status);
        const totals = chapterProgress(progress);
        if (totals) node('p', totals, card);
        if (id === 'brand_dna' && progress.approved) {
          const names = [initial.dna.primaryArchetype, initial.dna.secondaryArchetype].filter(name => typeof name === 'string' && name.trim());
          if (names.length) node('p', names.map(t).join(' · '), card);
        } else if (id === 'brand_avatar' && initial.avatar) {
          renderJourneyAvatarImage(card, initial.avatar, { compact: true });
        } else {
          const saved = initial.fields.filter(field => field.chapter === id && field.saved).map(field => enrichmentLabel(field.key));
          if (id === 'brand_identity' && initial.logoSaved) saved.unshift(t('Brand Logo'));
          if (saved.length) node('p', saved.join(' · '), card);
        }
        button(label, card, () => goToBuilder(id), 'review-open-'+id);
      }
      node('h4', t('Your progress'), overview);
      const content = node('div', '', overview);
      const groups = [
        ['User-confirmed', field => field.confirmed],
        ['Saved · confirmation unknown', field => field.saved && !field.confirmed],
        ['Drafts to review', field => field.draft],
        ['Needs attention', field => field.attention],
        ['Optional areas for later', field => !field.saved && !field.applicable && !field.attention && !field.draft],
        ['Key fields still empty', field => field.applicable && !field.saved && !field.attention && !field.draft]
      ];
      let lastGroups;
      return model => {
        const entries = groups.map(([label, matches]) => {
          const keys = model.fields.filter(matches).map(field => field.key);
          for (const id of ['brand_dna', 'brand_avatar']) {
            const chapter = model.chapters[id];
            if (label === 'Drafts to review' && chapter.drafts || label === 'Needs attention' && chapter.attention) keys.push(id);
          }
          return [label, keys];
        });
        const signature = JSON.stringify(entries);
        if (signature === lastGroups) return;
        lastGroups = signature;
        const open = new Map([...content.children].map(details => [details.dataset.disclosure, details.open]));
        content.replaceChildren();
        for (const [label, keys] of entries) {
          if (!keys.length) continue;
          const details = node('details', '', content);
          details.dataset.disclosure = 'journey-review:'+label;
          details.open = open.get(details.dataset.disclosure) ?? (label === 'Drafts to review' || label === 'Needs attention');
          node('summary', t(label)+' ('+keys.length+')', details);
          const list = node('ul', '', details);
          for (const key of keys) {
            const item = node('li', '', list);
            const chapter = BUILDER.find(([id]) => id === key);
            const link = node('a', chapter ? t(chapter[1]) : enrichmentLabel(key), item);
            link.href = chapter ? '#profile-journey-heading' : '#profile-builder-field-'+key;
            link.dataset.profileKey = 'journey-review:'+label+':'+key;
            link.addEventListener('click', event => { event.preventDefault(); if (chapter) goToBuilder(key); else openJourneyField(key); });
          }
        }
      };
    }
    function goToCreation(phase) {
      s.creationPhase = phase;
      s.questions = null;
      s.message = s.revisionConflict ? REVISION_CONFLICT : '';
      render();
      container.querySelector('[data-section-title]')?.focus();
      void session.loadDiscovery();
    }
    function creationResearch(parent) {
      const form = node('form', '', parent);
      form.className = 'creation-form';
      const input = textField(s.creationManual ? 'Tell us about your business' : 'Your website',
        s.creationManual ? s.researchEntry.description : s.researchEntry.domain, form, value => {
          if (s.creationManual) s.researchEntry.description = value;
          else s.researchEntry.domain = value;
          input.setCustomValidity('');
        }, s.creationManual, s.creationManual ? 'creation-description' : 'creation-website');
      input.required = true;
      input.maxLength = s.creationManual ? 4000 : 2048;
      if (!s.creationManual) {
        input.inputMode = 'url';
        input.autocomplete = 'url';
        input.placeholder = 'example.com';
      }
      const actions = node('div', '', form);
      actions.className = 'creation-actions';
      const replacesDraft = s.enrichment?.revision === s.brand.revision
        && enrichment.onboardingFields.some(key => enrichment.isReviewItem(s.enrichment.fields[key]));
      const label = replacesDraft ? s.creationManual ? 'Replace draft and prepare insights' : 'Replace draft and research again'
        : s.creationManual ? 'Prepare my insights' : 'Discover my brand';
      const submit = button(label, actions, () => {}, 'creation-research');
      submit.type = 'submit'; submit.className = 'fk-btn fk-btn-primary';
      button(s.creationManual ? 'Start with a website' : 'I don’t have a website', actions, () => {
        s.creationManual = !s.creationManual;
        render();
        container.querySelector('.creation-form input, .creation-form textarea')?.focus();
      }, 'creation-manual');
      form.addEventListener('submit', event => {
        event.preventDefault();
        let payload;
        if (s.creationManual) {
          const description = input.value.trim();
          if (!description) { input.setCustomValidity(t('Add a short brand description first.')); input.reportValidity(); return; }
          payload = { description };
        } else {
          try { payload = { domainUrl: website(input.value) }; }
          catch { input.setCustomValidity(t('Enter a valid public HTTPS website.')); input.reportValidity(); return; }
        }
        void session.discover(payload, { replace: replacesDraft });
      });
    }
    function creationIdentity(parent, record) {
      const current = savedWebsite(s.brand);
      const grid = node('div', '', parent);
      grid.className = 'creation-identity-grid';
      const facts = node('section', '', grid);
      facts.className = 'creation-card';
      node('h4', t('Company identity'), facts);
      node('p', t('Saved name')+' · '+s.brand.name, facts);
      if (record.identity?.name && record.review?.name !== 'accepted') {
        node('p', t('Name found in website metadata')+' · '+record.identity.name, facts);
      }
      if (!s.readOnly && !record.stale && record.revision === s.brand.revision) {
        const name = textField('Review brand name', s.creationName || s.brand.name, facts, value => {
          s.creationName = value;
          approve.disabled = !value.trim() || value.trim() === s.brand.name || !!s.pending;
        }, false, 'creation-name');
        name.maxLength = 160;
        const approve = button('Confirm name', facts, () => { void session.approveIdentity('name'); }, 'creation-confirm-name');
        approve.disabled ||= name.value.trim() === s.brand.name;
      }
      if (record.domain) {
        node('p', t(current && current === record.domain ? 'Saved website' : 'Website submitted for research')+' · '+record.domain, facts);
        if (current && current !== record.domain) node('p', t('Saved website')+' · '+current, facts);
        if (record.research?.counts?.fetched || s.research?.counts?.fetched) node('p', t('We accessed public pages. Domain ownership is unverified.'), facts);
        if (!s.readOnly && !record.stale && record.revision === s.brand.revision && current !== record.domain) {
          button('Confirm website', facts, () => { void session.approveIdentity('website'); }, 'creation-confirm-site');
        }
      }
      const proposedDescription = s.enrichment?.revision === s.brand.revision && s.enrichment?.fields.brandCore;
      if (enrichment.isSuggestion(proposedDescription)) {
        node('h4', t('Brand description'), facts);
        readable(proposedDescription.value, facts);
        node('p', outcomeLabel(proposedDescription), facts);
      } else if (record.identity?.description) {
        node('h4', t('Website description'), facts);
        node('p', record.identity.description, facts);
      }
      if (record.identity?.offering) {
        node('h4', t('Main offering'), facts);
        node('p', record.identity.offering, facts);
      }
      const source = enrichment.url(record.identity?.url);
      if (source) {
        const link = node('a', t('Open website source'), facts);
        link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer';
      }
      const assets = node('section', '', grid);
      assets.className = 'creation-card';
      node('h4', t('Brand logo'), assets);
      if (s.candidate?.discoveryDomain) node('p', t('We found this logo on your website.'), assets);
      else if (record.candidate && !record.review?.logo && !record.stale && !s.brand.logo_url && !s.readOnly) {
        button('Show logo candidate', assets, () => { void session.changeDiscovery('preview_logo'); }, 'creation-preview-logo');
      }
      if (s.brand.logo_url) node('p', t('Your saved logo is shown above.'), assets);
      else if (!s.candidate && (!record.candidate || record.review?.logo === 'initials' || record.stale)) {
        node('p', t('No logo yet. Initials are shown.'), assets);
      }
      if (!s.readOnly) {
        const upload = node('details', '', assets);
        upload.dataset.disclosure = 'creation-logo-upload';
        node('summary', t(s.brand.logo_url ? 'Change logo' : 'Upload a different logo'), upload);
        logo(upload, { showCandidate: false });
        if (s.candidate?.discoveryDomain && record.revision === s.brand.revision && !record.stale) {
          const img = node('img', '', assets);
          img.className = 'profile-logo-candidate';
          img.alt = t('Suggested logo'); img.src = `data:${s.candidate.mime_type};base64,${s.candidate.image_base64}`;
          const accept = button('Use this logo', assets, () => { void session.useLogo(); }, 'creation-use-logo');
          accept.className = 'fk-btn fk-btn-primary';
          accept.disabled ||= s.brand.logo_source === 'uploaded';
        }
        if (record.domain && !s.brand.logo_url && !record.review?.logo && record.revision === s.brand.revision && !record.stale) {
          button('Continue with initials', assets, () => { void session.changeDiscovery('initials'); }, 'creation-initials');
        }
      }
    }
    function creationKnowledge(parent, model) {
      const active = s.enrichment?.revision === s.brand.revision;
      const fields = s.enrichment?.fields || {};
      const reviewCount = active ? Object.values(fields).filter(enrichment.isReviewItem).length : 0;
      const brief = node('div', '', parent);
      brief.className = 'creation-summary';
      for (const [key, label] of [['brandCore', 'Brand description'], ['valueProposition', 'Customer value'], ['personas', 'Audience']]) {
        const saved = enrichmentCurrent(key).value;
        const field = active && enrichment.isSuggestion(fields[key]) ? fields[key] : null;
        const value = meaningful(saved) ? saved : field?.value;
        if (!meaningful(value)) continue;
        const card = node('section', '', brief); card.className = 'creation-card';
        node('h4', t(label), card);
        node('p', meaningful(saved) ? t('Saved') : outcomeLabel(field), card).className = 'profile-suggestion-kind';
        readable(value, card);
      }
      const offers = s.brand.brand_core.offers || s.discovery?.identity?.offering;
      if (meaningful(offers)) {
        const card = node('section', '', brief); card.className = 'creation-card';
        node('h4', t('Main offering'), card);
        readable(offers, card);
      }
      const founder = options.founderContext?.(s.brand.brand_core, options.dnaPreflight?.(s.brand.brand_core));
      if (founder) {
        const card = node('section', '', brief); card.className = 'creation-card';
        node('h4', t('Founder Story'), card);
        node('p', t('Your approved Founder Story can inform your Brand DNA.'), card);
        const facts = node('details', '', card);
        facts.dataset.disclosure = 'creation-founder-facts';
        node('summary', t('View saved value'), facts);
        for (const { key, label } of options.founderFields || []) {
          if (!founder.structuredFacts[key]) continue;
          node('strong', t(label), facts);
          node('p', founder.structuredFacts[key], facts);
        }
      }
      if (!brief.childElementCount) node('p', t('Add a short description or explore any topic below. You can return to the rest later.'), parent);
      if (!s.readOnly && reviewCount) {
        const plan = session.enrichmentPlan();
        const review = button('Review and accept suggestions', parent, () => { void session.acceptAllEnrichment(); }, 'creation-review-batch');
        review.className = 'fk-btn fk-btn-primary';
        review.disabled ||= !plan.accepted.length;
      }
      if (!s.readOnly && !s.discovery?.domain) {
        const identity = node('details', '', parent);
        identity.dataset.disclosure = 'creation-manual-identity';
        node('summary', t('Company identity'), identity);
        creationIdentity(identity, s.discovery || { revision: s.brand.revision });
      }
      for (const key of ONBOARDING_GROUPS) {
        const group = node('details', '', parent);
        group.className = 'creation-field-group';
        group.dataset.disclosure = 'creation-group:'+key;
        group.open = key === 'brand_foundation';
        node('summary', t(BUILDER.find(([id]) => id === key)[1]), group);
        renderBuilderFields(key, group, model);
      }
      if (!s.readOnly && !s.discovery?.domain && !s.enrichment && !s.creationManual) {
        button('Start with a website', parent, () => goToCreation(0), 'creation-start-website');
      }
    }
    function renderCreation(expanded, focused, focusedTitle) {
      const phase = s.creationPhase, model = journeyState(), record = s.discovery;
      const stale = record && (record.stale || record.revision !== s.brand.revision);
      const draftReady = s.enrichment?.revision === s.brand.revision && Object.values(s.enrichment.fields).some(enrichment.isReviewItem);
      const labels = [
        s.discovering ? 'In progress' : stale ? 'Refresh available' : record?.issue ? 'Needs attention'
          : record?.research?.counts?.fetched ? 'Discoveries ready' : savedWebsite(s.brand) ? 'Saved website' : 'Ready to explore',
        draftReady ? 'Needs your review' : model.saved ? 'Saved' : 'Ready to explore',
        model.chapters.brand_dna.approved ? 'Approved' : s.dnaDraft ? 'Draft to review' : 'Ready to discover',
        model.chapters.brand_avatar.approved ? 'Approved' : s.avatarDraft ? 'Draft to review' : avatarCanGenerate(model.dna) ? 'Ready to create' : 'Requires approved Brand DNA',
        'Available to continue'
      ];
      const layout = node('div', '', container); layout.className = 'brand-creation';
      const header = node('header', '', layout); header.className = 'creation-header';
      const mark = node('div', '', header); mark.className = 'creation-logo';
      root.FunklixBrandLogo.render(mark, s.brand, { label: t('Brand logo') });
      node('strong', s.brand.name, header);
      button('Detailed Brand Journey', header, () => goToBuilder('discover'), 'creation-detailed-journey');
      button('Full Brand Profile', header, () => goToProfile(0), 'creation-full-profile');
      const nav = node('nav', '', layout); nav.className = 'creation-nav'; nav.setAttribute('aria-label', t('Brand Creation Journey'));
      const steps = node('ol', '', nav);
      CREATION_PHASES.forEach(([label, icon], index) => {
        const item = node('li', '', steps);
        const control = button(label, item, () => goToCreation(index), 'creation-phase-'+index);
        control.className = 'creation-step';
        const symbol = node('span', icon); symbol.className = 'creation-step-icon'; symbol.setAttribute('aria-hidden', 'true'); control.prepend(symbol);
        node('small', t(labels[index]), control);
        if (phase === index) control.setAttribute('aria-current', 'step');
      });
      const section = node('section', '', layout);
      section.className = 'creation-panel profile-section';
      section.setAttribute('aria-labelledby', 'brand-creation-title');
      section.setAttribute('aria-busy', String(!!s.pending));
      const headings = [
        record?.domain && !s.creationRescan ? 'Meet your brand' : "Let’s bring your brand to life ✨",
        'Here’s what we’ve learned about your brand ✨',
        'Now let’s discover your brand’s personality 🧬',
        model.chapters.brand_dna.approved ? 'Your brand has a personality. Let’s bring it to life ✨' : 'Bring it to life',
        'Your brand is ready to create ✨'
      ];
      const title = node('h3', t(headings[phase]), section);
      title.id = 'brand-creation-title'; title.dataset.sectionTitle = ''; title.tabIndex = -1;
      if (s.readOnly) node('p', t('Your access is read-only'), section);
      if (phase === 0) {
        if (record?.domain) {
          if (stale) node('p', t('These discoveries use an earlier Brand Profile. Refresh research to review new suggestions.'), section);
          creationIdentity(section, stale ? { ...record, stale: true } : record);
        }
        if (!s.readOnly && (!record?.domain || s.creationRescan)) {
          node('p', t(s.creationManual ? 'Describe what your company does, who it serves and what makes it special.' :
            'Start with your website. We’ll explore your business and prepare your first brand insights.'), section);
          creationResearch(section);
        } else if (!s.readOnly) {
          button('Research again', section, () => {
            s.creationRescan = true;
            render();
            container.querySelector('.creation-form input, .creation-form textarea')?.focus();
          }, 'creation-rescan');
        }
        if (s.discoveryError || record?.issue) {
          node('p', t(s.discoveryError || 'Website research was unsuccessful. Edit the website or use a brand description.'), section).setAttribute('role', 'alert');
          if (!s.readOnly && !s.creationManual && record?.domain && !s.creationRescan) {
            button('Use a short description', section, () => {
              s.creationRescan = true; s.creationManual = true; render();
              container.querySelector('.creation-form textarea')?.focus();
            }, 'creation-manual-recovery');
          }
        }
        if (s.discovering && s.pending) {
          const progress = node('p', t(s.creationManual ? 'Preparing insights from your description…' :
            'Exploring public pages and preparing your discoveries…'), section);
          progress.className = 'creation-progress';
          button('Cancel discovery', section, () => session.cancelDiscovery(), 'creation-cancel-research').disabled = false;
        }
        researchCoverage(section);
        if (!s.readOnly && !record?.domain && !s.creationRescan && !s.pending && s.creationManual && !meaningful(s.brand.brand_core.brandCore)) {
          button('Continue without research', section, () => goToCreation(1), 'creation-skip-site');
        }
      } else if (phase === 1) creationKnowledge(section, model);
      else if (phase === 2) renderJourneyDna(section, model);
      else if (phase === 3) renderJourneyAvatar(section, model);
      else {
        node('h4', s.brand.name, section);
        if (meaningful(s.brand.brand_core.brandCore)) readable(s.brand.brand_core.brandCore, section);
        if (model.chapters.brand_dna.approved) renderDnaResult(section, model.dna, 'approved', { compact: true });
        if (model.avatar) renderJourneyAvatarImage(section, model.avatar, { compact: true });
        node('p', t('Open your Workspace to start a campaign and work in Campaign Canvas.'), section);
        const open = button('Open Workspace', section, () => { void options.onCreationContinue(); }, 'creation-open-workspace');
        open.className = 'fk-btn fk-btn-primary';
      }
      if (phase < 2 && record && !record.id && !s.discovering) {
        node('p', t('These discoveries are available while this session is open.'), section);
      }
      const inlineAvatar = s.creationPhase === 3 && (s.pending === 'Generating Brand Avatar…' || s.message && s.message === s.personalityErrors.avatar);
      if (!s.discovering && !inlineAvatar && (s.message || s.pending)) node('p', t(s.pending || s.message), section).className = 'profile-feedback';
      const footer = node('div', '', layout); footer.className = 'creation-actions';
      if (phase > 0) button('Back', footer, () => goToCreation(phase - 1), 'creation-back');
      if (phase < 4) button('Continue', footer, () => goToCreation(phase + 1), 'creation-next');
      if (!s.readOnly && (s.syncRequired || s.revisionConflict)) button('Reload latest Brand', footer, () => { void session.reload(); });
      for (const disclosure of container.querySelectorAll('details[data-disclosure]')) {
        if (expanded.has(disclosure.dataset.disclosure) && disclosure.dataset.keepOpen === undefined) disclosure.open = expanded.get(disclosure.dataset.disclosure);
      }
      const status = [t(CREATION_PHASES[phase][0]), t(labels[phase]), t(s.discovering && s.pending ?
        s.creationManual ? 'Preparing insights from your description…' : 'Exploring public pages and preparing your discoveries…'
        : s.pending || s.message)].filter(Boolean).join('. ');
      if (announcement.textContent !== status) announcement.textContent = status;
      const target = [...container.querySelectorAll('[data-profile-key]')].find(n => n.dataset.profileKey === (focused || lastFocusKey));
      if (target && !target.disabled) { target.focus({ preventScroll: true }); lastFocusKey = null; }
      else if (!s.pending && (focusedTitle || focused || lastFocusKey)) { title.focus({ preventScroll: true }); lastFocusKey = null; }
      else if (s.pending && s.discovering && doc.activeElement === doc.body) container.querySelector('[data-profile-key="creation-cancel-research"]')?.focus();
    }
    function render() {
      const focused = doc.activeElement?.dataset?.profileKey || (s.pending ? lastFocusKey : null);
      const focusedTitle = doc.activeElement && container.querySelector('[data-section-title]') === doc.activeElement;
      if (focused) lastFocusKey = focused;
      const expanded = hasRendered ? new Map([...container.querySelectorAll('details[data-disclosure]')].map(n => [n.dataset.disclosure, n.open])) : new Map();
      hasRendered = true;
      options.onBusy?.(!!s.pending || !!s.returning);
      for (const child of [...container.children]) if (child !== announcement) child.remove();
      container.classList.add('guided-brand-profile');
      container.classList.toggle('profile-builder-active', !!s.builder); container.setAttribute('aria-busy', String(!!s.pending && s.creationPhase === null));
      container.classList.toggle('profile-creation-active', s.creationPhase !== null);
      if (s.creationPhase !== null) {
        renderCreation(expanded, focused, focusedTitle);
        return;
      }
      const step = BUILDER.find(([id]) => id === s.builder);
      const model = journeyState();
      const header = node('section', '', container); header.className = 'profile-header';
      const mark = node('div', '', header); mark.className = 'profile-logo'; root.FunklixBrandLogo.render(mark, s.brand, { label: t('Brand logo') });
      const identity = node('div', '', header); identity.className = 'profile-identity'; node('h3', `${t('Brand Profile')} – ${s.brand.name}`, identity);
      const domain = s.brand.brand_core?.brandAssets?.domain || s.brand.brand_core?.website;
      const site = node('p', domain || t('No saved website yet'), identity); site.className = 'profile-website';
      const draftSite = node('p', '', identity); draftSite.className = 'profile-website-draft';
      updateWebsiteDraft = () => {
        const entered = s.researchEntry.domain.trim();
        draftSite.textContent = entered && normalizedSite(entered) !== normalizedSite(domain || '') ? t('Research website (not saved):') + ' ' + entered : '';
        draftSite.hidden = !draftSite.textContent;
      };
      function normalizedSite(value) { try { return website(value); } catch { return value; } }
      updateWebsiteDraft();
      button('Brand Creation Journey', identity, () => goToCreation(creationStart(s.brand)), 'open-brand-creation');
      if (!step) {
        node('p', t('These details help shape your future campaigns.'), identity);
        button('Brand Journey', identity, () => goToBuilder('discover'), 'open-guided-builder');
      }
      const states = model.sections;
      if (!s.builder) {
        const coverage = node('div', '', header); coverage.className = 'profile-coverage';
        node('strong', t('Profile coverage'), coverage);
        renderCoverage(coverage)(model);
      }
      const updateNavigation = step && renderBuilderNavigation(container);
      if (s.readOnly) node('p', t('Your access is read-only'), container);
      const sidebar = s.builder ? node('aside', '', container) : container;
      if (s.builder) sidebar.className = 'profile-builder-sidebar';
      const nav = node('nav', '', sidebar); nav.className = 'profile-legacy-nav'; nav.setAttribute('aria-label', t('Brand Profile sections'));
      const navBrowser = node('details', '', nav); navBrowser.className = 'profile-nav-browser'; navBrowser.dataset.disclosure = 'navigation-browser'; navBrowser.open = !s.builder && (!root.innerWidth || root.innerWidth > 768);
      node('summary', t(s.builder ? 'Full Brand Profile' : 'Brand Profile sections'), navBrowser);
      const groups = [ ['Overview', [0]], ['Brand Foundation', []], ['Audience & Positioning', [2,4]], ['Voice & Messaging', [3]], ['Brand Identity & AI', [1,5,6]], ['Knowledge & Workspace', [7,8,9,10]] ];
      const destinations = new Map();
      for (const [label, indices] of groups) {
        const group = node('details', '', navBrowser); group.className = 'profile-nav-group'; group.dataset.disclosure = 'navigation-group:'+label; group.open = true;
        node('summary', t(label), group);
        if (!indices.length) {
          const link = node('a', t('Foundation & Founder Story'), group); link.href = '#profile-foundation'; link.dataset.profileKey = 'foundation-navigation';
          link.addEventListener('click', event => { event.preventDefault(); goToProfile(0); const founder = container.querySelector('.profile-founder'); founder?.setAttribute('open', ''); founder?.scrollIntoView({block:'nearest'}); container.querySelector('[data-profile-key="Mission"]')?.focus(); });
        }
        for (const index of indices) destinations.set(index, group);
      }
      SECTIONS.forEach((key, index) => {
        const destination = destinations.get(index);
        const b = button(key, destination, () => goToProfile(index));
        if (key === 'Brand Learnings') b.textContent = 'Learnings';
        sectionIcon(index, b);
        const value = states[index];
        const [icon, label] = JOURNEY_STATES[value] || ['–', STATUS.neutral];
        b.dataset.readiness = !value ? 'neutral' : ['complete', 'approved', 'reviewClear'].includes(value) ? 'complete'
          : ['explore', 'optionalChapter', 'dnaReady', 'avatarReady', 'avatarBlocked', 'reviewOpen'].includes(value) ? 'empty' : 'partial';
        b.dataset.statusIcon = icon;
        b.title = `${t(key)}: ${t(label)}`;
        b.setAttribute('aria-label', t(key));
        const status = node('span', t(label), destination);
        status.id = `brand-section-status-${index}`;
        status.hidden = true;
        b.setAttribute('aria-describedby', status.id);
        b.setAttribute('aria-current', !s.builder && s.section === index ? 'step' : 'false');
      });
      const section = node('section', '', container); section.className = 'profile-section';
      const intro = step ? node('header', '', section) : section;
      let chapterState, chapterCounts, progression, updateReview;
      if (step) {
        intro.className = 'profile-chapter-header';
        section.dataset.chapter = step[0];
        node('p', countLabel('Chapter {count} of {total}', BUILDER.indexOf(step) + 1).replace('{total}', BUILDER.length), intro).className = 'profile-chapter-number';
      }
      const journeyHeadings = { brand_dna: 'Discover your brand’s personality 🧬', brand_avatar: 'Meet your brand ✨', review: 'Your brand is coming to life ✨' };
      const title = node('h3', step ? t(journeyHeadings[step[0]] || step[1]) : SECTIONS[s.section] === 'Brand Learnings' ? 'Learnings' : t(SECTIONS[s.section]), intro); title.tabIndex = -1; title.dataset.sectionTitle = 'true';
      if (step) {
        title.id = 'profile-journey-heading';
        node('p', t(step[2]), intro).className = 'profile-builder-description';
        const status = node('div', '', intro);
        status.className = 'profile-chapter-status';
        chapterState = node('span', '', status);
        chapterCounts = node('span', '', status);
        const index = BUILDER.indexOf(step);
        progression = node('div', '', intro);
        progression.className = 'profile-builder-progression';
        if (index > 0) button('Back', progression, () => goToBuilder(BUILDER[index-1][0]), 'builder-back');
        if (index < BUILDER.length-1) {
          const next = button('Continue', progression, () => goToBuilder(BUILDER[index+1][0]), 'builder-continue');
          next.className = 'fk-btn fk-btn-primary';
        }
      }
      if (s.builder === 'discover') {
        researchEntry(section, true);
        if (!s.readOnly) node('p', t('Accepted website evidence is available to later suggestions.'), section).className = 'profile-builder-description';
      } else if (step && Object.hasOwn(enrichment.sections, step[0])) {
        if (s.builder === 'brand_identity') renderVisualAssets(section, model);
        renderBuilderFields(step[0], section, model);
      } else if (s.builder === 'brand_dna') {
        renderJourneyDna(section, model);
      } else if (s.builder === 'brand_avatar') {
        renderJourneyAvatar(section, model);
      } else if (SECTIONS[s.section] === 'Brand Learnings') {
        const library = node('div', '', section);
        if (learnings) learnings.attach(library);
        else node('p', t('Learnings are temporarily unavailable.'), library);
      } else if (s.section === 0) {
        researchEntry(section);
        const cards = node('div', '', section); cards.className = 'profile-identity-cards';
        const logoCard = node('section', '', cards); sectionIcon(5, node('h4', t('Brand Logo'), logoCard));
        const official = node('div', '', logoCard); official.className = 'profile-official-logo'; root.FunklixBrandLogo.render(official, s.brand);
        button(s.brand.logo_url ? 'Change logo' : 'Add logo', logoCard, () => { s.section = 5; render(); });
        const avatarCard = node('section', '', cards); sectionIcon(6, node('h4', t('Brand Avatar'), avatarCard));
        const avatar = acceptedAvatar(s.brand);
        if (avatar) { const img = node('img', '', avatarCard); img.className = 'profile-overview-avatar'; img.alt = t('Brand Avatar'); img.src = avatar.imageUrl; img.addEventListener('error', () => { img.remove(); node('p', t('Brand Avatar unavailable. Retry safely.'), avatarCard); }, { once: true }); }
        else node('p', t('No Brand Avatar yet.'), avatarCard);
        button(avatar ? 'Open Brand Avatar' : 'Create Brand Avatar', avatarCard, () => { s.section = 6; render(); });
        textField('Brand name', s.name, section, value => { s.name = value; });
        textField('Website', s.website, section, value => { s.website = value; s.proposals = {}; s.candidate = null; s.analysis = 'Not analyzed'; s.research = null; });
        if (!s.readOnly) {
          const legacy = node('details', '', section); legacy.className = 'profile-legacy-research'; legacy.dataset.disclosure = 'legacy-website-tools';
          node('summary', t('Legacy website tools'), legacy);
          node('p', t('Legacy website analysis may save empty fields automatically. Use Research my brand for reviewed drafts.'), legacy);
          button('Analyze website', legacy, () => { void session.analyze(); });
        }
        fields('Foundation', section);
        if (!s.readOnly) button('Prepare enrichment draft', section, () => { requestEnrichment({description:s.core.brandCore || '', ...(s.website.trim() ? {domainUrl:s.website} : {})}); });
      } else if (SECTIONS[s.section] === 'Review') {
        if (step) {
          updateReview = renderJourneyReview(section, model);
          updateReview(model);
        }
        if (s.enrichment) {
          if(Object.values(s.enrichment.fields || {}).some(enrichment.isSuggestion))node('p',t('Review and edit suggestions, then accept individually or save eligible suggestions together.'),section);
          if (!s.readOnly) button('Discard enrichment draft', section, () => { session.clearEnrichment(); render(); });
        }
        const records=Object.entries(s.brand.brand_core[enrichment.KEY]?.fields || {});
        const savedReview=s.enrichment?node('details','',null):section;
        if(s.enrichment){
          savedReview.dataset.disclosure='saved-profile-review';
          savedReview.className='profile-review-history';
          node('summary',t('Saved profile and previous reviews')+(records.length?' · '+records.length+' '+t('Already reviewed'):''),savedReview);
        }
        if (!step) {
          const list = node('ul', '', savedReview);
          for (const key of ['Brand Basics', 'Foundation', 'Audience', 'Voice & Messaging', 'Offers & Proof']) {
            const complete = key === 'Brand Basics' ? !!s.name.trim() && !!s.website.trim()
              : key === 'Offers & Proof' ? meaningful(s.core.valueProposition) || s.core.customTiles?.some(tile => ['product_knowledge','business_plan','pitch_deck','whitepaper'].includes(tile.moduleType) && meaningful(tile.content))
              : Object.entries(FIELDS).filter(([, [group]]) => group === key).some(([field]) => meaningful(s.core[field]));
            node('li', `${t(key)}: ${t(complete ? 'Provided' : 'Can be completed')}`, list);
          }
        }
        node('p', `${t('Website analysis')}: ${t(s.analysis)}`, savedReview); logo(savedReview);
        function renderPastReview(key,record,id) {
          const history=node('details','',savedReview);
          history.dataset.disclosure=id;
          node('summary',enrichmentLabel(key)+' — '+t(record.decision),history);
          const current=enrichmentCurrent(key);
          node('p',outcomeLabel(record),history);
          if(!current.available)node('p',t('Current value unavailable. Review modules in Advanced options.'),history);
          else if(record.decision==='accepted'){
            node('p',t(enrichment.sameValue(key,record.value,current.value)?'User-confirmed':'Historical evidence; the field has changed since acceptance.'),history);
            readable(record.value,history);
          }
          if(record.userEdited)node('p',t('Edited by you'),history);
          sourceDetails(record,history,id);
        }
        for(const [key,record] of records){
          renderPastReview(key,record,'evidence:'+key);
          const accepted=enrichment.acceptedRecord(record);
          if(accepted&&accepted!==record)renderPastReview(key,accepted,'accepted-evidence:'+key);
        }
        const plan=session.enrichmentPlan();
        const fields=Object.entries(s.enrichment?.fields || {});
        const reviewFields=fields.filter(([,field])=>enrichment.isReviewItem(field));
        const otherFields=fields.filter(([,field])=>!enrichment.isReviewItem(field));
        const refreshEligibility=()=>{
          const latest=session.enrichmentPlan();
          const attention=latest.excluded.filter(({key})=>enrichment.isReviewItem(s.enrichment.fields[key]));
          const available=reviewFields.filter(([,field])=>enrichment.isSuggestion(field)).length;
          const summary=section.querySelector('.profile-review-counts');
          const exclusions = step ? countLabel('Excluded from batch: {count}', attention.length) : attention.length+' '+t('Needs attention');
          if(summary)summary.textContent=reviewFields.length+' '+t('Review items')+' · '+available+' '+t('Available suggestions')+' · '+latest.accepted.length+' '+t('Eligible for acceptance')+' · '+exclusions;
          const skipped=section.querySelector('.profile-review-skipped');
          if(skipped){skipped.hidden=!attention.length;skipped.replaceChildren();node('summary',t('Skipped suggestions')+' ('+attention.length+')',skipped);for(const item of attention)node('p',enrichmentLabel(item.key)+': '+t(item.reason),skipped);}
          const bulk=section.querySelector('[data-profile-key="accept-all-enrichment"]');
          if(bulk){bulk.textContent=t('Accept all suggestions')+' ('+latest.accepted.length+')';bulk.disabled=s.readOnly||!!s.pending||!latest.accepted.length;bulk.title=latest.accepted.length?t('Save eligible suggestions together'):t('No eligible suggestions. Review the items needing attention.');}
          for(const [key] of reviewFields) {
            const accept=section.querySelector('[data-profile-key="accept-enrichment-'+key+'"]');
            if(accept)accept.disabled=s.readOnly||!!s.pending||!latest.accepted.includes(key);
            const feedback=section.querySelector('[data-field="'+key+'"] .profile-proposal-exclusion');
            if(feedback){
              const reason=latest.excluded.find(item=>item.key===key)?.reason;
              feedback.textContent=reason?t(reason):'';
              feedback.hidden=!reason;
            }
          }
        };
        if(s.enrichment) {
          const header=node('section','',section);header.className='profile-review-header';section.insertBefore(header,section.children[step ? 2 : 1] || null);
          node('p','',header).className='profile-review-counts';
          const bulk=button('Accept all suggestions',header,()=>{void session.acceptAllEnrichment();},'accept-all-enrichment');bulk.className='fk-btn fk-btn-primary';
          const skipped=node('details','',header);skipped.className='profile-review-skipped';skipped.dataset.disclosure='review-skipped';
        }
        for(const entry of reviewFields)renderDraftField(entry,section,fields.length===1,plan,refreshEligibility);
        if(otherFields.length===1&&fields.length===1)renderDraftField(otherFields[0],section,true,plan,refreshEligibility);
        else if(otherFields.length){
          const details=node('details','',section);details.className='profile-generation-results';details.dataset.disclosure='generation-results';
          node('summary',t('Other generation results')+' ('+otherFields.length+')',details);
          for(const entry of otherFields)renderDraftField(entry,details,false,plan,refreshEligibility);
        }
        if(s.enrichment)section.append(savedReview);
        refreshEligibility();
        for (const [key, value] of Object.entries(s.proposals)) {
          const proposal = node('section', '', section); proposal.className = 'profile-proposal'; node('h4', t(FIELDS[key][1]), proposal);
          node('p', t('Current value'), proposal); readable(s.brand.brand_core[key], proposal);
          node('p', t('Website suggestion'), proposal); readable(value, proposal);
          proposal.setAttribute('aria-busy', String(!!s.pending && s.proposalChoices[key] === 'website'));
          if (!s.readOnly) {
            button('Keep current', proposal, () => session.keepProposal(key), `keep-${key}`);
            const use = button('Use website suggestion', proposal, () => { void session.applyProposal(key); }, `proposal-${key}`);
            use.setAttribute('aria-pressed', String(s.proposalChoices[key] === 'website'));
            if (s.pending && s.proposalChoices[key] === 'website') node('p', t('Saving website suggestion…'), proposal);
            if (s.proposalErrors[key]) {
              const error = node('p', t(s.proposalErrors[key]), proposal); error.className = 'profile-proposal-error'; error.setAttribute('role', 'alert');
              button('Retry', proposal, () => { void session.applyProposal(key); }, `retry-${key}`);
            }
          }
        }
      } else if (s.section === 1) {
        const dna = s.dnaDraft || s.core.brandDNA || {};
        renderDnaResult(section, s.dnaDraft || model.dna, s.dnaDraft ? 'draft' : model.chapters.brand_dna.approved ? 'approved' : 'saved');
        renderDnaFields(dna, section);
        for (const [key, label] of [['personality', 'Brand personality'], ['positioning', 'Positioning'], ['audiences', 'Audience']]) if (meaningful(s.core[key])) { node('h4', t(label), section); readable(s.core[key], section); }
        fields('Foundation', section);
        if (!s.readOnly) {
          button('Generate Brand DNA', section, () => { void session.requestDna(); });
          if (s.dnaPreflight && s.dnaPreflight.status !== 'usable') {
            node('p', t('Your Founder Story helps explain your Brand DNA. Review it first or continue with the available information.'), section);
            button('Continue anyway', section, () => { void session.generateDna(); });
            const definition = options.moduleDefinition('founder_story');
            if (definition) textField('Founder Story', s.core.customTiles?.find(tile => tile.moduleType === 'founder_story')?.content || '', section, value => {
              let tile = s.core.customTiles?.find(tile => tile.moduleType === 'founder_story');
              if (!tile) { tile = options.createTile('founder_story'); (s.core.customTiles ||= []).push(tile); } tile.content = value;
            }, true);
          }
          if (s.dnaDraft) button('Save Brand DNA', section, () => { void session.acceptDna(); });
        }
      } else if (s.section === 5) { logo(section); fields('Brand Basics', section);
      } else if (s.section === 6) {
        const saved = model.dna?.avatar;
        node('p', t('The Brand Avatar is your generated Brand advisor. The Brand Logo identifies your company.'), section);
        for (const [avatar, label] of [[saved, 'Saved Brand Avatar'], [s.avatarDraft, 'Review generated Brand Avatar']]) {
          if (!hasAvatarImage(avatar)) continue;
          node('h4', t(label), section);
          if (avatar === saved) showJourneyState(node('p', '', section), model.avatar ? 'approved' : 'saved');
          const img = node('img', '', section); img.className = 'profile-brand-avatar'; img.alt = t('Brand Avatar'); img.src = avatar.imageUrl;
          img.addEventListener('error', () => { img.remove(); node('p', t('Brand Avatar unavailable. Retry safely.'), section); }, { once: true });
          if (avatar.prompt) { const details = node('details', '', section); node('summary', t('Avatar direction'), details); node('p', avatar.prompt, details); }
        }
        if (!saved?.imageUrl) node('p', t('No Brand Avatar yet.'), section);
        else if (!hasAvatarImage(saved)) node('p', t('Brand Avatar unavailable. Retry safely.'), section);
        if (!s.readOnly) {
          textField('Avatar direction', s.avatarDirection, section, value => { s.avatarDirection = value; }, true);
          button(saved?.imageUrl ? 'Regenerate Avatar' : 'Generate Avatar', section, () => { void session.generateAvatar(); });
          if (s.avatarDraft) button('Save Avatar', section, () => { void session.acceptAvatar(); });
        }
        renderAvatarFeedback(section);
      } else if (SECTIONS[s.section] === 'Team and permissions') { options.renderTeam?.(section, s.brand);
        if (!s.brand.access.canManageBrandMembers) node('p', t('Your access is read-only'), section);
      } else if (SECTIONS[s.section] === 'Campaign Sync') {
        node('p', t('Campaign snapshots change only after an explicit campaign update.'), section);
        if (options.hasSnapshot?.()) button('Campaign Brand Snapshot', section, () => options.onSnapshot());
      } else fields(SECTIONS[s.section], section);
      if (s.questions && !step) {
        const guide = node('section', '', section); guide.className = 'profile-question-guide';
        node('h4', enrichmentLabel(s.questions.field), guide);
        node('p', t('Questions are optional. Answer what you can.'), guide);
        for (const question of s.questions.items) textField(question.question, s.questions.answers[question.id] || '', guide, value => { s.questions.answers[question.id] = value; }, true, 'answer-'+question.id);
        button('Prepare my suggestion', guide, () => {
          const field=s.questions.field, current=enrichmentCurrent(field);
          requestEnrichment({ action: 'suggest', field, ...(enrichment.improvementValue(field,current.value)!==null?{intent:'improve'}:{}), answers: Object.entries(s.questions.answers).map(([id,answer]) => ({id,answer})) });
        });
        button('Complete later', guide, () => { s.questions = null; render(); }, 'close-questions');
      }
      if (s.pending === 'Preparing enrichment draft…' && (!s.builder || s.builder === 'discover')) {
        const progress = node('section', '', container); progress.className = 'profile-research-loading'; progress.setAttribute('role', 'status');
        node('h4', t('Research & prepare'), progress);
        node('p', t('Preparing your draft. Source totals are available when this request finishes.'), progress);
      }
      researchCoverage(container);
      if (s.enrichmentDiagnostics) {
        const d=s.enrichmentDiagnostics, details=node('details','',container);
        details.className='profile-enrichment-diagnostics';details.dataset.disclosure='enrichment-diagnostics';
        node('summary',t('Draft processing details'),details);
        if(d.requestId)node('p',t('Request ID')+': '+d.requestId,details);
        if(d.validationCategory)node('p',t('Failure category')+': '+d.validationCategory,details);
        if(d.stage)node('p',t('Processing stage')+': '+d.stage,details);
        for(const issue of d.fieldIssues||[])node('p',(issue.fieldKey?enrichmentLabel(issue.fieldKey)+': ':'')+t(diagnosticLabels[issue.category]||diagnosticLabels.invalid_value),details);
      }
      if (s.addedCount) node('p', t('{count} details added from the website.').replace('{count}', s.addedCount), container).setAttribute('role', 'status');
      if (s.autoKeys.length && !s.pending) button('Retry adding website details', container, () => { void session.retryAutomatic(); });
      const inlinePending = step && enrichment.sections[step[0]] && s.pending === 'Preparing enrichment draft…';
      const avatarSection = s.builder === 'brand_avatar' || !step && s.section === 6;
      const inlineAvatar = avatarSection && (s.pending === 'Generating Brand Avatar…' || s.message && s.message === s.personalityErrors.avatar);
      const feedback = node('p', inlinePending || inlineAvatar ? '' : t(s.pending || s.message), container); feedback.className = 'profile-feedback';
      if (!step) feedback.setAttribute('role', 'status');
      const actions = node('div', '', container); actions.className = 'profile-actions';
      if (!s.readOnly) {
        const save = button('Confirm and save Brand Profile', actions, () => { void session.save(); });
        if (step) save.classList.remove('fk-btn-primary');
        button(s.syncRequired || s.reconciliationWarning ? 'Reload saved Brand' : 'Reload latest Brand', actions, () => { void session.reload(); });
      }
      if (!s.readOnly && s.dirty) button('Discard profile changes', actions, () => { session.discard(); render(); }, 'discard-profile-changes');
      const continueIn = s.builder === 'review' ? progression : actions;
      if (options.hasProject() || SECTIONS[s.section] === 'Review') button(options.hasProject() ? 'Save Brand Profile and continue' : s.builder === 'review' ? 'Continue to workspace' : 'Back', continueIn, async () => {
        if (options.hasProject() && !s.readOnly) {
          if (!await session.save()) return;
          // Optional unuploaded files/suggestions stay in the account's memory cache.
          s.deferred = true;
        }
        if (!session.current()) return;
        s.returning = true; render();
        try { await options.onContinue(); } finally { s.returning = false; if (session.current()) render(); }
      }).classList.toggle('fk-btn-primary', s.builder === 'review' || options.hasProject());
      if (options.hasSnapshot?.()) button('Campaign Brand Snapshot', actions, () => options.onSnapshot());
      button('Advanced options', actions, () => options.onAdvanced(session));
      [...container.querySelectorAll('details')].forEach((n, i) => {
        n.dataset.disclosure ||= n.className + ':' + (n.closest('[data-field]')?.dataset.field || n.querySelector('summary')?.textContent || i);
        if (expanded.has(n.dataset.disclosure) && n.dataset.keepOpen === undefined) n.open = expanded.get(n.dataset.disclosure);
        if (n.className === 'profile-nav-browser' && !s.builder && root.innerWidth > 768) n.open = true;
      });
      function updateJourney(current) {
        updateNavigation(current);
        updateReview?.(current);
        const chapter = current.chapters[step[0]];
        showJourneyState(chapterState, chapter.status);
        chapterCounts.textContent = chapterProgress(chapter);
        chapterCounts.hidden = !chapterCounts.textContent;
        for (const field of current.fields) {
          const badges = section.querySelector(`[data-builder-field="${field.key}"] .profile-builder-statuses`);
          if (!badges) continue;
          badges.replaceChildren();
          showJourneyState(node('span', '', badges), field.status, false);
          badges.firstChild.className = 'profile-builder-status';
          if (field.attention || field.draft) showJourneyState(node('span', '', badges), field.attention ? 'attention' : 'draft');
          if (field.unsaved) node('span', t('Unsaved changes'), badges);
        }
        const confirmed = current.fields.filter(field => field.confirmed).length;
        const status = [t(step[1]), current.total ? starterProgress(current) : '', t(JOURNEY_STATES[chapter.status][1]),
          confirmed === 1 ? t('1 field user-confirmed') : confirmed ? countLabel('{count} fields user-confirmed', confirmed) : '',
          t(s.pending || s.message)].filter(Boolean).join('. ');
        if (announcement.textContent !== status) announcement.textContent = status;
      }
      refreshJourney = step ? () => updateJourney(journeyState()) : () => {};
      if (step) updateJourney(model);
      else announcement.textContent = '';
      if (s.pending === 'Preparing enrichment draft…' && (!s.builder || s.builder === 'discover')) container.querySelector('.profile-research-loading')?.scrollIntoView({ block: 'nearest' });
      const restoreKey = focused || (!s.pending ? lastFocusKey : null);
      if (restoreKey) {
        const target = [...container.querySelectorAll('[data-profile-key]')].find(n => n.dataset.profileKey === restoreKey);
        const field = step && /^(?:suggest|questions|accept-enrichment|reject-enrichment|postpone-enrichment)-(.+)$/.exec(restoreKey)?.[1];
        if (s.questions && restoreKey.startsWith('questions-')) container.querySelector('.profile-question-guide textarea')?.focus();
        else if (target && !target.disabled) target.focus();
        else if (!s.pending) {
          const fallback = step ? field && container.querySelector('#profile-builder-field-'+field)
            : container.querySelector('.profile-proposal textarea');
          (fallback || title).focus();
        }
        if (!s.pending) lastFocusKey = null;
      } else if (focusedTitle) title.focus({ preventScroll: true });
    }
    function renderSafely() {
      try { render(); }
      catch {
        const feedback = container.querySelector('[data-profile-render-error]') || node('div', '', container);
        feedback.dataset.profileRenderError = '';
        feedback.className = 'profile-feedback';
        feedback.setAttribute('role', 'alert');
        feedback.textContent = t('The view could not be updated. Your inputs are retained.');
        announcement.textContent = '';
        container.prepend(feedback);
        if (!s.pending) button('Try showing the profile again', feedback, renderSafely);
      }
    }
    session.subscribe(renderSafely); renderSafely();
    if (options.startDiscovery) void session.discover({ domainUrl: options.startDiscovery });
    else if (s.creationPhase !== null) {
      void session.loadDiscovery();
      if (doc.activeElement?.id === 'brand-workspace-detail-title') {
        container.querySelector('.creation-form input,.creation-form textarea,[data-section-title]')?.focus({ preventScroll: true });
      }
    }
    return { ...session, render: renderSafely, invalidate() { learnings?.invalidate(); session.invalidate(); options.onBusy?.(false); } };
  }
  function leaveDialog({ document: doc = root.document, language, save, proceed }) {
    const existing = doc.getElementById('brand-leave-dialog');
    if (existing) { existing.querySelector('[data-keep-editing]')?.focus(); return; }
    const t = key => root.FunklixLanguage.t(key, language());
    const origin = doc.activeElement, dialog = doc.createElement('dialog');
    dialog.id = 'brand-leave-dialog'; dialog.className = 'brand-leave-dialog';
    dialog.setAttribute('aria-labelledby', 'brand-leave-title');
    const title = doc.createElement('h2'); title.id = 'brand-leave-title'; title.textContent = t('Save changes before leaving?');
    const status = doc.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const actions = doc.createElement('div'); actions.className = 'brand-leave-actions';
    const primary = doc.createElement('button'), keep = doc.createElement('button'), discard = doc.createElement('button');
    primary.type = keep.type = discard.type = 'button';
    primary.className = 'fk-btn fk-btn-primary'; primary.textContent = t('Save and continue');
    keep.className = 'fk-btn fk-btn-secondary'; keep.textContent = t('Keep editing'); keep.dataset.keepEditing = 'true';
    discard.className = 'fk-btn fk-btn-ghost brand-leave-discard'; discard.textContent = t('Discard changes');
    actions.append(primary, keep, discard); dialog.append(title, status, actions); doc.body.append(dialog);
    let pending = false;
    const close = restore => { dialog.close(); dialog.remove(); if (restore && origin?.isConnected) origin.focus(); };
    keep.addEventListener('click', () => { if (!pending) close(true); });
    discard.addEventListener('click', () => { if (!pending) { close(false); proceed('discard'); } });
    primary.addEventListener('click', async () => {
      if (pending) return;
      pending = true; primary.disabled = discard.disabled = keep.disabled = true;
      try { if (await save()) { close(false); proceed('save'); return; } }
      catch { /* preserve the profile and show bounded feedback */ }
      status.textContent = t('The save was not confirmed. Your inputs are retained. Retry safely.');
      pending = false; primary.disabled = discard.disabled = keep.disabled = false; keep.focus();
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); if (!pending) close(true); });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const buttons = [primary, keep, discard].filter(button => !button.disabled);
      const next = event.shiftKey && doc.activeElement === buttons[0] ? buttons.at(-1) : !event.shiftKey && doc.activeElement === buttons.at(-1) ? buttons[0] : null;
      if (next) { event.preventDefault(); next.focus(); }
    });
    dialog.showModal(); keep.focus();
  }
  return Object.freeze({ SECTIONS, FIELDS, readiness, confirmedValue, acceptedAvatar, avatarErrorMessage, avatarErrorReference, validGeneratedAvatarUrl, resolveEntry, meaningful, website, filteredSuggestions, validCandidate, createSession, mount, leaveDialog });
}));

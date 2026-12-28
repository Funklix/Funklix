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
  const SECTIONS = ['Overview', 'Brand DNA', 'Audience', 'Voice & Messaging', 'Offers & Proof', 'Brand Assets', 'Brand Avatar', 'Brand Learnings', 'Team and permissions', 'Campaign Sync', 'Review', 'Foundation'];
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
  const FOUNDATION = SECTIONS.indexOf('Foundation');
  const PROFILE_TOPICS = [0, FOUNDATION, 2, 4, 3, 5, 1, 6, 7, 8, 9, 10];
  const PROFILE_CHAPTERS = { [FOUNDATION]: 'brand_foundation', 2: 'audience_offers', 3: 'voice_messaging', 5: 'brand_identity' };
  const PROFILE_LABELS = { 2: 'Audience & Positioning', 5: 'Brand Identity & Assets' };
  const PROFILE_DESTINATIONS = { discover: FOUNDATION, brand_foundation: FOUNDATION, audience_offers: 2,
    voice_messaging: 3, brand_identity: 5, brand_dna: 1, brand_avatar: 6, review: 10 };
  function profileSection(value) {
    return SECTIONS.includes(value) ? value : Object.hasOwn(PROFILE_DESTINATIONS, value) ? SECTIONS[PROFILE_DESTINATIONS[value]] : null;
  }
  const CREATION_PHASES = ['Meet your brand', 'Get to know your brand', 'Discover its DNA', 'Bring it to life', 'Create together'];
  const CREATION_INSIGHTS = [['brandCore', 'What you do'], ['valueProposition', 'The value you create'], ['personas', 'Who you serve']];
  const CREATION_TOPICS = [
    ['purpose', 'Purpose and direction', ['mission', 'vision']],
    ['voice_messaging', 'Voice & Messaging', ['toneOfVoice', 'messagingPillars']],
    ['values', 'Values and principles', ['values']]
  ];
  const savedWebsite = brand => brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || '';
  function creationStart(brand) {
    const core = brand.brand_core || {};
    if (acceptedAvatar(brand)) return 4;
    if (avatarCanGenerate(core.brandDNA)) return 3;
    const moduleContent = Array.isArray(core.customTiles) ? core.customTiles.map(tile => tile?.content) : [];
    return meaningful([core.brandCore, core.valueProposition, core.personas,
      core.toneOfVoice, core.messagingPillars, core.mission, core.vision, core.values, core.offers, moduleContent]) ? 1 : 0;
  }
  function creationEntry(brand, resumePhase) {
    const savedPhase = creationStart(brand);
    const phase = CREATION_PHASES[resumePhase] ? resumePhase : savedPhase;
    const canEdit = brand.access?.canEditCanonicalBrand === true && ['owner', 'admin', 'editor'].includes(brand.access.role);
    return {
      phase,
      status: savedPhase === 4 ? 'Brand DNA and Avatar approved' : CREATION_PHASES[phase],
      action: !canEdit ? 'View Brand Creation' : savedPhase === 4 ? 'Explore your brand'
        : resumePhase != null || savedPhase > 0 || savedWebsite(brand) ? 'Continue Brand Creation' : 'Start Brand Creation'
    };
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
  function validGeneratedAvatarUrl(value) {
    if (typeof value !== 'string' || !/^https:\/\/[^/\\]/.test(value) || /[\s\\]/.test(value)) return false;
    try {
      const url = new URL(value);
      return !!url.hostname && !url.username && !url.password;
    } catch { return false; }
  }
  function hasAvatarImage(avatar) {
    const url = avatar?.imageUrl;
    return validGeneratedAvatarUrl(url) || typeof url === 'string' && /^\/(?!\/)/.test(url) && !/[\s\\]/.test(url);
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
    return SECTIONS.slice(0, FOUNDATION).filter(section => section !== 'Brand Learnings').map((section, index) => {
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
    let brainDraft = null, enrichmentController = null, consistencyController = null, discoveryLoad = null, avatarController = null;
    const enrichmentTiles = new WeakMap();
    const initialStep = BUILDER.find(([id]) => id === options.initialBuilder);
    const state = {
      brand: options.brand, name: options.brand.name, core: clone(options.brand.brand_core),
      website: options.website || options.brand.brand_core?.brandAssets?.domain || options.brand.brand_core?.website || '',
      builder: initialStep?.[0] || null, editField: null,
      discovery: clone(options.pendingData?.discovery || null),
      creationPhase: options.creationJourney ? options.pendingData?.creationPhase ?? creationStart(options.brand) : null,
      creationResume: options.pendingData?.creationPhase ?? null,
      creationManual: options.creationManual === true || options.pendingData?.creationManual === true,
      creationName: options.pendingData?.creationName ?? '',
      creationRescan: false, discoveryError: '', discovering: false,
      discoveryDraft: options.pendingData?.discoveryDraft === true, revisionConflict: false,
      research: clone(options.pendingData?.research || null), researchEntry: options.pendingData?.creationInput ? clone(options.pendingData.creationInput) : { domain: options.website || options.brand.brand_core?.brandAssets?.domain || options.brand.brand_core?.website || '', description: '', founderUrl: '' }, questions: null, questionByField: clone(options.pendingData?.questionByField || {}), laterFields: clone(options.pendingData?.laterFields || {}),
      enrichment: clone(options.pendingData?.enrichment || null), enrichmentEdits: clone(options.pendingData?.enrichmentEdits || {}), enrichmentEditErrors: clone(options.pendingData?.enrichmentEditErrors || {}), founderDraft: null, founderDraftBase: null, section: initialStep?.[3] ?? Math.max(0, SECTIONS.indexOf(profileSection(options.initialSection))), message: '', analysis: 'Not analyzed', logo: options.brand.logo_url ? 'Logo saved' : 'No logo yet. Initials are shown.',
      consistency: null,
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
    function rebaseCore(previous, local, confirmed) {
      const rebased = rebaseDraft(previous, local, confirmed);
      const kit = root.FunklixBrandKitContract;
      if (kit && !Object.hasOwn(previous, kit.KEY) && Object.hasOwn(local, kit.KEY) && Object.hasOwn(confirmed, kit.KEY)) {
        // The first local edit materializes empty collections for the other sections.
        // Compare those defaults to the same empty baseline before rebasing.
        rebased[kit.KEY] = rebaseDraft(kit.empty(), local[kit.KEY], confirmed[kit.KEY]);
      }
      return rebased;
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
      if (code === 'INVALID_BRAND_KIT') return 'Check the Brand Kit fields. Colors need a valid HEX value.';
      if (code === 'BRAND_KIT_MEDIA_UNAVAILABLE') return 'A draft reference image expired or is unavailable. Remove it and upload it again.';
      if (code === 'BRAND_KIT_MEDIA_LIMIT') return 'This Brand has reached its reference image storage limit.';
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
        catch (error) {
          if (current()) {
            if (error.code === 'REVIEW_CANCELLED') state.message = 'Review canceled. Your drafts are retained.';
            else if (error.code === 'INVALID_REVIEW_PREVIEW') {
              state.revisionConflict = true;
              state.message = 'The Brand review could not be verified. Your drafts are retained. Reload the latest Brand before retrying.';
            }
            else {
              if (kind === 'Analyzing website…') state.analysis = 'Analysis failed';
              state.message = kind === 'Analyzing website…' ? 'Website analysis failed. Retry or continue manually.' : kind === 'Preparing enrichment draft…' ? 'Suggestions could not be prepared. Try again or continue editing.' : kind === 'Preparing Founder Story…' ? 'Founder Story could not be prepared. Your inputs are retained.' : kind === 'Uploading logo…' ? 'Logo upload failed. Your file is retained. Retry the upload.' : 'The save was not confirmed. Your inputs are retained. Retry safely.';
            }
            if (field) state.enrichmentFeedback[field] = state.message;
          }
          return false;
        }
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
      const canWrite = () => current() && !state.readOnly;
      const result = await writes.submit({ fetchImpl, brandId: previous.id, command, pending: pendingWrite, current: canWrite,
        discoveryId: !review?.consistency && (atomicEvidence || review?.identity) && state.discovery?.revision === previous.revision && !state.discovery.stale ? state.discovery.id : null,
        requireReview: !!review?.consistency || !!review?.personality || !!review?.section || !!review?.identity || atomicEvidence && state.creationPhase !== null,
        confirmReview: (review?.identity || review?.decisions) && options.confirmEnrichmentReview
          ? (_, preview, submitted) => options.confirmEnrichmentReview(preview, { ...review, previous, command: submitted })
          : options.confirmReview || (options.reviewWrite && ((_, preview, submitted) =>
            options.reviewWrite({ preview, review, previous, command: submitted, current: canWrite }))) });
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
            state.core = rebaseCore(prior, local, fresh);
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
        if (!record.domain) {
          state.creationManual = true;
          if (state.creationPhase === 0 && state.creationResume === null) state.creationPhase = 1;
        }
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
            if (state.builder) state.builder = next?.[0] || 'brand_foundation';
            state.section = PROFILE_DESTINATIONS[next?.[0]] ?? FOUNDATION;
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
    function createEnrichmentTile(type, draft = state.enrichment) {
      let tiles=enrichmentTiles.get(draft);
      if(!tiles){tiles=new Map();enrichmentTiles.set(draft,tiles);}
      if(!tiles.has(type))tiles.set(type,options.createTile?.(type));
      const tile=tiles.get(type);return tile?clone(tile):undefined;
    }
    function enrichmentPlan(section) {
      return enrichment.plan(state.brand.brand_core,state.enrichment,{revision:state.brand.revision,
        authorized:current()&&!state.readOnly&&state.brand.access?.canEditCanonicalBrand===true&&['owner','admin','editor'].includes(state.brand.access?.role),
        dirty:contentDirty(),edits:state.enrichmentEdits,errors:state.enrichmentEditErrors,createTile:createEnrichmentTile,targetFields:enrichment.sections[section]});
    }
    const consistencyPending = 'Reviewing brand consistency…';
    const consistencyFailure = 'Brand consistency could not be reviewed. Try again when ready.';
    function consistencyBase() {
      const { id, revision, brand_core } = state.brand;
      return stable([id, captured.workspaceId, revision, brand_core]);
    }
    function consistencyIsCurrent() {
      return !!state.consistency && current() && !state.revisionConflict && state.consistency.base === consistencyBase();
    }
    function reviewConsistency() {
      return run(consistencyPending, async () => {
        if (state.brand.brand_core.brandDNA?.userApproved !== true || contentDirty() || state.revisionConflict) {
          state.message = state.revisionConflict ? REVISION_CONFLICT : 'Save your Brand Profile and approve Brand DNA before reviewing consistency.';
          return false;
        }
        const base = consistencyBase();
        const { id: brandId, revision } = state.brand;
        const { workspaceId } = captured;
        const language = options.language?.() || 'en';
        const controller = new AbortController();
        consistencyController = controller;
        let result;
        try {
          result = await jsonRequest('/api/enrich-brand-profile', 'POST', {
            action: 'draft', intent: enrichment.consistencyIntent, brandId, workspaceId, revision, language
          }, controller.signal);
        } catch { /* Present a localized failure below if the review is still current. */ }
        finally { consistencyController = null; }
        if (!current() || state.readOnly) return false;
        if (controller.signal.aborted) { state.message = 'Consistency review canceled.'; return false; }
        if (!result?.response.ok) {
          state.message = result ? errorText(result.response, consistencyFailure, result.payload) : consistencyFailure;
          return false;
        }
        const draft = result.payload;
        const valid = base === consistencyBase() && draft?.version === enrichment.VERSION && draft.intent === enrichment.consistencyIntent
          && draft.brandId === brandId && draft.workspaceId === workspaceId && draft.revision === revision && draft.language === language
          && draft.origin === 'approved_brand_dna' && /^[a-f0-9]{64}$/.test(draft.dnaFingerprint || '') && /^[a-f0-9]{64}$/.test(draft.originId || '')
          && object(draft.fields) && Object.keys(draft.fields).length === enrichment.consistencyFields.length
          && enrichment.consistencyFields.every(key => {
            const field = draft.fields[key];
            if (!field || field.dnaFingerprint !== draft.dnaFingerprint || !enrichment.consistencyKinds.includes(field.finding)
              || typeof field.explanation !== 'string' || typeof field.limitation !== 'string'
              || !writes.equal(field.originalValue, enrichmentValue(key))
              || !Array.isArray(field.evidence) || !field.evidence.every(evidence => evidence && typeof evidence.excerpt === 'string'
                && ['approved_brand_dna', 'authorized_canonical_brand'].includes(evidence.origin) && !evidence.url)) return false;
            try {
              return field.originId === draft.originId && (['potential_tension', 'opportunity'].includes(field.finding)
                ? enrichment.isSuggestion(field) && enrichment.valid(key, field.value) : field.value === null && !enrichment.isSuggestion(field));
            } catch { return false; }
          });
        if (!valid) { state.message = consistencyFailure; return false; }
        state.consistency = { base, enrichment: draft, enrichmentEdits: {}, enrichmentEditErrors: {},
          decisions: {}, savedValues: {}, selection: new Set() };
        state.message = 'Your brand, in sync 🧬';
        return true;
      });
    }
    function enrichmentValue(key) {
      try { return enrichment.target(state.brand.brand_core, key) ?? null; } catch { return null; }
    }
    function consistencyPlan() {
      const review = state.consistency;
      return enrichment.plan(state.brand.brand_core, review.enrichment,{
        revision: state.brand.revision, authorized: !state.readOnly && consistencyIsCurrent(),
        dirty: contentDirty(), edits: review.enrichmentEdits, errors: review.enrichmentEditErrors,
        createTile: type => createEnrichmentTile(type, review.enrichment),
        targetFields: enrichment.consistencyFields.filter(key => !review.decisions[key] && enrichment.isSuggestion(review.enrichment.fields[key]))
      });
    }
    function decideConsistency(key, decision) {
      if (!consistencyIsCurrent() || state.readOnly || state.pending) return;
      const review = state.consistency;
      if (!enrichment.isSuggestion(review.enrichment.fields[key])) return;
      if (decision) review.decisions[key] = decision;
      else delete review.decisions[key];
      review.selection.delete(key);
      changed();
    }
    function saveConsistency(keys) {
      if (!consistencyIsCurrent()) return Promise.resolve(false);
      const plan = consistencyPlan();
      const eligible = keys.filter(key => plan.accepted.includes(key));
      const excluded = plan.excluded.filter(({ key }) => keys.includes(key));
      if (!eligible.length) return Promise.resolve(false);
      return saveEnrichment(eligible.map(key => ({ key, decision: 'accepted' })), undefined, { plan, excluded });
    }
    function decideEnrichment(key, decision) { return saveEnrichment([{key,decision}]); }
    function acceptAllEnrichment() { return saveEnrichment(null); }
    function acceptSectionEnrichment(section) {
      const activeTopic = state.builder || PROFILE_CHAPTERS[state.section];
      if (state.creationPhase !== null || activeTopic !== section || !Object.hasOwn(enrichment.sections, section)) return Promise.resolve(false);
      return saveEnrichment(null, section);
    }
    function clearEnrichment() {
      state.enrichmentFeedback = {};
      state.enrichment = null;
      state.enrichmentEdits = {};
      state.enrichmentEditErrors = {};
      state.questions = null;
    }
    function saveEnrichment(decisions, section, consistency) {
      return run('Saving enrichment decision…', async () => {
        const review = consistency ? state.consistency : state;
        const draft = review.enrichment;
        if (consistency && !consistencyIsCurrent()) { state.message = 'This proposal is stale. Reload and generate again.'; return false; }
        if (!draft || draft.revision !== state.brand.revision) { state.message = 'This proposal is stale. Reload and generate again.'; return false; }
        if (contentDirty()) { state.message = 'Save your profile edits before deciding on suggestions.'; return false; }
        const previous = state.brand, plan=consistency?.plan || enrichmentPlan(section);
        let core=previous.brand_core;
        const selected=decisions || plan.accepted.map(key=>({key,decision:'accepted'}));
        if (!selected.length) { state.message='No eligible suggestions. Review the items needing attention.'; return false; }
        if (!decisions) core=plan.core;
        for (const {key,decision} of decisions || []) {
          if (decision==='accepted'&&!plan.accepted.includes(key)) { state.message=plan.excluded.find(item=>item.key===key)?.reason || 'Enter a valid suggested value.'; return false; }
          const value=Object.hasOwn(review.enrichmentEdits || {},key)?review.enrichmentEdits[key]:draft.fields[key]?.value;
          core=enrichment.adopt(core,draft,key,decision,value,type => createEnrichmentTile(type,draft));
        }
        let result;
        try {
          result = await canonicalMutation(previous,{name:previous.name,brand_core:core},'profile_edit',true,
            {section,consistency:!!consistency,keys:selected.map(item=>item.key),decisions:selected,
              excluded:consistency ? consistency.excluded : section ? plan.excluded : plan.excluded.filter(({key})=>enrichment.isReviewItem(draft.fields[key]))});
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
        if (consistency) {
          for (const {key} of selected) {
            review.decisions[key] = 'accepted';
            review.savedValues[key] = enrichmentValue(key);
          }
          review.selection.clear();
          try { await onSave(confirmed); } catch { state.reconciliationWarning=true; }
          state.message='Brand Profile saved';return true;
        }
        // Only this confirmed own mutation can carry the remaining enrichment proposals forward.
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
      state.section = FOUNDATION;
      state.editField = 'valueProposition';
      changed();
      return true;
    }
    function save(acceptance = null, kitOnly = false) {
      return run(kitOnly ? 'Saving Brand Kit…' : 'Saving Brand Profile…', async () => {
        if (!kitOnly && brainDraft && (state.brand.revision !== brainDraft.revision
          || !writes.equal(Object.hasOwn(state.brand.brand_core, 'valueProposition')
            ? { exists: true, value: state.brand.brand_core.valueProposition } : { exists: false }, brainDraft.expected)
          || !await brainDraft.revalidate())) {
          state.message = options.language?.() === 'de'
            ? 'Der Vorschlag ist veraltet. Kehre zum Gespräch zurück und vergleiche erneut. Deine Eingaben bleiben erhalten.'
            : 'This proposal is stale. Return to the conversation and compare again. Your inputs are retained.';
          return false;
        }
        const name = kitOnly || brainDraft && state.name === state.brand.name ? state.brand.name : state.name.trim();
        if (!name.trim() || name.length > 160) { state.message = 'Enter a Brand name between 1 and 160 characters.'; return false; }
        let domain = kitOnly ? normalizedWebsite(savedWebsite(state.brand)) : '';
        if (!kitOnly && state.website.trim()) { try { domain = website(state.website); } catch { state.message = 'Enter a valid public HTTPS website.'; return false; } }
        const submitted = draftSignature();
        const kit = root.FunklixBrandKitContract;
        const core = clone(kitOnly ? state.brand.brand_core : state.core);
        if (kitOnly) core[kit.KEY] = clone(state.core[kit.KEY]);
        const savedKit = kitOnly && state.kitRecommendation
          && root.FunklixBrandKitRecommendation.coreKit(state.brand.brand_core);
        const recommendationSave = savedKit && Object.keys(state.kitRecommendation.base)
          .some(section => !writes.equal(core[kit.KEY][section], savedKit[section]));
        if (recommendationSave) core[kit.KEY].references = clone(savedKit.references);
        if (!acceptance && state.kitRecommendation && root.FunklixBrandKitRecommendation.conflicts(state.kitRecommendation,
          state.brand, core[kit.KEY], writes.equal).length) {
          state.message = 'Recommendation needs a fresh review';
          return false;
        }
        if (acceptance && kit) {
          if (Object.hasOwn(state.brand.brand_core, kit.KEY)) core[kit.KEY] = clone(state.brand.brand_core[kit.KEY]);
          else delete core[kit.KEY];
        }
        if (kit && Object.hasOwn(core, kit.KEY) && !writes.equal(core[kit.KEY], state.brand.brand_core[kit.KEY])) {
          const value = core[kit.KEY];
          if (Array.isArray(value?.palette)) for (const color of value.palette) {
            if (object(color)) color.hex = kit.hex(color.hex) || color.hex;
          }
          if (!kit.valid(value)) { state.message = 'Check the Brand Kit fields. Colors need a valid HEX value.'; return false; }
        }
        if (acceptance) core.brandDNA = acceptance.dna;
        const unchangedBrainWebsite = brainDraft && normalizedWebsite(state.website)
          === normalizedWebsite(state.brand.brand_core?.brandAssets?.domain || state.brand.brand_core?.website || '');
        if (!kitOnly && !unchangedBrainWebsite && (object(core.brandAssets) || domain)) core.brandAssets = { ...(object(core.brandAssets) ? core.brandAssets : {}), domain };
        const websiteChanged = !kitOnly && normalizedWebsite(state.website) !== normalizedWebsite(state.brand.brand_core?.brandAssets?.domain || state.brand.brand_core?.website || '');
        if (websiteChanged && !domain && typeof core.website === 'string') core.website = '';
        const revision = state.brand.revision;
        // UI defaults are presentation; unchanged defaults never become write intent.
        const editableBaseline = editableCore(state.brand.brand_core);
        for (const key of Object.keys(core)) if (!Object.hasOwn(state.brand.brand_core, key) && writes.equal(core[key], editableBaseline[key])) delete core[key];
        const operation = acceptance?.operation || 'profile_edit';
        const command = writes.command(state.brand, { name, brand_core: core }, captured.workspaceId, operation);
        const expectedCore = writes.apply(state.brand, command).brand_core;
        const review = acceptance && { personality: acceptance.kind, draft: acceptance.draft };
        const result = await canonicalMutation(state.brand, { name, brand_core: core }, operation, false, review);
        if (!result) return false;
        if (!result.response.ok) { state.message = errorText(result.response, 'The save was not confirmed. Your inputs are retained. Retry safely.', result.payload); return false; }
        if (!validateBrand(result.payload, state.brand.id)) { state.message = 'The save response could not be verified. Your inputs are retained.'; return false; }
        const brand = await verifyBrand();
        if (!brand || !validateBrand(brand, state.brand.id) || brand.revision !== revision + (command.changes.length ? 1 : 0) || brand.name !== name
          || !writes.equal(brand.brand_core, expectedCore) || brand.logo_revision !== state.brand.logo_revision || brand.logo_url !== state.brand.logo_url) {
          // Retain the last confirmed baseline until reload verifies the current revision.
          state.syncRequired = true;
          state.message = 'Brand Profile saved on the server. Reload saved Brand to synchronize. Your inputs are retained.';
          return false;
        }
        if (!acceptance && state.kitRecommendation && (kitOnly || !writes.equal(core[kit.KEY], state.brand.brand_core[kit.KEY]))) {
          state.kitRecommendation = null;
        }
        state.brand = brand;
        if (!kitOnly) brainDraft = null;
        let referenceEditsRetained = false;
        if (kitOnly || acceptance && kit) {
          const fresh = editableCore(brand.brand_core);
          if (kitOnly) {
            const references = state.core[kit.KEY].references;
            state.core[kit.KEY] = fresh[kit.KEY];
            if (recommendationSave && !writes.equal(references, fresh[kit.KEY].references)) {
              state.core[kit.KEY].references = references;
              referenceEditsRetained = true;
            }
          } else {
            const localKit = state.core[kit.KEY];
            state.core = fresh;
            if (localKit !== undefined) state.core[kit.KEY] = localKit;
            state.name = brand.name; state.website = domain;
          }
        } else if (draftSignature() === submitted) {
          state.name = brand.name; state.core = editableCore(brand.brand_core); state.website = domain;
        }
        baseline = stable({ name: brand.name.trim(), website: domain, core: editableCore(brand.brand_core) });
        state.dirty = contentDirty();
        state.message = referenceEditsRetained ? 'Colors and fonts saved. Your reference edits are still in the draft.'
          : kitOnly ? 'Brand Kit saved' : state.dirty ? 'Brand Profile saved. Your newer edits are retained.' : 'Brand Profile saved';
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
        const canWrite = () => current() && !state.readOnly;
        const result = await writes.submitLogo({fetchImpl,brandId:state.brand.id,input,current:canWrite,discoveryId,
          confirmReview: options.confirmReview || (options.reviewWrite && ((_, preview, logoInput) =>
            options.reviewWrite({ preview, logoInput, previous: state.brand, current: canWrite })))});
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
        const previous = state.brand;
        const kit = root.FunklixBrandKitContract;
        if (kit && (Object.hasOwn(previous.brand_core, kit.KEY) || Object.hasOwn(brand.brand_core, kit.KEY))
          && !kit.valid(brand.brand_core[kit.KEY])) {
          state.message = 'The saved Brand Kit could not be verified. Your inputs are retained.';
          return false;
        }
        // Refresh untouched fields; preserve only genuine local edits against the latest baseline.
        state.core = rebaseCore(editableCore(previous.brand_core), state.core, editableCore(brand.brand_core));
        if (state.name.trim() === previous.name.trim()) state.name = brand.name;
        if (normalizedWebsite(state.website) === normalizedWebsite(previous.brand_core?.brandAssets?.domain || previous.brand_core?.website)) state.website = brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || '';
        for (const [key, value] of Object.entries(state.proposals)) if (stable(proposalValue(brand.brand_core, key, value)) === stable(brand.brand_core[key])) keepResolved(key);
        pendingWrite.command = null; pendingWrite.token = null;
        // A revision can advance without changing the generation inputs, for example after a rename.
        // A retained draft still goes through a new preview against the freshly read revision.
        if (state.avatarDraftRevision === previous.revision && writes.equal(brand.brand_core, previous.brand_core)) {
          state.avatarDraftRevision = brand.revision;
        }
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
      if (kind === 'avatar' && (!avatarCanGenerate(canonical) || !validGeneratedAvatarUrl(draft.imageUrl))) return false;
      // Keep approval data out of the manual edit buffer until authoritative readback.
      const dna = kind === 'dna' ? { ...previous, ...draft, userApproved: true }
        : { ...previous, avatar: { ...canonical?.avatar, ...draft, userApproved: true } };
      if (kind === 'dna') {
        if (canonical?.avatar) dna.avatar = canonical.avatar;
        else delete dna.avatar;
      }
      if (kind === 'avatar') state.avatarErrorReference = '';
      const saved = await save({ operation: `accept_${kind}`, dna, kind, draft });
      state.personalityErrors[kind] = saved || state.message === 'Review canceled. Your drafts are retained.' ? '' : state.message;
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
      state.kitRecommendation = null;
      state.name = state.brand.name; state.core = editableCore(state.brand.brand_core); state.website = state.core.brandAssets?.domain || state.core.website || '';
      baseline = draftSignature(); clearEnrichment(); state.consistency = null; state.questionByField = {}; state.founderDraft = null; state.founderDraftBase = null; state.dirty = false; state.file = null; state.fileData = null; state.candidate = null; state.proposals = {}; state.dnaDraft = null; state.avatarDraft = null; state.avatarDirection = ''; state.dnaPreflight = null;
    }
    function refreshContext() {
      const live = getContext();
      if (!alive || flight || live.account !== captured.account || live.brandId !== captured.brandId || live.workspaceId !== captured.workspaceId || live.authorized !== true) return false;
      captured.generation = live.generation;
      return true;
    }
    return { state, current, discover, loadDiscovery, cancelDiscovery, changeDiscovery, approveIdentity, belongsToAccount(account) { return account === captured.account; }, refreshContext, founderTile, stageFounderNarrative, generateFounder, acceptFounder, analyze, enrichProfile, editEnrichment, decideEnrichment, enrichmentPlan, acceptAllEnrichment, acceptSectionEnrichment, clearEnrichment, save: () => save(), saveKit: () => save(null, true), upload, removeLogo, useLogo, chooseFile, applyProposal, keepProposal, retryAutomatic, reload,
      reviewConsistency, consistencyPlan, consistencyIsCurrent, decideConsistency, saveConsistency,
      cancelConsistency() { consistencyController?.abort(); },
      discard, stageValueProposition, requestDna, generateDna, acceptDna: () => acceptPersonality('dna'),
      generateAvatar, acceptAvatar: () => acceptPersonality('avatar'), contentDirty,
      subscribe(fn) { notify = fn; }, invalidate() { alive = false; avatarController?.abort(); discoveryLoad?.abort(); enrichmentController?.abort(); consistencyController?.abort(); state.consistency = null; state.discovery = null; brainDraft = null; state.questions = null; state.questionByField = {}; state.founderDraft = null; state.founderDraftBase = null; state.researchEntry = { domain: '', description: '', founderUrl: '' }; state.enrichment = null; state.enrichmentEdits = {}; state.file = null; state.fileData = null; state.candidate = null; state.proposals = {}; state.dnaDraft = null; state.avatarDraft = null; state.avatarDirection = ''; state.core = {}; state.website = ''; state.name = ''; },
      dirty() { return contentDirty(); }, busy() { return !!state.pending; } };
  }

  // Only product fields have display labels. Unknown values and storage metadata
  // are classified without putting their keys or payloads into the document.
  const REVIEW_LABELS = Object.freeze({
    ...Object.fromEntries(Object.entries(FIELDS).map(([key, [, label]]) => [key, label])),
    ...DNA_FIELDS,
    name: 'Name', website: 'Website', domain: 'Website', brandName: 'Name',
    brandDNA: 'Brand DNA', avatar: 'Brand Avatar', userApproved: 'Approval status',
    imageUrl: 'Image', logo: 'Brand logo', logoAsset: 'Brand logo', logoUrl: 'Brand logo',
    status: 'Status', customTiles: 'Knowledge modules', title: 'Title', content: 'Content',
    moduleData: 'Module details', founderStory: 'Founder Story',
    mission: 'Mission', vision: 'Vision', values: 'Values', offers: 'Offers', proof: 'Proof',
    visualBrandKit: 'Brand Kit', palette: 'Brand colors', fonts: 'Typography', hex: 'HEX color',
    label: 'Color label', role: 'Role', weight: 'Weight', type: 'Reference link type',
    url: 'Public HTTPS link', category: 'What do you like about this?', notes: 'Creative direction notes',
    colors: 'Colors', typography: 'Typography', references: 'References',
    note: 'Description', description: 'Description', benefit: 'Benefit',
    good: 'Good example', avoid: 'Avoid', dos: 'Do', donts: 'Avoid',
    toneSignals: 'Tone signals', missionSignals: 'Mission signals', audienceSignals: 'Audience signals',
    messagingSignals: 'Messaging signals', visualSignals: 'Visual signals', signals: 'Brand signals',
    archetype: 'Archetype', why: 'Reasoning', strategy: 'Strategy',
    alternatives: 'Alternative archetypes', primaryConfidence: 'Primary archetype confidence',
    secondaryConfidence: 'Secondary archetype confidence', communications: 'Communication recommendations',
    communicationRecommendations: 'Communication recommendations', recommendations: 'Recommendations'
  });
  const REVIEW_PRIVATE_KEY = /(?:prompt|secret|token|password|credential|api.?key|provider|object.?path|sha256|authorization|cookie)/i;
  const REVIEW_IMAGE_KEYS = ['imageUrl', 'logo', 'logoAsset', 'logoUrl'];
  const REVIEW_META_KEYS = ['source', 'id', 'revision', 'createdAt', 'generatedAt', 'updatedAt', 'acceptedAt', 'moduleType'];

  function reviewDialog({ document: doc = root.document, language, preview, command, logoInput, previous, current, review }) {
    if (!current()) return Promise.resolve(false);
    const t = key => root.FunklixLanguage.t(key, language());
    const node = (tag, text, parent) => {
      const element = doc.createElement(tag);
      if (text) element.textContent = text;
      if (parent) parent.append(element);
      return element;
    };
    const after = command && writes.apply(previous, { ...command, changes: preview.changes });
    const operation = command?.operation;
    const isAvatar = operation === 'accept_avatar';
    const isDna = operation === 'accept_dna';
    const oldAvatar = previous.brand_core?.brandDNA?.avatar;
    const newAvatar = after?.brand_core.brandDNA?.avatar;
    const replacingAvatar = isAvatar && oldAvatar?.userApproved === true;
    const replacingDna = isDna && previous.brand_core?.brandDNA?.userApproved === true;
    const removeLogo = logoInput?.action === 'remove';
    const oldLogoExists = logoInput && preview.changes[0].expected.exists;

    if ((isAvatar && (review?.personality !== 'avatar' || !validGeneratedAvatarUrl(newAvatar?.imageUrl)
      || newAvatar.imageUrl !== review.draft?.imageUrl || newAvatar.userApproved !== true))
      || (logoInput && oldLogoExists !== !!previous.logo_url)) {
      throw Object.assign(new Error('INVALID_REVIEW_PREVIEW'), { code: 'INVALID_REVIEW_PREVIEW' });
    }
    const heading = isAvatar ? (replacingAvatar ? 'Replace your Brand Avatar?' : 'Approve your Brand Avatar?')
      : isDna ? (replacingDna ? 'Replace your Brand DNA?' : 'Approve your Brand DNA?')
      : logoInput ? (removeLogo ? 'Remove this Brand logo?' : 'Replace your Brand logo?')
      : operation === 'initialize' ? 'Review Brand Profile initialization'
      : 'Review Brand Profile changes';
    const confirmLabel = isAvatar ? 'Approve new Avatar' : isDna ? 'Approve Brand DNA'
      : logoInput ? (removeLogo ? 'Remove logo' : 'Replace logo') : 'Confirm changes';
    let description = 'Review the saved values and what will change for this Brand.';
    if (isAvatar) description = replacingAvatar
      ? 'Your new Avatar is ready. Review the change before making it the official face of your brand.'
      : 'Review your new Avatar before making it the official face of your brand.';
    else if (isDna) description = 'Review the personality and guidance that will be saved as your approved Brand DNA.';
    else if (logoInput) description = removeLogo ? 'Your Brand will show its initials when the logo is removed.'
      : 'The selected image will become the official logo for this Brand.';
    else if (review?.identity) description = review.identity === 'name' ? 'Confirm this brand name' : 'Confirm this website';
    else if (review?.decisions) description = review.decisions.every(item => item.decision === 'accepted')
      ? (review.keys.length === 1 ? '1 suggestion will be saved' : '{count} suggestions will be saved')
      : 'Your review decision will be saved.';

    const focus = doc.activeElement;
    const dialog = node('dialog', '', doc.body);
    dialog.className = 'brand-suggestion-dialog';
    const title = node('h2', t(heading), dialog);
    title.id = 'brand-suggestion-review-title';
    const intro = node('p', t(description).replace('{count}', review?.keys?.length), dialog);
    intro.id = 'brand-suggestion-review-description';
    dialog.setAttribute('aria-labelledby', title.id);
    dialog.setAttribute('aria-describedby', intro.id);
    const changes = node('div', '', dialog);
    changes.className = 'profile-confirm-changes';
    changes.tabIndex = 0;
    changes.setAttribute('role', 'region');
    changes.setAttribute('aria-label', t('Changes to review'));

    function image(parent, label, url) {
      const figure = node('figure', '', parent);
      const caption = node('figcaption', t(label), figure);
      const fallback = () => {
        const message = node('p', t('Image preview unavailable'), figure);
        message.setAttribute('role', 'status');
      };
      if (!url) { fallback(); return; }
      const previewImage = node('img', '', figure);
      previewImage.alt = caption.textContent;
      previewImage.referrerPolicy = 'no-referrer';
      previewImage.addEventListener('error', () => { previewImage.remove(); fallback(); }, { once: true });
      previewImage.src = url;
    }

    if (isAvatar) {
      const images = node('div', '', changes);
      images.className = 'profile-confirm-images';
      if (replacingAvatar) image(images, 'Current approved Avatar', hasAvatarImage(oldAvatar) ? oldAvatar.imageUrl : '');
      image(images, 'New Avatar draft', newAvatar.imageUrl);
      node('p', t('The new portrait will be saved as your approved Brand Avatar.'), changes);
    }
    if (logoInput) {
      const images = node('div', '', changes);
      images.className = 'profile-confirm-images profile-confirm-logo';
      image(images, 'Current logo', hasOfficialLogo(previous) ? previous.logo_url : '');
      const next = node('figure', '', images);
      node('figcaption', t('After confirmation'), next);
      node('p', t(removeLogo ? 'Brand initials' : 'Selected logo image'), next);
    }

    function displayValue(value, parent, key) {
      if (value === undefined) { node('p', t('Not set'), parent); return; }
      if (value == null || writes.empty(value)) { node('p', t('Empty'), parent); return; }
      if (REVIEW_IMAGE_KEYS.includes(key)) { node('p', t('Image saved'), parent); return; }
      if (Array.isArray(value)) {
        const appendEntries = (target, start) => {
          const end = Math.min(start + 30, value.length);
          const list = node('ul', '', target);
          for (const item of value.slice(start, end)) displayValue(item, node('li', '', list), key);
          if (end < value.length) {
            const more = node('details', '', target);
            node('summary', t('Show {count} more entries').replace('{count}', value.length - end), more);
            more.addEventListener('toggle', () => appendEntries(more, end), { once: true });
          }
        };
        appendEntries(parent, 0);
        return;
      }
      if (object(value)) {
        let hidden = 0;
        for (const [member, child] of Object.entries(value)) {
          if (member === 'id' && key === 'fonts') {
            const metadata = root.FunklixBrandKitContract?.font(child);
            if (metadata) node('p', metadata.name, parent);
          }
          if (member === 'id' && key === 'references' && value.type === 'upload' && root.FunklixBrandKitContract?.UUID.test(child)) {
            const image = node('img', '', parent);
            image.src = '/api/brands/' + previous.id + '/brand-kit?media=' + encodeURIComponent(child);
            image.alt = value.title || t('Visual reference image');
            image.className = 'brand-kit-review-image';
          }
          if ((member === 'version' && key === 'visualBrandKit') || REVIEW_PRIVATE_KEY.test(member) || REVIEW_META_KEYS.includes(member)) continue;
          if (!Object.hasOwn(REVIEW_LABELS, member)) { hidden++; continue; }
          node('strong', t(REVIEW_LABELS[member]), parent);
          displayValue(child, parent, member);
        }
        if (hidden || !parent.lastChild || parent.lastChild.tagName === 'STRONG') node('p', t('Details unavailable for review'), parent);
        return;
      }
      let valueText = String(value);
      if (['role', 'category', 'type'].includes(key)) {
        const label = { primary: 'Primary', secondary: 'Secondary', accent: 'Accent', background: 'Background', text: 'Text',
          additional: 'Additional', heading: 'Heading font', body: 'Body font', display: 'Display font', upload: 'Reference image',
          image: 'Public image URL', page: 'Public post or page', colors: 'Colors', typography: 'Typography', composition: 'Composition',
          photography: 'Photography', illustration: 'Illustration', mood: 'Mood', overall: 'Overall style' }[valueText];
        if (label) valueText = t(label);
      }
      if (key === 'userApproved' && typeof value === 'boolean') valueText = t(value ? 'Approved' : 'Awaiting approval');
      else if (typeof value === 'boolean') valueText = t(value ? 'Yes' : 'No');
      else if (typeof value === 'string' && ['primaryArchetype', 'secondaryArchetype', 'archetype'].includes(key)
        && Object.hasOwn(ARCHETYPE_MEANINGS, value)) valueText = t(value);
      else if (['website', 'domain', 'references', 'url'].includes(key) && /:\/\//.test(valueText)) {
        try {
          const url = new URL(valueText);
          valueText = ['http:', 'https:'].includes(url.protocol) ? url.origin + url.pathname : t('Details unavailable for review');
        } catch { valueText = t('Details unavailable for review'); }
      }
      if (valueText.length > 450) {
        const more = node('details', '', parent);
        node('summary', t('Read full value'), more);
        node('p', valueText, more);
      } else node('p', valueText, parent);
    }

    let hiddenChanges = 0, reviewDecisionChanged = false;
    function appendChange(path, before, next) {
      if (writes.equal(before, next)) return;
      const key = path.at(-1);
      const avatarDetails = path[0] === 'brandDNA' && path[1] === 'avatar';
      if (isAvatar && avatarDetails && ['imageUrl', 'userApproved'].includes(key)) return;
      if (key === 'version' && path[0] === 'visualBrandKit') return;
      if (key === enrichment.KEY) { reviewDecisionChanged = true; return; }
      if (REVIEW_PRIVATE_KEY.test(key) || REVIEW_META_KEYS.includes(key)) return;
      if (!Object.hasOwn(REVIEW_LABELS, key)) {
        hiddenChanges++;
        return;
      }
      if ((object(before) || object(next)) && (before == null || object(before)) && (next == null || object(next))
        && !REVIEW_IMAGE_KEYS.includes(key) && Object.keys(before || {}).length + Object.keys(next || {}).length) {
        const fieldsBefore = before || {}, fieldsAfter = next || {};
        for (const child of new Set([...Object.keys(fieldsBefore), ...Object.keys(fieldsAfter)])) {
          appendChange([...path, child], fieldsBefore[child], fieldsAfter[child]);
        }
        return;
      }
      const row = node('section', '', changes);
      node('h3', path.map(part => t(REVIEW_LABELS[part])).join(' · '), row);
      if (REVIEW_IMAGE_KEYS.includes(key) && before != null && next != null && !writes.empty(before) && !writes.empty(next)) {
        node('p', t('The saved image will be replaced.'), row);
      }
      const comparison = node('div', '', row);
      comparison.className = 'profile-review-values';
      for (const [label, value] of [['Saved value', before], ['After confirmation', next]]) {
        const column = node('div', '', comparison);
        node('strong', t(label), column);
        displayValue(value, column, key);
      }
    }

    if (after) {
      for (const change of preview.changes) {
        const path = writes.parts(change.path);
        if (path[0] === 'brand_core') path.shift();
        if (path[0] === enrichment.KEY) { reviewDecisionChanged = true; continue; }
        if (path.some(part => REVIEW_PRIVATE_KEY.test(part) || REVIEW_META_KEYS.includes(part))) continue;
        if (path.some(part => !Object.hasOwn(REVIEW_LABELS, part))) { hiddenChanges++; continue; }
        appendChange(path, change.expected.value, change.value);
      }
    }
    if (reviewDecisionChanged && (!review?.decisions?.length || review.decisions.some(item => item.decision !== 'accepted'))) {
      const decisions = node('section', '', changes);
      node('h3', t('Suggestion review decisions'), decisions);
      for (const decision of review?.decisions || []) {
        const label = REVIEW_LABELS[decision.key] || 'Knowledge modules';
        node('p', t(label) + ' · ' + t(decision.decision), decisions);
      }
      if (!review?.decisions?.length) node('p', t('Saved suggestion review decisions will change.'), decisions);
    }
    if (hiddenChanges) {
      const other = node('section', '', changes);
      node('h3', t('Other Brand Profile details'), other);
      node('p', t(hiddenChanges === 1 ? 'One additional detail will change. Its value is unavailable in this review.'
        : '{count} additional details will change. Their values are unavailable in this review.').replace('{count}', hiddenChanges), other);
    }
    if (review?.excluded?.length) {
      const excluded = node('details', '', changes);
      node('summary', t('Skipped suggestions') + ' (' + review.excluded.length + ')', excluded);
      for (const item of review.excluded) node('p', t(REVIEW_LABELS[item.key] || 'Knowledge modules') + ' · ' + t(item.reason), excluded);
    }
    if (!changes.childElementCount) node('p', t(preview.changes.length
      ? 'Saved review details will be updated.' : 'The saved profile will stay the same.'), changes);

    return new Promise(resolve => {
      const actions = node('div', '', dialog);
      actions.className = 'profile-review-actions';
      const cancel = node('button', t(replacingAvatar ? 'Keep current Avatar' : 'Cancel'), actions);
      const confirm = node('button', t(confirmLabel), actions);
      cancel.type = confirm.type = 'button';
      cancel.className = 'fk-btn fk-btn-secondary';
      confirm.className = 'fk-btn fk-btn-primary';
      const contextWatch = root.setInterval(() => { if (!current()) close(false); }, 100);
      function close(approved) {
        if (!dialog.isConnected) return;
        root.clearInterval(contextWatch);
        dialog.close();
        dialog.remove();
        if (focus?.isConnected) focus.focus({ preventScroll: true });
        resolve(approved);
      }
      cancel.addEventListener('click', () => close(false));
      confirm.addEventListener('click', () => close(current()));
      dialog.addEventListener('cancel', event => { event.preventDefault(); close(false); });
      dialog.addEventListener('close', () => close(false));
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); close(false); return; }
        if (event.key !== 'Tab') return;
        const focusable = [...dialog.querySelectorAll('button,summary,[tabindex="0"]')].filter(n => !n.disabled && n.getClientRects().length);
        const next = event.shiftKey && doc.activeElement === focusable[0] ? focusable.at(-1)
          : !event.shiftKey && doc.activeElement === focusable.at(-1) ? focusable[0] : null;
        if (next) { event.preventDefault(); next.focus(); }
      });
      dialog.showModal();
      cancel.focus();
    });
  }

  function mount(container, options) {
    const doc = container.ownerDocument;
    const session = createSession({ ...options, reviewWrite: input => reviewDialog({ ...input, document: doc, language: options.language }) }), s = session.state;
    let lastKitFocus = null;
    let fileInput = null, lastFocusKey = null, hasRendered = false, updateWebsiteDraft = () => {};
    let creationField = null;
    const failedAvatarImages = new Set();
    let refreshJourney = () => {};
    const learnings = root.FunklixBrandLearnings?.create({ brand: s.brand, workspaceId:options.getContext().workspaceId, document: doc, language: options.language, fetchImpl: options.fetchImpl, current: session.current });
    const t = key => root.FunklixLanguage.t(key, options.language());
    function node(tag, text, parent) { const n = doc.createElement(tag); if (text) n.textContent = text; if (parent) parent.append(n); return n; }
    const smartKit = root.FunklixBrandKit?.create({
      doc, state: s, current: session.current, generation: () => options.getContext().generation,
      workspaceId: options.getContext().workspaceId,
      fetchImpl: options.fetchImpl, t, requestId: options.requestId, save: session.saveKit
    });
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
        if (s.builder && s.creationPhase === null && input.closest('[data-builder-field]')) refreshJourney();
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
        node('p',t({explicit_user_input:'Based on your description',approved_brand_dna:'Approved Brand DNA',authorized_canonical_brand:'Saved value',accepted_field_evidence:'Previously reviewed evidence'}[e.origin] || (e.url?'Website evidence':'User-provided information')),quote);
        if(e.url) { const url=enrichment.url(e.url);if(url){const link=node('a',url,quote);link.href=url;link.target='_blank';link.rel='noopener noreferrer';} }
      }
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
        s.builder = transition?.guided && s.builder ? 'review' : null; s.section = SECTIONS.indexOf('Review'); s.message = 'Review or discard the current draft before generating again.'; render(); return;
      }
      void session.enrichProfile(input, transition);
    }
    function fieldEnrichmentFeedback(key, parent) {
      const message = s.pending && s.enrichmentField === key ? 'Preparing your suggestion…' : s.enrichmentFeedback[key];
      if (message) {
        const status = node('p', t(message), parent);
        status.className = 'profile-field-result';
        if (s.creationPhase === null) status.setAttribute('role', 'status');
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
      entry.open = guided || !populated || !!s.researchEntry.description || !!s.researchEntry.founderUrl;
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
        onSaved: () => { goToProfile(FOUNDATION); container.querySelector('.profile-founder>summary')?.focus(); }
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
      const chapter = sectionForField(key);
      if (!chapter) { options.onAdvanced(session); return; }
      s.editField = key;
      if (s.builder) goToBuilder(chapter, false);
      else goToProfile(PROFILE_DESTINATIONS[chapter], false);
      focusSavedEditor(key);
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
          if (!s.readOnly) button('Add audience', parent, () => {
            const index = s.core[key].length;
            s.core[key].push({ name: '', note: '' });
            s.editField = key;
            render();
            container.querySelector('[data-profile-key="persona-'+index+'-name"]')?.focus();
          });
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
    function logo(parent, { showCandidate = true, candidateOnly = false } = {}) {
      const status = node('p', t(s.logo), parent); status.setAttribute('role', 'status');
      if (s.readOnly) return;
      if (!candidateOnly) {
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
      }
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
      s.creationResume = s.creationPhase ?? s.creationResume;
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
    function goToProfile(index, focus = true) {
      s.creationResume = s.creationPhase ?? s.creationResume;
      s.creationPhase = null;
      s.builder = null;
      s.section = index;
      s.questions = null;
      render();
      if (focus) container.querySelector('[data-section-title]')?.focus();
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
    function renderBuilderFields(step, section, model, profile = false) {
      const toolbar = node('div', '', section);
      toolbar.className = 'profile-builder-tools';
      const tools = profile ? node('details', '', toolbar) : toolbar;
      if (profile) {
        tools.dataset.disclosure = 'section-assistance:'+step;
        tools.hidden = s.readOnly;
        node('summary', t('Section assistance'), tools);
      }
      if (s.pending === 'Preparing enrichment draft…' && !s.enrichmentField) {
        const progress = node('p', t(s.pending), toolbar);
        progress.setAttribute('role', 'status');
      }
      const entries = model.fields.filter(field => field.chapter === step);
      const keys = entries.map(field => field.key);
      const generatable = entries.filter(field => field.supported).map(field => field.key);
      const activeDraft = s.enrichment?.revision === s.brand.revision ? s.enrichment : null;
      const results = keys.filter(key => s.enrichment?.fields[key]);
      const targets = generatable.filter(key => !enrichment.isReviewItem(activeDraft?.fields[key]));
      const hasReview = results.some(key => enrichment.isReviewItem(s.enrichment.fields[key]));
      if (!s.readOnly && generatable.length) {
        const generate = button('Generate suggestions for this section', tools, () => {
          void session.enrichProfile({ action: 'draft', section: step, targetFields: targets, intent: 'improve' }, { guided: true });
        }, 'generate-section-enrichment');
        if (profile) generate.classList.add('fk-btn', hasReview ? 'fk-btn-secondary' : 'fk-btn-primary');
        generate.disabled ||= !targets.length;
        if (targets.length !== generatable.length) node('p', t('Current drafts stay available while you work on other fields.'), tools);
      }
      const plan = session.enrichmentPlan(step);
      const bulk = !s.readOnly && hasReview ? button('Accept section suggestions', toolbar, () => {
        void session.acceptSectionEnrichment(step);
      }, 'accept-section-enrichment') : null;
      if (profile && bulk) bulk.classList.add('fk-btn', 'fk-btn-primary');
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
          refreshFieldEligibility(key, section, latest);
        }
      }
      const cards = node('div', '', section);
      cards.className = 'profile-builder-fields';
      const nextField = entries.find(field => field.attention || field.draft)
        || entries.find(field => field.applicable && !field.saved && !s.laterFields[field.key]);
      for (const entry of entries) {
        const card = node('article', '', cards);
        card.className = 'profile-builder-field';
        card.dataset.builderField = entry.key;
        if (!profile && nextField === entry) card.classList.add('profile-builder-field-next');
        const heading = node('div', '', card);
        heading.className = 'profile-builder-field-heading';
        const fieldTitle = node('h4', enrichmentLabel(entry.key), heading);
        fieldTitle.id = 'profile-builder-field-'+entry.key;
        fieldTitle.tabIndex = -1;
        card.setAttribute('aria-labelledby', fieldTitle.id);
        const statuses = node('div', '', heading); statuses.className = 'profile-builder-statuses';
        if (profile) {
          if (entry.saved) node('span', t(entry.confirmed ? 'User-confirmed' : 'Saved'), statuses).className = 'profile-field-status';
          if (entry.draft || entry.attention) showJourneyState(node('span', '', statuses), entry.attention ? 'attention' : 'draft');
          if (entry.unsaved) node('span', t('Unsaved changes'), statuses);
        }
        renderBuilderField(entry, card, plan, refreshEligibility, false, profile);
      }
      s.editField = null;
      refreshEligibility();
      if (!profile && (step === 'audience_offers' || step === 'brand_identity')) renderBuilderDestinations(step, section);
    }
    function refreshFieldEligibility(key, section, plan) {
      const accept = section.querySelector('[data-profile-key="accept-enrichment-'+key+'"]');
      if (accept) accept.disabled = s.readOnly || !!s.pending || !plan.accepted.includes(key);
      const feedback = section.querySelector('.profile-enrichment-proposal[data-field="'+key+'"] .profile-proposal-exclusion');
      if (feedback) {
        const reason = plan.excluded.find(item => item.key === key)?.reason;
        feedback.textContent = reason ? t(reason) : '';
        feedback.hidden = !reason;
      }
    }
    function renderBuilderField(entry, card, plan, refreshEligibility, focused = false, profile = false) {
      const { key, chapter: step, value, saved: populated, accepted, current, unsaved } = entry;
      const record = s.brand.brand_core[enrichment.KEY]?.fields?.[key];
      const field = s.enrichment?.fields[key];
      const activeDraft = s.enrichment?.revision === s.brand.revision ? s.enrichment : null;
      const deferred = s.laterFields[key] || record?.decision === 'postponed';
      const legacyAssets = profile && smartKit && key === 'brandAssets';
      if (!populated && !legacyAssets) node('p', t(FIELD_HELP[key]), card).className = 'profile-builder-description';
      if (populated && key !== 'brandAssets') {
        const compact = !field && !unsaved && (typeof value !== 'string' || value.length > (profile ? 420 : 180));
        if (profile && compact && typeof value === 'string') {
          node('p', fieldExcerpt(value), card).className = 'profile-field-excerpt';
        }
        const saved = node(compact ? 'details' : 'div', '', card);
        saved.className = 'profile-builder-saved';
        if (compact) {
          saved.dataset.disclosure = 'builder-value:'+key;
          node('summary', t('View saved value'), saved);
        }
        readable(value, saved);
      }
      if (deferred) node('p', t('Deferred for later'), card).className = 'profile-builder-description';
      const controls = profile ? node('div', '', card) : card;
      if (profile) controls.className = 'profile-field-controls';
      const savedSources = () => {
        if (accepted) sourceDetails(accepted, controls, 'builder-saved:'+key,
          entry.confirmed ? 'View sources' : 'View historical sources');
      };
      if (!profile) savedSources();
      if (!s.readOnly && current.available && (entry.supported || !enrichment.modules.includes(key))) {
        const collapsed = !focused || enrichment.isSuggestion(field) && !unsaved;
        const edit = node(collapsed ? 'details' : 'div', '', controls);
        if (collapsed) {
          edit.dataset.disclosure = 'builder-edit:'+key;
          edit.open = s.editField === key || unsaved;
          if (edit.open) edit.dataset.keepOpen = '';
          node('summary', t(legacyAssets ? 'Review legacy asset fields' : populated ? (profile ? 'Edit' : 'Edit saved field') : 'Write myself'), edit).dataset.profileKey = (focused ? 'focused-edit-' : 'builder-edit-')+key;
        }
        fields(FIELDS[key]?.[0] || 'Foundation', edit, key);
        button('Confirm and save Brand Profile', edit, () => { void session.save(); }, 'builder-save-'+key);
      }
      if (profile) savedSources();
      fieldEnrichmentFeedback(key, card);
      if (!s.readOnly && field && (enrichment.isReviewItem(field) || activeDraft)) {
        renderDraftField([key,field], card, true, plan, refreshEligibility, true);
      }
      if (!s.readOnly && enrichment.isReviewItem(field) && !activeDraft) node('p', t('Proposal is stale'), card);
      if (focused && s.readOnly) return;
      const assistance = profile ? node('details', '', controls) : card;
      if (profile) {
        assistance.dataset.disclosure = 'profile-assistance:'+key;
        assistance.open = s.questions?.field === key;
        if (assistance.open) assistance.dataset.keepOpen = '';
        node('summary', t('AI & field assistance'), assistance).dataset.profileKey = 'assistance-'+key;
      }
      const coaching = node('div', '', assistance);
      coaching.className = 'profile-field-coaching';
      const [explanation, reflection] = FIELD_COACHING[key];
      for (const [action, copy] of [['Explain it', explanation], ['Challenge this', reflection]]) {
        const info = node('details', '', coaching);
        info.dataset.disclosure = action+':'+key;
        node('summary', t(action), info).dataset.profileKey = action+':'+key;
        if (action === 'Challenge this') node('p', t('Reflection prompt'), info).className = 'profile-coaching-label';
        node('p', t(copy), info);
      }
      if (s.readOnly) return;
      const actions = node('div', '', assistance);
      actions.className = 'profile-review-actions';
      if (!entry.supported) {
        button('Edit in Advanced options', actions, () => options.onAdvanced(session), 'builder-advanced-'+key);
        return;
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
      if (!field && !deferred) button('Complete later', actions, () => { s.laterFields[key] = true; render(); }, 'later-'+key).classList.toggle('fk-btn-ghost', profile);
      renderBuilderQuestion(key, assistance, scope, canImprove);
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
          goToProfile(FOUNDATION);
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
      const showKit = smartKit && !s.builder;
      for (const [key, label, note, empty] of [
        ['logo', 'Brand Logo', '', 'Add your logo when it’s ready.'],
        ['colors', 'Brand colors', 'These colors help people recognize your brand.', 'No colors saved yet.'],
        ['typography', 'Typography', 'Type sets the tone before someone reads a word.', 'No typography saved yet.'],
        ['references', 'Visual references', 'Keep examples and guidelines your team can use.', 'No visual references saved yet.']
      ]) {
        if (showKit && key !== 'logo') continue;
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
      if (showKit) {
        const legacy = [assets.colors, assets.typography, assets.references].some(confirmedValue);
        const kitHost = node('div', '', grid);
        kitHost.className = 'smart-brand-kit';
        smartKit.attach(kitHost);
        if (legacy && s.readOnly) {
          const values = node('details', '', kitHost);
          node('summary', t('Review legacy asset fields'), values);
          for (const [key, label] of [['colors','Colors'], ['typography','Typography'], ['references','References']]) {
            if (!confirmedValue(assets[key])) continue;
            node('h5', t(label), values);
            readable(assets[key], values);
          }
        }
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
    function renderDnaResult(parent, dna, status, inCreation = false) {
      if (!dna || !Object.keys(DNA_FIELDS).some(key => meaningful(dna[key]))) return null;
      const result = node('article', '', parent); result.className = 'profile-personality-result';
      result.classList.toggle('creation-dna-result', inCreation);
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
        const confidence = dna[key === 'primaryArchetype' ? 'primaryConfidence' : 'secondaryConfidence'];
        if (inCreation && Number.isFinite(confidence) && confidence >= 0 && confidence <= 100) {
          node('small', t('Confidence {score}%').replace('{score}', confidence), archetype);
        }
      }
      const summary = meaningful(dna.personality) ? dna.personality : inCreation && typeof dna.reasoning === 'string'
        ? dna.reasoning.trim().split(/(?<=[.!?])\s+/u)[0] : '';
      if (meaningful(summary)) {
        const personality = inCreation ? node('div', '', result) : result;
        if (inCreation) {
          personality.className = 'creation-dna-personality';
          node('h4', t('Brand personality'), personality);
        }
        readable(summary, personality);
      }
      if (inCreation) renderCreationDnaSignals(dna, result);
      const explanation = node('details', '', result);
      explanation.dataset.disclosure = 'journey-dna-evidence:'+status;
      node('summary', t('Why this personality fits'), explanation);
      for (const key of inCreation ? ['reasoning'] : ['reasoning', 'positioning', 'recommendedVoice', 'recommendedVisualDirection']) {
        if (!meaningful(dna[key])) continue;
        node('h4', t(DNA_FIELDS[key]), explanation); readable(dna[key], explanation);
      }
      const signalKeys = ['toneSignals', 'messagingSignals', 'missionSignals', 'audienceSignals', 'visualSignals'];
      const otherSignals = inCreation && object(dna.signals)
        ? Object.fromEntries(Object.entries(dna.signals).filter(([key]) => !signalKeys.includes(key))) : dna.signals;
      if (meaningful(otherSignals)) {
        node('h4', t('Brand signals'), explanation); readable(otherSignals, explanation);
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
    function renderCreationDnaSignals(dna, parent) {
      const signals = dna.signals || {};
      const groups = [
        ['Tone & messaging', [['Tone signals', signals.toneSignals], ['Messaging signals', signals.messagingSignals]]],
        ['Mission & audience', [['Mission signals', signals.missionSignals], ['Audience signals', signals.audienceSignals]]],
        ['Visual direction', [['Visual signals', signals.visualSignals], ['Recommended visual direction', dna.recommendedVisualDirection]]],
        ['Communication recommendations', [['Recommended voice', dna.recommendedVoice], ['Positioning', dna.positioning]]]
      ];
      const grid = node('div', '', parent); grid.className = 'creation-dna-signals';
      for (const [label, values] of groups) {
        const populated = values.filter(([, value]) => meaningful(value));
        if (!populated.length) continue;
        const card = node('section', '', grid);
        node('h4', t(label), card);
        for (const [name, value] of populated) {
          node('h5', t(name), card);
          readable(value, card);
        }
      }
      if (!grid.childElementCount) grid.remove();
    }
    function renderConsistency(parent) {
      if (s.readOnly || s.brand.brand_core.brandDNA?.userApproved !== true) return;
      const card = node('section', '', parent);
      card.className = 'creation-card profile-consistency';
      node('h4', t('Put your Brand DNA to work ✨'), card);
      node('p', t("Explore how your brand's personality can shape its voice, values and messaging."), card);
      const review = s.consistency;
      const start = button(review ? 'Run a fresh consistency review' : 'Review brand consistency ✨', card,
        () => { void session.reviewConsistency(); }, 'review-brand-consistency');
      start.disabled ||= s.revisionConflict || s.syncRequired;
      start.className = review ? 'creation-secondary' : 'fk-btn fk-btn-primary';
      if (s.pending === 'Reviewing brand consistency…') {
        const cancel = button('Cancel consistency review', card, () => session.cancelConsistency(), 'cancel-brand-consistency');
        cancel.disabled = false;
        if (doc.activeElement === doc.body) queueMicrotask(() => { if (cancel.isConnected && doc.activeElement === doc.body) cancel.focus(); });
      }
      if (!review) return;

      node('h4', t('Your brand, in sync 🧬'), card);
      node('p', t('Explore opportunities to make your communication more consistent with your brand personality.'), card);
      const stale = !session.consistencyIsCurrent();
      if (stale) node('p', t('This review uses an earlier Brand Profile. Run a fresh review to apply more suggestions.'), card);
      const categories = [
        ['Already aligned', ['aligned', 'no_improvement']],
        ['Suggestions to review', ['opportunity', 'potential_tension']],
        ['Needs more information', ['insufficient_evidence']]
      ];
      const fields = review.enrichment.fields;
      const accepts = new Map(), selections = new Map(), exclusions = new Map();
      const actions = node('div', '', card);
      actions.className = 'profile-review-actions';
      const bulk = button('Review selected suggestions', actions, () => {
        void session.saveConsistency([...review.selection]);
      }, 'review-selected-consistency');
      bulk.className = 'fk-btn fk-btn-primary';
      const updateEligibility = () => {
        const plan = session.consistencyPlan();
        const ready = key => plan.accepted.includes(key);
        const count = [...review.selection].filter(ready).length;
        bulk.disabled = !!s.pending || !count;
        bulk.textContent = t('Review selected suggestions') + ' (' + count + ')';
        for (const [key, accept] of accepts) {
          accept.disabled = !!s.pending || !ready(key);
          const reason = plan.excluded.find(entry => entry.key === key)?.reason;
          exclusions.get(key).textContent = reason && !stale ? t(reason) : '';
          selections.get(key).disabled = !!s.pending || stale;
        }
      };
      for (const [label, kinds] of categories) {
        const entries = Object.entries(fields).filter(([, field]) => kinds.includes(field.finding));
        if (!entries.length) continue;
        const group = node('section', '', card);
        node('h5', t(label) + ' (' + entries.length + ')', group);
        for (const [key, field] of entries) {
          const item = node('article', '', group);
          item.className = 'profile-proposal';
          item.dataset.consistencyField = key;
          node('h6', enrichmentLabel(key), item);
          const decision = review.decisions[key];
          const kind = { aligned: 'Already aligned', no_improvement: 'Keep your saved value', potential_tension: 'Potential tension',
            opportunity: 'Opportunity', insufficient_evidence: 'Needs more information' }[field.finding];
          node('p', t({ accepted: 'Brand Profile saved', rejected: 'Existing value kept', postponed: 'Deferred' }[decision] || kind), item).className = 'profile-suggestion-kind';
          if (decision === 'accepted') {
            node('strong', t('Saved value'), item);
            readable(review.savedValues[key], item);
            sourceDetails(field, item, 'consistency:'+key, 'View DNA and Profile evidence');
            continue;
          }
          if (field.explanation) node('p', field.explanation, item);
          if (field.limitation) node('p', field.limitation, item);
          else if (field.qualityIssues?.includes('duplicate_suggestion')) node('p', t('Another suggestion already covers this wording.'), item);
          else if (field.finding === 'insufficient_evidence') node('p', t('The available context does not support a change for this field.'), item);
          sourceDetails(field, item, 'consistency:'+key, 'View DNA and Profile evidence');
          if (!enrichment.isSuggestion(field)) {
            if (meaningful(field.originalValue)) readable(field.originalValue, item);
            continue;
          }
          const comparison = node('div', '', item);
          comparison.className = 'profile-proposal-comparison';
          const before = node('div', '', comparison);
          node('strong', t('Saved value'), before);
          if (meaningful(field.originalValue)) readable(field.originalValue, before);
          else node('p', t('Empty'), before);
          const after = node('div', '', comparison);
          const proposed = () => {
            after.replaceChildren();
            node('strong', t('Suggested value'), after);
            readable(review.enrichmentEdits[key] ?? field.value, after);
          };
          proposed();
          if (stale) continue;
          if (decision) {
            button('Reconsider suggestion', item, () => session.decideConsistency(key, null), 'reconsider-consistency-'+key);
            continue;
          }
          const edit = node('details', '', item);
          edit.dataset.disclosure = 'consistency-edit:'+key;
          node('summary', t('Edit suggestion'), edit);
          proposalEditor(key, clone(review.enrichmentEdits[key] ?? field.value), edit, value => {
            review.enrichmentEdits[key] = value;
            review.enrichmentEditErrors[key] = !enrichment.valid(key, value);
            proposed(); updateEligibility();
          });
          const feedback = node('p', '', item);
          feedback.className = 'profile-proposal-exclusion';
          feedback.setAttribute('role', 'status');
          exclusions.set(key, feedback);
          const itemActions = node('div', '', item);
          itemActions.className = 'profile-review-actions';
          const select = node('label', '', itemActions);
          const checkbox = node('input', '', select);
          checkbox.type = 'checkbox';
          checkbox.dataset.profileKey = 'select-consistency-'+key;
          checkbox.checked = review.selection.has(key);
          node('span', t('Include in batch') + ' · ' + enrichmentLabel(key), select);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) review.selection.add(key);
            else review.selection.delete(key);
            updateEligibility();
          });
          selections.set(key, checkbox);
          accepts.set(key, button('Accept suggestion', itemActions,
            () => { void session.saveConsistency([key]); }, 'accept-consistency-'+key));
          button('Keep existing', itemActions, () => session.decideConsistency(key, 'rejected'), 'keep-consistency-'+key);
          button('Complete later', itemActions, () => session.decideConsistency(key, 'postponed'), 'later-consistency-'+key);
        }
      }
      updateEligibility();
      actions.hidden = !accepts.size;
    }

    function renderJourneyDna(section, model) {
      const inCreation = s.creationPhase === 2;
      const { dna } = model;
      const progress = model.chapters.brand_dna;
      if (s.dnaDraft && !s.readOnly) {
        const draft = renderDnaResult(section, s.dnaDraft, 'draft', inCreation);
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
      renderDnaResult(section, dna, progress.approved ? 'approved' : 'saved', inCreation);
      if (!inCreation && !s.builder && !s.readOnly && !s.dnaDraft) {
        const edit = node('details', '', section);
        edit.dataset.disclosure = 'edit-saved-dna';
        node('summary', t(dna ? 'Edit saved Brand DNA' : 'Edit Brand DNA'), edit);
        renderDnaFields(s.core.brandDNA || {}, edit);
      }
      renderConsistency(section);
      if (s.personalityErrors.dna && s.personalityErrors.dna !== s.message && !progress.stale) node('p', t(s.personalityErrors.dna), section);
      const inputs = node('section', '', section); inputs.className = 'profile-personality-inputs';
      if (inCreation) inputs.classList.add('creation-card');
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
        generate.className = inCreation && (s.dnaDraft || progress.approved || s.dnaPreflight) ? 'creation-secondary'
          : 'fk-btn '+(s.dnaDraft ? 'fk-btn-secondary' : 'fk-btn-primary');
        if (s.dnaPreflight && s.dnaPreflight.status !== 'usable') {
          node('p', t('Your Founder Story helps explain your Brand DNA. Review it first or continue with the available information.'), inputs);
          const proceed = button('Continue anyway', inputs, () => { void session.generateDna(); });
          if (inCreation) proceed.className = 'fk-btn fk-btn-primary';
        }
      }
      if (inCreation) button('Open Brand DNA in Profile', inputs, () => goToProfile(1), 'creation-dna-specialist').className = 'creation-secondary';
    }
    function renderJourneyAvatarImage(parent, avatar, { draft = false, compact = false, alt = t('Brand Avatar') } = {}) {
      const preview = node('div', '', parent); preview.className = 'profile-avatar-picture';
      const feedback = node('p', '', preview); feedback.setAttribute('role', 'status');
      const retry = button('Retry Brand Avatar', preview, () => load(doc.activeElement === retry), 'retry-journey-avatar-'+(draft ? 'draft' : 'saved'));
      const url = avatar.imageUrl;
      let image;
      function load(restoreFocus = false) {
        image?.remove();
        image = node('img'); image.className = 'profile-brand-avatar'; image.alt = alt;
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
      if (s.creationPhase === null) feedback.setAttribute('role', 'status');
      const message = s.pending === 'Generating Brand Avatar…' ? s.pending : s.personalityErrors.avatar;
      if (!message) return;
      feedback.textContent = t(message);
      if (s.pending !== 'Generating Brand Avatar…') feedback.dataset.avatarError = 'true';
      else if (s.creationPhase === 3) feedback.classList.add('creation-progress');
      if (s.avatarErrorReference) feedback.append(' ', t('Reference'), ' ', s.avatarErrorReference);
    }
    function renderJourneyAvatar(section, model) {
      const { dna, avatar } = model;
      const progress = model.chapters.brand_avatar;
      const canGenerate = avatarCanGenerate(dna);
      const stage = node('div', '', section); stage.className = 'profile-avatar-stage';
      for (const [value, draft] of [[!s.readOnly && s.avatarDraft, true], [avatar, false]]) {
        if (!value) continue;
        const result = node('article', '', stage); result.className = 'profile-personality-result';
        result.dataset.avatarResult = draft ? 'draft' : 'approved';
        node('h4', t(draft ? 'Review generated Brand Avatar' : 'Saved Brand Avatar'), result);
        showJourneyState(node('p', '', result), draft ? 'draft' : 'approved');
        renderJourneyAvatarImage(result, value, { draft });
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
        button(s.builder ? 'Open Brand DNA chapter' : 'Open Brand DNA', actions, () => {
          if (s.builder || s.creationPhase !== null) goToBuilder('brand_dna');
          else goToProfile(1);
        }, 'avatar-open-dna');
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
    function renderCreationAvatar(section, model) {
      const { dna, avatar } = model;
      const draft = s.readOnly ? null : s.avatarDraft;
      const loading = s.pending === 'Generating Brand Avatar…';
      const canGenerate = avatarCanGenerate(dna);
      const stage = node('div', '', section); stage.className = 'creation-avatar-stage';
      const portrait = node('div', '', stage); portrait.className = 'creation-portrait';
      const current = draft || avatar;
      if (current) {
        portrait.dataset.avatarResult = draft ? 'draft' : 'approved';
        renderJourneyAvatarImage(portrait, current, { draft: !!draft, alt: `${t('Brand Avatar')} · ${s.brand.name}` });
        node('p', t(draft ? 'Draft to review' : 'Saved Brand Avatar'), portrait).className = 'creation-portrait-label';
      } else {
        const empty = node('div', '', portrait); empty.className = 'creation-portrait-placeholder';
        sectionIcon(6, empty);
        node('p', t(loading ? 'Creating your portrait' : 'Your brand’s portrait'), empty);
      }
      const actions = node('section', '', stage); actions.className = 'creation-card creation-avatar-actions';
      if (!canGenerate) {
        node('h4', t('Requires approved Brand DNA'), actions);
        node('p', t(dna?.userApproved === true ? 'Add a primary archetype to your saved Brand DNA before creating an avatar.'
          : 'Discover and approve your brand’s personality to create its avatar.'), actions);
        button('Open Brand DNA chapter', actions, () => goToCreation(2), 'avatar-open-dna').className = 'fk-btn fk-btn-primary';
      } else {
        node('h4', t(draft ? 'Review generated Brand Avatar' : avatar ? 'Your Brand Avatar' : 'Create your Brand Avatar'), actions);
        const context = node('div', '', actions); context.className = 'creation-avatar-context';
        node('strong', t('Your approved Brand DNA'), context);
        const archetypes = [dna.primaryArchetype, dna.secondaryArchetype].filter(name => typeof name === 'string' && name.trim());
        node('p', archetypes.map(t).join(' · '), context);
        if (draft && model.chapters.brand_avatar.stale) node('p', t('This draft uses an earlier Brand Profile. Generate a fresh draft before approving.'), actions);
        if (dna.avatar?.userApproved === true && !avatar) node('p', t('Brand Avatar unavailable. Retry safely.'), actions);
        if (!s.readOnly) {
          const direction = textField('Avatar direction (optional)', s.avatarDirection, actions, value => { s.avatarDirection = value; }, true, 'Avatar direction');
          direction.maxLength = 600;
          direction.rows = 2;
        }
        renderAvatarFeedback(actions);
        if (!s.readOnly) {
          const controls = node('div', '', actions); controls.className = 'creation-actions';
          if (draft) {
            const approve = button('Approve Avatar', controls, () => { void session.acceptAvatar(); }, 'Save Avatar');
            approve.className = 'fk-btn fk-btn-primary'; approve.disabled ||= model.chapters.brand_avatar.stale;
          }
          button(current ? 'Regenerate Avatar' : 'Generate Avatar', controls, () => { void session.generateAvatar(); })
            .className = current ? 'creation-secondary' : 'fk-btn fk-btn-primary';
        }
      }
      if (draft && avatar) {
        const comparison = node('section', '', actions); comparison.className = 'creation-current-avatar';
        renderJourneyAvatarImage(comparison, avatar, { compact: true });
        node('h5', t('Current approved portrait'), comparison);
      }
      button('Open Brand Avatar in Profile', actions, () => goToProfile(6), 'creation-avatar-specialist').className = 'creation-secondary';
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
      s.creationResume = phase;
      creationField = null;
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
      node('p', t(s.creationManual ? 'We’ll prepare a draft for you to review.' : 'We use public pages to prepare a draft for you to review.'), form).className = 'creation-meta';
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
      }, 'creation-manual').className = 'creation-secondary';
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
      const websiteReview = record.domain && current !== record.domain;
      const reviewable = !s.readOnly && !record.stale && record.revision === s.brand.revision;
      const nameFound = record.review?.name !== 'accepted' && record.identity?.name;
      const proposed = s.enrichment?.revision === s.brand.revision && s.enrichment?.fields.brandCore;
      const saved = s.brand.brand_core.brandCore;
      const description = meaningful(saved) ? saved : enrichment.isSuggestion(proposed) ? proposed.value : record.identity?.description;
      const overview = node('div', '', parent);
      overview.className = 'creation-card creation-identity';
      const identity = node('div', '', overview); identity.className = 'creation-brand-summary';
      if (!s.brand.logo_url && nameFound && nameFound !== s.brand.name) {
        const mark = node('div', '', identity); mark.className = 'creation-logo';
        root.FunklixBrandLogo.render(mark, { name: nameFound }, { label: t('Brand logo') });
      }
      const details = node('div', '', identity);
      node('h4', nameFound || s.brand.name, details);
      if (record.domain || current) node('p', `${t(websiteReview ? 'Website submitted for research' : 'Saved website')} · ${record.domain || current}`, details);
      if (websiteReview && current) node('p', t('Saved website')+' · '+current, details);
      if (description) readable(description, overview);
      if (record.identity?.offering) node('p', `${t('Main offering')} · ${record.identity.offering}`, overview).className = 'creation-meta';
      if (record.research?.counts?.fetched || s.research?.counts?.fetched) {
        node('p', t('We accessed public pages. Domain ownership is unverified.'), overview).className = 'creation-meta';
      }
      if (reviewable || enrichment.url(record.identity?.url)) {
        const review = node('details', '', overview);
        review.dataset.disclosure = 'creation-identity-review';
        if (reviewable && (nameFound && nameFound !== s.brand.name || websiteReview)) review.dataset.primary = 'true';
        node('summary', t(reviewable ? 'Review brand identity' : 'View sources'), review).dataset.profileKey = 'creation-review-identity';
        if (reviewable) {
          node('p', t('Saved name')+' · '+s.brand.name, review);
          const name = textField('Review brand name', s.creationName || s.brand.name, review, value => {
            s.creationName = value;
            approve.disabled = !value.trim() || value.trim() === s.brand.name || !!s.pending;
          }, false, 'creation-name');
          name.maxLength = 160;
          const actions = node('div', '', review); actions.className = 'creation-actions';
          const approve = button('Confirm name', actions, () => { void session.approveIdentity('name'); }, 'creation-confirm-name');
          approve.disabled ||= name.value.trim() === s.brand.name;
          if (websiteReview) button('Confirm website', actions, () => { void session.approveIdentity('website'); }, 'creation-confirm-site');
        }
        const source = enrichment.url(record.identity?.url);
        if (source) {
          const link = node('a', t('Open website source'), review);
          link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer';
        }
      }
      const canReviewLogo = reviewable && record.candidate && !record.review?.logo && !s.brand.logo_url;
      if (!s.readOnly) {
        const assets = node('details', '', overview); assets.dataset.disclosure = 'creation-identity-logo';
        node('summary', t(canReviewLogo ? 'Review brand logo' : 'Brand logo'), assets).dataset.profileKey = 'creation-review-logo';
        if (s.candidate?.discoveryDomain) node('p', t('We found this logo on your website.'), assets);
        else if (canReviewLogo) button('Show logo candidate', assets, () => { void session.changeDiscovery('preview_logo'); }, 'creation-preview-logo');
        else node('p', t(s.brand.logo_url ? 'Your saved logo is shown above.' : 'No logo yet. Initials are shown.'), assets);
        if (s.candidate?.discoveryDomain && reviewable) {
          const img = node('img', '', assets); img.className = 'profile-logo-candidate';
          img.alt = t('Suggested logo'); img.src = `data:${s.candidate.mime_type};base64,${s.candidate.image_base64}`;
          const accept = button('Use this logo', assets, () => { void session.useLogo(); }, 'creation-use-logo');
          accept.className = 'fk-btn fk-btn-primary';
          accept.disabled ||= s.brand.logo_source === 'uploaded';
        }
        if (reviewable && record.domain && !s.brand.logo_url && !record.review?.logo) {
          button('Continue with initials', assets, () => { void session.changeDiscovery('initials'); }, 'creation-initials');
        }
        const upload = node('details', '', assets); upload.dataset.disclosure = 'creation-logo-upload';
        node('summary', t(s.brand.logo_url ? 'Change logo' : 'Upload a different logo'), upload);
        logo(upload, { showCandidate: false });
      }
      return overview;
    }
    function creationExcerpt(value) {
      if (typeof value === 'string') return value.trim();
      if (Array.isArray(value)) return value.slice(0, 4).map(creationExcerpt).filter(Boolean).join(' · ');
      if (object(value)) {
        const details = [value.name, value.note, value.description].map(creationExcerpt).filter(Boolean);
        return details.length ? details.join(' — ') : creationExcerpt(Object.values(value));
      }
      return '';
    }
    function creationInsight(parent, entry, label, updateBatch) {
      const { key, chapter, saved, value, unsaved, attention, draft, confirmed } = entry;
      const proposal = s.enrichment?.revision === s.brand.revision && s.enrichment.fields[key];
      const suggested = enrichment.isSuggestion(proposal);
      const active = creationField === key;
      const row = node('article', '', parent); row.className = 'creation-insight'; row.dataset.builderField = key;
      const summary = node('div', '', row); summary.className = 'creation-insight-summary';
      const copy = node('div', '', summary);
      const heading = node('h5', t(label), copy); heading.id = 'profile-builder-field-'+key;
      row.setAttribute('aria-labelledby', heading.id);
      const excerpt = creationExcerpt(saved ? value : suggested ? proposal.value : null);
      node('p', excerpt || t(FIELD_HELP[key]), copy).className = 'creation-insight-excerpt';
      const status = node('p', '', copy); status.className = 'creation-badge';
      const savedState = confirmed ? 'confirmed' : saved ? 'optionalSaved' : 'empty';
      const reviewStatus = attention ? 'attention' : draft ? 'draft' : null;
      if (unsaved) status.textContent = t('Unsaved changes');
      else if (!saved && !reviewStatus && s.laterFields[key]) status.textContent = t('Deferred for later');
      else if (!saved && suggested && !attention) {
        status.textContent = outcomeLabel(proposal); status.dataset.journeyState = 'draft';
      } else showJourneyState(status, saved ? savedState : reviewStatus || savedState, false);
      if (saved && reviewStatus) showJourneyState(node('p', '', copy), reviewStatus, false);
      if (s.readOnly && !saved) return;
      const close = () => {
        creationField = null; s.questions = null;
        render();
        container.querySelector(`[data-profile-key="builder-edit-${key}"]`)?.focus();
      };
      const action = s.readOnly ? 'View saved value' : unsaved ? 'Edit' : reviewStatus ? 'Review' : saved ? 'Edit' : 'Add';
      const toggle = button(active ? 'Close editor' : action, summary, () => {
        if (active) { close(); return; }
        creationField = key; s.questions = null;
        render();
        container.querySelector(`#creation-editor-${key} > h6`)?.focus();
      }, 'builder-edit-'+key);
      toggle.className = 'creation-secondary';
      toggle.setAttribute('aria-expanded', String(active));
      toggle.setAttribute('aria-label', `${t(active ? 'Close editor' : action)} · ${t(label)}`);
      if (!active) return;
      const editor = node('section', '', row); editor.className = 'creation-editor'; editor.id = 'creation-editor-'+key;
      const title = node('h6', t(s.readOnly ? 'Saved value' : 'Review and edit'), editor);
      title.tabIndex = -1; title.dataset.profileKey = 'creation-editor-title-'+key;
      toggle.setAttribute('aria-controls', editor.id);
      editor.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !s.pending) { event.preventDefault(); event.stopPropagation(); close(); }
      });
      const refreshEligibility = () => {
        refreshFieldEligibility(key, editor, session.enrichmentPlan(chapter));
        updateBatch();
      };
      renderBuilderField(entry, editor, session.enrichmentPlan(chapter), refreshEligibility, true);
      refreshEligibility();
    }
    function creationKnowledge(parent, model) {
      const byKey = new Map(model.fields.map(entry => [entry.key, entry]));
      const active = s.enrichment?.revision === s.brand.revision;
      const fields = s.enrichment?.fields || {};
      const reviewCount = active ? Object.values(fields).filter(enrichment.isReviewItem).length : 0;
      const layout = node('div', '', parent); layout.className = 'creation-knowledge';
      const brief = node('section', '', layout); brief.className = 'creation-card creation-summary';
      node('h4', t('Brand overview'), brief);
      const topics = node('section', '', layout); topics.className = 'creation-card creation-topics';
      node('h4', t('Explore by topic'), topics);
      const actions = node('div', '', parent); actions.className = 'creation-actions creation-phase-actions';
      const review = !s.readOnly && reviewCount
        ? button('Review and accept suggestions', actions, () => { void session.acceptAllEnrichment(); }, 'creation-review-batch') : null;
      const next = button('Continue to Brand DNA', actions, () => goToCreation(2), 'creation-next');
      function updateBatch() {
        const eligible = review ? session.enrichmentPlan().accepted.length : 0;
        if (review) {
          review.textContent = `${t('Review and accept suggestions')} (${eligible})`;
          review.disabled = !!s.pending || !!s.returning || !eligible;
          review.className = eligible ? 'fk-btn fk-btn-primary' : 'creation-secondary';
        }
        next.className = eligible ? 'creation-secondary' : 'fk-btn fk-btn-primary';
      }
      for (const [key, label] of CREATION_INSIGHTS) creationInsight(brief, byKey.get(key), label, updateBatch);
      const company = node('details', '', topics);
      company.className = 'creation-field-group'; company.dataset.disclosure = 'creation-group:identity';
      node('summary', t('Company identity'), company);
      creationIdentity(company, s.discovery || { revision: s.brand.revision });
      for (const [id, label, keys] of CREATION_TOPICS) {
        const group = node('details', '', topics);
        group.className = 'creation-field-group'; group.dataset.disclosure = 'creation-group:'+id;
        node('summary', t(label), group);
        for (const key of keys) creationInsight(group, byKey.get(key), FIELDS[key]?.[1] || { mission: 'Mission', vision: 'Vision', values: 'Values' }[key], updateBatch);
      }
      const audience = node('details', '', topics); audience.className = 'creation-field-group'; audience.dataset.disclosure = 'creation-group:audience_offers';
      node('summary', t('Audience & Offers'), audience);
      const offers = s.brand.brand_core.offers || s.discovery?.identity?.offering;
      if (meaningful(offers)) readable(offers, audience);
      button('Offers & Proof', audience, () => goToProfile(4), 'creation-open-offers').className = 'creation-secondary';
      updateBatch();
    }
    function renderCreation(expanded, focused, focusedTitle) {
      const phase = s.creationPhase, model = journeyState(), record = s.discovery;
      const stale = record && (record.stale || record.revision !== s.brand.revision);
      const draftReady = !s.readOnly && s.enrichment?.revision === s.brand.revision && Object.values(s.enrichment.fields).some(enrichment.isReviewItem);
      const labels = [
        s.discovering ? 'In progress' : stale ? 'Refresh available' : record?.issue ? 'Needs attention'
          : record?.research?.counts?.fetched ? 'Discoveries ready' : savedWebsite(s.brand) ? 'Saved website' : 'Ready to explore',
        draftReady ? 'Needs your review' : model.saved || model.optionalSaved ? 'Saved' : 'Ready to explore',
        JOURNEY_STATES[s.readOnly ? model.chapters.brand_dna.approved ? 'approved' : 'dnaReady' : model.chapters.brand_dna.status][1],
        JOURNEY_STATES[s.readOnly ? model.avatar ? 'approved' : avatarCanGenerate(model.dna) ? 'avatarReady' : 'avatarBlocked'
          : model.chapters.brand_avatar.status][1],
        model.avatar ? 'Ready to create' : 'Available to continue'
      ];
      const layout = node('div', '', container); layout.className = 'brand-creation';
      const rail = node('aside', '', layout); rail.className = 'creation-rail';
      const header = node('header', '', rail); header.className = 'creation-header';
      const mark = node('div', '', header); mark.className = 'creation-logo';
      root.FunklixBrandLogo.render(mark, s.brand, { label: t('Brand logo') });
      const identity = node('div', '', header);
      node('strong', s.brand.name, identity);
      if (savedWebsite(s.brand)) node('small', savedWebsite(s.brand), identity);
      const nav = node('nav', '', rail); nav.className = 'creation-nav'; nav.setAttribute('aria-label', t('Brand Creation Journey'));
      const steps = node('ol', '', nav);
      CREATION_PHASES.forEach((label, index) => {
        const item = node('li', '', steps);
        const control = button('', item, () => goToCreation(index), 'creation-phase-'+index);
        control.className = 'creation-step';
        node('span', String(index + 1), control).className = 'creation-step-icon';
        control.firstElementChild.setAttribute('aria-hidden', 'true');
        node('span', t(label), control).className = 'creation-step-label';
        control.setAttribute('aria-label', `${t(label)} · ${t(labels[index])}`);
        if (phase === index) control.setAttribute('aria-current', 'step');
      });
      button('Full Brand Profile', rail, () => goToProfile(0), 'creation-full-profile').className = 'creation-profile-link';
      const section = node('section', '', layout);
      section.className = 'creation-panel profile-section';
      section.dataset.creationPhase = phase;
      section.setAttribute('aria-labelledby', 'brand-creation-title');
      section.setAttribute('aria-busy', String(!!s.pending));
      const intro = node('header', '', section); intro.className = 'creation-intro';
      const position = t('Phase {current} of {total}').replace('{current}', phase + 1).replace('{total}', CREATION_PHASES.length);
      node('p', `${t('Brand Creation')} · ${position}`, intro).className = 'creation-position';
      const title = node('h3', t(CREATION_PHASES[phase]), intro);
      title.id = 'brand-creation-title'; title.dataset.sectionTitle = ''; title.tabIndex = -1;
      const subtitles = [
        record?.domain && !s.creationRescan ? 'Review what we found before shaping the rest of your brand.' : s.creationManual
          ? 'Describe what your company does, who it serves and what makes it special.'
          : 'Start with your website. We’ll explore your business and prepare your first brand insights.',
        'Review the details that will shape your brand’s personality.',
        'Give your team a shared sense of how your brand thinks, speaks and shows up.',
        'Give the personality you approved a face your team can recognize.',
        'Use what you’ve saved as the foundation for your next campaign.'
      ];
      node('p', t(subtitles[phase]), intro);
      if (s.readOnly) node('p', t('Your access is read-only'), section);
      if (phase === 0) {
        if (record?.domain && !s.creationRescan || s.readOnly) {
          if (stale) node('p', t('These discoveries use an earlier Brand Profile. Refresh research to review new suggestions.'), section);
          const overview = creationIdentity(section, { ...record, stale: !!stale });
          researchCoverage(overview);
          const actions = node('div', '', section); actions.className = 'creation-actions creation-phase-actions';
          const next = button('Continue to brand overview', actions, () => goToCreation(1), 'creation-next');
          next.className = overview.querySelector('[data-primary]') ? 'creation-secondary' : 'fk-btn fk-btn-primary';
          if (smartKit && !s.readOnly && !stale && record?.domain === savedWebsite(s.brand)) {
            button('Review website colors and fonts', actions, () => {
              goToProfile(SECTIONS.indexOf('Brand Assets'));
              smartKit.discover();
            }, 'creation-review-website-styles').className = 'creation-secondary';
          }
          if (!s.readOnly) button('Research again', actions, () => {
            s.creationRescan = true; s.creationManual = false; render();
            container.querySelector('.creation-form input')?.focus();
          }, 'creation-rescan').className = 'creation-secondary';
        } else if (!s.readOnly) {
          const card = node('div', '', section); card.className = 'creation-card creation-entry';
          node('h4', t(s.creationManual ? 'Start with a description' : 'Find your brand'), card);
          creationResearch(card);
        }
        if (s.discoveryError || record?.issue) {
          node('p', t(s.discoveryError || 'Website research was unsuccessful. Edit the website or use a brand description.'), section).setAttribute('role', 'alert');
          if (!s.readOnly && !s.creationManual && record?.domain && !s.creationRescan) {
            button('Use a short description', section, () => {
              s.creationRescan = true; s.creationManual = true; render();
              container.querySelector('.creation-form textarea')?.focus();
            }, 'creation-manual-recovery').className = 'creation-secondary';
          }
        }
        if (s.discovering && s.pending) {
          const progress = node('p', t(s.creationManual ? 'Preparing insights from your description…' :
            'Exploring public pages and preparing your discoveries…'), section);
          progress.className = 'creation-progress';
          button('Cancel discovery', section, () => session.cancelDiscovery(), 'creation-cancel-research').disabled = false;
        }
        if (!s.readOnly && !record?.domain && !s.creationRescan && !s.pending && s.creationManual && !meaningful(s.brand.brand_core.brandCore)) {
          button('Continue without research', section, () => goToCreation(1), 'creation-skip-site').className = 'creation-secondary';
        }
      } else if (phase === 1) creationKnowledge(section, model);
      else if (phase === 2) renderJourneyDna(section, model);
      else if (phase === 3) renderCreationAvatar(section, model);
      else {
        const handoff = node('section', '', section); handoff.className = 'creation-card creation-handoff';
        const summary = node('div', '', handoff);
        node('h4', s.brand.name, summary);
        const milestones = node('ul', '', summary);
        if (model.saved || model.optionalSaved) node('li', t('Brand insights saved'), milestones);
        if (model.chapters.brand_dna.approved) node('li', t('Brand DNA approved'), milestones);
        if (model.avatar) node('li', t('Brand Avatar approved'), milestones);
        if (!milestones.childElementCount) node('li', t('You can return to finish setting up your brand at any time.'), milestones);
        if (model.avatar) renderJourneyAvatarImage(handoff, model.avatar, { compact: true });
        const actions = node('div', '', section); actions.className = 'creation-actions creation-phase-actions';
        button('Open Brand Profile', actions, () => goToProfile(0), 'creation-handoff-profile').className = options.hasProject?.() ? 'creation-secondary' : 'fk-btn fk-btn-primary';
        button('Open Workspace', actions, () => { void options.onCreationContinue(); }, 'creation-open-workspace').className = options.hasProject?.() ? 'fk-btn fk-btn-primary' : 'creation-secondary';
      }
      if (phase < 2 && record && !record.id && !s.discovering) {
        node('p', t('These discoveries are available while this session is open.'), section).className = 'creation-meta';
      }
      const inlineAvatar = phase === 3 && (s.pending === 'Generating Brand Avatar…' || s.message && s.message === s.personalityErrors.avatar);
      const inlineField = phase === 1 && creationField && (s.pending && s.enrichmentField === creationField ||
        s.message && s.enrichmentFeedback[creationField] === s.message);
      if (!s.discovering && !inlineAvatar && !inlineField && (s.pending || s.message && s.message !== 'Review enrichment suggestions')) {
        node('p', t(s.pending || s.message), section).className = 'profile-feedback';
      }
      const footer = node('div', '', section); footer.className = 'creation-actions creation-footer';
      if (phase > 0) button('Back', footer, () => goToCreation(phase - 1), 'creation-back').className = 'creation-secondary';
      if (phase === 2 || phase === 3) {
        const nextLabel = phase === 2 ? 'Continue to Brand Avatar' : 'Continue to your workspace';
        const approved = phase === 2 ? avatarCanGenerate(model.dna) && !s.dnaDraft : model.avatar && !s.avatarDraft;
        const next = button(nextLabel, footer, () => {
          if (phase === 2 && s.pending === 'Reviewing brand consistency…') session.cancelConsistency();
          goToCreation(phase + 1);
        }, 'creation-next');
        if (phase === 2 && s.pending === 'Reviewing brand consistency…') next.disabled = false;
        next.className = approved ? 'fk-btn fk-btn-primary' : 'creation-secondary';
      }
      if (!s.readOnly && (s.syncRequired || s.revisionConflict)) button('Reload latest Brand', footer, () => { void session.reload(); });
      for (const disclosure of container.querySelectorAll('details[data-disclosure]')) {
        if (expanded.has(disclosure.dataset.disclosure) && disclosure.dataset.keepOpen === undefined) disclosure.open = expanded.get(disclosure.dataset.disclosure);
      }
      const status = [t(CREATION_PHASES[phase]), t(labels[phase]), t(s.discovering && s.pending ?
        s.creationManual ? 'Preparing insights from your description…' : 'Exploring public pages and preparing your discoveries…'
        : s.pending || s.message)].filter(Boolean).join('. ');
      if (announcement.textContent !== status) announcement.textContent = status;
      const target = [...container.querySelectorAll('[data-profile-key]')].find(n => n.dataset.profileKey === (focused || lastFocusKey));
      if (target && !target.disabled && target.getClientRects().length) { target.focus({ preventScroll: true }); lastFocusKey = null; }
      else if (!s.pending && (focusedTitle || focused || lastFocusKey)) { title.focus({ preventScroll: true }); lastFocusKey = null; }
      else if (s.pending && s.discovering && doc.activeElement === doc.body) container.querySelector('[data-profile-key="creation-cancel-research"]')?.focus();
    }
    function renderProfileNavigation() {
      const nav = node('nav', '', container);
      nav.className = 'profile-topic-nav';
      nav.setAttribute('aria-label', t('Brand Profile sections'));
      const label = node('label', t('Brand Profile sections'), nav);
      label.className = 'profile-topic-picker';
      const select = node('select', '', label);
      select.dataset.profileKey = 'profile-topic-picker';
      select.disabled = !!s.pending || !!s.returning;
      const list = node('ul', '', nav);
      for (const index of PROFILE_TOPICS) {
        const key = SECTIONS[index];
        const name = PROFILE_LABELS[index] || key;
        const option = node('option', t(name), select);
        option.value = String(index);
        const item = node('li', '', list);
        if (index === 7) item.className = 'profile-topic-divider';
        const link = button(name, item, () => goToProfile(index), key);
        if (index === s.section) link.setAttribute('aria-current', 'location');
      }
      select.value = String(s.section);
      select.addEventListener('change', () => goToProfile(Number(select.value)));
    }

    function pendingProfileReviews(model) {
      return !!(model.drafts || s.candidate || s.revisionConflict || s.syncRequired || s.reconciliationWarning
        || model.fields.some(field => field.attention && (s.enrichment?.fields[field.key] || s.proposalErrors[field.key]))
        || Object.keys(s.proposals).length || Object.values(s.enrichment?.fields || {}).some(enrichment.isReviewItem));
    }

    function fieldExcerpt(value) {
      const sample = Array.from(value).slice(0, 220).join('');
      return (sample.replace(/\s+\S*$/u, '') || sample)+'…';
    }

    function renderProfileOverview(section, model) {
      const core = s.brand.brand_core;
      const cards = node('div', '', section);
      cards.className = 'profile-overview-grid';
      function group(label, className) {
        const panel = node('section', '', cards);
        panel.className = className;
        node('h4', t(label), panel);
        return panel;
      }
      function card(label, parent, icon) {
        const item = node('article', '', parent);
        const heading = node('h5', t(label), item);
        if (icon !== undefined) sectionIcon(icon, heading);
        return item;
      }
      function openTopic(label, item, index, field) {
        button(label, item, () => {
          goToProfile(index, !field);
          if (field) container.querySelector('#profile-builder-field-'+field)?.focus();
        }, 'overview-open-'+(field || index)).classList.add('fk-btn-ghost');
      }
      const essentials = group('Brand essentials', 'profile-overview-essentials');
      const links = { brandCore: 'View brand description', valueProposition: 'View value proposition', personas: 'View audience' };
      for (const [key, label] of CREATION_INSIGHTS) {
        const field = model.fields.find(field => field.key === key);
        if (!field?.saved) continue;
        const item = card(label, essentials);
        if (field.confirmed) node('p', t('User-confirmed'), item).className = 'profile-overview-status';
        if (key === 'personas' && Array.isArray(field.value)) {
          const names = field.value.map(persona => persona?.name).filter(name => typeof name === 'string' && name.trim()).join(' · ');
          if (names && names.length <= 180) node('p', names, item);
        }
        const text = typeof field.value === 'string' ? field.value : '';
        if (text && text.length <= 220) node('p', text, item);
        else {
          if (text) node('p', fieldExcerpt(text), item).className = 'profile-overview-excerpt';
          const value = node('details', '', item);
          value.dataset.disclosure = 'overview-value:'+key;
          node('summary', t('View saved value'), value);
          readable(field.value, value);
        }
        openTopic(links[key], item, PROFILE_DESTINATIONS[field.chapter], key);
      }
      if (!essentials.querySelector('article')) {
        const empty = card('Start with your brand', essentials);
        node('p', t(s.readOnly ? 'No Brand summary has been saved yet.'
          : 'Explore your brand to get started, or add what you already know in Foundation.'), empty);
        button('Open Foundation', empty, () => goToProfile(FOUNDATION), 'overview-open-foundation').classList.add('fk-btn-ghost');
      }
      const personality = group('Brand personality', 'profile-overview-personality');
      const dna = card('Brand DNA', personality, 1);
      const approved = model.chapters.brand_dna.approved;
      const archetypes = [model.dna?.primaryArchetype, model.dna?.secondaryArchetype].filter(value => typeof value === 'string' && value.trim());
      node('p', t(approved ? 'Approved' : 'Review and approve your Brand DNA.'), dna).classList.toggle('profile-overview-status', approved);
      if (approved && archetypes.length) node('p', archetypes.map(t).join(' · '), dna).className = 'profile-overview-archetypes';
      if (approved && typeof model.dna.personality === 'string' && model.dna.personality.trim()) {
        if (model.dna.personality.length <= 220) node('p', model.dna.personality, dna);
        else {
          const description = node('details', '', dna);
          node('summary', t('View saved value'), description);
          readable(model.dna.personality, description);
        }
      }
      openTopic('Explore Brand DNA', dna, 1);
      const avatar = card('Brand Avatar', personality, 6);
      if (model.avatar) {
        node('p', t('Approved'), avatar).className = 'profile-overview-status';
        const portrait = node('div', '', avatar); portrait.className = 'profile-overview-portrait';
        renderJourneyAvatarImage(portrait, model.avatar, { compact: true });
      } else {
        node('p', t(!s.readOnly && s.avatarDraft ? 'Draft to review'
          : avatarCanGenerate(core.brandDNA) ? 'Create a portrait from your approved Brand DNA.'
          : 'Approve Brand DNA to create a portrait.'), avatar);
      }
      openTopic(model.avatar ? 'Meet your Avatar' : 'Open Brand Avatar', avatar, 6);
      if (!s.readOnly && pendingProfileReviews(model)) {
        const attention = node('aside', '', section);
        attention.className = 'profile-overview-attention';
        const copy = node('div', '', attention);
        node('h4', t('Brand items to review'), copy);
        node('p', t('There are drafts or changes to review.'), copy);
        button('Open review', attention, () => goToProfile(10), 'overview-open-review');
      }
    }

    function renderProfileFoundation(section, model) {
      const basics = node('details', '', section);
      basics.dataset.disclosure = 'foundation-basics';
      node('summary', t('Brand Basics'), basics);
      textField('Brand name', s.name, basics, value => { s.name = value; });
      textField('Website', s.website, basics, value => {
        s.website = value; s.proposals = {}; s.candidate = null; s.analysis = 'Not analyzed'; s.research = null;
      });
      renderBuilderFields('brand_foundation', section, model, true);
      fields('Foundation', section, 'founder_story');
      researchEntry(section);
      if (!s.readOnly) {
        const legacy = node('details', '', section);
        legacy.className = 'profile-legacy-research'; legacy.dataset.disclosure = 'legacy-website-tools';
        node('summary', t('Legacy website tools'), legacy);
        node('p', t('Legacy website analysis may save empty fields automatically. Use Research my brand for reviewed drafts.'), legacy);
        button('Analyze website', legacy, () => { void session.analyze(); });
        button('Prepare enrichment draft', legacy, () => {
          requestEnrichment({description:s.core.brandCore || '', ...(s.website.trim() ? {domainUrl:s.website} : {})});
        });
      }
    }

    function render() {
      lastKitFocus = doc.activeElement?.dataset?.kitKey || (!s.pending && lastKitFocus);
      const focused = doc.activeElement?.dataset?.profileKey || (s.pending ? lastFocusKey : null);
      const focusedTitle = doc.activeElement && container.querySelector('[data-section-title]') === doc.activeElement;
      if (focused) lastFocusKey = focused;
      const expanded = hasRendered ? new Map([...container.querySelectorAll('details[data-disclosure]')].map(n => [n.dataset.disclosure, n.open])) : new Map();
      hasRendered = true;
      options.onBusy?.(!!s.pending || !!s.returning);
      for (const child of [...container.children]) if (child !== announcement) child.remove();
      container.classList.add('guided-brand-profile');
      container.classList.toggle('profile-builder-active', !!s.builder && s.creationPhase === null); container.setAttribute('aria-busy', String(!!s.pending && s.creationPhase === null));
      container.classList.toggle('profile-creation-active', s.creationPhase !== null);
      container.classList.toggle('profile-topics-active', !s.builder && s.creationPhase === null);
      if (s.creationPhase !== null) {
        renderCreation(expanded, focused, focusedTitle);
        return;
      }
      const step = BUILDER.find(([id]) => id === s.builder);
      const model = journeyState();
      const header = node('section', '', container); header.className = 'profile-header';
      const mark = node('div', '', header); mark.className = 'profile-logo'; root.FunklixBrandLogo.render(mark, s.brand, { label: t('Brand logo') });
      const identity = node('div', '', header); identity.className = 'profile-identity';
      node('p', t('Brand Profile'), identity).className = 'profile-header-label';
      node('h3', s.brand.name, identity);
      const domain = savedWebsite(s.brand);
      if (domain) {
        const site = node('p', domain, identity); site.className = 'profile-website';
      }
      const draftSite = node('p', '', identity); draftSite.className = 'profile-website-draft';
      updateWebsiteDraft = () => {
        const entered = s.researchEntry.domain.trim();
        draftSite.textContent = entered && normalizedSite(entered) !== normalizedSite(domain) ? t('Research website (not saved):') + ' ' + entered : '';
        draftSite.hidden = !draftSite.textContent;
      };
      function normalizedSite(value) { try { return website(value); } catch { return value; } }
      updateWebsiteDraft();
      const statuses = node('ul', '', identity);
      statuses.className = 'profile-header-statuses';
      if (model.chapters.brand_dna.approved) node('li', t('Brand DNA approved'), statuses);
      if (model.avatar) node('li', t('Brand Avatar approved'), statuses);
      if (s.readOnly) node('li', t('Your access is read-only'), statuses);
      statuses.hidden = !statuses.children.length;
      const creation = creationEntry(s.brand, s.creationResume);
      const openCreation = button(s.readOnly ? 'View Brand Creation' : 'Explore your brand', header,
        () => goToCreation(creation.phase), 'open-brand-creation');
      openCreation.className = 'fk-btn fk-btn-primary profile-explore';
      const updateNavigation = step && renderBuilderNavigation(container);
      if (!step) renderProfileNavigation();
      else {
        const states = model.sections;
        const sidebar = node('aside', '', container); sidebar.className = 'profile-builder-sidebar';
        const nav = node('nav', '', sidebar); nav.className = 'profile-legacy-nav'; nav.setAttribute('aria-label', t('Brand Profile sections'));
        const navBrowser = node('details', '', nav); navBrowser.className = 'profile-nav-browser'; navBrowser.dataset.disclosure = 'navigation-browser';
        node('summary', t('Full Brand Profile'), navBrowser);
        const groups = [ ['Overview', [0]], ['Brand Foundation', []], ['Audience & Positioning', [2,4]], ['Voice & Messaging', [3]], ['Brand Identity & AI', [1,5,6]], ['Knowledge & Workspace', [7,8,9,10]] ];
        const destinations = new Map();
        for (const [label, indices] of groups) {
          const group = node('details', '', navBrowser); group.className = 'profile-nav-group'; group.dataset.disclosure = 'navigation-group:'+label; group.open = true;
          node('summary', t(label), group);
          if (!indices.length) {
            const link = node('a', t('Foundation & Founder Story'), group); link.href = '#profile-foundation'; link.dataset.profileKey = 'foundation-navigation';
            link.addEventListener('click', event => {
              event.preventDefault();
              goToProfile(FOUNDATION);
              const founder = container.querySelector('.profile-founder');
              founder?.setAttribute('open', '');
              founder?.querySelector('summary')?.focus();
            });
          }
          for (const index of indices) destinations.set(index, group);
        }
        SECTIONS.slice(0, FOUNDATION).forEach((key, index) => {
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
          b.setAttribute('aria-current', 'false');
        });
      }
      const section = node('section', '', container); section.className = 'profile-section';
      if (!step) section.dataset.profileTopic = String(s.section);
      const intro = step ? node('header', '', section) : section;
      let chapterState, chapterCounts, progression, updateReview;
      if (step) {
        intro.className = 'profile-chapter-header';
        section.dataset.chapter = step[0];
        node('p', countLabel('Chapter {count} of {total}', BUILDER.indexOf(step) + 1).replace('{total}', BUILDER.length), intro).className = 'profile-chapter-number';
      }
      const journeyHeadings = { brand_dna: 'Discover your brand’s personality 🧬', brand_avatar: 'Meet your brand ✨', review: 'Your brand is coming to life ✨' };
      const title = node('h3', t(step ? journeyHeadings[step[0]] || step[1] : PROFILE_LABELS[s.section] || SECTIONS[s.section]), intro); title.tabIndex = -1; title.dataset.sectionTitle = 'true';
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
        renderProfileOverview(section, model);
      } else if (s.section === FOUNDATION) {
        renderProfileFoundation(section, model);
      } else if (Object.hasOwn(PROFILE_CHAPTERS, s.section)) {
        const chapter = PROFILE_CHAPTERS[s.section];
        if (s.section === 5) renderVisualAssets(section, model);
        if (s.section === 2) {
          if (meaningful(s.core.audiences)) readable(s.core.audiences, section);
          if (meaningful(s.core.positioning)) readable(s.core.positioning, section);
          for (const type of ['audience', 'icp']) {
            const tile = s.core.customTiles?.find(tile => tile.moduleType === type);
            if (meaningful(tile?.content)) {
              node('h4', t(options.moduleDefinition(type).label), section);
              readable(tile.content, section);
            }
          }
        }
        renderBuilderFields(chapter, section, model, true);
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
          if (!s.readOnly && s.dnaDraft) button('Review Brand DNA draft', section, () => goToProfile(1), 'review-open-brand_dna');
          if (!s.readOnly && s.avatarDraft) button('Review Brand Avatar draft', section, () => goToProfile(6), 'review-open-brand_avatar');
          if (!s.readOnly && s.candidate) logo(section, { candidateOnly: true });
          if (!s.candidate && !s.dnaDraft && !s.avatarDraft && !s.enrichment && !Object.keys(s.proposals).length) {
            node('p', t('No pending Brand reviews.'), section);
          }
        } else {
          node('p', `${t('Website analysis')}: ${t(s.analysis)}`, savedReview);
          logo(savedReview);
        }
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
        renderJourneyDna(section, model);
        if (meaningful(s.brand.brand_core.personality)) {
          const notes = node('details', '', section);
          node('summary', t('Saved personality notes'), notes);
          readable(s.brand.brand_core.personality, notes);
        }
      } else if (s.section === 6) {
        renderJourneyAvatar(section, model);
      } else if (SECTIONS[s.section] === 'Team and permissions') { options.renderTeam?.(section, s.brand);
        if (!s.brand.access.canManageBrandMembers) node('p', t('Your access is read-only'), section);
      } else if (SECTIONS[s.section] === 'Campaign Sync') {
        node('p', t('Campaign snapshots change only after an explicit campaign update.'), section);
        if (options.hasSnapshot?.()) button('Campaign Brand Snapshot', section, () => options.onSnapshot());
      } else fields(SECTIONS[s.section], section);
      if (s.questions && !step && !Object.hasOwn(PROFILE_CHAPTERS, s.section)) {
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
        else if (!s.dirty) save.className = 'fk-btn fk-btn-secondary';
        button(s.syncRequired || s.reconciliationWarning ? 'Reload saved Brand' : 'Reload latest Brand', actions, () => { void session.reload(); });
      }
      if (!s.readOnly && s.dirty) button('Discard profile changes', actions, () => { discardProfile(); render(); }, 'discard-profile-changes');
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
      if (s.section !== 9 && options.hasSnapshot?.()) button('Campaign Brand Snapshot', actions, () => options.onSnapshot());
      button('Advanced options', actions, () => options.onAdvanced(session)).classList.toggle('fk-btn-ghost', !step);
      [...container.querySelectorAll('details')].forEach((n, i) => {
        n.dataset.disclosure ||= n.className + ':' + (n.closest('[data-field]')?.dataset.field || n.querySelector('summary')?.textContent || i);
        if (expanded.has(n.dataset.disclosure) && n.dataset.keepOpen === undefined) n.open = expanded.get(n.dataset.disclosure);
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
        const field = /^(?:suggest|questions|accept-enrichment|reject-enrichment|postpone-enrichment)-(.+)$/.exec(restoreKey)?.[1];
        if (s.questions && restoreKey.startsWith('questions-')) container.querySelector('.profile-question-guide textarea')?.focus();
        else if (target && !target.disabled) target.focus();
        else if (!s.pending) {
          const fallback = (field && container.querySelector('#profile-builder-field-'+field))
            || container.querySelector('.profile-proposal textarea');
          (fallback || title).focus();
        }
        if (!s.pending) lastFocusKey = null;
      } else if (focusedTitle) title.focus({ preventScroll: true });
      else if (!s.pending && lastKitFocus) {
        const target = [...container.querySelectorAll('[data-kit-key]')].find(item => item.dataset.kitKey === lastKitFocus);
        if (target && !target.disabled) target.focus({ preventScroll: true });
        else if (lastKitFocus === 'save-brand-kit') title.focus({ preventScroll: true });
        lastKitFocus = null;
      }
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
    if (!s.builder && s.creationPhase === null && doc.activeElement?.id === 'brand-workspace-detail-title') {
      container.querySelector('[data-section-title]')?.focus({ preventScroll: true });
    }
    function discardProfile() {
      smartKit?.reset();
      session.discard();
    }
    return { ...session, discard: discardProfile, render: renderSafely, invalidate() { smartKit?.invalidate(); learnings?.invalidate(); session.invalidate(); options.onBusy?.(false); } };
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
  return Object.freeze({ SECTIONS, FIELDS, profileSection, readiness, confirmedValue, acceptedAvatar, creationEntry, reviewDialog, avatarErrorMessage, avatarErrorReference, validGeneratedAvatarUrl, resolveEntry, meaningful, website, filteredSuggestions, validCandidate, createSession, mount, leaveDialog });
}));

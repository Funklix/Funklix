const { resolveGenerationBrand } = require('./_brand-generation-access');
const { randomUUID } = require('node:crypto');
const { uploadImageBuffer } = require("./_image-storage");
const { buildBrandBrainContext } = require("./_brand-brain-context");

function cleanText(value = "", maxLength = 900) {
  const rawValue = value && typeof value === "object" ? JSON.stringify(value) : value;
  const text = String(rawValue || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trim()}…` : text;
}

function cleanList(value = [], maxItems = 8) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => cleanText(item, 220))
    .filter(Boolean)
    .slice(0, maxItems);
}

function buildAvatarPrompt({ brandBrainData = {}, brandDNA = {}, optionalUserDirection = "", brandBrainContext, transparent }) {
  const brandAssets = brandBrainData?.brandAssets && typeof brandBrainData.brandAssets === "object" ? brandBrainData.brandAssets : {};
  const primaryArchetype = cleanText(brandDNA.primaryArchetype, 80) || "brand personality";
  const secondaryArchetype = cleanText(brandDNA.secondaryArchetype, 80) || "supporting brand energy";
  const colors = cleanList(brandAssets.colors, 8).join(", ") || "brand-appropriate accent colors";
  const tone = cleanList(brandBrainData.toneOfVoice, 8).join(", ") || "brand-appropriate tone";
  const messagingPillars = cleanList(brandBrainData.messagingPillars, 8).join("; ") || "not provided";
  const valueProposition = cleanText(brandBrainData.valueProposition, 500) || "not provided";
  const recommendedVisualDirection = cleanText(brandDNA.recommendedVisualDirection, 700) || "not provided";
  const recommendedVoice = cleanText(brandDNA.recommendedVoice, 500) || "not provided";
  const domain = cleanText(brandAssets.domain || brandBrainData.website || brandBrainData.domain, 220) || "not provided";
  const userDirection = cleanText(optionalUserDirection, 600);
  const companyName = cleanText(brandBrainData.brandName || brandBrainData.name || brandAssets.name, 160) || "not provided";

  return `Create a Brand Avatar image that visualizes the brand personality.

Brand DNA:
- Primary archetype: ${primaryArchetype}
- Secondary archetype: ${secondaryArchetype}
- Reasoning: ${cleanText(brandDNA.reasoning, 700) || "not provided"}
- Recommended voice: ${recommendedVoice}
- Recommended visual direction: ${recommendedVisualDirection}

Brand inputs:
- Company name: ${companyName}
- Brand colors: ${colors}
- Tone of voice: ${tone}
- Messaging pillars: ${messagingPillars}
- Value proposition: ${valueProposition}
- Website/domain or brand asset signal: ${domain}
${userDirection ? `- User direction: ${userDirection}` : ""}

${brandBrainContext.text}

Image requirements:
- Semi-realistic symbolic brand figure, not a mascot and not a logo.
- The avatar should face camera or use a confident 3/4 view.
- Emotionally expressive, suitable as an identity card / AI assistant avatar.
- Strongly aligned with the primary archetype and subtly influenced by the secondary archetype.
- Use brand colors and recommended visual direction as styling influence.
- Premium editorial quality, polished lighting, clear silhouette and centered composition.
- ${transparent ? "Isolate the figure against full transparency. Keep the edges clean and omit scenery, backdrop and cast shadow." : "Use a restrained studio background."}
- Make it reusable for Brand Brain identity, AI Review comments, and future AI workflow anchors.

Avoid:
- Mascot, cartoon mascot, logo, emblem-only design, celebrity, identifiable real person, watermark, UI mockup, app screenshot, text-heavy image, typography, letters, numbers, labels, speech bubbles.
- Do not depict an actual customer, founder, employee, or public figure.

Final image style: semi-realistic symbolic figure, modern brand identity avatar, expressive but professional.`;
}

// OpenAI retired gpt-image-1 on 2026-10-23. See the migration rationale in docs/design.
const AVATAR_MODEL = 'gpt-image-2.5-sunburst';
const PROVIDER_TIMEOUT_MS = 150_000;
const STORAGE_TIMEOUT_MS = 25_000;
const MAX_PNG_BYTES = 16 * 1024 * 1024;
const PNG_START = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PNG_END = Buffer.from('0000000049454e44ae426082', 'hex');

function decodeProviderPng(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_PNG_BYTES / 3) * 4) return null;
  const buffer = Buffer.from(value, 'base64');
  if (buffer.length < 45 || buffer.length > MAX_PNG_BYTES || buffer.toString('base64') !== value) return null;
  if (!buffer.subarray(0, PNG_START.length).equals(PNG_START) || !buffer.subarray(-PNG_END.length).equals(PNG_END)
    || !buffer.readUInt32BE(16) || !buffer.readUInt32BE(20)) return null;
  // Require bounded chunks and image data before the already checked IEND.
  const end = buffer.length - PNG_END.length;
  let offset = 33; // First byte after the PNG signature and complete IHDR chunk.
  let hasImageData = false;
  while (offset < end) {
    if (offset + 12 > end) return null;
    const length = buffer.readUInt32BE(offset);
    if (offset + length + 12 > end) return null;
    if (length && buffer.toString('ascii', offset + 4, offset + 8) === 'IDAT') hasImageData = true;
    offset += length + 12;
  }
  return hasImageData ? buffer : null;
}

function safeImageUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/\\]/.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

function createHandler({
  resolveBrand = resolveGenerationBrand,
  requestImage = (...args) => fetch(...args),
  uploadImage = uploadImageBuffer,
  env = process.env,
  deadline = ms => AbortSignal.timeout(ms),
  logDiagnostic = event => console.info('brand_avatar', JSON.stringify(event))
} = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ code: 'METHOD_NOT_ALLOWED' });
    const requestId = randomUUID();
    res.setHeader?.('X-Request-ID', requestId);
    res.setHeader?.('Cache-Control', 'private, no-store');
    const started = Date.now();
    const client = new AbortController();
    const cancel = () => client.abort();
    req.once?.('aborted', cancel);
    res.once?.('close', cancel);
    if (req.aborted || res.destroyed) cancel();

    let stage = 'authorization';
    let providerStatus;
    let providerRequestId;
    const record = code => {
      try { logDiagnostic({ requestId, stage, code, elapsedMs: Date.now() - started, providerStatus, providerRequestId }); }
      catch { /* Diagnostics cannot interrupt generation. */ }
    };
    const fail = (status, code, retryable = false) => {
      record(code);
      if (!res.destroyed) return res.status(status).json({ code, requestId, retryable });
    };
    const cancelled = () => fail(408, 'REQUEST_CANCELLED', true);

    try {
      let input;
      try { input = await resolveBrand(req, res); }
      catch { return fail(503, 'DATABASE_UNAVAILABLE', true); }
      if (!input) return;
      if (client.signal.aborted) return cancelled();

      stage = 'prerequisite';
      const { boardId = '', brandBrainData = {}, brandDNA = {}, optionalUserDirection = '' } = input;
      if (typeof brandDNA?.primaryArchetype !== 'string' || !brandDNA.primaryArchetype.trim() || brandDNA.userApproved !== true) {
        return fail(400, 'AVATAR_DNA_REQUIRED');
      }

      stage = 'configuration';
      const apiKey = env.OPENAI_API_KEY?.trim();
      if (!apiKey) return fail(503, 'PROVIDER_NOT_CONFIGURED');
      if (!env.BLOB_READ_WRITE_TOKEN?.trim() && !(env.BLOB_STORE_ID?.trim() && (env.VERCEL_OIDC_TOKEN?.trim() || req.headers?.['x-vercel-oidc-token']))) {
        return fail(503, 'AVATAR_STORAGE_NOT_CONFIGURED');
      }

      stage = 'prompt';
      const transparent = env.BRAND_AVATAR_OPAQUE_FALLBACK !== 'true';
      const brandBrainContext = buildBrandBrainContext(boardId, brandBrainData);
      const prompt = buildAvatarPrompt({ brandBrainData, brandDNA, optionalUserDirection, brandBrainContext, transparent });
      const logoAsset = brandBrainData?.brandAssets?.logoAsset;
      const logoAvailable = !!brandBrainData?.brandAssets?.logo && logoAsset?.status === 'persisted';

      stage = 'provider';
      const providerDeadline = deadline(PROVIDER_TIMEOUT_MS);
      const signal = AbortSignal.any([client.signal, providerDeadline]);
      const providerFailure = (status = 502, code = 'PROVIDER_UNAVAILABLE') => {
        if (client.signal.aborted) return cancelled();
        if (providerDeadline.aborted) return fail(504, 'PROVIDER_TIMEOUT', true);
        return fail(status, code, true);
      };
      let response;
      try {
        response = await requestImage('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: AVATAR_MODEL, prompt, size: '1024x1024', quality: 'high', output_format: 'png', n: 1,
            ...(transparent ? { background: 'transparent' } : {}) }),
          signal
        });
      } catch { return providerFailure(); }

      if (signal.aborted) return providerFailure();
      providerStatus = response.status;
      const upstreamId = response.headers?.get('x-request-id');
      if (/^req_[A-Za-z0-9_-]{1,120}$/.test(upstreamId || '')) providerRequestId = upstreamId;
      if (!response.ok) {
        // Release the upstream body without reading or logging provider error details.
        void response.body?.cancel().catch(() => {});
        if (providerStatus === 401 || providerStatus === 403) return fail(502, 'PROVIDER_AUTH_FAILED');
        if (providerStatus === 404) return fail(502, 'AVATAR_MODEL_UNAVAILABLE');
        if (providerStatus === 429) return fail(429, 'PROVIDER_RATE_LIMITED', true);
        if (providerStatus === 408 || providerStatus === 504) return fail(504, 'PROVIDER_TIMEOUT', true);
        if (providerStatus >= 400 && providerStatus < 500) return fail(502, 'AVATAR_REQUEST_REJECTED');
        return providerFailure();
      }

      stage = 'provider_response';
      let data;
      try { data = await response.json(); }
      catch { return providerFailure(502, 'INVALID_PROVIDER_RESPONSE'); }
      if (signal.aborted) return providerFailure();
      if (!Array.isArray(data?.data)) return fail(502, 'INVALID_PROVIDER_RESPONSE', true);
      const buffer = decodeProviderPng(data.data[0]?.b64_json);
      if (!buffer) return fail(502, 'AVATAR_IMAGE_INVALID', true);

      stage = 'storage';
      const storageSignal = AbortSignal.any([client.signal, deadline(STORAGE_TIMEOUT_MS)]);
      let uploaded;
      try { uploaded = await uploadImage({ buffer, mimeType: 'image/png', prefix: 'brand-avatar', signal: storageSignal }); }
      catch {
        if (client.signal.aborted) return cancelled();
        return fail(502, 'AVATAR_PERSISTENCE_FAILED', true);
      }
      if (client.signal.aborted) return cancelled();
      if (storageSignal.aborted) return fail(502, 'AVATAR_PERSISTENCE_FAILED', true);
      if (!safeImageUrl(uploaded?.imageUrl)) return fail(502, 'AVATAR_STORAGE_URL_INVALID', true);

      record('AVATAR_DRAFT_READY');
      return res.status(200).json({
        imageUrl: uploaded.imageUrl,
        prompt,
        logoReference: { available: logoAvailable, used: false, reason: logoAvailable ? 'generation_endpoint_has_no_image_reference_input' : 'no_persisted_logo' },
        generatedAt: new Date().toISOString()
      });
    } catch {
      return fail(500, 'AVATAR_GENERATION_FAILED', true);
    } finally {
      req.off?.('aborted', cancel);
      res.off?.('close', cancel);
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;

// Preserve the handler's authentication and authorization before guarding database writes.
module.exports = require('./_write-maintenance').withMaintenanceResponse(module.exports);

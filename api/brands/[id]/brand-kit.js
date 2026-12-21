'use strict';

const { randomUUID } = require('node:crypto');
const kit = require('../../../brand-kit-contract');
const { getSessionUser } = require('../../_auth-session');
const { authorize } = require('../../enrich-brand-profile');
const { pool } = require('../../_brands-storage');
const { getBrandAccess } = require('../../_brand-access');
const { validateIdentityRow, compareIdentityToSessionEmail } = require('../../_app-identity');
const { withMaintenanceResponse } = require('../../_write-maintenance');
const media = require('../../_brand-kit-media');
const website = require('../../_brand-kit-discovery');

async function readAccess(db, brandId, user, brandAccess = getBrandAccess) {
  const { brand, access } = await brandAccess(brandId, user);
  if (!brand?.workspace_id || !access.canReadBrand) throw media.error('PERMISSION_DENIED', 403);
  const email = user.email.trim().toLowerCase();
  const identity = validateIdentityRow((await db.query(
    'SELECT id, canonical_email, status, revision FROM public.app_identities WHERE canonical_email=$1 ORDER BY id LIMIT 2',
    [email])).rows);
  if (!identity.ok || !compareIdentityToSessionEmail(identity, email).ok) throw media.error('PERMISSION_DENIED', 403);
  const accepted = (await db.query(`SELECT m.role FROM public.workspace_memberships m
    JOIN public.workspaces w ON w.id=m.workspace_id
    WHERE m.workspace_id=$1 AND m.identity_id=$2 AND m.status='accepted' AND w.status='active'`,
  [brand.workspace_id, identity.identityId])).rows[0];
  if (!accepted) throw media.error('PERMISSION_DENIED', 403);
  return access;
}

function createHandler(deps = {}) {
  const db = deps.db || pool;
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ code: 'METHOD_NOT_ALLOWED' });
    const user = (deps.session || getSessionUser)(req);
    if (!user?.email) return res.status(401).json({ code: 'AUTHENTICATION_REQUIRED' });
    const brandId = req.query?.id;
    const uuid = value => typeof value === 'string' && kit.UUID.test(value);
    if (!uuid(brandId)) return res.status(422).json({ code: 'INVALID_INPUT' });
    const email = user.email.trim().toLowerCase();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    req.once?.('aborted', cancel);
    res.once?.('close', cancel);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(14000)]);
    try {
      if (req.method === 'GET') {
        const id = req.query?.media;
        if (!uuid(id)) throw media.error('INVALID_INPUT', 422);
        const access = await (deps.readAccess || readAccess)(db, brandId, user);
        const result = await (deps.read || media.read)(db, brandId, id, email, access.canEditCanonicalBrand);
        if (!result) throw media.error('BRAND_KIT_MEDIA_UNAVAILABLE', 404);
        res.setHeader('Content-Type', result.mime_type);
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        return res.status(200).send(result.content);
      }
      const body = req.body;
      const fields = { discover: [], reference: ['url', 'type'], upload: ['mediaId', 'mime', 'base64'] };
      const common = ['action', 'workspaceId', 'revision'];
      if (!body || !Object.hasOwn(fields, body.action) || !uuid(body.workspaceId) || !Number.isSafeInteger(body.revision)
        || body.revision < 1 || Object.keys(body).length !== common.length + fields[body.action].length
        || ![...common, ...fields[body.action]].every(key => Object.hasOwn(body, key))) throw media.error('INVALID_INPUT', 422);
      const access = client => (deps.authorize || authorize)({ brandId, workspaceId: body.workspaceId, revision: body.revision }, user, { client });
      const brand = await access();
      let payload;
      if (body.action === 'discover') {
        const url = brand.brand_core?.brandAssets?.domain || brand.brand_core?.website || brand.domain;
        if (!url) throw media.error('WEBSITE_REQUIRED', 422);
        const requestId = randomUUID();
        res.setHeader('X-Brand-Kit-Discovery-Id', requestId);
        try {
          payload = await (deps.discover || website.discover)(url, deps.website, signal);
          if (!Array.isArray(payload?.colors) || !Array.isArray(payload?.fonts)
            || payload.colors.length > 10 || payload.fonts.length > 10
            || !payload.colors.every(kit.discoveryColor) || !payload.fonts.every(kit.discoveryFont)
            || kit.publicLink(payload.sourceUrl) !== payload.sourceUrl) {
            throw Object.assign(new Error('Invalid discovery response'), { discoveryIssue: { category: 'service', stage: 'response_validation' } });
          }
          payload = website.withReviewedEvidence(payload, brand.brand_core);
          if (payload.diagnostics?.warnings?.length) {
            const { pageResponse, warnings, stylesheetAttempts, stylesheetResponses } = payload.diagnostics;
            console.info('brand_kit_discovery_partial', {
              requestId, outcome: payload.outcome, pageResponse, warnings, stylesheetAttempts, stylesheetResponses,
              colorCandidatesRetained: payload.colors.length, fontCandidatesRetained: payload.fonts.length
            });
          }
        } catch (error) {
          const issue = error.discoveryIssue || website.discoveryIssue(error, 'response_validation', signal);
          console.info('brand_kit_discovery_failed', { requestId, ...issue });
          return res.status(issue.category === 'service' ? 503 : issue.category === 'timeout' ? 504 : 422)
            .json({ code: 'WEBSITE_DISCOVERY_FAILED', issue, requestId });
        }
      } else if (body.action === 'reference') {
        if (!['image', 'page'].includes(body.type)) throw media.error('INVALID_INPUT', 422);
        payload = await (deps.reference || website.reference)(body.url, body.type, deps.website, signal);
      } else {
        if (!uuid(body.mediaId)) throw media.error('INVALID_INPUT', 422);
        const bytes = media.uploadBuffer(body.base64, body.mime);
        await (deps.stage || media.stage)(db, { brandId, id: body.mediaId, email, mime: body.mime, bytes, reauthorize: access, signal });
        payload = { mediaId: body.mediaId };
      }
      await access();
      signal.throwIfAborted();
      return res.status(200).json({ version: kit.VERSION, ...payload });
    } catch (error) {
      const safe = new Map([
        ['INVALID_URL', 422], ['unsafe_destination', 422], ['WEBSITE_REQUIRED', 422], ['INVALID_INPUT', 422],
        ['INVALID_CONTEXT', 422], ['AUTHENTICATION_REQUIRED', 401], ['PERMISSION_DENIED', 403], ['STALE_UPDATE', 409],
        ['BRAND_KIT_MEDIA_UNAVAILABLE', 404], ['INVALID_BRAND_KIT_IMAGE', 422], ['BRAND_KIT_MEDIA_LIMIT', 422],
        ['TENDRA_WRITE_MAINTENANCE', 503]
      ]);
      if (safe.has(error.code)) return res.status(safe.get(error.code)).json({ code: error.code });
      if (req.body?.action === 'discover' && signal.aborted) {
        return res.status(504).json({ code: 'WEBSITE_DISCOVERY_FAILED', issue: { category: 'timeout', stage: 'response_validation' } });
      }
      return res.status(503).json({ code: 'BRAND_KIT_UNAVAILABLE' });
    } finally {
      req.off?.('aborted', cancel);
      res.off?.('close', cancel);
    }
  };
}
module.exports = withMaintenanceResponse(createHandler());
module.exports.createHandler = createHandler;

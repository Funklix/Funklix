'use strict';

const { getSessionUser } = require('../../_auth-session');
const { authorize } = require('../../enrich-brand-profile');
const { pool } = require('../../_brands-storage');
const { isBrandId } = require('../../_brand-access');
const discovery = require('../../_brand-discovery');
const { retrievePublicImage } = require('../../_website-image-retrieval');
const { createHash } = require('node:crypto');

module.exports = require('../../_write-maintenance').withMaintenanceResponse(async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ code: 'METHOD_NOT_ALLOWED' });
  const user = getSessionUser(req);
  if (!user?.email) return res.status(401).json({ code: 'AUTHENTICATION_REQUIRED' });
  const { id, workspaceId, revision } = req.query || {};
  const access = () => authorize({ brandId: id, workspaceId, revision: Number(revision) }, user);
  const controller = new AbortController(), cancel = () => controller.abort();
  req.once?.('aborted', cancel);
  res.once?.('close', cancel);
  try {
    const brand = await access();
    const record = await discovery.read(pool, brand);
    if (req.method === 'GET') {
      await access();
      return res.status(200).json({ discovery: record });
    }
    const { action, discoveryId } = req.body || {};
    if (!isBrandId(discoveryId) || !['preview_logo', 'initials'].includes(action)) {
      return res.status(422).json({ code: 'INVALID_INPUT' });
    }
    if (!record || record.id !== discoveryId || record.stale) return res.status(409).json({ code: 'STALE_UPDATE' });
    if (action === 'initials') {
      if (brand.logo_object_path) return res.status(409).json({ code: 'STALE_UPDATE' });
      const saved = await discovery.review(pool, brand, discoveryId, { logo: 'initials', logoRevision: Number(brand.logo_revision) });
      await access();
      return saved ? res.status(200).json({ ok: true }) : res.status(409).json({ code: 'STALE_UPDATE' });
    }
    if (!record.candidate) return res.status(404).json({ code: 'LOGO_NOT_FOUND' });
    let image;
    try {
      image = await retrievePublicImage(record.candidate.candidate_url, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)])
      });
    } catch {
      await access();
      return res.status(422).json({ code: 'LOGO_NOT_FOUND' });
    }
    const latest = await discovery.read(pool, await access());
    if (controller.signal.aborted || latest?.id !== discoveryId || latest.stale) return res.status(409).json({ code: 'STALE_UPDATE' });
    if (createHash('sha256').update(image.buffer).digest('hex') !== record.candidate.image_sha256 ||
        image.mimeType !== record.candidate.mime_type) return res.status(409).json({ code: 'CANDIDATE_CHANGED' });
    return res.status(200).json({ candidate: { ...record.candidate, image_base64: image.buffer.toString('base64') } });
  } catch (error) {
    return res.status(error.status || 503).json({ code: error.status ? error.code : 'DATABASE_UNAVAILABLE' });
  } finally {
    req.off?.('aborted', cancel);
    res.off?.('close', cancel);
  }
});

'use strict';

const { createHash } = require('node:crypto');
const { url } = require('../brand-enrichment-contract');
const { safeText } = require('./_brand-domain-research');
const { discoverLogo } = require('./_brand-logo');

const DAYS_FRESH = 30;
const MAX_RECORD_BYTES = 240 * 1024;
const fresh = "researched_at >= now() - interval '30 days'";
const selection = 'discovery_id, brand_revision, researched_at, record, review';
const compactText = (value, limit) => typeof value === 'string' ? safeText(value).slice(0, limit) : '';
const projectedUrl = value => typeof value === 'string' && value.length <= 2048 ? url(value) : '';
function logoReference(candidate) {
  if (!candidate) return null;
  const { image_base64, ...reference } = candidate;
  return reference;
}
function observation(website, research) {
  if (!website?.internalHtml) return null;
  const source = research.sources.find(item => item.retrieval === 'fetched' && item.finalUrl === projectedUrl(website.source.url));
  if (!source) return null;
  const html = website.internalHtml;
  const { attribute, decodeEntities } = require('./_html-text-extractor');
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const meta = key => {
    const tag = tags.find(value => (attribute(value, 'property') || attribute(value, 'name')).toLowerCase() === key);
    return tag ? decodeEntities(attribute(tag, 'content')) : '';
  };
  let name = '', offering = '';
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    try { parsed = JSON.parse(script[1]); } catch { continue; }
    const entries = Array.isArray(parsed) ? parsed : [parsed, ...(Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [])];
    const names = entries.filter(entry => [].concat(entry?.['@type'] || []).some(type =>
      typeof type === 'string' && /(?:^|\/)(?:Organization|Corporation|LocalBusiness)$/i.test(type)))
      .map(entry => compactText(entry.name, 160)).filter(Boolean);
    if (!name && new Set(names).size === 1) name = names[0];
    const offerings = entries.filter(entry => [].concat(entry?.['@type'] || []).some(type =>
      typeof type === 'string' && /(?:^|\/)(?:Product|Service)$/i.test(type)))
      .map(entry => compactText(entry.name, 160)).filter(Boolean);
    if (!offering && new Set(offerings).size === 1) offering = offerings[0];
  }
  return {
    name: name || compactText(meta('og:site_name'), 160),
    nameSource: name ? 'organization_metadata' : 'site_metadata',
    description: compactText(meta('description') || meta('og:description'), 600), offering,
    sourceId: source.id,
    url: source.finalUrl
  };
}
async function previewLogo(websiteUrl, { website, candidateUrl, signal, retrievePublicImage } = {}) {
  const timeout = AbortSignal.timeout(4000);
  const found = await discoverLogo(websiteUrl, {
    logoOnly: true, candidateUrl, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(website ? { retrieveWebsiteText: async () => website } : {}), retrievePublicImage
  });
  if (found.status !== 'found' || found.candidate.url.length > 2048) return null;
  return {
    status: 'candidate_found', candidate_url: found.candidate.url,
    mime_type: found.image.mimeType, image_base64: found.image.buffer.toString('base64'),
    image_sha256: createHash('sha256').update(found.image.buffer).digest('hex')
  };
}
function projectResearch(research) {
  if (research?.version !== 'brand-domain-research/v1') return null;
  const item = source => ({
    id: source.id, url: projectedUrl(source.url), finalUrl: projectedUrl(source.finalUrl),
    retrievedAt: source.retrievedAt, contentHash: source.contentHash,
    evidenceKind: source.evidenceKind, reason: source.reason, retrieval: source.retrieval,
    extraction: source.extraction, processing: source.processing
  });
  return {
    version: research.version, state: research.state, counts: research.counts, processing: research.processing,
    discoveryOmitted: Boolean(research.discoveryOmitted || research.sources.length > 64),
    remaining: research.remaining, sources: research.sources.slice(0, 64).map(item),
    documents: (research.documents || []).slice(0, 16).map(item)
  };
}
function projectRecord({ draft, research, identity, candidate, domain, issue }) {
  const fields = {};
  let size = 0;
  for (const [key, field] of Object.entries(draft?.fields || {})) {
    const { originalValue, ...proposal } = field;
    const entry = { ...proposal, evidence: proposal.evidence.slice(0, 8) };
    size += Buffer.byteLength(JSON.stringify(entry));
    if (size > 64 * 1024) break;
    fields[key] = entry;
  }
  const record = {
    version: 'brand-discovery/v1', domain, identity, candidate: logoReference(candidate),
    issue: issue || null, research: projectResearch(research),
    draft: draft ? {
      version: draft.version, origin: draft.origin, originId: draft.originId, brandId: draft.brandId,
      targetFields: Object.keys(fields), fields, questions: draft.questions, language: draft.language,
      input: { description: draft.input?.description?.slice(0, 4000) || '', answers: [] }
    } : null
  };
  if (Buffer.byteLength(JSON.stringify(record)) > MAX_RECORD_BYTES) {
    record.research.sources = record.research.sources.slice(0, 16);
    record.research.discoveryOmitted = true;
  }
  return record;
}
function serialize(row, revision, now = Date.now()) {
  if (!row) return null;
  const { draft, ...record } = row.record;
  const stale = Number(row.brand_revision) !== revision || now - new Date(row.researched_at).getTime() >= DAYS_FRESH * 86400000;
  return {
    ...record, id: row.discovery_id, revision: Number(row.brand_revision), researchedAt: row.researched_at,
    review: row.review, stale,
    draft: !stale && draft ? { ...draft, revision } : null
  };
}
async function save(db, brand, id, startedAt, record, replace) {
  const { rows } = await db.query(`
    INSERT INTO public.brand_discoveries(brand_id, workspace_id, discovery_id, brand_revision, started_at, record)
    SELECT id, workspace_id, $3, revision, $4, $5 FROM public.brands
    WHERE id=$1 AND workspace_id=$2 AND revision=$6
    ON CONFLICT (brand_id) DO UPDATE SET workspace_id=excluded.workspace_id, discovery_id=excluded.discovery_id,
      brand_revision=excluded.brand_revision, started_at=excluded.started_at, record=excluded.record,
      researched_at=now(), review='{}'
    WHERE $7 AND (brand_discoveries.started_at, brand_discoveries.discovery_id) < (excluded.started_at, excluded.discovery_id)
    RETURNING ${selection}
  `, [brand.id, brand.workspace_id, id, startedAt, record, brand.revision, replace]);
  return serialize(rows[0], Number(brand.revision));
}
async function read(db, brand) {
  const { rows } = await db.query(`SELECT ${selection} FROM public.brand_discoveries WHERE brand_id=$1 AND workspace_id=$2`,
    [brand.id, brand.workspace_id]);
  return serialize(rows[0], Number(brand.revision));
}
async function review(db, brand, id, decision) {
  const initials = decision.logo === 'initials';
  const { rowCount } = await db.query(`
    UPDATE public.brand_discoveries SET review=review || $5::jsonb
    WHERE brand_id=$1 AND workspace_id=$2 AND discovery_id=$3 AND brand_revision=$4 AND ${fresh}
      AND (NOT $6::boolean OR (
        review->>'logo' IS DISTINCT FROM 'accepted' AND EXISTS (
          SELECT 1 FROM public.brands WHERE id=$1 AND workspace_id=$2 AND revision=$4
            AND logo_revision=$7 AND logo_object_path IS NULL
        )
      ))
  `, [brand.id, brand.workspace_id, id, brand.revision, JSON.stringify(decision), initials, brand.logo_revision]);
  return rowCount === 1;
}
async function advance(db, brand, command, discoveryId) {
  if (!discoveryId || command.operation !== 'profile_edit' || !command.changes.length) return;
  const changes = command.changes;
  const identity = changes.every(change => ['/name', '/brand_core/brandAssets/domain'].includes(change.path)
    || change.path === '/brand_core/brandAssets' && Object.keys(change.value || {}).every(key => key === 'domain'));
  const evidence = changes.find(change => change.path === '/brand_core/_profileEvidence');
  if (!identity && !evidence) return;
  const decisions = identity ? Object.fromEntries(changes.map(change => [
    change.path === '/name' ? 'name' : 'website', 'accepted'
  ])) : {};
  await db.query(`
    UPDATE public.brand_discoveries SET brand_revision=$5, review=review || $6::jsonb
    WHERE brand_id=$1 AND workspace_id=$2 AND discovery_id=$3 AND brand_revision=$4 AND ${fresh}
      AND ($7::boolean OR record->'draft'->>'originId'=ANY($8::text[]))
  `, [brand.id, brand.workspace_id, discoveryId, command.expected_revision, brand.revision,
    JSON.stringify(decisions), identity, Object.values(evidence?.value?.fields || {})
      .filter(field => String(field.revision) === command.expected_revision && typeof field.originId === 'string')
      .map(field => field.originId)]);
}
module.exports = { observation, previewLogo, projectResearch, projectRecord, save, read, review, advance };

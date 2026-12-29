'use strict';

const { getBoardAccess } = require('./_board-access');
const { getBrandAccess, isBrandId } = require('./_brand-access');
const { pool } = require('./_boards-storage');
const { lookupRequestFromVerifiedSession, validateIdentityRow } = require('./_app-identity');
const { buildBrandBrainContext } = require('./_brand-brain-context');
const { approvedDna } = require('./_approved-brand-dna');
const { projectLogo, LOGO_COLUMNS } = require('./_brand-logo');
const kit = require('../brand-kit-contract');

class VisualError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
const reject = (code, status) => { throw new VisualError(code, status); };
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const date = value => value == null ? NaN : new Date(value).getTime();
const revision = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const columns = 'id, owner_id, owner_email, workspace_id, brand_id, canvas_json, brand_core_snapshot, brand_core_source_revision, brand_core_source_updated_at, brand_core_snapshot_copied_at, updated_at';

function createContextReader({ db = pool, boardAccess = getBoardAccess, brandAccess = getBrandAccess } = {}) {
  return async function read({ user, boardId, social = false, nodeId, expectedRevision }) {
    if (!user?.email) reject('SIGN_IN', 401);
    if (!isBrandId(boardId)) reject('INVALID_REQUEST', 400);
    let client;
    try {
      client = await db.connect();
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query("SET LOCAL statement_timeout = '4000ms'");
      const { board, access } = await boardAccess(boardId, user, { client, columns });
      if (!board || !access?.canEdit || access.role === 'unowned') reject('ACCESS_DENIED', 403);
      let workspaceAuthorized = !board.workspace_id;
      if (board.workspace_id) {
        const lookup = lookupRequestFromVerifiedSession({ verified: true, user });
        if (!lookup.ok) reject('ACCESS_DENIED', 403);
        const identity = validateIdentityRow((await client.query(
          'SELECT id,canonical_email,status,revision FROM public.app_identities WHERE canonical_email=$1 ORDER BY id LIMIT 2',
          [lookup.canonicalEmail])).rows);
        const membership = (await client.query(`SELECT w.status AS workspace_status, m.status FROM public.workspace_memberships m
          JOIN public.workspaces w ON w.id=m.workspace_id WHERE m.workspace_id=$1 AND m.identity_id=$2`,
        [board.workspace_id, identity.ok && identity.canonicalEmail === lookup.canonicalEmail ? identity.identityId : null])).rows[0];
        workspaceAuthorized = membership?.status === 'accepted' && membership.workspace_status === 'active';
        if (social && !workspaceAuthorized) reject('ACCESS_DENIED', 403);
      }
      let brand = null;
      if (board.brand_id && workspaceAuthorized) {
        const result = await brandAccess(board.brand_id, user, { client, skipEnsure: true, columns: `id, name, workspace_id, ${LOGO_COLUMNS}` });
        if (result.brand && result.access?.canReadBrand && result.brand.workspace_id === board.workspace_id) brand = result.brand;
        if (social && !brand) reject('ACCESS_DENIED', 403);
      }
      const updatedAt = date(board.updated_at);
      if (!Number.isFinite(updatedAt) || (expectedRevision != null && date(expectedRevision) !== updatedAt)) reject('BOARD_CHANGED', 409);
      const nodes = Array.isArray(board.canvas_json?.nodes) ? board.canvas_json.nodes : [];
      const node = social && nodes.find(entry => entry?.id === nodeId && entry.type === 'Social Media Posting');
      if (social && !node) reject('BOARD_CHANGED', 409);
      const parentIds = new Set((Array.isArray(board.canvas_json?.edges) ? board.canvas_json.edges : [])
        .filter(edge => Array.isArray(edge) && edge[1] === nodeId).map(edge => edge[0]));
      const sourceNodes = social ? [node, ...nodes.filter(entry => entry?.type === 'Content' && parentIds.has(entry.id))] : [];
      const captured = !!(brand && revision(board.brand_core_source_revision) && Number.isFinite(date(board.brand_core_source_updated_at))
        && Number.isFinite(date(board.brand_core_snapshot_copied_at)));
      // Brand Logo has its own revision. Only a confirmed asset already present at capture can qualify.
      let confirmedLogo = null;
      if (captured && date(brand.logo_updated_at) <= date(board.brand_core_snapshot_copied_at)
        && brand.logo_object_path?.startsWith(`${brand.id.toLowerCase()}/`)) {
        try { confirmedLogo = projectLogo(brand).logo_url; } catch { /* Missing or inconsistent optional asset. */ }
      }
      const projection = captured ? kit.project(board.brand_core_snapshot, { revision: Number(board.brand_core_source_revision) }) : null;
      const context = {
        boardRevision: new Date(updatedAt).toISOString(), boardId, brandId: brand?.id || null, node, sourceNodes,
        display: { brandName: text(brand?.name, 120), brandId: brand?.id || null, sourceRevision: captured ? Number(board.brand_core_source_revision) : null,
          palette: (projection?.palette || []).map(({ hex, role }) => ({ hex, role })),
          fonts: (projection?.fonts || []).map(({ id, role, weight }) => ({ id, role, weight })), logo: confirmedLogo || null },
        logoRevision: brand?.logo_revision == null ? null : String(brand.logo_revision),
        core: captured ? board.brand_core_snapshot : null
      };
      await client.query('COMMIT');
      return context;
    } catch (error) {
      if (client) await client.query('ROLLBACK').catch(() => {});
      if (error instanceof VisualError) throw error;
      reject('VISUAL_UNAVAILABLE', 503);
    } finally { client?.release(); }
  };
}

function creativeGuidance(context) {
  const dna = approvedDna(context.core);
  const archetypes = dna ? buildBrandBrainContext(context.boardId, { brandDNA: dna }).text : '';
  const references = (kit.project(context.core)?.references || []).slice(0, 5).map(ref => ({
    category: ref.category, notes: ref.notes || ref.description
  }));
  return { archetypes, visualDirection: dna?.recommendedVisualDirection, visualSignals: dna?.signals?.visualSignals,
    palette: context.display.palette, referenceGuidance: references };
}

function sameContext(before, after) {
  return before.boardRevision === after.boardRevision && before.brandId === after.brandId && before.logoRevision === after.logoRevision;
}

function fail(res, error) {
  const safe = error instanceof VisualError ? error : new VisualError('VISUAL_UNAVAILABLE', 500);
  return res.status(safe.status).json({ error: safe.code, code: safe.code });
}

module.exports = { createContextReader, creativeGuidance, sameContext, fail, reject, text };

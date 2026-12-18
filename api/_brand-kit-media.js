'use strict';

const { validateImageBuffer } = require('./_website-image-retrieval');
const kit = require('../brand-kit-contract');
const { assertWritesAllowed } = require('./_write-maintenance');

const MAX_PENDING = 20;
const MAX_APPROVED = 100;
const error = (code, status) => Object.assign(new Error(code), { code, status });

function uploadBuffer(input, mime) {
  if (typeof input !== 'string' || input.length > Math.ceil(kit.MAX_IMAGE_BYTES / 3) * 4
    || input.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input)) throw error('INVALID_BRAND_KIT_IMAGE', 422);
  const bytes = Buffer.from(input, 'base64');
  if (bytes.toString('base64') !== input) throw error('INVALID_BRAND_KIT_IMAGE', 422);
  try { validateImageBuffer(bytes, mime); } catch { throw error('INVALID_BRAND_KIT_IMAGE', 422); }
  return bytes;
}

async function stage(db, { brandId, id, email, mime, bytes, reauthorize, signal }) {
  assertWritesAllowed();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('brand-kit:' || $1, 0))", [brandId]);
    signal?.throwIfAborted();
    await reauthorize(client);
    await client.query(`DELETE FROM public.brand_kit_media
      WHERE brand_id=$1 AND approved_at IS NULL AND created_at < now() - interval '24 hours'`, [brandId]);
    const existing = (await client.query(`SELECT uploader, mime_type, content FROM public.brand_kit_media
      WHERE brand_id=$1 AND id=$2`, [brandId, id])).rows[0];
    if (existing) {
      if (existing.uploader !== email || existing.mime_type !== mime || !existing.content.equals(bytes)) throw error('INVALID_BRAND_KIT_IMAGE', 422);
    } else {
      const row = (await client.query(`SELECT count(*) FILTER (WHERE approved_at IS NULL)::int AS pending,
        count(*) FILTER (WHERE approved_at IS NOT NULL)::int AS approved
        FROM public.brand_kit_media WHERE brand_id=$1`, [brandId])).rows[0];
      if (row.pending >= MAX_PENDING || row.approved >= MAX_APPROVED) throw error('BRAND_KIT_MEDIA_LIMIT', 422);
      await client.query(`INSERT INTO public.brand_kit_media (brand_id,id,uploader,mime_type,content)
        VALUES ($1,$2,$3,$4,$5)`, [brandId, id, email, mime, bytes]);
    }
    signal?.throwIfAborted();
    await client.query('COMMIT');
  } catch (failure) {
    await client.query('ROLLBACK').catch(() => {});
    throw failure;
  } finally { client.release(); }
}

async function verify(client, { brandId, email, value, preview }) {
  if (!kit.valid(value)) throw error('INVALID_BRAND_KIT', 422);
  const ids = value.references.filter(item => item.type === 'upload').map(item => item.id);
  if (!ids.length) return;
  const rows = (await client.query(`SELECT id, approved_at FROM public.brand_kit_media
    WHERE brand_id=$1 AND id=ANY($2::uuid[]) AND
      (approved_at IS NOT NULL OR (uploader=$3 AND created_at >= now() - interval '24 hours'))
    FOR UPDATE`, [brandId, ids, email])).rows;
  if (rows.length !== ids.length) throw error('BRAND_KIT_MEDIA_UNAVAILABLE', 422);
  const pending = rows.filter(row => !row.approved_at).length;
  if (pending) {
    const { count } = (await client.query(`SELECT count(*)::int AS count FROM public.brand_kit_media
      WHERE brand_id=$1 AND approved_at IS NOT NULL`, [brandId])).rows[0];
    if (count + pending > MAX_APPROVED) throw error('BRAND_KIT_MEDIA_LIMIT', 422);
  }
  if (!preview && pending) {
    await client.query(`UPDATE public.brand_kit_media SET approved_at=now()
      WHERE brand_id=$1 AND id=ANY($2::uuid[]) AND approved_at IS NULL`, [brandId, ids]);
  }
}

async function read(db, brandId, id, email, editor) {
  return (await db.query(`SELECT mime_type, content FROM public.brand_kit_media
    WHERE brand_id=$1 AND id=$2 AND
      (approved_at IS NOT NULL OR ($4::boolean AND uploader=$3 AND created_at >= now() - interval '24 hours'))`,
  [brandId, id, email, editor])).rows[0];
}

module.exports = { error, uploadBuffer, stage, verify, read };

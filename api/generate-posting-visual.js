'use strict';

const { getSessionUser } = require('./_auth-session');
const { uploadImageBuffer } = require('./_image-storage');
const { createContextReader, sameContext, fail, reject } = require('./_social-visual-context');
const { retrievePublicImage } = require('./_website-image-retrieval');
const { PNG, pngSize, decodeBase64, safeSource } = require('./_visual-raster');
const { FORMATS } = require('../brand-visual-renderer');

const CONTRACT = 'social_visual_v1';
const ACTION_KEYS = Object.freeze({ context: [], source: ['sourceNodeId', 'imageId'], store: ['format', 'imageBase64', 'logoRevision'] });
const SAFE_ID = /^[\w.:-]{1,128}$/;

function createHandler({ session = getSessionUser, readContext = createContextReader(), retrieve = retrievePublicImage,
  upload = uploadImageBuffer, writesAllowed = require('./_write-maintenance').assertWritesAllowed } = {}) {
  let busy = 0;
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' }); }
    let running = false;
    try {
      const user = session(req);
      if (!user?.email) reject('SIGN_IN', 401);
      const body = req.body;
      const keys = ['contract', 'action', 'boardId', 'nodeId', 'boardRevision'];
      if (!body || body.contract !== CONTRACT || !Object.hasOwn(ACTION_KEYS, body.action)
        || typeof body.nodeId !== 'string' || !SAFE_ID.test(body.nodeId) || typeof body.boardRevision !== 'string'
        || body.boardRevision.length > 32 || !Number.isFinite(Date.parse(body.boardRevision))) reject('INVALID_REQUEST', 400);
      const allowed = keys.concat(ACTION_KEYS[body.action]);
      if (Object.keys(body).length !== allowed.length || allowed.some(key => !Object.hasOwn(body, key))) reject('INVALID_REQUEST', 400);
      const scope = { user, boardId: body.boardId, nodeId: body.nodeId, expectedRevision: body.boardRevision, social: true };
      const context = await readContext(scope);
      if (body.action === 'context') return res.status(200).json({ contract: CONTRACT, ...context.display, logoRevision: context.logoRevision });
      if (busy >= 3) reject('VISUAL_BUSY', 429);
      busy += 1;
      running = true;
      if (body.action === 'source') {
        if (![body.sourceNodeId, body.imageId].every(value => typeof value === 'string' && SAFE_ID.test(value))) reject('INVALID_REQUEST', 400);
        const node = context.sourceNodes.find(entry => entry.id === body.sourceNodeId);
        const url = Array.isArray(node?.images) && node.images.find(image => image?.id === body.imageId)?.url;
        if (typeof url !== 'string' || url.length > 2048 || !url.startsWith('https://')) reject('SOURCE_UNAVAILABLE', 422);
        let source;
        try {
          source = await retrieve(url, { signal: AbortSignal.timeout(8000), isAllowed: target => target.origin === new URL(url).origin });
          if (!safeSource(source.buffer, source.mimeType)) throw new Error();
        } catch { reject('SOURCE_UNAVAILABLE', 422); }
        if (!sameContext(context, await readContext(scope))) reject('BOARD_CHANGED', 409);
        res.setHeader('Content-Type', source.mimeType);
        return res.status(200).send(source.buffer);
      }
      if (body.logoRevision !== context.logoRevision) reject('BOARD_CHANGED', 409);
      const format = Object.hasOwn(FORMATS, body.format) && FORMATS[body.format];
      const image = decodeBase64(body.imageBase64);
      const size = pngSize(image, true);
      if (!format || !size || size.width !== format[0] || size.height !== format[1]) reject('INVALID_RENDER', 422);
      let stored;
      try {
        writesAllowed();
        stored = await upload({ buffer: image, mimeType: PNG, prefix: 'posting', signal: AbortSignal.timeout(12_000) });
      } catch { reject('VISUAL_STORAGE_UNAVAILABLE', 503); }
      if (!sameContext(context, await readContext(scope))) reject('BOARD_CHANGED', 409);
      if (typeof stored?.imageUrl !== 'string' || !/^https:\/\//.test(stored.imageUrl)) reject('VISUAL_STORAGE_UNAVAILABLE', 503);
      return res.status(200).json({ contract: CONTRACT, imageUrl: stored.imageUrl, mimeType: PNG });
    } catch (error) { return fail(res, error); }
    finally { if (running) busy -= 1; }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;

module.exports = require('./_write-maintenance').withMaintenanceResponse(module.exports);

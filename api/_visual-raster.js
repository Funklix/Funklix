'use strict';

const { inflateSync } = require('node:zlib');
const { validateImageBuffer, imageDimensions } = require('./_website-image-retrieval');
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_JSON = Math.ceil(MAX_BYTES / 3) * 4 + 128 * 1024;
const PNG = 'image/png';

function pngSize(buffer, verifyPixels = false) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 45 || buffer.length > MAX_BYTES ||
      !buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) || buffer.readUInt32BE(8) !== 13 ||
      buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  const size = imageDimensions(buffer, PNG);
  if (!size.width || !size.height || size.width > 4096 || size.height > 4096 || size.width * size.height > 12_000_000) return null;
  let offset = 8, hasImage = false;
  const compressed = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const kind = buffer.toString('ascii', offset + 4, offset + 8);
    const start = offset + 8;
    offset += length + 12;
    if (offset > buffer.length || kind === 'acTL') return null;
    if (kind === 'IDAT' && length > 0) {
      hasImage = true;
      if (verifyPixels) compressed.push(buffer.subarray(start, start + length));
    }
    if (kind === 'IEND') {
      if (!hasImage || length !== 0 || offset !== buffer.length) return null;
      if (verifyPixels && !validScanlines(buffer, size, compressed)) return null;
      return size;
    }
  }
  return null;
}

function validScanlines(header, { width, height }, compressed) {
  // The provider and browser export ordinary, non-interlaced RGB or RGBA PNGs.
  const channels = { 2: 3, 6: 4 }[header[25]];
  if (!channels || header[24] !== 8 || header[26] || header[27] || header[28] || width * height > 2_100_000) return false;
  const stride = 1 + width * channels;
  const limit = stride * height;
  try {
    const pixels = inflateSync(Buffer.concat(compressed), { maxOutputLength: limit });
    if (pixels.length !== limit) return false;
    for (let offset = 0; offset < limit; offset += stride) if (pixels[offset] > 4) return false;
    return true;
  } catch { return false; }
}

function decodeBase64(value) {
  if (typeof value !== 'string' || value.length < 4 || value.length > Math.ceil(MAX_BYTES / 3) * 4 ||
      value.length % 4 || !/^[0-9A-Za-z+/]+={0,2}$/.test(value)) return null;
  const buffer = Buffer.from(value, 'base64');
  return buffer.length <= MAX_BYTES && buffer.toString('base64') === value ? buffer : null;
}

async function readBoundedJson(response) {
  if (Number(response.headers.get('content-length')) > MAX_JSON || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error('size');
  }
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON) throw new Error('size');
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { await reader.cancel().catch(() => {}); }
}

function safeSource(buffer, mime) {
  const size = mime === PNG ? pngSize(buffer) : validateImageBuffer(buffer, mime);
  return size && size.width * size.height <= 12_000_000;
}

module.exports = { PNG, MAX_BYTES, pngSize, decodeBase64, readBoundedJson, safeSource };

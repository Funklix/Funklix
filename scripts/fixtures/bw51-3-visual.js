'use strict';

const { deflateSync } = require('node:zlib');
const kit = require('../../brand-kit-contract');
const W = '55555555-5555-4555-8555-555555555555';
const NOW = '2026-10-12T12:00:00.000Z';
const BEFORE = '2026-10-11T12:00:00.000Z';
const COLORS = ['#16161C', '#F1E8FF', '#D1B2FF'];
const visual = { ...kit.empty(), palette: ['background', 'text', 'accent'].map((role, i) => ({ role, hex: COLORS[i], label: '', source: null })),
  fonts: [{ id: 'inter', role: 'heading', weight: 500, source: null }, { id: 'inter', role: 'body', weight: 400, source: null }] };
const core = { visualBrandKit: visual, brandDNA: { userApproved: true, primaryArchetype: 'Creator', recommendedVisualDirection: 'Editorial purple lighting' } };
const imageUrl = 'https://fixture.public.blob.vercel-storage.com/content/background.png';
const social = { id: 'changes', type: 'Social Media Posting', title: 'Make your best moments count', content: 'Creator highlights', status: 'Draft',
  position: { x: 80, y: 80 }, social: { caption: 'An example campaign post.', platform: 'Instagram', hashtags: [] },
  images: [{ id: 'existing', name: 'Existing visual', url: imageUrl }], favoriteImageId: 'existing' };

function png(width, height, pixel) {
  const crc = bytes => {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return (value ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, buffer) => {
    const result = Buffer.alloc(buffer.length + 12);
    result.writeUInt32BE(buffer.length);
    result.write(type, 4);
    buffer.copy(result, 8);
    result.writeUInt32BE(crc(result.subarray(4, -4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rows.set(pixel(x, y), y * (width * 4 + 1) + x * 4 + 1);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

// Synthetic backgrounds and an abstract two-bar mark, approved only in this test Brand.
const background = (width = 1024, height = 1024) => png(width, height, (x, y) => {
  const u = x / width, v = y / height;
  const orb = Math.max(0, 1 - 4.5 * Math.hypot(u - .63, v - .49));
  const band = .5 + .5 * Math.sin(15 * (v + .14 * Math.sin(u * 7) + .36 * u));
  return [Math.round(23 + 135 * orb + 31 * band), Math.round(19 + 64 * orb + v * 20), Math.round(48 + 127 * orb + 38 * band), 255];
});
const logo = png(120, 44, (x, y) => {
  const mark = y >= 7 && y < 37 && ((x >= 12 && x < 42) || (x >= 52 && x < 108 && y >= 16 && y < 28));
  return mark ? [209, 178, 255, 255] : [0, 0, 0, 0];
});

async function invoke(handler, body, headers = {}, method = 'POST') {
  const result = { statusCode: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; }, send(value) { this.body = value; return this; } };
  await handler({ method, body, headers }, result);
  return result;
}
module.exports = { W, NOW, BEFORE, COLORS, visual, core, imageUrl, social, png, background, logo, invoke };

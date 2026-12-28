(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./brand-kit-contract'));
  else root.FunklixBrandVisualRenderer = factory(root.FunklixBrandKitContract);
})(globalThis, function (kit) {
  'use strict';
  const FORMATS = Object.freeze({ '1:1': Object.freeze([1080, 1080]), '4:5': Object.freeze([1080, 1350]), '9:16': Object.freeze([1080, 1920]) });
  const MAX_BYTES = 3 * 1024 * 1024;
  const HEADLINE = 160, BODY = 210;
  const DEFAULTS = { text: '#FFFFFF', background: '#171724', accent: '#A8A2FF' };
  const loaded = new Map();
  const fail = code => { throw Object.assign(new Error(code), { code }); };

  function palette(context, settings = {}) {
    const approved = Array.isArray(context.palette) ? context.palette.filter(item => item && kit.hex(item.hex) === item.hex) : [];
    const values = Object.fromEntries(Object.keys(DEFAULTS).map(role => {
      const selection = approved.find(item => item.hex === settings[role])
        || approved.find(item => item.role === role)
        || (role === 'accent' ? approved.find(item => item.role === 'primary') : null);
      return [role, { hex: selection?.hex || DEFAULTS[role], origin: selection ? 'approved' : 'template' }];
    }));
    const contrast = kit.contrast(values.text.hex, values.background.hex);
    if (settings.readable && contrast < 4.5) {
      const hex = kit.contrast('#FFFFFF', values.background.hex) >= 4.5 ? '#FFFFFF' : '#000000';
      values.text = { hex, origin: 'derived' };
    }
    return { ...values, contrast: kit.contrast(values.text.hex, values.background.hex) };
  }

  function dimensions(bytes, type) {
    const data = new DataView(bytes), str = (offset, length) => String.fromCharCode(...new Uint8Array(bytes, offset, length));
    if (data.byteLength < 30) return null;
    if (type === 'image/png' && data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a && str(12, 4) === 'IHDR') {
      return [data.getUint32(16), data.getUint32(20)];
    }
    if (type === 'image/gif' && /^GIF8[79]a$/.test(str(0, 6))) return [data.getUint16(6, true), data.getUint16(8, true)];
    if (type === 'image/webp' && str(0, 4) === 'RIFF' && str(8, 4) === 'WEBP') {
      const kind = str(12, 4);
      const le24 = offset => data.getUint16(offset, true) + 65536 * data.getUint8(offset + 2);
      if (kind === 'VP8X') return [1 + le24(24), 1 + le24(27)];
      if (kind === 'VP8L' && data.getUint8(20) === 0x2f) {
        const packed = data.getUint32(21, true);
        return [1 + (packed & 0x3fff), 1 + ((packed >>> 14) & 0x3fff)];
      }
      if (kind === 'VP8 ' && str(23, 3) === '\x9d\x01\x2a') return [data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff];
    }
    if (type === 'image/jpeg' && data.getUint16(0) === 0xffd8) {
      let offset = 2;
      while (offset + 8 < data.byteLength && data.getUint8(offset) === 255) {
        const marker = data.getUint8(offset + 1);
        if (marker === 255) { offset += 1; continue; }
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return [data.getUint16(offset + 7), data.getUint16(offset + 5)];
        }
        const length = data.getUint16(offset + 2);
        if (length < 2 || marker === 0xda) break;
        offset += length + 2;
      }
    }
    return null;
  }

  async function decode(blob) {
    if (!(blob instanceof Blob) || !blob.size || blob.size > MAX_BYTES) fail('SOURCE_UNAVAILABLE');
    const size = dimensions(await blob.arrayBuffer(), blob.type);
    if (!size || size.some(value => value < 1 || value > 4096) || size[0] * size[1] > 12_000_000) fail('SOURCE_UNAVAILABLE');
    try { return await createImageBitmap(blob); } catch { fail('SOURCE_UNAVAILABLE'); }
  }

  async function boundedBlob(response, limit = MAX_BYTES) {
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel().catch(() => {});
      fail('SOURCE_UNAVAILABLE');
    }
    const reader = response.body.getReader(), chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) fail('SOURCE_UNAVAILABLE');
        chunks.push(value);
      }
      return new Blob(chunks, { type: (response.headers.get('content-type') || '').split(';')[0] });
    } finally { await reader.cancel().catch(() => {}); }
  }

  function coverage(asset, value) {
    return Array.from(value).every(character => {
      const point = character.codePointAt(0);
      return character === '\n' || asset.ranges.some(([min, max]) => point >= min && point <= max);
    });
  }

  async function loadFont(id, weight) {
    const font = kit.font(id);
    if (!font?.weights.includes(weight)) fail('FONT_UNAVAILABLE');
    const file = `${id}-${id === 'ibm-plex-mono' || id === 'archivo-black' ? weight : 'wght'}`;
    const asset = FONT_ASSETS[file];
    const family = `BW51Render-${id}-${weight}`;
    if (!loaded.has(family)) {
      loaded.set(family, (async () => {
        const response = await fetch(`/assets/brand-kit/fonts/${file}.woff2`, { credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(6000) });
        const bytes = await (await boundedBlob(response, 100 * 1024)).arrayBuffer();
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (asset.hash !== hash || new DataView(bytes).getUint32(0) !== 0x774f4632) fail('FONT_UNAVAILABLE');
        const face = await new FontFace(family, bytes, { weight: String(weight), style: 'normal' }).load();
        document.fonts.add(face);
        return { id, weight, name: font.name, family, asset };
      })().catch(error => { loaded.delete(family); throw error; }));
    }
    return loaded.get(family);
  }

  async function typography(context, role, value) {
    const selected = context.fonts?.find(item => item?.role === role);
    let face, fallback = !selected;
    if (selected) {
      try { face = await loadFont(selected.id, selected.weight); } catch { fallback = true; }
      if (face && !coverage(face.asset, value)) { fallback = true; face = null; }
    }
    if (!face) {
      try { face = await loadFont('inter', role === 'heading' ? 600 : 400); } catch { fail('FONT_UNAVAILABLE'); }
    }
    if (!coverage(face.asset, value)) fail('GLYPHS_UNAVAILABLE');
    return { ...face, fallback };
  }

  function wrap(ctx, value, width) {
    const lines = [];
    for (const paragraph of value.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/ +/)) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width <= width) { line = next; continue; }
        if (ctx.measureText(word).width > width) return null;
        lines.push(line);
        line = word;
      }
      lines.push(line);
    }
    return lines;
  }

  function cover(ctx, image, width, height, y) {
    const scale = Math.max(width / image.width, height / image.height);
    const cropW = width / scale, cropH = height / scale;
    ctx.drawImage(image, (image.width - cropW) / 2, (image.height - cropH) / 2, cropW, cropH, 0, y, width, height);
  }

  async function render({ background, logo = null, context, settings }) {
    if (!context || !settings || !Object.hasOwn(FORMATS, settings.format) || !['bottom', 'top'].includes(settings.layout)
      || !['left', 'center', 'right'].includes(settings.align) || !['left', 'right', 'hide'].includes(settings.logo)
      || typeof settings.headline !== 'string' || typeof settings.body !== 'string' || settings.headline.length > HEADLINE
      || settings.body.length > BODY || /[\x00-\x09\x0b-\x1f\x7f]/.test(settings.headline + settings.body)
      || !background?.width || !background?.height) fail('INVALID_RENDER');
    const headline = settings.headline.trim().normalize('NFC'), body = settings.body.trim().normalize('NFC');
    if (!headline) fail('HEADLINE_REQUIRED');
    const [heading, supporting] = await Promise.all([typography(context, 'heading', headline), body && typography(context, 'body', body)]);
    const [width, height] = FORMATS[settings.format];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
    const color = palette(context, settings);
    const panel = Math.round(height * 0.43), margin = 72, maxWidth = width - margin * 2;
    const y = settings.layout === 'top' ? 0 : height - panel;
    ctx.fillStyle = color.background.hex;
    ctx.fillRect(0, 0, width, height);
    cover(ctx, background, width, height - panel, settings.layout === 'top' ? panel : 0);
    ctx.fillStyle = color.accent.hex;
    ctx.fillRect(0, settings.layout === 'top' ? panel - 8 : y, width, 8);
    let logoH = 0;
    if (logo && settings.logo !== 'hide') {
      const scale = Math.min(148 / logo.width, 72 / logo.height, 1);
      const w = logo.width * scale;
      logoH = logo.height * scale;
      ctx.drawImage(logo, settings.logo === 'left' ? margin : width - margin - w, y + 34, w, logoH);
    }
    const top = y + (logoH ? 54 + logoH : 42), bottom = y + panel - 38;
    const type = (face, size) => `${face.weight} ${size}px "${face.family}"`;
    let layout;
    for (let headingSize = 82; headingSize >= 44; headingSize -= 2) {
      const bodySize = Math.max(29, Math.round(headingSize * 0.53));
      ctx.font = type(heading, headingSize);
      const headingLines = wrap(ctx, headline, maxWidth - 12);
      if (!headingLines) continue;
      const headingLine = Math.ceil(headingSize * 1.22), bodyLine = Math.ceil(bodySize * 1.32);
      let bodyLines = [];
      if (supporting) { ctx.font = type(supporting, bodySize); bodyLines = wrap(ctx, body, maxWidth - 12); }
      const gap = supporting ? 14 : 0;
      if (bodyLines && headingLines.length * headingLine + gap + bodyLines.length * bodyLine <= bottom - top) {
        layout = { headingSize, bodySize, headingLines, bodyLines, headingLine, bodyLine, gap };
        break;
      }
    }
    if (!layout) fail('TEXT_OVERFLOW');
    const x = settings.align === 'left' ? margin : settings.align === 'right' ? width - margin : width / 2;
    ctx.textAlign = settings.align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color.text.hex;
    ctx.font = type(heading, layout.headingSize);
    layout.headingLines.forEach((line, index) => ctx.fillText(line, x, top + layout.headingSize + index * layout.headingLine));
    if (supporting) {
      ctx.font = type(supporting, layout.bodySize);
      const start = top + layout.headingLines.length * layout.headingLine + layout.gap + layout.bodySize;
      layout.bodyLines.forEach((line, index) => ctx.fillText(line, x, start + index * layout.bodyLine));
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob || blob.size > MAX_BYTES) fail('RENDER_TOO_LARGE');
    return { blob, width, height, colors: color, fonts: [heading, supporting].filter(Boolean).map(({ id, name, weight, fallback, asset }) => ({ id, name, weight, fallback, hash: asset.hash })),
      placement: { panelY: y, panelHeight: panel, textTop: top, textBottom: bottom, margin, logoHeight: logoH, headingLines: layout.headingLines.length } };
  }

  // SHA-256 and Unicode cmap ranges from the checked-in, OFL-licensed WOFF2 assets.
  const FONT_ASSETS = Object.freeze({
    'archivo-black-400': { hash: '25f33e61cf995abd6be62931cf03bf427286259177b43618cc410ee0157cfd30',
      ranges: [[0,0],[13,13],[32,126],[160,255],[305,305],[338,339],[710,710],[730,730],[732,732],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[8725,8725]] },
    'ibm-plex-mono-400': { hash: '7ced53420784c93cecccb7c27237594f0e41e5a7990581565f0aef8eda9e9d2f',
      ranges: [[0,0],[13,13],[32,126],[160,255],[305,305],[338,339],[699,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,777],[803,803],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[8725,8725]] },
    'ibm-plex-mono-600': { hash: 'cecb8f0bc58b996a828bc0a23e2814e4acec33f0f531adf565c0248e242061e1',
      ranges: [[0,0],[13,13],[32,126],[160,255],[305,305],[338,339],[699,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,777],[803,803],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[8725,8725]] },
    'inter-wght': { hash: '7607354f1c7c3affaa83d5efbc70b35528d5f4a9d2976f5537c21a5ffc9caa90',
      ranges: [[0,0],[32,126],[160,172],[174,255],[305,305],[338,339],[699,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,777],[803,803],[8194,8194],[8201,8201],[8203,8203],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[65279,65279]] },
    'lora-wght': { hash: 'ddb8c66035104e233fc024669183aad3738b6daa16deee2ebb1241bd0f98ace1',
      ranges: [[13,13],[32,126],[160,172],[174,255],[258,258],[305,305],[338,339],[699,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,777],[803,803],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8722,8722],[8725,8725]] },
    'outfit-wght': { hash: '6c18d579fd87c3776be068b762cbc83fde3acb543d49eabd3ade842eb987e887',
      ranges: [[13,13],[32,126],[160,172],[174,255],[258,258],[305,305],[338,339],[700,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,776],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[8725,8725]] },
    'source-sans-3-wght': { hash: '19143dca075972bc84e3fd9eab7416dd40cc565dccb2435a044bdfabe060c7d5',
      ranges: [[32,126],[160,255],[305,305],[338,339],[699,700],[710,710],[730,730],[732,732],[768,769],[771,772],[776,777],[803,803],[809,809],[8201,8201],[8203,8203],[8211,8212],[8216,8218],[8220,8222],[8226,8226],[8230,8230],[8242,8243],[8249,8250],[8260,8260],[8364,8364],[8482,8482],[8593,8593],[8595,8595],[8722,8722],[8725,8725],[65279,65279]] },
  });
  return Object.freeze({ FORMATS, MAX_BYTES, HEADLINE, BODY, palette, render, decode, boundedBlob, dimensions });
});

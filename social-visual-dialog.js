(function (root) {
  'use strict';
  const renderer = root.FunklixBrandVisualRenderer;
  const CONTRACT = 'social_visual_v1';
  const errors = {
    SIGN_IN: 'Sign in to create a visual.', ACCESS_DENIED: 'You need edit access to this campaign.',
    BOARD_CHANGED: 'The campaign changed. Reopen the visual editor to continue.',
    SOURCE_UNAVAILABLE: 'This image could not be opened. Choose a PNG, JPEG or WebP under 3 MB.',
    INVALID_RENDER: 'Check the text and layout before rendering.', HEADLINE_REQUIRED: 'Enter a headline first.',
    TEXT_OVERFLOW: 'This text does not fit. Try shorter copy or a taller format.',
    GLYPHS_UNAVAILABLE: 'Some characters are outside the bundled font coverage. Edit the text to continue.',
    FONT_UNAVAILABLE: 'The bundled font could not load. Try again.', RENDER_TOO_LARGE: 'The PNG exceeds 3 MB. Choose a simpler image or a smaller format.',
    PROVIDER_TIMEOUT: 'Image generation timed out. Try again.', PROVIDER_UNAVAILABLE: 'Image generation is temporarily unavailable.',
    INVALID_GENERATED_IMAGE: 'Image generation returned an unusable image. Try again.', VISUAL_BUSY: 'Visual creation is busy. Try again shortly.',
    VISUAL_STORAGE_UNAVAILABLE: 'The image could not be uploaded. You can try again.', SAVE_UNCONFIRMED: 'The campaign save could not be confirmed. Retry or use the Board save controls.'
  };
  const invalid = code => { throw Object.assign(new Error(code), { code }); };
  function readContext(value) {
    if (value?.contract !== CONTRACT || typeof value.brandName !== 'string' || value.brandName.length > 120 ||
      (value.brandId !== null && !root.FunklixBrandKitContract.UUID.test(value.brandId)) ||
      !(value.sourceRevision === null || Number.isSafeInteger(value.sourceRevision) && value.sourceRevision > 0) ||
      !(value.logoRevision === null || typeof value.logoRevision === 'string' && /^\d{1,20}$/.test(value.logoRevision)) ||
      !Array.isArray(value.palette) || value.palette.length > 32 || value.palette.some(item =>
        !root.FunklixBrandKitContract.COLOR_ROLES.includes(item?.role) || typeof item.hex !== 'string' || root.FunklixBrandKitContract.hex(item.hex) !== item.hex) ||
      !Array.isArray(value.fonts) || value.fonts.length > 3 || value.fonts.some(item =>
        !root.FunklixBrandKitContract.FONT_ROLES.includes(item?.role) || !root.FunklixBrandKitContract.font(item.id)?.weights.includes(item.weight))) invalid('VISUAL_UNAVAILABLE');
    if (value.logo !== null && (!value.brandId || !/^[1-9]\d*$/.test(value.logoRevision || '') || value.logo !== `/api/brands/${value.brandId}/logo?revision=${value.logoRevision}`)) invalid('VISUAL_UNAVAILABLE');
    return value;
  }
  function base64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function open({ t, trigger, scope, sources, headline, format, current, revisionCurrent, accept, openBrand }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'social-visual-dialog';
    dialog.setAttribute('aria-labelledby', 'social-visual-title');
    const node = (tag, text, parent = dialog) => {
      const element = document.createElement(tag);
      if (text) element.textContent = t(text);
      parent.append(element);
      return element;
    };
    const title = node('h2', 'Create social visual');
    title.id = 'social-visual-title';
    const grid = node('div'); grid.className = 'social-visual-grid';
    const stage = node('div', null, grid); stage.className = 'social-visual-stage';
    const preview = node('img', null, stage); preview.hidden = true;
    const empty = node('p', 'Choose or generate a background to begin.', stage);
    const controls = node('div', null, grid); controls.className = 'social-visual-controls';
    function group(name) { const fieldset = node('fieldset', null, controls); node('legend', name, fieldset); return fieldset; }
    let fieldNumber = 0;
    function field(parent, caption, element) {
      element.id = `social-visual-field-${++fieldNumber}`;
      const label = node('label', null, parent);
      label.htmlFor = element.id;
      const name = node('span', caption, label);
      name.id = `${element.id}-label`;
      element.setAttribute('aria-labelledby', name.id);
      label.append(element);
      return element;
    }
    function select(parent, caption, options) {
      const input = document.createElement('select'); input.className = 'fk-select';
      for (const [value, label] of options) { const option = new Option(t(label), value); input.add(option); }
      return field(parent, caption, input);
    }
    function button(parent, caption, primary = false) {
      const value = node('button', caption, parent);
      value.type = 'button'; value.className = `fk-btn ${primary ? 'fk-btn-primary' : 'fk-btn-secondary'}`;
      return value;
    }
    const sourceGroup = group('Creative background');
    const choose = select(sourceGroup, 'Campaign image', [['', 'Choose an image'], ...sources.map((item, index) => [String(index), item.name])]);
    choose.closest('label').hidden = !sources.length;
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp';
    field(sourceGroup, 'Choose an image file', file);
    const generate = button(sourceGroup, 'Generate background');
    const content = group('Overlay text');
    const lead = document.createElement('textarea'); lead.rows = 2; lead.maxLength = renderer.HEADLINE; lead.value = headline; lead.className = 'fk-textarea';
    field(content, 'Headline', lead);
    const body = document.createElement('textarea'); body.rows = 2; body.maxLength = renderer.BODY; body.className = 'fk-textarea';
    field(content, 'Supporting text', body);
    const layout = group('Layout');
    const ratio = select(layout, 'Format', [['1:1', 'Square · 1:1'], ['4:5', 'Portrait · 4:5'], ['9:16', 'Vertical · 9:16']]);
    ratio.value = Object.hasOwn(renderer.FORMATS, format) ? format : '1:1';
    const preset = select(layout, 'Text panel', [['bottom', 'Bottom'], ['top', 'Top']]);
    const alignment = select(layout, 'Text alignment', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]);
    const logoPosition = select(layout, 'Logo position', [['right', 'Right'], ['left', 'Left'], ['hide', 'Hide']]);
    const brand = group('Brand styling');
    const provenance = node('p', null, brand);
    const logoThumb = node('img', null, brand); logoThumb.className = 'social-visual-logo'; logoThumb.alt = t('Confirmed Logo'); logoThumb.hidden = true;
    const colors = node('ul', null, brand); colors.className = 'social-visual-colors';
    const pickers = [select(brand, 'Text color', [['', 'Automatic']]), select(brand, 'Panel color', [['', 'Automatic']]), select(brand, 'Accent color', [['', 'Automatic']])];
    const readable = document.createElement('input'); readable.type = 'checkbox'; readable.checked = true;
    const readableLabel = field(brand, 'Use accessible text when contrast is low', readable); readableLabel.className = 'social-visual-check';
    const typography = node('p', null, brand);
    const brandLink = button(brand, 'Open Brand Identity & Assets'); brandLink.hidden = true;
    const status = node('p'); status.className = 'social-visual-status'; status.setAttribute('role', 'status');
    const actions = node('div'); actions.className = 'social-visual-actions';
    const cancel = button(actions, 'Cancel');
    const renderButton = button(actions, 'Render preview', true);
    const save = button(actions, 'Use visual', true);
    actions.prepend(status);

    const lifetime = new AbortController();
    let context, source, sourceBlob, logo, rendered, busy = false, saved = false, acceptedAsset, attaching = false;
    let stageUrl, logoUrl, stale = false, accepting = false;
    const copy = text => t(text);
    function show(blob, caption) {
      if (stageUrl) URL.revokeObjectURL(stageUrl);
      stageUrl = blob && URL.createObjectURL(blob);
      preview.hidden = !stageUrl;
      empty.hidden = !!stageUrl;
      if (stageUrl) preview.src = stageUrl;
      else preview.removeAttribute('src');
      preview.alt = copy(caption);
    }
    const settings = () => ({ format: ratio.value, layout: preset.value, align: alignment.value, logo: logoPosition.value,
      headline: lead.value, body: body.value, readable: readable.checked, text: pickers[0].value, background: pickers[1].value, accent: pickers[2].value });
    function updatePalette() {
      if (!context) return;
      const result = renderer.palette(context, settings());
      colors.replaceChildren();
      for (const [role, label] of [['text', 'Text color'], ['background', 'Panel color'], ['accent', 'Accent color']]) {
        const { hex, origin } = result[role];
        const item = node('li', null, colors), chip = node('span', null, item);
        chip.style.backgroundColor = hex;
        item.append(`${copy(label)} · ${hex} · ${copy({ approved: 'Approved', template: 'Template', derived: 'Contrast adjustment' }[origin])}`);
      }
      const number = result.contrast.toFixed(2) + ':1';
      node('li', null, colors).textContent = `${copy('Contrast')} ${number}${result.contrast < 4.5 ? ` · ${copy('Low contrast')}` : ''}`;
    }
    function invalidate() {
      if (acceptedAsset) return;
      rendered = null;
      show(sourceBlob, 'Creative background');
      updatePalette();
      update();
    }
    function update() {
      const disabled = busy || !context || stale || !!acceptedAsset;
      for (const element of controls.querySelectorAll('input, select, textarea, button')) element.disabled = disabled;
      logoPosition.disabled ||= !logo;
      for (const picker of pickers) picker.disabled ||= !context?.palette.length;
      renderButton.hidden = !!rendered || !!acceptedAsset || saved;
      renderButton.disabled = disabled || !source;
      save.hidden = !rendered || saved;
      save.disabled = busy || stale || !rendered;
      cancel.disabled = attaching;
      dialog.setAttribute('aria-busy', String(busy));
    }
    function assertCurrent() {
      if (lifetime.signal.aborted || !current() || !revisionCurrent()) invalid('BOARD_CHANGED');
    }
    async function request(url, payload, timeout = 20_000) {
      assertCurrent();
      const response = await fetch(url, { method: 'POST', credentials: 'same-origin', redirect: 'error',
        signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout)]),
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!response.ok) invalid((await response.json().catch(() => null))?.code || 'VISUAL_UNAVAILABLE');
      assertCurrent();
      return response;
    }
    const api = (action, extra) => request('/api/generate-posting-visual', { ...scope, contract: CONTRACT, action, ...extra });
    async function perform(task, message) {
      if (busy || stale || lifetime.signal.aborted) return;
      busy = true;
      status.textContent = message ? copy(message) : '';
      update();
      try { await task(); }
      catch (error) {
        if (!lifetime.signal.aborted) status.textContent = copy(errors[error.code] || 'The visual could not be prepared. Try again.');
      } finally { busy = false; update(); }
    }
    async function setSource(blob) {
      const image = await renderer.decode(blob);
      try { assertCurrent(); } catch (error) { image.close(); throw error; }
      source?.close();
      source = image;
      sourceBlob = blob;
      invalidate();
      status.textContent = '';
    }
    function chooseSource(item) {
      if (!item) return;
      return perform(async () => {
        let response;
        if (typeof item.local === 'string' && item.local.startsWith(`blob:${location.origin}/`)) {
          response = await fetch(item.local, { credentials: 'omit', redirect: 'error', signal: lifetime.signal });
        } else {
          response = await api('source', { sourceNodeId: item.nodeId, imageId: item.id });
        }
        await setSource(await renderer.boundedBlob(response));
      }, 'Opening background…');
    }
    choose.addEventListener('change', () => void chooseSource(choose.value ? sources[Number(choose.value)] : null));
    file.addEventListener('change', () => {
      const selected = file.files?.[0]; file.value = '';
      if (selected) void perform(() => setSource(selected), 'Opening background…');
    });
    generate.addEventListener('click', () => void perform(async () => {
      const response = await request('/api/generate-image', { ...scope, purpose: 'social-source', contentFormat: ratio.value }, 100_000);
      const data = await response.json();
      if (data?.mimeType !== 'image/png' || typeof data.imageBase64 !== 'string' || data.imageBase64.length > 4 * 1024 * 1024) invalid('INVALID_GENERATED_IMAGE');
      const bytes = Uint8Array.from(atob(data.imageBase64), character => character.charCodeAt(0));
      await setSource(new Blob([bytes], { type: 'image/png' }));
    }, 'Generating background…'));
    for (const field of [lead, body, ratio, preset, alignment, logoPosition, readable, ...pickers]) field.addEventListener('input', invalidate);
    renderButton.addEventListener('click', () => void perform(async () => {
      const result = await renderer.render({ background: source, logo, context, settings: settings() });
      assertCurrent();
      rendered = result;
      show(result.blob, 'Branded visual preview');
      typography.textContent = result.fonts.map(font => `${font.name} ${font.weight}${font.fallback ? ` (${copy('licensed fallback')})` : ''}`).join(' · ');
      status.textContent = copy('Preview ready. Review it before saving.');
      save.hidden = false;
    }, 'Rendering preview…').then(() => { if (rendered && !save.disabled) save.focus(); }));
    save.addEventListener('click', () => void perform(async () => {
      if (!rendered) return;
      assertCurrent();
      if (!acceptedAsset) {
        const response = await api('store', { logoRevision: context.logoRevision, format: ratio.value, imageBase64: await base64(rendered.blob) });
        const data = await response.json();
        if (data?.contract !== CONTRACT || data.mimeType !== 'image/png' || typeof data.imageUrl !== 'string' || !/^https:\/\//.test(data.imageUrl)) invalid('VISUAL_STORAGE_UNAVAILABLE');
        assertCurrent();
        acceptedAsset = { id: crypto.randomUUID(), url: data.imageUrl, name: 'social-visual.png', createdAt: Date.now(), source: 'generated' };
      }
      attaching = true;
      accepting = true;
      update();
      try {
        if (!await accept(acceptedAsset)) {
          save.textContent = copy('Retry save');
          invalid('SAVE_UNCONFIRMED');
        }
        if (!current()) return;
        saved = true;
        cancel.textContent = copy('Done');
        status.textContent = copy('Visual saved to the campaign.');
      } finally { attaching = false; accepting = false; }
    }, 'Saving visual…').then(() => { if (saved) cancel.focus(); }));
    brandLink.addEventListener('click', () => { const id = context?.brandId; dialog.close(); if (id) openBrand(id); });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => { if (attaching) event.preventDefault(); });
    const timer = setInterval(() => {
      if (!current()) dialog.close();
      else if (!saved && !accepting && !stale && !revisionCurrent()) {
        stale = true;
        status.textContent = copy(errors.BOARD_CHANGED);
        update();
      }
    }, 200);
    dialog.addEventListener('close', () => {
      lifetime.abort(); clearInterval(timer); source?.close(); logo?.close();
      if (stageUrl) URL.revokeObjectURL(stageUrl);
      if (logoUrl) URL.revokeObjectURL(logoUrl);
      dialog.remove();
      if (current() && trigger.isConnected) trigger.focus();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
    update();
    void perform(async () => {
      context = readContext(await (await api('context')).json());
      assertCurrent();
      brandLink.hidden = !context.brandId;
      provenance.textContent = [context.brandName, context.sourceRevision ? `${copy('Campaign snapshot')} · ${copy('Revision')} ${context.sourceRevision}` : copy('No captured Brand Kit. Template settings are available.')].filter(Boolean).join(' · ');
      const approved = [...new Set(context.palette.map(item => item.hex))];
      for (const picker of pickers) for (const hex of approved) picker.add(new Option(hex, hex));
      typography.textContent = context.fonts.map(item => `${root.FunklixBrandKitContract.font(item.id).name} ${item.weight}`).join(' · ')
        || copy('Licensed template typography is available.');
      updatePalette();
      if (context.logo) {
        try {
          const response = await fetch(context.logo, { credentials: 'same-origin', redirect: 'error', signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(6000)]) });
          const blob = await renderer.boundedBlob(response);
          const bitmap = await renderer.decode(blob);
          try { assertCurrent(); } catch (error) { bitmap.close(); throw error; }
          logo = bitmap;
          logoUrl = URL.createObjectURL(blob);
          logoThumb.src = logoUrl;
          logoThumb.hidden = false;
        } catch { if (!lifetime.signal.aborted) provenance.append(` · ${copy('The confirmed Logo could not be loaded.')}`); }
      } else provenance.append(` · ${copy('No confirmed Logo available for this snapshot.')}`);
      status.textContent = '';
    }, 'Loading campaign Brand Kit…');
    return dialog;
  }

  root.FunklixSocialVisualDialog = Object.freeze({ open });
})(window);

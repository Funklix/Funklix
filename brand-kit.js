(function (root) {
  'use strict';
  const kit = root.FunklixBrandKitContract;
  const labels = {
    primary: 'Primary', secondary: 'Secondary', accent: 'Accent', background: 'Background', text: 'Text',
    additional: 'Additional', heading: 'Heading font', body: 'Body font', display: 'Display font',
    colors: 'Colors', typography: 'Typography', composition: 'Composition', photography: 'Photography',
    illustration: 'Illustration', mood: 'Mood', overall: 'Overall style'
  };

  function create({ doc, state, current, generation, workspaceId, fetchImpl, t, requestId, save }) {
    let host, operation, status, statusNode, preview, formUrl = '', formType = 'page', pendingFile, candidates;
    let libraryOpen = false, libraryRole = 'heading';
    const thumbnails = new Map();
    const editable = () => current() && !state.readOnly && !state.pending && !operation && !state.returning && !state.syncRequired;
    const data = () => state.core[kit.KEY] || kit.empty();
    const confirmed = () => state.brand.brand_core?.[kit.KEY];
    const dirty = () => state.dirty && !root.BrandWriteContract.equal(data(), confirmed() || kit.empty());
    function node(tag, parent, value = '') {
      const element = doc.createElement(tag);
      if (value) element.textContent = value;
      parent?.append(element);
      return element;
    }
    function button(parent, label, action, key, primary = false) {
      const element = node('button', parent, t(label));
      element.type = 'button';
      element.className = 'fk-btn ' + (primary ? 'fk-btn-primary' : 'fk-btn-secondary');
      if (key) element.dataset.kitKey = key;
      element.addEventListener('click', action);
      return element;
    }
    function field(parent, label, value, update, { type = 'text', max, choices, key } = {}) {
      const wrapper = node('label', parent, t(label));
      const control = node(choices ? 'select' : 'input', wrapper);
      if (choices) {
        for (const [id, name] of choices) node('option', control, t(name)).value = id;
        control.addEventListener('change', () => update(control.value));
      } else {
        control.type = type;
        if (max) control.maxLength = max;
        control.addEventListener('input', () => update(control.value));
      }
      control.value = value;
      if (key) control.dataset.kitKey = key;
      return control;
    }
    function section(key, title, caption) {
      const panel = node('section', host);
      panel.dataset.brandVisual = key;
      panel.className = 'brand-kit-panel';
      node('h4', panel, t(title));
      if (caption) node('p', panel, t(caption)).className = 'brand-kit-caption';
      return panel;
    }
    function feedback(message) {
      status = message;
      if (statusNode) statusNode.textContent = t(message);
    }
    function change(next, rerender = true, focusKey) {
      if (!editable()) return;
      state.core[kit.KEY] = next;
      if (rerender) draw(focusKey); else updatePreview();
    }
    function itemChange(key, index, value, rerender, focusKey) {
      const next = data();
      const items = next[key].slice();
      if (value === null) items.splice(index, 1); else items[index] = value;
      change({ ...next, [key]: items }, rerender, focusKey);
    }
    function mediaUrl(id) {
      return '/api/brands/' + state.brand.id + '/brand-kit?media=' + encodeURIComponent(id);
    }
    function decodePreview(value) {
      if (!value || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value.mime) ||
        typeof value.base64 !== 'string' || value.base64.length > Math.ceil(kit.MAX_IMAGE_BYTES / 3) * 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(value.base64)) return null;
      return 'data:' + value.mime + ';base64,' + value.base64;
    }
    async function request(action, detail, consume, focusKey) {
      if (!editable()) return;
      const task = new root.AbortController();
      const revision = state.brand.revision, requestGeneration = generation();
      let consumed = false;
      const timer = root.setTimeout(() => task.abort(), 19000);
      operation = task;
      feedback('Working…');
      draw('kit-cancel');
      try {
        const response = await fetchImpl('/api/brands/' + state.brand.id + '/brand-kit', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          signal: task.signal, body: JSON.stringify({ action, workspaceId, revision: Number(revision), ...detail })
        });
        const payload = await response.json();
        if (!current() || generation() !== requestGeneration || operation !== task || task.signal.aborted) return;
        if (revision !== state.brand.revision || response.status === 409) {
          feedback('The Brand changed. Reload the latest Brand and try again.');
          return;
        }
        if (!response.ok || payload?.version !== kit.VERSION) {
          const messages = {
            INVALID_URL: 'Enter a public HTTPS link.',
            unsafe_destination: 'Enter a public HTTPS link.',
            WEBSITE_REQUIRED: 'Save a website in Brand Profile to discover its styling.',
            WEBSITE_STYLES_UNAVAILABLE: 'Website styling is unavailable. You can still add colors and fonts manually.',
            INVALID_BRAND_KIT_IMAGE: 'Choose a supported PNG, JPEG, WebP or GIF image up to 2 MB.',
            BRAND_KIT_MEDIA_LIMIT: 'This Brand has reached its reference image storage limit.',
            PERMISSION_DENIED: 'You do not have permission to change this Brand.',
            AUTHENTICATION_REQUIRED: 'Your session expired. Sign in again. Your inputs are retained.'
          };
          feedback(messages[payload?.code] || 'Brand Kit request failed. Your inputs are retained. Try again.');
          return;
        }
        operation = null;
        consumed = true;
        feedback('');
        consume(payload);
      } catch {
        if (current() && generation() === requestGeneration && (operation === task || consumed)) feedback(task.signal.aborted ? 'Request canceled or timed out.' : 'Brand Kit request failed. Your inputs are retained. Try again.');
      } finally {
        root.clearTimeout(timer);
        const isActive = operation === task;
        if (isActive) operation = null;
        if (current() && (isActive || consumed) && !operation) draw(focusKey);
      }
    }
    function websiteRequest(kind) {
      void request('discover', {}, payload => {
        if (!Array.isArray(payload[kind])) throw new Error('Invalid candidates');
        candidates = { kind, revision: state.brand.revision, values: payload[kind].slice(0, 10) };
        if (!candidates.values.length) feedback('No usable website styling was found. You can still add colors and fonts manually.');
      }, 'discover-' + kind);
    }
    function evidence(parent, source) {
      if (!source || !kit.publicLink(source.url)) return;
      const link = node('a', parent, t('Website evidence') + ' · ' + source.evidence);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    function candidatesFor(panel, kind) {
      if (candidates?.kind !== kind || candidates.revision !== state.brand.revision || !candidates.values.length) return;
      const list = node('section', panel);
      list.className = 'brand-kit-candidates';
      node('h5', list, t('Review website candidates'));
      for (const [index, item] of candidates.values.entries()) {
        const row = node('div', list);
        row.className = 'brand-kit-candidate';
        if (kind === 'colors') {
          const color = { hex: item.hex, label: '', role: item.role, source: item.source };
          if (!kit.valid({ ...kit.empty(), palette: [color] })) { row.remove(); continue; }
          const swatch = node('span', row);
          swatch.className = 'brand-kit-swatch';
          swatch.style.backgroundColor = color.hex;
          node('strong', row, color.hex + ' · ' + t(labels[color.role]));
          evidence(row, color.source);
          const already = data().palette.some(entry => entry.hex === color.hex && entry.role === color.role);
          const include = edit => {
            if (!editable()) return;
            candidates.values.splice(index, 1);
            change({ ...data(), palette: [...data().palette, color] }, true,
              edit ? 'color-hex-' + data().palette.length : 'discover-colors');
          };
          for (const [label, edit] of [['Accept', false], ['Edit and add', true]]) {
            button(row, label, () => include(edit)).disabled = !editable() || already || data().palette.length >= kit.MAX_COLORS;
          }
        } else {
          if (typeof item.family !== 'string' || item.family.length > 80 || !kit.FONT_ROLES.includes(item.role)) { row.remove(); continue; }
          const match = kit.fontMatch(item.family);
          node('strong', row, item.family + ' · ' + t(labels[item.role]));
          node('span', row, t(match ? 'Exact supported font' : item.status === 'recognized' ? 'Recognized font · check availability and license' : 'Website font unavailable'));
          evidence(row, item.source);
          if (match) {
            const selection = { role: item.role, id: match.id, weight: match.weights[0], source: item.source };
            const valid = kit.valid({ ...kit.empty(), fonts: [selection] });
            const occupied = data().fonts.some(font => font.role === item.role);
            button(row, 'Accept', () => {
              if (!editable()) return;
              candidates.values.splice(index, 1);
              chooseFont(selection.role, selection.id, selection.weight, selection.source);
            }).disabled = !editable() || occupied || !valid;
          }
          button(row, match ? 'Compare fonts' : 'Choose a supported font', () => {
            host.querySelector('[data-kit-key="font-' + item.role + '"]')?.focus();
          }).disabled = !editable();
        }
        button(row, 'Ignore', () => {
          candidates.values.splice(index, 1);
          draw('discover-' + kind);
        }).disabled = !editable();
      }
    }
    function renderPalette() {
      const panel = section('colors', 'Brand colors', 'Build a palette with roles your team can use.');
      const palette = data().palette;
      if (!palette.length) node('p', panel, t('No palette colors yet.'));
      const grid = node('div', panel);
      grid.className = 'brand-kit-palette';
      palette.forEach((color, index) => {
        const card = node('div', grid);
        card.className = 'brand-kit-color';
        const update = (patch, redraw = false, focusKey) => {
          itemChange('palette', index, { ...data().palette[index], ...patch }, redraw, focusKey);
        };
        const swatch = node('div', card);
        swatch.className = 'brand-kit-swatch';
        swatch.style.backgroundColor = kit.hex(color.hex) || '';
        swatch.setAttribute('aria-hidden', 'true');
        if (state.readOnly) {
          node('strong', card, color.hex + ' · ' + t(labels[color.role]));
          if (color.label) node('span', card, color.label);
          evidence(card, color.source);
          return;
        }
        const hexField = field(card, 'HEX color', color.hex, value => {
          const normalized = kit.hex(value);
          hexField.setAttribute('aria-invalid', String(!normalized));
          swatch.style.backgroundColor = normalized || '';
          if (normalized) picker.value = normalized;
          update({ hex: value });
        }, { max: 7, key: 'color-hex-' + index });
        hexField.parentElement.className = 'brand-kit-hex-field';
        hexField.setAttribute('aria-invalid', String(!kit.hex(color.hex)));
        hexField.addEventListener('blur', () => {
          const normalized = kit.hex(hexField.value);
          if (normalized) { hexField.value = normalized; update({ hex: normalized }); }
        });
        const picker = field(card, 'Color picker', kit.hex(color.hex) || '#000000', value => {
          const normalized = kit.hex(value);
          hexField.value = normalized;
          hexField.setAttribute('aria-invalid', 'false');
          swatch.style.backgroundColor = normalized;
          update({ hex: normalized });
        }, { type: 'color', key: 'color-picker-' + index });
        picker.parentElement.className = 'brand-kit-picker-field';
        field(card, 'Color label', color.label, value => update({ label: value }), { max: 80, key: 'color-label-' + index });
        field(card, 'Color role', color.role, value => update({ role: value }), {
          choices: kit.COLOR_ROLES.map(role => [role, labels[role]]), key: 'color-role-' + index
        });
        evidence(card, color.source);
        if (typeof root.EyeDropper === 'function') {
          button(card, 'Pick from screen', async () => {
            try {
              const before = data().palette[index];
              const result = await new root.EyeDropper().open();
              if (editable() && data().palette[index] === before && kit.hex(result.sRGBHex)) {
                update({ hex: kit.hex(result.sRGBHex) }, true, 'color-hex-' + index);
              }
            } catch (error) {
              if (error?.name !== 'AbortError' && current()) feedback('Use the color picker or enter a HEX value.');
            }
          });
        }
        const actions = node('div', card);
        actions.className = 'brand-kit-actions';
        for (const [offset, label] of [[-1, 'Move earlier'], [1, 'Move later']]) {
          const target = index + offset;
          const control = button(actions, label, () => {
            const next = data().palette.slice();
            [next[target], next[index]] = [next[index], next[target]];
            change({ ...data(), palette: next }, true, 'color-hex-' + target);
          });
          control.setAttribute('aria-label', t(label));
          control.title = t(label);
          control.textContent = offset < 0 ? '↑' : '↓';
          control.disabled = target < 0 || target >= palette.length;
        }
        button(actions, 'Remove color', () => itemChange('palette', index, null, true, 'add-color'));
      });
      if (!state.readOnly) {
        const actions = node('div', panel);
        actions.className = 'brand-kit-actions';
        button(actions, 'Add color', () => {
          change({ ...data(), palette: [...palette, { hex: '', label: '', role: 'additional', source: null }] },
            true, 'color-hex-' + palette.length);
        }, 'add-color', true).disabled = palette.length >= kit.MAX_COLORS;
        button(actions, 'Discover colors from website', () => websiteRequest('colors'), 'discover-colors');
        const oldColors = state.brand.brand_core?.brandAssets?.colors;
        const convertible = Array.isArray(oldColors) ? [...new Set(oldColors.map(kit.hex).filter(Boolean))]
          .filter(color => !palette.some(item => kit.hex(item.hex) === color)) : [];
        if (convertible.length) {
          const legacy = node('details', panel);
          node('summary', legacy, t('Review saved HEX colors'));
          for (const color of convertible.slice(0, kit.MAX_COLORS)) {
            button(legacy, color, () => change({ ...data(), palette: [...palette,
              { hex: color, label: '', role: 'additional', source: null }] }, true, 'color-hex-' + palette.length))
              .disabled = palette.length >= kit.MAX_COLORS;
          }
        }
        if (typeof root.EyeDropper !== 'function') node('p', panel, t('Use the color picker or enter a HEX value.')).className = 'brand-kit-caption';
        candidatesFor(panel, 'colors');
      }
    }
    function chooseFont(role, id, weight, source = null) {
      const selected = kit.font(id);
      const fonts = data().fonts.filter(item => item.role !== role);
      if (selected) fonts.push({ role, id, weight: weight || selected.weights[0], source });
      change({ ...data(), fonts }, true, 'font-' + role);
    }
    function setFont(element, selection, text, failureStatus) {
      const font = selection && kit.font(selection.id);
      element.style.fontFamily = font ? '"Kit ' + font.name + '", ' + font.fallback : '';
      element.style.fontWeight = font ? String(selection.weight) : '';
      if (!font || !doc.fonts) return;
      const declaration = selection.weight + ' 16px "Kit ' + font.name + '"';
      doc.fonts.load(declaration, text || 'Aa').then(loaded => {
        if (element.isConnected && element.style.fontFamily.includes('Kit ' + font.name) && !loaded.length) {
          element.title = t('Font preview unavailable');
          if (failureStatus) failureStatus.textContent = element.title;
        }
      }).catch(() => {
        if (!element.isConnected) return;
        element.title = t('Font preview unavailable');
        if (failureStatus) failureStatus.textContent = element.title;
      });
    }
    function renderTypography() {
      const panel = section('typography', 'Typography', 'Choose fonts and compare the pairing in your preview.');
      const roles = node('div', panel);
      roles.className = 'brand-kit-fonts';
      for (const role of kit.FONT_ROLES) {
        const selected = data().fonts.find(item => item.role === role);
        const font = selected && kit.font(selected.id);
        const card = node('div', roles);
        card.className = 'brand-kit-font';
        if (!state.readOnly) {
          field(card, labels[role], font?.id || '', value => chooseFont(role, value), { key: 'font-' + role,
            choices: [['', 'Choose a font'], ...kit.FONTS.map(item => [item.id, item.name])] });
          if (font) field(card, 'Weight', String(selected.weight), value => chooseFont(role, font.id, Number(value), selected.source), {
            key: 'weight-' + role, choices: font.weights.map(weight => [String(weight), String(weight)])
          });
        } else node('strong', card, t(labels[role]) + ' · ' + (font?.name || t('Choose a font')));
        if (font) {
          const sample = node('p', card, t('A fresh perspective'));
          sample.className = 'brand-kit-type-sample';
          setFont(sample, selected, sample.textContent, node('small', card));
          const license = node('a', card, font.license);
          license.href = '/assets/brand-kit/fonts/' + font.id + '-OFL.txt';
          license.target = '_blank';
          license.rel = 'noopener noreferrer';
          evidence(card, selected.source);
        }
      }
      if (!state.readOnly) {
        const library = node('details', panel);
        library.dataset.disclosure = 'brand-kit-font-library';
        library.open = libraryOpen;
        library.addEventListener('toggle', () => { if (library.isConnected) libraryOpen = library.open; });
        node('summary', library, t('Browse font library'));
        field(library, 'Assign font to', libraryRole, value => { libraryRole = value; }, {
          choices: kit.FONT_ROLES.map(role => [role, labels[role]])
        });
        const specimens = node('div', library);
        specimens.className = 'brand-kit-fonts';
        for (const font of kit.FONTS) {
          const entry = button(specimens, font.name, () => chooseFont(libraryRole, font.id));
          entry.classList.add('brand-kit-specimen');
          const sample = node('span', entry, t('A fresh perspective'));
          setFont(sample, { id: font.id, weight: font.weights[0] }, sample.textContent, node('small', entry));
        }
        button(panel, 'Discover fonts from website', () => websiteRequest('fonts'), 'discover-fonts');
        candidatesFor(panel, 'fonts');
      }
    }
    function addReference(payload, id, type, url) {
      const item = { id, type, url, title: payload.title || '', description: '', notes: '', category: '' };
      if (!kit.valid({ ...kit.empty(), references: [item] })) throw new Error('Invalid reference');
      const thumbnail = decodePreview(payload.thumbnail);
      if (thumbnail) thumbnails.set(id, thumbnail);
      change({ ...data(), references: [...data().references, item] }, true, 'reference-title-' + id);
      if (type !== 'upload' && !thumbnail) feedback('Link added. A public thumbnail is unavailable.');
    }
    function readImage(file) {
      return new Promise((resolve, reject) => {
        const reader = new root.FileReader();
        reader.addEventListener('load', () => resolve(String(reader.result).split(',')[1]));
        reader.addEventListener('error', reject);
        reader.readAsDataURL(file);
      });
    }
    async function upload() {
      const selected = pendingFile;
      if (!editable() || !selected || data().references.length >= kit.MAX_REFERENCES) return;
      const { file, id } = selected;
      if (file.size > kit.MAX_IMAGE_BYTES || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
        feedback('Choose a supported PNG, JPEG, WebP or GIF image up to 2 MB.');
        return;
      }
      try {
        const base64 = await readImage(file);
        if (!editable() || pendingFile !== selected) return;
        await request('upload', { mediaId: id, mime: file.type, base64 }, payload => {
          if (payload.mediaId !== id) throw new Error('Invalid upload');
          addReference({}, id, 'upload', null);
          pendingFile = null;
          feedback('Image added to your draft.');
        }, 'reference-title-' + id);
      } catch { if (current()) feedback('The image could not be read. Choose the file again.'); }
    }
    function renderReferences() {
      const panel = section('references', 'Visual references', 'Collect images and add notes about the details you want to reuse.');
      const references = data().references;
      if (!references.length) node('p', panel, t('No visual references yet.'));
      const gallery = node('div', panel);
      gallery.className = 'brand-kit-gallery';
      for (const [index, item] of references.entries()) {
        const card = node('article', gallery);
        card.className = 'brand-kit-reference';
        const stage = node('div', card);
        stage.className = 'brand-kit-thumbnail';
        const fallback = () => stage.replaceChildren(node('span', null, t('Preview unavailable')));
        if (item.type === 'upload' || thumbnails.has(item.id)) {
          const image = node('img', stage);
          image.alt = item.title || t('Visual reference image');
          image.loading = 'lazy';
          image.addEventListener('error', fallback, { once: true });
          image.src = item.type === 'upload' ? mediaUrl(item.id) : thumbnails.get(item.id);
        } else fallback();
        if (item.url && kit.publicLink(item.url)) {
          const link = node('a', card, new URL(item.url).hostname);
          link.href = item.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          if (!state.readOnly && !thumbnails.has(item.id)) button(card, 'Try public preview', () => {
            void request('reference', { type: item.type, url: item.url }, result => {
              const thumbnail = decodePreview(result.thumbnail);
              if (thumbnail) thumbnails.set(item.id, thumbnail);
              else feedback('A public thumbnail is unavailable.');
            }, 'reference-title-' + item.id);
          });
        }
        if (state.readOnly) {
          for (const value of [item.title, item.description, item.category && t(labels[item.category]), item.notes]) {
            if (value) node('p', card, value);
          }
          continue;
        }
        const update = patch => itemChange('references', index, { ...data().references[index], ...patch }, false);
        field(card, 'Reference title', item.title, value => {
          update({ title: value });
          const image = stage.querySelector('img');
          if (image) image.alt = value || t('Visual reference image');
        }, { max: 100, key: 'reference-title-' + item.id });
        field(card, 'Description', item.description, value => update({ description: value }), { max: 240 });
        field(card, 'What do you like about this?', item.category, value => update({ category: value }), {
          choices: [['', 'Choose a detail'], ...kit.CATEGORIES.map(key => [key, labels[key]])]
        });
        field(card, 'Creative direction notes', item.notes, value => update({ notes: value }), { max: 240 });
        button(card, 'Remove reference', () => {
          thumbnails.delete(item.id);
          itemChange('references', index, null, true, 'reference-url');
        });
      }
      if (state.readOnly) return;
      const actions = node('div', panel);
      actions.className = 'brand-kit-reference-add';
      field(actions, 'Reference link type', formType, value => { formType = value; }, {
        choices: [['page', 'Public post or page'], ['image', 'Public image URL']]
      });
      field(actions, 'Public HTTPS link', formUrl, value => { formUrl = value; }, { type: 'url', max: 2048, key: 'reference-url' });
      const limitReached = references.length >= kit.MAX_REFERENCES;
      button(actions, 'Add reference link', () => {
        const url = kit.publicLink(formUrl.trim());
        if (!url) { feedback('Enter a public HTTPS link.'); return; }
        const type = formType;
        const id = requestId();
        void request('reference', { type, url }, payload => {
          if (payload.url !== url) throw new Error('Invalid reference');
          addReference(payload, id, type, url);
          formUrl = '';
        }, 'reference-title-' + id);
      }).disabled = limitReached;
      const uploadLabel = node('label', actions, t('Reference image'));
      const input = node('input', uploadLabel);
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp,image/gif';
      input.disabled = limitReached;
      input.addEventListener('change', () => {
        pendingFile = input.files[0] ? { file: input.files[0], id: requestId() } : null;
        if (pendingFile) uploadButton.disabled = false;
        filename.textContent = pendingFile?.file.name || '';
      });
      const filename = node('span', actions, pendingFile?.file.name);
      filename.className = 'brand-kit-caption';
      const uploadButton = button(actions, 'Upload reference image', () => { void upload(); }, 'reference-upload');
      uploadButton.disabled = limitReached || !pendingFile;
      if (limitReached) node('p', panel, t('Remove a reference before adding another.'));
    }
    function updatePreview() {
      if (!preview) return;
      const { palette, fonts } = data();
      const role = name => kit.hex(palette.find(item => item.role === name)?.hex);
      const background = role('background'), foreground = role('text'), primary = role('primary'), accent = role('accent');
      preview.card.style.setProperty('--kit-background', background || '');
      preview.card.style.setProperty('--kit-text', foreground || '');
      preview.card.style.setProperty('--kit-primary', primary || '');
      preview.card.style.setProperty('--kit-accent', accent || '');
      const ratio = kit.contrast(background, foreground);
      preview.contrast.textContent = ratio ? t('Text contrast') + ' · ' + ratio.toFixed(2) + ':1 · '
        + t(ratio >= 4.5 ? 'Meets WCAG AA for normal text' : 'Below WCAG AA for normal text') : '';
      setFont(preview.heading, fonts.find(item => item.role === 'heading'), preview.heading.textContent);
      setFont(preview.body, fonts.find(item => item.role === 'body'), preview.body.textContent);
      setFont(preview.display, fonts.find(item => item.role === 'display'), preview.display.textContent);
      preview.badge.textContent = t(dirty() ? 'Unsaved changes' : kit.valid(confirmed()) ? 'Confirmed Brand Kit' : 'Sample preview');
      if (preview.save) preview.save.disabled = !dirty() || !editable();
    }
    function renderPreview() {
      const panel = section('preview', 'Visual identity preview');
      const badge = node('p', panel);
      badge.className = 'brand-kit-caption';
      const card = node('div', panel);
      card.className = 'brand-kit-sample';
      const mark = node('div', card);
      mark.className = 'brand-kit-sample-mark';
      if (state.brand.logo_url) root.FunklixBrandLogo?.render(mark, state.brand, { label: t('Brand Logo') });
      const display = node('p', card, state.brand.name);
      display.className = 'brand-kit-sample-brand';
      const heading = node('p', card, t('A fresh perspective'));
      heading.className = 'brand-kit-sample-heading';
      const body = node('p', card, t('A little more color. A clearer voice.'));
      body.className = 'brand-kit-sample-body';
      const contrast = node('p', panel);
      contrast.className = 'brand-kit-caption';
      const saveButton = state.readOnly ? null : button(panel, 'Review and save Brand Kit', () => { void save(); }, 'save-brand-kit', true);
      preview = { card, badge, display, heading, body, contrast, save: saveButton };
      updatePreview();
    }
    function draw(focusKey) {
      if (!host || !current()) return;
      host.replaceChildren();
      renderPreview();
      renderPalette();
      renderTypography();
      renderReferences();
      statusNode = node('p', host, t(status || ''));
      statusNode.className = 'brand-kit-status';
      statusNode.setAttribute('role', 'status');
      if (!editable() && !state.readOnly) {
        for (const control of host.querySelectorAll('input,button,select')) control.disabled = true;
      }
      if (operation) button(host, 'Cancel request', () => {
        operation.abort();
        operation = null;
        feedback('Request canceled or timed out.');
        draw('discover-' + (candidates?.kind || 'colors'));
      }, 'kit-cancel');
      if (focusKey) [...host.querySelectorAll('[data-kit-key]')].find(item => item.dataset.kitKey === focusKey)?.focus();
    }
    return {
      attach(element) { host = element; draw(); },
      invalidate() { operation?.abort(); operation = null; thumbnails.clear(); host = null; pendingFile = null; },
      reset() { operation?.abort(); operation = null; candidates = null; status = ''; pendingFile = null; formUrl = ''; thumbnails.clear(); }
    };
  }
  root.FunklixBrandKit = { create };
})(globalThis);

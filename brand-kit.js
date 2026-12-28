(function (root) {
  'use strict';
  const kit = root.FunklixBrandKitContract;
  const recommendations = root.FunklixBrandKitRecommendation;
  const labels = {
    primary: 'Primary', secondary: 'Secondary', accent: 'Accent', background: 'Background', text: 'Text',
    additional: 'Additional', heading: 'Heading font', body: 'Body font', display: 'Display font',
    colors: 'Colors', typography: 'Typography', composition: 'Composition', photography: 'Photography',
    illustration: 'Illustration', mood: 'Mood', overall: 'Overall style'
  };

  const discoveryErrors = {
    invalid_url: 'Save a public HTTPS website in Brand Profile.',
    network: 'Could not reach the website. Check the saved address and try again.',
    timeout: 'The website took too long to respond. Try again.',
    restricted: 'Access to public website styles is restricted. Add colors or fonts manually.',
    redirect_rejected: 'The website redirects outside the allowed site. Save its final public address and try again.',
    unsupported_content_type: 'The saved address did not return a webpage. Check the address in Brand Profile.',
    resource_limit: 'Website discovery reached a scan limit before finding styles. Try another public page or add colors and fonts manually.',
    service: 'Website discovery is temporarily unavailable. Try again.'
  };

  function create({ doc, state, current, generation, workspaceId, fetchImpl, t, requestId, save }) {
    let host, operation, status, statusNode, preview, formUrl = '', formType = 'page', pendingFile, candidates;
    let libraryOpen = false, libraryRole = 'heading', editingPalette = false, editingFonts = false, referenceForm = '';
    let showPaletteErrors = false, renderedRevision;
    const openReferences = new Set();
    const expandedCandidates = new Set();
    const candidateDisclosures = new Set();
    const replacements = new Set();
    const thumbnails = new Map();
    const sectionStatuses = new Map();
    const editable = () => current() && !state.readOnly && !state.pending && !operation && !state.returning && !state.syncRequired;
    const data = () => state.core[kit.KEY] || kit.empty();
    const confirmed = () => state.brand.brand_core?.[kit.KEY];
    const equal = root.BrandWriteContract.equal;
    const staleSections = () => recommendations.conflicts(state.kitRecommendation, state.brand, data(), equal);
    function savedWebsite() {
      const core = state.brand.brand_core;
      const link = kit.publicLink(core?.brandAssets?.domain || core?.website || state.brand.domain);
      if (!link) return null;
      const url = new URL(link);
      url.search = '';
      url.hash = '';
      return url.href;
    }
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
    function section(parent, key, title) {
      const panel = node('section', parent);
      panel.dataset.brandVisual = key;
      panel.className = 'brand-kit-panel';
      const heading = node('header', panel);
      heading.className = 'brand-kit-panel-heading';
      node('h4', heading, t(title));
      if (['colors', 'typography', 'references'].includes(key)) {
        const status = node('span', heading);
        status.className = 'brand-kit-caption';
        sectionStatuses.set(key === 'colors' ? 'palette' : key === 'typography' ? 'fonts' : key, status);
      }
      return panel;
    }
    function feedback(message) {
      status = message;
      if (statusNode) statusNode.textContent = t(message);
    }
    function change(next, rerender = true, focusKey) {
      if (!editable()) return;
      state.core[kit.KEY] = next;
      if (showPaletteErrors && next.palette.every(color => kit.hex(color.hex))) showPaletteErrors = false;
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
      feedback(action === 'discover' ? 'Scanning website…' : 'Working…');
      draw('kit-cancel');
      try {
        const response = await fetchImpl('/api/brands/' + state.brand.id + '/brand-kit', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          signal: task.signal, body: JSON.stringify({ action, workspaceId, revision: Number(revision), ...detail })
        });
        const payload = await response.json();
        if (!current() || generation() !== requestGeneration || operation !== task || task.signal.aborted || state.readOnly) return;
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
          feedback(payload?.code === 'WEBSITE_DISCOVERY_FAILED'
            ? discoveryErrors[payload.issue?.category] || discoveryErrors.service
            : messages[payload?.code] || 'Brand Kit request failed. Your inputs are retained. Try again.');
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
    function websiteRequest() {
      if (!editable()) return;
      candidates = null;
      expandedCandidates.clear();
      candidateDisclosures.clear();
      replacements.clear();
      void request('discover', {}, payload => {
        const colors = Array.isArray(payload.colors) ? payload.colors.slice(0, 10).filter(kit.discoveryColor) : [];
        const fonts = Array.isArray(payload.fonts) ? payload.fonts.slice(0, 10).filter(kit.discoveryFont) : [];
        const rejected = colors.length < (payload.colors?.length || 0) || fonts.length < (payload.fonts?.length || 0);
        const details = {
          restricted: discoveryErrors.restricted,
          timeout: discoveryErrors.timeout,
          styles_unavailable: 'Public styles could not be loaded. Try again.',
          rendering_may_be_required: 'This website may load styles after the page opens. Add colors or fonts manually.'
        };
        candidates = { revision: state.brand.revision, colors, fonts, sourceUrl: kit.publicLink(payload.sourceUrl),
          partial: payload.diagnostics?.coverage === 'partial' || rejected, outcome: payload.outcome };
        candidates.recommendation = recommendations.recommend(candidates, state.brand.brand_core);
        if (payload.outcome === 'historical_evidence') {
          feedback('Previously reviewed website evidence is available. Review its source before adding it.');
          return;
        }
        if (!payload.outcome && (colors.length || fonts.length)) {
          feedback('New suggestions found');
          return;
        }
        const hasFonts = fonts.some(font => font.status !== 'system');
        if (colors.length && hasFonts) feedback(payload.diagnostics?.warnings?.length || rejected
          ? 'Colors and fonts found. Some website styles could not be reviewed.'
          : 'Colors and fonts found. Review the suggestions below.');
        else if (colors.length) feedback(payload.diagnostics?.coverage === 'partial'
          ? 'Colors found in a partial scan. No website fonts could be identified.'
          : 'Colors found. No website fonts could be identified.');
        else if (hasFonts) feedback(payload.diagnostics?.coverage === 'partial'
          ? 'Fonts found in a partial scan. No usable website colors were found.'
          : 'Fonts found. No usable website colors were found.');
        else feedback(rejected ? discoveryErrors.service : details[payload.outcome]
          || (payload.diagnostics?.coverage === 'partial' ? 'The partial scan found no usable styling. Add colors or fonts manually.' : '')
          || 'No usable website styling was found. You can still add colors and fonts manually.');
      }, 'refresh-website');
    }
    function evidence(parent, source) {
      if (!source || !kit.publicLink(source.url)) return;
      const link = node('a', parent, t('Website evidence') + ' · ' + t(source.evidence));
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    function candidateState(row, saved, selected) {
      if (saved || selected) node('span', row, t(saved ? 'Matches saved selection' : 'In your unsaved changes')).className = 'brand-kit-caption';
    }
    function candidatesFor(panel, kind) {
      if (!candidates || candidates.revision !== state.brand.revision || !candidates[kind].length) return;
      const disclosure = node('details', panel);
      disclosure.className = 'brand-kit-candidate-disclosure';
      disclosure.dataset.keepOpen = '';
      disclosure.open = candidateDisclosures.has(kind);
      disclosure.addEventListener('toggle', () => {
        if (!disclosure.isConnected) return;
        if (disclosure.open) candidateDisclosures.add(kind); else candidateDisclosures.delete(kind);
      });
      const heading = node('summary', disclosure, t(kind === 'colors' ? 'Website color candidates' : 'Website font candidates'));
      heading.dataset.kitKey = 'candidates-' + kind;
      const list = node('div', disclosure);
      list.className = 'brand-kit-candidates';
      let additional;
      for (const [index, item] of candidates[kind].entries()) {
        if (index === 4) {
          const disclosure = node('details', list);
          disclosure.open = expandedCandidates.has(kind);
          disclosure.addEventListener('toggle', () => {
            if (!disclosure.isConnected) return;
            if (disclosure.open) expandedCandidates.add(kind); else expandedCandidates.delete(kind);
          });
          node('summary', disclosure, t('Show more website candidates'));
          additional = node('div', disclosure);
          additional.className = 'brand-kit-more-candidates';
        }
        const row = node('div', additional || list);
        row.className = 'brand-kit-candidate';
        const dismiss = () => {
          candidates[kind].splice(index, 1);
          candidates.recommendation = recommendations.recommend(candidates, state.brand.brand_core);
        };
        const description = node('div', row);
        description.className = 'brand-kit-candidate-description';
        const actions = node('div', row);
        actions.className = 'brand-kit-actions';
        if (kind === 'colors') {
          const color = { hex: item.hex, label: '', role: item.role, source: item.source };
          const swatch = node('span', description);
          swatch.className = 'brand-kit-swatch';
          swatch.style.backgroundColor = item.hexWithAlpha || color.hex;
          node('strong', description, (item.hexWithAlpha || color.hex) + ' · ' + t(labels[color.role]));
          if (item.hexWithAlpha) node('span', description, t('Translucent website color. Added as solid HEX.')).className = 'brand-kit-caption';
          const matches = entry => kit.hex(entry.hex) === color.hex;
          const already = data().palette.some(matches);
          candidateState(description, confirmed()?.palette?.some(matches), already);
          const include = edit => {
            if (!editable()) return;
            const palette = data().palette;
            dismiss();
            if (edit) editingPalette = true;
            change({ ...data(), palette: [...palette, color] }, true,
              edit ? 'color-hex-' + palette.length : 'candidates-colors');
          };
          button(actions, 'Add color', () => include(false)).disabled = !editable() || already || data().palette.length >= kit.MAX_COLORS;
          button(actions, 'Edit and add', () => include(true)).disabled = !editable() || already || data().palette.length >= kit.MAX_COLORS;
          if (data().palette.length && !already) {
            const details = node('details', actions);
            node('summary', details, t('Replace a color'));
            let replacement = '';
            const target = field(details, 'Color to replace', replacement, value => {
              replacement = value;
              replace.disabled = value === '';
            }, { choices: [['', 'Choose a saved or draft color'], ...data().palette.map((entry, position) =>
              [String(position), (entry.label || entry.hex) + ' · ' + t(labels[entry.role])])] });
            target.disabled = !editable();
            const replace = button(details, 'Replace selected color', () => {
              if (!editable() || replacement === '') return;
              const position = Number(replacement), entry = data().palette[position];
              dismiss();
              itemChange('palette', position, { ...entry, hex: color.hex, source: color.source }, true, 'candidates-colors');
            });
            replace.disabled = true;
          }
        } else {
          const match = kit.fontMatch(item.family);
          node('strong', description, item.family + ' · ' + t(labels[item.role]));
          const fontStatus = { supported: 'Exact supported font', recognized: 'Recognized font · check availability and license',
            system: 'System fallback', unavailable: 'Website font unavailable' };
          const previewFont = match || kit.fontMatch(item.family.replace(/ Variable$/i, ''));
          if (previewFont) {
            if (!match) node('span', description, t('Bundled preview · {font}').replace('{font}', previewFont.name)).className = 'brand-kit-caption';
            const sample = node('p', description, t('A fresh perspective'));
            sample.className = 'brand-kit-type-sample';
            setFont(sample, { id: previewFont.id, weight: previewFont.weights[0] }, sample.textContent, node('small', description));
          }
          node('span', description, t(fontStatus[item.status])).className = 'brand-kit-caption';
          const confidence = item.source.evidence === 'Previously reviewed website evidence' ? item.source.evidence
            : item.score >= 8 ? 'Stronger CSS evidence' : 'Limited CSS evidence';
          node('span', description, t(confidence)).className = 'brand-kit-caption';
          const matchesRole = font => font.role === item.role && font.id === match?.id;
          candidateState(description, confirmed()?.fonts?.some(matchesRole), data().fonts.some(matchesRole));
          if (match) {
            let role = item.role;
            const saveChoice = () => {
              if (!editable()) return;
              dismiss();
              chooseFont(role, match.id, match.weights[0], item.source);
            };
            const valid = kit.valid({ ...kit.empty(), fonts: [{ role, id: match.id, weight: match.weights[0], source: item.source }] });
            const updateAssign = () => {
              const currentFont = data().fonts.find(font => font.role === role);
              assign.textContent = currentFont ? t('Replace {font}').replace('{font}', kit.font(currentFont.id)?.name) : t('Accept');
              assign.disabled = !editable() || !valid || currentFont?.id === match.id;
            };
            field(actions, 'Assign font to', role, value => { role = value; updateAssign(); }, {
              choices: kit.FONT_ROLES.map(value => [value, labels[value]])
            });
            const assign = button(actions, 'Accept', saveChoice);
            updateAssign();
          } else button(actions, 'Choose a supported font', () => {
            editingFonts = true;
            libraryOpen = true;
            libraryRole = item.role;
            draw('font-library');
          }).disabled = !editable();
        }
        const source = node('details', description);
        source.className = 'brand-kit-source';
        node('summary', source, t(item.source.evidence === 'Previously reviewed website evidence' ? item.source.evidence : 'Website evidence'));
        evidence(source, item.source);
        button(actions, 'Ignore', () => { dismiss(); draw('candidates-' + kind); }).disabled = !editable();
      }
    }
    function renderPalette(parent) {
      const panel = section(parent, 'colors', 'Brand colors');
      const palette = data().palette;
      if (!palette.length) node('p', panel, t('No brand colors saved yet')).className = 'brand-kit-caption';
      const grid = node('div', panel);
      grid.className = 'brand-kit-palette';
      grid.classList.toggle('is-editing', editingPalette && !state.readOnly);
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
        if (state.readOnly || !editingPalette) {
          card.setAttribute('role', 'img');
          card.setAttribute('aria-label', [color.label, t(labels[color.role]), color.hex].filter(Boolean).join(' · '));
          if (color.label) node('span', card, color.label).className = 'brand-kit-caption';
          return;
        }
        let touched = false;
        const hexField = field(card, 'HEX color', color.hex, value => {
          touched = true;
          const normalized = kit.hex(value);
          validateHex(true);
          swatch.style.backgroundColor = normalized || '';
          if (normalized) picker.value = normalized;
          update({ hex: value });
        }, { max: 7, key: 'color-hex-' + index });
        hexField.parentElement.className = 'brand-kit-hex-field';
        const error = node('span', hexField.parentElement, t('Enter a three- or six-digit HEX color.'));
        error.id = 'brand-kit-hex-error-' + index;
        error.className = 'brand-kit-caption brand-kit-field-error';
        hexField.setAttribute('aria-describedby', error.id);
        function validateHex(showError) {
          error.hidden = !showError || !!kit.hex(hexField.value);
          hexField.setAttribute('aria-invalid', String(!error.hidden));
        }
        validateHex(!!color.hex || showPaletteErrors);
        hexField.addEventListener('blur', () => {
          const normalized = kit.hex(hexField.value);
          if (normalized) { hexField.value = normalized; update({ hex: normalized }); }
          else if (touched) validateHex(true);
        });
        const picker = field(card, 'Color picker', kit.hex(color.hex) || '#000000', value => {
          const normalized = kit.hex(value);
          hexField.value = normalized;
          validateHex(true);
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
        button(actions, 'Remove color', () => {
          if (palette.length === 1) editingPalette = false;
          itemChange('palette', index, null, true, 'add-color');
        });
      });
      if (!state.readOnly) {
        const actions = node('div', panel);
        actions.className = 'brand-kit-actions';
        if (palette.length) button(actions, editingPalette ? 'Done editing palette' : 'Edit palette', () => {
          editingPalette = !editingPalette;
          draw('edit-palette');
        }, 'edit-palette');
        button(actions, 'Add color', () => {
          editingPalette = true;
          showPaletteErrors = false;
          change({ ...data(), palette: [...palette, { hex: '', label: '', role: 'additional', source: null }] },
            true, 'color-hex-' + palette.length);
        }, 'add-color').disabled = palette.length >= kit.MAX_COLORS;
        const oldColors = state.brand.brand_core?.brandAssets?.colors;
        const convertible = Array.isArray(oldColors) ? [...new Set(oldColors.map(kit.hex).filter(Boolean))]
          .filter(color => !palette.some(item => kit.hex(item.hex) === color)) : [];
        if (convertible.length) {
          const legacy = node('details', panel);
          node('summary', legacy, t('Review saved HEX colors'));
          for (const color of convertible.slice(0, kit.MAX_COLORS)) {
            button(legacy, color, () => {
              editingPalette = true;
              change({ ...data(), palette: [...data().palette, { hex: color, label: '', role: 'additional', source: null }] },
                true, 'color-hex-' + palette.length);
            })
              .disabled = palette.length >= kit.MAX_COLORS;
          }
        }
        if (palette.length && editingPalette && typeof root.EyeDropper !== 'function') node('p', panel, t('Use the color picker or enter a HEX value.')).className = 'brand-kit-caption';
        candidatesFor(panel, 'colors');
      }
    }
    function chooseFont(role, id, weight, source = null) {
      const selected = kit.font(id);
      const fonts = data().fonts.slice();
      const position = fonts.findIndex(item => item.role === role);
      const selection = { role, id, weight: weight || selected?.weights[0], source };
      if (position === -1 && selected) fonts.push(selection);
      else if (position !== -1) fonts.splice(position, 1, ...(selected ? [selection] : []));
      change({ ...data(), fonts }, true, editingFonts ? 'font-' + role : 'edit-fonts');
    }
    function setFont(element, selection, text, failureStatus) {
      const font = selection && kit.font(selection.id);
      const selectionKey = font ? font.id + ':' + selection.weight : '';
      if (element.dataset.fontSelection === selectionKey) return;
      element.dataset.fontSelection = selectionKey;
      element.style.fontFamily = font ? '"Kit ' + font.name + '", ' + font.fallback : '';
      element.style.fontWeight = font ? String(selection.weight) : '';
      delete element.dataset.fontPreview;
      if (failureStatus) failureStatus.textContent = '';
      if (!font || !doc.fonts) return;
      const declaration = selection.weight + ' 16px "Kit ' + font.name + '"';
      element.dataset.fontPreview = 'loading';
      function settle(loaded) {
        if (!element.isConnected || element.style.fontWeight !== String(selection.weight)
          || !element.style.fontFamily.includes('Kit ' + font.name)) return;
        if (loaded) delete element.dataset.fontPreview;
        else {
          element.dataset.fontPreview = 'unavailable';
          element.title = t('Font preview unavailable');
          if (failureStatus) failureStatus.textContent = element.title;
        }
      }
      doc.fonts.load(declaration, text || 'Aa').then(loaded => settle(loaded.length > 0), () => settle(false));
    }
    function renderTypography(parent) {
      const panel = section(parent, 'typography', 'Typography');
      const roles = node('div', panel);
      roles.className = 'brand-kit-fonts';
      for (const role of kit.FONT_ROLES) {
        const selected = data().fonts.find(item => item.role === role);
        const font = selected && kit.font(selected.id);
        if (!font && !editingFonts) continue;
        const card = node('div', roles);
        card.dataset.fontRole = role;
        card.className = 'brand-kit-font';
        if (!state.readOnly && editingFonts) {
          field(card, labels[role], font?.id || '', value => chooseFont(role, value), { key: 'font-' + role,
            choices: [['', 'Choose a font'], ...kit.FONTS.map(item => [item.id, item.name])] });
          if (font) field(card, 'Weight', String(selected.weight), value => chooseFont(role, font.id, Number(value), selected.source), {
            key: 'weight-' + role, choices: font.weights.map(weight => [String(weight), String(weight)])
          });
        } else node('strong', card, t(labels[role]) + ' · ' + (font?.name || t('Choose a font')));
        if (font) {
          const sample = node('p', card, t(role === 'body' ? 'Bring your ideas into focus. Share the moments that matter.' : 'A fresh perspective'));
          sample.className = 'brand-kit-type-sample';
          setFont(sample, selected, sample.textContent, node('small', card));
          if (!editingFonts) continue;
          const license = node('a', card, font.license);
          license.href = '/assets/brand-kit/fonts/' + font.id + '-OFL.txt';
          license.target = '_blank';
          license.rel = 'noopener noreferrer';
          evidence(card, selected.source);
        }
      }
      if (!data().fonts.length && !editingFonts) node('p', panel, t('No brand fonts saved yet')).className = 'brand-kit-caption';
      if (!state.readOnly) {
        button(panel, editingFonts ? 'Done changing fonts' : 'Change fonts', () => {
          editingFonts = !editingFonts;
          draw('edit-fonts');
        }, 'edit-fonts');
        if (editingFonts) {
          const library = node('details', panel);
          library.dataset.disclosure = 'brand-kit-font-library';
          library.open = libraryOpen;
          library.addEventListener('toggle', () => { if (library.isConnected) libraryOpen = library.open; });
          node('summary', library, t('Browse font library')).dataset.kitKey = 'font-library';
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
        }
        candidatesFor(panel, 'fonts');
      }
    }
    function addReference(payload, id, type, url) {
      const item = { id, type, url, title: payload.title || '', description: '', notes: '', category: '' };
      if (!kit.valid({ ...kit.empty(), references: [item] })) throw new Error('Invalid reference');
      const thumbnail = decodePreview(payload.thumbnail);
      if (thumbnail) thumbnails.set(id, thumbnail);
      openReferences.add(id);
      referenceForm = '';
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
    function renderReferences(parent) {
      const panel = section(parent, 'references', 'Visual references');
      const references = data().references;
      if (!references.length) node('p', panel, t('No visual references yet.')).className = 'brand-kit-caption';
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
        const title = node('strong', card, item.title || t('Visual reference image'));
        const details = node('details', card);
        details.dataset.disclosure = 'brand-kit-reference-' + item.id;
        details.open = openReferences.has(item.id);
        details.addEventListener('toggle', () => {
          if (!details.isConnected) return;
          if (details.open) openReferences.add(item.id); else openReferences.delete(item.id);
        });
        node('summary', details, t('Reference details'));
        if (item.url && kit.publicLink(item.url)) {
          const link = node('a', details, new URL(item.url).hostname);
          link.href = item.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          if (!state.readOnly && !thumbnails.has(item.id)) button(details, 'Try public preview', () => {
            void request('reference', { type: item.type, url: item.url }, result => {
              const thumbnail = decodePreview(result.thumbnail);
              if (thumbnail) thumbnails.set(item.id, thumbnail);
              else feedback('A public thumbnail is unavailable.');
            }, 'reference-title-' + item.id);
          });
        }
        if (state.readOnly) {
          for (const value of [item.title, item.description, item.category && t(labels[item.category]), item.notes]) {
            if (value) node('p', details, value);
          }
          continue;
        }
        const update = patch => itemChange('references', index, { ...data().references[index], ...patch }, false);
        field(details, 'Reference title', item.title, value => {
          update({ title: value });
          title.textContent = value || t('Visual reference image');
          const image = stage.querySelector('img');
          if (image) image.alt = value || t('Visual reference image');
        }, { max: 100, key: 'reference-title-' + item.id });
        field(details, 'Description', item.description, value => update({ description: value }), { max: 240 });
        field(details, 'What do you like about this?', item.category, value => update({ category: value }), {
          choices: [['', 'Choose a detail'], ...kit.CATEGORIES.map(key => [key, labels[key]])]
        });
        field(details, 'Creative direction notes', item.notes, value => update({ notes: value }), { max: 240 });
        button(details, 'Remove reference', () => {
          thumbnails.delete(item.id);
          openReferences.delete(item.id);
          itemChange('references', index, null, true, 'add-reference-link');
        });
      }
      if (state.readOnly) return;
      const limitReached = references.length >= kit.MAX_REFERENCES;
      const controls = node('div', panel);
      controls.className = 'brand-kit-actions';
      for (const [type, label, focus] of [['image', 'Add image', 'reference-file'], ['link', 'Add link', 'reference-url']]) {
        const toggle = button(controls, label, () => { referenceForm = type; draw(focus); }, 'add-reference-' + type);
        toggle.setAttribute('aria-expanded', String(referenceForm === type && !limitReached));
        toggle.disabled = limitReached;
      }
      if (limitReached) node('p', panel, t('Remove a reference before adding another.'));
      if (!referenceForm || limitReached) return;
      const actions = node('div', panel);
      actions.className = 'brand-kit-reference-add';
      if (referenceForm === 'link') {
        field(actions, 'Reference link type', formType, value => { formType = value; }, {
          choices: [['page', 'Public post or page'], ['image', 'Public image URL']]
        });
        field(actions, 'Public HTTPS link', formUrl, value => { formUrl = value; }, { type: 'url', max: 2048, key: 'reference-url' });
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
        });
        return;
      }
      const uploadLabel = node('label', actions, t('Reference image'));
      const input = node('input', uploadLabel);
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp,image/gif';
      input.dataset.kitKey = 'reference-file';
      input.addEventListener('change', () => {
        pendingFile = input.files[0] ? { file: input.files[0], id: requestId() } : null;
        if (pendingFile) uploadButton.disabled = false;
        filename.textContent = pendingFile?.file.name || '';
      });
      const filename = node('span', actions, pendingFile?.file.name);
      filename.className = 'brand-kit-caption';
      const uploadButton = button(actions, 'Upload reference image', () => { void upload(); }, 'reference-upload');
      uploadButton.disabled = !pendingFile;
    }
    function description(value) {
      return Object.hasOwn(value, 'hex') ? value.hex || t('HEX color') : kit.font(value.id).name + ' ' + value.weight;
    }

    function adopt(rendered, customize) {
      if (!editable() || staleSections().length || candidates?.revision !== state.brand.revision) return;
      const plan = recommendations.plan(candidates.recommendation, data(), recommendations.coreKit(state.brand.brand_core), replacements);
      if (!equal(plan.next, rendered.next) || !equal(plan.decisions, rendered.decisions)) {
        feedback('Brand Kit draft changed. Review the updated recommendation.');
        draw(customize ? 'customize-recommended-kit' : 'use-recommended-kit');
        return;
      }
      if (plan.changed) {
        const saved = recommendations.coreKit(state.brand.brand_core);
        const base = { ...state.kitRecommendation?.base };
        for (const section of ['palette', 'fonts']) {
          if (!equal(data()[section], plan.next[section])) base[section] = saved[section];
        }
        state.kitRecommendation = { base, website: state.brand.brand_core?.brandAssets?.domain
          || state.brand.brand_core?.website || state.brand.domain || '' };
      }
      candidates.dismissed = true;
      if (customize) {
        editingPalette = true;
        editingFonts = true;
        feedback(plan.changed ? 'Recommendation added to your draft.' : '');
      } else feedback('Recommendation added to your draft.');
      const focus = customize ? 'edit-palette' : 'save-brand-kit';
      if (plan.changed) change(plan.next, true, focus); else draw(focus);
      if (!customize) void saveDraft();
    }

    function renderRecommendation(parent) {
      const proposed = candidates?.recommendation;
      if (!proposed || candidates.dismissed || (!candidates.colors.length && !candidates.fonts.length)) return;
      const plan = recommendations.plan(proposed, data(), recommendations.coreKit(state.brand.brand_core), replacements);
      const hasProposal = proposed.palette.length > 0 || proposed.fonts.length > 0;
      const panel = section(parent, 'recommendation', hasProposal ? 'Your recommended Brand Kit ✨' : 'Website styling review');
      panel.classList.add('brand-kit-recommendation');
      const heading = panel.querySelector('h4');
      heading.id = 'brand-kit-recommendation-title';
      panel.setAttribute('aria-labelledby', heading.id);
      if (hasProposal) {
        const visual = node('div', panel);
        visual.className = 'brand-kit-recommendation-visual';
        if (proposed.palette.length || plan.next.palette.length) {
          const palette = node('ul', visual);
          palette.className = 'brand-kit-recommendation-palette';
          palette.setAttribute('role', 'list');
          palette.setAttribute('aria-label', t('Recommended color palette'));
          const listed = new Set();
          for (const entry of [...proposed.palette.map(item => item.value), ...plan.next.palette]) {
            if (!kit.hex(entry.hex) || listed.has(entry.hex) || listed.size >= 8) continue;
            listed.add(entry.hex);
            const item = node('li', palette);
            const swatch = node('span', item);
            swatch.className = 'brand-kit-swatch';
            swatch.style.backgroundColor = entry.hex;
            swatch.setAttribute('aria-hidden', 'true');
            node('strong', item, t(labels[entry.role]));
            node('span', item, entry.hex).className = 'brand-kit-caption';
          }
        }
        const sample = node('div', visual);
        sample.className = 'brand-kit-sample';
        const role = name => kit.hex(plan.next.palette.find(color => color.role === name)?.hex);
        const safeContrast = plan.contrast >= recommendations.minimumContrast;
        if (safeContrast) {
          sample.style.setProperty('--kit-background', plan.background);
          sample.style.setProperty('--kit-text', plan.text);
        }
        sample.style.setProperty('--kit-primary', role('primary') || role('accent') || '');
        sample.style.setProperty('--kit-accent', role('accent') || '');
        const brand = node('p', sample, state.brand.name);
        brand.className = 'brand-kit-sample-brand';
        const title = node('p', sample, t('A fresh perspective'));
        title.className = 'brand-kit-sample-heading';
        const body = node('p', sample, t('Bring your ideas into focus. Share the moments that matter.'));
        body.className = 'brand-kit-sample-body';
        const fontStatus = node('small', sample);
        const previewFonts = plan.next.fonts;
        setFont(brand, previewFonts.find(font => font.role === 'display'), brand.textContent);
        setFont(title, previewFonts.find(font => font.role === 'heading'), title.textContent, fontStatus);
        setFont(body, previewFonts.find(font => font.role === 'body'), body.textContent, node('small', sample));
        const pairing = previewFonts.filter(font => font.role !== 'display')
          .map(font => t(labels[font.role]) + ' · ' + description(font)).join(' / ');
        if (pairing) node('p', visual, pairing).className = 'brand-kit-caption';
        if (plan.contrast !== null) {
          const result = t('Text contrast') + ' · ' + plan.contrast.toFixed(2) + ':1 · '
            + t(safeContrast ? 'Meets WCAG AA for normal text' : 'Below WCAG AA for normal text');
          node('p', visual, result).className = 'brand-kit-caption';
          if (plan.alternative) {
            const line = node('p', visual, t('Website text alternative with sufficient contrast: {hex}').replace('{hex}', plan.alternative.hex));
            line.className = 'brand-kit-caption';
            evidence(line, plan.alternative.source);
          }
        }
        if (!safeContrast) node('p', visual, t('The sample uses interface colors until an accessible text and background pair is selected.')).className = 'brand-kit-caption';
        if (!['heading', 'body'].every(role => previewFonts.some(font => font.role === role))) {
          node('p', visual, t('The sample uses the interface font for unassigned roles.')).className = 'brand-kit-caption';
        }
        node('p', panel, t('We found a visual direction for your brand. Review it, customize it or use the recommendation.'))
          .className = 'brand-kit-caption';
      }
      if (candidates.partial) node('p', panel, t('The scan covered only part of the website styling.')).className = 'brand-kit-caption';
      if (!proposed.palette.length) node('p', panel, t('No reliable color choices were found. You can edit the palette below.')).className = 'brand-kit-caption';
      if (proposed.fonts.length < 2) node('p', panel, t('Website evidence could not support a complete font pairing. Choose any missing font manually.')).className = 'brand-kit-caption';
      if (proposed.dnaUsed) node('p', panel, t('Approved Brand DNA helped break a tie between website candidates.')).className = 'brand-kit-caption';

      if (plan.decisions.length) {
        const comparison = node('ul', panel);
        comparison.className = 'brand-kit-recommendation-comparison';
        comparison.setAttribute('role', 'list');
        comparison.setAttribute('aria-label', t('Recommended changes'));
        for (const entry of plan.decisions) {
          const line = node('li', comparison);
          const { value, current, action, observed, kind } = entry;
          node('strong', line, t(labels[value.role]) + ' · ' + description(value));
          const status = action === 'add' ? 'Add to draft'
            : entry.confirmedMatch ? 'Matches saved selection'
            : entry.match ? 'In your unsaved changes' : 'Keep current by default';
          const explanation = t(entry.reason) + (kind && kind !== 'exact' ? ' ' + t('Website font: {font}').replace('{font}', observed.family) : '');
          node('span', line, explanation).className = 'brand-kit-caption';
          if (entry.confirmedMatch && entry.confirmedMatch.role !== value.role) {
            node('span', line, t('Saved as {role}').replace('{role}', t(labels[entry.confirmedMatch.role]))).className = 'brand-kit-caption';
          }
          if (entry.weightAdjusted) node('span', line, t('Nearest bundled weight to the website declaration.')).className = 'brand-kit-caption';
          if (action === 'choice' || action === 'replace') {
            const label = node('label', line);
            label.className = 'brand-kit-replacement-option';
            const check = node('input', label);
            check.type = 'checkbox';
            check.checked = action === 'replace';
            check.dataset.kitKey = 'replace-recommended-' + entry.key;
            node('span', label, t('Replace {role}: {current} → {proposed}')
              .replace('{role}', t(labels[value.role])).replace('{current}', description(current)).replace('{proposed}', description(value)));
            if (!check.checked) node('span', line, t(status)).className = 'brand-kit-caption';
            check.addEventListener('change', () => {
              if (check.checked) replacements.add(entry.choice); else replacements.delete(entry.choice);
              draw(check.dataset.kitKey);
            });
          } else node('span', line, t(status)).className = 'brand-kit-caption';
        }
      }
      if (kit.valid(confirmed())) node('p', panel, t('Other saved colors, fonts, Logo and references are kept.')).className = 'brand-kit-caption';

      const actions = node('div', panel);
      actions.className = 'brand-kit-actions';
      const stale = staleSections().length > 0;
      if (hasProposal) button(actions, 'Use recommended Brand Kit', () => adopt(plan, false), 'use-recommended-kit', true).disabled = !plan.changed || stale;
      button(actions, 'Customize', () => adopt(plan, true), 'customize-recommended-kit').disabled = stale;
      button(actions, 'Keep current', () => {
        candidates = null;
        feedback('Current Brand Kit kept.');
        draw('refresh-website');
      }, 'keep-current-kit');

      const details = node('details', panel);
      details.dataset.disclosure = 'brand-kit-recommendation-evidence';
      node('summary', details, t('Recommendation sources'));
      const sources = node('ul', details);
      for (const entry of plan.decisions) {
        const row = node('li', sources);
        node('span', row, (entry.observed.family || entry.value.hex) + ' · ');
        evidence(row, entry.observed.source);
      }
      for (const font of proposed.unsupported) {
        const row = node('li', sources);
        node('span', row, t('{font} is unavailable in the bundled library.').replace('{font}', font.family) + ' ');
        evidence(row, font.source);
      }
    }

    function saveDraft() {
      const invalid = data().palette.findIndex(color => !kit.hex(color.hex));
      if (invalid >= 0) {
        editingPalette = true;
        showPaletteErrors = true;
        draw('color-hex-' + invalid);
      }
      return save();
    }
    function updatePreview() {
      if (!preview) return;
      const value = data(), saved = confirmed() || kit.empty();
      for (const [key, status] of sectionStatuses) {
        status.textContent = t(!root.BrandWriteContract.equal(value[key], saved[key]) ? 'Unsaved changes' : saved[key].length ? 'Saved' : '');
      }
      const { palette, fonts } = value;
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
      if (preview.save) {
        preview.save.hidden = !dirty();
        preview.save.disabled = !dirty() || !editable();
      }
    }
    function renderPreview(parent) {
      const panel = section(parent, 'preview', 'Visual identity preview');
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
      const saveButton = state.readOnly ? null : button(panel, 'Review and save Brand Kit', () => { void saveDraft(); }, 'save-brand-kit', true);
      preview = { card, badge, display, heading, body, contrast, save: saveButton };
      updatePreview();
    }
    function draw(focusKey) {
      if (!host?.isConnected || !current()) return;
      host.replaceChildren();
      sectionStatuses.clear();
      if (renderedRevision !== state.brand.revision && !dirty()) {
        editingPalette = false;
        editingFonts = false;
      }
      renderedRevision = state.brand.revision;
      if (candidates && candidates.revision !== state.brand.revision) {
        candidates = null;
        status = '';
      }
      if (!state.readOnly) {
        const toolbar = node('div', host);
        toolbar.className = 'brand-kit-toolbar';
        const website = savedWebsite();
        const description = node('div', toolbar);
        description.className = 'brand-kit-website';
        if (candidates?.sourceUrl) node('p', description, t('Website scanned') + ' · ' + candidates.sourceUrl).className = 'brand-kit-caption';
        else if (website) node('strong', description, website);
        else node('p', description, t('Save a website in Brand Profile to discover its styling.')).className = 'brand-kit-caption';
        button(toolbar, 'Discover brand colors & fonts', websiteRequest, 'refresh-website', true).disabled = !website;
        statusNode = node('p', toolbar, t(status || ''));
        statusNode.className = 'brand-kit-status';
        statusNode.setAttribute('role', 'status');
        if (operation) {
          const progress = node('progress', toolbar);
          progress.setAttribute('aria-label', t(status));
        }
      }
      if (!state.readOnly) {
        const stale = staleSections();
        if (stale.length) {
          const warning = section(host, 'recommendation-conflict', 'Recommendation needs a fresh review');
          node('p', warning, t('Saved values changed while this recommendation was in your draft. Restore the affected sections before using a new recommendation.'));
          button(warning, 'Restore affected sections from saved Brand Kit', () => {
            const latest = recommendations.coreKit(state.brand.brand_core);
            const next = { ...data() };
            for (const key of stale) next[key] = latest[key];
            for (const key of stale) delete state.kitRecommendation.base[key];
            if (!Object.keys(state.kitRecommendation.base).length) state.kitRecommendation = null;
            change(next, true, 'refresh-website');
          }, 'restore-recommendation-conflict');
        }
        renderRecommendation(host);
      }
      const layout = node('div', host);
      layout.className = 'brand-kit-layout';
      const identity = node('div', layout);
      identity.className = 'brand-kit-identity';
      renderPalette(identity);
      renderTypography(identity);
      renderPreview(layout);
      renderReferences(layout);
      if (!editable() && !state.readOnly) {
        for (const control of host.querySelectorAll('input,button,select')) control.disabled = true;
      }
      if (operation) button(statusNode?.parentElement || host, 'Cancel request', () => {
        operation.abort();
        operation = null;
        feedback('Request canceled or timed out.');
        draw('refresh-website');
      }, 'kit-cancel');
      if (focusKey) [...host.querySelectorAll('[data-kit-key]')].find(item => item.dataset.kitKey === focusKey)?.focus();
    }
    return {
      attach(element) { host = element; draw(); },
      discover() { websiteRequest(); },
      invalidate() { operation?.abort(); operation = null; thumbnails.clear(); host = null; pendingFile = null; },
      reset() { operation?.abort(); operation = null; candidates = null; status = ''; pendingFile = null; formUrl = ''; referenceForm = ''; editingPalette = false; editingFonts = false; showPaletteErrors = false; expandedCandidates.clear(); candidateDisclosures.clear(); replacements.clear(); openReferences.clear(); thumbnails.clear(); }
    };
  }
  root.FunklixBrandKit = { create };
})(globalThis);

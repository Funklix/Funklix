(function (root) {
  'use strict';

  const STRINGS = Object.freeze({
    en: { associationUnavailable:'No visible Brand association', switchingCreated:'Workspace created. Checking access before switching…', switchUnavailable:'Workspace created. Access could not be refreshed. Retry switching when you are online.', creating:'Creating Workspace…', creationDenied:'Workspace creation is unavailable for this account. Sign in with an eligible account.', creationPending:'Another Workspace creation is pending. Wait for it to finish.', created:'Workspace created.', switchCreated:'Switch to new Workspace', uncertain:'Creation could not be confirmed. Retry with the same name; your creation ID is retained.', changedAccount:'Your account or Workspace context changed. Close this dialog and try again.', creationConflict:'This creation cannot be replayed. Refresh the catalog before starting again.', boardContext:'Open Board', brandActions:'Brand actions', createBrand:'Create Brand', deleteBrand:'Delete Brand', brandName:'Brand name', createBrandFailed:'The Brand could not be created. Your inputs are retained. Retry safely.', brandConflict:'This creation ID was already used with different inputs. Keep the original name or start again.', brandCreated:'Brand created. Refresh the view if the update is not visible everywhere yet.', expired:'Your session expired. Sign in again.', brandDenied:'You do not have permission to create a Brand.', missingWorkspace:'This workspace is no longer available.', database:'The database is temporarily unavailable. Retry safely.', invalidResponse:'The server response could not be verified. Retry safely.', workspace:'Workspace', switchWorkspace:'Switch workspace', chooseWorkspace:'Choose a workspace', noWorkspace:'No workspace available', unavailable:'Workspace unavailable', stale:'Workspace temporarily unavailable. Showing the last confirmed context.', retry:'Retry', brand:'Brand', chooseBrand:'Choose a Brand', noBrands:'No brands in this workspace', noBrandAssigned:'No Brand assigned', profile:'Brand Profile', openProfile:'Open profile', readOnly:'Your access is read-only', loading:'Loading workspaces…', actions:'Workspace actions', rename:'Rename workspace', workspaceName:'Workspace name', saveName:'Save name', cancel:'Cancel', renamed:'Workspace renamed', enterName:'Enter a workspace name', tooLong:'This name is too long', changed:'The workspace changed. Refresh and try again.', denied:'You do not have permission to rename this workspace.', renameFailed:'The workspace could not be renamed. Try again.', create:'Create workspace', createHeading:'Create your workspace', createDescription:'Choose a name for your independent workspace.', createFailed:'The workspace could not be created. Try again.', alreadyExists:'A workspace already exists. Refresh the catalog.', oneBrand:'1 Brand', manyBrands:'{count} Brands', noBrandCount:'No Brands' },
    de: { associationUnavailable:'Keine sichtbare Markenzuordnung', switchingCreated:'Workspace erstellt. Der Zugriff wird vor dem Wechsel geprüft…', switchUnavailable:'Workspace erstellt. Der Zugriff konnte nicht aktualisiert werden. Versuche den Wechsel erneut, wenn du online bist.', creating:'Workspace wird erstellt…', creationDenied:'Für dieses Konto ist die Workspace-Erstellung nicht verfügbar. Melde dich mit einem berechtigten Konto an.', creationPending:'Eine andere Workspace-Erstellung läuft noch. Warte, bis sie abgeschlossen ist.', created:'Workspace erstellt.', switchCreated:'Zum neuen Workspace wechseln', uncertain:'Die Erstellung konnte nicht bestätigt werden. Versuche es mit demselben Namen erneut; die Erstellungs-ID bleibt erhalten.', changedAccount:'Dein Konto oder Workspace-Kontext hat sich geändert. Schließe den Dialog und versuche es erneut.', creationConflict:'Diese Erstellung kann nicht wiederholt werden. Aktualisiere den Katalog, bevor du neu beginnst.', boardContext:'Offenes Board', brandActions:'Markenaktionen', createBrand:'Marke erstellen', deleteBrand:'Marke löschen', brandName:'Markenname', createBrandFailed:'Die Marke konnte nicht erstellt werden. Deine Eingaben bleiben erhalten. Versuche es erneut.', brandConflict:'Diese Erstellungs-ID wurde mit anderen Eingaben verwendet. Behalte den ursprünglichen Namen oder beginne neu.', brandCreated:'Marke erstellt. Aktualisiere die Ansicht, falls die Änderung noch nicht überall sichtbar ist.', expired:'Deine Sitzung ist abgelaufen. Melde dich erneut an.', brandDenied:'Du darfst keine Marke erstellen.', missingWorkspace:'Dieser Workspace ist nicht mehr verfügbar.', database:'Die Datenbank ist vorübergehend nicht verfügbar. Versuche es erneut.', invalidResponse:'Die Serverantwort konnte nicht bestätigt werden. Versuche es erneut.', workspace:'Workspace', switchWorkspace:'Workspace wechseln', chooseWorkspace:'Workspace auswählen', noWorkspace:'Kein Workspace verfügbar', unavailable:'Workspace nicht verfügbar', stale:'Workspace vorübergehend nicht verfügbar. Der zuletzt bestätigte Kontext wird angezeigt.', retry:'Erneut versuchen', brand:'Marke', chooseBrand:'Marke auswählen', noBrands:'Keine Marken in diesem Workspace', noBrandAssigned:'Keine Marke zugewiesen', profile:'Markenprofil', openProfile:'Profil öffnen', readOnly:'Dein Zugriff ist schreibgeschützt', loading:'Workspaces werden geladen…', actions:'Workspace-Aktionen', rename:'Workspace umbenennen', workspaceName:'Workspace-Name', saveName:'Namen speichern', cancel:'Abbrechen', renamed:'Workspace umbenannt', enterName:'Gib einen Workspace-Namen ein', tooLong:'Dieser Name ist zu lang', changed:'Der Workspace wurde geändert. Aktualisiere die Ansicht und versuche es erneut.', denied:'Du darfst diesen Workspace nicht umbenennen.', renameFailed:'Der Workspace konnte nicht umbenannt werden. Versuche es erneut.', create:'Workspace erstellen', createHeading:'Workspace erstellen', createDescription:'Wähle einen Namen für deinen unabhängigen Workspace.', createFailed:'Der Workspace konnte nicht erstellt werden. Versuche es erneut.', alreadyExists:'Ein Workspace existiert bereits. Aktualisiere den Katalog.', oneBrand:'1 Marke', manyBrands:'{count} Marken', noBrandCount:'Keine Marken' }
  });
  function words(value) { return Array.from(String(value || '').trim().normalize('NFC').split(/\s+/).filter(Boolean).map((part) => Array.from(part)[0] || '').join('')).slice(0, 2).join('').toLocaleUpperCase() || '•'; }
  function workspace(catalog, id) { return (catalog?.workspaces || []).find((item) => item.id === id) || null; }
  function board(catalog, id) { return (catalog?.workspaces || []).flatMap((item) => item.boards).find((item) => item.id === id) || null; }
  function brand(catalog, id) { return (catalog?.workspaces || []).flatMap((item) => item.brands).find((item) => item.id === id) || null; }
  function derive(catalog, context = {}) {
    const workspaces = catalog?.workspaces || [];
    const activeBoard = board(catalog, context.boardId);
    const selectedWorkspaceId = workspace(catalog, context.activeWorkspaceId)?.id || null;
    const activeWorkspaceId = activeBoard?.workspace_id || selectedWorkspaceId || (workspaces.length === 1 ? workspaces[0].id : null);
    const activeWorkspace = workspace(catalog, activeWorkspaceId);
    const brands = activeWorkspace?.brands || [];
    const boardBrand = activeBoard && activeBoard.workspace_id === activeWorkspaceId ? activeBoard.brand_id : undefined;
    const brandId = brands.some(item => item.id === context.brandId) ? context.brandId : (!context.boardId && brands.length === 1 ? brands[0].id : null);
    return Object.freeze({ activeWorkspaceId, activeBrandId: brandId, boardBrand: brands.find(item => item.id === boardBrand) || null, board: activeBoard, unbrandedBoard: boardBrand === null, workspaces, workspace: activeWorkspace, brands, brand: brands.find((item) => item.id === brandId) || null });
  }
  function filterBoards(allBoards, catalog, workspaceId) {
    if (!workspaceId) return allBoards;
    const allowed = new Set(workspace(catalog, workspaceId)?.boards.map((item) => item.id) || []);
    return allBoards.filter((item) => allowed.has(item.id));
  }
  function safeAvatar(url) { return typeof url === 'string' && /^(?:data:image\/(?:png|jpeg|webp|gif);base64,|\/)/i.test(url) ? url : null; }
  function canRename(item) { return ['owner','admin'].includes(item?.role); }
  function brandCountLabel(count, language = 'en') { const copy=STRINGS[language==='de'?'de':'en']; return count===0?copy.noBrandCount:count===1?copy.oneBrand:copy.manyBrands.replace('{count}',String(count)); }

  function placement(rect, viewport, menuHeight, compact = false, mobile = false, preferredWidth) {
    const gap=6, edge=8;
    if (mobile) return { left:edge, top:Math.max(edge,rect.top-gap-menuHeight), width:Math.max(0,viewport.width-edge*2), side:'sheet' };
    const available=Math.max(0,viewport.width-edge*2);
    const width=Math.min(preferredWidth || (compact?280:Math.max(220,rect.width)),compact?340:320,available);
    if (compact) {
      if (rect.right+gap+width<=viewport.width-edge) return { left:rect.right+gap, top:Math.max(edge,Math.min(rect.top,viewport.height-menuHeight-edge)), width, side:'right' };
      if (rect.left-gap-width>=edge) return { left:rect.left-gap-width, top:Math.max(edge,Math.min(rect.top,viewport.height-menuHeight-edge)), width, side:'left' };
      return { left:Math.max(edge,Math.min(rect.left,viewport.width-width-edge)), top:Math.max(edge,rect.top-gap-menuHeight), width, side:'above' };
    }
    const below=viewport.height-rect.bottom-gap, above=rect.top-gap;
    const opensAbove=below<Math.min(menuHeight,240)&&above>below;
    return { left:Math.max(edge,Math.min(rect.left,viewport.width-width-edge)), top:opensAbove?Math.max(edge,rect.top-menuHeight-gap):Math.min(viewport.height-menuHeight-edge,rect.bottom+gap), width, side:opensAbove?'above':'below' };
  }

  function create(options) {
    // BW-36.10R1 lifecycle equivalence: openNow()&&mode===nextMode; if(openNow())close(false).
    const doc=options.document||root.document; const host=doc.getElementById('workspace-context');
    if(!host)return null;
    const ids=['workspace-context-trigger','workspace-brand-manage','workspace-context-manage','workspace-context-chevron','workspace-brand-trigger','workspace-context-popover','workspace-context-options','workspace-context-status','brand-selector-popover','brand-selector-options','brand-selector-status','workspace-context-name','workspace-context-access','workspace-context-avatar','workspace-brand-name','workspace-brand-avatar','workspace-brand-chevron','workspace-context-health','workspace-context-health-copy','workspace-context-retry'];
    const nodes=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
    const createAction=doc.createElement('button');createAction.type='button';createAction.className='workspace-create-action fk-btn fk-btn-primary';createAction.hidden=true;host.append(createAction);
    let model=derive(null),surface=null,returnFocus=null,search=null,pending=false,dialog=null,menu=null,outsideFocus=null,workspaceCreation=null;
    const language=()=>options.language?.()==='de'?'de':'en';
    const t=key=>STRINGS[language()][key];
    const activeSurface=()=>surface && !surface.hidden ? surface : null;
    const viewport=()=>({width:root.visualViewport?.width||root.innerWidth||doc.documentElement.clientWidth,height:root.visualViewport?.height||root.innerHeight||doc.documentElement.clientHeight});
    function avatar(node,item){if(item?.logo_url&&root.FunklixBrandLogo){root.FunklixBrandLogo.render(node,item,{label:language()==='de'?'Markenlogo':'Brand logo'});return;}node.replaceChildren();const url=safeAvatar(item?.avatar_url);if(url){const image=doc.createElement('img');image.src=url;image.alt='';image.addEventListener('error',()=>node.replaceChildren(doc.createTextNode(words(item?.name))));node.append(image);}else node.textContent=words(item?.name);}
    function position(element,trigger,width,compact=false){
      if(!element||element.hidden||!trigger?.isConnected)return;
      const view=viewport(),mobile=view.width<768,measured=Math.min(element.scrollHeight||120,Math.max(80,view.height-16));
      const next=placement(trigger.getBoundingClientRect(),view,measured,compact,mobile,width);
      element.style.left=`${next.left}px`;element.style.top=`${next.top}px`;element.style.setProperty('--workspace-menu-width',`${next.width}px`);element.dataset.placement=next.side;
    }
    function updatePosition(){if(!activeSurface())return;position(surface,returnFocus,surface===menu?220:surface===dialog?320:undefined,surface===menu||surface===dialog);}
    function removeTransient(){search?.remove();search=null;menu?.remove();menu=null;dialog?.remove();dialog=null;}
    function close(restore=true){
      const open=activeSurface(); if(!open)return;
      if(open===nodes['workspace-context-popover']||open===nodes['brand-selector-popover'])open.hidden=true;else open.remove();
      nodes['workspace-context-trigger'].setAttribute('aria-expanded','false');nodes['workspace-brand-trigger'].setAttribute('aria-expanded','false');nodes['workspace-context-manage'].setAttribute('aria-expanded','false');nodes['workspace-brand-manage']?.setAttribute('aria-expanded','false');
      const target=returnFocus;if(dialog?.id==='workspace-create-dialog')pending=false;surface=null;removeTransient();if(restore&&returnFocus?.isConnected)returnFocus.focus();
    }
    function captureTarget(item) {
      return Object.freeze({ ...item, workspace_id: model.workspace.id,
        access: Object.freeze({ role: item.role, canDelete: item.role === 'owner', canEdit: ['owner','admin','editor'].includes(item.role) }),
        association: Object.freeze({ boardCount: model.workspace.boards.filter(b => b.brand_id === item.id).length, revision: item.revision }) });
    }
    function openRowManagement(item, origin) {
      if (host.hidden || host.dataset.status !== 'ready' || !model.brands.some(b => b.id === item.id && b.role === item.role)) return;
      const target = captureTarget(item);
      if (activeSurface()) close(false);
      menu = doc.createElement('div'); menu.id = 'brand-context-menu'; menu.className = 'workspace-context-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', `${t('brandActions')}: ${target.name}`);
      const add = (text, action) => { const button = doc.createElement('button'); button.type = 'button'; button.className = 'workspace-context-menu-item'; button.setAttribute('role', 'menuitem'); button.textContent = text; button.addEventListener('click', () => beforeBrandAction(() => { close(false); action(); })); menu.append(button); };
      add(t('openProfile'), () => options.onOpenBrand?.(target));
      if (target.access.canDelete) add(t('deleteBrand'), () => options.onDeleteBrand?.(target, nodes['workspace-brand-trigger']));
      menu.addEventListener('keydown', event => keyboard(event, menu));
      doc.body.append(menu); surface = menu; returnFocus = nodes['workspace-brand-trigger']; position(menu, returnFocus, 220, true); menu.querySelector('button').focus();
    }
    function option(item,selected,kind){
      const button=doc.createElement('button');button.type='button';button.className='workspace-context-option';button.setAttribute('role','option');button.setAttribute('aria-selected',String(selected));button.dataset[kind+'Id']=item.id;button.title=item.name;
      const icon=doc.createElement('span');icon.className=`workspace-context-avatar${kind==='brand'?' workspace-brand-avatar':''}`;avatar(icon,item);
      const label=doc.createElement('span');label.className='workspace-context-option-copy';const strong=doc.createElement('strong');strong.textContent=item.name;label.append(strong);
      if(kind==='workspace'){const small=doc.createElement('small');small.textContent=brandCountLabel(item.brands?.length||0,language());if(item.role==='viewer'||item.role==='member')small.title=t('readOnly');label.append(small);}
      const check=doc.createElement('span');check.className='workspace-context-check';check.setAttribute('aria-hidden','true');check.textContent=selected?'✓':'';button.append(icon,label,check);
      if (kind === 'brand') {
        const row = doc.createElement('div'); row.className = 'workspace-brand-option-row'; row.title = item.name;
        const actions = doc.createElement('button'); actions.type = 'button'; actions.className = 'workspace-brand-row-actions'; actions.textContent = ['owner','admin','editor'].includes(item.role) ? '…' : '↗'; actions.dataset.brandActionId = item.id; actions.setAttribute('aria-label', `${['owner','admin','editor'].includes(item.role) ? t('brandActions') : t('openProfile')}: ${item.name}`); if (['owner','admin','editor'].includes(item.role)) actions.setAttribute('aria-haspopup', 'menu');
        actions.addEventListener('click', event => { event.stopPropagation(); if (['owner','admin','editor'].includes(item.role)) openRowManagement(item, actions); else beforeBrandAction(() => { const target = captureTarget(item); close(false); options.onOpenBrand?.(target); }); });
        row.append(button, actions); return row;
      }
      return button;
    }
    function visibleOptions(container){return [...container.querySelectorAll('[role="option"]')].filter(item=>!item.hidden&&!item.closest('[hidden]'));}
    function openSelector(kind,trigger){
      if(host.hidden||host.dataset.status!=='ready')return;
      if(kind==='brand'&&(model.brands.length===0))return;
      const popover=kind==='workspace'?nodes['workspace-context-popover']:nodes['brand-selector-popover'];
      if(activeSurface()===popover){close();return;} if(activeSurface())close(false);
      surface=popover;returnFocus=trigger;if(kind==='workspace')doc.body.append(nodes['workspace-context-popover']);else doc.body.append(nodes['brand-selector-popover']);popover.hidden=false;trigger.setAttribute('aria-expanded','true');
      const container=kind==='workspace'?nodes['workspace-context-options']:nodes['brand-selector-options'];const status=kind==='workspace'?nodes['workspace-context-status']:nodes['brand-selector-status'];
      container.replaceChildren();const values=kind==='workspace'?model.workspaces:model.brands;values.forEach(item=>container.append(option(item,item.id===(kind==='workspace'?model.activeWorkspaceId:model.activeBrandId),kind)));status.textContent=values.length?'':(kind==='workspace'?t('noWorkspace'):t('noBrands'));
      if(kind==='workspace'){popover.querySelector('[data-workspace-create]')?.remove();const add=doc.createElement('button');add.type='button';add.className='workspace-context-menu-item';add.dataset.workspaceCreate='true';add.textContent=t('create');add.addEventListener('click',()=>openCreate(trigger));popover.append(add);}
      else if(model.board){status.textContent=`${t('boardContext')}: ${model.board.name} · ${model.boardBrand?.name||t('associationUnavailable')}`;}
      if(values.length>8){search=doc.createElement('input');search.type='search';search.className='workspace-context-search';search.placeholder=kind==='workspace'?t('chooseWorkspace'):t('chooseBrand');search.setAttribute('aria-label',search.placeholder);search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase();[...container.children].forEach(item=>{item.hidden=!item.title.toLocaleLowerCase().includes(query);});});popover.prepend(search);}
      position(popover,trigger);(search||container.querySelector('[aria-selected="true"]')||container.querySelector('button')||popover.querySelector('[data-workspace-create]')||container).focus();
    }
    function openManagement(){
      if(host.hidden||host.dataset.status!=='ready'||!model.workspace||!canRename(model.workspace))return;
      if(menu&&activeSurface()===menu){close();return;} if(activeSurface())close(false);
      menu=doc.createElement('div');menu.id='workspace-context-menu';menu.className='workspace-context-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label',t('actions'));
      const rename=doc.createElement('button');rename.type='button';rename.className='workspace-context-menu-item';rename.setAttribute('role','menuitem');rename.textContent=t('rename');menu.append(rename);doc.body.append(menu);
      surface=menu;returnFocus=nodes['workspace-context-manage'];returnFocus.setAttribute('aria-expanded','true');position(menu,returnFocus,220,true);rename.focus();rename.addEventListener('click',()=>openRename(model.workspace,returnFocus));
    }
    function brandActionAllowed() { return host.dataset.status === 'ready' && !host.hidden && (canRename(model.workspace) || model.brand?.role === 'owner'); }
    function beforeBrandAction(action) { if (options.onBeforeBrandAction) options.onBeforeBrandAction(action); else action(); }
    function openBrandManagement() {
      if (!brandActionAllowed()) return;
      if (menu?.id === 'brand-context-menu' && activeSurface() === menu) { close(); return; }
      if (activeSurface()) close(false);
      menu = doc.createElement('div'); menu.id = 'brand-context-menu'; menu.className = 'workspace-context-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', t('brandActions'));
      const origin = nodes['workspace-brand-manage'];
      const add = (key, action) => { const button = doc.createElement('button'); button.type = 'button'; button.className = 'workspace-context-menu-item'; button.setAttribute('role', 'menuitem'); button.textContent = t(key); button.addEventListener('click', action); menu.append(button); };
      if (canRename(model.workspace)) add('createBrand', () => beforeBrandAction(() => openBrandCreate(origin)));
      if (model.brand?.role === 'owner') add('deleteBrand', () => { const item = model.brand; beforeBrandAction(() => { close(false); options.onDeleteBrand?.(item, origin); }); });
      menu.addEventListener('keydown', event => { const items = [...menu.querySelectorAll('button')], index = items.indexOf(doc.activeElement); if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[next]?.focus(); } });
      doc.body.append(menu); surface = menu; returnFocus = origin; origin.setAttribute('aria-expanded', 'true'); position(menu, origin, 220, true); menu.querySelector('button')?.focus();
    }
    function openBrandCreate(origin) {
      if (!brandActionAllowed() || !canRename(model.workspace)) return;
      const workspaceId = model.workspace.id, id = root.crypto.randomUUID();
      if (activeSurface()) close(false);
      const translate = key => root.FunklixLanguage.t(key, options.language());
      let manual = false;
      dialog = doc.createElement('form');
      dialog.id = 'brand-create-dialog';
      dialog.className = 'workspace-rename-dialog creation-start-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-labelledby', 'brand-create-title');
      const title = doc.createElement('h2');
      title.id = 'brand-create-title';
      const label = doc.createElement('label'), labelText = doc.createElement('span');
      const input = doc.createElement('input');
      label.append(labelText, input);
      const status = doc.createElement('p');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const actions = doc.createElement('div'); actions.className = 'workspace-rename-actions';
      const cancel = doc.createElement('button');
      cancel.type = 'button'; cancel.className = 'fk-btn fk-btn-ghost'; cancel.textContent = t('cancel');
      const alternate = doc.createElement('button');
      alternate.type = 'button'; alternate.className = 'fk-btn fk-btn-ghost';
      const submit = doc.createElement('button');
      submit.type = 'submit'; submit.className = 'fk-btn fk-btn-primary';
      function copy() {
        title.textContent = translate(manual ? 'Start with a brand name' : 'Let’s bring your brand to life ✨');
        labelText.textContent = manual ? t('brandName') : translate('Your website');
        input.name = manual ? 'brand-name' : 'brand-website';
        input.maxLength = manual ? 160 : 2048;
        input.autocomplete = manual ? 'organization' : 'url';
        input.inputMode = manual ? 'text' : 'url';
        input.placeholder = manual ? '' : 'example.com';
        submit.textContent = manual ? t('createBrand') : translate('Discover my brand');
        alternate.textContent = translate(manual ? 'Start with a website' : 'I don’t have a website');
      }
      copy();
      actions.append(cancel, alternate, submit);
      dialog.append(title, label, status, actions);
      doc.body.append(dialog); surface = dialog; returnFocus = origin;
      position(dialog, origin, 380, true); input.focus();
      const dismiss = () => { if (!pending) close(); };
      cancel.addEventListener('click', dismiss);
      alternate.addEventListener('click', () => {
        manual = !manual; input.value = ''; status.textContent = ''; copy(); input.focus();
      });
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); }
        if (event.key !== 'Tab') return;
        const next = event.shiftKey && doc.activeElement === input ? submit : !event.shiftKey && doc.activeElement === submit ? input : null;
        if (next) { event.preventDefault(); next.focus(); }
      });
      dialog.addEventListener('submit', async event => {
        event.preventDefault();
        if (pending || !brandActionAllowed() || model.workspace?.id !== workspaceId || !canRename(model.workspace)) return;
        let name, website = '';
        if (manual) {
          const checked = root.FunklixWorkspaceName.validateWorkspaceName(input.value);
          name = checked.ok ? checked.name : '';
          if (!name || name.length > 160 || /[\u0000-\u001f\u007f]/.test(input.value)) { status.textContent = t('enterName'); input.focus(); return; }
        } else {
          try { website = root.FunklixBrandProfileSetup.website(input.value); }
          catch { status.textContent = translate('Enter a valid public HTTPS website.'); input.focus(); return; }
          name = translate('New brand');
        }
        pending = true;
        input.disabled = submit.disabled = cancel.disabled = alternate.disabled = true;
        try {
          await options.onCreateBrand?.({ contract: 'brand_creation_v1', id, workspace_id: workspaceId, name }, { website, manual });
          pending = false; close(false);
        } catch (error) {
          pending = false;
          input.disabled = submit.disabled = cancel.disabled = alternate.disabled = false;
          status.textContent = t(error?.code === 'IDEMPOTENCY_CONFLICT' ? 'brandConflict' : error?.code === 'AUTHENTICATION_REQUIRED' ? 'expired'
            : ['PERMISSION_DENIED', 'IDENTITY_UNAVAILABLE'].includes(error?.code) ? 'brandDenied' : error?.code === 'WORKSPACE_NOT_FOUND' ? 'missingWorkspace'
            : error?.code === 'DATABASE_UNAVAILABLE' ? 'database' : error?.code === 'RESPONSE_INVALID' ? 'invalidResponse'
            : error?.code === 'INVALID_REQUEST' ? 'enterName' : 'createBrandFailed');
          input.focus();
        }
      });
    }
    function openRename(item,origin){
      if(host.hidden||host.dataset.status!=='ready'||model.workspace?.id!==item.id||!canRename(model.workspace))return;
      if(activeSurface())close(false);
      dialog=doc.createElement('form');dialog.id='workspace-rename-dialog';dialog.className='workspace-rename-dialog workspace-rename-editor';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','workspace-rename-title');
      const title=doc.createElement('h2');title.id='workspace-rename-title';title.textContent=t('rename');
      const label=doc.createElement('label');label.textContent=t('workspaceName');const input=doc.createElement('input');input.name='workspace-name';input.value=item.name;input.maxLength=160;input.autocomplete='off';label.append(input);
      const status=doc.createElement('p');status.className='workspace-rename-status';status.setAttribute('role','status');status.hidden=true;
      const actions=doc.createElement('div');actions.className='workspace-rename-actions';const cancel=doc.createElement('button');cancel.type='button';cancel.className='fk-btn fk-btn-ghost';cancel.textContent=t('cancel');const save=doc.createElement('button');save.type='submit';save.className='fk-btn fk-btn-primary';save.textContent=t('saveName');actions.append(cancel,save);dialog.append(title,label,status,actions);doc.body.append(dialog);
      surface=dialog;returnFocus=origin;position(dialog,origin,320,true);input.focus();input.select();
      const dismiss=()=>{if(pending)return;close(false);origin.focus();};cancel.addEventListener('click',dismiss);
      dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();}if(event.key==='Tab'){const target=event.shiftKey?(doc.activeElement===input?save:null):(doc.activeElement===save?input:null);if(target){event.preventDefault();target.focus();}}});
      dialog.addEventListener('submit',async event=>{event.preventDefault();if(pending||host.hidden||host.dataset.status!=='ready'||model.workspace?.id!==item.id||!canRename(model.workspace))return;const checked=root.FunklixWorkspaceName?.validateWorkspaceName(input.value);if(!checked?.ok){status.hidden=false;status.textContent=checked?.reason==='too_long'?t('tooLong'):t('enterName');return;}pending=true;save.disabled=true;cancel.disabled=true;try{await options.onRename?.(item,input.value);pending=false;close(false);origin.focus();}catch(error){pending=false;save.disabled=false;cancel.disabled=false;status.hidden=false;status.textContent=error?.code==='WORKSPACE_CHANGED'?t('changed'):['PERMISSION_DENIED','MEMBERSHIP_REQUIRED'].includes(error?.code)?t('denied'):error?.code==='INVALID_WORKSPACE_NAME'?t('enterName'):t('renameFailed');input.focus();}});
    }
    function openCreate(origin){
      if(activeSurface())close(false);
      const identity=options.creationIdentity?.(), identityEmail=identity?.email;
      const attempt=workspaceCreation&&workspaceCreation.identity===identity&&workspaceCreation.identityEmail===identityEmail?workspaceCreation:{identity,identityEmail,workspaceId:root.crypto.randomUUID(),requestId:root.crypto.randomUUID(),name:null};
      const {workspaceId,requestId}=attempt;let submittedName=attempt.name,created=null;
      dialog=doc.createElement('form');dialog.id='workspace-create-dialog';dialog.className='workspace-rename-dialog workspace-create-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','workspace-create-title');dialog.setAttribute('aria-describedby','workspace-create-description');
      const title=doc.createElement('h2');title.id='workspace-create-title';title.textContent=t('createHeading');const description=doc.createElement('p');description.id='workspace-create-description';description.className='workspace-create-description';description.textContent=t('createDescription');
      const label=doc.createElement('label');label.textContent=t('workspaceName');const input=doc.createElement('input');input.name='workspace-name';input.maxLength=160;input.autocomplete='off';label.append(input);
      const status=doc.createElement('p');status.className='workspace-rename-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
      const actions=doc.createElement('div');actions.className='workspace-rename-actions';const cancel=doc.createElement('button');cancel.type='button';cancel.className='fk-btn fk-btn-ghost';cancel.textContent=t('cancel');const submit=doc.createElement('button');submit.type='submit';submit.className='fk-btn fk-btn-primary';submit.textContent=t('create');actions.append(cancel,submit);dialog.append(title,description,label,status,actions);doc.body.append(dialog);
      dialog.creationIdentity=identity;dialog.creationEmail=identityEmail;const form=dialog;input.value=submittedName||'';input.disabled=submittedName!==null;const current=()=>dialog===form&&identity===options.creationIdentity?.()&&identityEmail===identity?.email;
      surface=dialog;returnFocus=origin;position(dialog,origin,340,true);input.focus();
      const dismiss=()=>{if(pending)return;close(false);origin.focus();};cancel.addEventListener('click',dismiss);
      dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();}if(event.key==='Tab'){const controls=[...form.querySelectorAll('input,button')].filter(n=>!n.disabled);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&doc.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&doc.activeElement===last){event.preventDefault();first?.focus();}}});
      dialog.addEventListener('submit',async event=>{event.preventDefault();if(pending)return;const checked=root.FunklixWorkspaceName?.validateWorkspaceName(input.value);if(!checked?.ok){status.hidden=false;status.textContent=checked?.reason==='too_long'?t('tooLong'):t('enterName');return;}if(!current())return;
        if(created){
          pending=true;submit.disabled=cancel.disabled=true;form.setAttribute('aria-busy','true');status.textContent=t('switchingCreated');
          try{const switched=await options.onSwitchCreated?.(created.id);if(current()){if(switched===true)close(false);else status.textContent=t('created');}}
          catch(error){if(current())status.textContent=t(error?.code==='STALE_OPERATION'?'changedAccount':'switchUnavailable');}
          finally{if(current()){pending=false;submit.disabled=cancel.disabled=false;form.setAttribute('aria-busy','false');}}
          return;
        }
        if(submittedName!==null&&submittedName!==checked.name){status.hidden=false;status.textContent=t('uncertain');input.value=submittedName;return;}
        submittedName=checked.name;attempt.name=submittedName;workspaceCreation=attempt;pending=true;input.disabled=submit.disabled=cancel.disabled=true;form.setAttribute('aria-busy','true');status.hidden=false;status.textContent=t('creating');
        try{const result=await options.onCreate?.(submittedName,{contract:'workspace_create_v2',workspace_id:workspaceId,request_id:requestId,name:submittedName});if(!current())return;pending=false;form.setAttribute('aria-busy','false');created=result;workspaceCreation=null;cancel.disabled=false;status.hidden=false;status.textContent=t('created');status.dataset.outcome='confirmed';submit.textContent=t('switchCreated');submit.disabled=false;cancel.focus();}
        catch(error){if(!current())return;pending=false;if(error?.code==='WORKSPACE_CREATE_CONFLICT'){workspaceCreation=null;void options.onRetry?.();}form.setAttribute('aria-busy','false');submit.disabled=cancel.disabled=false;status.hidden=false;status.textContent=t(['AUTHENTICATION_REQUIRED','SESSION_INVALID'].includes(error?.code)?'expired':['IDENTITY_DISABLED','IDENTITY_INVALID','IDENTITY_AMBIGUOUS'].includes(error?.code)?'creationDenied':error?.code==='CREATE_PENDING'?'creationPending':error?.code==='STALE_OPERATION'?'changedAccount':error?.code==='WORKSPACE_CREATE_CONFLICT'?'creationConflict':error?.code==='WORKSPACE_NAME_INVALID'?'enterName':'uncertain');submit.focus();}});
    }
    function render(input={}){
      const nextModel=derive(input.catalog,{activeWorkspaceId:input.activeWorkspaceId,boardId:input.boardId,brandId:input.brandId});const preserveSurface=Boolean((surface===dialog&&dialog?.id==='workspace-create-dialog'&&input.signedIn===true&&dialog.creationIdentity===options.creationIdentity?.()&&dialog.creationEmail===dialog.creationIdentity?.email)||(dialog?.id!=='workspace-create-dialog'&&activeSurface()&&input.signedIn!==false&&input.status==='ready'&&model.workspace?.id&&model.workspace.id===nextModel.workspace?.id&&(returnFocus!==nodes['workspace-brand-manage']||(model.activeBrandId===nextModel.activeBrandId&&model.brand?.role===nextModel.brand?.role&&model.workspace.role===nextModel.workspace?.role))&&(!(surface===menu||surface===dialog)||(returnFocus===nodes['workspace-brand-manage'] ? canRename(nextModel.workspace)||nextModel.brand?.role==='owner' : canRename(nextModel.workspace)))));
      model=nextModel;host.dataset.status=input.status||'idle';
      const hasConfirmed=Boolean(model.workspace);const workspaceName=input.status==='loading'&&!hasConfirmed?t('loading'):input.status==='error'&&!hasConfirmed?t('unavailable'):model.workspace?.name||(model.workspaces.length?t('chooseWorkspace'):t('noWorkspace'));nodes['workspace-context-name'].textContent=workspaceName;nodes['workspace-context-name'].title=workspaceName;avatar(nodes['workspace-context-avatar'],model.workspace);
      const stale=['refreshing','stale'].includes(input.status);nodes['workspace-context-health'].hidden=!stale;nodes['workspace-context-health-copy'].textContent=stale?t('stale'):'';nodes['workspace-context-retry'].textContent=t('retry');nodes['workspace-context-retry'].disabled=input.status==='refreshing';
      const readOnly=['viewer','member'].includes(model.workspace?.role);nodes['workspace-context-access'].hidden=!readOnly;nodes['workspace-context-access'].textContent=readOnly?t('readOnly'):'';
      nodes['workspace-context-chevron'].hidden=false;nodes['workspace-context-trigger'].disabled=input.status!=='ready';nodes['workspace-context-trigger'].setAttribute('aria-label',t('chooseWorkspace'));
      const canManage=input.status==='ready'&&model.workspace?canRename(model.workspace):false;nodes['workspace-context-manage'].hidden=!canManage;nodes['workspace-context-manage'].disabled=!canManage;nodes['workspace-context-manage'].setAttribute('aria-label',t('actions'));nodes['workspace-context-manage'].title=t('actions');
      const canCreate=input.signedIn===true&&input.status==='ready'&&model.workspaces.length===0;createAction.hidden=!canCreate;createAction.textContent=t('create');
      const brandName=model.brand?.name||(model.brands.length?t('chooseBrand'):t('noBrands'));nodes['workspace-brand-name'].textContent=brandName;nodes['workspace-brand-name'].title=brandName;avatar(nodes['workspace-brand-avatar'],model.brand);
      const multipleBrands=model.brands.length>0;nodes['workspace-brand-chevron'].hidden=!multipleBrands;nodes['workspace-brand-trigger'].disabled=input.status!=='ready'||!multipleBrands;nodes['workspace-brand-trigger'].setAttribute('aria-label',multipleBrands?t('chooseBrand'):brandName);host.hidden=input.signedIn===false;const brandManage=input.signedIn===true&&input.status==='ready'&&(canRename(model.workspace)||model.brand?.role==='owner');nodes['workspace-brand-manage'].hidden=!brandManage;nodes['workspace-brand-manage'].disabled=!brandManage;nodes['workspace-brand-manage'].setAttribute('aria-label',t('brandActions'));nodes['workspace-brand-manage'].title=t('brandActions');if(activeSurface()&&!preserveSurface)close(false);else updatePosition();return model;
    }
    function selectFrom(event,kind){const target=event.target.closest('[role="option"]');if(!target)return;if(kind==='workspace')Promise.resolve(options.onWorkspace?.(target.dataset.workspaceId)).then(accepted=>{if(accepted!==false)close();});else{const accepted=options.onBrand?.(target.dataset.brandId);if(accepted!==false)close();}}
    function keyboard(event,container){const items=[...container.querySelectorAll('[role=option], [role=menuitem], .workspace-brand-row-actions, [data-workspace-create]')].filter(item=>!item.hidden&&!item.closest('[hidden]')),index=items.indexOf(doc.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus();}if(event.key==='Enter'||event.key===' '){event.preventDefault();doc.activeElement?.click();}}
    nodes['workspace-context-trigger'].addEventListener('click',()=>openSelector('workspace',nodes['workspace-context-trigger']));nodes['workspace-context-manage'].addEventListener('click',openManagement);nodes['workspace-brand-trigger'].addEventListener('click',()=>openSelector('brand',nodes['workspace-brand-trigger']));
    nodes['workspace-brand-manage'].addEventListener('click',openBrandManagement);
    nodes['workspace-context-retry'].addEventListener('click',()=>options.onRetry?.());
    createAction.addEventListener('click',()=>openCreate(createAction));
    nodes['workspace-context-options'].addEventListener('click',event=>selectFrom(event,'workspace'));nodes['brand-selector-options'].addEventListener('click',event=>selectFrom(event,'brand'));nodes['workspace-context-popover'].addEventListener('keydown',event=>keyboard(event,nodes['workspace-context-popover']));nodes['brand-selector-options'].addEventListener('keydown',event=>keyboard(event,nodes['brand-selector-options']));
    doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&activeSurface()&&!pending){event.preventDefault();close();}});doc.addEventListener('pointerdown',event=>{if(activeSurface()&&!pending&&surface!==dialog&&!surface.contains(event.target)&&!host.contains(event.target)){outsideFocus=returnFocus;close(false);}});doc.addEventListener('click',()=>{const target=outsideFocus;outsideFocus=null;if(target?.isConnected&&!activeSurface())target.focus();});doc.addEventListener('scroll',updatePosition,true);root.addEventListener?.('resize',updatePosition);root.visualViewport?.addEventListener?.('resize',updatePosition);root.ResizeObserver&&new root.ResizeObserver(updatePosition).observe(host);
    return Object.freeze({render,close,openManagement,openBrandManagement,openCreate:(origin)=>{if(host.dataset.status==='ready'&&!host.hidden)openCreate(origin);},openBrandCreate: origin => beforeBrandAction(() => openBrandCreate(origin)),openBrand:()=>openSelector('brand',nodes['workspace-brand-trigger']),getModel:()=>model,updatePosition});
  }
  root.FunklixWorkspaceSidebar=Object.freeze({STRINGS,words,derive,filterBoards,safeAvatar,brandCountLabel,placement,create});
}(typeof globalThis!=='undefined'?globalThis:window));

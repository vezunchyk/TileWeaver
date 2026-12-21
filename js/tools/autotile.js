/* js/tools/autotile.js — Автотайлінг «2 матеріали, 14 переходів»: групи, редактор, застосування до виділеної площі.
   Логіка вибору тайла (маски вершин, назви слотів) — у js/autotile-core.js (AutotileCore), тут лише інтерфейс і робота з картою.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду. */

  // Група придатна, якщо є основа, накладка й усі 14 переходів, і всі ці тайли ще існують у проєкті.
  function autotileGroupOk(g){
    if(!g || !AutotileCore.isComplete(g)) return false;
    if(!project.tiles[g.base] || !project.tiles[g.over]) return false;
    return AutotileCore.SLOT_KEYS.every(function(k){ return !!project.tiles[g.t[k]]; });
  }
  function openAutotileList(){ renderAutotileGroupsList(); autotileListModal.style.display = 'flex'; }
  function renderAutotileGroupsList(){
    autotileGroupsList.innerHTML = '';
    if(!project.autotileGroups || !project.autotileGroups.length){
      autotileGroupsList.innerHTML = '<div style="opacity:0.6; font-size:13px; text-align:center; padding:12px;">Груп ще нема</div>';
      return;
    }
    project.autotileGroups.forEach(function(g){
      var row = document.createElement('div'); row.className = 'autotile-group-row';
      var nameSpan = document.createElement('span'); nameSpan.textContent = g.name + (autotileGroupOk(g) ? '' : ' ⚠');
      var editBtn = document.createElement('button'); editBtn.textContent = 'Редагувати';
      editBtn.addEventListener('click', function(){ openAutotileEditor(g.id); });
      var delBtn = document.createElement('button'); delBtn.textContent = '🗑'; delBtn.style.background='var(--danger)'; delBtn.style.color='#fff';
      delBtn.addEventListener('click', function(){
        if(!confirm(t('confirmDeleteGroupNamed').replace('{name}', g.name))) return;
        project.autotileGroups = project.autotileGroups.filter(function(x){ return x.id!==g.id; });
        saveActiveProject();
        renderAutotileGroupsList();
      });
      row.appendChild(nameSpan); row.appendChild(editBtn); row.appendChild(delBtn);
      autotileGroupsList.appendChild(row);
    });
  }

  function openAutotileEditor(groupId){
    autotileEditingId = groupId;
    var g = groupId ? project.autotileGroups.find(function(x){ return x.id===groupId; }) : null;
    autotileDraft = g ? { base:g.base || null, over:g.over || null, t:Object.assign({}, g.t || {}) } : { base:null, over:null, t:{} };
    document.getElementById('autotileEditorTitle').textContent = g ? 'Редагувати групу' : 'Нова група';
    document.getElementById('autotileGroupName').value = g ? g.name : '';
    document.getElementById('autotileEditorDelete').style.display = g ? 'inline-block' : 'none';
    renderAutotileEditor();
    autotileListModal.style.display = 'none';
    autotileEditorModal.style.display = 'flex';
  }
  // Клітинка-слот: мініатюра тайла (або «+») і підпис. Порожній слот підсвічується червоною рамкою.
  function autotileSlotCell(caption, tileId, onClick, extraClass){
    var tile = tileId ? project.tiles[tileId] : null;
    var cell = document.createElement('div'); cell.className = 'autotile-slot' + (extraClass ? ' ' + extraClass : '') + (tile ? '' : ' empty');
    var img = document.createElement('div'); img.className = 'autotile-slot-img';
    if(tile) img.style.backgroundImage = 'url(' + tile.dataURL + ')'; else img.textContent = '+';
    var cap = document.createElement('div'); cap.className = 'autotile-slot-cap'; cap.textContent = caption;
    cell.title = caption + (tile ? ' — ' + tile.name : '');
    cell.appendChild(img); cell.appendChild(cap);
    cell.addEventListener('click', onClick);
    return cell;
  }
  function renderAutotileEditor(){
    autotileMats.innerHTML = '';
    autotileMats.appendChild(autotileSlotCell('Основа', autotileDraft.base, function(){ openAutotileTilePicker('base'); }, 'autotile-mat'));
    autotileMats.appendChild(autotileSlotCell('Накладка', autotileDraft.over, function(){ openAutotileTilePicker('over'); }, 'autotile-mat'));
    autotileSlotsGrid.innerHTML = '';
    AutotileCore.SLOT_KEYS.forEach(function(k){
      autotileSlotsGrid.appendChild(autotileSlotCell(k, autotileDraft.t[k], function(){ openAutotileTilePicker(k); }));
    });
  }
  function openAutotileTilePicker(target){
    autotilePickerTarget = target;
    autotilePickerTitle.textContent = 'Обери тайл';
    autotileTilePickerGrid.innerHTML = ''; autotileTilePickerGrid.style.flexDirection = '';
    Object.keys(project.tiles).forEach(function(tid){
      var tile = project.tiles[tid];
      var thumb = document.createElement('div'); thumb.className='autotile-tile-thumb';
      thumb.style.backgroundImage = 'url('+tile.dataURL+')';
      thumb.title = tile.name;
      thumb.addEventListener('click', function(){
        if(autotilePickerTarget === 'base' || autotilePickerTarget === 'over') autotileDraft[autotilePickerTarget] = tid;
        else autotileDraft.t[autotilePickerTarget] = tid;
        autotileTilePickerModal.style.display = 'none';
        renderAutotileEditor();
      });
      autotileTilePickerGrid.appendChild(thumb);
    });
    autotileTilePickerModal.style.display = 'flex';
  }
  // Тайли папки й усіх її підпапок: [{id, name}]
  function autotileFolderTiles(folderId){
    var ids = {}; ids[folderId] = true;
    for(var again = true; again;){
      again = false;
      (project.tileFolders || []).forEach(function(f){ if(!ids[f.id] && f.parentId && ids[f.parentId]){ ids[f.id] = true; again = true; } });
    }
    return Object.keys(project.tiles).filter(function(tid){ return ids[project.tiles[tid].folderId]; }).map(function(tid){ return { id:tid, name:project.tiles[tid].name }; });
  }
  // Вибір папки з 14 переходами: слоти розкладаються за назвами тайлів (corner_N, edge_NE, inner_S, diag_EW …)
  function openAutotileFolderPicker(){
    autotilePickerTitle.textContent = 'Обери папку з переходами';
    autotileTilePickerGrid.innerHTML = '';
    var folders = project.tileFolders || [];
    function depth(f){ var d = 0, cur = f, guard = 0; while(cur && cur.parentId && guard++ < 20){ cur = folders.find(function(x){ return x.id === cur.parentId; }); d++; } return d; }
    if(!folders.length){ autotileTilePickerGrid.innerHTML = '<div style="opacity:0.6; font-size:13px; padding:8px;">Папок ще нема</div>'; }
    folders.forEach(function(f){
      var n = autotileFolderTiles(f.id).length;
      var btn = document.createElement('button'); btn.className = 'btn-cancel'; btn.style.cssText = 'width:100%; text-align:left; margin-left:' + (depth(f) * 14) + 'px;';
      btn.textContent = '📁 ' + f.name + ' (' + n + ')';
      btn.addEventListener('click', function(){
        var res = AutotileCore.assignByNames(autotileFolderTiles(f.id));
        Object.keys(res.t).forEach(function(k){ autotileDraft.t[k] = res.t[k]; });
        autotileTilePickerModal.style.display = 'none';
        renderAutotileEditor();
        toast(res.found ? ('Переходи знайдено: ' + res.found + '/14') : 'У папці немає тайлів із потрібними назвами');
      });
      autotileTilePickerGrid.appendChild(btn);
    });
    autotileTilePickerGrid.style.flexDirection = 'column';
    autotileTilePickerModal.style.display = 'flex';
  }

  // ---- Застосування автотайлінгу до виділеної площі ----
  // Знаходить плейсмент, який стоїть РІВНО в клітинці (c,r) на заданому шарі (з допуском
  // 2px на похибку округлення). Якщо їх кілька (стек) — бере ОСТАННІЙ у масиві, як і при
  // звичайному малюванні "останній зверху".
  // Розміщення, чия точка опори збігається з клітинкою (c,r) у межах 2 px, на шарі layerId; береться ОСТАННЄ в масиві.
  // Раніше — перебір усіх розміщень на кожен виклик (автотайлінг викликає це тисячі разів). Тепер — кошики 4×4 px за
  // позицією, що будуються один раз на «епоху»/довжину масиву. Результат той самий.
  var cellBucketCache = { arr:null, len:-1, epoch:-1, map:null };
  function findPlacementAtCellExact(c, r, layerId){
    var wp = cellToWorld(c, r), arr = project.placements, bc = cellBucketCache;
    if(bc.arr !== arr || bc.len !== arr.length || bc.epoch !== placementsEpoch){
      var m = new Map();
      for(var i = 0; i < arr.length; i++){
        var q = arr[i];
        if(!isFinite(q.x) || !isFinite(q.y)) continue;
        var key = q.layerId + '|' + Math.floor(q.x / 4) + '|' + Math.floor(q.y / 4), l = m.get(key);
        if(l === undefined) m.set(key, [i]); else l.push(i);
      }
      bc.arr = arr; bc.len = arr.length; bc.epoch = placementsEpoch; bc.map = m;
    }
    var best = -1, bx0 = Math.floor((wp.x - 2) / 4), bx1 = Math.floor((wp.x + 2) / 4), by0 = Math.floor((wp.y - 2) / 4), by1 = Math.floor((wp.y + 2) / 4);
    for(var bx = bx0; bx <= bx1; bx++) for(var by = by0; by <= by1; by++){
      var list = bc.map.get(layerId + '|' + bx + '|' + by);
      if(list === undefined) continue;
      for(var k = 0; k < list.length; k++){
        var ix = list[k], p = arr[ix];
        if(p.layerId !== layerId) continue;
        if(Math.abs(p.x - wp.x) < 2 && Math.abs(p.y - wp.y) < 2 && ix > best) best = ix;
      }
    }
    return best >= 0 ? arr[best] : null;
  }
  // Автотайлінг виділеної площі (+1 клітинка навколо): кожна клітинка ОСНОВИ отримує тайл за 4 своїми вершинами, до яких торкається накладка.
  // Спершу рахуються ВСІ зміни від початкового стану й лише потім застосовуються. Клітинка, яку хочуть змінити дві групи різними тайлами, пропускається.
  function applyAutotiling(){
    if(!selected || selected.type!=='multi'){ toast(t('toastSelectAreaFirst')); return; }
    var groups = project.autotileGroups || [];
    if(!groups.length){ toast(t('toastCreateGroupFirst')); return; }
    if(project.gridType !== 'iso' && project.gridType !== 'isoPixel' && project.gridType !== 'isoAsym'){ toast('Автотайлінг працює лише на ізометричній сітці'); return; }
    var actLyr = getLayer(project.activeLayerId);
    if(actLyr.locked){ toast(t('toastLayerLocked')); return; }
    var layerId = project.activeLayerId, cs = project.cellSize;
    // Прямокутник виділення, розширений на клітинку навколо (сусіди краю: до cellSize по X і cellSize/2 по Y)
    var rx0 = selected.minX - cs, ry0 = selected.minY - cs/2, rx1 = selected.maxX + cs, ry1 = selected.maxY + cs/2;
    var cMin = 1e9, cMax = -1e9, rMin = 1e9, rMax = -1e9;
    [[rx0, ry0], [rx1, ry0], [rx0, ry1], [rx1, ry1]].forEach(function(q){
      var cr = worldToCell(q[0], q[1]);
      cMin = Math.min(cMin, cr.c); cMax = Math.max(cMax, cr.c); rMin = Math.min(rMin, cr.r); rMax = Math.max(rMax, cr.r);
    });
    cMin = Math.floor(cMin) - 1; cMax = Math.ceil(cMax) + 1; rMin = Math.floor(rMin) - 1; rMax = Math.ceil(rMax) + 1;
    var cells = [];
    for(var c = cMin; c <= cMax; c++) for(var r = rMin; r <= rMax; r++){
      var wp = cellToWorld(c, r);
      if(wp.x >= rx0 - 1 && wp.x <= rx1 + 1 && wp.y >= ry0 - 1 && wp.y <= ry1 + 1) cells.push([c, r]);
    }
    var proposals = new Map(), usable = 0, broken = 0, noSlot = 0;
    groups.forEach(function(g){
      if(!autotileGroupOk(g)){ broken++; return; }
      usable++;
      var cache = new Map();
      var matAt = function(cc, rr){
        var key = cc + ',' + rr; if(cache.has(key)) return cache.get(key);
        var p = findPlacementAtCellExact(cc, rr, layerId);
        var m = p ? AutotileCore.materialOf(g, p.tileId, p.atSrc === g.id) : null;
        cache.set(key, m); return m;
      };
      var res = AutotileCore.plan(g, cells, matAt); noSlot += res.missing;
      res.changes.forEach(function(ch){
        var p = findPlacementAtCellExact(ch.c, ch.r, layerId); if(!p) return;
        if(p.tileId === ch.tileId && (ch.tileId !== g.over || p.atSrc === g.id)) return; // уже так, як треба
        var list = proposals.get(p); if(!list){ list = []; proposals.set(p, list); }
        list.push({ tileId:ch.tileId, gid:g.id, squeezed:ch.tileId === g.over });
      });
    });
    if(!usable){ toast('Усі групи неповні: заповни основу, накладку й 14 переходів'); return; }
    var apply = [], conflicts = 0;
    proposals.forEach(function(list, p){
      var first = list[0];
      if(list.some(function(x){ return x.tileId !== first.tileId; })){ conflicts++; return; }
      apply.push({ p:p, w:first });
    });
    if(apply.length) pushUndo();
    apply.forEach(function(a){
      a.p.tileId = a.w.tileId;
      if(a.w.squeezed) a.p.atSrc = a.w.gid; else delete a.p.atSrc; // atSrc: клітинка основи, повністю перекрита накладкою
    });
    selected = null;
    render(); saveActiveProject();
    var msg = apply.length ? ('Автотайлінг: оновлено ' + apply.length + ' тайлів') : 'Автотайлінг: змін не знайдено (перевір тайли в групі)';
    if(conflicts) msg += '; пропущено (дві групи): ' + conflicts;
    if(broken) msg += '; неповних груп: ' + broken;
    toast(msg);
  }

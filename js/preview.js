/* js/preview.js — Режим «👁 Перегляд» (персонаж): стан pvs, порядок малювання, кнопки й жести.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду. */

  function pvIsFloorTag(v){ return typeof v === 'string' && v.trim().toLowerCase() === 'підлога'; }
  function pvTileIsGround(tileId){
    if(pvTileGround && pvTileGround.has(tileId)) return pvTileGround.get(tileId);
    var t = project.tiles[tileId], res = false;
    if(t){
      if(pvIsFloorTag(t.tag)) res = true;
      var fid = t.folderId;
      for(var n=0; !res && fid && n<50; n++){
        var f = (project.tileFolders||[]).find(function(x){ return x.id === fid; });
        if(!f) break;
        if(pvIsFloorTag(f.tag) || (pvs.fallback && /^(ромби|плита)$/i.test(String(f.name||'').trim()))) res = true;
        fid = f.parentId;
      }
    }
    if(pvTileGround) pvTileGround.set(tileId, res);
    return res;
  }
  function pvIsGround(p){ return pvIsFloorTag(p.tag) || pvTileIsGround(p.tileId); }
  // Тег «балка» (як «над гравцем» у грі): на розміщенні, на тайлі або на папці тайла (включно з батьківськими).
  function pvIsBeamTag(v){ return typeof v === 'string' && v.trim().toLowerCase() === 'балка'; }
  function pvTileIsBeam(tileId, cache){
    if(cache && cache.has(tileId)) return cache.get(tileId);
    var t = project.tiles[tileId], res = false;
    if(t){
      if(pvIsBeamTag(t.tag)) res = true;
      var fid = t.folderId;
      for(var n=0; !res && fid && n<50; n++){
        var f = (project.tileFolders||[]).find(function(x){ return x.id === fid; });
        if(!f) break;
        if(pvIsBeamTag(f.tag)) res = true;
        fid = f.parentId;
      }
    }
    if(cache) cache.set(tileId, res);
    return res;
  }
  function pvIsBeam(p, cache){ return pvIsBeamTag(p.tag) || pvTileIsBeam(p.tileId, cache); }
  function pvFloorOf(p){ return p.isRoof ? 1000 : ((p.floor >= 1) ? Math.min(15, Math.floor(p.floor)) : 1); }
  function pvSy(p){ var t = project.tiles[p.tileId], ga = t ? gridAnchorOffset(t) : {x:0,y:0}; return p.y + ga.y; } // лінія сортування = Y точки привʼязки (pivot), як у Unity
  // ---- Клас малювання і елемент сортування (правило — у js/sort.js) ----
  var dcMemo = null, dcFallback = false;
  function tileDrawClass(tileId){
    if(dcMemo && dcMemo.has(tileId)) return dcMemo.get(tileId);
    var t = project.tiles[tileId], res = -1;
    if(t){
      res = SortRules.classFromTag(t.tag);
      var fid = t.folderId;
      for(var n=0; res < 0 && fid && n<50; n++){
        var f = (project.tileFolders||[]).find(function(x){ return x.id === fid; });
        if(!f) break;
        res = SortRules.classFromTag(f.tag);
        if(res < 0 && dcFallback && /^(ромби|плита)$/i.test(String(f.name||'').trim())) res = SortRules.CLS.FLOOR;
        fid = f.parentId;
      }
    }
    if(res < 0) res = SortRules.CLS.STAND;
    if(dcMemo) dcMemo.set(tileId, res);
    return res;
  }
  function drawClass(p){
    if(p.shadowOf) return SortRules.CLS.SHADOW;
    var c = SortRules.classFromTag(p.tag);
    return c >= 0 ? c : tileDrawClass(p.tileId);
  }
  // Поверх має лише тайл із групою (дах = 1000). Без групи поверху немає.
  function drawItem(p, n){ return { p:p, cls:drawClass(p), group:p.group || null, floor:p.group ? pvFloorOf(p) : 1, y:pvSy(p), z:p.z || 0, n:n }; }
  function drawSortBegin(){ dcMemo = new Map(); dcFallback = pvs.on ? !!pvs.fallback : !pvAnyFloorTag(); }
  function drawSortEnd(){ dcMemo = null; }
  function sortPlacements(list){
    drawSortBegin();
    var items = list.map(function(p, i){ return drawItem(p, i); });
    SortRules.sortItems(items);
    drawSortEnd();
    return items.map(function(it){ return it.p; });
  }
  function pvAnyFloorTag(){
    if(project.placements.some(function(p){ return pvIsFloorTag(p.tag); })) return true;
    if(Object.keys(project.tiles).some(function(id){ return pvIsFloorTag(project.tiles[id].tag); })) return true;
    return (project.tileFolders||[]).some(function(f){ return pvIsFloorTag(f.tag); });
  }
  function pvMaxFloor(){
    var mx = 1;
    project.placements.forEach(function(p){ if(!p.isRoof && p.floor > mx) mx = Math.min(15, Math.floor(p.floor)); });
    return mx;
  }
  // Групи, у яких стоїть персонаж: ноги на ромбі «Підлоги» цієї групи на поточному поверсі (запас 8x4 px, як у грі).
  function pvInsideGroups(){
    var set = {};
    project.placements.forEach(function(p){
      if(!p.group || p.isRoof || set[p.group]) return;
      if(pvFloorOf(p) !== pvs.floor || !pvIsGround(p)) return;
      var b = placementBBox(p), cx = (b.x0 + b.x1) / 2, cy = b.y0 + 16.5, hw = (b.x1 - b.x0) / 2, hh = 16.5;
      if(Math.abs(pvs.x - cx) / (hw + 8) + Math.abs(pvs.y - pvLiftY() - cy) / (hh + 4) <= 1) set[p.group] = true;
    });
    return set;
  }
  // Box обʼєкта для порядку малювання в «Перегляді»: для анімації з покадровими pivot — box ПОТОЧНОГО кадру (а не першого)
  function pvBBox(p){
    var tl = project.tiles[p.tileId];
    if(tl && hasVariableFrames(tl)) return placementRenderBBox(p, getAnimFrameIndex(tl, p));
    return placementBBox(p);
  }
  function pvLiftY(){ return SortRules.liftY(pvs.floor, floorH()); }
  function pvOverlapsActor(b){ var ay = pvs.y - pvLiftY(); return !(b.x0 >= pvs.x + PV_HALF_W || b.x1 <= pvs.x - PV_HALF_W || b.y0 >= ay || b.y1 <= ay - PV_H); }
  function pvBuildOrder(vis){
    pvTileGround = new Map();
    drawSortBegin();
    var inside = pvInsideGroups();
    pvs.inside = Object.keys(inside);
    var items = [], n = 0;
    vis.forEach(function(p){
      if(p.group && inside[p.group] && (p.isRoof || pvFloorOf(p) > pvs.floor)) return; // сховано, як у грі
      items.push(drawItem(p, n++));
    });
    // Персонаж — звичайний СТОЯЧИЙ елемент: лінія сортування = Y ніг, поверх = поточний поверх.
    // При повній рівності малюється після об'єктів (z дуже велике).
    var actorGroup = null; for(var gk in inside){ if(inside[gk]){ actorGroup = gk; break; } } // всередині будинку персонаж належить його групі
    items.push({ p:PV_ACTOR, cls:SortRules.CLS.STAND, group:actorGroup, floor:pvs.floor, y:pvs.y, z:1e9, n:n });
    SortRules.sortItems(items);
    var out = items.map(function(it){ return it.p; });
    drawSortEnd();
    // Що закриває персонажа: перші тайли ПІСЛЯ нього, що його перекривають (підлоги свого поверху й нижче не рахуємо).
    var cover = [], seen = false;
    for(var j = 0; j < out.length && cover.length < 2; j++){
      if(out[j] === PV_ACTOR){ seen = true; continue; }
      if(!seen) continue;
      var q = out[j];
      if(pvFloorOf(q) <= pvs.floor && pvIsGround(q)) continue;
      if(!pvOverlapsActor(pvBBox(q))) continue;
      var tq = project.tiles[q.tileId];
      cover.push((tq && tq.name ? tq.name : q.tileId) + ' (Z ' + (q.z || 0) + ', Y ' + Math.round(pvSy(q)) + ')');
    }
    pvs.info = 'Ноги: ' + Math.round(pvs.x) + ', ' + Math.round(pvs.y) + ' · поверх ' + pvs.floor
      + (pvs.inside.length ? ' · у будинку ' + pvs.inside.join(', ') : ' · поза будинком')
      + '\n' + (cover.length ? 'Закриває: ' + cover.join('; ') : 'Нічого не закриває')
      + (pvs.fallback ? '\nТег «Підлога» ще не поставлено: беру папки Ромби/Плита' : '');
    pvTileGround = null;
    var box = document.getElementById('pvInfoBox');
    if(box) box.textContent = pvs.info;
    return out;
  }
  function pvDrawActor(c, ox, oy){
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(ox, oy, 11, 4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3b4a2c'; c.fillRect(ox - 7, oy - 12, 5, 12); c.fillRect(ox + 2, oy - 12, 5, 12);
    c.fillStyle = '#6c8f4e'; c.fillRect(ox - 9, oy - 40, 18, 30);
    c.fillStyle = '#4a6b3a'; c.fillRect(ox - 12, oy - 38, 4, 18);
    c.fillStyle = '#d9b38c'; c.fillRect(ox - 6, oy - 54, 12, 14);
    c.fillStyle = '#2f3a24'; c.fillRect(ox - 7, oy - 56, 14, 5);
    c.strokeStyle = '#111'; c.lineWidth = 1; c.strokeRect(ox - 9.5, oy - 40.5, 19, 31);
    c.fillStyle = '#e24b4a'; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(ox, oy, 3, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();
  }
  // ---- «Перегляд»: колізії. Галочка «Колізії» — персонаж (еліпс ніг) не заходить у суцільні колізії свого поверху ----
  var PV_FOOT = [[0,0],[8,0],[-8,0],[0,4],[0,-4],[5.6,2.8],[-5.6,2.8],[5.6,-2.8],[-5.6,-2.8]];
  function pvColliders(){
    var fl = pvs.floor, out = [];
    project.collisions.forEach(function(s){ if((s.type || 'solid') !== 'solid') return; if((s.onFloor || 1) !== fl) return; out.push(s); });
    if(typeof twFrameCollWorld === 'function'){ // колізії поточного кадру анімованих обʼєктів (двері тощо)
      project.placements.forEach(function(p){
        var tile = project.tiles[p.tileId]; if(!twTileHasFrameColl(tile) || p.isRoof || pvFloorOf(p) !== fl) return;
        var fi = getAnimFrameIndex(tile, p); if(!tile.frames[fi]) fi = 0;
        (tile.frames[fi].collisions || []).forEach(function(c){ var w = twFrameCollWorld(c, p, tile, fi); if(w && (w.type || 'solid') === 'solid') out.push(w); });
      });
    }
    return out;
  }
  function pvShapeHas(s, x, y){
    if(s.shape === 'circle'){ var dx = x - s.x, dy = y - s.y; return dx*dx + dy*dy <= s.r*s.r; }
    if(s.shape === 'poly') return pointInPoly(x, y, s.pts);
    return x >= Math.min(s.x0, s.x1) && x <= Math.max(s.x0, s.x1) && y >= Math.min(s.y0, s.y1) && y <= Math.max(s.y0, s.y1);
  }
  function pvBlockedAt(cols, x, y){
    for(var k = 0; k < PV_FOOT.length; k++) for(var i = 0; i < cols.length; i++) if(pvShapeHas(cols[i], x + PV_FOOT[k][0], y + PV_FOOT[k][1])) return true;
    return false;
  }
  // Переміщення персонажа до (tx, ty): дрібними кроками; упирається в колізію й ковзає вздовж неї. Якщо вже стоїть усередині колізії — може вільно вийти.
  // Переходи між поверхами (колізії типу floorTransition), працює разом із галочкою «Колізії»:
  // поки персонаж у зоні СВОГО поверху (onFloor = його поверх, fromFloor = його поверх) — він лишається на ньому.
  // Коли виходить із неї в зону-партнер (перехід у зворотний бік, toFloor = його поверх) — міняє поверх.
  // Вийшов у нікуди — поверх не змінюється.
  function pvZoneFrom(z){ return z.fromFloor ? z.fromFloor : (z.onFloor || 1); }
  function pvRefreshFloorBtn(){ var fb = document.getElementById('pvFloorBtn'); if(fb) fb.textContent = 'Поверх ' + pvs.floor; }
  function pvUpdateFloorByZones(){
    var zs = project.collisions.filter(function(z){ return z.type === 'floorTransition'; });
    if(!zs.length){ pvs.zone = null; return; }
    function own(){
      for(var i = 0; i < zs.length; i++){ var z = zs[i]; if((z.onFloor || 1) === pvs.floor && pvZoneFrom(z) === pvs.floor && pvShapeHas(z, pvs.x, pvs.y)) return z; }
      return null;
    }
    var o = own();
    if(o){ pvs.zone = o.id; return; }
    if(!pvs.zone) return;
    pvs.zone = null;                                   // щойно вийшов зі своєї зони
    for(var i = 0; i < zs.length; i++){
      var z = zs[i];
      if(z.toFloor === pvs.floor && pvZoneFrom(z) !== pvs.floor && pvShapeHas(z, pvs.x, pvs.y)){
        pvs.floor = pvZoneFrom(z); pvRefreshFloorBtn();
        var o2 = own(); pvs.zone = o2 ? o2.id : null;
        return;
      }
    }
  }
  function pvMoveTo(tx, ty){ pvMoveToRaw(tx, ty); if(pvs.collide) pvUpdateFloorByZones(); }
  function pvMoveToRaw(tx, ty){
    if(!pvs.collide){ pvs.x = tx; pvs.y = ty; return; }
    var cols = pvColliders();
    if(!cols.length || pvBlockedAt(cols, pvs.x, pvs.y)){ pvs.x = tx; pvs.y = ty; return; }
    var px = pvs.x, py = pvs.y, dx = tx - px, dy = ty - py;
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2)), sx = dx / n, sy = dy / n;
    for(var i = 0; i < n; i++){          // кроки по ~2px ВІД ПОТОЧНОЇ позиції: впирається й ковзає, крізь тонку стіну не телепортується
      var nx = px + sx, ny = py + sy;
      if(!pvBlockedAt(cols, Math.round(nx), Math.round(ny))){ px = nx; py = ny; }
      else if(sx && !pvBlockedAt(cols, Math.round(nx), Math.round(py))){ px = nx; }
      else if(sy && !pvBlockedAt(cols, Math.round(px), Math.round(ny))){ py = ny; }
    }
    pvs.x = Math.round(px); pvs.y = Math.round(py);
  }
  // Під час перевірки колізій показуємо їх на карті (і повертаємо як було, коли вимкнули)
  function pvSyncCollView(){
    var want = !!(pvs.on && pvs.collide);
    if(want){ if(pvs.savedShowCol == null) pvs.savedShowCol = showCollisions; showCollisions = true; }
    else if(pvs.savedShowCol != null){ showCollisions = pvs.savedShowCol; pvs.savedShowCol = null; }
    var cv = document.getElementById('colViewToggle'); if(cv) cv.classList.toggle('active', !!showCollisions);
  }
  function pvSetOn(on){
    pvs.on = on;
    var btn = document.getElementById('previewToggle'), fb = document.getElementById('pvFloorBtn'), box = document.getElementById('pvInfoBox');
    var cb = document.getElementById('pvCollBtn'); if(cb) cb.style.display = on ? '' : 'none';
    var fbar = document.getElementById('floorBar'); if(fbar) fbar.style.display = on ? 'none' : 'flex';
    pvSyncCollView(); pvs.zone = null;
    if(btn) btn.classList.toggle('active', on);
    if(fb) fb.style.display = on ? '' : 'none';
    if(on){
      pvs.fallback = !pvAnyFloorTag();
      pvs.savedTool = tool; tool = 'pan'; selected = null;
      var r = wrap.getBoundingClientRect(), c = screenToWorld(r.width / 2, r.height / 2);
      pvs.x = Math.round(c.x); pvs.y = Math.round(c.y + 20);
      if(!box){
        box = document.createElement('div'); box.id = 'pvInfoBox';
        box.style.cssText = 'position:absolute; left:8px; top:8px; z-index:20; max-width:92%; background:rgba(0,0,0,0.72); color:#fff; font-size:12px; line-height:1.4; padding:5px 9px; border-radius:4px; pointer-events:none; white-space:pre-line;';
        if(getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
        wrap.appendChild(box);
      }
      box.style.display = '';
    } else {
      if(pvs.savedTool != null) tool = pvs.savedTool;
      if(box) box.style.display = 'none';
    }
    if(typeof updateToolButtons === 'function') updateToolButtons();
    render();
  }

  // z для НОВОГО обʼєкта = baseZ активного шару + 1. Однакове значення для БУДЬ-ЯКОЇ
  // кількості нових обʼєктів за одну операцію (тап, заливка лінією/прямокутником/ромбом) —
  // НЕ зростає з кожним обʼєктом. Наприклад шар з baseZ=40 → усі нові обʼєкти отримують 41,
  // хоч би скільки їх розмістили за раз чи за 10 разів поспіль.
  function newPlacementZ(layerId){
    return (getLayer(layerId).baseZ||0) + 1;
  }
  function pvLocal(e){ var r = wrap.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function pvHitActor(sx, sy){
    var ly = pvs.y - pvLiftY(), f = worldToScreen(pvs.x, ly), c = worldToScreen(pvs.x, ly - 28);
    return Math.hypot(sx - f.x, sy - f.y) < 40 || Math.hypot(sx - c.x, sy - c.y) < 40;
  }
  function pvEnd(e){
    if(!pvs.on) return;
    e.stopImmediatePropagation();
    pvPtrs.delete(e.pointerId);
    try{ wrap.releasePointerCapture(e.pointerId); }catch(err){}
    if(pvPtrs.size < 2) pvPinch = null;
    if(pvPtrs.size === 0){
      if(pvTap && pvTap.p && e.type === 'pointerup') startPlacementAnim(pvTap.p); // тап по анімованому обʼєкту — програти (як «Рука»)
      pvTap = null; pvDrag = null; pvPan = null;
    }
    else if(pvPtrs.size === 1){ var r = Array.from(pvPtrs.values())[0]; pvDrag = null; pvPan = { x: r.x, y: r.y }; }
  }

/* js/preview.js — Режим «👁 Перегляд» (персонаж): стан pvs, порядок малювання, кнопки й жести.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду. */

  /* ---- Порядок малювання «Перегляду» (правило — у js/sort.js): рівень шару -> тег -> y -> позиція шару -> номер ---- */
  // Поверх групи (будинку) на порядок не впливає — лише ховає верхні поверхи й дах, коли персонаж усередині.
  function pvFloorOf(p){ return p.isRoof ? 1000 : ((p.floor >= 1) ? Math.min(15, Math.floor(p.floor)) : 1); }
  function pvSy(p){
    var t = project.tiles[p.tileId], ga = t ? gridAnchorOffset(t, hasVariableFrames(t) ? tileFrameAt(t, getAnimFrameIndex(t, p)) : undefined) : {x:0,y:0};
    // Тайл з увімкненим розрізом на 2 частини (2 точки сортування): для вибору/порівняння «цілого» розміщення береться середина A-B;
    // під час малювання кожна частина сортується окремо зі своїм y (див. pvPushItems). Без розрізу та з кадрами різної ширини — як раніше.
    if(t && t.sortLine && SortRules.lineActive(t) && !hasVariableFrames(t)){ var lw = pvLineWorld(p); if(lw) return SortRules.lineMidY(lw) + (p.h || 0) * 16; }
    return p.y + ga.y + (p.h || 0) * 16; // лінія сортування = Y точки привʼязки (pivot), як у Unity
  }
  // Геометрія малювання розміщення (ті самі числа, що в render()): pivot у світі, розмір, поворот/віддзеркалення/нахил
  function pvPlacementGeom(p){
    var b = placementBBox(p), bx = Math.round(b.x0), by = Math.round(b.y0);
    return { pcx: bx + b.w * b.pv.x, pcy: by + b.h * b.pv.y, bw: b.w, bh: b.h, pvx: b.pv.x, pvy: b.pv.y,
             rot: (p.rotation || 0) * Math.PI / 180, flipX: !!p.flipX, flipY: !!p.flipY, skewX: p.skewX || 0 };
  }
  // Відрізок A-B лінії сортування розміщення в світових координатах; null — лінії немає (вимкнена, або тайл із кадрами різної ширини)
  function pvLineWorld(p){
    var t = project.tiles[p.tileId];
    if(!t || !SortRules.lineActive(t) || hasVariableFrames(t)) return null;
    return SortRules.lineWorld(t.sortLine, pvPlacementGeom(p));
  }
  var dcMemo = null, lvMemo = null;
  // Клас з тега: тег тайла, далі тег його папки (і батьківських папок). Жодних здогадок за назвою папки.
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
        fid = f.parentId;
      }
    }
    if(res < 0) res = SortRules.CLS.STAND;
    if(dcMemo) dcMemo.set(tileId, res);
    return res;
  }
  function drawClass(p){
    if(p.shadowOn !== undefined) return p.shadowCls; // накладка тіні на приймачі: клас приймача
    if(p.shadowOf) return SortRules.CLS.SHADOW;
    var c = SortRules.classFromTag(p.tag);
    return c >= 0 ? c : tileDrawClass(p.tileId);
  }
  // Рівень і позиція шару розміщення (під час сортування — з кешу).
  function layerInfoOf(layerId){
    if(lvMemo){ var m = lvMemo.get(layerId); if(m) return m; }
    var arr = project.layers || [], idx = -1;
    for(var i = 0; i < arr.length; i++) if(arr[i].id === layerId){ idx = i; break; }
    return { level: idx < 0 ? 0 : SortRules.layerLevel(arr[idx]), li: idx < 0 ? 0 : idx };
  }
  // Рівень тіні береться з підлоги під нею (shLevels, див. updateShadowLevels), а не з шару; нема запису — рівень шару
  function shLevelOf(p, d){ if(!p.shadowOf || typeof shLevels === 'undefined' || !shLevels) return d; var v = shLevels.get(p.id); return v === undefined ? d : v; }
  function pvLevelOf(p){ return shLevelOf(p, layerInfoOf(p.layerId).level); }
  function drawItem(p, n){ var inf = layerInfoOf(p.layerId); return { p:p, cls:drawClass(p), level:shLevelOf(p, inf.level), h:(p.h || 0), li:inf.li, y:(p.shadowOn !== undefined ? p.shadowY : pvSy(p)), n:n }; }
  // Додає в items елемент сортування розміщення; тайл з розрізом на 2 частини дає ДВА елементи (ліва/права частина) зі своїм y кожен
  function pvPushItems(items, p, n){
    var lw = pvLineWorld(p), it = drawItem(p, n);
    if(!lw){ items.push(it); return; }
    var ys = SortRules.linePartYs(project.tiles[p.tileId].sortLine, lw);
    for(var k = 0; k < 2; k++) items.push({ p:SortRules.partWrap(p, k), cls:it.cls, level:it.level, h:it.h, li:it.li, y:ys[k] + (p.h || 0) * 16, n:n });
  }
  function drawSortBegin(){
    dcMemo = new Map(); lvMemo = new Map();
    (project.layers || []).forEach(function(l, i){ if(!lvMemo.has(l.id)) lvMemo.set(l.id, { level: SortRules.layerLevel(l), li: i }); });
  }
  function drawSortEnd(){ dcMemo = null; lvMemo = null; }
  function sortPlacements(list){
    drawSortBegin();
    var items = []; list.forEach(function(p, i){ pvPushItems(items, p, i); });
    SortRules.sortItems(items);
    drawSortEnd();
    return items.map(function(it){ return it.p; });
  }
  // Усі рівні шарів проєкту за зростанням (для кнопки рівня персонажа)
  function pvLevels(){
    var seen = {}, out = [];
    (project.layers || []).forEach(function(l){ var v = SortRules.layerLevel(l); if(!seen[v]){ seen[v] = 1; out.push(v); } });
    return out.sort(function(a, b){ return a - b; });
  }
  function pvOverlapsActor(b){ var ay = pvs.y; return !(b.x0 >= pvs.x + PV_HALF_W || b.x1 <= pvs.x - PV_HALF_W || b.y0 >= ay || b.y1 <= ay - PV_H); }
  // Групи (будинки), у яких стоїть персонаж: ноги на ромбі «Підлоги» цієї групи НА ЙОГО РІВНІ (запас 8x4 px, як у грі).
  // Значення = поверх групи тайла, на якому він стоїть: усе вище цього поверху й дах ховаються.
  function pvInsideGroups(){
    var set = {};
    project.placements.forEach(function(p){
      if(!p.group || p.isRoof) return;
      if(pvLevelOf(p) !== pvs.level || drawClass(p) !== SortRules.CLS.FLOOR) return;
      var b = placementBBox(p), cx = (b.x0 + b.x1) / 2, cy = b.y0 + 16.5, hw = (b.x1 - b.x0) / 2, hh = 16.5;
      if(Math.abs(pvs.x - cx) / (hw + 8) + Math.abs(pvs.y - cy) / (hh + 4) <= 1){
        var fl = pvFloorOf(p);
        if(set[p.group] == null || fl > set[p.group]) set[p.group] = fl;
      }
    });
    return set;
  }
  // Box обʼєкта для порядку малювання в «Перегляді»: для анімації з покадровими pivot — box ПОТОЧНОГО кадру (а не першого)
  function pvBBox(p){
    var tl = project.tiles[p.tileId];
    if(tl && hasVariableFrames(tl)) return placementRenderBBox(p, getAnimFrameIndex(tl, p));
    return placementBBox(p);
  }
  // Плавна прозорість груп: pvs.fadeCur = { група: поточна alpha } (немає запису = 1). Ті самі константи, що в game-core.js
  var PV_FADE_ALPHA = 0.8, PV_FADE_MS = 180;
  function pvStepFade(target){
    var now = (typeof performance !== 'undefined') ? performance.now() : Date.now(), dt = (pvs.fadeT && now - pvs.fadeT < 100) ? now - pvs.fadeT : 16; pvs.fadeT = now;
    var cur = pvs.fadeCur || (pvs.fadeCur = {}), step = (1 - PV_FADE_ALPHA) * dt / PV_FADE_MS, busy = false, keys = {};
    Object.keys(cur).forEach(function(g){ keys[g] = 1; }); Object.keys(target).forEach(function(g){ keys[g] = 1; });
    Object.keys(keys).forEach(function(g){
      var to = target[g] ? PV_FADE_ALPHA : 1, c = cur[g] == null ? 1 : cur[g];
      c = c < to ? Math.min(to, c + step) : Math.max(to, c - step);
      if(c === 1) delete cur[g]; else cur[g] = c;
      if(c !== to) busy = true;
    });
    if(busy && typeof scheduleRender === 'function') scheduleRender();
  }
  // Множник прозорості розміщення в «Перегляді»: лише обʼєкти групи вищого за персонажа рівня й дах
  function pvFadeAlpha(p){
    if(!pvs.on || !pvs.fadeCur || !p.group) return 1;
    var a = pvs.fadeCur[p.group]; if(a == null) return 1;
    return (p.isRoof || pvLevelOf(p) > pvs.level) ? a : 1;
  }
  function pvBuildOrder(vis){
    drawSortBegin();
    var inside = pvInsideGroups();
    pvs.inside = Object.keys(inside).map(function(g){ return g + ' (пов. ' + inside[g] + ')'; });
    var items = [], n = 0;
    vis.forEach(function(p){
      if(p.group && inside[p.group] != null && (p.isRoof || pvFloorOf(p) > inside[p.group])) return; // сховано, як у грі
      pvPushItems(items, p, n++);                                // тайл з розрізом на 2 частини дає два елементи
    });
    // Персонаж — звичайний СТОЯЧИЙ елемент свого рівня: лінія сортування = Y ніг. При повній рівності малюється після об'єктів.
    items.push({ p:PV_ACTOR, cls:SortRules.CLS.STAND, level:pvs.level, h:(pvs.h || 0), li:1e9, y:pvs.y + (pvs.h || 0) * 16, n:n });
    SortRules.sortItems(items);
    var out = items.map(function(it){ return it.p; });
    // Що закриває персонажа: перші тайли ПІСЛЯ нього, що його перекривають (підлоги його рівня й нижче не рахуємо).
    var cover = [], seen = false;
    for(var j = 0; j < out.length && cover.length < 2; j++){
      if(out[j] === PV_ACTOR){ seen = true; continue; }
      if(!seen) continue;
      var q = out[j];
      if(drawClass(q) === SortRules.CLS.FLOOR && pvLevelOf(q) <= pvs.level) continue;
      if(!pvOverlapsActor(pvBBox(q))) continue;
      var tq = project.tiles[q.tileId];
      cover.push((tq && tq.name ? tq.name : q.tileId) + ' (рівень ' + pvLevelOf(q) + ', Y ' + Math.round(pvSy(q)) + ')');
    }
    pvs.info = 'Ноги: ' + Math.round(pvs.x) + ', ' + Math.round(pvs.y) + ' · рівень ' + pvs.level + ' · висота ' + pvs.h
      + (pvs.inside.length ? ' · у будинку ' + pvs.inside.join(', ') : ' · поза будинком')
      + '\n' + (cover.length ? 'Закриває: ' + cover.join('; ') : 'Нічого не закриває');
    // Персонаж ЗА групою (її тайл після нього в порядку малювання й перекриває його) -> обʼєкти цієї групи вищого рівня й дах прозоріють
    var fadeT = {}, seenA = false;
    for(var k = 0; k < out.length; k++){
      var o = out[k];
      if(o === PV_ACTOR){ seenA = true; continue; }
      if(!seenA || !o.group || fadeT[o.group] || inside[o.group] != null) continue;
      if(drawClass(o) === SortRules.CLS.FLOOR && pvLevelOf(o) <= pvs.level) continue;
      if(pvOverlapsActor(pvBBox(o))) fadeT[o.group] = true;
    }
    pvStepFade(fadeT);
    drawSortEnd();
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
  // ---- «Перегляд»: колізії. Галочка «Колізії» — персонаж (еліпс ніг) не заходить у суцільні колізії свого рівня ----
  var PV_FOOT = [[0,0],[8,0],[-8,0],[0,4],[0,-4],[5.6,2.8],[-5.6,2.8],[5.6,-2.8],[-5.6,-2.8]];
  function pvColliders(){
    var lv = pvs.level, out = [];
    project.collisions.forEach(function(s){ if((s.type || 'solid') !== 'solid') return; if((s.level || 0) !== lv || twH(s) !== pvs.h) return; out.push(s); });
    if(typeof twFrameCollWorld === 'function'){ // колізії поточного кадру анімованих обʼєктів (двері тощо)
      project.placements.forEach(function(p){
        var tile = project.tiles[p.tileId]; if(!twTileHasFrameColl(tile) || p.isRoof || pvLevelOf(p) !== lv || twH(p) !== pvs.h) return;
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
  // Переходи між рівнями (колізії типу floorTransition) працюють разом із галочкою «Колізії» і ПРОСТО: зона має рівень (level) і
  // «веде на» (toLevel). Щойно персонаж рівня зони заходить у неї — його рівень стає toLevel. Жодних пар і перевірок напрямку.
  // Єдина страховка від «пінг-понгу» на зонах, що накладаються: після переходу зона, яка веде ЗВІДКИ він щойно прийшов
  // (toLevel = попередній рівень), мовчить, поки персонаж не вийде з УСІХ зон переходу. Далі вгору/вбік по ланцюгу зон — вільно.
  function pvRefreshFloorBtn(){ var fb = document.getElementById('pvFloorBtn'); if(fb) fb.textContent = 'Рівень ' + pvs.level; }
  function pvUpdateFloorByZones(){
    var zs = project.collisions.filter(function(z){ return z.type === 'floorTransition' && z.toLevel != null; });
    if(!zs.length){ pvs.zone = null; return; }
    if(pvs.zone){                                      // є «слід» останнього переходу: стираємо, коли вийшов з усіх зон
      var inside = false;
      for(var k = 0; k < zs.length; k++) if(pvShapeHas(zs[k], pvs.x, pvs.y)){ inside = true; break; }
      if(!inside) pvs.zone = null;
    }
    for(var i = 0; i < zs.length; i++){
      var z = zs[i];
      if((z.level || 0) !== pvs.level || z.toLevel === pvs.level || !pvShapeHas(z, pvs.x, pvs.y)) continue;
      if(pvs.zone && z.toLevel === pvs.zoneFrom) continue;     // зворотний перехід одразу після переходу — не спрацьовує
      pvs.zoneFrom = pvs.level; pvs.level = z.toLevel; pvs.zone = z.id; pvRefreshFloorBtn();
      return;
    }
  }
  function pvMoveTo(tx, ty){ pvMoveToRaw(tx, ty); if(pvs.collide){ pvUpdateFloorByZones(); twUpdateHeightByZones(); } }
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
    pvSyncCollView(); pvs.zone = null; pvs.hz = null; pvs.h = activeHeight;
    var hbar = document.getElementById('heightBar'); if(hbar) hbar.style.display = on ? 'none' : 'flex';
    if(btn) btn.classList.toggle('active', on);
    if(fb) fb.style.display = on ? '' : 'none';
    var hb = document.getElementById('pvHeightBtn'); if(hb){ hb.style.display = on ? '' : 'none'; twRefreshHeightBtn(); }
    if(on){
      var al = getLayer(project.activeLayerId); pvs.level = SortRules.layerLevel(al); pvRefreshFloorBtn();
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
    var ly = pvs.y, f = worldToScreen(pvs.x, ly), c = worldToScreen(pvs.x, ly - 28);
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

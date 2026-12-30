/* js/floors.js — Група (будинок) і її поверхи + маркер pivot = точка сортування (як у Unity).
   Звичайний скрипт: спільна глобальна область. Лише оголошення — безпечно завантажувати до решти.

   ПОВЕРХ ГРУПИ НЕ ВПЛИВАЄ НА ПОРЯДОК МАЛЮВАННЯ (порядок = рівень шару -> тег -> y, див. js/sort.js) і ніяк не зсуває тайл.
   Він потрібен лише для: ховання верхніх поверхів і даху, коли персонаж усередині будинку, і для переходів.
   Тайл групи лежить там, де його намальовано (x, y — реальні координати карти); другий поверх малюється окремо.
   «Активна група» — як активний шар: нові тайли отримують її та активний поверх. */

var activeGroup = null;   // активна група (будинок), або null = «Без групи»
var editFloor = 1;        // активний поверх (куди кладуться нові тайли)
var editRoof = false;     // активний «Дах» (поверх над найвищим)
var floorShow = 'all';    // 'all' | 'upto' (до активного) | 'only' (лише активний)
var pivotDrag = null;     // перетягування маркера pivot

function maxFloorUsed(){
  var m = 1;
  project.placements.forEach(function(p){ if(activeGroup && p.group === activeGroup && !p.isRoof && p.floor > m) m = Math.min(15, Math.floor(p.floor)); });
  return m;
}
function screenToPlace(x, y){ return screenToWorld(x, y); }
// Рівень, який отримують нові колізії: ручний (collisionLevel) або рівень активного шару
function curCollLevel(){ return collisionLevel !== null ? collisionLevel : SortRules.layerLevel(getLayer(project.activeLayerId)); }
// Нові тайли активної групи отримують групу й активний поверх (дах — з прапорцем isRoof).
// Без активної групи тайл лишається без групи й без поверху; при копіюванні (src) він бере групу/поверх джерела.
function stampFloor(np, src){
  twStampHeight(np, src);
  // Копія/вставка/штамп тайла, що вже має групу, лишається у СВОЇЙ групі (у вставці це новa група з ремапу) — активна група її не перезаписує
  if(src && src.group != null){ if(src.floor != null) np.floor = src.floor; if(src.isRoof) np.isRoof = true; return np; }
  if(activeGroup){ np.group = activeGroup; np.floor = editFloor; if(editRoof) np.isRoof = true; else delete np.isRoof; }
  else if(src){ if(np.group == null && src.group != null) np.group = src.group; if(src.floor != null) np.floor = src.floor; if(src.isRoof) np.isRoof = true; }
  return np;
}
function stampFloorFrom(n0){ for(var i = n0; i < project.placements.length; i++) stampFloor(project.placements[i]); }
// Режим показу поверхів у редакторі: Усі / До активного (нижчі 25%, вищі сховані) / Лише активний
function floorShowAlpha(p){
  if(floorShow === 'all' || !activeGroup || p.group !== activeGroup) return 1; // режим показу діє лише на тайли активної групи
  var f = p.isRoof ? 1000 : Math.max(1, Math.floor(p.floor || 1));
  var a = editRoof ? 1000 : editFloor;
  if(f === a) return 1;
  if(floorShow === 'only') return 0;
  return f < a ? 0.25 : 0;
}

function setActiveGroup(g){
  activeGroup = g || null; editFloor = 1; editRoof = false;
  if(typeof buildFloorBar === 'function') buildFloorBar();
  if(typeof buildModeBar === 'function') buildModeBar();
  render();
}
function setEditFloor(n, roof){
  if(!activeGroup){ toast('Спершу обери групу (будинок) у панелі поверхів'); return; }
  editRoof = !!roof;
  editFloor = roof ? Math.min(15, maxFloorUsed() + 1) : Math.max(1, Math.min(15, n));
  if(typeof buildFloorBar === 'function') buildFloorBar();
  if(typeof buildModeBar === 'function') buildModeBar();
  render();
}
function cycleFloorShow(){ floorShow = floorShow === 'all' ? 'upto' : (floorShow === 'upto' ? 'only' : 'all'); buildFloorBar(); render(); }
function groupList(){
  var seen = {}, out = [];
  project.placements.forEach(function(p){ if(p.group && !seen[p.group]){ seen[p.group] = 1; out.push(p.group); } });
  return out;
}
function showGroupMenu(anchor){
  var old = document.getElementById('groupMenu'); if(old){ old.remove(); return; }
  var m = document.createElement('div'); m.id = 'groupMenu';
  m.style.cssText = 'position:absolute; right:6px; top:44px; z-index:16; display:flex; flex-direction:column; gap:3px; background:rgba(20,18,12,0.95); padding:4px; border:1px solid #c9a227; border-radius:6px; max-height:50%; overflow:auto; min-width:150px;';
  function item(label, fn){
    var b = document.createElement('button'); b.textContent = label;
    b.style.cssText = 'text-align:left; height:30px; padding:0 8px; border-radius:4px; border:1px solid #5a5238; font-size:13px; color:#e8d9a8; background:#2b2718;';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); m.remove(); fn(); });
    m.appendChild(b);
  }
  item('Без групи', function(){ setActiveGroup(null); });
  groupList().forEach(function(g){ item('🏠 ' + g, function(){ setActiveGroup(g); }); });
  item('＋ Нова група', function(){
    var n = prompt('Назва нової групи (будинку):', ''); if(n === null || !n.trim()) return;
    setActiveGroup(n.trim());
  });
  wrap.appendChild(m);
}
function buildFloorBar(){
  var bar = document.getElementById('floorBar');
  if(!bar){
    bar = document.createElement('div'); bar.id = 'floorBar';
    if(getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    wrap.appendChild(bar);
  }
  bar.style.cssText = 'position:absolute; right:6px; top:6px; z-index:15; display:' + ((typeof pvs !== 'undefined' && pvs.on) ? 'none' : 'flex') + '; gap:3px; align-items:center; background:rgba(20,18,12,0.85); padding:3px; border:1px solid ' + (activeGroup ? '#c9a227' : '#4a4332') + '; border-radius:6px; font-size:12px;';
  bar.innerHTML = '';
  function btn(label, active, title, fn, disabled){
    var b = document.createElement('button'); b.textContent = label; b.title = title || '';
    b.style.cssText = 'min-width:28px; height:28px; padding:0 6px; border-radius:4px; border:1px solid #5a5238; font-size:12px; color:' + (active ? '#111' : '#e8d9a8') + '; background:' + (active ? '#c9a227' : '#2b2718') + ';' + (disabled ? ' opacity:0.35;' : '');
    b.addEventListener('click', function(ev){ ev.stopPropagation(); fn(); });
    bar.appendChild(b); return b;
  }
  var chip = btn(activeGroup ? '🏠 ' + (activeGroup.length > 14 ? activeGroup.slice(0, 13) + '…' : activeGroup) : 'Без групи ▾', !!activeGroup, 'Активна група (будинок): нові тайли отримають її та активний поверх (поверх групи на порядок малювання не впливає)', function(){ showGroupMenu(); });
  chip.style.maxWidth = '130px'; chip.style.overflow = 'hidden'; chip.style.whiteSpace = 'nowrap';
  var off = !activeGroup;
  var top = Math.max(2, maxFloorUsed(), editRoof ? 1 : editFloor);
  for(var n = 1; n <= top; n++) (function(n){ btn(String(n), !off && !editRoof && editFloor === n, off ? 'Спершу обери групу' : 'Поверх ' + n, function(){ setEditFloor(n, false); }, off); })(n);
  btn('+', false, off ? 'Спершу обери групу' : 'Новий поверх', function(){ setEditFloor(Math.min(15, Math.max(maxFloorUsed(), editFloor) + 1), false); }, off);
  btn('Дах', !off && editRoof, off ? 'Спершу обери групу' : 'Дах (над найвищим поверхом)', function(){ setEditFloor(0, true); }, off);
  btn(floorShow === 'all' ? '👁 Усі' : (floorShow === 'upto' ? '👁 До акт.' : '👁 Лише'), floorShow !== 'all', 'Показ поверхів активної групи: усі / до активного / лише активний', cycleFloorShow);
  buildHeightBar();
}

// ---------- Маркер pivot (він же точка сортування) ----------
function pivotMarkerScreen(p){
  // У тайла з кадрами у кожного кадру своя точка на ромбі: маркер стоїть там, де pivot ПОКАЗАНОГО зараз кадру (як у редакторі кадрів)
  var tile = project.tiles[p.tileId];
  var ga = gridAnchorOffset(tile, hasVariableFrames(tile) ? tileFrameAt(tile, getAnimFrameIndex(tile, p)) : undefined);
  return worldToScreen(p.x + ga.x, p.y + ga.y);
}
function drawPivotMarker(ctx){
  if(typeof pvs !== 'undefined' && pvs.on) return;
  if(!selected || selected.type !== 'placement') return;
  var p = placementById(selected.id); if(!p || !project.tiles[p.tileId]) return;
  var m = pivotMarkerScreen(p), b = placementBBox(p), s0 = worldToScreen(b.x0, b.y0), s1 = worldToScreen(b.x1, b.y1);
  ctx.save();
  ctx.strokeStyle = 'rgba(226,75,74,0.9)'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(Math.min(s0.x, m.x - 30), m.y); ctx.lineTo(Math.max(s1.x, m.x + 30), m.y); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = '#e24b4a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(m.x, m.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  // Розріз на 2 частини: лінія розрізу (пунктир), точки A і B (кожна — для своєї частини) і, якщо є крок, точка S
  var lw = pvLineWorld(p);
  if(lw){
    var tl = project.tiles[p.tileId], sl = tl.sortLine, g = pvPlacementGeom(p);
    var fwPx = g.bw / (p.scaleX || 1), fhPx = g.bh / (p.scaleY || 1);
    var cut = SortRules.lineCutPath(sl, fwPx, fhPx).map(function(q){ var w = SortRules.linePointWorld(g, q[0], q[1]); return worldToScreen(w.x, w.y); });
    var sa = worldToScreen(lw.ax, lw.ay), sb = worldToScreen(lw.bx, lw.by);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,170,40,0.95)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.beginPath(); cut.forEach(function(q, i){ i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(74,163,226,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
    // Горизонталі сортування від A і B (як червона від pivot): показують Y, за яким сортується своя частина
    [[sa, 'rgba(74,163,226,0.9)'], [sb, 'rgba(63,207,142,0.9)']].forEach(function(d){
      ctx.strokeStyle = d[1]; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(Math.min(s0.x, d[0].x - 30), d[0].y); ctx.lineTo(Math.max(s1.x, d[0].x + 30), d[0].y); ctx.stroke();
    });
    ctx.setLineDash([]);
    var dots = [[sa, '#4aa3e2', 'A'], [sb, '#3fcf8e', 'B']];
    if(SortRules.lineStepped(sl)){ var sw = SortRules.linePointWorld(g, sl.sx, sl.sy), ss = worldToScreen(sw.x, sw.y); dots.push([ss, '#ffaa28', 'S']); }
    dots.forEach(function(d){
      ctx.fillStyle = d[1]; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(d[0].x, d[0].y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#000'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d[2], d[0].x, d[0].y + 0.5);
    });
    ctx.restore();
  }
}
function pivotMarkerDown(e, r){
  if(!selected || selected.type !== 'placement') return false;
  var p = placementById(selected.id); if(!p || p.locked) return false;
  var tile = project.tiles[p.tileId]; if(!tile) return false;
  var m = pivotMarkerScreen(p), mx = e.clientX - r.left, my = e.clientY - r.top;
  var best = 'pv', bestD = Math.hypot(mx - m.x, my - m.y);
  var lw = pvLineWorld(p);                                          // розріз на 2 частини: точки A, B і (якщо є крок) S; null — розрізу немає
  if(lw){
    var sl = tile.sortLine, g = pvPlacementGeom(p), cands = [['a', worldToScreen(lw.ax, lw.ay)], ['b', worldToScreen(lw.bx, lw.by)]];
    if(SortRules.lineStepped(sl)){ var sw = SortRules.linePointWorld(g, sl.sx, sl.sy); cands.push(['s', worldToScreen(sw.x, sw.y)]); }
    cands.forEach(function(c){ var d = Math.hypot(mx - c[1].x, my - c[1].y); if(d < bestD || (best === 'pv' && d <= bestD)){ best = c[0]; bestD = d; } });
  }
  if(bestD > 20) return false;
  if(best !== 'pv'){ pushUndo(); pivotDrag = { id: p.id, pt: best }; return true; } // найближча точка — ту й тягнемо
  if(hasVariableFrames(tile)){ toast('Pivot кадрів — у редакторі кадрів'); return false; }
  pushUndo(); pivotDrag = { id: p.id }; return true;
}
// Перетяг точки A, B або S (крок розрізу): світова точка -> частка зображення (обернено до render(): поворот, віддзеркалення, skew), прилипає до пікселя
function sortLineMarkerMove(p, pt, w){
  var tile = project.tiles[p.tileId]; if(!tile || !tile.sortLine) return;
  var g = pvPlacementGeom(p), ox = w.x - g.pcx, oy = w.y - g.pcy, c = Math.cos(g.rot), s = Math.sin(g.rot);
  var rx = c * ox + s * oy, ry = -s * ox + c * oy;
  if(g.flipX) rx = -rx; if(g.flipY) ry = -ry;
  var lx = rx - g.skewX * ry, ly = ry;
  var iw = g.bw / (p.scaleX || 1), ih = g.bh / (p.scaleY || 1);
  if(!(iw > 0) || !(ih > 0) || !(g.bw > 0) || !(g.bh > 0)) return;
  var fx = Math.round((g.pvx + lx / g.bw) * iw) / iw, fy = Math.round((g.pvy + ly / g.bh) * ih) / ih;
  if(pt === 's'){ fx = Math.max(0, Math.min(1, fx)); fy = Math.max(0, Math.min(1, fy)); } // точка кроку S — лише в межах картинки
  if(tile.sortLine[pt + 'x'] === fx && tile.sortLine[pt + 'y'] === fy) return;
  tile.sortLine[pt + 'x'] = fx; tile.sortLine[pt + 'y'] = fy;
  placementsEpoch++;
}
// Зсув pivot тайла на (dpx, dpy) пікселів ЗОБРАЖЕННЯ. Точка привʼязки тайла зсувається на ті самі (dpx, dpy)
// (tile.ancDx/ancDy), тож картинка лишається на місці І нові розміщення стають так само, як старі.
// Розміщення зі scale/поворотом/віддзеркаленням/нахилом дозсуваються на різницю (точна компенсація).
function applyPivotShift(tileId, dpx, dpy){
  var tile = project.tiles[tileId]; if(!tile || !tile.img) return;
  var iw = tile.img.naturalWidth / (tile.animFrames > 1 ? tile.animFrames : 1), ih = tile.img.naturalHeight;
  var pv = tilePivot(tile);
  tile.pivotX = pv.x + dpx / iw; tile.pivotY = pv.y + dpy / ih;
  tile.ancDx = (tile.ancDx || 0) + dpx; tile.ancDy = (tile.ancDy || 0) + dpy;
  if(!tile.ancDx) delete tile.ancDx; if(!tile.ancDy) delete tile.ancDy;
  var moved = {};
  project.placements.forEach(function(q){
    if(q.tileId !== tileId) return;
    var dx = dpx * q.scaleX, dy = dpy * q.scaleY;                 // зсув у локальних координатах малюнка
    dx = dx + (q.skewX || 0) * dy;                                // skew, потім віддзеркалення, потім поворот — як у render()
    dx *= q.flipX ? -1 : 1; dy *= q.flipY ? -1 : 1;
    var rot = (q.rotation || 0) * Math.PI / 180, c = Math.cos(rot), s = Math.sin(rot);
    var vx = c * dx - s * dy - dpx, vy = s * dx + c * dy - dpy;   // мінус те, що вже дала привʼязка тайла
    if(Math.abs(vx) < 1e-6) vx = 0; if(Math.abs(vy) < 1e-6) vy = 0;
    q.x = Math.round(q.x + vx); q.y = Math.round(q.y + vy);
    moved[q.id] = { x: vx, y: vy };
  });
  project.placements.forEach(function(sp){                         // тіні їдуть за батьком — компенсуємо їхній зсув
    var mv = sp.shadowOf && moved[sp.shadowOf]; if(!mv) return;
    sp.sdx = (sp.sdx || 0) - mv.x; sp.sdy = (sp.sdy || 0) - mv.y;
  });
  placementsEpoch++;
}
function pivotMarkerMove(e, r){
  var p = pivotDrag && placementById(pivotDrag.id); if(!p) return;
  var tile = project.tiles[p.tileId]; if(!tile) return;
  if(pivotDrag.pt){ sortLineMarkerMove(p, pivotDrag.pt, screenToWorld(e.clientX - r.left, e.clientY - r.top)); return; }
  var w = screenToWorld(e.clientX - r.left, e.clientY - r.top), ga = gridAnchorOffset(tile);
  var ox = w.x - (p.x + ga.x), oy = w.y - (p.y + ga.y);
  var rot = (p.rotation || 0) * Math.PI / 180, c = Math.cos(rot), s = Math.sin(rot);
  var rx = c * ox + s * oy, ry = -s * ox + c * oy;                 // назад: поворот, віддзеркалення, skew
  rx *= p.flipX ? -1 : 1; ry *= p.flipY ? -1 : 1;
  var dx = rx - (p.skewX || 0) * ry, dy = ry;
  var dpx = Math.round(dx / (p.scaleX || 1)), dpy = Math.round(dy / (p.scaleY || 1));
  if(!dpx && !dpy) return;
  applyPivotShift(p.tileId, dpx, dpy);
}
function pivotMarkerEnd(){ pivotDrag = null; render(); saveActiveProject(); }

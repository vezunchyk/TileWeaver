/* js/floors.js — Поверхи (висота H) і маркер pivot = точка сортування (як у Unity).
   Звичайний скрипт: спільна глобальна область. Лише оголошення — безпечно завантажувати до решти.

   Модель: placement зберігає КООРДИНАТИ КЛІТИНКИ (x, y) + поверх floor. Малюється він піднятим на
   H*(floor-1) пікселів вгору. Тому стіна 2-го поверху над стіною 1-го має ті самі x, y, а виглядає вище.
   Лінія сортування = Y точки привʼязки (pivot) у координатах клітинки (див. js/sort.js).
   Підказка: H краще брати кратним висоті ромба клітинки (cellSize/2), тоді сітка збігається на всіх поверхах. */

var editFloor = 1;        // активний поверх (куди кладуться нові тайли)
var editRoof = false;     // активний «Дах» (поверх над найвищим)
var floorShow = 'all';    // 'all' | 'upto' (до активного) | 'only' (лише активний)
var w2sLift = 0;          // тимчасовий підйом для попереднього перегляду при малюванні (worldToScreen)
var pivotDrag = null;     // перетягування маркера pivot

function floorH(){ return (typeof project !== 'undefined' && project && project.floorH > 0) ? project.floorH : 64; }
function floorLift(p){ return SortRules.liftY(p.floor, floorH()); }
function editFloorLift(){ return SortRules.liftY(editFloor, floorH()); }
function maxFloorUsed(){
  var m = 1;
  project.placements.forEach(function(p){ if(!p.isRoof && p.floor > m) m = Math.min(15, Math.floor(p.floor)); });
  return m;
}
// Підйом, який діє на курсор: лише для інструментів, що КЛАДУТЬ тайли (Ставити, Клон)
function placeLift(){ return (tool === 'place' || tool === 'clone') ? editFloorLift() : 0; }
function screenToPlace(x, y){ var w = screenToWorld(x, y); w.y += placeLift(); return w; }
// Нові тайли отримують активний поверх (дах — з прапорцем isRoof)
function stampFloor(np){ np.floor = editFloor; if(editRoof) np.isRoof = true; else delete np.isRoof; return np; }
function stampFloorFrom(n0){ for(var i = n0; i < project.placements.length; i++) stampFloor(project.placements[i]); }
// Режим показу поверхів у редакторі: Усі / До активного (нижчі 25%, вищі сховані) / Лише активний
function floorShowAlpha(p){
  if(floorShow === 'all') return 1;
  var f = p.isRoof ? 1000 : Math.max(1, Math.floor(p.floor || 1));
  var a = editRoof ? 1000 : editFloor;
  if(f === a) return 1;
  if(floorShow === 'only') return 0;
  return f < a ? 0.25 : 0;
}

function setEditFloor(n, roof){
  editRoof = !!roof;
  editFloor = roof ? Math.min(15, maxFloorUsed() + 1) : Math.max(1, Math.min(15, n));
  collisionFloor = editFloor;                       // нові колізії теж на цьому поверсі
  if(typeof buildFloorBar === 'function') buildFloorBar();
  if(typeof buildModeBar === 'function') buildModeBar();
  render();
}
function cycleFloorShow(){ floorShow = floorShow === 'all' ? 'upto' : (floorShow === 'upto' ? 'only' : 'all'); buildFloorBar(); render(); }
function askFloorH(){
  var v = parseInt(prompt('Висота поверху H (px). Краще кратна висоті ромба клітинки:', floorH()), 10);
  if(isNaN(v) || v < 1) return;
  pushUndo(); project.floorH = v; render(); saveActiveProject(); buildFloorBar();
}

function buildFloorBar(){
  var bar = document.getElementById('floorBar');
  if(!bar){
    bar = document.createElement('div'); bar.id = 'floorBar';
    bar.style.cssText = 'position:absolute; right:6px; top:6px; z-index:15; display:flex; gap:3px; align-items:center; background:rgba(20,18,12,0.85); padding:3px; border:1px solid #4a4332; border-radius:6px; font-size:12px;';
    if(getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    wrap.appendChild(bar);
  }
  bar.innerHTML = '';
  function btn(label, active, title, fn){
    var b = document.createElement('button'); b.textContent = label; b.title = title || '';
    b.style.cssText = 'min-width:28px; height:28px; padding:0 6px; border-radius:4px; border:1px solid #5a5238; font-size:12px; color:' + (active ? '#111' : '#e8d9a8') + '; background:' + (active ? '#c9a227' : '#2b2718') + ';';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); fn(); });
    bar.appendChild(b); return b;
  }
  var top = Math.max(2, maxFloorUsed(), editRoof ? 1 : editFloor);
  for(var n = 1; n <= top; n++) (function(n){ btn(String(n), !editRoof && editFloor === n, 'Поверх ' + n, function(){ setEditFloor(n, false); }); })(n);
  btn('+', false, 'Новий поверх', function(){ setEditFloor(Math.min(15, Math.max(maxFloorUsed(), editFloor) + 1), false); });
  btn('Дах', editRoof, 'Дах (над найвищим поверхом)', function(){ setEditFloor(0, true); });
  btn(floorShow === 'all' ? '👁 Усі' : (floorShow === 'upto' ? '👁 До акт.' : '👁 Лише'), floorShow !== 'all', 'Показ поверхів: усі / до активного / лише активний', cycleFloorShow);
  btn('H' + floorH(), false, 'Висота поверху в пікселях', askFloorH);
}

// ---------- Маркер pivot (він же точка сортування) ----------
function pivotMarkerScreen(p){
  var tile = project.tiles[p.tileId], ga = gridAnchorOffset(tile);
  return worldToScreen(p.x + ga.x, p.y + ga.y - floorLift(p));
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
}
function pivotMarkerDown(e, r){
  if(!selected || selected.type !== 'placement') return false;
  var p = placementById(selected.id); if(!p || p.locked) return false;
  var tile = project.tiles[p.tileId]; if(!tile) return false;
  var m = pivotMarkerScreen(p);
  if(Math.hypot(e.clientX - r.left - m.x, e.clientY - r.top - m.y) > 20) return false;
  if(hasVariableFrames(tile)){ toast('Pivot кадрів — у редакторі кадрів'); return false; }
  pushUndo(); pivotDrag = { id: p.id }; return true;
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
  var w = screenToWorld(e.clientX - r.left, e.clientY - r.top), ga = gridAnchorOffset(tile);
  var ox = w.x - (p.x + ga.x), oy = w.y - (p.y + ga.y - floorLift(p));
  var rot = (p.rotation || 0) * Math.PI / 180, c = Math.cos(rot), s = Math.sin(rot);
  var rx = c * ox + s * oy, ry = -s * ox + c * oy;                 // назад: поворот, віддзеркалення, skew
  rx *= p.flipX ? -1 : 1; ry *= p.flipY ? -1 : 1;
  var dx = rx - (p.skewX || 0) * ry, dy = ry;
  var dpx = Math.round(dx / (p.scaleX || 1)), dpy = Math.round(dy / (p.scaleY || 1));
  if(!dpx && !dpy) return;
  applyPivotShift(p.tileId, dpx, dpy);
}
function pivotMarkerEnd(){ pivotDrag = null; render(); saveActiveProject(); }

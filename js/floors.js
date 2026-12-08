/* js/floors.js — Поверхи (висота H) у групі-будинку і маркер pivot = точка сортування (як у Unity).
   Звичайний скрипт: спільна глобальна область. Лише оголошення — безпечно завантажувати до решти.

   Поверх мають ЛИШЕ тайли з групою. Тайл без групи поверху не має: він сортується за тегом і y (js/sort.js).
   Тайл групи зберігає КООРДИНАТИ КЛІТИНКИ (x, y) + floor і малюється піднятим на H*(floor-1) px вгору.
   Тому стіна 2-го поверху над стіною 1-го має ті самі x, y, а виглядає вище.
   «Активна група» — як активний шар: нові тайли отримують її та активний поверх.
   Підказка: H краще брати кратним висоті ромба клітинки (cellSize/2), тоді сітка збігається на всіх поверхах. */

var activeGroup = null;   // активна група (будинок), або null = «Без групи»
var editFloor = 1;        // активний поверх (куди кладуться нові тайли)
var editRoof = false;     // активний «Дах» (поверх над найвищим)
var floorShow = 'all';    // 'all' | 'upto' (до активного) | 'only' (лише активний)
var w2sLift = 0;          // тимчасовий підйом для попереднього перегляду при малюванні (worldToScreen)
var pivotDrag = null;     // перетягування маркера pivot

function floorH(){ return (typeof project !== 'undefined' && project && project.floorH > 0) ? project.floorH : 64; }
function floorLift(p){ return p.group ? SortRules.liftY(p.floor, floorH()) : 0; }
function editFloorLift(){ return activeGroup ? SortRules.liftY(editFloor, floorH()) : 0; }
function maxFloorUsed(){
  var m = 1;
  project.placements.forEach(function(p){ if(activeGroup && p.group === activeGroup && !p.isRoof && p.floor > m) m = Math.min(15, Math.floor(p.floor)); });
  return m;
}
// Підйом, який діє на курсор: лише для інструментів, що КЛАДУТЬ тайли (Ставити, Клон)
function placeLift(){
  if(tool === 'place' || tool === 'clone') return editFloorLift();
  // Колізії лежать у координатах клітинки (площина землі); поверх N малюється й редагується піднятим на H*(N-1).
  // Режими «з текстури» беруть форму з намальованого тайла, тож там курсор не піднімаємо.
  if(tool === 'collision') return (collisionMode === 'texture' || collisionMode === 'feet') ? 0 : SortRules.liftY(collisionFloor, floorH());
  return 0;
}
function collLift(s){ return SortRules.liftY(s.onFloor, floorH()); }
// Рамка колізії там, де вона НАМАЛЬОВАНА (піднята на свій поверх) — для ручок зміни розміру
function collisionBBoxDrawn(s){ var b = collisionBBox(s), l = collLift(s); return { x0:b.x0, y0:b.y0 - l, x1:b.x1, y1:b.y1 - l }; }
function screenToPlace(x, y){ var w = screenToWorld(x, y); w.y += placeLift(); return w; }
// Нові тайли активної групи отримують групу й активний поверх (дах — з прапорцем isRoof).
// Без активної групи тайл лишається без групи й без поверху; при копіюванні (src) він бере групу/поверх джерела.
function stampFloor(np, src){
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
  activeGroup = g || null; editFloor = 1; editRoof = false; collisionFloor = 1;
  if(typeof buildFloorBar === 'function') buildFloorBar();
  if(typeof buildModeBar === 'function') buildModeBar();
  render();
}
function setEditFloor(n, roof){
  if(!activeGroup){ toast('Спершу обери групу (будинок) у панелі поверхів'); return; }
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
  var chip = btn(activeGroup ? '🏠 ' + (activeGroup.length > 14 ? activeGroup.slice(0, 13) + '…' : activeGroup) : 'Без групи ▾', !!activeGroup, 'Активна група (будинок): нові тайли отримають її та активний поверх', function(){ showGroupMenu(); });
  chip.style.maxWidth = '130px'; chip.style.overflow = 'hidden'; chip.style.whiteSpace = 'nowrap';
  var off = !activeGroup;
  var top = Math.max(2, maxFloorUsed(), editRoof ? 1 : editFloor);
  for(var n = 1; n <= top; n++) (function(n){ btn(String(n), !off && !editRoof && editFloor === n, off ? 'Спершу обери групу' : 'Поверх ' + n, function(){ setEditFloor(n, false); }, off); })(n);
  btn('+', false, off ? 'Спершу обери групу' : 'Новий поверх', function(){ setEditFloor(Math.min(15, Math.max(maxFloorUsed(), editFloor) + 1), false); }, off);
  btn('Дах', !off && editRoof, off ? 'Спершу обери групу' : 'Дах (над найвищим поверхом)', function(){ setEditFloor(0, true); }, off);
  btn(floorShow === 'all' ? '👁 Усі' : (floorShow === 'upto' ? '👁 До акт.' : '👁 Лише'), floorShow !== 'all', 'Показ поверхів активної групи: усі / до активного / лише активний', cycleFloorShow);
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

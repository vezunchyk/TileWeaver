/* js/hill.js — ПРОБА: пензель пагорбів. Тайлсет = комірки за тим, КУДИ дивиться схил на екрані.
   Один прохід = один ряд тайлів на вибраній висоті. */
var TW_HILL_SLOTS = [
  ['cN','Кут задній'], ['NW','Схил вгору-вліво'], ['NE','Схил вгору-вправо'],
  ['cW','Кут лівий'], ['SW','Схил вниз-вліво'], ['SE','Схил вниз-вправо'],
  ['cE','Кут правий'], ['cS','Кут передній'], ['iN','Западина задня'],
  ['iW','Западина ліва'], ['iE','Западина права'], ['iS','Западина передня']];
var TW_HILL_GRID = [['','cN',''],['NW','','NE'],['cW','','cE'],['SW','','SE'],['','cS',''],['','iN',''],['iW','','iE'],['','iS','']];
var twHill = { pts:[], ids:[], missing:[], flip:false, closed:false, setId:null, edit:false, last:null };
function twHillSets(){ return project.hillSets || (project.hillSets = []); }
function twHillSet(){ var s = twHillSets(); return s.find(function(x){ return x.id === twHill.setId; }) || s[0] || null; }
// 4-зв'язна лінія по клітинках
function twHillLine(a, b){
  var out = [], c = a.c, r = a.r, dc = b.c - a.c, dr = b.r - a.r, nc = Math.abs(dc), nr = Math.abs(dr), ic = 0, ir = 0;
  while(ic < nc || ir < nr){
    if(ir >= nr || (ic < nc && (ic + 0.5) / nc <= (ir + 0.5) / nr)){ c += Math.sign(dc); ic++; } else { r += Math.sign(dr); ir++; }
    out.push({ c:c, r:r });
  }
  return out;
}
function twHillPath(){
  var pts = twHill.pts; if(!pts.length) return [];
  var path = [pts[0]];
  for(var i = 1; i < pts.length; i++) path = path.concat(twHillLine(pts[i-1], pts[i]));
  if(twHill.closed){ path = path.concat(twHillLine(pts[pts.length-1], pts[0])); path.pop(); }
  return path;
}
function twHillDir(v){ // напрям у клітинках -> назва напряму на екрані
  var a = cellToWorld(0,0), b = cellToWorld(v.c, v.r), x = b.x - a.x, y = b.y - a.y;
  if(Math.abs(x) < 1) return y > 0 ? 'S' : 'N';
  if(Math.abs(y) < 1) return x > 0 ? 'E' : 'W';
  return (y > 0 ? 'S' : 'N') + (x > 0 ? 'E' : 'W');
}
// Для кожної клітинки: ключ комірки та зсув униз по схилу
function twHillCells(){
  var path = twHillPath(), n = path.length;
  if(n < 2) return path.map(function(p){ return { c:p.c, r:p.r, key:null, off:{c:0,r:0} }; });
  var side = 1;
  if(twHill.closed){
    var area = 0; for(var i = 0; i < n; i++){ var p = path[i], q = path[(i+1)%n]; area += p.c*q.r - q.c*p.r; }
    side = area >= 0 ? 1 : -1; // замкнений контур: низ назовні
  } else if(twHill.force) side = twHill.force; // «Наступний ряд»: той самий бік, що в попередньому
  else {
    // Незамкнена лінія: бік не залежить від того, з якого кінця її малювали.
    // Беремо той, де в тайлсеті менше порожніх комірок; якщо однаково — схил до глядача.
    var a1 = twHillScore(path, 1), a2 = twHillScore(path, -1);
    side = (a1.miss - a2.miss || a2.y - a1.y || a2.x - a1.x) <= 0 ? 1 : -1;
  }
  if(twHill.flip) side = -side;
  twHill.side = side;
  return twHillClassify(path, side);
}
function twHillScore(path, side){
  var set = twHillSet(), res = { miss:0, x:0, y:0 }, a = cellToWorld(0,0);
  twHillClassify(path, side).forEach(function(c){
    var b = cellToWorld(c.off.c, c.off.r); res.x += b.x - a.x; res.y += b.y - a.y;
    if(!(set && (set.slots[c.key] || []).some(function(id){ return project.tiles[id]; }))) res.miss++;
  });
  return res;
}
function twHillClassify(path, side){
  var n = path.length;
  function normal(d){ return { c: side*d.r || 0, r: -side*d.c || 0 }; }
  function step(a, b){ return { c:b.c - a.c, r:b.r - a.r }; }
  return path.map(function(p, i){
    var prev = i > 0 ? path[i-1] : (twHill.closed ? path[n-1] : null), next = i < n-1 ? path[i+1] : (twHill.closed ? path[0] : null);
    var d1 = prev ? step(prev, p) : step(p, next), d2 = next ? step(p, next) : d1;
    var n1 = normal(d1), n2 = normal(d2), key, off, turn = d1.c*d2.c + d1.r*d2.r === 0;
    if(!turn){ off = n1; key = twHillDir(n1); }
    else { off = { c:n1.c + n2.c, r:n1.r + n2.r }; key = (d2.c === -n1.c && d2.r === -n1.r ? 'c' : 'i') + twHillDir(off); }
    return { c:p.c, r:p.r, key:key, off:off, turn:turn, end: !twHill.closed && (i === 0 || i === n-1) };
  });
}
function twHillRemovePending(){
  if(!twHill.ids.length) return;
  var drop = {}; twHill.ids.forEach(function(id){ drop[id] = 1; });
  project.placements = project.placements.filter(function(p){ return !drop[p.id]; }); twHill.ids = [];
}
function twHillRebuild(){
  twHillRemovePending(); twHill.missing = [];
  var set = twHillSet(), used = {}, count = {};
  twHillCells().forEach(function(cl){
    var at = cl.c + ':' + cl.r; if(used[at]) return; used[at] = 1;
    var list = (set && cl.key && set.slots[cl.key] || []).filter(function(id){ return project.tiles[id]; });
    if(!list.length){ twHill.missing.push(cl); return; }
    var k = count[cl.key] = (count[cl.key] || 0) + 1, w = cellToWorld(cl.c, cl.r);
    var np = { id:'p' + (placeIdCounter++), tileId:list[(k-1) % list.length], x:px(w.x), y:px(w.y), z:newPlacementZ(project.activeLayerId), layerId:project.activeLayerId, scaleX:1, scaleY:1, flipX:false };
    stampFloor(np); project.placements.push(np); twHill.ids.push(np.id);
  });
  placementsEpoch++; minimapDirty = true; render(); buildHillPanel();
  // Пояснюємо, чому на карті нічого не з'явилось
  if(twHill.pts.length === 1) toast('Перша точка є. Тапни другу');
  else if(twHill.missing.length){
    var names = {};
    twHill.missing.forEach(function(m){ var s = TW_HILL_SLOTS.find(function(x){ return x[0] === m.key; }); if(s) names[s[1]] = 1; });
    toast('Нема тайла в комірках: ' + Object.keys(names).join(', '));
  }
}
function twHillTap(w){
  if(!twHillSet()){ toast('Спершу створи тайлсет (+)'); return; }
  if(getLayer(project.activeLayerId).locked){ toast(t('toastLayerLocked')); return; }
  var g = worldToCell(w.x, w.y), c = { c:Math.round(g.c), r:Math.round(g.r) }, pts = twHill.pts;
  if(pts.length > 2 && c.c === pts[0].c && c.r === pts[0].r) twHill.closed = true;
  else { if(twHill.closed) return; if(!pts.length) pushUndo(); pts.push(c); }
  twHillRebuild();
}
function twHillReset(){ twHill.pts = []; twHill.ids = []; twHill.missing = []; twHill.closed = false; twHill.flip = false; twHill.force = 0; }
function twHillCommit(){
  if(!twHill.pts.length) return;
  if(twHill.ids.length){ twHill.last = { pts:twHill.pts.slice(), closed:twHill.closed, side:twHill.side }; }
  twHillReset(); saveActiveProject(); render(); buildHillPanel();
}
function twHillCancel(){ twHillRemovePending(); twHillReset(); placementsEpoch++; minimapDirty = true; render(); buildHillPanel(); }
function twHillBack(){
  if(twHill.closed) twHill.closed = false; else twHill.pts.pop();
  twHillRebuild();
}
function twHillNextRow(){
  if(twHill.pts.length) twHillCommit();
  var L = twHill.last; if(!L){ toast('Спершу постав перший ряд'); return; }
  twHill.pts = L.pts.slice(); twHill.closed = L.closed; twHill.flip = false; twHill.force = L.side;
  var v = twHillCells().filter(function(c){ return c.turn || c.end; }).map(function(c){ return { c:c.c + c.off.c, r:c.r + c.off.r }; });
  if(!v.length){ twHillReset(); return; }
  pushUndo(); twHill.pts = v; twHillRebuild();
}
function twHillNewSet(){
  var cur = twHillSet();
  var g = prompt('Група (напр. Земляний пагорб):', cur ? cur.group : 'Пагорб'); if(!g) return;
  var n = prompt('Назва тайлсета (Край, Спуск 1, …):', cur ? 'Спуск 1' : 'Край'); if(!n) return;
  var s = { id:'hs' + Date.now(), group:g, name:n, slots:{} };
  twHillSets().push(s); twHill.setId = s.id; saveActiveProject(); buildHillPanel();
}
function twHillDeleteSet(){
  var s = twHillSet(); if(!s || !confirm('Видалити тайлсет «' + s.group + ' / ' + s.name + '»? Тайли на карті залишаться.')) return;
  project.hillSets = twHillSets().filter(function(x){ return x !== s; }); twHill.setId = null; saveActiveProject(); twHillRebuild();
}
function twHillBtn(parent, label, fn, on, title){
  var b = document.createElement('button'); b.textContent = label; if(title) b.title = title;
  b.style.cssText = 'flex:none; min-width:34px; height:34px; padding:0 6px; border-radius:5px; border:1px solid #5a5238; font-size:14px; color:' + (on ? '#111' : '#e8d9a8') + '; background:' + (on ? '#c9a227' : '#2b2718') + ';';
  b.addEventListener('click', function(ev){ ev.stopPropagation(); fn(); }); parent.appendChild(b); return b;
}
function twHillSelect(parent){
  var set = twHillSet(), sel = document.createElement('select');
  sel.style.cssText = 'flex:1; min-width:0; height:34px; background:#2b2718; color:#e8d9a8; border:1px solid #5a5238; border-radius:5px;';
  twHillSets().forEach(function(s){ var o = document.createElement('option'); o.value = s.id; o.textContent = s.group + ' / ' + s.name; o.selected = s === set; sel.appendChild(o); });
  sel.addEventListener('change', function(){ twHill.setId = sel.value; twHillRebuild(); });
  parent.appendChild(sel);
}
// Малювання: вузька смужка в два рядки, карта лишається видимою.
function buildHillPanel(){
  var el = document.getElementById('hillPanel');
  if(!el){ el = document.createElement('div'); el.id = 'hillPanel'; wrap.appendChild(el); }
  if(tool !== 'hill' || (typeof pvs !== 'undefined' && pvs.on)){ el.style.display = 'none'; twHill.edit = false; buildHillEditor(); return; }
  el.style.cssText = 'position:absolute; left:4px; right:4px; bottom:4px; z-index:16; background:rgba(20,18,12,0.9); border:1px solid #c9a227; border-radius:8px; padding:4px; display:flex; flex-direction:column; gap:4px;';
  el.innerHTML = '';
  function row(){ var d = document.createElement('div'); d.style.cssText = 'display:flex; gap:4px; justify-content:center;'; el.appendChild(d); return d; }
  var top = row(); twHillSelect(top);
  twHillBtn(top, '⚙', function(){ twHill.edit = true; buildHillEditor(); }, false, 'Тайлсети');
  var a = row();
  twHillBtn(a, '↶', twHillBack, false, 'Прибрати точку'); twHillBtn(a, '⇄', function(){ twHill.flip = !twHill.flip; twHillRebuild(); }, twHill.flip, 'Інший бік');
  twHillBtn(a, '✓', twHillCommit, false, 'Поставити'); twHillBtn(a, '✕', twHillCancel, false, 'Скасувати'); twHillBtn(a, '⤵', twHillNextRow, false, 'Наступний ряд');
  buildHillEditor();
}
// Окреме вікно: створення груп і тайлсетів. Тайли вибираються тут же.
function buildHillEditor(){
  var box = document.getElementById('hillEditor');
  if(!box){ box = document.createElement('div'); box.id = 'hillEditor'; document.body.appendChild(box); }
  if(!twHill.edit){ box.style.display = 'none'; return; }
  var oldScroll = box.firstChild ? box.firstChild.scrollTop : 0, oldPick = box.querySelector('.hpick'), pickScroll = oldPick ? oldPick.scrollTop : 0;
  box.style.cssText = 'position:fixed; inset:0; z-index:200; background:#17150f; color:#e8d9a8; display:flex; flex-direction:column; font-size:12px; padding:6px; gap:6px;';
  box.innerHTML = '';
  var body = document.createElement('div'); body.style.cssText = 'flex:1; overflow:auto;'; box.appendChild(body);
  var head = document.createElement('div'); head.style.cssText = 'display:flex; gap:4px; margin-bottom:6px;'; body.appendChild(head);
  twHillSelect(head);
  twHillBtn(head, '+', twHillNewSet, false, 'Новий тайлсет'); twHillBtn(head, '🗑', twHillDeleteSet, false, 'Видалити');
  twHillBtn(head, '✕', function(){ twHill.edit = false; buildHillEditor(); }, false, 'Закрити');
  var set = twHillSet();
  if(!set){ var none = document.createElement('div'); none.textContent = 'Тисни +, щоб створити тайлсет.'; body.appendChild(none); return; }
  TW_HILL_GRID.forEach(function(line, li){
    if(li === 5){ var h = document.createElement('div'); h.textContent = 'Западини'; h.style.textAlign = 'center'; body.appendChild(h); }
    var d = document.createElement('div'); d.style.cssText = 'display:grid; grid-template-columns:1fr 1fr 1fr; gap:3px; margin:2px 0;'; body.appendChild(d);
    line.forEach(function(key){
      var cell = document.createElement('div'); d.appendChild(cell); if(!key) return;
      var label = TW_HILL_SLOTS.find(function(s){ return s[0] === key; })[1], list = set.slots[key] || [];
      cell.style.cssText = 'border:2px solid ' + (twHill.slot === key ? '#c9a227' : '#5a5238') + '; border-radius:5px; padding:2px; text-align:center; font-size:10px; min-height:44px;';
      var name = document.createElement('div'); name.textContent = label; cell.appendChild(name);
      list.forEach(function(id){ if(!project.tiles[id]) return; var im = document.createElement('img'); im.src = project.tiles[id].dataURL; im.style.cssText = 'max-width:36px; max-height:32px; image-rendering:pixelated;'; cell.appendChild(im); });
      cell.addEventListener('click', function(){ twHill.slot = key; buildHillEditor(); });
      if(list.length && twHill.slot === key) twHillBtn(cell, 'очистити', function(){ delete set.slots[key]; saveActiveProject(); twHillRebuild(); });
    });
  });
  if(!twHill.slot){ var tip = document.createElement('div'); tip.textContent = 'Тапни комірку, щоб вибрати для неї тайл.'; box.appendChild(tip); body.scrollTop = oldScroll; return; }
  var folder = document.createElement('select');
  folder.style.cssText = 'height:34px; background:#2b2718; color:#e8d9a8; border:1px solid #5a5238; border-radius:5px;';
  [{ id:'', name:'Усі тайли' }].concat((project.tileFolders || []).map(function(f){ return { id:f.id, name:folderPathLabel(f.id) }; })).forEach(function(f){
    var o = document.createElement('option'); o.value = f.id; o.textContent = f.name; o.selected = f.id === (twHill.folder || ''); folder.appendChild(o); });
  folder.addEventListener('change', function(){ twHill.folder = folder.value; buildHillEditor(); });
  box.appendChild(folder);
  var pick = document.createElement('div'); pick.className = 'hpick'; pick.style.cssText = 'height:28%; flex:none; overflow:auto; display:flex; flex-wrap:wrap; gap:4px; align-content:flex-start;'; box.appendChild(pick);
  Object.keys(project.tiles).forEach(function(id){
    var tl = project.tiles[id]; if(tl.autoShadow || tl.derived || (twHill.folder && tl.folderId !== twHill.folder)) return;
    var b = twHillBtn(pick, '', function(){ set.slots[twHill.slot] = (set.slots[twHill.slot] || []).concat([id]); saveActiveProject(); twHillRebuild(); });
    b.style.width = b.style.height = '52px'; b.style.background = '#2b2718 url(' + tl.dataURL + ') center/contain no-repeat'; b.style.imageRendering = 'pixelated';
  });
  body.scrollTop = oldScroll; pick.scrollTop = pickScroll;
}
function twHillStart(){ tool = 'hill'; selected = null; updateToolButtons(); buildModeBar(); buildFloorBar(); render(); buildHillPanel(); }
function twHillOverlay(){
  if(tool !== 'hill'){
    if(twHill.pts.length) { twHill.last = null; twHillReset(); saveActiveProject(); }
    var el = document.getElementById('hillPanel'); if(el) el.style.display = 'none'; if(twHill.edit){ twHill.edit = false; buildHillEditor(); } return;
  }
  function diamond(c, r, color){
    ctx.beginPath();
    [[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5]].forEach(function(d, i){ var w = cellToWorld(c + d[0], r + d[1]), s = worldToScreen(w.x, w.y - activeHeight * TW_HSTEP); if(i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
    ctx.closePath(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.save(); ctx.setLineDash([]);
  twHill.missing.forEach(function(m){ diamond(m.c, m.r, '#ff4a3a'); });
  twHill.pts.forEach(function(p, i){ diamond(p.c, p.r, i ? '#ffe066' : '#7CFC00'); });
  ctx.restore();
}

/* js/fill.js — ПРОБА: заливка шару тайлом. У проєкті лежить один запис layer.fill = {tiles:[id], w, h};
   на екран іде один повторюваний патерн, окремих розміщень немає. */
var TW_FILL_K = 8, twFillCache = {};
function twFillPattern(fill){
  var ids = fill.tiles.filter(function(id){ var t = project.tiles[id]; return t && t.img && t.img.complete && t.img.naturalWidth; });
  if(!ids.length) return null;
  var o = cellToWorld(0,0), a = cellToWorld(1,0), b = cellToWorld(0,1);
  var ax = a.x - o.x, ay = a.y - o.y, bx = b.x - o.x, by = b.y - o.y, W, H;
  if(Math.abs(ax + bx) < 0.01 && Math.abs(ay - by) < 0.01){ W = TW_FILL_K * 2 * Math.abs(ax); H = TW_FILL_K * 2 * Math.abs(ay); }
  else if(Math.abs(ay) < 0.01 && Math.abs(bx) < 0.01){ W = TW_FILL_K * Math.abs(ax); H = TW_FILL_K * Math.abs(by); }
  else return null; // несиметрична сітка: заливка поки не підтримується
  var key = ids.map(function(id){ var t = project.tiles[id], p = tilePivot(t), g = gridAnchorOffset(t); return [id, p.x, p.y, g.x, g.y, t.dataURL.length].join(','); }).join('|') + '|' + [W, H, o.x, o.y].join(',');
  var hit = twFillCache[key]; if(hit) return hit;
  var cv = document.createElement('canvas'); cv.width = Math.round(W); cv.height = Math.round(H);
  var g2 = cv.getContext('2d'); g2.imageSmoothingEnabled = false;
  var cells = [];
  for(var c = -3*TW_FILL_K; c <= 3*TW_FILL_K; c++) for(var r = -3*TW_FILL_K; r <= 3*TW_FILL_K; r++){
    var w = cellToWorld(c, r), x = w.x - o.x, y = w.y - o.y;
    if(x < -W/2 || x >= W*1.5 || y < -H/2 || y >= H*1.5) continue;
    // варіант залежить лише від місця всередині блоку, тому стики блоків не видно
    var mx = Math.round((((x % W) + W) % W) * 4), my = Math.round((((y % H) + H) % H) * 4);
    var n = Math.sin(mx * 12.9898 + my * 78.233) * 43758.5453;
    cells.push({ x:x, y:y, id:ids[Math.floor((n - Math.floor(n)) * ids.length)] });
  }
  cells.sort(function(p, q){ return (p.y - q.y) || (p.x - q.x); });
  cells.forEach(function(cl){
    var t = project.tiles[cl.id], pv = tilePivot(t), ga = gridAnchorOffset(t);
    var iw = t.img.naturalWidth / (t.animFrames > 1 ? t.animFrames : 1), ih = t.img.naturalHeight;
    g2.drawImage(t.img, 0, 0, iw, ih, Math.round(cl.x + ga.x - iw*pv.x), Math.round(cl.y + ga.y - ih*pv.y), iw, ih);
  });
  twFillCache = {}; // тримаємо лише останній набір на шар — пам'ять не росте при змінах
  return (twFillCache[key] = { canvas:cv, ox:o.x, oy:o.y });
}
function twDrawFills(c, x0, y0){
  var ls = project.layers.filter(function(l){ return l.visible && l.fill && l.fill.tiles && l.fill.tiles.length; });
  ls.sort(function(a, b){ return SortRules.layerLevel(a) - SortRules.layerLevel(b); });
  ls.forEach(function(l){
    var f = l.fill, pt = twFillPattern(f); if(!pt) return;
    var c0 = -Math.floor(f.w/2) - 0.5, r0 = -Math.floor(f.h/2) - 0.5;
    var pts = [[c0, r0], [c0 + f.w, r0], [c0 + f.w, r0 + f.h], [c0, r0 + f.h]].map(function(p){ return cellToWorld(p[0], p[1]); });
    c.save(); c.imageSmoothingEnabled = false;
    c.translate(pt.ox - x0, pt.oy - y0);
    c.beginPath(); pts.forEach(function(p, i){ if(i) c.lineTo(p.x - pt.ox, p.y - pt.oy); else c.moveTo(p.x - pt.ox, p.y - pt.oy); }); c.closePath();
    c.fillStyle = c.createPattern(pt.canvas, 'repeat'); c.fill();
    c.restore();
  });
}
function twOpenFillDialog(lyr){
  var box = document.createElement('div');
  box.style.cssText = 'position:fixed; inset:0; z-index:200; background:#17150f; color:#e8d9a8; display:flex; flex-direction:column; gap:6px; padding:8px; font-size:13px;';
  document.body.appendChild(box);
  var cur = lyr.fill || {}, tiles = (cur.tiles || []).slice(), size = cur.w ? cur.w + 'x' + cur.h : '200x200', folder = '';
  var css = 'min-height:36px; background:#2b2718; color:#e8d9a8; border:1px solid #5a5238; border-radius:5px; padding:0 10px;';
  function el(tag, parent, text){ var e = document.createElement(tag); if(text) e.textContent = text; parent.appendChild(e); return e; }
  function draw(){
    var old = box.querySelector('.fpick'), scroll = old ? old.scrollTop : 0;
    box.innerHTML = '';
    el('div', box, 'Заливка шару «' + lyr.name + '»');
    el('div', box, 'Розмір у клітинках (ширина x довжина):');
    var inp = el('input', box); inp.value = size; inp.style.cssText = css; inp.addEventListener('input', function(){ size = inp.value; });
    el('div', box, 'Тайли заливки (тап — прибрати). Кілька чергуються впереміш:');
    var chosen = el('div', box); chosen.style.cssText = 'display:flex; flex-wrap:wrap; gap:4px; min-height:52px;';
    function thumb(parent, id, fn){
      var t = project.tiles[id]; if(!t) return;
      var b = el('button', parent); b.style.cssText = css + 'width:52px; height:52px; background:#2b2718 url(' + t.dataURL + ') center/contain no-repeat; image-rendering:pixelated;';
      b.addEventListener('click', function(){ fn(); draw(); });
    }
    tiles.forEach(function(id, i){ thumb(chosen, id, function(){ tiles.splice(i, 1); }); });
    var sel = el('select', box); sel.style.cssText = css;
    [{ id:'', name:'Усі тайли' }].concat((project.tileFolders || []).map(function(f){ return { id:f.id, name:folderPathLabel(f.id) }; })).forEach(function(f){
      var o = el('option', sel, f.name); o.value = f.id; o.selected = f.id === folder; });
    sel.addEventListener('change', function(){ folder = sel.value; draw(); });
    var pick = el('div', box); pick.className = 'fpick'; pick.style.cssText = 'flex:1; overflow:auto; display:flex; flex-wrap:wrap; gap:4px; align-content:flex-start;';
    Object.keys(project.tiles).forEach(function(id){ var tl = project.tiles[id]; if(tl.autoShadow || tl.derived || (folder && tl.folderId !== folder)) return; thumb(pick, id, function(){ if(tiles.indexOf(id) < 0) tiles.push(id); }); });
    var acts = el('div', box); acts.style.cssText = 'display:flex; gap:6px;';
    function act(label, fn){ var b = el('button', acts, label); b.style.cssText = css + 'flex:1;'; b.addEventListener('click', fn); }
    act('✓ Залити', function(){
      var m = size.match(/^\s*(\d+)\D+(\d+)\s*$/);
      if(!m || !+m[1] || !+m[2]){ toast('Напиши розмір так: 2000x1000'); return; }
      if(!tiles.length){ toast('Вибери хоча б один тайл'); return; }
      pushUndo(); lyr.fill = { tiles:tiles, w:Math.min(+m[1], 5000), h:Math.min(+m[2], 5000) }; done();
    });
    act('Прибрати заливку', function(){ if(lyr.fill){ pushUndo(); delete lyr.fill; } done(); });
    act('Закрити', function(){ box.remove(); });
    pick.scrollTop = scroll;
  }
  function done(){ box.remove(); saveActiveProject(); render(); }
  draw();
}

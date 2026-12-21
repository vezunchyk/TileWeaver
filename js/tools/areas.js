/* js/tools/areas.js — Інструмент «Область»: іменовані зони на карті (аномалії, території, тригерні місця для гри).
   Область НЕ колізія: крізь неї проходять. Дані: project.areas = [{ id:'a1', name, shape:'rect'|'circle'|'poly', ...геометрія }]
   (геометрія в тому самому форматі, що й колізії: rect x0,y0,x1,y1 | circle x,y,r | poly pts[{x,y}]).
   Звичайний скрипт: спільна глобальна область з рештою файлів. Лише оголошення функцій — безпечно завантажувати до решти коду.
   Стан (areaMode, areaDraft, areaSelId, areaDrag, showAreas, areaIdCounter, toolArea) оголошено в js/state.js. */

  // ---------- геометрія ----------
  function areaContains(s, wx, wy){
    if(s.shape==='circle') return Math.hypot(wx-s.x, wy-s.y) <= s.r;
    if(s.shape==='poly') return pointInPoly(wx, wy, s.pts);
    return wx>=s.x0 && wx<=s.x1 && wy>=s.y0 && wy<=s.y1;
  }
  function areaById(id){
    for(var i=0;i<project.areas.length;i++) if(project.areas[i].id===id) return project.areas[i];
    return null;
  }
  function areaCenter(s){
    var b = collisionBBox(s);
    return { x:(b.x0+b.x1)/2, y:(b.y0+b.y1)/2 };
  }
  // Під пальцем може бути кілька областей (мала всередині великої) — обираємо найменшу за площею bbox.
  function hitTestArea(wx, wy){
    if(!showAreas) return null; // приховані області (кнопка «Область») недосяжні для інструментів
    var best = null, bestA = Infinity;
    for(var i=0;i<project.areas.length;i++){
      var s = project.areas[i];
      if(!areaContains(s, wx, wy)) continue;
      var b = collisionBBox(s), a = Math.max(1,(b.x1-b.x0)) * Math.max(1,(b.y1-b.y0));
      if(a <= bestA){ bestA = a; best = s; }
    }
    return best;
  }
  function nextAreaName(){
    var base = t('areaDefaultName'), used = {};
    project.areas.forEach(function(a){ used[a.name] = 1; });
    var n = 1; while(used[base+' '+n]) n++;
    return base+' '+n;
  }
  // «Ромб» — по клітинках: прямокутник клітинок c0..c1 × r0..r1 → 4 кути у світі (на ізо-сітці це ромб, на квадратній — квадрат)
  function areaCellRectPts(c0, r0, c1, r1){
    var cmin = Math.min(c0,c1)-0.5, cmax = Math.max(c0,c1)+0.5, rmin = Math.min(r0,r1)-0.5, rmax = Math.max(r0,r1)+0.5;
    return [ cellToWorld(cmin,rmin), cellToWorld(cmax,rmin), cellToWorld(cmax,rmax), cellToWorld(cmin,rmax) ]
      .map(function(q){ return { x:px(q.x), y:px(q.y) }; });
  }

  // ---------- створення / редагування ----------
  function areaAdd(shapeData, silentName){
    pushUndo();
    var a = { id:'a'+(areaIdCounter++), name:nextAreaName() };
    for(var k in shapeData) a[k] = shapeData[k];
    project.areas.push(a);
    areaSelId = a.id;
    if(!silentName){
      var nm = prompt(t('areaPromptName'), a.name);
      if(nm !== null){ nm = String(nm).trim(); if(nm) a.name = nm; }
    }
    saveActiveProject(); buildModeBar(); render();
    return a;
  }
  function areaRename(id){
    var a = areaById(id || areaSelId); if(!a){ toast(t('areaNoSel')); return; }
    var nm = prompt(t('areaPromptName'), a.name);
    if(nm === null) return;
    nm = String(nm).trim(); if(!nm || nm === a.name) return;
    pushUndo(); a.name = nm; saveActiveProject(); buildModeBar(); render();
  }
  function areaSetGroup(id){
    var a = areaById(id || areaSelId); if(!a){ toast(t('areaNoSel')); return; }
    var gn = prompt(t('promptGroupNameEmpty'), a.group || '');
    if(gn === null) return;
    gn = String(gn).trim();
    pushUndo(); if(gn === '') delete a.group; else a.group = gn;
    saveActiveProject(); buildModeBar(); render();
  }
  function areaDelete(id){
    var a = areaById(id || areaSelId); if(!a){ toast(t('areaNoSel')); return; }
    if(!confirm(t('areaConfirmDel').replace('{n}', a.name))) return;
    pushUndo();
    project.areas = project.areas.filter(function(x){ return x.id !== a.id; });
    areaSelId = null; areaDrag = null; saveActiveProject(); buildModeBar(); render();
    toast(t('toastDeleted'));
  }
  function areaFromTexture(wx, wy){
    var hitP = hitTestPlacement(wx, wy);
    if(!hitP) return false;
    var b = opaqueWorldBBox(hitP); // лише непрозорий контент
    var poly = opaqueWorldPoly(hitP, false);
    areaAdd(poly ? { shape:'poly', pts:poly } : { shape:'rect', x0:px(b.x0), y0:px(b.y0), x1:px(b.x1), y1:px(b.y1) });
    return true;
  }

  // ---------- малювання на канві (викликається з render.js) ----------
  function areaPath(c, s){
    if(s.shape==='circle'){ var sc = worldToScreen(s.x, s.y); c.beginPath(); c.arc(sc.x, sc.y, s.r*view.zoom, 0, Math.PI*2); }
    else if(s.shape==='poly'){
      var p0 = worldToScreen(s.pts[0].x, s.pts[0].y); c.beginPath(); c.moveTo(p0.x, p0.y);
      for(var i=1;i<s.pts.length;i++){ var pi = worldToScreen(s.pts[i].x, s.pts[i].y); c.lineTo(pi.x, pi.y); }
      c.closePath();
    } else { var a = worldToScreen(s.x0, s.y0); c.beginPath(); c.rect(a.x, a.y, (s.x1-s.x0)*view.zoom, (s.y1-s.y0)*view.zoom); }
  }
  function drawAreasOverlay(c){
    if(!showAreas) return;
    c.save();
    project.areas.forEach(function(s){
      var isSel = (areaSelId === s.id);
      c.fillStyle = isSel ? 'rgba(232,193,74,0.28)' : 'rgba(150,70,200,0.22)';
      c.strokeStyle = isSel ? '#e8c14a' : '#a855d8';
      c.lineWidth = 2; c.setLineDash([8,5]);
      areaPath(c, s); c.fill(); c.stroke(); c.setLineDash([]);
      // назва в центрі
      var ct = areaCenter(s), sp = worldToScreen(ct.x, ct.y);
      c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      var w = c.measureText(s.name).width + 10;
      c.fillStyle = 'rgba(20,16,28,0.75)'; c.fillRect(sp.x - w/2, sp.y - 9, w, 18);
      c.fillStyle = isSel ? '#ffe58a' : '#ecd6ff'; c.fillText(s.name, sp.x, sp.y);
      c.textAlign = 'start'; c.textBaseline = 'alphabetic';
      if(isSel && tool==='area') drawAreaHandles(c, s);
    });
    // чернетка під час малювання
    if(areaDraft){
      c.fillStyle = 'rgba(232,193,74,0.18)'; c.strokeStyle = '#e8c14a'; c.lineWidth = 2; c.setLineDash([6,4]);
      var d = areaDraft;
      if(d.shape==='circle'){ areaPath(c, { shape:'circle', x:d.x, y:d.y, r:d.r }); }
      else if(d.pts){ areaPath(c, { shape:'poly', pts:d.pts }); }
      else { areaPath(c, { shape:'rect', x0:Math.min(d.x0,d.x1), y0:Math.min(d.y0,d.y1), x1:Math.max(d.x0,d.x1), y1:Math.max(d.y0,d.y1) }); }
      c.fill(); c.stroke(); c.setLineDash([]);
    }
    c.restore();
  }
  function drawAreaHandles(c, s){
    function dot(x, y){
      c.beginPath(); c.arc(x, y, 9, 0, Math.PI*2); c.fillStyle = '#e8c14a'; c.fill();
      c.strokeStyle = '#1a1a14'; c.lineWidth = 2; c.stroke();
    }
    if(s.shape==='poly'){ s.pts.forEach(function(q){ var p = worldToScreen(q.x, q.y); dot(p.x, p.y); }); }
    else if(s.shape==='circle'){ var h = worldToScreen(s.x + s.r, s.y); dot(h.x, h.y); }
    else { [[s.x0,s.y0],[s.x1,s.y0],[s.x0,s.y1],[s.x1,s.y1]].forEach(function(q){ var p = worldToScreen(q[0], q[1]); dot(p.x, p.y); }); }
  }

  // ---------- взаємодія (хуки з js/init/20-pointer.js і js/tools/pointer.js) ----------
  // Повертає true, якщо жест забрав інструмент (малювання/перетяг); false — тоді працює звичайне панорамування/тап.
  function areaPointerDown(e, wpt, r){
    var sx = e.clientX - r.left, sy = e.clientY - r.top;
    areaDrag = null; areaDraft = null;
    var sel = areaById(areaSelId);
    if(sel){
      // 1) ручки вибраної області
      if(sel.shape==='poly'){
        var vi = hitTestPolyVertex(sx, sy, sel);
        if(vi >= 0){ pushUndo(); areaDrag = { kind:'vertex', s:sel, idx:vi }; return true; }
      } else if(sel.shape==='circle'){
        var hp = worldToScreen(sel.x + sel.r, sel.y);
        if(Math.hypot(sx-hp.x, sy-hp.y) < 26){ pushUndo(); areaDrag = { kind:'radius', s:sel }; return true; }
      } else {
        var corner = hitTestHandle(sx, sy, collisionBBox(sel));
        if(corner){ pushUndo(); areaDrag = { kind:'corner', s:sel, corner:corner }; return true; }
      }
      // 2) тіло вибраної області — рух
      if(areaContains(sel, wpt.x, wpt.y)){ areaBeginMove(sel, wpt); return true; }
    }
    // 3) тап по іншій області — вибрати й одразу дозволити рух
    var hit = hitTestArea(wpt.x, wpt.y);
    if(hit){ areaSelId = hit.id; buildModeBar(); areaBeginMove(hit, wpt); render(); return true; }
    // 4) порожнє місце: малюємо нову область залежно від форми
    if(areaMode === 'texture'){ areaDrag = { kind:'tex' }; return false; } // тап = створити з текстури; перетяг = камера
    areaDrag = { kind:'draw' };
    if(areaMode === 'circle') areaDraft = { shape:'circle', x:wpt.x, y:wpt.y, r:1 };
    else if(areaMode === 'diamond'){ var g = worldToCell(wpt.x, wpt.y); areaDraft = { shape:'poly', pts:areaCellRectPts(Math.round(g.c), Math.round(g.r), Math.round(g.c), Math.round(g.r)), c0:Math.round(g.c), r0:Math.round(g.r) }; }
    else areaDraft = { shape: areaMode==='iso' ? 'iso' : 'rect', x0:wpt.x, y0:wpt.y, x1:wpt.x, y1:wpt.y };
    return true;
  }
  function areaBeginMove(s, wpt){
    pushUndo();
    areaDrag = { kind:'move', s:s, start:wpt };
    if(s.shape==='circle') areaDrag.o = { x:s.x, y:s.y };
    else if(s.shape==='poly') areaDrag.o = s.pts.map(function(q){ return { x:q.x, y:q.y }; });
    else areaDrag.o = { x0:s.x0, y0:s.y0, x1:s.x1, y1:s.y1 };
  }
  function areaPointerMove(e){
    if(!areaDrag) return false;
    if(areaDrag.kind === 'tex') return false; // камера
    var r = wrap.getBoundingClientRect(), w = screenToWorld(e.clientX - r.left, e.clientY - r.top), d = areaDrag, s = d.s;
    if(d.kind === 'draw' && areaDraft){
      if(areaDraft.shape === 'circle') areaDraft.r = Math.max(2, Math.hypot(w.x - areaDraft.x, w.y - areaDraft.y));
      else if(areaMode === 'diamond'){ var g = worldToCell(w.x, w.y); areaDraft.pts = areaCellRectPts(areaDraft.c0, areaDraft.r0, Math.round(g.c), Math.round(g.r)); }
      else { areaDraft.x1 = w.x; areaDraft.y1 = w.y; }
    } else if(d.kind === 'vertex'){ s.pts[d.idx] = { x:px(w.x), y:px(w.y) }; }
    else if(d.kind === 'radius'){ s.r = Math.max(2, px(Math.hypot(w.x - s.x, w.y - s.y))); }
    else if(d.kind === 'corner'){
      var rx = px(w.x), ry = px(w.y);
      if(d.corner==='TL'){ s.x0 = rx; s.y0 = ry; } else if(d.corner==='TR'){ s.x1 = rx; s.y0 = ry; }
      else if(d.corner==='BL'){ s.x0 = rx; s.y1 = ry; } else { s.x1 = rx; s.y1 = ry; }
    } else if(d.kind === 'move'){
      var dx = px(w.x - d.start.x), dy = px(w.y - d.start.y);
      if(s.shape==='circle'){ s.x = d.o.x + dx; s.y = d.o.y + dy; }
      else if(s.shape==='poly'){ s.pts = d.o.map(function(q){ return { x:q.x + dx, y:q.y + dy }; }); }
      else { s.x0 = d.o.x0 + dx; s.y0 = d.o.y0 + dy; s.x1 = d.o.x1 + dx; s.y1 = d.o.y1 + dy; }
    }
    scheduleRender();
    return true;
  }
  function areaPointerUp(r, startPt0){
    var d = areaDrag, dr = areaDraft; areaDrag = null; areaDraft = null;
    if(!d) return;
    if(d.kind === 'draw' && dr){
      if(dr.shape === 'circle'){ if(dr.r > 4) areaAdd({ shape:'circle', x:px(dr.x), y:px(dr.y), r:px(dr.r) }); }
      else if(dr.pts){ areaAdd({ shape:'poly', pts:dr.pts }); } // ромб: навіть тап = одна клітинка
      else {
        var x0 = Math.min(dr.x0,dr.x1), x1 = Math.max(dr.x0,dr.x1), y0 = Math.min(dr.y0,dr.y1), y1 = Math.max(dr.y0,dr.y1);
        if(x1-x0 > 4 && y1-y0 > 4){
          if(dr.shape === 'iso') areaAdd({ shape:'poly', pts:isoPtsFromRect(x0,y0,x1,y1) });
          else areaAdd({ shape:'rect', x0:px(x0), y0:px(y0), x1:px(x1), y1:px(y1) });
        } else { areaSelId = null; buildModeBar(); } // тап по порожньому — зняти виділення
      }
    } else if(d.kind === 'tex'){
      if(!moved){
        var wpt = screenToWorld(startPt0.x - r.left, startPt0.y - r.top);
        if(!areaFromTexture(wpt.x, wpt.y)){ areaSelId = null; buildModeBar(); }
      }
    } else { saveActiveProject(); } // vertex/radius/corner/move — undo уже запушено на початку
    render();
  }
  function areaCancel(){ areaDrag = null; areaDraft = null; }

  // ---------- панель режимів ----------
  function buildAreaBar(){
    modeBar.style.display = 'flex';
    [['rect','colRect'],['diamond','areaDiamond'],['circle','colCircle'],['iso','colIso'],['texture','colTexture']].forEach(function(m){
      var b = document.createElement('button'); b.textContent = t(m[1]); b.className = areaMode===m[0] ? 'active' : '';
      b.addEventListener('click', function(){ areaMode = m[0]; buildModeBar(); });
      modeBar.appendChild(b);
    });
    var sep = document.createElement('span'); sep.style.cssText = 'align-self:center;opacity:.4;padding:0 2px;'; sep.textContent = '│'; modeBar.appendChild(sep);
    var sel = areaById(areaSelId);
    var lbl = document.createElement('span'); lbl.style.cssText = 'align-self:center;font-size:11px;padding:0 4px;white-space:nowrap;opacity:.85;';
    lbl.textContent = sel ? ('📍 ' + sel.name + (sel.group ? ' · 🏠 ' + sel.group : '')) : t('areaHint');
    modeBar.appendChild(lbl);
    if(sel){
      var rn = document.createElement('button'); rn.textContent = '✏ ' + t('areaRename'); rn.addEventListener('click', function(){ areaRename(); }); modeBar.appendChild(rn);
      var gb = document.createElement('button'); gb.textContent = '🏠 ' + (sel.group ? '✓' : ''); gb.title = 'Група (назва будинку)'; gb.addEventListener('click', function(){ areaSetGroup(); }); modeBar.appendChild(gb);
      var dl = document.createElement('button'); dl.textContent = '🗑 ' + t('areaDelete'); dl.addEventListener('click', function(){ areaDelete(); }); modeBar.appendChild(dl);
    }
  }

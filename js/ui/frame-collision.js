/* js/ui/frame-collision.js — Колізії кадрів анімації: дані тайла (frames[i].collisions), режим «Колізія» в редакторі кадрів,
   показ на карті й експорт у файл (frameCollisions).
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати будь-коли.

   МОДЕЛЬ ДАНИХ. Кожен кадр tile.frames[i] може мати `collisions: [shape]`, де shape —
     {shape:'rect', x0,y0,x1,y1} | {shape:'circle', x,y,r} | {shape:'poly', pts:[{x,y}]}  (+ необовʼязковий type, типово solid).
   Координати ПРИВ'ЯЗАНІ ДО ТЕКСТУРИ: це пікселі спрайт-листа (X уздовж листа, Y від верху картинки) при масштабі 1.
   Тому, коли pivot кадру чи його межі зсуваються, колізія їде разом з малюнком. На карті (і в експорті) форма
   переводиться у світ так само, як малюється текстура: (піксель − pivot кадру) → масштаб → skew → flip → поворот →
   зсув до точки прив'язки (p.x+ga.x, p.y+ga.y). Порожній список = кадр прохідний.
   Ознака frame.collTex=1 означає «координати вже в пікселях текстури»; старі дані (від точки на землі) мігруються
   автоматично (twFrameCollMigrate) без зміни положення на землі. */

  // Локальна форма кадру → світова форма розміщення p (координати округлені px()). rect без повороту/нахилу лишається rect.
  function twFrameCollWorld(c, p, tile, fi){
    var fr = tile.frames[fi], ih = tile.img && tile.img.naturalHeight;
    if(!fr || !ih) return null;
    var ox = fr.x + fr.w*fr.pivotX, oy = ih*fr.pivotY; // піксель текстури, що стоїть у точці прив'язки
    var ga = gridAnchorOffset(tile, fr), ax = p.x + ga.x, ay = p.y + ga.y; // прив'язка цього кадру
    var sxS = p.scaleX || 1, syS = p.scaleY || 1, skew = p.skewX || 0;
    var fx = p.flipX ? -1 : 1, fy = p.flipY ? -1 : 1;
    var rot = (p.rotation || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
    function T(x, y){
      var ux = (x-ox)*sxS, uy = (y-oy)*syS; ux += skew*uy; ux *= fx; uy *= fy;
      return { x: px(ax + ux*cs - uy*sn), y: px(ay + ux*sn + uy*cs) };
    }
    var out;
    if(c.shape === 'circle'){
      var cc = T(c.x, c.y);
      out = { shape:'circle', x:cc.x, y:cc.y, r:Math.max(1, Math.round(c.r * (Math.abs(sxS)+Math.abs(syS)) / 2)) };
    } else if(c.shape === 'poly'){
      out = { shape:'poly', pts:c.pts.map(function(q){ return T(q.x, q.y); }) };
    } else {
      if(!rot && !skew){
        var a = T(c.x0, c.y0), b = T(c.x1, c.y1);
        out = { shape:'rect', x0:Math.min(a.x,b.x), y0:Math.min(a.y,b.y), x1:Math.max(a.x,b.x), y1:Math.max(a.y,b.y) };
      } else {
        out = { shape:'poly', pts:[ T(c.x0,c.y0), T(c.x1,c.y0), T(c.x1,c.y1), T(c.x0,c.y1) ] };
      }
    }
    if(c.type && c.type !== 'solid') out.type = c.type;
    return out;
  }
  function fcShift(c, dx, dy){
    if(c.shape === 'circle'){ c.x += dx; c.y += dy; }
    else if(c.shape === 'poly'){ c.pts.forEach(function(q){ q.x += dx; q.y += dy; }); }
    else { c.x0 += dx; c.x1 += dx; c.y0 += dy; c.y1 += dy; }
  }
  // Старий формат (до «колізія прив'язана до текстури»): координати від точки на землі. Переводимо в пікселі текстури
  // за pivot кадру на цей момент — положення на землі не змінюється.
  function twFrameCollMigrate(tile){
    if(!tile || !tile.img || !tile.img.naturalHeight || !Array.isArray(tile.frames)) return;
    var ih = tile.img.naturalHeight;
    tile.frames.forEach(function(f){
      if(f.collTex) return;
      if(f.collisions && f.collisions.length){
        var dx = Math.round(f.x + f.w*f.pivotX), dy = Math.round(ih*f.pivotY);
        f.collisions.forEach(function(c){ fcShift(c, dx, dy); });
      }
      f.collTex = 1;
    });
  }
  function twTileHasFrameColl(tile){
    if(!tile || !hasVariableFrames(tile)) return false;
    for(var i=0; i<tile.frames.length; i++){ var cl = tile.frames[i].collisions; if(cl && cl.length) return true; }
    return false;
  }
  // Для файлу карти: світові колізії КОЖНОГО кадру КОЖНОГО розміщення, що має колізії в тайлі.
  // Гра вмикає ті, у яких frame збігається з поточним кадром обʼєкта. Це похідні дані: при завантаженні проєкту ігноруються.
  function twBuildFrameCollisions(){
    var out = [], n = 1;
    (project.placements || []).forEach(function(p){
      var tile = project.tiles[p.tileId];
      if(!twTileHasFrameColl(tile)) return;
      twFrameCollMigrate(tile);
      tile.frames.forEach(function(f, fi){
        (f.collisions || []).forEach(function(c){
          var w = twFrameCollWorld(c, p, tile, fi);
          if(!w) return;
          w.id = 'fc' + (n++); w.placementId = p.id; w.tileId = p.tileId; w.frame = fi;
          out.push(w);
        });
      });
    });
    return out;
  }
  // Показ на карті (разом з іншими колізіями, перемикач showCollisions): колізія ПОТОЧНОГО кадру кожного обʼєкта, бірюзовим.
  function drawFrameCollisionsOverlay(ctx){
    var withC = null;
    for(var id in project.tiles){ var tt = project.tiles[id]; twFrameCollMigrate(tt); if(twTileHasFrameColl(tt)){ (withC = withC || {})[id] = true; } }
    if(!withC) return;
    var W = ctx.canvas.width, H = ctx.canvas.height, m = 800;
    ctx.save();
    ctx.lineWidth = 2; ctx.fillStyle = 'rgba(30,150,130,0.30)'; ctx.strokeStyle = '#27b39a';
    project.placements.forEach(function(p){
      if(!withC[p.tileId]) return;
      var tile = project.tiles[p.tileId];
      var sp = worldToScreen(p.x, p.y);
      if(sp.x < -m || sp.y < -m || sp.x > W+m || sp.y > H+m) return;
      if(getLayer(p.layerId).visible === false) return;
      var fi = getAnimFrameIndex(tile, p); if(!tile.frames[fi]) fi = 0;
      var f = tile.frames[fi];
      if(!f || !f.collisions) return;
      f.collisions.forEach(function(c){
        var s = twFrameCollWorld(c, p, tile, fi);
        if(!s) return;
        if(s.shape === 'circle'){
          var cs = worldToScreen(s.x, s.y);
          ctx.beginPath(); ctx.arc(cs.x, cs.y, s.r*view.zoom, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        } else if(s.shape === 'poly'){
          ctx.beginPath();
          s.pts.forEach(function(q, i){ var qs = worldToScreen(q.x, q.y); if(i===0) ctx.moveTo(qs.x, qs.y); else ctx.lineTo(qs.x, qs.y); });
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          var r0 = worldToScreen(s.x0, s.y0);
          ctx.fillRect(r0.x, r0.y, (s.x1-s.x0)*view.zoom, (s.y1-s.y0)*view.zoom);
          ctx.strokeRect(r0.x, r0.y, (s.x1-s.x0)*view.zoom, (s.y1-s.y0)*view.zoom);
        }
      });
    });
    ctx.restore();
  }

  // ===== Редактор кадрів: режим «Колізія» =====
  function fmCollList(){ var f = frameMarkList[fmSel]; if(!f.collisions) f.collisions = []; return f.collisions; }
  function fmCollCopyList(list){ return JSON.parse(JSON.stringify(list || [])); }
  // Прив'язка до ромба ВИБРАНОГО кадру (у кожного кадру своя; кадр без власної бере прив'язку тайла з модалки)
  function fmFrameAnchor(f){
    if(f && f.anchorMode) return (f.anchorMode === 'edge') ? pointOnDiamond(f.edgeAnchorT || 0) : { x:0, y:0 };
    return (pendingAnchorMode === 'edge') ? pointOnDiamond(pendingEdgeT) : { x:0, y:0 };
  }
  function fmCollAnchor(){ return fmFrameAnchor(frameMarkList[fmSel]); }
  // Піксель текстури кадру, що стоїть у точці прив'язки (його pivot) — від нього колізія «їде» разом з малюнком
  function fmCollOrigin(f){ return { x:f.x + f.w*f.pivotX, y:frameMarkTile.img.naturalHeight*f.pivotY }; }
  function fmCollLocal(sp){
    var w = fmPrevToImg(sp.x, sp.y), a = fmCollAnchor(), o = fmCollOrigin(frameMarkList[fmSel]);
    return { x:Math.round(w.x - a.x + o.x), y:Math.round(w.y - a.y + o.y) }; // координати спрайт-листа
  }
  // Режими редактора кадрів: 'frames' (межі кадрів) | 'pivot' (pivot-редактор кадру) | 'coll' (колізії кадру)
  function fmApplyModeUI(){
    var coll = (fmMode === 'coll');
    document.getElementById('fmScreen').classList.toggle('fm-coll', coll);
    document.getElementById('fmScreen').classList.toggle('fm-pivot', fmMode === 'pivot');
    document.getElementById('fmModeFrames').classList.toggle('active', fmMode === 'frames');
    document.getElementById('fmModePivot').classList.toggle('active', fmMode === 'pivot');
    document.getElementById('fmModeColl').classList.toggle('active', coll);
    document.querySelectorAll('#fmCollBar button[data-tool]').forEach(function(b){ b.classList.toggle('active', b.dataset.tool === fmCollTool); });
  }
  function fmSetMode(mode){
    fmMode = mode; fmPivotBound = (mode === 'pivot'); fmCollDrag = null; fmCollSel = null; fmPrevGesture = null; fmPrevPointers = {};
    fmApplyModeUI();
    fmPrevZoom = 1; fmPrevPanX = 0; fmPrevPanY = 0;
    requestAnimationFrame(function(){
      fmResizeCanvas(); fmPrevResizeCanvas();
      if(mode === 'pivot'){ livePreviewZoom = 1; livePreviewPanX = 0; livePreviewPanY = 0; }
      renderFrameMark();
    });
  }
  function fmCollPath(ctx, c){
    ctx.beginPath();
    if(c.shape === 'circle'){ ctx.arc(c.x, c.y, c.r, 0, Math.PI*2); }
    else if(c.shape === 'poly'){ c.pts.forEach(function(q, i){ if(i===0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); }); ctx.closePath(); }
    else { ctx.rect(Math.min(c.x0,c.x1), Math.min(c.y0,c.y1), Math.abs(c.x1-c.x0), Math.abs(c.y1-c.y0)); }
  }
  function fmCollHandles(c){
    if(c.shape === 'rect') return [ {x:c.x0,y:c.y0,k:'c',i:0}, {x:c.x1,y:c.y0,k:'c',i:1}, {x:c.x1,y:c.y1,k:'c',i:2}, {x:c.x0,y:c.y1,k:'c',i:3} ];
    if(c.shape === 'circle') return [ {x:c.x + c.r, y:c.y, k:'r', i:0} ];
    return c.pts.map(function(q, i){ return {x:q.x, y:q.y, k:'v', i:i}; });
  }
  function fmCollHitShape(lp){
    var list = fmCollList();
    for(var i=list.length-1; i>=0; i--){
      var c = list[i];
      if(c.shape === 'circle'){ if(Math.hypot(lp.x-c.x, lp.y-c.y) <= c.r) return c; }
      else if(c.shape === 'poly'){ if(pointInPoly(lp.x, lp.y, c.pts)) return c; }
      else if(lp.x >= Math.min(c.x0,c.x1) && lp.x <= Math.max(c.x0,c.x1) && lp.y >= Math.min(c.y0,c.y1) && lp.y <= Math.max(c.y0,c.y1)) return c;
    }
    return null;
  }
  function fmCollHitHandle(lp){
    var c = fmCollSel; if(!c || fmCollList().indexOf(c) < 0) return null;
    var tol = 18*devicePixelRatio / (fmPrevFitScale*fmPrevZoom), best = null, bd = tol;
    fmCollHandles(c).forEach(function(h){ var d = Math.hypot(lp.x-h.x, lp.y-h.y); if(d <= bd){ bd = d; best = h; } });
    return best;
  }
  // Початок жесту одним пальцем у режимі «Колізія». true = жест наш (малювання/перетягування), false = лишається pan.
  function fmCollBegin(sp){
    if(fmMode !== 'coll') return false;
    var lp = fmCollLocal(sp);
    if(fmCollTool === 'move'){
      var h = fmCollHitHandle(lp);
      if(h){ fmCollDrag = { kind:'handle', shape:fmCollSel, h:h }; fmPrevGesture = { type:'coll' }; return true; }
      var s = fmCollHitShape(lp);
      if(s){ fmCollSel = s; fmCollDrag = { kind:'body', shape:s, last:lp }; fmPrevGesture = { type:'coll' }; return true; }
      fmCollSel = null; return false;
    }
    fmCollDrag = { kind:'draw', a:lp, cur:lp };
    fmPrevGesture = { type:'coll' };
    return true;
  }
  function fmCollMove(sp){
    var d = fmCollDrag; if(!d) return;
    var lp = fmCollLocal(sp);
    if(d.kind === 'draw'){ d.cur = lp; return; }
    if(d.kind === 'body'){
      var dx = lp.x - d.last.x, dy = lp.y - d.last.y; d.last = lp;
      var c = d.shape;
      if(c.shape === 'circle'){ c.x += dx; c.y += dy; }
      else if(c.shape === 'poly'){ c.pts.forEach(function(q){ q.x += dx; q.y += dy; }); }
      else { c.x0 += dx; c.x1 += dx; c.y0 += dy; c.y1 += dy; }
      return;
    }
    var c2 = d.shape, h = d.h;
    if(h.k === 'r'){ c2.r = Math.max(1, Math.round(Math.hypot(lp.x-c2.x, lp.y-c2.y))); }
    else if(h.k === 'v'){ c2.pts[h.i].x = lp.x; c2.pts[h.i].y = lp.y; }
    else {
      if(h.i === 0 || h.i === 3) c2.x0 = lp.x; else c2.x1 = lp.x;
      if(h.i === 0 || h.i === 1) c2.y0 = lp.y; else c2.y1 = lp.y;
    }
  }
  function fmCollEnd(){
    var d = fmCollDrag; fmCollDrag = null; if(!d) return;
    if(d.kind === 'draw'){
      var a = d.a, b = d.cur, shape = null;
      if(fmCollTool === 'circle'){
        var r = Math.round(Math.hypot(b.x-a.x, b.y-a.y));
        if(r >= 2) shape = { shape:'circle', x:a.x, y:a.y, r:r };
      } else {
        var x0 = Math.min(a.x,b.x), x1 = Math.max(a.x,b.x), y0 = Math.min(a.y,b.y), y1 = Math.max(a.y,b.y);
        if(x1-x0 >= 3 && y1-y0 >= 3) shape = (fmCollTool === 'iso') ? { shape:'poly', pts:isoPtsFromRect(x0,y0,x1,y1) } : { shape:'rect', x0:x0, y0:y0, x1:x1, y1:y1 };
      }
      if(shape){ fmCollList().push(shape); fmCollSel = shape; }
    } else if(d.shape.shape === 'rect'){
      var c = d.shape, t;
      if(c.x0 > c.x1){ t = c.x0; c.x0 = c.x1; c.x1 = t; }
      if(c.y0 > c.y1){ t = c.y0; c.y0 = c.y1; c.y1 = t; }
    }
    renderFrameMark();
  }
  function fmCollCancel(){
    if(fmPrevGesture && fmPrevGesture.type === 'coll'){ fmCollDrag = null; fmPrevGesture = null; }
  }
  // «З текстури» / «Ноги»: контур непрозорих пікселів ЦЬОГО кадру → полігон (або rect, якщо контур майже прямокутник).
  function fmCollFromTexture(feet){
    var tile = frameMarkTile, f = frameMarkList[fmSel], ent = tileAlpha(tile, renameTargetId);
    if(!ent || !ent.a){ toast('Не вдалось прочитати пікселі текстури'); return; }
    var fh = ent.h, cell = Math.max(1, Math.ceil(Math.max(f.w, fh) / 128));
    var cont = traceOpaqueContour(ent.a, ent.w, f.x, f.w, fh, cell, feet);
    if(!cont){ toast('У цьому кадрі немає непрозорих пікселів'); return; }
    cont = simplifyClosed(cont, Math.max(1.5, Math.max(f.w, fh) / 48));
    if(cont.length < 3){ toast('Контур надто малий'); return; }
    var pts = cont.map(function(q){ return { x:Math.round(q.x + f.x), y:Math.round(q.y) }; }); // у пікселях спрайт-листа
    var shape = { shape:'poly', pts:pts };
    var bb = polyBBox(shape), area = polyArea(pts);
    if(!feet && area >= 0.94 * (bb.x1-bb.x0) * (bb.y1-bb.y0)) shape = { shape:'rect', x0:bb.x0, y0:bb.y0, x1:bb.x1, y1:bb.y1 };
    fmCollList().push(shape); fmCollSel = shape;
    renderFrameMark();
  }
  function fmCollCopyFromFrame(){
    var n = frameMarkList.length;
    if(n < 2){ toast('Потрібно щонайменше 2 кадри'); return; }
    var v = prompt('З якого кадру скопіювати колізію в кадр ' + (fmSel+1) + '? (номер 1–' + n + ')', fmSel > 0 ? fmSel : 2);
    if(v === null) return;
    var k = parseInt(v) - 1;
    if(!(k >= 0 && k < n) || k === fmSel){ toast('Невірний номер кадру'); return; }
    var cp = fmCollCopyList(frameMarkList[k].collisions), shiftX = frameMarkList[fmSel].x - frameMarkList[k].x;
    cp.forEach(function(c){ fcShift(c, shiftX, 0); }); // той самий вигляд, зсунутий на положення цього кадру в листі
    frameMarkList[fmSel].collisions = cp;
    fmCollSel = null;
    renderFrameMark();
  }
  function fmCollDelete(){
    var list = fmCollList(), i = list.indexOf(fmCollSel);
    if(i < 0){ toast('Спершу вибери форму (інструмент ✋ і тап по формі)'); return; }
    list.splice(i, 1); fmCollSel = null;
    renderFrameMark();
  }
  // Малювання поверх превʼю кадру на ромбі. ctx уже у світових координатах превʼю; (ax,ay) — точка прив'язки; ds — масштаб екрана.
  function fmCollDrawOverlay(ctx, ax, ay, ds){
    ctx.save();
    var lw = 2/ds, cur = fmCollOrigin(frameMarkList[fmSel]);
    // колізії інших кадрів — бліді, як підказка (кожна від pivot свого кадру — так вони й збігаються в грі)
    frameMarkList.forEach(function(g, gi){
      if(gi === fmSel || !g.collisions) return;
      var og = fmCollOrigin(g);
      ctx.save(); ctx.translate(ax - og.x, ay - og.y);
      ctx.setLineDash([4/ds, 4/ds]); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(180,180,180,0.55)';
      g.collisions.forEach(function(c){ fmCollPath(ctx, c); ctx.stroke(); });
      ctx.restore();
    });
    ctx.translate(ax - cur.x, ay - cur.y); // далі — колізії вибраного кадру в пікселях його текстури
    ctx.setLineDash([]);
    var list = fmCollList();
    list.forEach(function(c){
      var sel = (c === fmCollSel);
      fmCollPath(ctx, c);
      ctx.fillStyle = sel ? 'rgba(201,162,39,0.35)' : 'rgba(30,150,130,0.35)';
      ctx.strokeStyle = sel ? '#c9a227' : '#27b39a'; ctx.lineWidth = lw;
      ctx.fill(); ctx.stroke();
    });
    var d = fmCollDrag;
    if(d && d.kind === 'draw'){
      var a = d.a, b = d.cur, tmp;
      if(fmCollTool === 'circle') tmp = { shape:'circle', x:a.x, y:a.y, r:Math.hypot(b.x-a.x, b.y-a.y) };
      else if(fmCollTool === 'iso') tmp = { shape:'poly', pts:isoPtsFromRect(Math.min(a.x,b.x), Math.min(a.y,b.y), Math.max(a.x,b.x), Math.max(a.y,b.y)) };
      else tmp = { shape:'rect', x0:a.x, y0:a.y, x1:b.x, y1:b.y };
      fmCollPath(ctx, tmp);
      ctx.fillStyle = 'rgba(232,193,74,0.25)'; ctx.strokeStyle = '#e8c14a'; ctx.lineWidth = lw; ctx.setLineDash([5/ds, 4/ds]);
      ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    }
    if(fmCollTool === 'move' && fmCollSel && list.indexOf(fmCollSel) >= 0){
      fmCollHandles(fmCollSel).forEach(function(h){
        ctx.beginPath(); ctx.arc(h.x, h.y, 7*devicePixelRatio/ds, 0, Math.PI*2);
        ctx.fillStyle = '#e8c14a'; ctx.fill(); ctx.strokeStyle = '#1a1a14'; ctx.lineWidth = lw; ctx.stroke();
      });
    }
    ctx.restore();
  }

/* js/ui/selection-panel.js — Плаваюча панель виділеного.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду. */

  // Тінь = тайл, створений кнопками 🌑/⬭ (назва починається з «тінь_», «shadow_» тощо). Для неї — вільна трансформація кутами.
  function isShadowTile(tile){ return !!tile && (tile.isShadow || /^(тінь|shadow|그림자|影|阴影|sombra)_/i.test(tile.name || '')); }
  function lightDir(){ return SH_DIRS[project.lightDir] ? project.lightDir : 'se'; }
  function mkCanvas(w,h){ var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  // Крупніші «пікселі» тіні (soft) + жорсткий поріг прозорості: без мильного розмиття; колір — теплий сіро-коричневий
  function finishShadow(c, soft, opacity){
    var w = c.width, h = c.height, f = 1 + Math.max(0, soft|0);
    if(f > 1){
      var sm = mkCanvas(Math.ceil(w/f), Math.ceil(h/f)), smx = sm.getContext('2d');
      smx.imageSmoothingEnabled = true; smx.drawImage(c, 0,0,w,h, 0,0,sm.width,sm.height);
      var c2 = mkCanvas(w,h), x2 = c2.getContext('2d'); x2.imageSmoothingEnabled = false;
      x2.drawImage(sm, 0,0,sm.width,sm.height, 0,0,w,h); c = c2;
    }
    var ctx2 = c.getContext('2d'), id = ctx2.getImageData(0,0,w,h), d = id.data, a = Math.round(255*opacity);
    for(var i=0; i<d.length; i+=4){ var al = d[i+3]; d[i]=24; d[i+1]=18; d[i+2]=14; d[i+3] = al > 100 ? a : 0; }
    ctx2.putImageData(id,0,0);
    return c;
  }
  function tileFrameW(tile){ var w = tile.img.naturalWidth; if(hasVariableFrames(tile)) return tile.frames[0].w; return tile.animFrames > 1 ? w/tile.animFrames : w; }
  function spriteTouchesRect(p, bb, x0, y0, x1, y1){
    var tile = project.tiles[p.tileId];
    if(!tile || !tile.img.complete || !tile.img.naturalWidth) return true;
    var W = Math.max(1, Math.min(256, Math.round(x1-x0))), H = Math.max(1, Math.min(256, Math.round(y1-y0)));
    if(!spriteHitCanvas) spriteHitCanvas = document.createElement('canvas');
    spriteHitCanvas.width = W; spriteHitCanvas.height = H;
    var c = spriteHitCanvas.getContext('2d', { willReadFrequently:true }); c.imageSmoothingEnabled = false;
    var fw = tileFrameW(tile), fh = tile.img.naturalHeight;
    var u0 = (x0-bb.x0)/bb.w*fw, u1 = (x1-bb.x0)/bb.w*fw, v0 = (y0-bb.y0)/bb.h*fh, v1 = (y1-bb.y0)/bb.h*fh;
    if(p.flipX){ var tu = fw-u1; u1 = fw-u0; u0 = tu; }
    if(p.flipY){ var tv = fh-v1; v1 = fh-v0; v0 = tv; }
    u0 = Math.max(0,u0); v0 = Math.max(0,v0); u1 = Math.min(fw,u1); v1 = Math.min(fh,v1);
    if(u1 <= u0 || v1 <= v0) return false;
    try{
      c.drawImage(tile.img, u0, v0, u1-u0, v1-v0, 0, 0, W, H);
      var d = c.getImageData(0,0,W,H).data;
      for(var i=3; i<d.length; i+=4){ if(d[i] > 16) return true; }
    }catch(e){ return true; }
    return false;
  }
  function drawPlacementSprite(c, p, ox, oy){
    var tile = project.tiles[p.tileId], bb = placementBBox(p);
    c.save();
    c.translate(bb.x0 - ox + (p.flipX ? bb.w : 0), bb.y0 - oy + (p.flipY ? bb.h : 0));
    c.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
    c.drawImage(tile.img, 0,0,tileFrameW(tile),tile.img.naturalHeight, 0,0,bb.w,bb.h);
    c.restore();
  }
  // Склеює один обʼєкт або кілька (будинок) в одну картинку-силует
  function shadowSprite(list){
    var x0=1e9, y0=1e9, x1=-1e9, y1=-1e9, ok=[];
    list.forEach(function(p){
      var tile = project.tiles[p.tileId]; if(!tile || !tile.img.complete || !tile.img.naturalWidth) return;
      var bb = placementBBox(p); ok.push(p);
      if(bb.x0<x0)x0=bb.x0; if(bb.y0<y0)y0=bb.y0; if(bb.x1>x1)x1=bb.x1; if(bb.y1>y1)y1=bb.y1;
    });
    if(!ok.length) return null;
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    var W = Math.ceil(x1)-x0, H = Math.ceil(y1)-y0;
    if(W < 1 || H < 1 || W > 4096 || H > 4096) return null;
    var src = mkCanvas(W,H), c = src.getContext('2d'); c.imageSmoothingEnabled = false;
    ok.slice().sort(comparePlacements).forEach(function(p){ drawPlacementSprite(c, p, x0, y0); });
    return { src:src, sw:W, sh:H, bx0:x0, by0:y0 };
  }
  // ===== Тінь «Ізо»: чотирикутник із 4 вільними вершинами (верх, право, низ, ліво), як ізо-колізія. =====
  // pts — світові вершини; повертає { canvas, cx, cy, rel }, де rel — вершини відносно центру картинки (cx,cy).
  // Парні розміри картинки: центр завжди на цілому пікселі, вершини лягають точно, куди їх поставили.
  var isoRefreshTok = 0, isoRevs = {}; // isoRevs[id] — скільки разів міняли точки тіні (для перерахунку накладок)
  function isoShadowBuild(pts, cfg, rings){
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(function(q){ if(q.x < x0) x0 = q.x; if(q.x > x1) x1 = q.x; if(q.y < y0) y0 = q.y; if(q.y > y1) y1 = q.y; });
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
    var W = Math.max(2, x1 - x0), H = Math.max(2, y1 - y0);
    if(W % 2) W++; if(H % 2) H++;
    var cx = x0 + W / 2, cy = y0 + H / 2, cv = mkCanvas(W, H), c = cv.getContext('2d');
    c.fillStyle = '#000'; c.beginPath();
    var off = 0; (rings && rings.length ? rings : [pts.length]).forEach(function(len){ // кожен контур окремим підшляхом (тінь може бути з кількох частин)
      for(var j = 0; j < len; j++){ var q = pts[off + j]; if(j) c.lineTo(q.x - x0, q.y - y0); else c.moveTo(q.x - x0, q.y - y0); }
      c.closePath(); off += len;
    });
    c.fill(rings && rings.length > 1 ? 'evenodd' : 'nonzero'); // кілька контурів: дірки вирізаються (evenodd)
    return { canvas: finishShadow(cv, cfg.shape === 'silhouette' ? 0 : cfg.soft, cfg.opacity), cx:cx, cy:cy, rings: (rings && rings.length > 1) ? rings.slice() : null, rel: pts.map(function(q){ return { x:q.x - cx, y:q.y - cy }; }) };
  }
  // Перебудова тіні-ізо після руху вершини (pts — світові). Тайл тіні має бути лише в цього розміщення.
  function isoShadowRefresh(sp, pts, hid, rings){
    var par = placementById(sp.shadowOf); if(!par || !sp.shadowCfg) return;
    var res = isoShadowBuild(pts, sp.shadowCfg, rings);
    isoRevs[sp.id] = (isoRevs[sp.id] || 0) + 1;
    if(hid && hid.length !== pts.length) sp.isoHandles = hid.slice(); else delete sp.isoHandles; // ручки — підмножина точок контуру
    if(res.rings) sp.isoRings = res.rings; else delete sp.isoRings;
    sp.isoPts = res.rel; sp.sdx = Math.round(res.cx - par.x); sp.sdy = Math.round(res.cy - par.y);
    sp.defDx = sp.sdx; sp.defDy = sp.sdy; sp.x = par.x + sp.sdx; sp.y = par.y + sp.sdy;
    var tile = project.tiles[sp.tileId]; if(!tile) return;
    if(project.placements.filter(function(x){ return x.tileId === sp.tileId; }).length > 1){
      var nid = 't' + (tileIdCounter++);
      project.tiles[nid] = { name: tile.name, img: tile.img, dataURL: tile.dataURL, folderId: null, autoShadow: true };
      sp.tileId = nid; tile = project.tiles[nid];
    }
    var url = res.canvas.toDataURL('image/png'), im = new Image(), tok = ++isoRefreshTok;
    tile.dataURL = url;
    im.onload = function(){ if(tok !== isoRefreshTok) return; tile.img = im; render(); };
    im.src = url;
  }
  // Модель редагування форми тіні: { pts, hid, rings } або null. pts — ВСІ точки контурів (світові), hid — індекси точок-ручок,
  // rings — довжини контурів (тінь може складатись з кількох частин і мати дірки). Ізо: 4 точки, усі вони ручки.
  // «За формою» без правок: точний контур кожної частини й кожної дірки по пікселях (traceOpaqueContour, cell = 1, спрощення 0.5 px),
  // а ручки — спрощена підмножина цих самих точок. Перетворення на багатокутник форму не міняє, перетяг ручки міняє лише свою ділянку.
  var shContourCache = new WeakMap();
  // Окремі частини тіні (8-звʼязні, holes = false) або дірки в ній (4-звʼязні, не торкаються краю картинки, holes = true),
  // від більших до менших, до 16 штук; кожна як маска для traceOpaqueContour
  function shComponents(a, W, H, holes){
    var lab = new Int32Array(W*H), comps = [], st = [], n = 0;
    function on(k){ return holes ? a[k] <= 16 : a[k] > 16; }
    for(var i = 0; i < a.length; i++){
      if(!on(i) || lab[i]) continue;
      n++; var list = [], edge = false; st.push(i); lab[i] = n;
      while(st.length){
        var c = st.pop(); list.push(c); var cx = c % W, cy = (c / W) | 0;
        if(cx === 0 || cy === 0 || cx === W - 1 || cy === H - 1) edge = true;
        for(var oy = -1; oy <= 1; oy++) for(var ox = -1; ox <= 1; ox++){
          if(holes && ox !== 0 && oy !== 0) continue;
          var nx = cx + ox, ny = cy + oy; if(nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          var ni = ny*W + nx; if(on(ni) && !lab[ni]){ lab[ni] = n; st.push(ni); }
        }
      }
      if(!(holes && edge)) comps.push(list);
    }
    comps.sort(function(x, y){ return y.length - x.length; });
    return comps.slice(0, 16).map(function(list){ var m = new Uint8Array(W*H); list.forEach(function(k){ m[k] = 255; }); return m; });
  }
  function shadowEditModel(sp){
    if(!sp || !sp.shadowOf || !sp.shadowCfg) return null;
    if(sp.isoPts && sp.isoPts.length >= 3){
      var n0 = sp.isoPts.length, hid0 = [];
      if(sp.isoHandles && sp.isoHandles.length >= 3) hid0 = sp.isoHandles; else for(var q0 = 0; q0 < n0; q0++) hid0.push(q0);
      return { pts: sp.isoPts.map(function(o){ return { x:sp.x + o.x, y:sp.y + o.y }; }), hid: hid0, rings: sp.isoRings || [n0] };
    }
    if(sp.shadowCfg.shape !== 'silhouette') return null;
    var tile = project.tiles[sp.tileId]; if(!tile || !tile.img || !tile.img.complete || !tile.img.naturalWidth) return null;
    var W = tile.img.naturalWidth, H = tile.img.naturalHeight, ent = shContourCache.get(tile.img);
    if(!ent){
      ent = { rel:null, hid:null, rings:null };
      try{
        var cv = mkCanvas(W, H), cx = cv.getContext('2d', { willReadFrequently:true }); cx.drawImage(tile.img, 0, 0);
        var d = cx.getImageData(0, 0, W, H).data, a = new Uint8Array(W*H);
        for(var i = 0; i < a.length; i++) a[i] = d[i*4+3];
        var pts = [], hid = [], rings = [], eps = Math.max(1.5, Math.max(W, H)/48);
        shComponents(a, W, H, false).concat(shComponents(a, W, H, true)).forEach(function(mask){
          var cont = traceOpaqueContour(mask, W, 0, W, H, 1, false); if(!cont) return;
          cont = simplifyClosed(cont, 0.01); if(cont.length < 3) return; // лише прибрати зайві точки на прямих: ступінчастий контур лишається точним
          var base = pts.length, idxs = [];
          simplifyClosed(cont, eps).forEach(function(q){ var k = cont.indexOf(q); if(k >= 0 && idxs.indexOf(k) < 0) idxs.push(k); });
          if(idxs.length < 3){ idxs = []; for(var t = 0; t < cont.length; t++) idxs.push(t); } // дрібна частина: усі точки — ручки
          idxs.sort(function(x, y){ return x - y; });
          cont.forEach(function(q){ pts.push(q); }); idxs.forEach(function(k){ hid.push(base + k); }); rings.push(cont.length);
        });
        if(pts.length >= 3){ ent.rel = pts; ent.hid = hid; ent.rings = rings; }
      }catch(e){ ent.rel = null; }
      shContourCache.set(tile.img, ent);
    }
    if(!ent.rel) return null;
    var bb = placementBBox(sp);
    return { pts: ent.rel.map(function(q){ return { x:Math.round(bb.x0 + q.x*bb.w/W), y:Math.round(bb.y0 + q.y*bb.h/H) }; }), hid: ent.hid, rings: ent.rings };
  }
  // Ручки, які видно й тягнуться (світові точки; i — індекс у повному контурі, r — номер контуру)
  function shadowEditPts(sp){
    var m = shadowEditModel(sp); if(!m) return null;
    var starts = [], acc = 0; m.rings.forEach(function(len){ starts.push(acc); acc += len; });
    return m.hid.map(function(i){ var r = 0; while(r + 1 < starts.length && i >= starts[r + 1]) r++; return { x:m.pts[i].x, y:m.pts[i].y, i:i, r:r }; });
  }
  // Нові точки контурів після перетягу ручки hk у (tx,ty): ділянка між сусідніми ручками ТОГО Ж контуру зсувається плавно, решта лишається.
  function shadowDragPts(base, hid, hk, rings, tx, ty){
    var hi = hid[hk], rs = 0, rl = base.length;
    for(var r = 0, acc = 0; r < rings.length; r++){ if(hi < acc + rings[r]){ rs = acc; rl = rings[r]; break; } acc += rings[r]; }
    var mine = hid.filter(function(i){ return i >= rs && i < rs + rl; }).map(function(i){ return i - rs; }), li = hi - rs, pos = mine.indexOf(li);
    var prev = mine[(pos + mine.length - 1) % mine.length], next = mine[(pos + 1) % mine.length];
    var dx = tx - base[hi].x, dy = ty - base[hi].y, out = base.map(function(q){ return { x:q.x, y:q.y }; });
    function move(l, t){ var w = 1 - t; w = w*w*(3 - 2*w); var g = rs + l; out[g] = { x:Math.round(base[g].x + dx*w), y:Math.round(base[g].y + dy*w) }; }
    var sf = ((next - li + rl) % rl) || rl, sb = ((li - prev + rl) % rl) || rl;
    for(var d = 0; d < sf; d++) move((li + d) % rl, d / sf);
    for(var e = 1; e < sb; e++) move((li - e + rl) % rl, e / sb);
    out[hi] = { x:tx, y:ty };
    return out;
  }
  // Індекс вершини тіні під пальцем (екранні координати) або -1
  function isoVertexHit(sx, sy, sp){
    var w = shadowEditPts(sp); if(!w) return -1;
    var best = -1, bd = 30;
    w.forEach(function(o, i){ var q = worldToScreen(o.x, o.y), d = Math.hypot(sx - q.x, sy - q.y); if(d < bd){ bd = d; best = i; } });
    return best;
  }
  function buildShadow(list, cfg){
    var sp0 = shadowSprite(list); if(!sp0) return null;
    var src = sp0.src, sw = sp0.sw, sh = sp0.sh, sctx = src.getContext('2d'), b = { x0: sp0.bx0, y0: sp0.by0 };
    var mx0=sw, my0=sh, mx1=-1, my1=-1;
    try{
      var dd = sctx.getImageData(0,0,sw,sh).data;
      for(var y=0; y<sh; y++){ for(var x=0; x<sw; x++){ if(dd[(y*sw+x)*4+3] > 10){ if(x<mx0)mx0=x; if(x>mx1)mx1=x; if(y<my0)my0=y; if(y>my1)my1=y; } } }
    }catch(e){}
    if(mx1<mx0 || my1<my0){ mx0=0; my0=0; mx1=sw-1; my1=sh-1; }
    var cw = mx1-mx0+1, ch = my1-my0+1;
    var dir = SH_DIRS[lightDir()], sx = dir[0], sy = dir[1], k = cfg.len;
    var out, cx, cy;
    if(cfg.shape === 'iso'){
      var iW = Math.max(4, Math.round(cw*(0.3 + k*0.9))), iH = Math.max(2, Math.round(iW/2));
      var icx = Math.round(b.x0 + mx0 + cw/2 + sx*cw*0.06*k), icy = Math.round(b.y0 + my1 + 1 - iH*0.15 + sy*iH*0.1*k);
      var ihw = Math.round(iW/2), ihh = Math.round(iH/2);
      return isoShadowBuild([{ x:icx, y:icy - ihh }, { x:icx + ihw, y:icy }, { x:icx, y:icy + ihh }, { x:icx - ihw, y:icy }], cfg);
    }
    if(cfg.shape === 'diamond' || cfg.shape === 'circle'){
      // тінь-«п'ятно» на землі: ізометричний ромб (квадрат на землі) або еліпс 2:1 (коло на землі)
      var fW = Math.max(4, Math.round(cw*(0.3 + k*0.9))), fH = Math.max(2, Math.round(fW/2));
      out = mkCanvas(fW,fH); var o = out.getContext('2d'); o.fillStyle = '#000'; o.beginPath();
      if(cfg.shape === 'diamond'){ o.moveTo(fW/2,0); o.lineTo(fW,fH/2); o.lineTo(fW/2,fH); o.lineTo(0,fH/2); o.closePath(); }
      else { o.ellipse(fW/2, fH/2, fW/2, fH/2, 0, 0, Math.PI*2); }
      o.fill();
      cx = b.x0 + mx0 + cw/2 + sx*cw*0.06*k; cy = b.y0 + my1 + 1 - fH*0.15 + sy*fH*0.1*k;
    } else {
      // силует/блок: піксель на висоті h над основою зсувається по землі на h·k вздовж діагоналі сітки (по x — h·k, по y — h·k/2)
      var srcC = mkCanvas(cw,ch), cc = srcC.getContext('2d'); cc.imageSmoothingEnabled = false;
      if(cfg.shape === 'rect'){ cc.fillStyle = '#000'; cc.fillRect(0,0,cw,ch); } else { cc.drawImage(src, mx0,my0,cw,ch, 0,0,cw,ch); }
      var minX=1e9, minY=1e9, maxX=-1e9, maxY=-1e9;
      [[0,0],[cw,0],[0,ch],[cw,ch]].forEach(function(q){
        var X = q[0] - k*sx*(q[1]-ch), Y = ch - 0.5*k*sy*(q[1]-ch);
        if(X<minX)minX=X; if(X>maxX)maxX=X; if(Y<minY)minY=Y; if(Y>maxY)maxY=Y;
      });
      out = mkCanvas(Math.ceil(maxX-minX)+1, Math.ceil(maxY-minY)+1);
      var oc = out.getContext('2d'); oc.imageSmoothingEnabled = false;
      oc.setTransform(1, 0, -k*sx, -0.5*k*sy, k*sx*ch - minX, ch*(1+0.5*k*sy) - minY);
      oc.drawImage(srcC, 0, 0);
      cx = b.x0 + mx0 + minX + out.width/2; cy = b.y0 + my0 + minY + out.height/2;
    }
    return { canvas: finishShadow(out, cfg.soft, cfg.opacity), cx:cx, cy:cy };
  }
  function dropShadowTile(tid){
    var tl = project.tiles[tid];
    if(tl && tl.autoShadow && !project.placements.some(function(x){ return x.tileId === tid; })) delete project.tiles[tid];
  }
  // Створює або ПЕРЕГЕНЕРОВУЄ тінь обʼєкта par (або спільну тінь будинку, якщо members>1).
  // cache: для масового застосування — однакові текстури діляться одним тайлом тіні.
  function applyShadowTo(par, cfg, members, cache){
    var list = (members && members.length > 1) ? members : [par];
    var sp0 = project.placements.find(function(x){ return x.shadowOf === par.id; });
    var custom = (cfg.shape === 'iso' || cfg.shape === 'silhouette') && !!sp0 && !!sp0.isoPts && sp0.isoPts.length >= 3 && !!sp0.shadowCfg && sp0.shadowCfg.shape === cfg.shape; // уже відредагована тінь (ізо / багатокутник): зберігаємо її точки
    var key = (list.length === 1 && !custom) ? [par.tileId, par.scaleX, par.scaleY, par.flipX?1:0, par.flipY?1:0, cfg.shape, cfg.len, cfg.opacity, cfg.soft, lightDir()].join('|') : null;
    var ent = (cache && key) ? cache[key] : null;
    if(!ent){
      var res = custom ? isoShadowBuild(sp0.isoPts.map(function(o){ return { x:sp0.x + o.x, y:sp0.y + o.y }; }), cfg, sp0.isoRings) : buildShadow(list, cfg);
      if(!res) return false;
      ent = { url: res.canvas.toDataURL('image/png'), dx: Math.round(res.cx - par.x), dy: Math.round(res.cy - par.y), tid: null, rel: res.rel || null, custom: custom, hid: (custom && sp0.isoHandles) ? sp0.isoHandles.slice() : null, rings: res.rings || null };
      if(cache && key) cache[key] = ent;
    }
    var sp = project.placements.find(function(x){ return x.shadowOf === par.id; });
    var oldTid = sp ? sp.tileId : null, tid = null;
    if(ent.tid && project.tiles[ent.tid]) tid = ent.tid;
    else {
      var im = new Image(); im.onload = render; im.src = ent.url;
      var own = oldTid && project.tiles[oldTid] && project.tiles[oldTid].autoShadow && project.placements.filter(function(x){ return x.tileId === oldTid; }).length <= 1;
      if(own){ tid = oldTid; project.tiles[tid].img = im; project.tiles[tid].dataURL = ent.url; }
      else {
        tid = 't'+(tileIdCounter++);
        var pt = project.tiles[par.tileId];
        project.tiles[tid] = { name: t('shadowTileName')+'_'+(list.length > 1 ? 'house' : ((pt && pt.name) || par.tileId)), img: im, dataURL: ent.url, folderId: null, autoShadow: true };
      }
      ent.tid = tid;
    }
    if(!sp){
      sp = { id:'p'+(placeIdCounter++), tileId:tid, x:par.x+ent.dx, y:par.y+ent.dy, z:par.z, layerId:shadowLayerFor(par.layerId), scaleX:1, scaleY:1, flipX:false, flipY:false, rotation:0, shadowOf:par.id, sdx:ent.dx, sdy:ent.dy, defDx:ent.dx, defDy:ent.dy };
      project.placements.push(sp);
    } else {
      sp.tileId = tid;
      if(ent.custom){ sp.sdx = ent.dx; sp.sdy = ent.dy; }
      else { sp.sdx = ent.dx + ((sp.sdx||0) - (sp.defDx||0)); sp.sdy = ent.dy + ((sp.sdy||0) - (sp.defDy||0)); }
      sp.defDx = ent.dx; sp.defDy = ent.dy; sp.scaleX = 1; sp.scaleY = 1;
    }
    if(list.length > 1) sp.shadowMembers = list.map(function(o){ return o.id; }); else delete sp.shadowMembers;
    sp.shadowCfg = { shape:cfg.shape, len:cfg.len, opacity:cfg.opacity, soft:cfg.soft };
    if(ent.rel){ sp.isoPts = ent.rel.map(function(o){ return { x:o.x, y:o.y }; }); if(ent.hid) sp.isoHandles = ent.hid.slice(); else delete sp.isoHandles; if(ent.rings) sp.isoRings = ent.rings.slice(); else delete sp.isoRings; }
    else { delete sp.isoPts; delete sp.isoHandles; delete sp.isoRings; }
    sp.x = par.x + sp.sdx; sp.y = par.y + sp.sdy;
    if(oldTid && oldTid !== tid) dropShadowTile(oldTid);
    return true;
  }
  // ---- Рівень тіні = рівень поверхні під нею (див. SortRules.surfaceLevelAt) ----
  // Індекс підлог (розміщення класу ПІДЛОГА, крім тіней і даху): ромб у верхній частині рамки, як у «усередині будинку».
  // Перебудовується лише коли змінився масив розміщень або «епоха».
  function shadowFloorIndex(){
    var arr = project.placements;
    if(shFloor.arr === arr && shFloor.len === arr.length && shFloor.epoch === placementsEpoch) return shFloor.idx;
    var floors = [];
    arr.forEach(function(p){
      if(p.shadowOf || p.isRoof || drawClass(p) !== SortRules.CLS.FLOOR) return;
      var b = placementBBox(p), hw = (b.x1 - b.x0) / 2;
      if(!(hw > 0)) return;
      floors.push({ cx:(b.x0 + b.x1) / 2, cy:b.y0 + 16.5, hw:hw, hh:16.5, level:layerInfoOf(p.layerId).level, id:p.id, group:p.group || '' });
    });
    shFloor = { arr:arr, len:arr.length, epoch:placementsEpoch, idx:SortRules.floorIndex(floors) };
    return shFloor.idx;
  }
  // Рахує рівень кожної тіні: найвища підлога НЕ вище за обʼєкт під центром тіні. Підлоги під тінню немає — рівень шару (як раніше).
  // Шар поверхні, заданий вручну в меню шару, головніший за авто-визначення. Результат у shLevels (лише памʼять, у проєкт не пишеться).
  function updateShadowLevels(shadows, map){
    var lvById = {}, manual = {}, idx = null;
    (project.layers || []).forEach(function(l){ lvById[l.id] = SortRules.layerLevel(l); if(l.shadowLayerId) manual[l.id] = true; });
    var live = {};
    shadows.forEach(function(p){
      var par = map[p.shadowOf]; if(!par) return;
      live[p.id] = true;
      if(manual[par.layerId]){ shLevels.delete(p.id); return; }
      if(!idx) idx = shadowFloorIndex();
      // Тінь не лягає на підлоги своєї групи (будинку) і на підлоги своїх обʼєктів: вона падає на поверхню навколо.
      var own = {}; own[par.id] = true; (p.shadowMembers || []).forEach(function(id){ own[id] = true; });
      var lv = SortRules.surfaceLevelAt(idx, p.x, p.y, lvById[par.layerId] || 0, function(f){ return own[f.id] === true || (!!par.group && f.group === par.group); });
      if(lv === null) shLevels.delete(p.id); else shLevels.set(p.id, lv);
    });
    if(shLevels.size > shadows.length) shLevels.forEach(function(v, id){ if(!live[id]) shLevels.delete(id); });
  }
  // Те саме з поточного масиву розміщень — для експорту, коли render() міг ще не відпрацювати.
  function refreshShadowLevels(){
    var map = {}, sh = [];
    project.placements.forEach(function(p){ map[p.id] = p; if(p.shadowOf) sh.push(p); });
    updateShadowLevels(sh, map);
  }
  function syncShadows(){
    var arr = project.placements;
    if(shCache.arr !== arr || shCache.len !== arr.length || shCache.epoch !== placementsEpoch){
      var m0 = {}, sh0 = [];
      arr.forEach(function(p){ m0[p.id] = p; if(p.shadowOf) sh0.push(p); });
      shCache = { arr:arr, len:arr.length, epoch:placementsEpoch, map:m0, shadows:sh0 };
    }
    if(!shCache.shadows.length){ if(shOverlays.length) syncShadowOverlays(false); return; }
    var map = shCache.map, shadows = shCache.shadows;
    var orphan = shadows.some(function(p){ return !map[p.shadowOf]; });
    if(orphan){
      var gone = [];
      project.placements = project.placements.filter(function(p){ if(p.shadowOf && !map[p.shadowOf]){ gone.push(p.tileId); return false; } return true; });
      gone.forEach(dropShadowTile);
      if(selected && selected.type === 'placement' && !project.placements.some(function(p){ return p.id === selected.id; })) selected = null;
      shadows = shadows.filter(function(p){ return map[p.shadowOf]; });
      saveActiveProject();
    }
    var regen = [];
    shadows.forEach(function(p){
      var par = map[p.shadowOf]; if(!par) return;
      var active = (mode === 'dragMove' && dragTarget === p) || (resizeData && resizeData.target === p);
      if(active){ p.sdx = p.x - par.x; p.sdy = p.y - par.y; } else { p.x = par.x + (p.sdx||0); p.y = par.y + (p.sdy||0); }
      // z тіні = z обʼєкта + власне зміщення. Якщо z тіні змінили вручну (кнопки ▲/▼), запамʼятовуємо різницю
      if(p.lastZ !== undefined && p.z !== p.lastZ) p.zOff = p.z - par.z;
      p.z = par.z + (p.zOff || 0); p.lastZ = p.z;
      p.layerId = shadowLayerFor(par.layerId); // шар тіні: той самий, що в обʼєкта (або «шар поверхні» з меню шару). Рівень тіні — з підлоги під нею, див. updateShadowLevels
      var mem = null;
      if(p.shadowMembers){
        mem = p.shadowMembers.map(function(id){ return map[id]; }).filter(Boolean);
        if(mem.length !== p.shadowMembers.length && p.shadowCfg) regen.push([par, p.shadowCfg, mem]); // частину будинку видалено — тінь перераховується
      }
      if(!project.tiles[p.tileId] && p.shadowCfg) regen.push([par, p.shadowCfg, mem]); // тайл тіні втрачено (напр. після Undo)
    });
    updateShadowLevels(shadows, map); // після того, як тіні стали на місця: рівень = підлога під ними
    regen.forEach(function(r){ applyShadowTo(r[0], r[1], r[2]); });
    syncShadowOverlays(false);
  }

  // =====================================================================
  //   ТІНЬ НА СУСІДНЬОМУ ОБʼЄКТІ (приймачі). Модель і формули — js/shadow-cast.js.
  //   Приймач = розміщення, чия основа (точка привʼязки) лежить усередині суцільної колізії, що перекривається з тінню.
  //   Для кожної пари «тінь × приймач» будується накладка: картинка в рамці спрайта приймача, що малюється одразу ПІСЛЯ приймача
  //   (клас і лінія сортування приймача, +0.01). Накладки похідні: лише в памʼяті (shOverlays), у збереження проєкту не пишуться,
  //   у файл експорту йдуть звичайними розміщеннями (`shadowOn`, `shadowCls`, `shadowY`) — гра нічого не рахує.
  // =====================================================================
  var shOverlays = [], shOvSig = '', shOvStale = false, shOvCache = {}, shOvCounter = 1;
  function ovPlainTile(tile){ return !!tile && tile.img && tile.img.complete && tile.img.naturalWidth && !hasVariableFrames(tile) && !(tile.animFrames > 1) && !(tile.sortLine && SortRules.lineActive(tile)); }
  // Спрайт розміщення (без повороту) у світових пікселях 1:1: рамка округлюється так само, як у render()
  function ovSprite(p){
    var tile = project.tiles[p.tileId], bb = placementBBox(p);
    var ox = Math.round(bb.x0), oy = Math.round(bb.y0), W = Math.max(1, Math.ceil(bb.w)), H = Math.max(1, Math.ceil(bb.h));
    if(W > 1024 || H > 1024) return null;
    var c = mkCanvas(W, H), x = c.getContext('2d', { willReadFrequently:true }); x.imageSmoothingEnabled = false;
    x.translate(p.flipX ? bb.w : 0, p.flipY ? bb.h : 0); x.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
    x.drawImage(tile.img, 0, 0, tile.img.naturalWidth, tile.img.naturalHeight, 0, 0, bb.w, bb.h);
    var id; try{ id = x.getImageData(0, 0, W, H); }catch(e){ return null; }
    return { x0:ox, y0:oy, w:W, h:H, data:id.data };
  }
  function ovClear(){ shOverlays.forEach(function(o){ delete project.tiles[o.tileId]; }); shOverlays = []; shOvCache = {}; }
  // Пари «тінь × приймач» за колізіями. Повертає [{ S, par, R, poly }]
  function ovPairs(shadows, map){
    var cols = [];
    (project.collisions || []).forEach(function(c){
      if((c.type || 'solid') !== 'solid') return;
      var poly = ShadowCast.shapePoly(c); if(!poly) return;
      cols.push({ c:c, poly:poly, box:ShadowCast.polyBox(poly), level:c.level || 0 });
    });
    if(!cols.length) return [];
    var cand = [];
    project.placements.forEach(function(p){
      if(p.shadowOf || p.isRoof || p.rotation || p.skewX) return;
      var tile = project.tiles[p.tileId]; if(!ovPlainTile(tile) || tile.autoShadow) return;
      if(drawClass(p) === SortRules.CLS.FLOOR) return;
      var ga = gridAnchorOffset(tile);
      cand.push({ p:p, ax:p.x + ga.x, ay:p.y + ga.y, level:layerInfoOf(p.layerId).level });
    });
    var pairs = [], seen = {}, G = 64, grid = new Map();
    cand.forEach(function(r){ var k = Math.floor(r.ax/G)+','+Math.floor(r.ay/G), l = grid.get(k); if(!l) grid.set(k, l=[]); r.n = grid.n = (grid.n||0)+1; l.push(r); });
    function near(box){ var out=[]; for(var gx=Math.floor((box.x0-8)/G); gx<=Math.floor((box.x1+8)/G); gx++) for(var gy=Math.floor((box.y0-8)/G); gy<=Math.floor((box.y1+8)/G); gy++){ var l=grid.get(gx+','+gy); if(l) for(var i=0;i<l.length;i++) out.push(l[i]); } return out.sort(function(a,b){ return a.n-b.n; }); }
    shadows.forEach(function(S){
      var par = map[S.shadowOf]; if(!par || !S.shadowCfg || S.shadowCfg.shape === 'diamond' || S.shadowCfg.shape === 'circle') return;
      var skip = {}; skip[par.id] = 1; (S.shadowMembers || []).forEach(function(id){ skip[id] = 1; });
      var sb = placementBBox(S);
      cols.forEach(function(k){
        if(k.box.x1 < sb.x0 || k.box.x0 > sb.x1 || k.box.y1 < sb.y0 || k.box.y0 > sb.y1) return;
        var best = null, bd = 1e9, bx = (k.box.x0 + k.box.x1) / 2, by = k.box.y1;
        near(k.box).forEach(function(r){
          if(skip[r.p.id] || r.level !== k.level || (par.group && r.p.group === par.group)) return; // свій будинок тінь не затінює
          if(r.ax < k.box.x0 - 8 || r.ax > k.box.x1 + 8 || r.ay < k.box.y0 - 8 || r.ay > k.box.y1 + 8) return;
          var d = Math.abs(r.ax - bx) + Math.abs(r.ay - by); if(d < bd){ bd = d; best = r; }
        });
        if(!best) return;
        var key = S.id + '>' + best.p.id + '>' + k.c.id; if(seen[key]) return; seen[key] = 1;
        pairs.push({ S:S, par:par, R:best.p, poly:k.poly, cid:k.c.id });
      });
    });
    return pairs;
  }
  function pairKey(pr){
    var S = pr.S, R = pr.R, cfg = S.shadowCfg;
    return [S.id, S.tileId, S.x, S.y, isoRevs[S.id] || 0, R.id, R.tileId, R.x, R.y, R.scaleX, R.scaleY, R.flipX ? 1 : 0, R.flipY ? 1 : 0, R.layerId, cfg.len, lightDir(), pr.poly.map(function(q){ return q.x + ',' + q.y; }).join(';')].join('|');
  }
  // force — принудово (експорт): без перевірки підпису. Під час перетягування нічого не рахуємо, накладки на ці кадри ховаємо.
  function syncShadowOverlays(force){
    var shadows = (shCache && shCache.shadows) || [], map = (shCache && shCache.map) || {};
    var active = (mode === 'dragMove') || !!resizeData;
    if(active && !force){ if(shOverlays.length) shOvStale = true; return; }
    shadows = shadows.filter(function(p){ return map[p.shadowOf] && p.shadowCfg; });
    var sig = shadows.length ? [placementsEpoch, lightDir(), (project.collisions || []).length, shadows.map(function(p){ return p.id + ':' + p.x + ',' + p.y + ',' + p.tileId + ',' + (isoRevs[p.id] || 0); }).join(';')].join('#') : '';
    if(!force && sig === shOvSig && !shOvStale && (sig || !shOverlays.length)) return;
    shOvSig = sig; shOvStale = false;
    if(!shadows.length){ if(shOverlays.length) ovClear(); return; }
    var dir = SH_DIRS[lightDir()], pairs = ovPairs(shadows, map), next = [], nextCache = {}, shSpr = {};
    pairs.forEach(function(pr){
      var key = pairKey(pr), old = shOvCache[key];
      if(old){ nextCache[key] = old; if(old.ov) next.push(old.ov); return; }
      var ss = shSpr[pr.S.id] || (shSpr[pr.S.id] = ovSprite(pr.S));
      var rs = ovSprite(pr.R), res = (ss && rs) ? ShadowCast.cast({ sh:ss, rec:rs, poly:pr.poly, dir:dir, k:pr.S.shadowCfg.len }) : null;
      var ent = { ov:null };
      if(res){
        var cv = mkCanvas(res.w, res.h), cx = cv.getContext('2d'), id = cx.createImageData(res.w, res.h); id.data.set(res.data); cx.putImageData(id, 0, 0);
        var url = cv.toDataURL('image/png'), im = new Image(); im.onload = render; im.src = url;
        var tid = 'ov' + (shOvCounter++);
        project.tiles[tid] = { name:t('shadowTileName') + '_obj', img:im, dataURL:url, folderId:null, autoShadow:true, derived:true, pivotX:0, pivotY:0 };
        var R = pr.R;
        ent.ov = { id:'ovp' + tid, tileId:tid, x:res.x0, y:res.y0, z:R.z, layerId:R.layerId, scaleX:1, scaleY:1, flipX:false, flipY:false, rotation:0,
          shadowOn:R.id, shadowSrc:pr.S.id, shadowCls:drawClass(R), shadowY:pvSy(R) + 0.01, derived:true };
        if(R.group) ent.ov.group = R.group; if(R.floor) ent.ov.floor = R.floor;
        next.push(ent.ov);
      }
      nextCache[key] = ent;
    });
    // тайли знятих накладок прибираємо
    var keep = {}; next.forEach(function(o){ keep[o.tileId] = 1; });
    shOverlays.forEach(function(o){ if(!keep[o.tileId]) delete project.tiles[o.tileId]; });
    shOverlays = next; shOvCache = nextCache;
  }
  // Накладки для малювання: лише ті, чий приймач у списку видимих (ids), і не під час перетягування
  function visibleOverlays(ids){
    if(!shOverlays.length || shOvStale) return null;
    var out = shOverlays.filter(function(o){ return ids[o.shadowOn]; });
    return out.length ? out : null;
  }
  // Для експорту: копії накладок з рівнем шару приймача (гра рівня шарів не знає)
  function overlaysForExport(lvById){
    return shOverlays.map(function(o){ var q = Object.assign({}, o); q.level = lvById[o.layerId] || 0; return q; });
  }
  function shadowSelObjs(){
    var objs = shadowSel.map(function(id){ return placementById(id); }).filter(Boolean);
    shadowSel = objs.map(function(o){ return o.id; });
    return objs;
  }
  function shadowOfObj(o){ return project.placements.find(function(x){ return x.shadowOf === o.id || (x.shadowMembers && x.shadowMembers.indexOf(o.id) >= 0); }); }
  function shSlider(key, label, min, max, step, val, fmt){
    return '<label class="shp-sl"><span>'+label+' <b id="shv_'+key+'">'+fmt(val)+'</b></span><input type="range" data-sl="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"></label>';
  }

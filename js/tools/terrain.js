/* js/tools/terrain.js — Генератор трави (і будь-якої «землі»): розкладає тайли з обраної папки по клітинках області ПЛЯМАМИ
   (світліші й темніші ділянки), а не хаотично. Відсотки повзунків точні для всієї області.
   Звичайний скрипт: спільна глобальна область з рештою файлів. Містить лише оголошення функцій — безпечно завантажувати до решти коду.

   Як це працює:
   1. Для кожної клітинки рахується гладкий шум (дві «октави», розмір плями = параметр «Розмір плям») + трохи випадкової дрібноти (параметр «Дрібний шум»).
   2. Варіанти тайлів упорядковуються за яскравістю (темний → світлий). Клітинки впорядковуються за значенням шуму і ділянки шуму віддаються
      варіантам за їхніми відсотками: низький шум → темний тайл, високий → світлий. Тому частки виходять ТОЧНО як на повзунках,
      а однакові тайли утворюють плями.
   3. Рідкісні варіанти (частка ≤ 8 %, напр. квіточки, камінці) не утворюють плям, а розкидаються поодинці (без сусідніх клітинок поспіль).
   Чиста функція twTerrainPlan не залежить від DOM, тож її можна перевіряти окремо. */

  function twTerrainRng(seed){
    var a = (seed|0) || 1;
    return function(){ a = (a + 0x6D2B79F5)|0; var x = Math.imul(a ^ (a>>>15), 1|a); x = (x + Math.imul(x ^ (x>>>7), 61|x)) ^ x; return ((x ^ (x>>>14))>>>0) / 4294967296; };
  }
  function twTerrainHash(ix, iy, seed){
    var h = (Math.imul(ix|0, 374761393) + Math.imul(iy|0, 668265263) + Math.imul(seed|0, 1274126177))|0;
    h = Math.imul(h ^ (h>>>13), 1274126177); h = h ^ (h>>>16);
    return (h>>>0) / 4294967296;
  }
  function twTerrainValue(x, y, seed){
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = x - x0, fy = y - y0; fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy);
    var a = twTerrainHash(x0,y0,seed), b = twTerrainHash(x0+1,y0,seed), c = twTerrainHash(x0,y0+1,seed), d = twTerrainHash(x0+1,y0+1,seed);
    return a + (b-a)*fx + (c-a)*fy + (a-b-c+d)*fx*fy;
  }
  function twTerrainNoise(x, y, seed){ return 0.65*twTerrainValue(x, y, seed) + 0.35*twTerrainValue(x*2.3+11.7, y*2.3+5.3, seed+101); }

  // Чиста функція. o = { W, H, scale, jitter(0..100), seed, flip, tiles:[{ i, pct, luma }] }  (i — індекс тайла у вашому списку, pct 0..100, luma 0..255)
  // Повертає { idx:Int16Array(W*H), flip:Uint8Array(W*H) } у порядку рядків (r*W + c); у idx — значення tiles[k].i. Якщо нічого розкладати — null.
  function twTerrainPlan(o){
    var W = o.W|0, H = o.H|0, N = W*H;
    var tiles = o.tiles.filter(function(t){ return t.pct > 0; });
    if(N <= 0 || !tiles.length) return null;
    var rng = twTerrainRng(o.seed);
    var scale = Math.max(1, +o.scale || 10), jit = Math.max(0, Math.min(100, +o.jitter||0)) / 100;
    var ACCENT_MAX = 8; // частка, до якої варіант вважається «акцентом» (розкидається поодинці)
    var accents = tiles.length > 1 ? tiles.filter(function(t){ return t.pct <= ACCENT_MAX; }) : [];
    var base = tiles.filter(function(t){ return accents.indexOf(t) < 0; });
    if(!base.length){ // усі «акценти» — основою стає найчастіший
      var top = tiles.slice().sort(function(a,b){ return b.pct - a.pct; })[0];
      base = [top]; accents = tiles.filter(function(t){ return t !== top; });
    }
    base.sort(function(a,b){ return a.luma - b.luma; }); // темний → світлий
    var accSum = accents.reduce(function(s,t){ return s + t.pct; }, 0);
    var baseShare = Math.max(0.05, 1 - accSum/100); // яку частку області займають основні тайли
    var bSum = base.reduce(function(s,t){ return s + t.pct; }, 0);

    // 1. Шум + дрібнота
    var vals = new Float64Array(N);
    for(var r = 0; r < H; r++) for(var c = 0; c < W; c++){
      vals[r*W+c] = twTerrainNoise(c/scale, r/scale, o.seed|0) + (rng() - 0.5) * jit * 0.4;
    }
    // 2. Ранги шуму → основні тайли за відсотками
    var order = new Uint32Array(N); for(var i = 0; i < N; i++) order[i] = i;
    order.sort(function(a,b){ return vals[a] - vals[b]; });
    var idx = new Int16Array(N), flip = new Uint8Array(N);
    var cum = [], acc = 0; base.forEach(function(t){ acc += t.pct / bSum; cum.push(acc); });
    var k = 0;
    for(var p = 0; p < N; p++){
      var f = p / N;
      while(k < base.length-1 && f >= cum[k]) k++;
      idx[order[p]] = base[k].i;
    }
    // 3. Акценти: поодинці, не в сусідніх клітинках
    if(accents.length){
      var isAcc = new Uint8Array(N);
      for(var rr = 0; rr < H; rr++) for(var cc = 0; cc < W; cc++){
        var q = rr*W + cc, x = rng(), a2 = 0, pick = null;
        for(var j = 0; j < accents.length; j++){ a2 += accents[j].pct / 100; if(x < a2){ pick = accents[j]; break; } }
        if(!pick) continue;
        if((cc > 0 && isAcc[q-1]) || (rr > 0 && isAcc[q-W])) continue;
        idx[q] = pick.i; isAcc[q] = 1;
      }
    }
    if(o.flip) for(var m = 0; m < N; m++) flip[m] = rng() < 0.5 ? 1 : 0;
    return { idx: idx, flip: flip };
  }

  // ---------- Допоміжне: яскравість і колір тайла (8×8, прозорі пікселі не рахуються) ----------
  function twTerrainTileColor(tileId){
    var tile = project.tiles[tileId], out = { luma: 128, r: 120, g: 150, b: 90 };
    if(!tile || !tile.img || !tile.img.complete || !tile.img.naturalWidth) return out;
    try{
      var sc = document.createElement('canvas'); sc.width = 8; sc.height = 8;
      var cx = sc.getContext('2d'); cx.drawImage(tile.img, 0, 0, 8, 8);
      var d = cx.getImageData(0,0,8,8).data, r = 0, g = 0, b = 0, n = 0;
      for(var i = 0; i < d.length; i += 4){ if(d[i+3] < 20) continue; r += d[i]; g += d[i+1]; b += d[i+2]; n++; }
      if(!n) return out;
      r /= n; g /= n; b /= n;
      return { luma: 0.299*r + 0.587*g + 0.114*b, r: Math.round(r), g: Math.round(g), b: Math.round(b) };
    }catch(e){ return out; }
  }
  function twTerrainFolderTiles(folderId){
    var ids = Object.keys(project.tiles).filter(function(id){ return project.tiles[id].folderId === folderId; });
    var col = {}; ids.forEach(function(id){ col[id] = twTerrainTileColor(id); });
    ids.sort(function(a,b){ return col[a].luma - col[b].luma; });
    return ids.map(function(id){ return { id:id, color:col[id] }; });
  }
  function twTerrainDefaultPct(n){ return Math.max(1, Math.round(100 / Math.max(1, n))); }
  function twTerrainReadForm(){
    var g = function(id){ return document.getElementById(id); };
    terrainSettings.folderId = g('terrainFolder').value;
    terrainSettings.w = Math.max(1, Math.min(600, parseInt(g('terrainW').value) || 100));
    terrainSettings.h = Math.max(1, Math.min(600, parseInt(g('terrainH').value) || 100));
    terrainSettings.scale = Math.max(2, Math.min(80, parseInt(g('terrainScale').value) || 10));
    terrainSettings.jitter = Math.max(0, Math.min(100, parseInt(g('terrainJitter').value) || 0));
    terrainSettings.seed = parseInt(g('terrainSeed').value) || 1;
    terrainSettings.flip = g('terrainFlip').checked;
    terrainSettings.replace = g('terrainReplace').checked;
  }
  // Список тайлів форми з відсотками (з памʼяті налаштувань або порівну).
  function twTerrainCurrentTiles(){
    var list = twTerrainFolderTiles(terrainSettings.folderId);
    return list.map(function(t, k){
      var pct = terrainSettings.pcts[t.id];
      return { i: k, id: t.id, color: t.color, luma: t.color.luma, pct: (pct == null) ? twTerrainDefaultPct(list.length) : pct };
    });
  }

  // ---------- Вікно ----------
  function openTerrainModal(){
    var sel = document.getElementById('terrainFolder'); sel.innerHTML = '';
    project.tileFolders.forEach(function(f){
      var opt = document.createElement('option'); opt.value = f.id; opt.textContent = folderPathLabel(f.id);
      if(f.id === (terrainSettings.folderId || activeFolderId)) opt.selected = true;
      sel.appendChild(opt);
    });
    terrainSettings.folderId = sel.value;
    var g = function(id){ return document.getElementById(id); };
    g('terrainW').value = terrainSettings.w; g('terrainH').value = terrainSettings.h;
    g('terrainScale').value = terrainSettings.scale; g('terrainJitter').value = terrainSettings.jitter;
    g('terrainSeed').value = terrainSettings.seed; g('terrainFlip').checked = terrainSettings.flip; g('terrainReplace').checked = terrainSettings.replace;
    var lyr = getLayer(project.activeLayerId);
    g('terrainLayerName').textContent = lyr ? lyr.name : '';
    renderTerrainRows();
    terrainModal.style.display = 'flex';
  }
  function renderTerrainRows(){
    var box = document.getElementById('terrainRows'); box.innerHTML = '';
    var tiles = twTerrainCurrentTiles();
    if(!tiles.length){ box.innerHTML = '<div style="opacity:0.7; font-size:12px; padding:6px 0;">У цій папці нема тайлів.</div>'; drawTerrainPreview(); return; }
    tiles.forEach(function(t){
      var row = document.createElement('div'); row.style.cssText = 'display:flex; align-items:center; gap:8px; margin-bottom:6px;';
      var img = document.createElement('img'); img.src = project.tiles[t.id].dataURL; img.style.cssText = 'width:44px; height:26px; object-fit:contain; image-rendering:pixelated; background:#1b1e15; border:1px solid var(--line);';
      var rng = document.createElement('input'); rng.type = 'range'; rng.min = 0; rng.max = 100; rng.value = t.pct; rng.style.cssText = 'flex:1; min-width:0;';
      var lab = document.createElement('span'); lab.style.cssText = 'width:42px; text-align:right; font-size:12px;'; lab.textContent = t.pct + '%';
      rng.addEventListener('input', function(){ terrainSettings.pcts[t.id] = parseInt(rng.value) || 0; lab.textContent = rng.value + '%'; drawTerrainPreview(); });
      row.appendChild(img); row.appendChild(rng); row.appendChild(lab); box.appendChild(row);
    });
    drawTerrainPreview();
  }
  // Малий перегляд розкладки (кожна клітинка — квадратик середнього кольору тайла). На карті ця картинка виглядає повернутою на 45°.
  function drawTerrainPreview(){
    var cv = document.getElementById('terrainPreview'); if(!cv) return;
    twTerrainReadForm();
    var tiles = twTerrainCurrentTiles(), cx = cv.getContext('2d');
    cx.clearRect(0, 0, cv.width, cv.height);
    var pw = Math.min(terrainSettings.w, 120), ph = Math.min(terrainSettings.h, 120);
    var plan = twTerrainPlan({ W: pw, H: ph, scale: terrainSettings.scale, jitter: terrainSettings.jitter, seed: terrainSettings.seed, flip: false, tiles: tiles });
    if(!plan) return;
    var cs = Math.max(1, Math.floor(Math.min(cv.width / pw, cv.height / ph)));
    for(var r = 0; r < ph; r++) for(var c = 0; c < pw; c++){
      var col = tiles[plan.idx[r*pw + c]].color;
      cx.fillStyle = 'rgb(' + col.r + ',' + col.g + ',' + col.b + ')';
      cx.fillRect(c*cs, r*cs, cs, cs);
    }
  }

  // ---------- Застосування: розкласти траву в області навколо центру екрана на активному шарі ----------
  function applyTerrain(){
    twTerrainReadForm();
    var lyr = getLayer(project.activeLayerId);
    if(!lyr){ return; }
    if(lyr.locked){ toast(t('toastLayerLocked')); return; }
    var tiles = twTerrainCurrentTiles();
    if(!tiles.length){ toast(t('toastFolderEmpty')); return; }
    var W = terrainSettings.w, H = terrainSettings.h, N = W*H;
    if(N > 60000 && !confirm('Буде створено близько ' + N + ' тайлів. Продовжити?')) return;
    var plan = twTerrainPlan({ W: W, H: H, scale: terrainSettings.scale, jitter: terrainSettings.jitter, seed: terrainSettings.seed, flip: terrainSettings.flip, tiles: tiles });
    if(!plan){ toast('Усі відсотки нульові'); return; }
    // Куди: область W×H клітинок з центром у центрі екрана
    var rc = wrap.getBoundingClientRect(), cw = screenToWorld(rc.width/2, rc.height/2), cc = worldToCell(cw.x, cw.y);
    var c0 = Math.round(cc.c - W/2), r0 = Math.round(cc.r - H/2);
    pushUndo();
    var removed = 0;
    if(terrainSettings.replace){ // прибрати лише траву цієї ж папки на цьому шарі в цій області (будинки й решту не чіпаємо)
      var ids = new Set(tiles.map(function(t0){ return t0.id; }));
      var before = project.placements.length;
      project.placements = project.placements.filter(function(p){
        if(p.layerId !== project.activeLayerId || !ids.has(p.tileId)) return true;
        var g = worldToCell(p.x, p.y), c = Math.round(g.c), r = Math.round(g.r);
        return !(c >= c0 && c < c0 + W && r >= r0 && r < r0 + H);
      });
      removed = before - project.placements.length;
    }
    var z = newPlacementZ(project.activeLayerId);
    var _sf0 = project.placements.length;
    for(var r = 0; r < H; r++) for(var c = 0; c < W; c++){
      var q = r*W + c, w = cellToWorld(c0 + c, r0 + r);
      project.placements.push({
        id: 'p' + (placeIdCounter++), tileId: tiles[plan.idx[q]].id, x: px(w.x), y: px(w.y), z: z,
        layerId: project.activeLayerId, scaleX: 1, scaleY: 1, flipX: plan.flip[q] === 1
      });
    }
    stampFloorFrom(_sf0);
    render(); saveActiveProject();
    toast('🌱 Трава: ' + N + ' тайлів' + (removed ? ' (замінено ' + removed + ')' : ''));
  }

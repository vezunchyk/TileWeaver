// Накладки «тінь на обʼєкті» (js/ui/selection-panel.js, syncShadowOverlays) з імітацією canvas. Запуск: node tests/test-shadow-overlay.js
const vm = require('vm'), fs = require('fs');
const ctx = { console, Map, Math, Object, Array, String, Number, Infinity, parseInt, isFinite, Uint8ClampedArray, JSON };
ctx.window = ctx; vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(__dirname + '/../js/' + f, 'utf8'), ctx);
// --- мінімальний canvas: піксельний буфер, drawImage (найближчий сусід, без віддзеркалень), getImageData/putImageData ---
class Img { constructor(w, h, fill){ this.naturalWidth = w; this.naturalHeight = h; this.complete = true; this.pix = new Uint8ClampedArray(w * h * 4); for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(!fill || fill(x, y)){ const i = (y * w + x) * 4; this.pix[i] = 24; this.pix[i+1] = 18; this.pix[i+2] = 14; this.pix[i+3] = 200; } } set src(v){ this._src = v; if(this.onload) this.onload(); } get src(){ return this._src; } }
function mkcv(w, h){
  const cv = { width: w, height: h, pix: new Uint8ClampedArray(w * h * 4), toDataURL(){ return 'data:stub;' + cv.pix.reduce((a, b) => a + b, 0); },
    getContext(){ return { imageSmoothingEnabled: false, translate(){}, scale(){}, save(){}, restore(){},
      drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh){ for(let y = 0; y < dh; y++) for(let x = 0; x < dw; x++){ const ux = Math.floor(sx + x * sw / dw), uy = Math.floor(sy + y * sh / dh), ox = Math.round(dx) + x, oy = Math.round(dy) + y; if(ox < 0 || oy < 0 || ox >= cv.width || oy >= cv.height) continue; for(let c = 0; c < 4; c++) cv.pix[(oy * cv.width + ox) * 4 + c] = img.pix[(uy * img.naturalWidth + ux) * 4 + c]; } },
      getImageData: () => ({ data: cv.pix }), createImageData: (w2, h2) => ({ data: new Uint8ClampedArray(w2 * h2 * 4) }), putImageData(id){ cv.pix.set(id.data); } }; } };
  return cv;
}
ctx.document = { createElement: () => mkcv(1, 1), getElementById: () => null };
ctx.document.createElement = () => { const c = mkcv(1, 1); const real = c.getContext; Object.defineProperty(c, 'width', { get(){ return c._w || 1; }, set(v){ c._w = v; c.pix = new Uint8ClampedArray((c._w || 1) * (c._h || 1) * 4); } }); Object.defineProperty(c, 'height', { get(){ return c._h || 1; }, set(v){ c._h = v; c.pix = new Uint8ClampedArray((c._w || 1) * (c._h || 1) * 4); } }); return c; };
ctx.Image = Img; ctx.t = k => k; ctx.render = () => {}; ctx.scheduleRender = () => {};
load('sort.js'); load('shadow-cast.js');
ctx.project = { tiles: {
    crate: Object.assign(new Img(0, 0), {}), }, layers: [{ id: 'A', level: 0 }], placements: [], collisions: [], lightDir: 'ne' };
const tile = (name, w, h, extra) => Object.assign({ name, img: new Img(w, h), dataURL: 'x', folderId: null, pivotX: 0.5, pivotY: 1 }, extra || {});
ctx.project.tiles = { crate: tile('crate', 40, 50), shd: tile('shadow_x', 200, 120, { autoShadow: true, pivotX: 0, pivotY: 0 }), tree: tile('tree', 30, 60) };
ctx.gridAnchorOffset = () => ({ x: 0, y: 0 }); ctx.hasVariableFrames = () => false;
ctx.placementBBox = p => { const t = ctx.project.tiles[p.tileId], pv = { x: t.pivotX, y: t.pivotY }, w = t.img.naturalWidth * p.scaleX, h = t.img.naturalHeight * p.scaleY, x0 = p.x - w * pv.x, y0 = p.y - h * pv.y; return { x0, y0, x1: x0 + w, y1: y0 + h, w, h, pv }; };
ctx.drawClass = p => (p.shadowOn !== undefined ? p.shadowCls : 2);
ctx.layerInfoOf = id => ({ level: 0, li: 0 }); ctx.pvSy = p => p.y;
ctx.SH_DIRS = { nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };
ctx.mode = 'pan'; ctx.resizeData = null; ctx.placementsEpoch = 1; ctx.shLevels = new Map(); ctx.shCache = null;
ctx.CLS = ctx.SortRules.CLS;
vm.runInContext(fs.readFileSync(__dirname + '/../js/ui/selection-panel.js', 'utf8'), ctx);
let fails = 0; const eq = (n, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp); if(!ok) fails++; console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n     got ' + JSON.stringify(got) + ' exp ' + JSON.stringify(exp))); };
const B = { scaleX: 1, scaleY: 1, flipX: false, flipY: false, z: 1, layerId: 'A' };
const tree = Object.assign({ id: 'tr', tileId: 'tree', x: 60, y: 200 }, B);
const crate = Object.assign({ id: 'cr', tileId: 'crate', x: 140, y: 150 }, B);   // основа x120..160, y(150-?)..150
const sh = Object.assign({ id: 'sh1', tileId: 'shd', x: 40, y: 60, shadowOf: 'tr', shadowCfg: { shape: 'silhouette', len: 1, opacity: 0.45, soft: 1 } }, B);
ctx.project.placements = [tree, crate, sh];
ctx.project.collisions = [{ id: 'c1', shape: 'rect', x0: 120, y0: 130, x1: 160, y1: 150, type: 'solid', level: 0 }];
const sync = () => { ctx.shCache = { arr: ctx.project.placements, len: 3, epoch: ctx.placementsEpoch, map: { tr: tree, cr: crate, sh1: sh }, shadows: [sh] }; ctx.syncShadowOverlays(false); };
sync();
eq('одна накладка на приймач із колізією', ctx.shOverlays.length, 1);
const ov = ctx.shOverlays[0];
eq('накладка привʼязана до приймача й тіні', [ov.shadowOn, ov.shadowSrc, ov.derived], ['cr', 'sh1', true]);
eq('клас і лінія сортування приймача (+0.01)', [ov.shadowCls, ov.shadowY], [2, 150.01]);
eq('накладка лежить у рамці спрайта приймача', [ov.x, ov.y], [120, 100]);
const tl = ctx.project.tiles[ov.tileId];
eq('тайл накладки похідний і не потрапляє в палітру', [tl.derived, tl.autoShadow, tl.pivotX, tl.pivotY], [true, true, 0, 0]);
eq('у накладці є темні пікселі', tl.img && tl.dataURL.indexOf('data:stub;') === 0 && !tl.dataURL.endsWith(';0'), true);
sync();
eq('без змін той самий обʼєкт накладки (кеш)', ctx.shOverlays[0], ov);
// приймач без колізії — накладки нема
ctx.project.collisions = []; ctx.placementsEpoch++; sync();
eq('колізії немає — накладки немає, тайл прибрано', [ctx.shOverlays.length, ctx.project.tiles[ov.tileId]], [0, undefined]);
// власна колізія тіні-батька не дає накладки
ctx.project.collisions = [{ id: 'c2', shape: 'rect', x0: 45, y0: 190, x1: 75, y1: 200, type: 'solid', level: 0 }]; ctx.placementsEpoch++; sync();
eq('колізія самого обʼєкта-джерела тінь не приймає', ctx.shOverlays.length, 0);
// колізія іншого рівня не береться
ctx.project.collisions = [{ id: 'c3', shape: 'rect', x0: 120, y0: 130, x1: 160, y1: 150, type: 'solid', level: 1 }]; ctx.placementsEpoch++; sync();
eq('колізія іншого рівня не береться', ctx.shOverlays.length, 0);
// тригер не є приймачем
ctx.project.collisions = [{ id: 'c4', shape: 'rect', x0: 120, y0: 130, x1: 160, y1: 150, type: 'trigger', level: 0 }]; ctx.placementsEpoch++; sync();
eq('тригер — не приймач', ctx.shOverlays.length, 0);
// світло se: передня грань не затінюється, але верх — так
ctx.project.collisions = [{ id: 'c1', shape: 'rect', x0: 120, y0: 130, x1: 160, y1: 150, type: 'solid', level: 0 }]; ctx.project.lightDir = 'se'; ctx.placementsEpoch++; sync();
eq('світло se: тінь лягає лише на верх приймача (накладка є)', ctx.shOverlays.length, 1);
// перетягування: нічого не перераховуємо, накладки ховаємо
ctx.project.lightDir = 'ne'; ctx.placementsEpoch++; sync();
const n1 = ctx.shOverlays.length; ctx.mode = 'dragMove'; ctx.placementsEpoch++; sync();
eq('під час перетягування накладки позначено застарілими', [n1, ctx.visibleOverlays({ cr: 1 })], [1, null]);
ctx.mode = 'pan'; ctx.placementsEpoch++; sync();
eq('після перетягування накладки знову видно', ctx.visibleOverlays({ cr: 1 }).length, 1);
eq('приймач поза кадром — накладку не малюємо', ctx.visibleOverlays({ other: 1 }), null);
// експорт
const ex = ctx.overlaysForExport({ A: 3 });
eq('експорт: накладки з рівнем шару приймача', [ex.length, ex[0].level, ex[0].shadowOn], [1, 3, 'cr']);
eq('експорт не мутує накладки в памʼяті', ctx.shOverlays[0].level, undefined);
// прибрали останню тінь — накладки зникли
ctx.shCache = { arr: ctx.project.placements, len: 3, epoch: ++ctx.placementsEpoch, map: {}, shadows: [] }; ctx.syncShadowOverlays(false);
eq('тіней немає — накладок немає', [ctx.shOverlays.length, Object.keys(ctx.project.tiles).filter(k => ctx.project.tiles[k].derived).length], [0, 0]);
console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);

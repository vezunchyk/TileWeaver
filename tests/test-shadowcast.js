// Тінь на сусідньому обʼєкті (js/shadow-cast.js): грані приймача, верх, видимість. Запуск: node tests/test-shadowcast.js
const SC = require('../js/shadow-cast.js');
let fails = 0; const eq = (n, got, exp) => { const ok = got === exp; if(!ok) fails++; console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n     got ' + got + ' exp ' + exp)); };
const img = (x0, y0, w, h, fill) => { const data = new Uint8ClampedArray(w * h * 4); for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ if(fill(x + x0, y + y0)){ const i = (y * w + x) * 4; data[i] = 24; data[i+1] = 18; data[i+2] = 14; data[i+3] = 200; } } return { x0, y0, w, h, data }; };
const at = (r, x, y) => r.data[((y - r.y0) * r.w + (x - r.x0)) * 4 + 3];
// приймач: коробка, основа x100..140, y100..120, висота 30 -> спрайт x100..140, y70..120 суцільний
const rec = img(100, 60, 40, 70, (x, y) => x >= 100 && x < 140 && y >= 70 && y < 120);
const poly = [{ x:100, y:100 }, { x:140, y:100 }, { x:140, y:120 }, { x:100, y:120 }];
const ground = img(0, 0, 300, 200, () => true);           // тінь залила всю землю
// ---- світло так, що тінь іде ВГОРУ екраном (ne): передня (нижня) грань видна й затінена ----
let r = SC.cast({ sh:ground, rec, poly, dir:[1, -1], k:1 });
eq('верх коробки визначено автоматично (30 px)', r.top, 30);
eq('ne: передня грань затінена (піксель біля низу)', at(r, 120, 119), 200);
eq('ne: передня грань затінена (піксель на половині висоти)', at(r, 120, 100 + 5), 200);
const notch = img(100, 60, 40, 70, (x, y) => x >= 100 && x < 140 && y >= 70 && y < 120 && !(x >= 115 && x < 125));
const rn = SC.cast({ sh:ground, rec:notch, poly, dir:[1, -1], k:1 });
eq('ne: де спрайт приймача прозорий — тінь не малюється', at(rn, 120, 110) === 0 && at(rn, 110, 110) === 200, true);
eq('ne: над приймачем (повітря) тінь не малюється', at(r, 120, 65), 0);
// тінь лише на правій частині землі: ліва частина передньої грані без тіні (h·k зсуває вправо)
const half = img(0, 0, 300, 200, (x) => x >= 125);
r = SC.cast({ sh:half, rec, poly, dir:[1, -1], k:1 });
eq('ne: тінь є лише там, де промінь її несе (праворуч)', at(r, 135, 115) > 0 && at(r, 102, 119) === 0, true);
// k = 2: тінь довша — на грані вона лізе вдвічі «швидше» по горизонталі, піксель на висоті h бере землю за 2h
r = SC.cast({ sh:img(0, 0, 300, 200, (x, y) => x >= 160), rec, poly, dir:[1, -1], k:2 });
eq('довша тінь (k=2): на висоті 20 піксель x=120 бере землю x=160', at(r, 120, 99) > 0, true);
eq('довша тінь (k=2): нижче (h=5) землі x=130 ще немає тіні', at(r, 120, 114), 0);
// ---- світло se (тінь іде ВНИЗ): передня грань НЕ затінюється (промінь б'є в задню), лише верх ----
r = SC.cast({ sh:ground, rec, poly, dir:[1, 1], k:1 });
eq('se: передня грань не затінюється', at(r, 120, 119), 0);
eq('se: верх приймача затінений', at(r, 120, 80), 200);
// ---- висока тінь, низький приймач: коробка висотою 10 ----
const low = img(100, 90, 40, 40, (x, y) => x >= 100 && x < 140 && y >= 90 && y < 120);
r = SC.cast({ sh:ground, rec:low, poly, dir:[1, -1], k:1 });
eq('низький приймач: верх 10 px', r.top, 10);
eq('низький приймач: грань затінена', at(r, 120, 118), 200);
// ---- нічого не лягає ----
eq('тінь далеко від приймача: null', SC.cast({ sh:img(0, 0, 50, 50, () => true), rec, poly, dir:[1, -1], k:1 }), null);
eq('k = 0: null', SC.cast({ sh:ground, rec, poly, dir:[1, -1], k:0 }), null);
// ---- форми колізій ----
eq('rect -> 4 точки', SC.shapePoly({ shape:'rect', x0:5, y0:1, x1:1, y1:9 }).length, 4);
eq('circle -> багатокутник', SC.shapePoly({ shape:'circle', x:0, y:0, r:10 }).length, 20);
eq('poly копіюється', SC.shapePoly({ shape:'poly', pts:[{x:0,y:0},{x:1,y:0},{x:0,y:1}] }).length, 3);
// ---- ромбовидна основа (як «Ноги» з ізо-текстури) ----
const dia = [{ x:120, y:100 }, { x:140, y:110 }, { x:120, y:120 }, { x:100, y:110 }];
r = SC.cast({ sh:ground, rec, poly:dia, dir:[1, -1], k:1 });
eq('ромб, ne: є тінь на гранях/верху', r && r.px > 0, true);
r = SC.cast({ sh:ground, rec, poly:dia, dir:[1, 1], k:1 });
eq('ромб, se: передні грані (вниз) не затінюються', at(r, 120, 119), 0);
console.log(fails ? 'FAILS: ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);

/* js/sort.js — ЄДИНЕ правило порядку малювання. Без DOM і без залежностей від редактора:
   цей самий файл підключає гра, тож карта малюється однаково в редакторі й у грі.

   Об'єкт для сортування (item): { cls, level, y, li, n }
     level — РІВЕНЬ ШАРУ, на якому лежить об'єкт (число, може бути від'ємним; задається в налаштуваннях шару).
             Вищий рівень завжди малюється НАД нижчим, що б там не було з тегами та y.
     cls   — клас з тега: ПІДЛОГА / ТІНЬ / (без тега) СТОЯЧИЙ / БАЛКА (над об'єктами)
     y     — лінія сортування = Y точки привʼязки (pivot) на карті
     li    — позиція шару в списку шарів (лише для рівності)
     n     — номер у масиві розміщень (лише для рівності: хто пізніше поставлений, той зверху)

   Правило (єдине, без винятків, групи й поверхи групи на порядок НЕ впливають):
     рівень -> клас (тег) -> y -> позиція шару -> номер.
   Поверх групи (будинку) потрібен тільки для ховання верхніх поверхів і дахів та для переходів. */
(function(root){
  var CLS = { FLOOR:0, SHADOW:1, STAND:2, OVER:3 };

  function norm(v){ return typeof v === 'string' ? v.trim().toLowerCase() : ''; }

  // Тег (на розміщенні, тайлі чи папці) -> клас. -1 = тегу немає.
  function classFromTag(v){
    v = norm(v);
    if(v === 'підлога' || v === 'floor') return CLS.FLOOR;
    if(v === 'тінь' || v === 'shadow') return CLS.SHADOW;
    if(v === 'балка' || v === 'над гравцем' || v === 'over') return CLS.OVER;
    return -1;
  }

  // Рівень шару: число (може бути від'ємним). Шар без рівня = 0.
  function layerLevel(l){ return (l && typeof l.level === 'number' && isFinite(l.level)) ? l.level : 0; }

  function compare(a, b){
    return (a.level - b.level) || (a.cls - b.cls) || (a.y - b.y) || (a.li - b.li) || (a.n - b.n);
  }
  function sortItems(items){ return items.sort(compare); }

  // ---- Лінія сортування (2 точки) --------------------------------------------------------------
  // Тайл із увімкненою лінією (tile.sortLine = {on, ax, ay, bx, by}) має не одну точку сортування, а відрізок A-B.
  // Точки задані ЧАСТКАМИ зображення (0..1 по ширині й висоті кадру, як pivotX/Y; можуть виходити за 0..1).
  // Компаратор лишається звичайним (одне число y на об'єкт), тож порядок завжди коректний:
  //   * проти персонажа y = висота лінії в точці x ніг персонажа (за краями відрізка — висота найближчого кінця);
  //   * між об'єктами (і в редакторі без персонажа) y = середина відрізка.
  // g — геометрія малювання розміщення: { pcx, pcy (pivot у світі), bw, bh (розмір у світі), pvx, pvy (pivot, частки),
  //   rot (радіани), flipX, flipY, skewX } — ті самі числа, якими render()/GameCore.drawParams малюють картинку.
  function lineNum(v){ return typeof v === 'number' && isFinite(v); }
  function lineActive(tile){ var l = tile && tile.sortLine; return !!(l && l.on && lineNum(l.ax) && lineNum(l.ay) && lineNum(l.bx) && lineNum(l.by)); }
  function linePointWorld(g, fx, fy){
    var lx = (fx - g.pvx) * g.bw, ly = (fy - g.pvy) * g.bh;
    lx = lx + (g.skewX || 0) * ly;                    // skew, потім віддзеркалення, потім поворот — як у render()
    if(g.flipX) lx = -lx; if(g.flipY) ly = -ly;
    var c = Math.cos(g.rot || 0), s = Math.sin(g.rot || 0);
    return { x: g.pcx + c * lx - s * ly, y: g.pcy + s * lx + c * ly };
  }
  function lineWorld(line, g){
    var a = linePointWorld(g, line.ax, line.ay), b = linePointWorld(g, line.bx, line.by);
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  }
  function lineMidY(w){ return (w.ay + w.by) / 2; }
  function lineYAt(w, x){
    var dx = w.bx - w.ax;
    if(Math.abs(dx) < 1e-6) return (w.ay + w.by) / 2;       // майже вертикальний відрізок — середина
    var t = (x - w.ax) / dx; t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return w.ay + t * (w.by - w.ay);
  }

  var api = { CLS: CLS, classFromTag: classFromTag, layerLevel: layerLevel, compare: compare, sortItems: sortItems,
              lineActive: lineActive, lineNum: lineNum, linePointWorld: linePointWorld, lineWorld: lineWorld, lineMidY: lineMidY, lineYAt: lineYAt };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SortRules = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

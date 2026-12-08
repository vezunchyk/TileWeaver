/* js/sort.js — ЄДИНЕ правило порядку малювання. Без DOM і без залежностей від редактора:
   цей самий файл підключає гра, тож карта малюється однаково в редакторі й у грі.

   Об'єкт для сортування (item): { cls, group, floor, y, z, n }
     cls   — клас з тега: ПІДЛОГА / ТІНЬ / (без тега) СТОЯЧИЙ / НАД ГРАВЦЕМ (балка)
     group — група (будинок) або null. Поверх мають лише тайли з групою.
     floor — поверх у групі (дах = 1000). Для тайла без групи не використовується.
     y     — лінія сортування = Y точки привʼязки (pivot) на карті
     z, n  — рівність: z, потім номер розміщення

   Правила:
     1. Без групи: тег, потім y.            (земля під усім, «балка» над усім, решта за y)
     2. Тайл групи проти тайлів ПОЗА його групою (і інших груп): лише y. Його тег і поверх тут не діють.
     3. Тайли однієї групи між собою: поверх, потім тег, потім y.
   Щоб правила 2 і 3 не давали «кола», тайл групи для сторонніх має ефективний y = макс. y серед нього і
   всіх тайлів групи перед ним (у порядку правила 3). Див. sortItems. */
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

  // Крок 1: загальний порядок. Тайл групи для всіх, хто поза групою, — звичайний стоячий (лише y).
  function globalCompare(a, b){
    var ca = a.group ? CLS.STAND : a.cls, cb = b.group ? CLS.STAND : b.cls;
    return (ca - cb) || (a.y - b.y) || (a.z - b.z) || (a.n - b.n);
  }
  // Крок 2: порядок усередині групи — поверх, тег, y.
  function groupCompare(a, b){
    return (a.floor - b.floor) || (a.cls - b.cls) || (a.y - b.y) || (a.z - b.z) || (a.n - b.n);
  }
  // Порівняння двох об'єктів (для вибору верхнього під пальцем тощо)
  function compare(a, b){ return (a.group && a.group === b.group) ? groupCompare(a, b) : globalCompare(a, b); }

  // Єдине сортування. Тайли групи спершу впорядковуються між собою (поверх, тег, y). Далі кожен тайл групи
  // отримує ефективний y = найбільший y серед нього і всіх тайлів групи ПЕРЕД ним у цьому порядку.
  // Сторонній об'єкт порівнюється з тайлом групи за цим ефективним y. Тому сторонній об'єкт
  // стає перед першим тайлом групи, який ближчий до глядача (більший y), і під усіма наступними (вищі поверхи).
  // Порядок усередині групи не ламається ніколи, а стіна ближча за персонажа завжди над ним.
  function sortItems(items){
    var groups = new Map();
    items.forEach(function(it){
      if(it.group){ var l = groups.get(it.group); if(!l) groups.set(it.group, l = []); l.push(it); }
      else { it._sy = it.y; it._gi = 0; }
    });
    groups.forEach(function(list){
      list.sort(groupCompare);
      var m = -Infinity;
      list.forEach(function(it, k){ if(it.y > m) m = it.y; it._sy = m; it._gi = k; });
    });
    items.sort(function(a, b){
      var ca = a.group ? CLS.STAND : a.cls, cb = b.group ? CLS.STAND : b.cls;
      var ga = a.group ? String(a.group) : '', gb = b.group ? String(b.group) : '';
      return (ca - cb) || (a._sy - b._sy) || ((a.group ? 0 : 1) - (b.group ? 0 : 1)) ||
             (ga < gb ? -1 : ga > gb ? 1 : 0) || (a._gi - b._gi) || (a.z - b.z) || (a.n - b.n);
    });
    return items;
  }

  // Підйом поверху вгору (px): H*(floor-1). Те саме рахує гра при малюванні.
  function liftY(floor, H){ var f = Math.max(1, Math.floor(floor || 1)); return (H > 0 ? H : 64) * (f - 1); }

  var api = { liftY: liftY, CLS: CLS, classFromTag: classFromTag, compare: compare, sortItems: sortItems };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SortRules = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

/* js/sort.js — ЄДИНЕ правило порядку малювання. Без DOM і без залежностей від редактора:
   цей самий файл підключає гра, тож карта малюється однаково в редакторі й у грі.

   Об'єкт для сортування (item): { cls, y, floor, z, n }
     cls   — клас малювання (SortRules.CLS)
     y     — лінія сортування = Y точки привʼязки (pivot) об'єкта на карті
     floor — поверх (дах: 1000)
     z     — «Order in Layer», лише для рівності
     n     — порядковий номер (стабільність)

   Порядок:
     1. Клас:  ПІДЛОГА (земля) < ТІНЬ < ПІДЛОГА БУДИНКУ (має group) < СТОЯЧІ (разом з персонажем) < НАД ГРАВЦЕМ < ДАХ
        (підлога будинку над тінями: тінь від дерева чи від самого будинку не лягає всередину кімнати)
     2. ПІДЛОГА, ТІНЬ, ПІДЛОГА БУДИНКУ: поверх, потім y
     3. СТОЯЧІ, НАД ГРАВЦЕМ, ДАХ: лінія y, при рівній — поверх, потім z, потім номер
   Тобто дерево перед будинком (більший y) перекриває і перший, і другий поверхи без жодних хаків. */
(function(root){
  var CLS = { FLOOR:0, SHADOW:1, HFLOOR:2, STAND:3, OVER:4, ROOF:5 };

  function norm(v){ return typeof v === 'string' ? v.trim().toLowerCase() : ''; }

  // Тег (на розміщенні, тайлі чи папці) -> клас. -1 = тегу немає.
  function classFromTag(v){
    v = norm(v);
    if(v === 'підлога' || v === 'floor') return CLS.FLOOR;
    if(v === 'тінь' || v === 'shadow') return CLS.SHADOW;
    if(v === 'балка' || v === 'над гравцем' || v === 'over') return CLS.OVER;
    return -1;
  }

  function compare(a, b){
    if(a.cls !== b.cls) return a.cls - b.cls;
    if(a.cls === CLS.FLOOR || a.cls === CLS.SHADOW || a.cls === CLS.HFLOOR){
      return (a.floor - b.floor) || (a.y - b.y) || (a.z - b.z) || (a.n - b.n);
    }
    return (a.y - b.y) || (a.floor - b.floor) || (a.z - b.z) || (a.n - b.n);
  }

  function sortItems(items){ return items.sort(compare); }

  // Підйом поверху вгору (px): H*(floor-1). Те саме рахує гра при малюванні.
  function liftY(floor, H){ var f = Math.max(1, Math.floor(floor || 1)); return (H > 0 ? H : 64) * (f - 1); }

  var api = { liftY: liftY, CLS: CLS, classFromTag: classFromTag, compare: compare, sortItems: sortItems };
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SortRules = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

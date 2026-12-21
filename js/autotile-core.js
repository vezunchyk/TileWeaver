/* js/autotile-core.js — Автотайлінг «2 матеріали, 14 переходів» (вершинний набір, як Wang/Rule Tile в Unity).
   Без DOM: чиста логіка, тестується в node (tests/test-autotile.js).

   Модель. Група має два матеріали: ОСНОВА (base, на ній лежать переходи) і НАКЛАДКА (over, вона «розростається»).
   У кожного ромба-клітинки 4 вершини: N=1, E=2, S=4, W=8. Вершина «зайнята накладкою», якщо до неї торкається хоч
   одна клітинка-накладка. Клітинка основи отримує тайл за маскою своїх 4 вершин: 0 — основа, 15 — накладка,
   решта 14 комбінацій — тайли переходів (corner / edge / inner / diag). Клітинки накладки не змінюються.
   Сітка ізометрична: центр клітинки x = (c − r)·hw, y = (c + r)·hh, тож c+1 — це «південний схід» на екрані, r+1 — «південний захід». */
(function(root){
  var V = { N:1, E:2, S:4, W:8 };
  // Яка комбінація зайнятих накладкою вершин відповідає слоту (за назвою тайла у твоєму наборі):
  //   corner_X — зайнята лише вершина X; edge_XY — дві сусідні; diag_EW / diag_NS — дві протилежні;
  //   inner_X — вільна лише вершина X (зайняті три інші).
  var SLOT_MASK = {
    corner_N:1, corner_E:2, corner_S:4, corner_W:8,
    edge_NE:3, edge_SE:6, edge_SW:12, edge_NW:9,
    inner_N:14, inner_E:13, inner_S:11, inner_W:7,
    diag_EW:10, diag_NS:5
  };
  var SLOT_KEYS = ['corner_N','corner_E','corner_S','corner_W','edge_NE','edge_SE','edge_SW','edge_NW','inner_N','inner_E','inner_S','inner_W','diag_EW','diag_NS'];
  var MASK_SLOT = {}; SLOT_KEYS.forEach(function(k){ MASK_SLOT[SLOT_MASK[k]] = k; });
  // Клітинки (dc, dr), що торкаються кожної вершини клітинки (c, r), включно з нею самою.
  var VERTEX_CELLS = {
    N:[[0,0],[0,-1],[-1,0],[-1,-1]], E:[[0,0],[0,-1],[1,0],[1,-1]],
    S:[[0,0],[1,0],[0,1],[1,1]],     W:[[0,0],[-1,0],[0,1],[-1,1]]
  };
  var NAME_RE = /(corner|edge|inner|diag)[^a-z]*(ne|se|sw|nw|ew|ns|n|e|s|w)(?![a-z])/g;

  // Ключ слота за назвою тайла: «trans_corner_N», «asphalt_grass_edge_NE», «innerS», «DiagEW» → corner_N, edge_NE, inner_S, diag_EW.
  function slotFromName(name){
    var s = String(name || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(), m;
    NAME_RE.lastIndex = 0;
    while((m = NAME_RE.exec(s))){
      if(m.index > 0 && /[a-z]/.test(s.charAt(m.index - 1))) continue; // «knowledge» не є «edge»
      var key = m[1] + '_' + m[2].toUpperCase();
      if(SLOT_MASK[key] !== undefined) return key;
    }
    return null;
  }
  // list: [{id, name}] → { t:{слот: id}, found:n }. Дублікат слота: лишається перший за алфавітом назви.
  function assignByNames(list){
    var t = {}, names = {};
    list.forEach(function(it){
      var k = slotFromName(it.name); if(!k) return;
      if(t[k] === undefined || String(it.name) < names[k]){ t[k] = it.id; names[k] = String(it.name); }
    });
    return { t:t, found:Object.keys(t).length };
  }
  function missingSlots(g){
    return SLOT_KEYS.filter(function(k){ return !(g && g.t && g.t[k]); });
  }
  function isComplete(g){
    return !!(g && g.base && g.over && g.base !== g.over && missingSlots(g).length === 0);
  }
  // Маска зайнятих накладкою вершин клітинки (c, r); isOver(c, r) → true, якщо там клітинка-накладка.
  function maskAt(isOver, c, r){
    var m = 0;
    for(var v in V){
      var cells = VERTEX_CELLS[v];
      for(var i = 0; i < cells.length; i++){ if(isOver(c + cells[i][0], r + cells[i][1])){ m |= V[v]; break; } }
    }
    return m;
  }
  function tileForMask(g, mask){
    if(mask === 0) return g.base;
    if(mask === 15) return g.over;
    return (g.t && g.t[MASK_SLOT[mask]]) || null;
  }
  // Матеріал клітинки з тайлом tileId: 'A' — основа (чиста або з переходом), 'B' — накладка, null — тайл не з групи.
  // squeezed — клітинка основи, яку накладка перекрила повністю (її тайл = накладка, але матеріал лишається основою).
  function materialOf(g, tileId, squeezed){
    if(!tileId) return null;
    if(tileId === g.over) return squeezed ? 'A' : 'B';
    if(tileId === g.base) return 'A';
    if(g.t) for(var k in g.t){ if(g.t[k] === tileId) return 'A'; }
    return null;
  }
  // cells: [[c, r], …]; matAt(c, r) → 'A' | 'B' | null. Повертає { changes:[{c, r, tileId, mask}], missing:n }.
  function plan(g, cells, matAt){
    var changes = [], missing = 0;
    var isOver = function(c, r){ return matAt(c, r) === 'B'; };
    cells.forEach(function(cr){
      if(matAt(cr[0], cr[1]) !== 'A') return;
      var mask = maskAt(isOver, cr[0], cr[1]), tid = tileForMask(g, mask);
      if(!tid){ missing++; return; }
      changes.push({ c:cr[0], r:cr[1], tileId:tid, mask:mask });
    });
    return { changes:changes, missing:missing };
  }
  var api = { SLOT_KEYS:SLOT_KEYS, SLOT_MASK:SLOT_MASK, MASK_SLOT:MASK_SLOT, VERTEX_CELLS:VERTEX_CELLS, slotFromName:slotFromName,
              assignByNames:assignByNames, missingSlots:missingSlots, isComplete:isComplete, maskAt:maskAt, tileForMask:tileForMask,
              materialOf:materialOf, plan:plan };
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.AutotileCore = api;
})(typeof window !== 'undefined' ? window : this);

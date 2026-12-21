// Автотайлінг «2 матеріали, 14 переходів» (js/autotile-core.js): назви → слоти, маски вершин, план змін. Запуск: node tests/test-autotile.js
const AC = require('../js/autotile-core.js');
let fails = 0; const eq = (n, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp); if(!ok) fails++; console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n     got ' + JSON.stringify(got) + ' exp ' + JSON.stringify(exp))); };

// ---- назви файлів → слоти ----
eq('trans_corner_N', AC.slotFromName('trans_corner_N'), 'corner_N');
eq('trans_edge_SE.png', AC.slotFromName('trans_edge_SE.png'), 'edge_SE');
eq('asphalt_grass_inner_W', AC.slotFromName('asphalt_grass_inner_W'), 'inner_W');
eq('diag_EW', AC.slotFromName('diag_EW'), 'diag_EW');
eq('camelCase: grassEdgeNW', AC.slotFromName('grassEdgeNW'), 'edge_NW');
eq('без роздільника: cornerS', AC.slotFromName('cornerS'), 'corner_S');
eq('регістр не важливий: TRANS_DIAG_ns', AC.slotFromName('TRANS_DIAG_ns'), 'diag_NS');
eq('edge_N — такого слота нема', AC.slotFromName('edge_N'), null);
eq('corner_NE — такого слота нема', AC.slotFromName('corner_NE'), null);
eq('«knowledge_N» не edge', AC.slotFromName('knowledge_N'), null);
eq('«corner_north» не розпізнається', AC.slotFromName('corner_north'), null);
eq('звичайна текстура', AC.slotFromName('grass'), null);

// ---- 14 слотів = 14 різних масок, без чистих 0 і 15 ----
const masks = AC.SLOT_KEYS.map(k => AC.SLOT_MASK[k]);
eq('14 слотів', AC.SLOT_KEYS.length, 14);
eq('усі маски різні', new Set(masks).size, 14);
eq('немає масок 0 і 15', masks.some(m => m === 0 || m === 15), false);
eq('corner: одна зайнята вершина', AC.SLOT_KEYS.filter(k => k.startsWith('corner')).map(k => AC.SLOT_MASK[k]), [1, 2, 4, 8]);
eq('inner: одна вільна вершина (3 зайняті)', AC.SLOT_KEYS.filter(k => k.startsWith('inner')).map(k => AC.SLOT_MASK[k]), [14, 13, 11, 7]);

// ---- розпізнавання набору ----
const set = AC.SLOT_KEYS.map((k, i) => ({ id:'t' + i, name:'trans_' + k })).concat([{ id:'g', name:'grass' }, { id:'edge2', name:'trans_edge_NE_copy' }]);
const a = AC.assignByNames(set);
eq('знайдено 14', a.found, 14);
eq('дублікат слота: лишається перший за алфавітом (trans_edge_NE)', a.t.edge_NE, 't4');

// ---- маски клітинки: вершини, до яких торкається накладка ----
const over = (cells) => { const s = new Set(cells.map(x => x.join(','))); return (c, r) => s.has(c + ',' + r); };
// ізо: c+1 — південний схід, r+1 — південний захід; клітинка-сусід на півночі екрана = (c-1, r-1)
eq('нікого немає → 0', AC.maskAt(over([]), 5, 5), 0);
eq('накладка на півночі (c-1,r-1): зайнята лише вершина N', AC.maskAt(over([[4, 4]]), 5, 5), 1);
eq('накладка на сході (c+1,r-1): лише E', AC.maskAt(over([[6, 4]]), 5, 5), 2);
eq('накладка на півдні (c+1,r+1): лише S', AC.maskAt(over([[6, 6]]), 5, 5), 4);
eq('накладка на заході (c-1,r+1): лише W', AC.maskAt(over([[4, 6]]), 5, 5), 8);
eq('накладка на північному сході (c,r-1): вершини N і E', AC.maskAt(over([[5, 4]]), 5, 5), 3);
eq('накладка на південному сході (c+1,r): вершини E і S', AC.maskAt(over([[6, 5]]), 5, 5), 6);
eq('накладка на південному заході (c,r+1): S і W', AC.maskAt(over([[5, 6]]), 5, 5), 12);
eq('накладка на північному заході (c-1,r): W і N', AC.maskAt(over([[4, 5]]), 5, 5), 9);
eq('діагональ N+S (дві кутові клітинки): 5', AC.maskAt(over([[4, 4], [6, 6]]), 5, 5), 5);
eq('діагональ E+W: 10', AC.maskAt(over([[6, 4], [4, 6]]), 5, 5), 10);
eq('дві сусідні сторони SE і SW: inner_N (14 = E,S,W)', AC.maskAt(over([[6, 5], [5, 6]]), 5, 5), 14);
eq('накладка у самій клітинці: усі 4 вершини', AC.maskAt(over([[5, 5]]), 5, 5), 15);

// ---- план ----
const g = { id:'g1', base:'A', over:'B', t:{} }; AC.SLOT_KEYS.forEach(k => { g.t[k] = 'T_' + k; });
eq('група повна', AC.isComplete(g), true);
eq('група без слота — неповна', AC.isComplete(Object.assign({}, g, { t:Object.assign({}, g.t, { diag_NS:null }) })), false);
eq('однакові основа й накладка — неповна', AC.isComplete(Object.assign({}, g, { over:'A' })), false);
eq('tileForMask 0/15/3', [AC.tileForMask(g, 0), AC.tileForMask(g, 15), AC.tileForMask(g, 3)], ['A', 'B', 'T_edge_NE']);
eq('materialOf: основа, накладка, перехід, чужий', ['A', 'B', 'T_corner_N', 'X'].map(t => AC.materialOf(g, t)), ['A', 'B', 'A', null]);
eq('materialOf: накладка, перекрита основою (squeezed) = A', AC.materialOf(g, 'B', true), 'A');
// карта: ряд клітинок основи, у (5,5) — накладка
const mat = { '5,5':'B' }; for(let c = 3; c <= 7; c++) for(let r = 3; r <= 7; r++) if(!mat[c + ',' + r]) mat[c + ',' + r] = 'A';
const cells = []; for(let c = 3; c <= 7; c++) for(let r = 3; r <= 7; r++) cells.push([c, r]);
const p1 = AC.plan(g, cells, (c, r) => mat[c + ',' + r] || null);
const at = (c, r) => (p1.changes.find(x => x.c === c && x.r === r) || {}).tileId;
eq('навколо однієї накладки рівно 8 клітинок із переходами', p1.changes.filter(x => x.mask !== 0).length, 8);
eq('накладка (5,5) не змінюється', at(5, 5), undefined);
eq('клітинка на півночі від накладки (6,6)? — це її південь: вершина N', at(6, 6), 'T_corner_N');
eq('сусід по стороні (6,5) — edge_NW (вершини W і N)', at(6, 5), 'T_edge_NW');
eq('далека клітинка (3,3) лишається основою', at(3, 3), 'A');
// накладка зі «стисканням»: світла клітинка між двома темними з обох боків стає повністю накладкою
const mat2 = {}; for(let c = 0; c <= 4; c++) for(let r = 0; r <= 4; r++) mat2[c + ',' + r] = 'A'; mat2['1,2'] = 'B'; mat2['3,2'] = 'B';
const cells2 = []; for(let c = 0; c <= 4; c++) for(let r = 0; r <= 4; r++) cells2.push([c, r]);
const p2 = AC.plan(g, cells2, (c, r) => mat2[c + ',' + r] || null);
eq('між двома накладками (2,2): усі вершини зайняті → тайл накладки', (p2.changes.find(x => x.c === 2 && x.r === 2) || {}).tileId, 'B');
// ідемпотентність: після застосування і повторного плану змін нема
const after = Object.assign({}, mat2); p2.changes.forEach(ch => { after[ch.c + ',' + ch.r] = ch.tileId === 'B' ? 'SQ' : 'A'; });
const p3 = AC.plan(g, cells2, (c, r) => { const m = after[c + ',' + r]; return m === 'SQ' ? 'A' : (m || null); });
eq('повторний план дає ті самі тайли', p3.changes.map(x => x.tileId + '@' + x.c + ',' + x.r).sort(), p2.changes.map(x => x.tileId + '@' + x.c + ',' + x.r).sort());
// відсутній слот
const gm = Object.assign({}, g, { t:Object.assign({}, g.t, { corner_N:null }) });
eq('немає слота → рахується як пропущений', AC.plan(gm, cells, (c, r) => mat[c + ',' + r] || null).missing > 0, true);
console.log(fails ? '\nFAILS: ' + fails : '\nALL PASS'); process.exit(fails ? 1 : 0);

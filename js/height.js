/* js/height.js — ПРОБА: висоти пагорбів.
   p.h — висота розміщення (кроки по 16 px). p.y лишається тим місцем, де тайл НАМАЛЬОВАНИЙ; лінія сортування = p.y + h*16.
   Колізії мають s.h (на якій висоті діють), переходи 'heightTransition' — ще s.toH. */
var TW_HSTEP = 16, activeHeight = 0;
function twH(o){ return (o && o.h) || 0; }
function twSetH(o, h){ if(h) o.h = h; else delete o.h; }
// Новий тайл: стає на вибрану висоту (малюється вище клітинки). Копія зберігає свою висоту.
function twStampHeight(np, src){
  if(src){ twSetH(np, twH(src)); return; }
  if(np.h === undefined && activeHeight){ np.h = activeHeight; np.y -= activeHeight * TW_HSTEP; }
}
function twHeightList(){
  var seen = {};
  (project.heights || [0,1,2]).concat([0, activeHeight]).forEach(function(v){ seen[v] = 1; });
  project.placements.forEach(function(p){ seen[twH(p)] = 1; });
  project.collisions.forEach(function(c){ seen[twH(c)] = 1; if(c.toH != null) seen[c.toH] = 1; });
  return Object.keys(seen).map(Number).sort(function(a,b){ return a-b; });
}
function twAskHeight(text, def){ var v = parseInt(prompt(text, def)); return isNaN(v) ? null : v; }
function twAddHeight(){
  var v = twAskHeight('Нова висота (число, може бути від\'ємним):', Math.max.apply(null, twHeightList()) + 1);
  if(v === null) return;
  project.heights = twHeightList().concat([v]); activeHeight = v; saveActiveProject(); buildFloorBar(); render();
}
function twEditHeight(){
  var old = activeHeight;
  if(!old){ toast('Висоту 0 не можна змінити чи видалити'); return; }
  var a = prompt('Висота ' + old + ': нове число, щоб змінити, або x, щоб видалити', old);
  if(a === null) return;
  var used = project.placements.some(function(p){ return twH(p) === old; }) || project.collisions.some(function(c){ return twH(c) === old || c.toH === old; });
  if(a.trim().toLowerCase() === 'x' || a.trim().toLowerCase() === 'х'){
    if(used){ toast('На цій висоті є тайли або зони. Спершу прибери їх'); return; }
    project.heights = twHeightList().filter(function(v){ return v !== old; }); activeHeight = 0;
  } else {
    var v = parseInt(a); if(isNaN(v) || v === old) return;
    if(twHeightList().indexOf(v) >= 0 && used){ if(!confirm('Висота ' + v + ' вже є. Об\'єднати?')) return; }
    pushUndo();
    project.placements.forEach(function(p){ if(twH(p) === old){ p.y -= (v - old) * TW_HSTEP; twSetH(p, v); } });
    project.collisions.forEach(function(c){ if(twH(c) === old) twSetH(c, v); if(c.toH === old) c.toH = v; });
    placementsEpoch++; minimapDirty = true;
    project.heights = twHeightList().filter(function(x){ return x !== old; }).concat([v]); activeHeight = v;
  }
  saveActiveProject(); buildFloorBar(); render();
}
function twRefreshHeightBtn(){ var b = document.getElementById('pvHeightBtn'); if(b) b.textContent = 'Висота ' + pvs.h; }
function buildHeightBar(){
  var bar = document.getElementById('heightBar');
  if(!bar){ bar = document.createElement('div'); bar.id = 'heightBar'; wrap.appendChild(bar); }
  bar.style.cssText = 'position:absolute; right:6px; top:46px; z-index:15; max-width:96%; overflow-x:auto; display:' + ((typeof pvs !== 'undefined' && pvs.on) ? 'none' : 'flex') + '; gap:3px; align-items:center; background:rgba(20,18,12,0.85); padding:3px; border:1px solid ' + (activeHeight ? '#c9a227' : '#4a4332') + '; border-radius:6px; font-size:12px; color:#e8d9a8;';
  bar.innerHTML = '';
  var lbl = document.createElement('span'); lbl.textContent = 'Висота:'; lbl.style.padding = '0 4px'; bar.appendChild(lbl);
  function btn(label, active, fn){
    var b = document.createElement('button'); b.textContent = label;
    b.style.cssText = 'flex:none; min-width:28px; height:28px; padding:0 6px; border-radius:4px; border:1px solid #5a5238; font-size:12px; color:' + (active ? '#111' : '#e8d9a8') + '; background:' + (active ? '#c9a227' : '#2b2718') + ';';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); fn(); });
    bar.appendChild(b);
  }
  twHeightList().forEach(function(v){ btn(String(v), v === activeHeight, function(){ activeHeight = v; buildFloorBar(); render(); }); });
  btn('+', false, twAddHeight);
  btn('⇅ Перехід', tool === 'collision' && collisionType === 'heightTransition', function(){
    tool = 'collision'; collisionType = 'heightTransition';
    if(collisionMode === 'texture' || collisionMode === 'feet') collisionMode = 'iso';
    updateToolButtons(); buildModeBar(); buildFloorBar(); render();
  });
  btn('⚙', false, twEditHeight);
  btn('⛰', tool === 'hill', twHillStart); bar.lastChild.title = 'Пагорб';
}
// «Перегляд»: зона діє на персонажа своєї висоти й переводить на toH. Захист від «пінг-понгу» — як у переходах рівнів.
function twUpdateHeightByZones(){
  var zs = project.collisions.filter(function(z){ return z.type === 'heightTransition' && z.toH != null; });
  if(pvs.hz && !zs.some(function(z){ return pvShapeHas(z, pvs.x, pvs.y); })) pvs.hz = null;
  for(var i = 0; i < zs.length; i++){
    var z = zs[i];
    if((z.level || 0) !== pvs.level || twH(z) !== pvs.h || z.toH === pvs.h || !pvShapeHas(z, pvs.x, pvs.y)) continue;
    if(pvs.hz && z.toH === pvs.hzFrom) continue;
    pvs.hzFrom = pvs.h; pvs.h = z.toH; pvs.hz = z.id; twRefreshHeightBtn();
    return;
  }
}

// Лінія сортування (2 точки): js/sort.js (спільна математика) + редактор (js/preview.js) + гра (js/game-core.js).
// Запуск: node tests/test-sortline.js
const vm=require('vm'),fs=require('fs');
const S=require('../js/sort.js'), G=require('../js/game-core.js');
let fails=0; const eq=(n,got,exp)=>{const ok=JSON.stringify(got)===JSON.stringify(exp); if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+(ok?'':'\n   got '+JSON.stringify(got)+'\n   exp '+JSON.stringify(exp)));};
const near=(n,got,exp)=>eq(n,Math.abs(got-exp)<1e-6,true);

// ---- sort.js: математика ----
const g0={pcx:0,pcy:100,bw:100,bh:50,pvx:.5,pvy:1,rot:0,flipX:false,flipY:false,skewX:0};
const L={ax:0,ay:1,bx:1,by:.5};
let w=S.lineWorld(L,g0);
eq('A,B у світі (без перетворень)',[w.ax,w.ay,w.bx,w.by],[-50,100,50,75]);
eq('y лінії зліва/посередині/справа',[S.lineYAt(w,-50),S.lineYAt(w,0),S.lineYAt(w,50)],[100,87.5,75]);
eq('за краями — висота кінця',[S.lineYAt(w,-999),S.lineYAt(w,999)],[100,75]);
eq('середина відрізка',S.lineMidY(w),87.5);
eq('вертикальний відрізок -> середина',S.lineYAt({ax:5,ay:10,bx:5,by:30},5),20);
w=S.lineWorld(L,Object.assign({},g0,{flipX:true}));
eq('віддзеркалення по X міняє кінці місцями',[w.ax,w.ay,w.bx,w.by],[50,100,-50,75]);
w=S.lineWorld(L,Object.assign({},g0,{rot:Math.PI/2}));
near('поворот 90°: A.x',w.ax,0); near('поворот 90°: A.y',w.ay,50);
eq('lineActive: вимкнена/без полів/нечислові',[S.lineActive({sortLine:{on:false,ax:0,ay:0,bx:1,by:1}}),S.lineActive({}),S.lineActive({sortLine:{on:true,ax:0,ay:0,bx:'x',by:1}}),S.lineActive({sortLine:{on:true,ax:0,ay:0,bx:1,by:1}})],[false,false,false,true]);
// зворотне перетворення (те, що робить перетяг точки на карті) повертає ту саму частку зображення
{
  const g={pcx:30,pcy:70,bw:80,bh:40,pvx:.5,pvy:.9,rot:.7,flipX:true,flipY:false,skewX:.2};
  const p=S.linePointWorld(g,.2,.35), ox=p.x-g.pcx, oy=p.y-g.pcy, c=Math.cos(g.rot), s=Math.sin(g.rot);
  let rx=c*ox+s*oy, ry=-s*ox+c*oy; if(g.flipX)rx=-rx; if(g.flipY)ry=-ry;
  const lx=rx-g.skewX*ry, ly=ry;
  near('перетяг: частка X',g.pvx+lx/g.bw,.2); near('перетяг: частка Y',g.pvy+ly/g.bh,.35);
}

// ---- гра: GameCore ----
const mk=(tiles,layers)=>{const W=G.makeWorld({gridType:'iso',cellSize:64,layers:layers||[{id:'A',level:0}],tiles:tiles,tileFolders:[],placements:[],collisions:[]},{});
  W.size={wall:{w:100,h:50},door:{w:90,h:50}}; return W;};
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1,layerId:'A'},o);
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
const on={on:true,ax:0,ay:1,bx:1,by:.5};
let W=mk({wall:{pivotX:.5,pivotY:1,sortLine:on},plain:{pivotX:.5,pivotY:1}});
W.size.plain={w:100,h:50};
const obs=P('obs','wall',100);
eq('gameCore.lineWorld: відрізок A-B',(r=>[r.ax,r.ay,r.bx,r.by])(G.lineWorld(W,obs)),[-50,100,50,75]);
eq('sortY з лінією = середина відрізка',G.sortY(W,obs),87.5);
eq('персонаж ліворуч (там лінія низько): об\'єкт перед персонажем',names(G.drawOrder(W,[obs],{x:-50,y:95,level:0})),'ACTOR < obs');
eq('персонаж праворуч (лінія високо): персонаж перед об\'єктом',names(G.drawOrder(W,[obs],{x:50,y:95,level:0})),'obs < ACTOR');
eq('той самий y ніг, різний x: порядок різний',[names(G.drawOrder(W,[obs],{x:-40,y:90,level:0})),names(G.drawOrder(W,[obs],{x:40,y:90,level:0}))],['ACTOR < obs','obs < ACTOR']);
eq('між статичними: середина відрізка (87.5) проти y=90',names(G.drawOrder(W,[P('mid','plain',90),obs])),'obs < mid');
// без галочки — рівно як раніше (одна точка, y = pivot)
W=mk({wall:{pivotX:.5,pivotY:1,sortLine:Object.assign({},on,{on:false})},plain:{pivotX:.5,pivotY:1}});
eq('галочка вимкнена: y = pivot',G.sortY(W,P('o','wall',100)),100);
eq('галочка вимкнена: персонаж за y ніг, як раніше',[names(G.drawOrder(W,[P('o','wall',100)],{x:-50,y:95,level:0})),names(G.drawOrder(W,[P('o','wall',100)],{x:50,y:95,level:0}))],['ACTOR < o','ACTOR < o']);
// кадри різної ширини — сортування не чіпаємо навіть із прапорцем
W=mk({door:{pivotX:.5,pivotY:1,animFrames:2,sortLine:on,frames:[{x:0,w:45,pivotX:.5,pivotY:1},{x:45,w:45,pivotX:.5,pivotY:1}]}});
eq('тайл із кадрами різної ширини ігнорує лінію',[G.lineWorld(W,P('d','door',100)),G.sortY(W,P('d','door',100))],[null,100]);
// віддзеркалення розміщення відображається в лінії
W=mk({wall:{pivotX:.5,pivotY:1,sortLine:on}});
eq('flipX: персонаж ліворуч тепер бачить високий кінець',[names(G.drawOrder(W,[P('f','wall',100,{flipX:true})],{x:-50,y:95,level:0})),names(G.drawOrder(W,[P('f','wall',100,{flipX:true})],{x:50,y:95,level:0}))],['f < ACTOR','ACTOR < f']);
// рівень і тег головніші за лінію
W=mk({wall:{pivotX:.5,pivotY:1,sortLine:on}},[{id:'A',level:0},{id:'H',level:2}]);
eq('вищий рівень лишається над персонажем, хоч би де була лінія',names(G.drawOrder(W,[P('hi','wall',0,{layerId:'H'})],{x:50,y:999,level:0})),'ACTOR < hi');

// ---- редактор: js/preview.js ----
const ctx={console,Map,Math,Object,Array,String,Number,Infinity,parseInt,isFinite};
ctx.window=ctx; vm.createContext(ctx);
const load=f=>vm.runInContext(fs.readFileSync(__dirname+'/../js/'+f,'utf8'),ctx);
load('sort.js');
ctx.project={tiles:{wall:{name:'wall',pivotX:.5,pivotY:1,sortLine:on},plain:{name:'plain'}},tileFolders:[],layers:[{id:'A',level:0}],placements:[]};
ctx.pvs={on:true,level:0,x:0,y:0,inside:[],info:''};
ctx.PV_ACTOR={actor:1}; ctx.PV_HALF_W=8; ctx.PV_H=50;
ctx.gridAnchorOffset=()=>({x:0,y:0}); ctx.hasVariableFrames=t=>!!(t&&t.frames&&t.frames.length>1);
ctx.placementBBox=p=>{const w=100*p.scaleX,h=50*p.scaleY,pv={x:.5,y:1}; const x0=p.x-w*pv.x,y0=p.y-h*pv.y; return {x0,y0,x1:x0+w,y1:y0+h,w,h,pv};};
ctx.document={getElementById:()=>null};
load('preview.js');
const EP=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1,layerId:'A'},o);
const en=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
const setA=(x,y)=>{ctx.pvs={on:true,level:0,x,y,inside:[],info:''};};
setA(-50,95); eq('редактор: персонаж ліворуч — об\'єкт перед ним',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'ACTOR < obs');
setA(50,95);  eq('редактор: персонаж праворуч — персонаж перед об\'єктом',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'obs < ACTOR');
eq('редактор: pvSy = середина відрізка',ctx.pvSy(EP('obs','wall',100)),87.5);
eq('редактор: без лінії pvSy = y',ctx.pvSy(EP('p','plain',100)),100);
eq('редактор: між статичними — середина відрізка',en(ctx.sortPlacements([EP('mid','plain',90),EP('obs','wall',100)])),'obs < mid');
ctx.project.tiles.wall.sortLine.on=false;
setA(-50,95); eq('редактор: галочка вимкнена — як раніше',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'ACTOR < obs');
setA(50,95);  eq('редактор: галочка вимкнена — як раніше (праворуч)',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'ACTOR < obs');
console.log(fails?('FAILS: '+fails):'ALL PASS'); process.exit(fails?1:0);

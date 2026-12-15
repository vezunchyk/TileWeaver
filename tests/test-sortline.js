// Розріз на 2 частини (2 точки сортування): js/sort.js (маска, y частин) + редактор (js/preview.js) + гра (js/game-core.js).
// Запуск: node tests/test-sortline.js
const vm=require('vm'),fs=require('fs');
const S=require('../js/sort.js'), G=require('../js/game-core.js');
let fails=0; const eq=(n,got,exp)=>{const ok=JSON.stringify(got)===JSON.stringify(exp); if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+(ok?'':'\n   got '+JSON.stringify(got)+'\n   exp '+JSON.stringify(exp)));};
const near=(n,got,exp)=>eq(n,Math.abs(got-exp)<1e-6,true);

// ---- маска розрізу ----
const L0={on:true,ax:.25,ay:1,bx:.75,by:.5};                       // без кроку: вертикаль посередині між A і B
eq('без кроку: розріз по x=50 (піксель 49 — ліва, 50 — права)',[S.linePartOf(L0,100,50,49,10),S.linePartOf(L0,100,50,50,10)],[0,1]);
eq('без кроку: точки A/B зсунули — розріз поїхав (A=.1,B=.5 -> x=30)',[S.linePartOf({ax:.1,bx:.5,ay:1,by:1},100,50,29,5),S.linePartOf({ax:.1,bx:.5,ay:1,by:1},100,50,30,5)],[0,1]);
// крок як у ручному розрізі БТР: вертикаль униз від S=(38,42), діагональ 2:1 угору-вліво
const LS={on:true,ax:.2,ay:1,bx:.8,by:1,step:true,sx:38/112,sy:42/101,sd:'l'}, W=112,H=101;
const po=(x,y)=>S.linePartOf(LS,W,H,x,y);
eq('крок ↖: праворуч від вертикалі — завжди права частина (і нижче, і вище S)',[po(60,90),po(60,10),po(38,0)],[1,1,1]);
eq('крок ↖: ліворуч і нижче S — ліва частина',[po(10,70),po(37,42),po(0,100)],[0,0,0]);
eq('крок ↖: ліворуч вище діагоналі — ліва, між діагоналлю і S — права',[po(10,20),po(10,35)],[0,1]);
eq('крок ↖: діагональ має нахил 2:1 (на кожні 2 px вліво межа на 1 px вище)',[po(30,38),po(30,36)],[1,0]);   // yd(30.5)=42+.5*(30.5-38)=38.25
// дзеркальний варіант ↗: частини міняються місцями
{ const LR=Object.assign({},LS,{sd:'r',sx:(W-38)/W}); let ok=true;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ if(S.linePartOf(LR,W,H,W-1-x,y)!==1-S.linePartOf(LS,W,H,x,y)) ok=false; }
  eq('↗ = дзеркальне відображення ↖ (частини 0/1 міняються)',ok,true); }
// кожен піксель належить рівно одній частині (це гарантує відсутність дір і накладань; масив частин — 0 або 1)
{ let bad=0; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const v=po(x,y); if(v!==0&&v!==1) bad++; } eq('кожен піксель — частина 0 або 1',bad,0); }
// лінія розрізу для показу
eq('cutPath без кроку — вертикаль посередині',S.lineCutPath(L0,100,50),[[.5,0],[.5,1]]);
{ const c=S.lineCutPath(LS,W,H); near('cutPath з кроком: кінець діагоналі на краю x=0',c[0][0],0); near('cutPath: S',c[1][0]*W,38); near('cutPath: вертикаль униз до краю',c[2][1],1);
  near('cutPath: діагональ 2:1 (dy=0.5*dx)',(c[1][1]-c[0][1])*H,0.5*38); }
eq('lineStepped: без полів/з sd поганим',[S.lineStepped({step:true,sx:.5,sy:.5}),S.lineStepped({step:true,sx:.5,sy:.5,sd:'x'}),S.lineStepped(LS)],[false,false,true]);

// ---- y частин у світових координатах ----
const g0={pcx:0,pcy:100,bw:100,bh:50,pvx:.5,pvy:1,rot:0,flipX:false,flipY:false,skewX:0};
const L={ax:.25,ay:1,bx:.75,by:.5};
let w=S.lineWorld(L,g0);
eq('A,B у світі',[w.ax,w.ay,w.bx,w.by],[-25,100,25,75]);
eq('y частин [ліва, права]',S.linePartYs(L,w),[100,75]);
w=S.lineWorld({ax:.75,ay:.5,bx:.25,by:1},g0);
eq('точки задані навпаки — ліва за x частина все одно бере y лівої точки',S.linePartYs({ax:.75,bx:.25},w),[100,75]);
w=S.lineWorld(L,Object.assign({},g0,{flipX:true}));
eq('віддзеркалення розміщення: точки в світі міняються місцями',[w.ax,w.bx],[25,-25]);
eq('lineMidY',S.lineMidY(S.lineWorld(L,g0)),87.5);
eq('lineActive: вимкнена/без полів/нечислові',[S.lineActive({sortLine:{on:false,ax:0,ay:0,bx:1,by:1}}),S.lineActive({}),S.lineActive({sortLine:{on:true,ax:0,ay:0,bx:'x',by:1}}),S.lineActive({sortLine:{on:true,ax:0,ay:0,bx:1,by:1}})],[false,false,false,true]);

// ---- побудова картинок-частин (підмінні canvas/ImageData) ----
{ const fw=8,ih=4; const src={w:fw,h:ih,data:new Uint8ClampedArray(fw*ih*4).fill(255)};
  const mkCanvas=()=>{const c={width:0,height:0,_d:null,getContext(){return{drawImage(){},getImageData(){return src;},createImageData(w,h){return{width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},putImageData(id){c._d=id;}};}};return c;};
  global.document={createElement:mkCanvas};
  const img={naturalWidth:fw,naturalHeight:ih};
  const tile={animFrames:1,sortLine:{on:true,ax:.25,ay:1,bx:.75,by:1}};   // розріз по x=4
  const p0=S.partImage(tile,img,0), p1=S.partImage(tile,img,1);
  const cnt=c=>{let n=0;for(let i=3;i<c._d.data.length;i+=4) if(c._d.data[i]) n++; return n;};
  eq('частини картинки: 16 + 16 пікселів, разом усі 32',[cnt(p0),cnt(p1)],[16,16]);
  eq('друге звернення бере кеш (той самий обʼєкт)',S.partImage(tile,img,0)===p0,true);
  tile.sortLine.bx=.5; eq('зсунули розріз — кеш перебудовано (x=3)',[cnt(S.partImage(tile,img,0)),cnt(S.partImage(tile,img,1))],[12,20]);
  const anim={animFrames:2,sortLine:{on:true,ax:.25,ay:1,bx:.75,by:1}}; const sheet={naturalWidth:fw,naturalHeight:ih};
  eq('анімована смуга: розріз повторюється в кожному кадрі (кадр 4 px, розріз по 2)',[cnt(S.partImage(anim,sheet,0)),cnt(S.partImage(anim,sheet,1))],[16,16]);
  eq('без розрізу повертається сама картинка',S.partImage({sortLine:{on:false}},img,0),img);
  delete global.document; }
// обгортки частин читають поля розміщення й кешуються
{ const p={id:'a',x:5}; const a=S.partWrap(p,0),b=S.partWrap(p,1); p.x=9;
  eq('partWrap: прототип читає актуальні поля, sortPart 0/1, кеш',[a.x,a.id,a.sortPart,b.sortPart,S.partWrap(p,0)===a,p.sortPart],[9,'a',0,1,true,undefined]); }

// ---- гра: GameCore ----
const mk=(tiles,layers)=>{const Wd=G.makeWorld({gridType:'iso',cellSize:64,layers:layers||[{id:'A',level:0}],tiles:tiles,tileFolders:[],placements:[],collisions:[]},{});
  Wd.size={wall:{w:100,h:50},door:{w:90,h:50},plain:{w:100,h:50}}; return Wd;};
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1,layerId:'A'},o);
const names=l=>l.map(p=>p.actor?'ACTOR':(p.sortPart!==undefined?p.id+'#'+p.sortPart:p.id)).join(' < ');
const on={on:true,ax:.25,ay:1,bx:.75,by:.5};
let Wd=mk({wall:{pivotX:.5,pivotY:1,sortLine:on},plain:{pivotX:.5,pivotY:1}});
const obs=P('obs','wall',100);
eq('gameCore.lineWorld: відрізок A-B',(r=>[r.ax,r.ay,r.bx,r.by])(G.lineWorld(Wd,obs)),[-25,100,25,75]);
eq('sortY розміщення з розрізом = середина відрізка',G.sortY(Wd,obs),87.5);
eq('розміщення з розрізом дає ДВА елементи: права (y=75) раніше за ліву (y=100)',names(G.drawOrder(Wd,[obs])),'obs#1 < obs#0');
eq('персонаж y=95 стоїть між частинами — і не залежить від того, де він по x',[names(G.drawOrder(Wd,[obs],{x:-50,y:95,level:0})),names(G.drawOrder(Wd,[obs],{x:50,y:95,level:0}))],['obs#1 < ACTOR < obs#0','obs#1 < ACTOR < obs#0']);
eq('статичний обʼєкт y=90 між частинами',names(G.drawOrder(Wd,[P('mid','plain',90),obs])),'obs#1 < mid < obs#0');
eq('порядок обʼєктів без розрізу не змінився',names(G.drawOrder(Wd,[P('b','plain',50),P('a','plain',10)])),'a < b');
eq('GameCore.partImage без sortPart повертає img',G.partImage(Wd,P('q','plain',1),'IMG'),'IMG');
// вимкнена галочка — як раніше
Wd=mk({wall:{pivotX:.5,pivotY:1,sortLine:Object.assign({},on,{on:false})}});
eq('галочка вимкнена: один елемент, y = pivot',[names(G.drawOrder(Wd,[P('o','wall',100)])),G.sortY(Wd,P('o','wall',100))],['o',100]);
// кадри різної ширини — сортування не чіпаємо навіть із прапорцем
Wd=mk({door:{pivotX:.5,pivotY:1,animFrames:2,sortLine:on,frames:[{x:0,w:45,pivotX:.5,pivotY:1},{x:45,w:45,pivotX:.5,pivotY:1}]}});
eq('тайл із кадрами різної ширини ігнорує розріз',[G.lineWorld(Wd,P('d','door',100)),names(G.drawOrder(Wd,[P('d','door',100)])),G.sortY(Wd,P('d','door',100))],[null,'d',100]);
// віддзеркалення: ліва за картинкою частина лишається прив'язаною до своїх пікселів
Wd=mk({wall:{pivotX:.5,pivotY:1,sortLine:on}});
eq('flipX: частина 0 (ліва в картинці, y=100) тепер справа — порядок #1 < #0 лишається, бо y прив\'язані до частин',names(G.drawOrder(Wd,[P('f','wall',100,{flipX:true})])),'f#1 < f#0');
// рівень і тег головніші за y частин
Wd=mk({wall:{pivotX:.5,pivotY:1,sortLine:on}},[{id:'A',level:0},{id:'H',level:2}]);
eq('вищий рівень лишається над персонажем',names(G.drawOrder(Wd,[P('hi','wall',0,{layerId:'H'})],{x:0,y:999,level:0})),'ACTOR < hi#1 < hi#0');

// ---- редактор: js/preview.js ----
const ctx={console,Map,WeakMap,Math,Object,Array,String,Number,Infinity,parseInt,isFinite,JSON};
ctx.window=ctx; vm.createContext(ctx);
const load=f=>vm.runInContext(fs.readFileSync(__dirname+'/../js/'+f,'utf8'),ctx);
load('sort.js');
ctx.project={tiles:{wall:{name:'wall',pivotX:.5,pivotY:1,sortLine:Object.assign({},on)},plain:{name:'plain'}},tileFolders:[],layers:[{id:'A',level:0}],placements:[]};
ctx.pvs={on:true,level:0,x:0,y:0,inside:[],info:''};
ctx.PV_ACTOR={actor:1}; ctx.PV_HALF_W=8; ctx.PV_H=50;
ctx.gridAnchorOffset=()=>({x:0,y:0}); ctx.hasVariableFrames=t=>!!(t&&t.frames&&t.frames.length>1);
ctx.placementBBox=p=>{const w=100*p.scaleX,h=50*p.scaleY,pv={x:.5,y:1}; const x0=p.x-w*pv.x,y0=p.y-h*pv.y; return {x0,y0,x1:x0+w,y1:y0+h,w,h,pv};};
ctx.document={getElementById:()=>null};
load('preview.js');
const EP=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1,layerId:'A'},o);
const en=l=>l.map(p=>p.actor?'ACTOR':(p.sortPart!==undefined?p.id+'#'+p.sortPart:p.id)).join(' < ');
const setA=(x,y)=>{ctx.pvs={on:true,level:0,x,y,inside:[],info:''};};
setA(-50,95); eq('редактор «Перегляд»: персонаж між частинами (ліворуч)',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'obs#1 < ACTOR < obs#0');
setA(50,95);  eq('редактор «Перегляд»: так само праворуч (не залежить від x)',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'obs#1 < ACTOR < obs#0');
eq('редактор: pvSy = середина відрізка',ctx.pvSy(EP('obs','wall',100)),87.5);
eq('редактор: без розрізу pvSy = y',ctx.pvSy(EP('p','plain',100)),100);
eq('редактор: sortPlacements дає обидві частини, обʼєкт y=90 між ними',en(ctx.sortPlacements([EP('mid','plain',90),EP('obs','wall',100)])),'obs#1 < mid < obs#0');
eq('редактор: звичайні розміщення без змін',en(ctx.sortPlacements([EP('b','plain',50),EP('a','plain',10)])),'a < b');
ctx.project.tiles.wall.sortLine.on=false;
setA(-50,95); eq('редактор: розріз вимкнено — як раніше',en(ctx.pvBuildOrder([EP('obs','wall',100)])),'ACTOR < obs');
console.log(fails?('FAILS: '+fails):'ALL PASS'); process.exit(fails?1:0);

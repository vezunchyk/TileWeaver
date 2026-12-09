// Правила порядку малювання (js/sort.js + js/preview.js). Запуск: node tests/test-sort.js
const vm=require('vm'),fs=require('fs');
const ctx={console,Map,Math,Object,Array,String,Number,Infinity,parseInt};
ctx.window=ctx; vm.createContext(ctx);
const load=f=>vm.runInContext(fs.readFileSync(__dirname+'/../js/'+f,'utf8'),ctx);
load('sort.js'); load('floors.js');
ctx.project={tiles:{wall:{name:'wall'},floorT:{name:'fl',tag:'підлога'},sh:{name:'sh'},tree:{name:'tree'},beam:{name:'b',folderId:'f1'}},
  tileFolders:[{id:'f1',name:'x',tag:'балка'}],placements:[]};
ctx.pvs={on:false,floor:1,x:0,y:0};
ctx.PV_ACTOR={actor:1}; ctx.PV_HALF_W=8; ctx.PV_H=50;
ctx.gridAnchorOffset=()=>({x:0,y:0}); ctx.hasVariableFrames=()=>false;
ctx.placementBBox=p=>({x0:p.x-10,x1:p.x+10,y0:p.y-40,y1:p.y});
ctx.document={getElementById:()=>null};
load('preview.js');
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1},o);
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
let fails=0; const eq=(n,got,exp)=>{const ok=got===exp; if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+'\n     '+got+(ok?'':'\n  exp '+exp));};
const S=l=>names(ctx.sortPlacements(l));
// 1. Без групи — просто за y
eq('без групи: за y',S([P('c','tree',90),P('a','tree',10),P('b','wall',50)]),'a < b < c');
// 2. Без групи: тег. Земля під усім, балка над усім
eq('без групи: підлога під усім, балка над усім',S([P('tree','tree',500),P('beam','beam',0),P('ground','floorT',900)]),'ground < tree < beam');
// 3. Тінь (без групи) над землею, під стоячими
eq('тінь між землею і стоячими',S([P('tree','tree',10),P('shad','sh',900,{shadowOf:'tree'}),P('ground','floorT',700)]),'ground < shad < tree');
// 4. Підлога 2-го поверху над стіною 1-го (стіна 1-го на передньому краї має більший y)
eq('підлога 2 над стіною 1 (та сама група)',S([P('wall1','wall',116,{group:'h',floor:1}),P('slab2','floorT',100,{group:'h',floor:2}),P('tree','tree',50)]),'tree < wall1 < slab2');
// 5. Дерево перед будинком накриває весь будинок, ззаду — будинок накриває дерево
const house=[P('back','wall',60,{group:'h',floor:1}),P('w1','wall',100,{group:'h',floor:1}),P('w2','wall',100,{group:'h',floor:2})];
eq('дерево ззаду під будинком',S(house.concat([P('t','tree',20)])),'t < back < w1 < w2');
eq('дерево спереду над усім будинком',S(house.concat([P('t','tree',150)])),'back < w1 < w2 < t');
// 6. Дерево збоку посередині: без «кола» — над стіною 1 (спереду) не буває, воно між за y
eq('дерево збоку між передньою і задньою стіною: правило 2 непорушне (за y)',S([P('wall1','wall',200,{group:'h',floor:1}),P('wall2','wall',60,{group:'h',floor:2}),P('t','tree',120)]),'wall2 < t < wall1');
// 6б. Баг зі скріншота: персонаж збоку будинку (y між задньою стіною 2-го поверху і передньою 1-го) під передньою стіною
ctx.pvs={on:true,floor:1,x:900,y:120,fallback:false}; ctx.project.placements=[];
const LS=[P('front1','wall',200,{group:'h',floor:1}),P('back2','wall',60,{group:'h',floor:2})];
eq('персонаж збоку будинку під передньою стіною 1 поверху',names(ctx.pvBuildOrder(LS)),'back2 < ACTOR < front1');
// 7. Підлога будинку (з тегом) не ховається під деревом ззаду будинку
eq('підлога будинку не під деревом ззаду',S([P('gf','floorT',900,{group:'h',floor:1}),P('t','tree',10)]),'t < gf');
// 8. Тег «підлога» всередині групи: поверх головніший
eq('у групі: поверх, потім тег, потім y',S([P('wall2','wall',10,{group:'h',floor:2}),P('floor2','floorT',500,{group:'h',floor:2}),P('wall1','wall',900,{group:'h',floor:1}),P('floor1','floorT',20,{group:'h',floor:1})]),'floor1 < wall1 < floor2 < wall2');
// 9. Дах (floor 1000 у групі) останній у групі; дерево спереду над дахом
eq('дах останній у групі, дерево спереду над ним',S([P('roof','wall',100,{group:'h',floor:1000,isRoof:true}),P('w1','wall',100,{group:'h',floor:1}),P('t','tree',150)]),'w1 < roof < t');
// 10. Персонаж: поза групою за y ніг
ctx.pvs={on:true,floor:1,x:0,y:100,fallback:false};
ctx.project.placements=[];
let L=[P('front','wall',130),P('behind','wall',80),P('floor','floorT',500)];
eq('персонаж за y ніг',names(ctx.pvBuildOrder(L)),'floor < behind < ACTOR < front');
// 11. Персонаж усередині будинку: верх і дах сховані, він у групі з поверхом
L=[P('f1','floorT',100,{group:'h',floor:1}),P('f2','floorT',100,{group:'h',floor:2}),P('r','wall',100,{group:'h',floor:1000,isRoof:true}),P('wall','wall',140,{group:'h',floor:1})];
ctx.project.placements=L; ctx.pvs={on:true,floor:1,x:0,y:80,fallback:false};
eq('всередині: верх і дах ховаються',names(ctx.pvBuildOrder(L)),'f1 < ACTOR < wall');
console.log(fails?('FAILS: '+fails):'ALL PASS'); process.exit(fails?1:0);

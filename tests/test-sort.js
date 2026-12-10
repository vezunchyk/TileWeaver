// Правила порядку малювання (js/sort.js + js/preview.js): рівень шару -> тег -> y -> позиція шару -> номер.
// Запуск: node tests/test-sort.js
const vm=require('vm'),fs=require('fs');
const ctx={console,Map,Math,Object,Array,String,Number,Infinity,parseInt,isFinite};
ctx.window=ctx; vm.createContext(ctx);
const load=f=>vm.runInContext(fs.readFileSync(__dirname+'/../js/'+f,'utf8'),ctx);
load('sort.js');
ctx.project={tiles:{wall:{name:'wall'},floorT:{name:'fl',tag:'підлога'},sh:{name:'sh'},tree:{name:'tree'},beam:{name:'b',folderId:'f1'},romb:{name:'r',folderId:'f2'},deep:{name:'d',folderId:'f3'}},
  tileFolders:[{id:'f1',name:'x',tag:'балка'},{id:'f2',name:'Ромби'},{id:'f3',name:'вкладена',parentId:'f1'}],
  layers:[{id:'A',level:0},{id:'B',level:0},{id:'H',level:2},{id:'N',level:-3}],placements:[]};
ctx.pvs={on:false,level:0,x:0,y:0,inside:[],info:''};
ctx.PV_ACTOR={actor:1}; ctx.PV_HALF_W=8; ctx.PV_H=50;
ctx.gridAnchorOffset=()=>({x:0,y:0}); ctx.hasVariableFrames=()=>false;
ctx.placementBBox=p=>({x0:p.x-10,x1:p.x+10,y0:p.y-40,y1:p.y});
ctx.document={getElementById:()=>null};
load('preview.js');
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,layerId:'A'},o);
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
let fails=0; const eq=(n,got,exp)=>{const ok=got===exp; if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+'\n     '+got+(ok?'':'\n  exp '+exp));};
const S=l=>names(ctx.sortPlacements(l));
eq('один рівень, без тегів: за y',S([P('c','tree',90),P('a','tree',10),P('b','wall',50)]),'a < b < c');
eq('вищий рівень над нижчим, хоч y менший',S([P('hi','tree',0,{layerId:'H'}),P('lo','tree',500)]),'lo < hi');
eq('від\'ємний рівень найнижче',S([P('n','wall',9999,{layerId:'N'}),P('a','wall',0)]),'n < a');
eq('рівень головніший за тег: балка нижчого рівня під стоячим вищого',S([P('beam','beam',0),P('st','tree',500,{layerId:'H'})]),'beam < st');
eq('в рівні: підлога < тінь < стоячий < балка',S([P('beam','beam',0),P('tree','tree',500),P('shad','sh',900,{shadowOf:'tree'}),P('ground','floorT',700)]),'ground < shad < tree < beam');
eq('тег папки (і батьківської) діє',S([P('d','deep',0),P('t','tree',900)]),'t < d');
eq('папка з назвою «Ромби» БЕЗ тега — не підлога (жодних здогадок)',S([P('r','romb',900),P('t','tree',10)]),'t < r');
eq('тег на розміщенні перебиває тайл',S([P('w','wall',900,{tag:'підлога'}),P('t','tree',10)]),'w < t');
eq('рівні шарів: однаковий y -> позиція шару, далі номер',S([P('b1','wall',10,{layerId:'B'}),P('a1','wall',10,{layerId:'A'}),P('a2','wall',10,{layerId:'A'})]),'a1 < a2 < b1');
eq('група й поверх групи на порядок НЕ впливають',S([P('w2','wall',10,{group:'h',floor:2}),P('t','tree',50),P('w1','wall',90,{group:'h',floor:1})]),'w2 < t < w1');
eq('шар без рівня / невідомий шар = 0',S([P('x','wall',10,{layerId:'??'}),P('y','wall',5,{layerId:'A'})]),'y < x');
eq('z на порядок не впливає',S([P('a','wall',10,{z:999}),P('b','wall',20,{z:-5})]),'a < b');
// ---- персонаж ----
const mk=(level,x,y)=>{ctx.pvs={on:true,level,x,y,inside:[],info:''};};
mk(0,0,100); ctx.project.placements=[];
eq('персонаж того ж рівня: за y ніг',names(ctx.pvBuildOrder([P('front','wall',130),P('behind','wall',80),P('floor','floorT',500)])),'floor < behind < ACTOR < front');
eq('вищий рівень завжди над персонажем, нижчий під ним',names(ctx.pvBuildOrder([P('up','wall',0,{layerId:'H'}),P('down','wall',999,{layerId:'N'}),P('same','wall',50)])),'down < same < ACTOR < up');
// ---- «усередині будинку»: поверх береться з тайла групи під ногами НА РІВНІ ПЕРСОНАЖА ----
ctx.project.layers=[{id:'A',level:0},{id:'U',level:1}];
const house=[P('f1','floorT',100,{group:'h',floor:1}),P('f2','floorT',100,{group:'h',floor:2,layerId:'U'}),P('r','wall',100,{group:'h',isRoof:true,layerId:'U'}),P('wall','wall',140,{group:'h',floor:1})];
ctx.project.placements=house; mk(0,0,84);
eq('на 1 поверсі: верхній поверх і дах ховаються',names(ctx.pvBuildOrder(house)),'f1 < ACTOR < wall');
mk(1,0,84); // персонаж на рівні 1: ногами на тайлі 2 поверху
eq('на 2 поверсі: дах ховається, 1 і 2 поверхи видно',names(ctx.pvBuildOrder(house)),'f1 < wall < f2 < ACTOR');
mk(0,900,900);
eq('поза будинком усе видно',names(ctx.pvBuildOrder(house)),'f1 < wall < ACTOR < f2 < r');
console.log(fails?('FAILS: '+fails):'ALL PASS'); process.exit(fails?1:0);

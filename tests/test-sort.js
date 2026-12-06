const vm=require('vm'),fs=require('fs');
const ctx={console,Map,Math,Object,Array,String,Number,Infinity,parseInt};
ctx.window=ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../js/sort.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../js/floors.js','utf8'),ctx);
ctx.project={tiles:{wall:{name:'wall'},floorT:{name:'fl',tag:'підлога'},sh:{name:'sh'},tree:{name:'tree'},beam:{name:'b',folderId:'f1'},roofT:{name:'r'}},
  tileFolders:[{id:'f1',name:'x',tag:'балка'}],placements:[]};
ctx.pvs={on:false,floor:1,x:0,y:0};
ctx.PV_ACTOR={actor:1}; ctx.PV_HALF_W=8; ctx.PV_H=50;
ctx.gridAnchorOffset=()=>({x:0,y:0}); ctx.hasVariableFrames=()=>false;
ctx.placementBBox=p=>({x0:p.x-10,x1:p.x+10,y0:p.y-40,y1:p.y});
ctx.document={getElementById:()=>null};
vm.runInContext(fs.readFileSync(__dirname+'/../js/preview.js','utf8'),ctx);
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1},o);
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
let fails=0; const eq=(n,got,exp)=>{const ok=got===exp; if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+'\n     '+got+(ok?'':'\n  exp '+exp));};
// 1: дерево перед двоповерховим будинком
let L=[P('tree','tree',150),P('w2','wall',100,{floor:2}),P('w1','wall',100,{floor:1}),P('back','wall',60)];
eq('дерево перекриває обидва поверхи',names(ctx.sortPlacements(L)),'back < w1 < w2 < tree');
// 2: підлога під усім, навіть якщо y більший
L=[P('wall','wall',50),P('floor','floorT',500),P('floor2','floorT',20,{floor:2}),P('floor1','floorT',900)];
eq('підлога: спочатку поверх, під стоячими',names(ctx.sortPlacements(L)),'floor < floor1 < floor2 < wall');
// 3: тінь над підлогою, під стоячими
L=[P('tree','tree',10),P('shad','sh',900,{shadowOf:'tree'}),P('floor','floorT',700)];
eq('тінь між підлогою і стоячими',names(ctx.sortPlacements(L)),'floor < shad < tree');
// 3б: підлога будинку (group) над тінню, земля під нею
L=[P('shad','sh',100,{shadowOf:'tree'}),P('hfloor','floorT',0,{group:'h1'}),P('ground','floorT',900)];
eq('тінь не лягає на підлогу будинку',names(ctx.sortPlacements(L)),'ground < shad < hfloor');
// 4: «балка» (над гравцем) над усім стоячим, дах останній
L=[P('roof','roofT',0,{isRoof:true}),P('beam','beam',0),P('tree','tree',999)];
eq('балка над деревом, дах останній',names(ctx.sortPlacements(L)),'tree < beam < roof');
// 5: персонаж як стоячий
ctx.pvs={on:true,floor:1,x:0,y:100,fallback:false};
L=[P('front','wall',130),P('behind','wall',80),P('floor','floorT',500)];
eq('персонаж за y ніг',names(ctx.pvBuildOrder(L)),'floor < behind < ACTOR < front');
// 6: персонаж на 1 поверсі всередині будинку: поверх 2 і дах сховані
ctx.project.placements=[];
L=[P('f1','floorT',100,{group:'h',floor:1}),P('f2','floorT',100,{group:'h',floor:2}),P('r','roofT',100,{group:'h',isRoof:true}),P('wall','wall',140,{group:'h',floor:1})];
ctx.project.placements=L; ctx.pvs={on:true,floor:1,x:0,y:80,fallback:false};
eq('всередині: верх і дах ховаються',names(ctx.pvBuildOrder(L)),'f1 < ACTOR < wall');
console.log(fails?('FAILS: '+fails):'ALL PASS');

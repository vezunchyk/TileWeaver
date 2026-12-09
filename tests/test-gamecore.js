// Юніт-тести ядра гри без браузера: node tests/test-gamecore.js
const G=require('../js/game-core.js'); let fails=0;
const eq=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b); if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+(ok?'':'\n   got '+JSON.stringify(a)+'\n   exp '+JSON.stringify(b)));};
const mk=(extra={})=>G.makeWorld(Object.assign({gridType:'iso',cellSize:64,floorH:64,tiles:{wall:{pivotX:.5,pivotY:1},fl:{tag:'підлога',pivotX:.5,pivotY:.5},tree:{pivotX:.5,pivotY:1}},placements:[],collisions:[]},extra),{wall:{w:64,h:96},fl:{w:64,h:32},tree:{w:48,h:96}});
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1},o);
// геометрія: стіна 2 поверху на тій самій клітинці піднята на H
let W=mk(); const a=G.box(W,P('a','wall',0,{group:'h',floor:1}),0), b=G.box(W,P('b','wall',0,{group:'h',floor:2}),0);
eq('підйом поверху = H',a.y0-b.y0,64);
eq('без групи підйому нема',G.box(W,P('c','wall',0,{floor:2}),0).y0,a.y0);
// порядок: дерево спереду над усім будинком, ззаду під ним
const house=[P('back','wall',60,{group:'h',floor:1}),P('w1','wall',100,{group:'h',floor:1}),P('w2','wall',100,{group:'h',floor:2})];
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
eq('дерево спереду',names(G.drawOrder(W,house.concat([P('t','tree',150)]),null)),'back < w1 < w2 < t');
eq('дерево ззаду',names(G.drawOrder(W,house.concat([P('t','tree',20)]),null)),'t < back < w1 < w2');
eq('підлога 2 над стіною 1 в групі',names(G.drawOrder(W,[P('wall1','wall',116,{group:'h',floor:1}),P('slab2','fl',100,{group:'h',floor:2})],null)),'wall1 < slab2');
eq('персонаж збоку будинку під передньою стіною 1 поверху',names(G.drawOrder(W,[P('front1','wall',200,{group:'h',floor:1}),P('back2','wall',60,{group:'h',floor:2})],{x:900,y:120,floor:1})),'back2 < ACTOR < front1');
eq('земля (тег) під усім',names(G.drawOrder(W,[P('tree','tree',10),P('g','fl',900)],null)),'g < tree');
// колізії: упирається й ковзає
W=mk({collisions:[{id:'c',shape:'rect',x0:-200,y0:-20,x1:200,y1:20,type:'solid',onFloor:1}]});
let st={x:0,y:-90,floor:1,zone:null}; G.step(W,st,0,100);
eq('стіна зупиняє (ноги 4px)',st.y<=-24&&st.y>=-27,true);
st={x:0,y:-90,floor:2,zone:null}; G.step(W,st,0,100);
eq('колізія іншого поверху не діє',st.y,100);
st={x:0,y:0,floor:1,zone:null}; G.step(W,st,0,60);
eq('усередині колізії можна вийти',st.y,60);
// переходи
W=mk({collisions:[{id:'A',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',onFloor:1,fromFloor:1,toFloor:2},{id:'B',shape:'rect',x0:-20,y0:30,x1:20,y1:100,type:'floorTransition',onFloor:2,fromFloor:2,toFloor:1}]});
st={x:0,y:-10,floor:1,zone:null}; const path=[-10,10,25,35,50,80,120,90,60,35,20,10,-10].map(y=>{G.step(W,st,0,y);return st.floor;});
eq('вгору і вниз сходами',path,[1,1,1,1,2,2,2,2,2,2,1,1,1]);
st={x:0,y:-10,floor:1,zone:null}; eq('зайшов і повернувся — поверх лишився',[-10,10,20,10,-10].map(y=>{G.step(W,st,0,y);return st.floor;}),[1,1,1,1,1]);
// клас за папкою: запасне правило «Ромби»
W=G.makeWorld({tiles:{r:{folderId:'f'},w:{}},tileFolders:[{id:'f',name:'Ромби'}],placements:[]},{});
eq('запасне правило, коли тегів «підлога» ніде нема',[G.tileClass(W,'r'),G.tileClass(W,'w')],[0,2]);
console.log(fails?'FAILS: '+fails:'ALL PASS'); process.exit(fails?1:0);

// Юніт-тести ядра гри без браузера: node tests/test-gamecore.js
const G=require('../js/game-core.js'); let fails=0;
const eq=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b); if(!ok)fails++; console.log((ok?'OK  ':'FAIL')+' '+n+(ok?'':'\n   got '+JSON.stringify(a)+'\n   exp '+JSON.stringify(b)));};
const mk=(extra={})=>G.makeWorld(Object.assign({gridType:'iso',cellSize:64,
  layers:[{id:'A',level:0},{id:'B',level:0},{id:'U',level:1},{id:'N',level:-2}],
  tiles:{wall:{pivotX:.5,pivotY:1},fl:{tag:'підлога',pivotX:.5,pivotY:.5},tree:{pivotX:.5,pivotY:1},beam:{tag:'балка',pivotX:.5,pivotY:1},r:{folderId:'f'}},
  tileFolders:[{id:'f',name:'Ромби'}],placements:[],collisions:[]},extra),{});
const P=(id,tileId,y,o={})=>Object.assign({id,tileId,x:0,y,z:1,scaleX:1,scaleY:1,layerId:'A'},o);
const names=l=>l.map(p=>p.actor?'ACTOR':p.id).join(' < ');
let W=mk();
// геометрія: тайл малюється там, де стоїть (жодного підйому поверху)
const a=G.box(W,P('a','wall',0,{group:'h',floor:1}),0), b=G.box(W,P('b','wall',0,{group:'h',floor:2}),0);
eq('поверх групи не зсуває тайл',a.y0-b.y0,0);
// покадрова прив'язка до ромба: кожен кадр має свою точку (anchorMode/edgeAnchorT), без неї — прив'язка тайла
{
  const Wf=mk({tiles:{door:{pivotX:.5,pivotY:1,size:undefined,animFrames:3,frames:[
    {x:0,w:10,pivotX:.5,pivotY:1,anchorMode:'center'},
    {x:10,w:10,pivotX:.5,pivotY:1,anchorMode:'edge',edgeAnchorT:0.5},
    {x:20,w:10,pivotX:.5,pivotY:1}]}}});
  Wf.size={door:{w:30,h:32}};
  const pd=P('d','door',0);
  const y0=G.box(Wf,pd,0).y0, y1=G.box(Wf,pd,1).y0, y2=G.box(Wf,pd,2).y0;
  eq('кадр 1 (edge) стоїть нижче кадру 0 (center)', y1>y0, true);
  eq('кадр без власної прив\'язки = прив\'язка тайла/першого кадру', y2, y0);
  // лінія сортування йде за прив'язкою ПОКАЗАНОГО кадру, а не першого
  const s0=G.sortY(Wf,P('d0','door',0,{animFrame:0})), s1=G.sortY(Wf,P('d1','door',0,{animFrame:1}));
  eq('лінія сортування: кадр 1 (edge) нижче кадру 0 (center)', s1>s0, true);
}
// персонаж ЗА групою: обʼєкти цієї групи вищого рівня й дах прозоріють; рівень персонажа й нижче — ні
{
  const Wg=mk(), wl=P('wl','wall',100,{group:'h',floor:1}), up=P('up','wall',100,{group:'h',floor:2,layerId:'U'}),
        rf=P('rf','wall',100,{group:'h',isRoof:true,layerId:'U'}), other=P('o','tree',100,{layerId:'U'});
  const list=[wl,up,rf,other];
  const behind={x:0,y:60,level:0}, front={x:0,y:200,level:0}, aside={x:500,y:60,level:0};
  let ord=G.drawOrder(Wg,list,behind), fd=G.fadeGroups(Wg,ord,behind);
  eq('за будинком: група h прозора', fd, {h:true});
  eq('вищий рівень групи прозорий', G.fadeAlpha(Wg,up,fd,behind), G.FADE_ALPHA);
  eq('дах прозорий', G.fadeAlpha(Wg,rf,fd,behind), G.FADE_ALPHA);
  eq('стіна рівня персонажа не прозора', G.fadeAlpha(Wg,wl,fd,behind), 1);
  eq('обʼєкт поза групою не прозорий', G.fadeAlpha(Wg,other,fd,behind), 1);
  ord=G.drawOrder(Wg,list,front); eq('перед будинком — нічого не прозоре', G.fadeGroups(Wg,ord,front), {});
  ord=G.drawOrder(Wg,list,aside); eq('збоку (не перекриває) — нічого не прозоре', G.fadeGroups(Wg,ord,aside), {});
  // усередині (ноги на підлозі групи свого рівня) діє «сховати верх», а не прозорість
  const inW=[P('fl1','fl',60,{group:'h',floor:1}),wl,up,rf], inA={x:0,y:60,level:0};
  const Wi=mk({placements:inW});  // insideGroups дивиться на ВСІ розміщення світу
  eq('усередині будинку — без прозорості', G.fadeGroups(Wi,G.drawOrder(Wi,inW,inA),inA), {});
  eq('плавний крок вниз', G.fadeStep(1,G.FADE_ALPHA,G.FADE_MS/2)<1, true);
  eq('крок не перескакує ціль', G.fadeStep(0.4,G.FADE_ALPHA,10000), G.FADE_ALPHA);
}
// порядок: рівень -> тег -> y
eq('вищий рівень над нижчим хоч y менший',names(G.drawOrder(W,[P('hi','tree',0,{layerId:'U'}),P('lo','tree',500)],null)),'lo < hi');
eq('від\'ємний рівень найнижче',names(G.drawOrder(W,[P('n','wall',999,{layerId:'N'}),P('a','wall',0)],null)),'n < a');
eq('рівень, вписаний в розміщення (p.level), головніший за шар',names(G.drawOrder(W,[P('x','wall',0,{layerId:'A',level:5}),P('y','wall',500,{layerId:'U'})],null)),'y < x');
eq('в рівні: підлога < стоячий < балка',names(G.drawOrder(W,[P('beam','beam',0),P('tree','tree',500),P('g','fl',900)],null)),'g < tree < beam');
eq('тінь між підлогою і стоячими',names(G.drawOrder(W,[P('tree','tree',10),P('s','wall',900,{shadowOf:'tree'}),P('g','fl',700)],null)),'g < s < tree');
eq('тінь на обʼєкті: одразу після приймача, перед тим, хто попереду',names(G.drawOrder(W,[P('front','tree',300),P('ov','wall',0,{shadowOn:'rcv',shadowCls:2,shadowY:200.01}),P('rcv','tree',200),P('back','tree',100)],null)),'back < rcv < ov < front');
eq('тінь на балці (клас БАЛКА): над стоячими, після балки',names(G.drawOrder(W,[P('beam','beam',50),P('ov','wall',0,{shadowOn:'beam',shadowCls:3,shadowY:50.01}),P('tree','tree',900)],null)),'tree < beam < ov');
eq('тінь з рівнем поверхні (p.level, вписаний при експорті) — під персонажем нижчого рівня, хоч дерево вище',names(G.drawOrder(W,[P('tree','tree',200,{layerId:'U'}),P('s','wall',210,{layerId:'U',level:0,shadowOf:'tree'})],{x:0,y:100,level:0})),'s < ACTOR < tree');
eq('без вписаного рівня тінь лежить на рівні шару обʼєкта (як було)',names(G.drawOrder(W,[P('tree','tree',200,{layerId:'U'}),P('s','wall',210,{layerId:'U',shadowOf:'tree'})],{x:0,y:100,level:0})),'ACTOR < s < tree');
eq('папка «Ромби» без тега — не підлога',[G.tileClass(W,'r'),G.tileClass(W,'wall')],[2,2]);
eq('група/поверх групи порядок не чіпають',names(G.drawOrder(W,[P('w2','wall',10,{group:'h',floor:2}),P('t','tree',50),P('w1','wall',90,{group:'h',floor:1})],null)),'w2 < t < w1');
eq('рівність: позиція шару, далі номер',names(G.drawOrder(W,[P('b1','wall',10,{layerId:'B'}),P('a1','wall',10),P('a2','wall',10)],null)),'a1 < a2 < b1');
// персонаж
eq('персонаж: рівень і y ніг',names(G.drawOrder(W,[P('up','wall',0,{layerId:'U'}),P('down','wall',999,{layerId:'N'}),P('same','wall',50)],{x:0,y:60,level:0})),'down < same < ACTOR < up');
// будинок: ховання за поверхом групи під ногами
const house=[P('f1','fl',100,{group:'h',floor:1}),P('f2','fl',100,{group:'h',floor:2,layerId:'U'}),P('r','wall',100,{group:'h',isRoof:true,layerId:'U'}),P('wall','wall',140,{group:'h',floor:1})];
W.placements=house; // insideGroups дивиться на placements світу
eq('на 1 поверсі: верх і дах сховано',names(G.drawOrder(W,house,{x:0,y:84,level:0})),'f1 < ACTOR < wall');
eq('на 2 поверсі: дах сховано, нижче видно',names(G.drawOrder(W,house,{x:0,y:84,level:1})),'f1 < wall < f2 < ACTOR');
eq('поза будинком усе видно',names(G.drawOrder(W,house,{x:900,y:900,level:0})),'f1 < wall < ACTOR < f2 < r');
// колізії: упирається й ковзає; діють лише на своєму рівні
W=mk({collisions:[{id:'c',shape:'rect',x0:-200,y0:-20,x1:200,y1:20,type:'solid',level:0}]});
let st={x:0,y:-90,level:0,zone:null}; G.step(W,st,0,100);
eq('стіна зупиняє (ноги 4px)',st.y<=-24&&st.y>=-27,true);
st={x:0,y:-90,level:1,zone:null}; G.step(W,st,0,100);
eq('колізія іншого рівня не діє',st.y,100);
st={x:0,y:0,level:0,zone:null}; G.step(W,st,0,60);
eq('усередині колізії можна вийти',st.y,60);
// переходи: ПРОСТЕ правило — зона має level і toLevel; щойно персонаж рівня зони заходить у неї, його рівень стає toLevel.
// Страховка: після переходу зони мовчать, поки не вийшов з УСІХ зон (інакше накладені зони «0 -> 1» і «1 -> 0» гойдали б рівень).
W=mk({collisions:[{id:'A',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',level:0,toLevel:1},{id:'B',shape:'rect',x0:-20,y0:30,x1:20,y1:100,type:'floorTransition',level:1,toLevel:0}]});
st={x:0,y:-10,level:0,zone:null}; const path=[-10,10,25,35,50,80,120,90,60,35,20,10,-10].map(y=>{G.step(W,st,0,y);return st.level;});
eq('сходи з накладеними зонами: вгору — одразу при вході в «0 -> 1», вниз — при вході в «1 -> 0», без гойдання',path,[0,1,1,1,1,1,1,0,0,0,0,0,0]);
st={x:0,y:-10,level:0,zone:null}; eq('зайшов у зону й вийшов назад — рівень уже змінився (як написано в зоні)',[-10,10,20,10,-10].map(y=>{G.step(W,st,0,y);return st.level;}),[0,1,1,1,1]);
// одна зона без пари працює сама: «рівень 1 -> веде на 2»
W=mk({collisions:[{id:'Z',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',level:1,toLevel:2}]});
st={x:0,y:-10,level:1,zone:null}; eq('одна зона «1 -> 2» без пари: зайшов — рівень 2',[-10,10,30,60].map(y=>{G.step(W,st,0,y);return st.level;}),[1,2,2,2]);
st={x:0,y:-10,level:0,zone:null}; eq('персонаж іншого рівня зону не чіпає',[-10,10,30].map(y=>{G.step(W,st,0,y);return st.level;}),[0,0,0]);
// «веде на» = свій рівень — нічого не робить
W=mk({collisions:[{id:'Z',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',level:1,toLevel:1}]});
st={x:0,y:-10,level:1,zone:null}; eq('зона «1 -> 1» нічого не змінює',[-10,10,30].map(y=>{G.step(W,st,0,y);return st.level;}),[1,1,1]);
// вежа: 4 окремі зони 1->2, 2->1, 2->3, 3->2 (кожна окремо, не впритик)
W=mk({collisions:[
  {id:'t12',shape:'rect',x0:-20,y0:100,x1:20,y1:120,type:'floorTransition',level:1,toLevel:2},
  {id:'t21',shape:'rect',x0:-20,y0:0,x1:20,y1:20,type:'floorTransition',level:2,toLevel:1},
  {id:'t23',shape:'rect',x0:-20,y0:200,x1:20,y1:220,type:'floorTransition',level:2,toLevel:3},
  {id:'t32',shape:'rect',x0:-20,y0:100,x1:20,y1:120,type:'floorTransition',level:3,toLevel:2}]});
st={x:0,y:-40,level:1,zone:null}; const up=[-40,110,150,210,260].map(y=>{G.step(W,st,0,y);return st.level;});
eq('вежа вгору: 1 -> 2 -> 3',up,[1,2,2,3,3]);
const dn=[260,110,60,10,-40].map(y=>{G.step(W,st,0,y);return st.level;});
eq('вежа вниз: 3 -> 2 -> 1',dn,[3,2,2,1,1]);
// ланцюг зон, що накладаються (як у вежі): «1 -> 2» накладається на «2 -> 3» — вгору проходить без зупинок
W=mk({collisions:[
  {id:'u12',shape:'rect',x0:-20,y0:0,x1:20,y1:60,type:'floorTransition',level:1,toLevel:2},
  {id:'u23',shape:'rect',x0:-20,y0:40,x1:20,y1:120,type:'floorTransition',level:2,toLevel:3},
  {id:'u32',shape:'rect',x0:-20,y0:100,x1:20,y1:180,type:'floorTransition',level:3,toLevel:2}]});
st={x:0,y:-20,level:1,zone:null}; eq('накладені зони вгору: 1 -> 2 -> 3, зворотна «3 -> 2» не гойдає',[-20,10,50,90,110,140,200].map(y=>{G.step(W,st,0,y);return st.level;}),[1,2,3,3,3,3,3]);
st={x:0,y:200,level:3,zone:null}; eq('накладені зони: з верхньої зони «3 -> 2» вниз',[200,140,110,50,10,-20].map(y=>{G.step(W,st,0,y);return st.level;}),[3,2,2,2,2,2]);
console.log(fails?'FAILS: '+fails:'ALL PASS'); process.exit(fails?1:0);

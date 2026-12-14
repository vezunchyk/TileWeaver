# Лінія сортування (2 точки) у браузері: галочка в налаштуваннях текстури, точки A/B на карті, перетяг, збереження. python3 tests/sortline-e2e.py
import json, os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.dirname(__file__)+'/..')
fails=[]
def check(name, cond, info=''):
    print(('OK   ' if cond else 'FAIL ')+name+(' '+str(info) if (info!='' and not cond) else ''))
    if not cond: fails.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900})
    errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)[:300]))
    pg.on('console',lambda m:errs.append('CONSOLE '+m.text[:200]) if m.type=='error' and 'ERR_NAME' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.goto('file://'+ROOT+'/index.html'); pg.wait_for_timeout(1200)
    pg.evaluate("""()=>new Promise(res=>{
      function mk(id,w,h,color,extra){var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);
        var url=c.toDataURL();var im=new Image();im.src=url;project.tiles[id]=Object.assign({name:id,img:im,dataURL:url,folderId:null},extra||{});return new Promise(r=>{im.onload=r;});}
      Promise.all([mk('wall',100,50,'#b5651d',{pivotX:0.5,pivotY:1}),mk('door',90,50,'#777',{pivotX:0.5,pivotY:1})]).then(()=>{
        project.layers=[{id:'L1',name:'a',visible:true,locked:false,level:0,baseZ:10}]; project.activeLayerId='L1';
        project.placements=[{id:'w1',tileId:'wall',x:0,y:200,scaleX:1,scaleY:1,flipX:false,z:1,layerId:'L1'}];
        render(); res();});})""")
    # 1. галочка в налаштуваннях текстури
    pg.evaluate("()=>openRename('wall')")
    check('1 галочка видна і вимкнена за замовчуванням', pg.evaluate("()=>{var c=document.getElementById('sortLineEnabled');return c.checked===false && document.getElementById('sortLineSection').offsetParent!==null}"))
    pg.evaluate("()=>{document.getElementById('sortLineEnabled').checked=true}")
    pg.click('#renameOk'); pg.wait_for_timeout(150)
    sl=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('1 після OK створена лінія з on=true на рівні pivot', sl and sl['on'] is True and sl['ax']==0 and sl['bx']==1 and sl['ay']==1 and sl['by']==1, sl)
    # 2. точки на карті
    pg.evaluate("()=>{tool='pan'; view.zoom=1; view.panX=215; view.panY=300; selected={type:'placement',id:'w1'}; render();}")
    pos=pg.evaluate("""()=>{var p=placementById('w1'), w=pvLineWorld(p), a=worldToScreen(w.ax,w.ay), b=worldToScreen(w.bx,w.by), r=wrap.getBoundingClientRect();
      return {ax:a.x+r.left, ay:a.y+r.top, bx:b.x+r.left, by:b.y+r.top, w:w};}""")
    check('2 A ліворуч, B праворуч від pivot, обидві на y=200', pos['w']['ax']==-50 and pos['w']['bx']==50 and pos['w']['ay']==200 and pos['w']['by']==200, pos['w'])
    # 3. перетяг B вгору на 25 px (дійсно мишею через pointer-обробники)
    pg.mouse.move(pos['bx'],pos['by']); pg.mouse.down(); pg.mouse.move(pos['bx'],pos['by']-10,steps=3); pg.mouse.move(pos['bx'],pos['by']-25,steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    sl=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('3 перетяг B змінив лише B (y частка 1 -> 0.5), A на місці', abs(sl['by']-0.5)<0.03 and sl['bx']==1 and sl['ax']==0 and sl['ay']==1, sl)
    pv=pg.evaluate("()=>({x:project.tiles.wall.pivotX,y:project.tiles.wall.pivotY,ancDx:project.tiles.wall.ancDx||0,ancDy:project.tiles.wall.ancDy||0,py:placementById('w1').y})")
    check('3 pivot і розміщення не зрушили', pv['x']==0.5 and pv['y']==1 and pv['ancDx']==0 and pv['ancDy']==0 and pv['py']==200, pv)
    # 4. порядок у «Перегляді»: персонаж ліворуч/праворуч
    r=pg.evaluate("""()=>{var p=placementById('w1'); pvs.on=true; pvs.level=0; var out=[];
      [[-50,190],[50,190]].forEach(function(xy){pvs.x=xy[0]; pvs.y=xy[1]; out.push(pvBuildOrder([p]).map(q=>q===PV_ACTOR?'ACTOR':q.id).join('<'));}); pvs.on=false; return out;}""")
    check('4 «Перегляд»: ліворуч (лінія низько) стіна над персонажем, праворуч — персонаж над стіною', r==['ACTOR<w1','w1<ACTOR'], r)
    # 5. вимкнули галочку — одна точка, як раніше, маркерів A/B немає
    pg.evaluate("()=>openRename('wall')")
    check('5 галочка стоїть, коли лінія увімкнена', pg.evaluate("()=>document.getElementById('sortLineEnabled').checked"))
    pg.evaluate("()=>{document.getElementById('sortLineEnabled').checked=false}"); pg.click('#renameOk'); pg.wait_for_timeout(100)
    check('5 вимкнено: pvLineWorld = null, pvSy = y pivot', pg.evaluate("()=>pvLineWorld(placementById('w1'))===null && pvSy(placementById('w1'))===200"))
    check('5 точки збережено (при повторному вмиканні повертаються)', pg.evaluate("()=>project.tiles.wall.sortLine.on===false && project.tiles.wall.sortLine.by<1"))
    pg.evaluate("()=>{project.tiles.wall.sortLine.on=true}")
    # 6. збереження/завантаження й експорт
    ser=pg.evaluate("()=>JSON.stringify(serializeProject(true))")
    d=json.loads(ser)
    check('6 збереження проєкту містить sortLine', d['tiles']['wall'].get('sortLine',{}).get('on') is True, d['tiles']['wall'])
    exp=pg.evaluate("()=>JSON.stringify(serializeProject())")
    check('6 експорт для гри містить sortLine', json.loads(exp)['tiles']['wall'].get('sortLine',{}).get('on') is True)
    # 7. тайл з кадрами різної ширини: галочка прихована, лінія не діє
    pg.evaluate("""()=>{project.tiles.door.animFrames=2; project.tiles.door.frames=[{x:0,w:45,pivotX:.5,pivotY:1},{x:45,w:45,pivotX:.5,pivotY:1}]; project.tiles.door.sortLine={on:true,ax:0,ay:1,bx:1,by:.5};
      project.placements.push({id:'d1',tileId:'door',x:0,y:300,scaleX:1,scaleY:1,flipX:false,z:1,layerId:'L1'});}""")
    check('7 тайл із кадрами ігнорує лінію', pg.evaluate("()=>pvLineWorld(placementById('d1'))===null && pvSy(placementById('d1'))===300"))
    pg.evaluate("()=>openRename('door')")
    check('7 у діалозі тайла з кадрами галочки немає', pg.evaluate("()=>document.getElementById('sortLineSection').offsetParent===null"))
    pg.evaluate("()=>{document.getElementById('renameModal').style.display='none'}")
    check('нема помилок у консолі', not errs, errs[:3])
    b.close()
print('FAILS: %d'%len(fails) if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)

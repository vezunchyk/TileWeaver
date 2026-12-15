# Розріз на 2 частини (2 точки сортування) у браузері: галочка й крок у налаштуваннях текстури, точки A/B/S на карті,
# перетяг, малювання частин (картинка не змінюється), «Перегляд», збереження. python3 tests/sortline-e2e.py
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
      function mk(id,w,h,extra){var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');
        for(var yy=0;yy<h;yy++)for(var xx=0;xx<w;xx++){x.fillStyle='rgb('+((xx*5)%256)+','+((yy*7)%256)+','+((xx+yy)%256)+')';x.fillRect(xx,yy,1,1);}
        var url=c.toDataURL();var im=new Image();im.src=url;project.tiles[id]=Object.assign({name:id,img:im,dataURL:url,folderId:null},extra||{});return new Promise(r=>{im.onload=r;});}
      Promise.all([mk('wall',100,50,{pivotX:0.5,pivotY:1}),mk('door',90,50,{pivotX:0.5,pivotY:1})]).then(()=>{
        project.layers=[{id:'L1',name:'a',visible:true,locked:false,level:0,baseZ:10}]; project.activeLayerId='L1';
        project.placements=[{id:'w1',tileId:'wall',x:0,y:200,scaleX:1,scaleY:1,flipX:false,z:1,layerId:'L1'}];
        tool='pan'; view.zoom=1; view.panX=215; view.panY=300; selected=null; render(); res();});})""")
    def shot():
        # знімок ЛИШЕ області текстури на основному полотні (решта містить рухомі елементи інтерфейсу);
        # полотно перемальовується на наступному кадрі, тому після render() чекаємо кадр-два
        pg.evaluate("()=>{selected=null; render();}"); pg.wait_for_timeout(150)
        return pg.evaluate("""()=>{var c=document.querySelector('canvas'), d=c.getContext('2d').getImageData(150,440,130,70).data, h=0;
          for(var i=0;i<d.length;i++){ h=(h*31+d[i])|0; } return h+':'+d.length;}""")
    plain=shot()
    # 1. галочка в налаштуваннях текстури
    pg.evaluate("()=>openRename('wall')")
    check('1 галочка видна й вимкнена, блок кроку прихований', pg.evaluate("()=>{var c=document.getElementById('sortLineEnabled');return c.checked===false && document.getElementById('sortLineSection').offsetParent!==null && document.getElementById('sortStepBox').offsetParent===null}"))
    pg.evaluate("()=>{var c=document.getElementById('sortLineEnabled'); c.checked=true; c.dispatchEvent(new Event('change'));}")
    check('1 після увімкнення зʼявляється блок кроку', pg.evaluate("()=>document.getElementById('sortStepBox').offsetParent!==null"))
    pg.click('#renameOk'); pg.wait_for_timeout(150)
    sl=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('1 створено: A і B на чвертях ширини, на рівні pivot, без кроку', sl and sl['on'] is True and sl['ax']==0.25 and sl['bx']==0.75 and sl['ay']==1 and sl['by']==1 and not sl.get('step'), sl)
    # 2. картинка з розрізом виглядає ТОЧНО так само (частини складаються в ціле)
    pg.evaluate("()=>{window.__pc=0; var o=SortRules.partImage; SortRules.partImage=function(){window.__pc++; return o.apply(this,arguments);};}")
    check('2 з розрізом на 2 частини картинка не змінилась (піксель у піксель)', shot()==plain)
    check('2 малювання справді йде по частинах (обидві частини запитано)', pg.evaluate("()=>window.__pc")>=2, pg.evaluate("()=>window.__pc"))
    # 3. точки на карті
    pg.evaluate("()=>{selected={type:'placement',id:'w1'}; render();}")
    pos=pg.evaluate("""()=>{var p=placementById('w1'), w=pvLineWorld(p), a=worldToScreen(w.ax,w.ay), b=worldToScreen(w.bx,w.by), r=wrap.getBoundingClientRect();
      return {ax:a.x+r.left, ay:a.y+r.top, bx:b.x+r.left, by:b.y+r.top, w:w};}""")
    check('3 A ліворуч (-25), B праворуч (25), обидві на y=200', pos['w']['ax']==-25 and pos['w']['bx']==25 and pos['w']['ay']==200 and pos['w']['by']==200, pos['w'])
    # 4. перетяг B вгору на 25 px
    pg.mouse.move(pos['bx'],pos['by']); pg.mouse.down(); pg.mouse.move(pos['bx'],pos['by']-10,steps=3); pg.mouse.move(pos['bx'],pos['by']-25,steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    sl=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('4 перетяг B змінив лише B (y частка 1 -> 0.5)', abs(sl['by']-0.5)<0.03 and sl['bx']==0.75 and sl['ax']==0.25 and sl['ay']==1, sl)
    pv=pg.evaluate("()=>({x:project.tiles.wall.pivotX,y:project.tiles.wall.pivotY,ancDx:project.tiles.wall.ancDx||0,py:placementById('w1').y})")
    check('4 pivot і розміщення не зрушили', pv['x']==0.5 and pv['y']==1 and pv['ancDx']==0 and pv['py']==200, pv)
    # 5. порядок: у «Перегляді» персонаж між частинами, незалежно від x
    r=pg.evaluate("""()=>{var p=placementById('w1'); pvs.on=true; pvs.level=0; var out=[];
      [[-50,190],[50,190]].forEach(function(xy){pvs.x=xy[0]; pvs.y=xy[1]; out.push(pvBuildOrder([p]).map(q=>q===PV_ACTOR?'ACTOR':(q.sortPart===undefined?'w1':'w1#'+q.sortPart)).join('<'));}); pvs.on=false; return out;}""")
    check('5 «Перегляд»: частина #1 (права, y=175) < персонаж (190) < частина #0 (ліва, y=200)', r==['w1#1<ACTOR<w1#0','w1#1<ACTOR<w1#0'], r)
    # 6. крок розрізу
    pg.evaluate("()=>openRename('wall')")
    check('6 у діалозі видно крок вимкненим', pg.evaluate("()=>document.getElementById('sortStepEnabled').checked===false && document.getElementById('sortStepBox').offsetParent!==null"))
    pg.evaluate("()=>{document.getElementById('sortStepEnabled').checked=true; document.getElementById('sortStepDir').value='r';}"); pg.click('#renameOk'); pg.wait_for_timeout(150)
    sl=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('6 крок увімкнено: S посередині, напрям ↗', sl.get('step') is True and sl['sx']==0.5 and sl['sy']==0.5 and sl['sd']=='r', sl)
    check('6 з кроком картинка теж не змінилась (піксель у піксель)', shot()==plain)
    pg.evaluate("()=>{selected={type:'placement',id:'w1'}; render();}")
    s=pg.evaluate("""()=>{var p=placementById('w1'), g=pvPlacementGeom(p), sl=project.tiles.wall.sortLine, w=SortRules.linePointWorld(g,sl.sx,sl.sy), q=worldToScreen(w.x,w.y), r=wrap.getBoundingClientRect(); return {x:q.x+r.left,y:q.y+r.top};}""")
    pg.mouse.move(s['x'],s['y']); pg.mouse.down(); pg.mouse.move(s['x']+8,s['y']-5,steps=3); pg.mouse.move(s['x']+20,s['y']-10,steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    sl2=pg.evaluate("()=>project.tiles.wall.sortLine")
    check('6 перетяг S змінив лише S (вправо й угору), A/B на місці', sl2['sx']>0.55 and sl2['sy']<0.45 and sl2['ax']==0.25 and abs(sl2['by']-0.5)<0.03, sl2)
    check('6 після перетягу S картинка все одно ціла', shot()==plain)
    # 7. збереження/експорт
    d=json.loads(pg.evaluate("()=>JSON.stringify(serializeProject(true))"))
    t=d['tiles']['wall'].get('sortLine',{})
    check('7 збереження проєкту містить розріз і крок', t.get('on') is True and t.get('step') is True and t.get('sd')=='r' and 'sx' in t and 'sy' in t, t)
    exp=json.loads(pg.evaluate("()=>JSON.stringify(serializeProject())"))
    check('7 експорт для гри містить розріз і крок', exp['tiles']['wall'].get('sortLine',{}).get('step') is True)
    # 8. вимкнули — як раніше
    pg.evaluate("()=>openRename('wall')"); pg.evaluate("()=>{document.getElementById('sortLineEnabled').checked=false}"); pg.click('#renameOk'); pg.wait_for_timeout(100)
    check('8 вимкнено: pvLineWorld = null, pvSy = y pivot, точки збережено', pg.evaluate("()=>pvLineWorld(placementById('w1'))===null && pvSy(placementById('w1'))===200 && project.tiles.wall.sortLine.on===false && project.tiles.wall.sortLine.step===true"))
    check('8 вимкнено: картинка та сама', shot()==plain)
    # 9. кадри різної ширини
    pg.evaluate("""()=>{project.tiles.door.animFrames=2; project.tiles.door.frames=[{x:0,w:45,pivotX:.5,pivotY:1},{x:45,w:45,pivotX:.5,pivotY:1}]; project.tiles.door.sortLine={on:true,ax:.25,ay:1,bx:.75,by:.5};
      project.placements.push({id:'d1',tileId:'door',x:0,y:300,scaleX:1,scaleY:1,flipX:false,z:1,layerId:'L1'});}""")
    check('9 тайл із кадрами ігнорує розріз', pg.evaluate("()=>pvLineWorld(placementById('d1'))===null && pvSy(placementById('d1'))===300"))
    pg.evaluate("()=>openRename('door')")
    check('9 у діалозі тайла з кадрами розрізу немає', pg.evaluate("()=>document.getElementById('sortLineSection').offsetParent===null"))
    pg.evaluate("()=>{document.getElementById('renameModal').style.display='none'}")
    check('нема помилок у консолі', not errs, errs[:3])
    b.close()
print('FAILS: %d'%len(fails) if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)

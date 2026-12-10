# Наскрізний тест редактора (рівні шарів, порядок, малювання, колізії, «Перегляд»): python3 tests/e2e.py
import json, os, sys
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
      Promise.all([mk('wall',64,96,'#b5651d',{pivotX:0.5,pivotY:1}),mk('tree',48,96,'#2e7d32',{pivotX:0.5,pivotY:1}),mk('fl',64,32,'#555',{pivotX:0.5,pivotY:0.5,tag:'підлога'})]).then(res);})""")
    # --- 1. порядок: рівень шару головніший ---
    r=pg.evaluate("""()=>{
      project.layers=[{id:'L1',name:'low',visible:true,locked:false,level:0,baseZ:10},{id:'L2',name:'high',visible:true,locked:false,level:2,baseZ:20}];
      project.activeLayerId='L1';
      var b={x:0,scaleX:1,scaleY:1,flipX:false,z:1};
      project.placements=[Object.assign({id:'front',tileId:'tree',y:200,layerId:'L1'},b),Object.assign({id:'crown',tileId:'tree',y:0,layerId:'L2'},b)];
      return sortPlacements(project.placements.slice()).map(p=>p.id).join('<');}""")
    check('1 вищий рівень над нижчим, хоч y менший', r=='front<crown', r)
    # --- 2. тап «Ставити»: тайл стає під курсором, без підйому; z = baseZ+1 ---
    pg.evaluate("()=>{activeTileId='wall'; tool='place'; snapOn=false; view.panX=215;view.panY=520;view.zoom=1; project.activeLayerId='L2'; setActiveGroup('h'); setEditFloor(2,false); render();}")
    box=pg.evaluate("()=>{var r=wrap.getBoundingClientRect();return {l:r.left,t:r.top}}")
    cx,cy=box['l']+100, box['t']+300
    pg.mouse.click(cx,cy); pg.wait_for_timeout(250)
    r=pg.evaluate("""([cx,cy])=>{var q=project.placements[project.placements.length-1];var rr=wrap.getBoundingClientRect();var w=screenToWorld(cx-rr.left,cy-rr.top);
      return {y:q.y,cursorY:Math.round(w.y),floor:q.floor,group:q.group,layer:q.layerId,z:q.z}}""",[cx,cy])
    check('2 тайл під курсором (жодного підйому поверху)', abs(r['y']-r['cursorY'])<=1, r)
    check('2 поверх групи записано, шар активний', r['floor']==2 and r['group']=='h' and r['layer']=='L2', r)
    # --- 3. UI: немає кнопки H, немає ▲▼ ---
    bar=pg.evaluate("()=>document.getElementById('floorBar').innerText.replace(/\\n/g,'|')")
    check('3 у панелі поверхів немає кнопки висоти H', 'H64' not in bar, bar)
    pg.evaluate("()=>{setActiveGroup(null); tool='pan'; selected={type:'placement',id:'front'}; updateSelPanel&&updateSelPanel(); render();}")
    pg.wait_for_timeout(200)
    panel=pg.evaluate("()=>{var e=document.getElementById('selPanel');return e?e.innerHTML:''}")
    check('3 у панелі виділення сховано z (▲ ▼ 🔢)', ('dataAct' not in panel and 'data-act' not in panel) or ('data-act="zUp"' not in panel and 'data-act="zDown"' not in panel and 'data-act="layer"' not in panel), panel[:200])
    # --- 4. шар: рівень через меню ---
    pg.once('dialog', lambda d: d.accept('-4'))
    pg.evaluate("()=>{project.activeLayerId='L1'; renderLayersStrip(); var g=[...layersStrip.querySelectorAll('button')].pop(); g.click();}")
    pg.evaluate("()=>{layerPopup.querySelector('[data-a=level]').click();}")
    pg.wait_for_timeout(200)
    lv=pg.evaluate("()=>project.layers.find(l=>l.id==='L1').level")
    check('4 рівень шару змінюється з меню (від\'ємний можна)', lv==-4, lv)
    strip=pg.evaluate("()=>layersStrip.innerText.replace(/\\n/g,'|')")
    check('4 стрічка шарів відсортована за рівнем', strip.index('Р-4')<strip.index('Р2'), strip)
    # об'єднання різних рівнів заборонено
    pg.evaluate("()=>{window.__confirm=0; window.confirm=function(){window.__confirm++; return true;}; var g=[...layersStrip.querySelectorAll('button')].pop(); g.click(); layerPopup.querySelector('[data-a=merge]').click();}")
    n=pg.evaluate("()=>[project.layers.length, window.__confirm]")
    check('4 «Об\'єднати» блокується для різних рівнів', n==[2,0], n)
    # --- 5. колізії: рівень за замовчуванням = рівень активного шару; рамка малюється там, де показано ---
    pg.evaluate("()=>{project.layers.find(l=>l.id==='L1').level=0; project.activeLayerId='L2'; project.collisions=[]; tool='collision'; collisionMode='rect'; collisionType='solid'; collisionLevel=null; buildModeBar(); render();}")
    s0=pg.evaluate("()=>{var w=worldToScreen(-32,-100),r=wrap.getBoundingClientRect();return {x:w.x+r.left,y:w.y+r.top}}")
    s1=pg.evaluate("()=>{var w=worldToScreen(32,-40),r=wrap.getBoundingClientRect();return {x:w.x+r.left,y:w.y+r.top}}")
    pg.mouse.move(s0['x'],s0['y']); pg.mouse.down(); pg.mouse.move(s1['x'],s1['y'],steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    c=pg.evaluate("()=>project.collisions[0]&&{level:project.collisions[0].level,y0:project.collisions[0].y0,y1:project.collisions[0].y1,onFloor:project.collisions[0].onFloor}")
    check('5 колізія отримала рівень активного шару (2)', c and c['level']==2 and c['onFloor'] is None, c)
    check('5 колізія збережена там, де намальована (без зсуву)', c and abs(c['y0']+100)<=2 and abs(c['y1']+40)<=2, c)
    # --- 6. «Перегляд»: колізія рівня 2 діє на персонажа рівня 2, не діє на рівні 0 ---
    pg.evaluate("()=>{tool='pan'; pvSetOn(true); pvs.collide=true; pvs.level=2; pvs.x=0; pvs.y=0; pvMoveTo(0,-90);}")
    y2=pg.evaluate("()=>pvs.y")
    pg.evaluate("()=>{pvs.level=0; pvs.x=0; pvs.y=0; pvMoveTo(0,-90);}")
    y0=pg.evaluate("()=>pvs.y")
    check('6 колізія рівня 2 зупиняє персонажа рівня 2', y2>-40, y2)
    check('6 колізія рівня 2 не діє на персонажа рівня 0', y0==-90, y0)
    pg.screenshot(path='/tmp/e2e_preview.png')
    pg.evaluate("()=>pvSetOn(false)")
    # --- 7. збереження/експорт ---
    d=pg.evaluate("()=>{var e=serializeProject(); var s=serializeProject(true); return {ver:e.version, hasFloorH:('floorH' in e), levels:e.placements.map(p=>p.level).join(','), saveLevel:s.placements[0].level, layers:e.layers.map(l=>l.level).join(',')}}")
    check('7 експорт: версія 6, без floorH, рівень у кожному розміщенні', d['ver']==6 and not d['hasFloorH'] and d['levels']!='' , d)
    check('7 збереження проєкту рівні в розміщення не пише', d['saveLevel'] is None, d)
    # завантаження старого проєкту (шари без level) не ламається: рівень = 0
    ok=pg.evaluate("""()=>{var e=JSON.parse(JSON.stringify(serializeProject())); e.layers.forEach(l=>delete l.level); loadProjectData(e); return project.layers.every(l=>l.level===0);}""")
    check('7 старий проєкт без level завантажується (рівень 0)', ok)
    # --- 8. тінь лягає на шар поверхні: рівень тіні = рівень цього шару ---
    r=pg.evaluate("""()=>{
      project.layers=[{id:'G',name:'ground',visible:true,locked:false,level:0,baseZ:10},{id:'C',name:'crowns',visible:true,locked:false,level:3,baseZ:20}];
      project.activeLayerId='C';
      var b={x:0,scaleX:1,scaleY:1,flipX:false,z:1};
      project.placements=[Object.assign({id:'crown',tileId:'tree',y:0,layerId:'C'},b),Object.assign({id:'shad',tileId:'wall',y:30,layerId:'C',shadowOf:'crown',sdx:0,sdy:30},b),Object.assign({id:'obj',tileId:'tree',y:500,layerId:'G'},b)];
      renderLayersStrip(); var g=[...layersStrip.querySelectorAll('button')].pop(); g.click(); return layerPopup.innerText.replace(/\\n/g,'|');}""")
    check('8 у меню шару є пункт про тіні', 'Тіні цього шару' in r, r)
    pg.once('dialog', lambda d: d.accept('1'))
    pg.evaluate("()=>{layerPopup.querySelector('[data-a=shadowlayer]').click();}")
    pg.wait_for_timeout(300)
    r=pg.evaluate("()=>({lay:placementById('shad').layerId, order:sortPlacements(project.placements.slice()).map(p=>p.id).join('<'), cfg:project.layers.find(l=>l.id==='C').shadowLayerId})")
    check('8 тінь переїхала на шар поверхні (ground)', r['lay']=='G' and r['cfg']=='G', r)
    check('8 тінь рівня землі під об\'єктом того ж рівня і під кроною вищого', r['order']=='shad<obj<crown', r)
    check('нема помилок у консолі', not errs, errs)
    b.close()
print('FAILS: %d'%len(fails) if fails else 'ALL PASS')
sys.exit(1 if fails else 0)

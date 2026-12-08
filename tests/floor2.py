import json,os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)[:300]))
    pg.goto('file://'+os.path.abspath(os.path.dirname(__file__)+'/../index.html')); pg.wait_for_timeout(900)
    pg.evaluate("""()=>new Promise(res=>{var c=document.createElement('canvas');c.width=64;c.height=96;var x=c.getContext('2d');x.fillStyle='#b5651d';x.fillRect(0,0,64,96);
      var url=c.toDataURL();var im=new Image();im.src=url;project.tiles.wall={name:'wall',img:im,dataURL:url,folderId:null,pivotX:0.5,pivotY:1};im.onload=res;})""")
    pg.evaluate("""()=>{project.placements.length=0;project.collisions.length=0;
      var base={tileId:'wall',x:0,y:0,z:1,layerId:project.activeLayerId,scaleX:1,scaleY:1,flipX:false,group:'h'};
      project.placements.push(Object.assign({id:'w2'},base,{floor:2}));
      view.zoom=1;view.panX=215;view.panY=560;setActiveGroup('h');setEditFloor(2,false);render();}""")
    box=pg.evaluate("()=>{var r=wrap.getBoundingClientRect();return {l:r.left,t:r.top}}")
    # 1. колізія «з текстури»: тап по піднятому тайлу
    pg.evaluate("()=>{tool='collision';collisionMode='texture';collisionType='solid';collisionFloor=2;render();}")
    s=pg.evaluate("()=>{var q=project.placements[0],bb=placementBBox(q),w=worldToScreen((bb.x0+bb.x1)/2,(bb.y0+bb.y1)/2),r=wrap.getBoundingClientRect();return {x:w.x+r.left,y:w.y+r.top,drawn:[bb.y0,bb.y1]}}")
    pg.mouse.click(s['x'],s['y']); pg.wait_for_timeout(200)
    c=pg.evaluate("()=>{var c=project.collisions[0];if(!c)return null;var b=collisionBBox(c);return {shape:c.shape,onFloor:c.onFloor,y0:b.y0,y1:b.y1,ground:'wall footprint should be y -96..0'}}")
    print('1 texture collision (ground coords):',json.dumps(c),'| tile drawn y:',s['drawn'])
    # 2. малювання прямокутника руками на 2 поверсі поверх піднятого тайла
    pg.evaluate("()=>{project.collisions.length=0;tool='collision';collisionMode='rect';collisionFloor=2;render();}")
    s0=pg.evaluate("()=>{var w=worldToScreen(-32,-160),r=wrap.getBoundingClientRect();return {x:w.x+r.left,y:w.y+r.top}}")
    s1=pg.evaluate("()=>{var w=worldToScreen(32,-64),r=wrap.getBoundingClientRect();return {x:w.x+r.left,y:w.y+r.top}}")
    pg.mouse.move(s0['x'],s0['y']); pg.mouse.down(); pg.mouse.move(s1['x'],s1['y'],steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    c=pg.evaluate("()=>{var c=project.collisions[0];return c&&{shape:c.shape,x0:c.x0,y0:c.y0,x1:c.x1,y1:c.y1,onFloor:c.onFloor}}")
    print('2 drawn rect over the raised wall -> stored (ground):',json.dumps(c))
    # 3. персонаж на 2 поверсі впирається там, де намальована стіна
    pg.evaluate("()=>{tool='pan';pvSetOn(true);pvs.collide=true;pvs.floor=2;pvs.x=0;pvs.y=70;render();}")
    pg.evaluate("()=>{pvMoveTo(0,-60);}")
    r=pg.evaluate("()=>({y:pvs.y,screenWallBottomY:placementBBox(project.placements[0]).y1})")
    print('3 actor on floor 2 walking up stops at y=',r['y'],'(collision bottom at ground y=0, feet reach 4)')
    # 4. колізія видима там же, де персонаж (не зсунута)
    pg.evaluate("()=>{pvs.y=0;render();}")
    pg.screenshot(path='/tmp/shots/floor2.png')
    # 5. вибір і хіт-тест піднятої колізії
    pg.evaluate("()=>{pvSetOn(false);tool='collision';collisionMode='rect';collisionFloor=2;render();}")
    h=pg.evaluate("()=>{var bb=placementBBox(project.placements[0]);var w=screenToPlace(0,0);var w2=worldToScreen((bb.x0+bb.x1)/2,(bb.y0+bb.y1)/2);var r=wrap.getBoundingClientRect();var p=screenToPlace(w2.x,w2.y);return !!hitTestCollision(p.x,p.y)}")
    print('5 tap on raised collision selects it:',h)
    print('\\n'.join(errs) or 'NO ERRORS')
    b.close()

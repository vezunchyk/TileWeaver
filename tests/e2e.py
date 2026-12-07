import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900})
    errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)[:300]))
    pg.on('console',lambda m:errs.append('CONSOLE '+m.text[:200]) if m.type=='error' and 'ERR_NAME' not in m.text else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.dirname(__file__)+'/../index.html')+''); pg.wait_for_timeout(1000)
    # тестові тайли
    pg.evaluate("""()=>new Promise(res=>{
      function mk(id,w,h,color,extra){var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);x.fillStyle='#000';x.fillRect(0,h-4,w,4);
        var url=c.toDataURL();var im=new Image();im.src=url;project.tiles[id]=Object.assign({name:id,img:im,dataURL:url,folderId:null},extra||{});return new Promise(r=>{im.onload=r;});}
      Promise.all([mk('wall',64,96,'#b5651d',{pivotX:0.5,pivotY:1}),mk('tree',48,96,'#2e7d32',{pivotX:0.5,pivotY:1}),mk('fl',64,32,'#555',{pivotX:0.5,pivotY:0.5,tag:'підлога'})]).then(res);})""")
    r=pg.evaluate("""()=>{
      activeTileId='wall'; tool='place';
      var out={};
      // два поверхи в одній клітинці
      var base={tileId:'wall',x:0,y:0,z:1,layerId:project.activeLayerId,scaleX:1,scaleY:1,flipX:false};
      project.placements.push(Object.assign({id:'a1'},base,{floor:1,group:'h'}));
      project.placements.push(Object.assign({id:'a2'},base,{floor:2,group:'h'}));
      project.placements.push({id:'tr',tileId:'tree',x:0,y:60,z:1,layerId:project.activeLayerId,scaleX:1,scaleY:1,flipX:false,floor:1});
      var b1=placementBBox(project.placements[0]), b2=placementBBox(project.placements[1]);
      out.liftDiff=b1.y0-b2.y0; out.H=floorH();
      out.order=sortPlacements(project.placements.slice()).map(p=>p.id).join('<');
      view.panX=215; view.panY=520; view.zoom=2; render();
      return out;}""")
    print('1',json.dumps(r))
    pg.screenshot(path='/tmp/shots/two_floors.png')
    # 2. тап на поверсі 2: збережений y = курсор + підйом
    pg.evaluate("()=>{ setActiveGroup('h'); setEditFloor(2,false); view.panX=215; view.panY=520; view.zoom=1; snapOn=false; render(); }")
    box=pg.evaluate("()=>{var r=wrap.getBoundingClientRect();return {l:r.left,t:r.top}}")
    cx,cy=box['l']+100, box['t']+300
    pg.mouse.click(cx,cy); pg.wait_for_timeout(200)
    r=pg.evaluate("""()=>{var q=project.placements[project.placements.length-1];var w=screenToWorld(%f-wrap.getBoundingClientRect().left,%f-wrap.getBoundingClientRect().top);
      return {floor:q.floor,y:q.y,cursorY:Math.round(w.y),lift:editFloorLift(),n:project.placements.length}}"""%(cx,cy))
    print('2',json.dumps(r), '| group:', pg.evaluate("()=>project.placements[project.placements.length-1].group"))
    # 3. pivot-маркер: перетягнути вгору на 20px зображення; картинка має лишитись на місці
    r=pg.evaluate("""()=>{ setEditFloor(1,false); tool='pan'; selected={type:'placement',id:'a1'}; view.zoom=1; view.panX=215; view.panY=520; render();
       var p=placementById('a1'); var m=pivotMarkerScreen(p); var rr=wrap.getBoundingClientRect();
       return {mx:m.x+rr.left,my:m.y+rr.top,bb:placementBBox(p),pv:tilePivot(project.tiles.wall),x:p.x,y:p.y}}""")
    print('3a',json.dumps(r))
    pg.mouse.move(r['mx'],r['my']); pg.mouse.down(); pg.mouse.move(r['mx'],r['my']-20,steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
    r2=pg.evaluate("""()=>{var p=placementById('a1');var q=placementById('a2');return {bb:placementBBox(p),bb2:placementBBox(q),pv:tilePivot(project.tiles.wall),x:p.x,y:p.y,sortY:pvSy(p)}}""")
    print('3b',json.dumps(r2))
    pg.screenshot(path='/tmp/shots/after_pivot.png')
    # 4. режими показу
    r=pg.evaluate("""()=>{setActiveGroup('h');floorShow='upto';var a=floorShowAlpha(placementById('a2'));floorShow='only';var c=floorShowAlpha(placementById('a1'));floorShow='all';return {upto_floor2_when_active1:a,only_active:c}}""")
    print('4',json.dumps(r))
    # 5. збереження/відновлення H
    r=pg.evaluate("""()=>{project.floorH=48; var d=JSON.parse(JSON.stringify(serializeProject())); return d.floorH}""")
    print('5 floorH saved',r)

    # 6. СЦЕНАРІЙ «Рука vs налаштування»: тайл на грані ромба, зсув pivot маркером,
    #    видалити й поставити заново — має стати точно так само
    r=pg.evaluate("""()=>{
      project.placements.length=0; setEditFloor(1,false); snapOn=true; view.zoom=1; view.panX=215; view.panY=500;
      var u=project.tiles.wall; u.edgeAnchorT=0.5; u.pivotX=0.5; u.pivotY=1; delete u.ancDx; delete u.ancDy; activeTileId='wall'; tool='place'; render();
      return {ok:1}}""")
    box=pg.evaluate("()=>{var r=wrap.getBoundingClientRect();return {l:r.left,t:r.top}}")
    cx,cy=box['l']+215, box['t']+330
    pg.mouse.click(cx,cy); pg.wait_for_timeout(150)
    a=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p),x:p.x,y:p.y,id:p.id}}")
    pg.evaluate("()=>{tool='pan';selected={type:'placement',id:project.placements[0].id};render();}")
    m=pg.evaluate("()=>{var p=project.placements[0],m=pivotMarkerScreen(p),r=wrap.getBoundingClientRect();return {x:m.x+r.left,y:m.y+r.top}}")
    pg.mouse.move(m['x'],m['y']); pg.mouse.down(); pg.mouse.move(m['x']+6,m['y']-30,steps=5); pg.mouse.up(); pg.wait_for_timeout(150)
    b2=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p),x:p.x,y:p.y,anc:[project.tiles.wall.ancDx,project.tiles.wall.ancDy]}}")
    pg.evaluate("()=>{project.placements.length=0;selected=null;tool='place';activeTileId='wall';render();}")
    pg.mouse.click(cx,cy); pg.wait_for_timeout(150)
    c2=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p),x:p.x,y:p.y}}")
    same=lambda u,v: all(abs(u['bb'][k]-v['bb'][k])<0.01 for k in ('x0','y0','x1','y1'))
    print('6 edge tile; anchor shift',b2['anc'],'| image stayed after marker move:',same(a,b2),'| re-placed identical:',same(a,c2),'| stored p',(a['x'],a['y']),(b2['x'],b2['y']),(c2['x'],c2['y']))

    # 7. Налаштування текстури після зсуву маркером: «застосувати до всіх» і «OK» НЕ зсувають текстури,
    #    а picker показує ТУ САМУ точку (pivot + зсув)
    pg.evaluate("()=>{project.placements.length=0;selected=null;tool='place';activeTileId='wall';render();}")
    pg.mouse.click(cx,cy); pg.wait_for_timeout(150)
    pg.evaluate("()=>{tool='pan';selected={type:'placement',id:project.placements[0].id};render();}")
    m=pg.evaluate("()=>{var p=project.placements[0],m=pivotMarkerScreen(p),r=wrap.getBoundingClientRect();return {x:m.x+r.left,y:m.y+r.top}}")
    pg.mouse.move(m['x'],m['y']); pg.mouse.down(); pg.mouse.move(m['x']-8,m['y']+14,steps=5); pg.mouse.up(); pg.wait_for_timeout(150)
    before=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p),sy:pvSy(p),t:Object.assign({},{pv:tilePivot(project.tiles.wall),e:project.tiles.wall.edgeAnchorT,ax:project.tiles.wall.ancDx,ay:project.tiles.wall.ancDy})}}")
    pg.evaluate("()=>{ openRename('wall'); }"); pg.wait_for_timeout(200)
    pk=pg.evaluate("()=>({px:pendingPivotX,py:pendingPivotY,ax:pendingAncX,ay:pendingAncY,e:pendingEdgeT})")
    pg.evaluate("()=>{document.getElementById('anchorApplyFolderBtn').click();}"); pg.wait_for_timeout(100)
    mid=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p)}}")
    pg.evaluate("()=>{document.getElementById('renameOk').click();}"); pg.wait_for_timeout(150)
    after=pg.evaluate("()=>{var p=project.placements[0];return {bb:placementBBox(p),sy:pvSy(p)}}")
    ok=lambda u,v: all(abs(u['bb'][k]-v['bb'][k])<0.01 for k in ('x0','y0','x1','y1'))
    print('7 picker shows marker point:',abs(pk['px']-before['t']['pv']['x'])<1e-9 and abs(pk['py']-before['t']['pv']['y'])<1e-9 and pk['ax']==before['t']['ax'] and pk['ay']==before['t']['ay'],'| apply-to-folder keeps image:',ok(before,mid),'| OK keeps image:',ok(before,after),'| sort line same:',before['sy']==after['sy'])

    # 8. «Перегляд»: галочка «Колізії». Без галочки персонаж проходить крізь стіну, з галочкою упирається й ковзає
    pg.evaluate("""()=>{project.placements.length=0;project.collisions.length=0;selected=null;tool='pan';
      project.collisions.push({id:'c1',shape:'rect',x0:-200,y0:-20,x1:200,y1:20,type:'solid',onFloor:1});
      project.collisions.push({id:'c2',shape:'rect',x0:-200,y0:100,x1:200,y1:140,type:'trigger',onFloor:1});
      view.zoom=1;view.panX=215;view.panY=450;pvSetOn(true);pvs.x=0;pvs.y=-90;pvs.floor=1;render();}""")
    vis=pg.evaluate("()=>document.getElementById('pvCollBtn').style.display")
    def drag(x0,y0,x1,y1):
        pg.mouse.move(x0,y0); pg.mouse.down(); pg.mouse.move(x1,y1,steps=25); pg.mouse.up(); pg.wait_for_timeout(120)
    def actor_px():
        return pg.evaluate("()=>{var f=worldToScreen(pvs.x,pvs.y-pvLiftY()),r=wrap.getBoundingClientRect();return {x:f.x+r.left,y:f.y+r.top}}")
    a=actor_px(); drag(a['x'],a['y']-2,a['x'],a['y']+160)
    free=pg.evaluate("()=>({x:pvs.x,y:pvs.y})")
    pg.evaluate("()=>{pvs.x=0;pvs.y=-90;render();}")
    pg.evaluate("()=>document.getElementById('pvCollBtn').click()")
    st=pg.evaluate("()=>({txt:document.getElementById('pvCollBtn').textContent,collide:pvs.collide,show:showCollisions})")
    a=actor_px(); drag(a['x'],a['y']-2,a['x']+40,a['y']+160)
    blk=pg.evaluate("()=>({x:pvs.x,y:pvs.y,inside:pvBlockedAt(pvColliders(),pvs.x,pvs.y)})")
    pg.evaluate("()=>{pvs.x=0;pvs.y=-90;pvs.floor=2;render();}")
    a=actor_px(); drag(a['x'],a['y']-2,a['x'],a['y']+160)
    other=pg.evaluate("()=>({y:pvs.y})")
    pg.evaluate("()=>{pvs.floor=1;pvs.x=0;pvs.y=-90;document.getElementById('pvCollBtn').click();}")
    off=pg.evaluate("()=>({collide:pvs.collide,show:showCollisions})")
    print('8 button visible in preview:',vis=='', '| no tick: passed wall to y=',free['y'],'| ticked',st['txt'],'show collisions on:',st['show'],'| blocked at y=',blk['y'],'(wall starts at y=-20; feet reach 4px) x moved by slide:',blk['x'],'inside wall:',blk['inside'],'| other floor ignores wall, y=',other['y'],'| untick:',off)
    pg.evaluate("()=>pvSetOn(false)")
    print('\n'.join(errs) or 'NO ERRORS')
    b.close()

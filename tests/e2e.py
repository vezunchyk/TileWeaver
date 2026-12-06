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
      project.placements.push(Object.assign({id:'a1'},base,{floor:1}));
      project.placements.push(Object.assign({id:'a2'},base,{floor:2}));
      project.placements.push({id:'tr',tileId:'tree',x:0,y:60,z:1,layerId:project.activeLayerId,scaleX:1,scaleY:1,flipX:false,floor:1});
      var b1=placementBBox(project.placements[0]), b2=placementBBox(project.placements[1]);
      out.liftDiff=b1.y0-b2.y0; out.H=floorH();
      out.order=sortPlacements(project.placements.slice()).map(p=>p.id).join('<');
      view.panX=215; view.panY=520; view.zoom=2; render();
      return out;}""")
    print('1',json.dumps(r))
    pg.screenshot(path='/tmp/shots/two_floors.png')
    # 2. тап на поверсі 2: збережений y = курсор + підйом
    pg.evaluate("()=>{ setEditFloor(2,false); view.panX=215; view.panY=520; view.zoom=1; snapOn=false; render(); }")
    box=pg.evaluate("()=>{var r=wrap.getBoundingClientRect();return {l:r.left,t:r.top}}")
    cx,cy=box['l']+100, box['t']+300
    pg.mouse.click(cx,cy); pg.wait_for_timeout(200)
    r=pg.evaluate("""()=>{var q=project.placements[project.placements.length-1];var w=screenToWorld(%f-wrap.getBoundingClientRect().left,%f-wrap.getBoundingClientRect().top);
      return {floor:q.floor,y:q.y,cursorY:Math.round(w.y),lift:editFloorLift(),n:project.placements.length}}"""%(cx,cy))
    print('2',json.dumps(r))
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
    r=pg.evaluate("""()=>{setEditFloor(1,false);floorShow='upto';var a=floorShowAlpha(placementById('a2'));floorShow='only';var c=floorShowAlpha(placementById('a1'));floorShow='all';return {upto_floor2_when_active1:a,only_active:c}}""")
    print('4',json.dumps(r))
    # 5. збереження/відновлення H
    r=pg.evaluate("""()=>{project.floorH=48; var d=JSON.parse(JSON.stringify(serializeProject())); return d.floorH}""")
    print('5 floorH saved',r)
    print('\n'.join(errs) or 'NO ERRORS')
    b.close()

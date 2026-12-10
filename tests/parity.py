# Звірка game-core.js з редактором на реальній карті.
# Запуск: python3 tests/parity.py <шлях до експорту .json>
import sys,os,json,random
from playwright.sync_api import sync_playwright
root=os.path.abspath(os.path.dirname(__file__)+'/..')
path=sys.argv[1] if len(sys.argv)>1 else root+'/tests/fixtures/map.json'
data=json.load(open(path,encoding='utf-8'))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    pg.goto('file://'+root+'/index.html'); pg.wait_for_timeout(800)
    pg.add_script_tag(path=root+'/js/game-core.js')
    pg.evaluate("(d)=>{loadProjectData(d);}",data)
    pg.wait_for_function("()=>Object.values(project.tiles).every(t=>!t.img||(t.img.complete&&t.img.naturalWidth))",timeout=60000)
    res=pg.evaluate("""()=>{
      var out={};
      var sizes={}; Object.keys(project.tiles).forEach(function(id){var im=project.tiles[id].img; if(im) sizes[id]={w:im.naturalWidth,h:im.naturalHeight};});
      var W=GameCore.makeWorld(JSON.parse(JSON.stringify(serializeProject())), sizes);
      // у світі гри — ті самі placements/колізії, що й в редакторі
      W.placements=project.placements; W.collisions=project.collisions; W.tiles=project.tiles;
      out.n=project.placements.length;
      // 1. рамки
      var bad=0, bad2=0, worst=0;
      project.placements.forEach(function(p){
        var tile=project.tiles[p.tileId]; var fr=(tile&&tile.frames&&tile.frames.length>1)?[0,1]:[0];
        fr.forEach(function(fi){ var a=placementRenderBBox(p,fi), g=GameCore.box(W,p,fi);
          ['x0','y0','x1','y1'].forEach(function(k){ var d=Math.abs(a[k]-g[k]); if(d>1e-9){ bad++; worst=Math.max(worst,d);} }); });
        var a2=placementBBox(p), g2=GameCore.officialBox(W,p); ['x0','y0','x1','y1'].forEach(function(k){ if(Math.abs(a2[k]-g2[k])>1e-9) bad2++; });
      });
      out.boxMismatch=bad+bad2;
      // 2. порядок малювання без персонажа
      pvs.on=false;
      var ed=sortPlacements(project.placements.slice()).map(function(p){return p.id;});
      var gm=GameCore.drawOrder(W,project.placements.slice(),null).map(function(p){return p.id;});
      var diff=0; for(var i=0;i<ed.length;i++) if(ed[i]!==gm[i]) diff++;
      out.orderDiffNoActor=diff;
      // 3. порядок малювання з персонажем у різних місцях
      var grp=project.placements.filter(function(p){return p.group;});
      var gx=grp.reduce(function(s,p){return s+p.x;},0)/grp.length, gy=grp.reduce(function(s,p){return s+p.y;},0)/grp.length;
      var lvls=pvLevels(), tests=[], dd=0, cnt=0;
      lvls.forEach(function(f){ for(var i=0;i<24;i++){ var x=Math.round(gx+(Math.random()-0.5)*260), y=Math.round(gy+(Math.random()-0.5)*160);
        pvs.on=true; pvs.x=x; pvs.y=y; pvs.level=f;
        var e2=pvBuildOrder(project.placements.slice()).map(function(p){return p===PV_ACTOR?'ACTOR':p.id;});
        var g2=GameCore.drawOrder(W,project.placements.slice(),{x:x,y:y,level:f}).map(function(p){return p===GameCore.ACTOR?'ACTOR':p.id;});
        cnt++; var same=e2.length===g2.length && e2.every(function(v,k){return v===g2[k];}); if(!same) dd++; } });
      out.orderCases=cnt; out.orderDiffWithActor=dd;
      pvs.on=false;
      // 4. колізії й переходи: випадкові кроки
      var stepsBad=0, steps=0, floorChanges=0;
      lvls.forEach(function(f2){
        pvs.on=true; pvs.collide=true; pvs.level=f2; pvs.x=Math.round(gx); pvs.y=Math.round(gy); pvs.zone=null;
        var st={x:pvs.x,y:pvs.y,level:f2,zone:null};
        for(var k=0;k<400;k++){
          var tx=Math.round(pvs.x+(Math.random()-0.5)*70), ty=Math.round(pvs.y+(Math.random()-0.5)*50);
          pvMoveTo(tx,ty); var before=st.level; GameCore.step(W,st,tx,ty);
          steps++; if(st.level!==before) floorChanges++;
          if(st.x!==pvs.x||st.y!==pvs.y||st.level!==pvs.level){ stepsBad++; st={x:pvs.x,y:pvs.y,level:pvs.level,zone:pvs.zone}; }
        }
      });
      out.walkSteps=steps; out.walkMismatch=stepsBad; out.floorChangesSeen=floorChanges;
      // 5. сходи: проходимо з зони одного поверху в зону-партнер і назад — поверх має змінитись і збігатись з редактором
      var zA=project.collisions.find(function(c){return c.type==='floorTransition'&&c.toLevel!=null;}), zB=zA&&project.collisions.find(function(c){return c.type==='floorTransition'&&(c.level||0)===zA.toLevel&&c.toLevel===(zA.level||0);});
      out.stairsChecked=!!(zA&&zB); out.stairsMismatch=0; out.stairsFloorChanges=0;
      if(zA&&zB){
        function pick(inZ,notZ){ var xs=inZ.pts.map(function(q){return q.x;}),ys=inZ.pts.map(function(q){return q.y;});
          for(var x=Math.min.apply(0,xs);x<=Math.max.apply(0,xs);x++) for(var y=Math.min.apply(0,ys);y<=Math.max.apply(0,ys);y++) if(GameCore.shapeHas(inZ,x,y)&&!GameCore.shapeHas(notZ,x,y)) return {x:x,y:y}; }
        var pa=pick(zA,zB), pb=pick(zB,zA), path=[];
        for(var i=0;i<=30;i++) path.push({x:Math.round(pa.x+(pb.x-pa.x)*i/30),y:Math.round(pa.y+(pb.y-pa.y)*i/30)});
        for(var i=30;i>=0;i--) path.push({x:Math.round(pa.x+(pb.x-pa.x)*i/30),y:Math.round(pa.y+(pb.y-pa.y)*i/30)});
        pvs.on=true; pvs.collide=true; pvs.level=(zA.level||0); pvs.zone=null; pvs.x=pa.x; pvs.y=pa.y;
        var st2={x:pa.x,y:pa.y,level:(zA.level||0),zone:null}; var prev=pvs.level;
        path.forEach(function(q){ pvMoveTo(q.x,q.y); GameCore.step(W,st2,q.x,q.y);
          if(pvs.level!==prev){ out.stairsFloorChanges++; prev=pvs.level; }
          if(st2.x!==pvs.x||st2.y!==pvs.y||st2.level!==pvs.level){ out.stairsMismatch++; st2={x:pvs.x,y:pvs.y,level:pvs.level,zone:pvs.zone}; } });
      }
      pvs.on=false;
      return out;}""")
    print(json.dumps(res,ensure_ascii=False,indent=1)); print('errors:',errs or 'none')
    ok=res['boxMismatch']==0 and res['orderDiffNoActor']==0 and res['orderDiffWithActor']==0 and res['walkMismatch']==0 and res['stairsMismatch']==0 and (not res['stairsChecked'] or res['stairsFloorChanges']>=1)
    print('PARITY','PASS' if ok else 'FAIL')
    b.close(); sys.exit(0 if ok else 1)

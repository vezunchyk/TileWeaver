# Переходи між рівнями в «Перегляді» (просте правило: зайшов у зону рівня — рівень став «веде на»): python3 tests/stairs.py
import os,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto('file://'+os.path.abspath(os.path.dirname(__file__)+'/../index.html')); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{project.collisions.length=0;
      project.layers=[{id:'g',name:'g',visible:true,locked:false,level:0,baseZ:10},{id:'u',name:'u',visible:true,locked:false,level:1,baseZ:20}];
      project.collisions.push({id:'A',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',level:0,toLevel:1});
      project.collisions.push({id:'B',shape:'rect',x0:-20,y0:30,x1:20,y1:100,type:'floorTransition',level:1,toLevel:0});
      pvSetOn(true); pvs.collide=true; pvs.level=0; pvs.x=0; pvs.y=-10; pvs.zone=null;
      window.walk=function(y){ pvMoveTo(0,y); return pvs.level; }}""")
    walk=lambda y: pg.evaluate("(y)=>walk(y)",y)
    seq=[]
    for y in [-10,10,25,35,50,80,120,90,60,35,20,10,-10]: seq.append((y,walk(y)))
    print('up-and-down path (y,level):',seq)
    pg.evaluate("()=>{pvs.level=0;pvs.zone=null;pvs.y=-10;}")
    back=[(y,walk(y)) for y in [-10,10,20,10,-10]]
    print('enter and go back (level already changed):',back)
    pg.evaluate("()=>{pvs.level=1;pvs.zone=null;pvs.y=120;}")
    top=[(y,walk(y)) for y in [120,90,60,90,120]]
    print('top landing in and out (enters 1->0 zone):',top)
    ok=[f for _,f in seq]==[0,1,1,1,1,1,1,0,0,0,0,0,0] and [f for _,f in back]==[0,1,1,1,1] and [f for _,f in top]==[1,0,0,0,0]
    print('RESULT','PASS' if ok else 'FAIL', errs or '')
    b.close()

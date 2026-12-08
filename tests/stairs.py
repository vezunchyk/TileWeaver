# Переходи між поверхами в «Перегляді»: python3 tests/stairs.py
import os,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':430,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto('file://'+os.path.abspath(os.path.dirname(__file__)+'/../index.html')); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{project.collisions.length=0;
      project.collisions.push({id:'A',shape:'rect',x0:-20,y0:0,x1:20,y1:40,type:'floorTransition',onFloor:1,fromFloor:1,toFloor:2});
      project.collisions.push({id:'B',shape:'rect',x0:-20,y0:30,x1:20,y1:100,type:'floorTransition',onFloor:2,fromFloor:2,toFloor:1});
      pvSetOn(true); pvs.collide=true; pvs.floor=1; pvs.x=0; pvs.y=-10; pvs.zone=null;
      window.walk=function(y){ pvMoveTo(0,y); return pvs.floor; }}""")
    walk=lambda y: pg.evaluate("(y)=>walk(y)",y)
    seq=[]
    for y in [-10,10,25,35,50,80,120,90,60,35,20,10,-10]: seq.append((y,walk(y)))
    print('up-and-down path (y,floor):',seq)
    # зайшов у сходи знизу і повернувся назад тим самим боком: поверх не змінився
    pg.evaluate("()=>{pvs.floor=1;pvs.zone=null;pvs.y=-10;}")
    back=[(y,walk(y)) for y in [-10,10,20,10,-10]]
    print('enter and go back (stays 1):',back)
    # зверху: заходжу на сходи з майданчика 2-го поверху й повертаюсь
    pg.evaluate("()=>{pvs.floor=2;pvs.zone=null;pvs.y=120;}")
    top=[(y,walk(y)) for y in [120,90,60,90,120]]
    print('top landing in and out (stays 2):',top)
    ok=[f for _,f in seq]==[1,1,1,1,2,2,2,2,2,2,1,1,1] and all(f==1 for _,f in back) and all(f==2 for _,f in top)
    print('RESULT','PASS' if ok else 'FAIL', errs or '')
    b.close()

const vm=require('vm'),fs=require('fs');
function load(f){const c={};vm.createContext(c);vm.runInContext(fs.readFileSync(f,'utf8')+'\n;this.T=traceOpaqueContour;',c);return c.T}
const newT=load(require('path').join(__dirname,'../js/tools/collision.js'));
function img(W,H,x0,y0,x1,y1){const a=new Uint8Array(W*H);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)a[y*W+x]=255;return a}
const bb=c=>c&&[Math.min(...c.map(p=>p.x)),Math.min(...c.map(p=>p.y)),Math.max(...c.map(p=>p.x)),Math.max(...c.map(p=>p.y))];
const assert=require('assert');
// 1) плоска стіна 64x64: непрозоре x5..58, y10..60 (низ=61). Стара смуга була 48..61 (нижня чверть); тепер +3 вгору, +4 нижче основи
let a=img(64,64,5,10,58,60), c=bb(newT(a,64,0,64,64,1,true));
assert.deepStrictEqual([c[1],c[3]],[45,65],'ноги: 3 px вгору й 4 px нижче основи');
// 2) НЕ «Ноги» — без змін (звичайний контур по непрозорих пікселях)
c=bb(newT(a,64,0,64,64,1,false)); assert.deepStrictEqual(c,[5,10,59,61],'«З текстури» не змінилась');
// 3) дуже низька текстура: смуга не виходить вище її верху
a=img(32,32,2,15,29,16); c=bb(newT(a,32,0,32,32,1,true)); assert.ok(c[1]>=15 && c[3]===21,'низька текстура: не вище верху, +4 вниз');
// 4) похила основа: нижня межа зсунулась на 4 px
const W=64,H=64,b=new Uint8Array(W*H);for(let x=0;x<W;x++){const bot=20+Math.floor(x/2);for(let y=2;y<=bot;y++)b[y*W+x]=255}
c=bb(newT(b,W,0,W,H,1,true)); assert.deepStrictEqual([c[1],c[3]],[13,56],'похила основа: +3 вгору, +4 вниз');
console.log('feet: OK');

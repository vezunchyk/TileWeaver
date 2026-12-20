/* js/shadow-cast.js — тінь, що падає НА сусідній обʼєкт (приймач). Без DOM: чисті піксельні розрахунки, тестуються в node.

   Модель. Тінь на землі = силует обʼєкта, де піксель на висоті h зсунуто по землі на h·k у напрямку світла
   (екранний зсув: (sx·h·k, 0.5·sy·h·k), див. buildShadow у js/ui/selection-panel.js). Приймач — обʼєкт із колізією-основою
   (багатокутник на землі) і спрайтом. Промінь тіні на висоті h над землею, пройшовши по землі відстань t = k·h,
   лягає на ґрунт. Якщо на шляху стоїть приймач, промінь упирається в нього:
     • у БОКОВУ ГРАНЬ — на висоті h = t/k над точкою входу e в контур основи (екранна позиція e − (0,h));
       видно лише грані, що дивляться вниз екраном (нормаль основи має ny > 0) і назустріч променю (n·d < 0);
     • у ВЕРХ приймача — якщо промінь на вході вищий за верх Htop: точка q основи, піднята на Htop, береться з землі
       як g = q + k·Htop·d (зсув усієї тіні на сталий вектор).
   Обчислення ЗВОРОТНЕ (для кожного пікселя спрайта приймача шукаємо піксель тіні на землі) — без дірок.
   Результат — RGBA-картинка в рамці спрайта приймача: темні пікселі лише там, де є непрозорий піксель приймача. */
(function(root){
  // Образ {x0, y0, w, h, data} — RGBA у світових пікселях (1:1), x0/y0 — світовий кут лівого верхнього пікселя.
  function alphaAt(im, wx, wy){
    var x = Math.floor(wx - im.x0), y = Math.floor(wy - im.y0);
    if(x < 0 || y < 0 || x >= im.w || y >= im.h) return 0;
    return im.data[(y * im.w + x) * 4 + 3];
  }
  function pointInPoly(x, y, pts){
    var inside = false;
    for(var i = 0, j = pts.length - 1; i < pts.length; j = i++){
      var xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if(((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  // Колізія (rect / circle / poly) -> контур-багатокутник у світових координатах
  function shapePoly(s){
    if(!s) return null;
    if(s.shape === 'poly' && s.pts && s.pts.length >= 3) return s.pts.map(function(q){ return { x:q.x, y:q.y }; });
    if(s.shape === 'circle'){
      var out = [], n = 20; for(var i = 0; i < n; i++){ var a = i / n * Math.PI * 2; out.push({ x:s.x + Math.cos(a) * s.r, y:s.y + Math.sin(a) * s.r / 2 }); }
      return out;
    }
    if(s.shape === 'rect' || (s.x0 != null && s.x1 != null)){
      var x0 = Math.min(s.x0, s.x1), x1 = Math.max(s.x0, s.x1), y0 = Math.min(s.y0, s.y1), y1 = Math.max(s.y0, s.y1);
      return [{ x:x0, y:y0 }, { x:x1, y:y0 }, { x:x1, y:y1 }, { x:x0, y:y1 }];
    }
    return null;
  }
  function polyBox(pts){
    var b = { x0:1e9, y0:1e9, x1:-1e9, y1:-1e9 };
    pts.forEach(function(q){ if(q.x < b.x0) b.x0 = q.x; if(q.x > b.x1) b.x1 = q.x; if(q.y < b.y0) b.y0 = q.y; if(q.y > b.y1) b.y1 = q.y; });
    return b;
  }
  // Ребра контуру, повернуті «назовні» (нормаль n — одинична, назовні), лише без вертикальних по x (їх у екрані не видно).
  function polyEdges(pts){
    var area = 0, n = pts.length, edges = [];
    for(var i = 0; i < n; i++){ var a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
    var sgn = area >= 0 ? 1 : -1; // area>0 (в екранних осях y вниз) — обхід за годинниковою стрілкою
    for(i = 0; i < n; i++){
      var p = pts[i], q = pts[(i + 1) % n], ex = q.x - p.x, ey = q.y - p.y, len = Math.sqrt(ex * ex + ey * ey);
      if(len < 1e-6) continue;
      edges.push({ ax:p.x, ay:p.y, bx:q.x, by:q.y, nx:sgn * ey / len, ny:-sgn * ex / len });
    }
    return edges;
  }
  // Верх приймача над основою: найвищий непрозорий піксель спрайта в смузі x контуру; Htop = верх контуру − цей піксель.
  function autoTop(rec, box){
    var top = 1e9, xa = Math.max(rec.x0, Math.floor(box.x0)), xb = Math.min(rec.x0 + rec.w - 1, Math.ceil(box.x1));
    for(var x = xa; x <= xb; x++){
      for(var y = 0; y < rec.h; y++){ if(rec.data[(y * rec.w + (x - rec.x0)) * 4 + 3] > 10){ if(rec.y0 + y < top) top = rec.y0 + y; break; } }
    }
    if(top === 1e9) return 0;
    return Math.max(0, Math.round(box.y0 - top));
  }
  // opts: { sh: образ тіні на землі, rec: образ приймача (як він намальований), poly: контур основи [{x,y}],
  //         dir: [sx, sy] (SH_DIRS), k: довжина тіні (cfg.len), top: висота верху приймача в px (необов'язково; авто за спрайтом) }
  // Повертає { x0, y0, w, h, data, px, top } або null, якщо тінь на приймач не лягає.
  function cast(opts){
    var sh = opts.sh, rec = opts.rec, poly = opts.poly, k = +opts.k;
    if(!sh || !rec || !poly || poly.length < 3 || !(k > 0)) return null;
    var sx = opts.dir[0], sy = opts.dir[1], dx = sx, dy = 0.5 * sy;        // dx,dy — зсув по землі на 1 px висоти·k: (sx, sy/2)·k·h
    var box = polyBox(poly), edges = polyEdges(poly);
    var top = (opts.top != null) ? Math.max(0, +opts.top) : autoTop(rec, box);
    // ребра, у які промінь тіні упирається ЗЗОВНІ й які видно (нормаль униз екраном)
    var faces = edges.filter(function(e){ return e.ny > 0.2 && (e.nx * dx + e.ny * dy) < -1e-6 && Math.abs(e.bx - e.ax) > 0.5; });
    var out = new Uint8ClampedArray(rec.w * rec.h * 4), px = 0;
    var yMin = Math.max(rec.y0, Math.floor(box.y0 - top) - 1), yMax = Math.min(rec.y0 + rec.h - 1, Math.ceil(box.y1));
    var xMin = Math.max(rec.x0, Math.floor(box.x0) - 1), xMax = Math.min(rec.x0 + rec.w - 1, Math.ceil(box.x1) + 1);
    for(var Y = yMin; Y <= yMax; Y++){
      for(var X = xMin; X <= xMax; X++){
        var ri = ((Y - rec.y0) * rec.w + (X - rec.x0)) * 4;
        if(rec.data[ri + 3] <= 10) continue;
        var cx = X + 0.5, cy = Y + 0.5, gx, gy, hit = false;
        // 1) верх приймача: точка основи q = (x, y + Htop) всередині контуру, тінь береться з землі в q + k·Htop·d
        if(top > 0){
          var qy = cy + top;
          if(pointInPoly(cx, qy, poly)){
            gx = cx + k * top * dx; gy = qy + k * top * dy;
            if(alphaAt(sh, gx, gy) > 0){ hit = true; }
          }
        }
        // 2) бокова грань: вхід e на ребрі в тому ж x, висота h = ey − cy (0..Htop), тінь на землі в e + k·h·d
        if(!hit){
          for(var f = 0; f < faces.length && !hit; f++){
            var e = faces[f], lo = Math.min(e.ax, e.bx), hi = Math.max(e.ax, e.bx);
            if(cx < lo || cx > hi) continue;
            var ey = e.ay + (e.by - e.ay) * (cx - e.ax) / (e.bx - e.ax), h = ey - cy;
            if(h < 0 || (top > 0 && h > top + 0.5)) continue;
            gx = cx + k * h * dx; gy = ey + k * h * dy;
            if(alphaAt(sh, gx, gy) > 0) hit = true;
          }
        }
        if(!hit) continue;
        var si = (Math.floor(gy - sh.y0) * sh.w + Math.floor(gx - sh.x0)) * 4;
        out[ri] = sh.data[si]; out[ri + 1] = sh.data[si + 1]; out[ri + 2] = sh.data[si + 2]; out[ri + 3] = sh.data[si + 3];
        px++;
      }
    }
    if(!px) return null;
    return { x0:rec.x0, y0:rec.y0, w:rec.w, h:rec.h, data:out, px:px, top:top };
  }
  var api = { cast:cast, shapePoly:shapePoly, polyBox:polyBox, pointInPoly:pointInPoly, autoTop:autoTop };
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShadowCast = api;
})(typeof window !== 'undefined' ? window : this);

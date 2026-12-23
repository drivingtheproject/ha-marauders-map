/* World Map: "Where is France?" The kid puts a pin on the map; close enough counts.
 * Opened from the Game zone (modules/games.js), which loads this file, places.js (what to ask) and world.json
 * (the map, made by tools/world-map.js) the first time someone plays.
 *
 * A game is 10 questions: continents, oceans and seas, countries, cities and sights.
 *   3 stars = spot on, 2 = close, 1 = nearby, 0 = too far; what counts as nearby depends on the level (NEAR).
 * Points (a logged-in kid): cfg.mapPoints for every place found, spot on or nearby (1), at most cfg.mapMax a day (10),
 * counted in activity.worldmap[day][kid]. Given at once, so a screen that locks mid-game takes nothing away.
 *
 * Drawing: one canvas. While fingers move, the canvas only slides and stretches (CSS); it is redrawn when they let
 * go, which keeps it smooth on the frame's small processor. Pins and the name are ordinary elements on top. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;
  var RAD = Math.PI / 180, KM = 111.195;             // km in one degree
  var ROUND = 10, TOP = 83.6, BOTTOM = -78;

  // how far off still counts, in km: [country, continent or sea (from its edge), city or sight (from the spot)]
  var NEAR = { 1: { area: 600, spot: 900 }, 2: { area: 400, spot: 650 }, 3: { area: 250, spot: 400 } };
  var SNAP = 60;                                      // this close to the edge is as good as inside (tiny countries)

  // ── the map: Miller projection, in units of one degree at the equator ──
  function py(lat) { return -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD)) / RAD; }
  function lat(y) { return 2.5 * (Math.atan(Math.exp(-0.8 * y * RAD)) - Math.PI / 4) / RAD; }
  var Y0 = py(TOP), Y1 = py(BOTTOM), WW = 360, WH = Y1 - Y0;
  function toWorld(p) { return [p[0] + 180, py(Math.max(BOTTOM, Math.min(TOP, p[1]))) - Y0]; }

  var world = null;
  function load() {
    if (world) return Promise.resolve(world);
    var v = '?v=' + PH.VERSION;
    return Promise.all([
      fetch('games/world.json' + v).then(function (r) { if (!r.ok) throw new Error('map ' + r.status); return r.json(); }),
      PH.WORLD_PLACES ? null : PH.loadScript('games/places.js' + v)
    ]).then(function (a) {
      a[0].countries.forEach(function (c) {
        c.rings = c.r.map(function (d, ri) {
          var pts = [], x = 0, y = 0, b = [999, 999, -999, -999];
          for (var i = 0; i < d.length; i += 2) {
            x += d[i]; y += d[i + 1];
            var p = [x / a[0].q, y / a[0].q];
            pts.push(p);
            b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
          }
          return { pts: pts, box: b, c: (c.rc && c.rc[ri]) || c.c };
        });
        delete c.r;
        c.path = pathOf(c.rings);
      });
      return (world = a[0]);
    });
  }
  function pathOf(rings) {
    var p = new Path2D();
    rings.forEach(function (r) {
      r.pts.forEach(function (q, i) { var w = toWorld(q); if (i) p.lineTo(w[0], w[1]); else p.moveTo(w[0], w[1]); });
      p.closePath();
    });
    return p;
  }

  // ── how far a pin is from things ──
  function inRing(p, pts) {
    var hit = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }
  function inside(p, rings) {          // holes (a country inside another) turn it off again
    return rings.reduce(function (h, r) { return inRing(p, r.pts) ? !h : h; }, false);
  }
  function km(a, b) {
    var s = Math.pow(Math.sin((b[1] - a[1]) * RAD / 2), 2) + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.pow(Math.sin((b[0] - a[0]) * RAD / 2), 2);
    return 2 * KM / RAD * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function wrap(d) { return d > 180 ? d - 360 : d < -180 ? d + 360 : d; }
  // the nearest point on an outline: { km, at }; keep(point) leaves parts of it out
  function edge(p, rings, keep) {
    var kx = Math.cos(p[1] * RAD), best = { d: Infinity, at: null };
    rings.forEach(function (r) {
      var pts = r.pts;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var ax = wrap(pts[j][0] - p[0]) * kx, ay = pts[j][1] - p[1], bx = wrap(pts[i][0] - p[0]) * kx, by = pts[i][1] - p[1];
        if (Math.abs(ax - bx) > 180 * kx || (keep && !keep(pts[i]))) continue;
        var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
        var qx = ax + dx * t, qy = ay + dy * t, d = qx * qx + qy * qy;
        if (d < best.d) best = { d: d, at: [pts[j][0] + wrap(pts[i][0] - pts[j][0]) * t, pts[j][1] + dy * t] };
      }
    });
    if (best.at) best.km = km(p, best.at);
    return best;
  }
  function onLand(p) { return world.countries.some(function (c) { return inside(p, c.rings); }); }

  // ── the questions ──
  var NAME_AT = { Russia: [95, 62], Norway: [9, 61.5], Vietnam: [108.3, 13.5] };   // where the middle of the box is not in the country
  // { kind, name, level, fact, rings | at, label: [lon, lat], paint(g) }
  function questions() {
    var P = PH.WORLD_PLACES, out = [];
    P.continents.forEach(function (c) {
      var rings = [];
      world.countries.forEach(function (k) {
        if (k.n === 'Russia') return;                 // half and half, see parts()
        k.rings.forEach(function (r) { if (r.c === c[0]) rings.push(r); });
      });
      out.push({ kind: 'continent', code: c[0], name: c[1], level: 1, label: c[2], fact: c[3], rings: rings, icon: '🌍' });
    });
    P.seas.forEach(function (s) {
      out.push({ kind: 'sea', name: s[0], level: s[1], label: s[2], fact: s[3], icon: '🌊',
        rings: s.slice(4).map(function (pts) { return { pts: pts }; }) });
    });
    P.countries.forEach(function (c) {
      var k = world.countries.filter(function (w) { return w.n === c[0]; })[0];
      if (!k) return;
      var b = k.rings[0].box;
      var cont = P.continents.filter(function (x) { return x[0] === k.c; })[0][1];
      out.push({ kind: 'country', name: c[3] || c[0], level: c[1], icon: '🗺️', rings: k.rings, path: k.path,
        label: NAME_AT[k.n] || [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        fact: k.n === 'Russia' ? 'The biggest country, in both Europe and Asia. Capital: ' + c[2]
          : 'In ' + cont + '. ' + (/ and /.test(c[2]) ? 'Capitals: ' : 'Capital: ') + c[2] });
    });
    P.places.forEach(function (p) { out.push({ kind: 'place', name: p[0], level: p[1], at: [p[2], p[3]], label: [p[2], p[3]], icon: p[4], fact: p[5] }); });
    return out;
  }
  // Russia west of the Urals is Europe, the rest is Asia
  function russia() { return world.countries.filter(function (c) { return c.n === 'Russia'; })[0]; }
  function side(p) { return p[0] > 0 && p[0] < 60 ? 'EU' : 'AS'; }
  function russiaSide(p) { return inside(p, russia().rings) ? side(p) : null; }

  var recent = [];                                    // asked lately on this screen: other places first
  function pick(all, what, level) {
    var pool = all.filter(function (q) {
      if (level === 1 ? q.level > 1 : level === 2 ? q.level > 2 : q.level < 2) return false;
      return what === 'mix' || (what === 'country' ? q.kind === 'country' : what === 'place' ? q.kind === 'place' : q.kind === 'sea' || q.kind === 'continent');
    });
    // hard "continents and seas" alone would be few: the easy ones fill it up
    if (pool.length < ROUND) all.forEach(function (q) { if (pool.length < ROUND && pool.indexOf(q) < 0 && (q.kind === 'sea' || q.kind === 'continent')) pool.push(q); });
    PH.gameKit.shuffle(pool);
    pool.sort(function (a, b) { return recent.indexOf(a.name) - recent.indexOf(b.name); });
    var list;
    if (what === 'mix') {                             // a bit of everything
      var by = { continent: [], sea: [], country: [], place: [] };
      pool.forEach(function (q) { by[q.kind].push(q); });
      var want = level === 3 ? { continent: 0, sea: 2, country: 4, place: 4 } : { continent: 2, sea: 2, country: 3, place: 3 };
      list = [];
      Object.keys(want).forEach(function (k) { list = list.concat(by[k].slice(0, want[k])); });
    } else list = pool.slice(0, ROUND);
    list.forEach(function (q) { var i = recent.indexOf(q.name); if (i >= 0) recent.splice(i, 1); recent.push(q.name); });
    if (recent.length > 60) recent = recent.slice(-60);
    return PH.gameKit.shuffle(list);
  }

  // where a pin landed: { stars, km, at: where the answer is (for the line) }
  function judge(q, p, level) {
    var near = NEAR[level], d, at = null;
    if (q.at) {
      if (Math.abs(q.at[1]) > 89) {                   // a pole is the whole top or bottom of the map
        var up = q.at[1] > 0 ? 1 : -1, end = up > 0 ? TOP : BOTTOM;
        at = [p[0], end];
        d = Math.max(0, up * (end - p[1])) * KM;
      } else { d = km(p, q.at); at = q.at; }
      return { km: d, at: at, stars: d <= near.spot / 3 ? 3 : d <= near.spot * 2 / 3 ? 2 : d <= near.spot ? 1 : 0 };
    }
    var hit = inside(p, q.rings);
    if (q.kind === 'continent') { var rs = russiaSide(p); if (rs) hit = rs === q.code; }
    if (hit && q.kind === 'sea' && onLand(p)) return { km: 0, at: null, stars: 2, land: true };   // right place, but on the beach
    if (hit) return { km: 0, at: null, stars: 3 };
    var e = edge(p, q.rings);
    if (q.code === 'EU' || q.code === 'AS') {         // Russia's coast and borders on this side count too
      var e2 = edge(p, russia().rings, function (x) { return side(x) === q.code; });
      if (e2.km < e.km) e = e2;
    }
    d = e.km; at = e.at;
    return { km: d, at: at, stars: d <= SNAP ? 3 : d <= near.area / 2 ? 2 : d <= near.area ? 1 : 0 };
  }

  // ── colours ──
  function look() {
    return document.documentElement.dataset.theme === 'bluey'
      ? { sea: '#8fd3f4', grid: 'rgba(255,255,255,.35)', land: ['#ffd98a', '#b9e39a', '#ffc2a1', '#d9c4f2', '#f9b9cf', '#fff0b3'], ice: '#ffffff', line: 'rgba(60,90,130,.55)', coast: '#4b7fa8', on: '#ff8a3d', onSea: '#2f8fd0' }
      : { sea: '#b4c4b8', grid: 'rgba(60,70,60,.18)', land: ['#f6ead0', '#ecd9ac', '#e6cfa6', '#f1e0b6', '#e2c894', '#efdcc0'], ice: '#fbf5e6', line: 'rgba(66,38,16,.5)', coast: '#5b3a1e', on: '#b5452c', onSea: '#5f8f9c' };
  }

  // ── the map on the screen ──
  function MapView(box, onPin) {
    var C = look(), cv = U.el('canvas', 'wm-cv'), g = cv.getContext('2d');
    box.appendChild(cv);
    var W = 0, H = 0, R = 1, v = { s: 1, x: 0, y: 0 }, drawn = v, min = 1, MAX = 14, marks = [], reveal = null, locked = false, raf = 0, later = 0, going = null;

    function clamp(n) {
      n.s = Math.max(min, Math.min(min * MAX, n.s));
      var w = WW * n.s, h = WH * n.s;
      n.x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, n.x));
      n.y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, n.y));
      return n;
    }
    function screen(p) { var w = toWorld(p); return [w[0] * v.s + v.x, w[1] * v.s + v.y]; }
    function geo(x, y) {
      var wx = Math.max(0, Math.min(WW, (x - v.x) / v.s)), wy = Math.max(0, Math.min(WH, (y - v.y) / v.s));
      return [wx - 180, lat(wy + Y0)];
    }
    function place() {                                // slide what is drawn, move the pins
      var k = v.s / drawn.s;
      cv.style.transform = k === 1 && v.x === drawn.x && v.y === drawn.y ? '' : 'translate(' + (v.x - drawn.x * k) + 'px,' + (v.y - drawn.y * k) + 'px) scale(' + k + ')';
      marks.forEach(function (m) { var s = screen(m.p); m.el.style.transform = 'translate(' + s[0] + 'px,' + s[1] + 'px)'; });
    }
    function draw() {
      clearTimeout(later); later = 0;
      if (!W) return;
      drawn = { s: v.s, x: v.x, y: v.y };
      g.setTransform(R, 0, 0, R, 0, 0);
      g.fillStyle = C.sea; g.fillRect(0, 0, W, H);
      g.setTransform(R * v.s, 0, 0, R * v.s, R * v.x, R * v.y);
      g.save(); g.beginPath(); g.rect(0, 0, WW, WH); g.clip();
      var px = 1 / v.s;
      g.strokeStyle = C.grid; g.lineWidth = px; g.beginPath();
      for (var lo = 0; lo <= 360; lo += 30) { g.moveTo(lo, 0); g.lineTo(lo, WH); }
      [66.5, 45, 23.4, 0, -23.4, -45, -66.5].forEach(function (la) { var y = py(la) - Y0; g.moveTo(0, y); g.lineTo(WW, y); });
      g.stroke();
      if (reveal && reveal.q.kind === 'sea') {
        var sp = pathOf(reveal.q.rings);
        g.fillStyle = g.strokeStyle = C.onSea; g.lineJoin = 'round'; g.lineWidth = 1.5;   // soft corners, up to the coast
        g.fill(sp); g.stroke(sp);
      }
      // the coast first (a thick line under the land), then each country with thin borders
      g.lineJoin = 'round'; g.strokeStyle = C.coast; g.lineWidth = (W < 500 && v.s < 2 ? 1.4 : 2.6) * px;
      world.countries.forEach(function (c) { g.stroke(c.path); });
      g.strokeStyle = C.line; g.lineWidth = 0.8 * px;
      world.countries.forEach(function (c) {
        g.fillStyle = c.c === 'AN' ? C.ice : C.land[c.k];
        g.fill(c.path, 'evenodd'); g.stroke(c.path);
      });
      if (reveal && reveal.q.rings && reveal.q.kind !== 'sea') {
        g.fillStyle = C.on; g.strokeStyle = C.coast; g.lineWidth = 1.2 * px;
        var pt = reveal.q.path || pathOf(reveal.q.rings);
        g.fill(pt, 'evenodd');
        if (reveal.q.kind === 'continent' && /EU|AS/.test(reveal.q.code)) {
          g.save(); g.beginPath();
          if (reveal.q.code === 'EU') g.rect(180, 0, 60, WH); else { g.rect(240, 0, 120, WH); g.rect(0, 0, 60, WH); }
          g.clip(); g.fill(russia().path, 'evenodd'); g.restore();
        }
        if (reveal.q.kind === 'country') {
          g.stroke(pt);
          // too small to see: a ring around it
          var b = reveal.q.rings[0].box, a0 = toWorld([b[0], b[3]]), a1 = toWorld([b[2], b[1]]);
          if (Math.max(a1[0] - a0[0], a1[1] - a0[1]) * v.s < 26) {
            g.beginPath(); g.arc((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, 17 * px, 0, 7);
            g.strokeStyle = C.on; g.lineWidth = 3 * px; g.stroke();
          }
        }
      }
      if (reveal && reveal.from && reveal.to) {
        var A = toWorld(reveal.from), B = toWorld(reveal.to);
        if (Math.abs(A[0] - B[0]) < 180) {
          g.setLineDash([7 * px, 6 * px]); g.lineWidth = 3 * px; g.strokeStyle = C.coast;
          g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.setLineDash([]);
        }
      }
      g.restore();
      place();
    }
    function soon(ms) { clearTimeout(later); later = setTimeout(draw, ms || 120); }
    function zoom(k, cx, cy) {
      if (cx == null) { cx = W / 2; cy = H / 2; }
      var s = Math.max(min, Math.min(min * MAX, v.s * k)), f = s / v.s;
      v = clamp({ s: s, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
      place();
    }
    // where(): the view to go to, worked out again if the map changes size on the way
    function fly(where) {
      cancelAnimationFrame(raf);
      going = where;
      var to = clamp(where());
      var from = v, t0 = performance.now();
      (function step(now) {
        var t = Math.max(0, Math.min(1, (now - t0) / 550)), e = t * t * (3 - 2 * t);
        // zoom evenly around the point that stays put
        var s = from.s * Math.pow(to.s / from.s, e), m = to.s === from.s ? e : (s - from.s) / (to.s - from.s);
        v = { s: s, x: from.x + (to.x - from.x) * m, y: from.y + (to.y - from.y) * m };
        place();
        if (t < 1) raf = requestAnimationFrame(step); else { going = null; draw(); }
      })(t0);
    }
    // show these spots (lon, lat) with some room around them
    function fit(pts, most) {
      var w = pts.map(toWorld), xs = w.map(function (p) { return p[0]; }), ys = w.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
      fly(function () {
        var s = Math.max(min, Math.min(min * most, W / ((x1 - x0) * 1.5 + 12), H / ((y1 - y0) * 1.5 + 12)));
        return { s: s, x: W / 2 - (x0 + x1) / 2 * s, y: H / 2 - (y0 + y1) / 2 * s };
      });
    }

    // fingers and mouse: one moves the map, two zoom, a tap puts the pin
    var down = {}, n = 0, start = null;
    function at(e) { var r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function begin(moved) {
      var ps = Object.keys(down).map(function (k) { return down[k]; });
      start = { v: v, ps: ps.map(function (p) { return p.slice(); }), moved: moved, t: Date.now() };
    }
    cv.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      cancelAnimationFrame(raf); going = null;
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      down[e.pointerId] = at(e); n = Object.keys(down).length;
      begin(n > 1 || !!(start && start.moved && n > 1));
    });
    cv.addEventListener('pointermove', function (e) {
      if (!down[e.pointerId] || !start) return;
      down[e.pointerId] = at(e);
      var ps = Object.keys(down).map(function (k) { return down[k]; }), a = start.ps;
      if (ps.length === 1) {
        var dx = ps[0][0] - a[0][0], dy = ps[0][1] - a[0][1];
        if (!start.moved && Math.hypot(dx, dy) < 12) return;
        start.moved = true;
        v = clamp({ s: start.v.s, x: start.v.x + dx, y: start.v.y + dy });
      } else {
        var d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1, d1 = Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]);
        var s = Math.max(min, Math.min(min * MAX, start.v.s * d1 / d0)), f = s / start.v.s;
        var c0 = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], c1 = [(ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2];
        v = clamp({ s: s, x: c1[0] - (c0[0] - start.v.x) * f, y: c1[1] - (c0[1] - start.v.y) * f });
      }
      place();
    });
    function up(e) {
      if (!down[e.pointerId]) return;
      var tap = e.type === 'pointerup' && start && !start.moved && Object.keys(down).length === 1;
      var p = down[e.pointerId];
      delete down[e.pointerId];
      if (Object.keys(down).length) { begin(true); return; }
      start = null;
      if (tap) { if (!locked) onPin(geo(p[0], p[1])); } else draw();
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var p = at(e); zoom(Math.pow(1.0015, -e.deltaY), p[0], p[1]); soon(); }, { passive: false });

    function size() {
      if (!box.isConnected) { window.removeEventListener('resize', size); return; }
      var w = box.clientWidth, h = box.clientHeight;
      if (!w || !h || (w === W && h === H)) return;
      var keep = W ? geo(W / 2, H / 2) : null, k = v.s / min;
      W = w; H = h; R = Math.min(1.5, window.devicePixelRatio || 1);
      cv.width = Math.round(W * R); cv.height = Math.round(H * R);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      min = Math.min(W / WW, H / WH);
      if (keep) { var c = toWorld(keep), s = min * k; v = clamp({ s: s, x: W / 2 - c[0] * s, y: H / 2 - c[1] * s }); }
      else v = clamp({ s: min, x: 0, y: 0 });
      draw();
      if (going) fly(going);
    }
    // the bar above grows and shrinks with its text, and the screen can turn
    if (window.ResizeObserver) new ResizeObserver(size).observe(box); else window.addEventListener('resize', size);
    size();
    return {
      mark: function (el, p) { el.classList.add('wm-mark'); box.appendChild(el); var m = { el: el, p: p }; marks.push(m); place(); return m; },
      unmark: function (m) { if (m) { m.el.remove(); marks = marks.filter(function (x) { return x !== m; }); } },
      move: function (m, p) { m.p = p; place(); },
      reveal: function (r) { reveal = r; draw(); },
      lock: function (b) { locked = b; },
      zoom: function (k) {
        var s = Math.max(min, Math.min(min * MAX, v.s * k)), f = s / v.s, to = { s: s, x: W / 2 - (W / 2 - v.x) * f, y: H / 2 - (H / 2 - v.y) * f };
        fly(function () { return to; });
      },
      whole: function () { fly(function () { return { s: min, x: 0, y: 0 }; }); },
      fit: fit, screen: screen, size: size
    };
  }

  function pinEl(kind) {
    var e = U.el('div', 'wm-pin ' + kind);
    e.innerHTML = '<svg viewBox="0 0 24 34"><path d="M12 33C10 25 2 19 2 11.5A10 10 0 0 1 22 11.5C22 19 14 25 12 33Z"/><circle cx="12" cy="11.5" r="4"/></svg>';
    return e;
  }
  function notes(list) {
    var a = PH.sound && PH.sound.ac();
    if (!a) return;
    var now = a.currentTime, out = PH.sound.out();
    list.forEach(function (f, i) {
      var o = a.createOscillator(), g = a.createGain(), t = now + i * 0.13;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
    });
  }
  function far(ctx, d) {
    var mi = ((ctx.store.config.settings || {}).units) === 'imperial';
    if (mi) d *= 0.6214;
    d = d < 100 ? Math.max(1, Math.round(d)) : Math.round(d / 10) * 10;
    return d.toLocaleString(ctx.locale || 'en-GB') + (mi ? ' miles' : ' km');
  }
  function stars(n) { return '⭐⭐⭐'.slice(0, n); }

  // ── points ──
  function opt(v, dflt) { return v == null || v === '' ? dflt : Math.max(0, +v || 0); }
  // gives the points for one place; answers how many (0 = none, -1 = today's are used up)
  function pay(ctx, cfg, q) {
    var me = ctx.me, each = opt(cfg.mapPoints, 1), max = opt(cfg.mapMax, 10), got = 0;
    if (!me || me.role !== 'kid' || !each) return 0;
    var day = D.dayKey();
    var had = ((((ctx.store.activity || {}).worldmap || {})[day]) || {})[me.id] || 0;
    got = Math.min(each, max - had);
    if (got <= 0) return -1;
    ctx.store.edit('activity', function (a) {
      var w = a.worldmap = a.worldmap || {};
      Object.keys(w).sort().slice(0, -7).forEach(function (k) { if (k !== day) delete w[k]; });
      w[day] = w[day] || {};
      w[day][me.id] = (w[day][me.id] || 0) + got;
      D.addPoints(a, me.id, got, '🌍 Found ' + q.name + ' on the map');
    });
    return got;
  }

  // ── one game ──
  function game(ctx, cfg, level, what) {
    var kit = PH.gameKit, t = kit.table('🌍 World Map', function () { start(); });
    t.area.classList.add('wm-area');
    t.area.parentNode.classList.add('wm-box');
    t.area.appendChild(U.el('p', 'ph-muted', 'Unrolling the map…'));
    var all = null, map, bar, qs, i, score, found, earned, log;

    load().then(function () { if (!t.closed && t.area.isConnected) { all = questions(); start(); } }, function (e) {
      console.error(e);
      t.area.textContent = '';
      t.area.appendChild(U.el('p', 'ph-muted', 'The map could not be opened. Close this and try again.'));
    });

    function start() {
      if (!all) return;
      qs = pick(all, what, level); i = 0; score = 0; found = 0; earned = 0; log = [];
      t.area.textContent = '';
      bar = U.el('div', 'wm-bar');
      var box = U.el('div', 'wm-map');
      t.area.appendChild(bar); t.area.appendChild(box);
      map = MapView(box, drop);
      var z = U.el('div', 'wm-zoom');
      [['＋', 'Zoom in', function () { map.zoom(1.8); }], ['－', 'Zoom out', function () { map.zoom(1 / 1.8); }], ['🌍', 'Whole map', function () { map.whole(); }]].forEach(function (b) {
        var x = U.el('button', 'wm-zb', b[0]);
        x.setAttribute('aria-label', b[1]); x.onclick = b[2];
        z.appendChild(x);
      });
      box.appendChild(z);
      ask();
    }

    var pin = null, spot = null, extra = [];
    function say() { t.say((i + 1) + ' of ' + qs.length + ' · ⭐ ' + score + (earned ? ' · +' + earned + ' ' + PH.App.pointIcon() : '')); }
    function clean() { extra.concat([pin]).forEach(function (m) { map.unmark(m); }); extra = []; pin = null; spot = null; }

    function ask() {
      var q = qs[i];
      clean(); map.reveal(null); map.lock(false);
      if (i) map.whole();
      say();
      bar.textContent = ''; bar.className = 'wm-bar';
      bar.appendChild(U.el('span', 'wm-icon', q.icon));
      var text = 'Where is ' + q.name + '?';
      if (/^the .*(Islands|Alps|Himalayas|Pyramids|Falls|Philippines|Maldives|Netherlands)$|^(Hawaii Islands|Niagara Falls|Victoria Falls)$/.test(q.name)) text = 'Where are ' + q.name + '?';
      var mid = U.el('div', 'wm-q');
      mid.appendChild(U.el('b', null, text));
      mid.appendChild(U.el('small', null, i === 0 ? hint() : 'Tap the map to put your pin'));
      bar.appendChild(mid);
      if (PH.assistant && PH.assistant.read) {
        var ear = U.el('button', 'ph-btn small ghost', '🔊');
        ear.setAttribute('aria-label', 'Read it out loud');
        ear.onclick = function () { PH.assistant.read(text); };
        bar.appendChild(ear);
      }
      var go = U.el('button', 'ph-btn wm-go', '📍 Here it is!');
      go.disabled = true;
      go.onclick = function () { if (spot) answer(q); };
      bar.appendChild(go);
      bar._go = go;
    }
    function hint() {
      var kid = ctx.me && ctx.me.role === 'kid';
      return !kid && opt(cfg.mapPoints, 1) ? 'Tap the map to put your pin. Kids earn points when they play as themselves'
        : 'Tap the map to put your pin. Pinch or use ＋ to zoom in';
    }
    function drop(p) {
      spot = p;
      if (pin) map.move(pin, p); else pin = map.mark(pinEl('mine'), p);
      bar._go.disabled = false;
    }

    function answer(q) {
      var p = spot, r = judge(q, p, level), got = 0;
      map.lock(true);
      score += r.stars;
      if (r.stars) { found++; got = pay(ctx, cfg, q); if (got > 0) earned += got; }
      log.push({ q: q, stars: r.stars });
      say();
      try { notes(r.stars === 3 ? [659, 784, 1047] : r.stars ? [587, 784] : [330, 294]); } catch (e) { console.warn(e); }   // no sound must not stop the game
      map.reveal({ q: q, from: r.stars === 3 ? null : p, to: r.at });
      var label = q.at && Math.abs(q.at[1]) > 89 ? r.at : q.label;
      if (q.at) extra.push(map.mark(pinEl('there'), label));
      var b = q.kind === 'country' && q.rings[0].box, small = b && Math.max(b[2] - b[0], b[3] - b[1]) < 6;   // the name goes under it
      var tag = U.el('div', 'wm-tag'); tag.appendChild(U.el('span', q.at || small ? 'under' : null, q.name.replace(/^the (?=[a-zA-Z])/, '')));
      extra.push(map.mark(tag, label));
      var show = [p, label].concat(r.at ? [r.at] : []);
      if (q.kind === 'sea') q.rings.forEach(function (x) { show = show.concat(x.pts); });   // all of it
      map.fit(show, small ? 9 : q.kind === 'continent' ? 2 : 5);

      bar.textContent = ''; bar.className = 'wm-bar ' + (r.stars ? 'yes' : 'no');
      bar.appendChild(U.el('span', 'wm-icon', r.stars ? stars(r.stars) : q.icon));
      var mid = U.el('div', 'wm-q');
      var off = r.km >= 1 ? far(ctx, r.km) + ' away' : '';
      mid.appendChild(U.el('b', null, (r.stars === 3 ? 'Spot on!' : r.stars === 2 ? (r.land ? 'Yes, just a bit too far onto the land!' : 'So close! ' + off) : r.stars ? 'Nearby! ' + off : 'Not this time, ' + off) +
        (got > 0 ? '  +' + got + ' ' + PH.App.pointIcon() : '')));
      mid.appendChild(U.el('small', null, q.fact + (got < 0 ? ' · Today’s map points are all earned, play on for stars' : '')));
      bar.appendChild(mid);
      var last = i + 1 >= qs.length;
      var next = U.el('button', 'ph-btn wm-go', last ? 'Finish 🏁' : 'Next ➜');
      next.onclick = function () { i++; if (last) end(); else ask(); };
      bar.appendChild(next);
    }

    function end() {
      clean();
      t.say('⭐ ' + score + ' of ' + qs.length * 3);
      t.area.textContent = '';
      var box = U.el('div', 'wm-end');
      box.appendChild(U.el('h3', null, 'You found ' + found + ' of ' + qs.length + ' places' + (earned ? ' and earned ' + earned + ' ' + PH.App.pointIcon() : '')));
      var list = U.el('div', 'wm-list');
      log.forEach(function (l) {
        var row = U.el('div', l.stars ? 'yes' : 'no');
        row.appendChild(U.el('span', null, l.q.icon + ' ' + l.q.name.charAt(0).toUpperCase() + l.q.name.slice(1)));
        row.appendChild(U.el('span', null, l.stars ? stars(l.stars) : '–'));
        list.appendChild(row);
      });
      box.appendChild(list);
      var again = U.el('button', 'ph-btn', '↻ Play again');
      again.onclick = start;
      box.appendChild(again);
      t.area.appendChild(box);
      if (found >= qs.length / 2) kit.party(found === qs.length ? 'You found them all!' : 'Great exploring!', found + ' of ' + qs.length + ' places · ⭐ ' + score, '🌍');
    }
  }

  PH.worldMap = {
    play: function (ctx, cfg) {
      var kit = PH.gameKit;
      kit.choose(ctx, '🌍 World Map', [['mix', '🌍 A bit of everything'], ['sea', '🌊 Continents and seas'], ['country', '🗺️ Countries'], ['place', '🗼 Cities and sights']]).then(function (what) {
        if (!what) return;
        kit.choose(ctx, 'How hard?', [[1, '🙂 Easy'], [2, '🤓 Medium'], [3, '🧠 Hard']]).then(function (level) { if (level) game(ctx, cfg, level, what); });
      });
    },
    // for tests
    _: { load: load, questions: questions, judge: judge, pick: pick }
  };
})();

/* World Map: "Where is France?" The kid puts a pin on the map; close enough counts.
 * Opened from the Game zone (modules/games.js), which loads this file, places.js (what to ask) and world.json
 * (the map, made by tools/world-map.js) the first time someone plays.
 *
 * A game is 10 questions: continents, oceans and seas, countries, cities and sights.
 *   3 stars = spot on, 2 = close, 1 = nearby, 0 = too far; what counts as nearby depends on the level (NEAR).
 * Points (a logged-in kid): cfg.mapPoints for every place found, spot on or nearby (1), at most cfg.mapMax a day (10),
 * counted in activity.worldmap[day][kid]. Given at once, so a screen that locks mid-game takes nothing away.
 *
 * It can also be played inside one country (states, cities, capitals, sights: countries.js and countries/<id>.json)
 * or one city (historical places, museums, parks...: cities.js and cities/<id>.json). Each is a "ground": how to
 * project, what to paint and how near is near (worldGround, countryGround, cityGround); the rest is the same game.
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
  // inside a country or a city: parts of its size, corner to corner
  var PART = { 1: { area: 0.12, spot: 0.16 }, 2: { area: 0.08, spot: 0.11 }, 3: { area: 0.05, spot: 0.07 } };

  // ── the map: Miller projection, in units of one degree at the equator ──
  function py(lat) { return -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD)) / RAD; }
  function lat(y) { return 2.5 * (Math.atan(Math.exp(-0.8 * y * RAD)) - Math.PI / 4) / RAD; }
  var Y0 = py(TOP), Y1 = py(BOTTOM), WW = 360, WH = Y1 - Y0;
  function toWorld(p) { return [p[0] + 180, py(Math.max(BOTTOM, Math.min(TOP, p[1]))) - Y0]; }

  // Mercator, for the smaller maps: keeps shapes right
  function my(la) { return -Math.log(Math.tan(Math.PI / 4 + la * RAD / 2)) / RAD; }
  function mlat(y) { return (2 * Math.atan(Math.exp(-y * RAD)) - Math.PI / 2) / RAD; }

  function getJSON(f) { return fetch('games/' + f + '.json?v=' + PH.VERSION).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }); }
  // a ring or line in the files: [lon, lat, dlon, dlat, ...] in 1/q degrees
  function unpack(d, q) {
    var pts = [], x = 0, y = 0, b = [999, 999, -999, -999];
    for (var i = 0; i < d.length; i += 2) {
      x += d[i]; y += d[i + 1];
      var p = [x / q, y / q];
      pts.push(p);
      b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
    }
    return { pts: pts, box: b };
  }

  var world = null;
  function load() {
    if (world) return Promise.resolve(world);
    var v = '?v=' + PH.VERSION;
    return Promise.all([
      getJSON('world'),
      PH.WORLD_PLACES ? null : PH.loadScript('games/places.js' + v)
    ]).then(function (a) {
      a[0].countries.forEach(function (c) {
        c.rings = c.r.map(function (d, ri) {
          var r = unpack(d, a[0].q);
          r.c = (c.rc && c.rc[ri]) || c.c;
          return r;
        });
        delete c.r;
        c.path = pathOf(c.rings);
      });
      return (world = a[0]);
    });
  }
  function pathOf(rings, to, open) {
    var p = new Path2D();
    to = to || toWorld;
    rings.forEach(function (r) {
      r.pts.forEach(function (q, i) { var w = to(q); if (i) p.lineTo(w[0], w[1]); else p.moveTo(w[0], w[1]); });
      if (!open) p.closePath();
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

  // the same inside a country or a city: topic 'mix' or one of the topics of the questions (q.topics)
  function pickLocal(all, topic, level) {
    var pool = all.filter(function (q) { return topic === 'mix' ? !q.only : q.topics.indexOf(topic) >= 0; });
    PH.gameKit.shuffle(pool);
    function fits(q) { return level === 1 ? q.level === 1 : level === 2 ? q.level <= 2 : q.level >= 2; }
    pool.sort(function (a, b) { return (fits(b) - fits(a)) || (fits(a) ? recent.indexOf(a.name) - recent.indexOf(b.name) : (a.level - b.level) * (level === 3 ? -1 : 1)); });
    var list = [], names = {}, kinds = {};
    function take(q, most) {
      if (list.length >= ROUND || names[q.name] || (most && (kinds[q.kind] || 0) >= most)) return;
      names[q.name] = 1; kinds[q.kind] = (kinds[q.kind] || 0) + 1; list.push(q);
    }
    if (topic === 'mix') pool.forEach(function (q) { if (fits(q)) take(q, 3); });          // a bit of everything first
    pool.forEach(function (q) { take(q); });
    list.forEach(function (q) { var i = recent.indexOf(q.name); if (i >= 0) recent.splice(i, 1); recent.push(q.name); });
    if (recent.length > 60) recent = recent.slice(-60);
    return PH.gameKit.shuffle(list);
  }

  // where a pin landed: { stars, km, at: where the answer is (for the line) }
  function judge(q, p, level, G) {
    var near = G && G.near ? G.near(level) : NEAR[level], snap = G && G.snap || SNAP, d, at = null;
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
    return { km: d, at: at, stars: d <= snap ? 3 : d <= near.area / 2 ? 2 : d <= near.area ? 1 : 0 };
  }

  // ── colours ──
  function look() {
    return document.documentElement.dataset.theme === 'bluey'
      ? { sea: '#8fd3f4', grid: 'rgba(255,255,255,.35)', land: ['#ffd98a', '#b9e39a', '#ffc2a1', '#d9c4f2', '#f9b9cf', '#fff0b3'], ice: '#ffffff', line: 'rgba(60,90,130,.55)', coast: '#4b7fa8', on: '#ff8a3d', onSea: '#2f8fd0',
          away: '#e8eef2', town: '#fff6e0', park: '#bfe6a0', water: '#8fd3f4', bank: '#5aa9d6', road: '#ffb067', road2: '#f3d5a4' }
      : { sea: '#b4c4b8', grid: 'rgba(60,70,60,.18)', land: ['#f6ead0', '#ecd9ac', '#e6cfa6', '#f1e0b6', '#e2c894', '#efdcc0'], ice: '#fbf5e6', line: 'rgba(66,38,16,.5)', coast: '#5b3a1e', on: '#b5452c', onSea: '#5f8f9c',
          away: '#d3cbb2', town: '#f3e6c6', park: '#ccd0a0', water: '#a3bdb8', bank: '#6f8f8c', road: '#b98a52', road2: '#d9c193' };
  }

  // ── the grounds: the world, one country, one city ──
  // { W, H: size in map units, to(lon lat), from(x, y), max: most zoom, home: what to show first, paint(g, px, C, W, s, reveal) }
  function worldGround() {
    return {
      id: 'world', W: WW, H: WH, max: 14, to: toWorld,
      from: function (x, y) { return [x - 180, lat(y + Y0)]; },
      paint: function (g, px, C, W, s, reveal) {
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
        g.lineJoin = 'round'; g.strokeStyle = C.coast; g.lineWidth = (W < 500 && s < 2 ? 1.4 : 2.6) * px;
        world.countries.forEach(function (c) { g.stroke(c.path); });
        g.strokeStyle = C.line; g.lineWidth = 0.8 * px;
        world.countries.forEach(function (c) {
          g.fillStyle = c.c === 'AN' ? C.ice : C.land[c.k];
          g.fill(c.path, 'evenodd'); g.stroke(c.path);
        });
      }
    };
  }

  // a Mercator map of a box [west, south, east, north], with a little room around it
  function boxGround(id, view, max, room) {
    var w = view[2] - view[0], h = my(view[1]) - my(view[3]), pad = Math.max(w, h) * room;
    var x0 = view[0] - pad, y0 = my(view[3]) - pad, k = 360 / (w + 2 * pad);      // about as many units as the world map
    var c = [(view[0] + view[2]) / 2, (view[1] + view[3]) / 2];
    return {
      id: id, W: (w + 2 * pad) * k, H: (h + 2 * pad) * k, max: max,
      to: function (p) { return [(p[0] - x0) * k, (my(Math.max(-84, Math.min(84, p[1]))) - y0) * k]; },
      from: function (x, y) { return [x / k + x0, mlat(y / k + y0)]; },
      unit: k, mid: c, size: km([view[0], c[1]], [view[2], c[1]]), tall: (view[3] - view[1]) * KM
    };
  }
  function nearness(G, diag) {
    G.near = function (level) { return { area: PART[level].area * diag, spot: PART[level].spot * diag }; };
    G.snap = diag * 0.012;
  }

  // "in the south of India": north and south by the whole country, east and west by how wide it is just there
  function whereIn(p, b, name, regions) {
    var lo = 999, hi = -999, w = b[2] - b[0];
    regions.forEach(function (r) {
      r.rings.forEach(function (x) {
        if (x.box[1] > p[1] || x.box[3] < p[1]) return;
        x.pts.forEach(function (q, i) {
          var o = x.pts[i ? i - 1 : x.pts.length - 1];
          if ((q[1] > p[1]) === (o[1] > p[1])) return;
          var at = o[0] + (q[0] - o[0]) * (p[1] - o[1]) / (q[1] - o[1]);
          if (at >= b[0] && at <= b[2]) { lo = Math.min(lo, at); hi = Math.max(hi, at); }
        });
      });
    });
    if (hi - lo < w * 0.25) { lo = b[0]; hi = b[2]; }
    var fx = (p[0] - lo) / (hi - lo), all = (p[0] - b[0]) / w, fy = (p[1] - b[1]) / (b[3] - b[1]);
    var ns = fy > 0.64 ? 'north' : fy < 0.36 ? 'south' : '', ew = fx > 0.67 && all > 0.5 ? 'east' : fx < 0.33 && all < 0.5 ? 'west' : '';   // both must agree
    return 'in the ' + (ns && ew ? ns + '-' + ew : ns || ew || 'middle') + ' of ' + name;
  }
  function theName(n) { return /^(United Kingdom|Netherlands|Philippines|United Arab Emirates)$/.test(n) ? 'the ' + n : n; }

  function countryGround(land) {
    return Promise.all([load(), getJSON('countries/' + land[0])]).then(function (a) {
      var d = a[1], G = boxGround(land[0], d.view, 16, 0.06), name = theName(land[1]), m = d.main;
      nearness(G, Math.hypot(km([m[0], (m[1] + m[3]) / 2], [m[2], (m[1] + m[3]) / 2]), (m[3] - m[1]) * KM));
      G.home = m;
      d.regions = d.regions.filter(function (r) { return r.r.length || (r.l = 0); });
      d.regions.forEach(function (r) { if (/Republic|Autonomous|Territor|Islands$/.test(r.n) && !/^the /.test(r.n)) r.n = 'the ' + r.n; r.rings = r.r.map(function (x) { return unpack(x, d.q); }); r.path = pathOf(r.rings, G.to); });
      // the neighbours, from the world map, for where the land goes on
      var span = Math.max(d.view[2] - d.view[0], 12) * 2, mid = G.mid, round = [];
      world.countries.forEach(function (c) {
        if (c.n === d.n) return;
        c.rings.forEach(function (r) {
          var by = r.box[2] < mid[0] - 180 ? 360 : r.box[0] > mid[0] + 180 ? -360 : 0;
          if (r.box[0] + by > mid[0] + span || r.box[2] + by < mid[0] - span) return;
          round.push(by ? { pts: r.pts.map(function (p) { return [p[0] + by, p[1]]; }) } : r);
        });
      });
      var others = pathOf(round, G.to);
      G.paint = function (g, px, C) {
        g.lineJoin = 'round';
        g.strokeStyle = C.line; g.lineWidth = px; g.fillStyle = C.away;
        g.fill(others, 'evenodd'); g.stroke(others);
        g.strokeStyle = C.coast; g.lineWidth = 3 * px;
        d.regions.forEach(function (r) { g.stroke(r.path); });
        g.strokeStyle = C.line; g.lineWidth = px;
        d.regions.forEach(function (r) { g.fillStyle = C.land[r.k]; g.fill(r.path, 'evenodd'); g.stroke(r.path); });
      };

      var qs = [], word = d.word || 'state';
      function regionAt(p) { return d.regions.filter(function (r) { return r.n && inside(p, r.rings); })[0]; }
      function into(p) {
        var r = d.regions.length > 1 && regionAt(p), w = whereIn(p, m, name, d.regions);
        return r ? 'In ' + r.n + ', ' + w : w.charAt(0).toUpperCase() + w.slice(1);
      }
      d.regions.forEach(function (r) {
        if (!r.l || d.regions.length < 2) return;
        var b = r.rings[0].box, mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        var cap = (d.capitals || []).filter(function (c) { return d.regions[c[3]] === r; })[0];
        qs.push({ kind: 'region', topics: 'r', only: r.same, level: r.l, name: r.n, icon: '🗺️', rings: r.rings, path: r.path, label: mid,
          fact: 'A ' + word + ' ' + whereIn(mid, m, name, d.regions) + (cap ? '. Capital: ' + cap[0] : '') });
      });
      d.cities.forEach(function (c) {
        var at = [c[1], c[2]];
        qs.push({ kind: 'city', topics: 'c', level: c[3], name: c[0], icon: '🏘️', at: at, label: at, fact: c[4] ? 'The capital of ' + name : into(at) });
      });
      (d.capitals || []).forEach(function (c) {
        var r = d.regions[c[3]], at = [c[1], c[2]];
        qs.push({ kind: 'capital', topics: 'k', level: r.l || 3, name: c[0], ask: 'Where is the capital of ' + r.n + '?', listed: c[0] + ' (' + r.n + ')', icon: '🏛️', at: at, label: at,
          fact: c[0] + ' is the capital of ' + r.n });
      });
      var seen = {};
      (land[2] || []).concat(PH.WORLD_PLACES.places.filter(function (p) {
        return Math.abs(p[3]) < 85 && !/^the (Himalayas|Sahara|Alps|Amazon)/.test(p[0]) && regionOf([p[2], p[3]]) && !d.cities.some(function (c) { return c[0] === p[0]; });
      })).forEach(function (p) {
        if (seen[p[0]]) return;
        seen[p[0]] = 1;
        qs.push({ kind: 'sight', topics: 's', level: p[1], name: p[0], icon: p[4], at: [p[2], p[3]], label: [p[2], p[3]], fact: p[5] });
      });
      function regionOf(p) { return d.regions.some(function (r) { return inside(p, r.rings); }); }
      G.title = '📍 ' + land[1].replace(/^the /, '');
      G.questions = qs;
      var W = { state: 'States', country: 'Countries', county: 'Counties' }[word] || word.charAt(0).toUpperCase() + word.slice(1) + 's';
      G.topics = [['r', '🗺️', W], ['c', '🏘️', 'Cities'], ['k', '🏛️', 'Capitals of the ' + W.toLowerCase()], ['s', '📸', 'Famous sights']];
      return G;
    });
  }

  function cityGround(city) {
    return getJSON('cities/' + city.id).then(function (d) {
      var G = boxGround(city.id, d.view, 9, 0);
      nearness(G, Math.hypot(G.size, G.tall));
      G.credit = '© OpenStreetMap contributors, Overture Maps';
      G.clip = true;
      function rings(l) { return l.map(function (x) { return unpack(x, d.q); }); }
      var water = pathOf(rings(d.water), G.to), parks = pathOf(rings(d.parks), G.to);
      var big = pathOf(rings(d.roads[0]), G.to, true), small = pathOf(rings(d.roads[1]), G.to, true);
      G.paint = function (g, px, C, W, s) {
        var z = Math.min(2.4, Math.sqrt(s / (W / 360)));          // roads get wider when zoomed in, slowly
        g.fillStyle = C.town; g.fillRect(0, 0, G.W, G.H);
        g.fillStyle = C.park; g.fill(parks, 'evenodd');
        g.fillStyle = C.water; g.fill(water, 'evenodd');
        g.strokeStyle = C.bank; g.lineWidth = px; g.stroke(water);
        g.lineJoin = g.lineCap = 'round';
        g.strokeStyle = C.road2; g.lineWidth = 1.4 * z * px; g.stroke(small);
        g.strokeStyle = C.road; g.lineWidth = 2.6 * z * px; g.stroke(big);
        g.lineCap = 'butt';
      };
      G.title = city.icon + ' ' + city.name;
      G.questions = city.sights.map(function (p) {
        return { kind: p[2].charAt(0), topics: p[2], level: p[1], name: p[0], at: [p[3], p[4]], label: [p[3], p[4]], icon: p[5], fact: p[6] };
      });
      G.topics = PH.WORLD_TOPICS;
      return G;
    });
  }

  // ── the map on the screen ──
  function MapView(box, onPin, G) {
    var C = look(), cv = U.el('canvas', 'wm-cv'), g = cv.getContext('2d');
    box.appendChild(cv);
    var W = 0, H = 0, R = 1, v = { s: 1, x: 0, y: 0 }, drawn = v, min = 1, MAX = G.max, marks = [], reveal = null, locked = false, raf = 0, later = 0, going = null;

    function clamp(n) {
      n.s = Math.max(min, Math.min(min * MAX, n.s));
      var w = G.W * n.s, h = G.H * n.s;
      n.x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, n.x));
      n.y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, n.y));
      return n;
    }
    function screen(p) { var w = G.to(p); return [w[0] * v.s + v.x, w[1] * v.s + v.y]; }
    function geo(x, y) {
      var wx = Math.max(0, Math.min(G.W, (x - v.x) / v.s)), wy = Math.max(0, Math.min(G.H, (y - v.y) / v.s));
      return G.from(wx, wy);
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
      g.fillStyle = G.clip ? C.away : C.sea; g.fillRect(0, 0, W, H);
      g.setTransform(R * v.s, 0, 0, R * v.s, R * v.x, R * v.y);
      var px = 1 / v.s, world1 = G.id === 'world';
      g.save();
      if (world1 || G.clip) { g.beginPath(); g.rect(0, 0, G.W, G.H); g.clip(); }
      G.paint(g, px, C, W, v.s, reveal);
      if (reveal && reveal.q.rings && reveal.q.kind !== 'sea') {
        g.fillStyle = C.on; g.strokeStyle = C.coast; g.lineWidth = 1.2 * px;
        var pt = reveal.q.path || pathOf(reveal.q.rings, G.to);
        g.fill(pt, 'evenodd');
        if (reveal.q.kind === 'continent' && /EU|AS/.test(reveal.q.code)) {
          g.save(); g.beginPath();
          if (reveal.q.code === 'EU') g.rect(180, 0, 60, WH); else { g.rect(240, 0, 120, WH); g.rect(0, 0, 60, WH); }
          g.clip(); g.fill(russia().path, 'evenodd'); g.restore();
        }
        if (reveal.q.kind === 'country' || reveal.q.kind === 'region') {
          g.stroke(pt);
          // too small to see: a ring around it
          var b = reveal.q.rings[0].box, a0 = G.to([b[0], b[3]]), a1 = G.to([b[2], b[1]]);
          if (Math.max(a1[0] - a0[0], a1[1] - a0[1]) * v.s < 26) {
            g.beginPath(); g.arc((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, 17 * px, 0, 7);
            g.strokeStyle = C.on; g.lineWidth = 3 * px; g.stroke();
          }
        }
      }
      if (reveal && reveal.from && reveal.to) {
        var A = G.to(reveal.from), B = G.to(reveal.to);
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
      var w = pts.map(G.to), xs = w.map(function (p) { return p[0]; }), ys = w.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
      fly(function () { return around(x0, x1, y0, y1, most); });
    }
    function around(x0, x1, y0, y1, most, tight) {
      var s = Math.max(min, Math.min(min * most, W / ((x1 - x0) * (tight ? 1.08 : 1.5) + (tight ? 0 : 12)), H / ((y1 - y0) * (tight ? 1.08 : 1.5) + (tight ? 0 : 12))));
      return { s: s, x: W / 2 - (x0 + x1) / 2 * s, y: H / 2 - (y0 + y1) / 2 * s };
    }
    // the first look: everything, or the main part of a country with far-away islands
    function home() {
      if (!G.home) return { s: min, x: 0, y: 0 };
      var a = G.to([G.home[0], G.home[3]]), b = G.to([G.home[2], G.home[1]]);
      return around(a[0], b[0], a[1], b[1], 6, true);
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
      min = Math.min(W / G.W, H / G.H);
      if (keep) { var c = G.to(keep), s = min * k; v = clamp({ s: s, x: W / 2 - c[0] * s, y: H / 2 - c[1] * s }); }
      else v = clamp(home());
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
      whole: function () { fly(home); },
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
    if (!mi && d < 1) return Math.max(50, Math.round(d * 20) * 50) + ' m';
    d = d < 10 ? Math.max(0.1, Math.round(d * 10) / 10) : d < 100 ? Math.round(d) : Math.round(d / 10) * 10;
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
  var MANY = /(Islands|Alps|Himalayas|Pyramids|Falls|Philippines|Maldives|Pyrenees|Dolomites|Everglades|Sundarbans|Apostles|Mountains|Steps|Peaks|Ladies|Caves|Catacombs|Botanic Gardens|Maranhenses|the Rocks)$|^the (snow monkeys|windmills|White Cliffs|Trulli|Lençóis)|^Gardens /;
  // G: the ground of one country or city; without it the whole world
  function game(ctx, cfg, level, what, G) {
    var kit = PH.gameKit, t = kit.table(G ? G.title : '🌍 World Map', function () { start(); });
    t.area.classList.add('wm-area');
    t.area.parentNode.classList.add('wm-box');
    t.area.appendChild(U.el('p', 'ph-muted', 'Unrolling the map…'));
    var all = null, map, bar, qs, i, score, found, earned, log;

    load().then(function () { if (!t.closed && t.area.isConnected) { if (!G) { G = worldGround(); G.questions = questions(); } all = G.questions; start(); } }, function (e) {
      console.error(e);
      t.area.textContent = '';
      t.area.appendChild(U.el('p', 'ph-muted', 'The map could not be opened. Close this and try again.'));
    });

    function start() {
      if (!all) return;
      qs = G.id === 'world' ? pick(all, what, level) : pickLocal(all, what, level); i = 0; score = 0; found = 0; earned = 0; log = [];
      t.area.textContent = '';
      bar = U.el('div', 'wm-bar');
      var box = U.el('div', 'wm-map');
      t.area.appendChild(bar); t.area.appendChild(box);
      map = MapView(box, drop, G);
      if (G.credit) box.appendChild(U.el('div', 'wm-credit', G.credit));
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
      var text = q.ask || (MANY.test(q.name) ? 'Where are ' : 'Where is ') + q.name + '?';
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
      var p = spot, r = judge(q, p, level, G), got = 0;
      map.lock(true);
      score += r.stars;
      if (r.stars) { found++; got = pay(ctx, cfg, q); if (got > 0) earned += got; }
      log.push({ q: q, stars: r.stars });
      say();
      try { notes(r.stars === 3 ? [659, 784, 1047] : r.stars ? [587, 784] : [330, 294]); } catch (e) { console.warn(e); }   // no sound must not stop the game
      map.reveal({ q: q, from: r.stars === 3 ? null : p, to: r.at });
      var label = q.at && Math.abs(q.at[1]) > 89 ? r.at : q.label;
      if (q.at) extra.push(map.mark(pinEl('there'), label));
      var b = (q.kind === 'country' || q.kind === 'region') && q.rings[0].box, small = b && Math.max(b[2] - b[0], b[3] - b[1]) * (G.unit || 1) < 6;   // the name goes under it
      var tag = U.el('div', 'wm-tag'); tag.appendChild(U.el('span', q.at || small ? 'under' : null, q.name.replace(/^the (?=[a-zA-Z])/, '')));
      extra.push(map.mark(tag, label));
      var show = [p, label].concat(r.at ? [r.at] : []);
      if (q.kind === 'sea') q.rings.forEach(function (x) { show = show.concat(x.pts); });   // all of it
      map.fit(show, small ? 9 : q.kind === 'continent' ? 2 : 5);

      bar.textContent = ''; bar.className = 'wm-bar ' + (r.stars ? 'yes' : 'no');
      bar.appendChild(U.el('span', 'wm-icon', r.stars ? stars(r.stars) : q.icon));
      var mid = U.el('div', 'wm-q');
      var off = r.km > 0.05 ? far(ctx, r.km) + ' away' : '';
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
        row.appendChild(U.el('span', null, l.q.icon + ' ' + (l.q.listed || l.q.name.charAt(0).toUpperCase() + l.q.name.slice(1))));
        row.appendChild(U.el('span', null, l.stars ? stars(l.stars) : '–'));
        list.appendChild(row);
      });
      box.appendChild(list);
      var again = U.el('button', 'ph-btn', '↻ Play again');
      again.onclick = start;
      box.appendChild(again);
      var other = U.el('button', 'ph-btn ghost', '🌍 Play somewhere else');
      other.onclick = function () { t.close(); PH.worldMap.play(ctx, cfg); };
      box.appendChild(other);
      t.area.appendChild(box);
      if (found >= qs.length / 2) kit.party(found === qs.length ? 'You found them all!' : 'Great exploring!', found + ' of ' + qs.length + ' places · ⭐ ' + score, '🌍');
    }
  }

  // ── what to play ──
  // a full-screen list of big buttons: [[value, icon, name], ...]; answers the value or null
  function choice(title, items) {
    return new Promise(function (done) {
      var t = PH.gameKit.table(title, function () {});
      t.again.remove();
      t.onClose = function () { done(null); };
      t.area.classList.add('wm-choose');
      items.forEach(function (i) {
        var b = U.el('button', 'wm-pick');
        if (i[1]) b.appendChild(U.el('span', null, i[1]));
        b.appendChild(U.el('b', null, i[2]));
        b.onclick = function () { t.onClose = null; t.close(); done(i[0]); };
        t.area.appendChild(b);
      });
    });
  }
  function need(what, file) { return what ? Promise.resolve() : PH.loadScript('games/' + file + '.js?v=' + PH.VERSION); }
  function askLevel(ctx) { return PH.gameKit.choose(ctx, 'How hard?', [[1, '🙂 Easy'], [2, '🤓 Medium'], [3, '🧠 Hard']]); }

  // one country or city: which one, what to find there, how hard
  function inside1(ctx, cfg, kind) {
    var list, land = kind === 'land';
    return need(land ? PH.WORLD_LANDS : PH.WORLD_CITIES, land ? 'countries' : 'cities').then(function () {
      list = land ? PH.WORLD_LANDS : PH.WORLD_CITIES;
      var items = list.map(function (x, i) { return land ? [i + 1, '', x[1].replace(/^the /, '')] : [i + 1, x.icon, x.name]; });
      items.sort(function (a, b) { return a[2] < b[2] ? -1 : 1; });
      return choice(land ? '📍 Which country?' : '🏙️ Which city?', items);
    }).then(function (n) {
      if (!n) return;
      return (land ? countryGround : cityGround)(list[n - 1]).then(function (G) {
        var opts = [['mix', '🌍 A bit of everything']];
        G.topics.forEach(function (t) {
          var c = G.questions.filter(function (q) { return q.topics.indexOf(t[0]) >= 0; }).length;
          if (c >= 3) opts.push([t[0], t[1] + ' ' + t[2] + ' (' + c + ')']);
        });
        return PH.gameKit.choose(ctx, G.title + ': what do you want to find?', opts).then(function (topic) {
          if (topic) return askLevel(ctx).then(function (level) { if (level) game(ctx, cfg, level, topic, G); });
        });
      });
    }).catch(function (e) { console.error(e); ctx.toast('That map could not be opened. Try again.'); });
  }

  PH.worldMap = {
    play: function (ctx, cfg) {
      PH.gameKit.choose(ctx, '🌍 World Map', [['mix', '🌍 The whole world'], ['sea', '🌊 Continents and seas'], ['country', '🗺️ Countries'], ['place', '🗼 Cities and sights'],
        ['land', '📍 Inside one country'], ['city', '🏙️ Inside one city']]).then(function (what) {
        if (!what) return;
        if (what === 'land' || what === 'city') { inside1(ctx, cfg, what); return; }
        askLevel(ctx).then(function (level) { if (level) game(ctx, cfg, level, what); });
      });
    },
    // for tests
    _: { load: load, questions: questions, judge: judge, pick: pick, pickLocal: pickLocal, countryGround: countryGround, cityGround: cityGround }
  };
})();

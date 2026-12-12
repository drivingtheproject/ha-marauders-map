/* Marauder's Map: every floor of the house, with a switcher when there is more than one.
 * Floors and their rooms come from the admin pages (stored in HA):
 *   built-in "First Floor": the hand-drawn parchment art with its own SVG effects
 *   your own floors: any uploaded plan; rooms are rectangles you draw, effects are drawn in CSS
 * Options: thresholds { hot, cold, humid }, followMotion (switch to the floor where someone
 * starts moving, when nobody has touched the screen for a minute), assets (art folder).
 */
(function () {
  'use strict';
  var U = PH.util;
  var W = 1448, H = 1086;

  // Where things sit on the art. box = [centre x %, centre y %, width %].
  var GEOMETRY = {
    guest_bedroom:   { box: [25.45, 46.87, 23.83], climate: true, lamps: [[25.41, 46.87]], glows: ['glow-guest_bedroom.svg'],
                       trail: { kind: 'straight', at: [31.98, 48.34], rotate: -20 }, smoke: [29.01, 35.45], readings: [14.5, 51.57] },
    kid_bedroom:     { box: [49.72, 46.87, 21.82], climate: true, lamps: [[49.72, 46.87]], glows: ['glow-kid_bedroom.svg'],
                       trail: { kind: 'straight', at: [56.98, 48.34], rotate: -12 }, smoke: [52.49, 35.45], readings: [39.71, 51.57] },
    master_bedroom:  { box: [72.72, 46.87, 20.72], climate: true, lamps: [[72.72, 46.87]], glows: ['glow-master_bedroom.svg'],
                       trail: { kind: 'straight', at: [66.3, 49.72], rotate: 0 }, smoke: [81.49, 34.99], readings: [69.06, 56.17] },
    guest_bathroom:  { box: [22.13, 73.3, 16.92], climate: true, lamps: [[22.1, 73.3]], glows: ['glow-guest_bathroom.svg'],
                       trail: { kind: 'turn', at: [27.5, 75.5], rotate: 0, width: 6 }, readings: [20.03, 78.08] },
    master_bathroom: { box: [74.76, 73.3, 16.64], climate: true, lamps: [[74.72, 73.3], [69.41, 76.89]],
                       glows: ['glow-master_bathroom-1.svg', 'glow-master_bathroom-2.svg'],
                       trail: { kind: 'turn', at: [79.5, 75.5], rotate: 90, width: 6 }, readings: [73.2, 78.45] },
    hallway:         { box: [46.1, 66.85, 30.46], climate: true, lamps: [[46.13, 66.85]], glows: ['glow-hallway.svg'],
                       trail: { kind: 'long', at: [45.58, 69.89], rotate: 90 }, smoke: [34.88, 65.56], readings: [51.45, 64.18] },
    puja_room:       { box: [37.98, 77.72, 12.85], lamps: [[37.98, 77.72]], glows: ['glow-puja_room.svg'],
                       trail: { kind: 'straight', at: [41.5, 79], rotate: 0, width: 2.6 } },
    stairs:          { box: [53.11, 77.72, 16.44], lamps: [[53.11, 77.72]], glows: ['glow-stairs.svg'],
                       trail: { kind: 'turn', at: [57.5, 79], rotate: 180, width: 6 } }
  };

  // Your entities. Copy this block into config.js to change it (rooms are merged by name).
  var ROOMS = {
    guest_bedroom:   { lights: ['switch.guestroom_light_switch_1'], motion: 'binary_sensor.replace_me_guest_bedroom_motion',
                       temperature: 'sensor.guestroom_temperature_temperature', humidity: 'sensor.guestroom_temperature_humidity',
                       smoke: 'binary_sensor.smoke_sensor_158d0001d956cd' },
    kid_bedroom:     { lights: ['switch.kidroom_light_switch_1'], motion: 'binary_sensor.replace_me_kid_bedroom_motion',
                       temperature: 'sensor.kidroom_temperature_temperature', humidity: 'sensor.kidroom_temperature_humidity',
                       smoke: 'binary_sensor.smoke_sensor_158d0001d63f86' },
    master_bedroom:  { lights: ['switch.replace_me_master_bedroom_light'], motion: 'binary_sensor.replace_me_master_bedroom_motion',
                       temperature: 'sensor.bedroom_temperature_temperature', humidity: 'sensor.bedroom_temperature_humidity',
                       smoke: 'binary_sensor.smoke_sensor_158d0001d70a4f' },
    guest_bathroom:  { lights: ['switch.replace_me_guest_bathroom_light'],
                       temperature: 'sensor.guest_bathroom_temperature_temperature', humidity: 'sensor.guest_bathroom_temperature_humidity' },
    master_bathroom: { lights: ['switch.bathroom_light_switch_1', 'switch.bathroom_spotlight_switch_1'],
                       temperature: 'sensor.bathroom_temperature_temperature', humidity: 'sensor.bathroom_temperature_humidity' },
    hallway:         { lights: ['switch.replace_me_hallway_light'], motion: 'binary_sensor.motion_sensor_158d0001aea4b0',
                       temperature: 'sensor.replace_me_hallway_temperature', humidity: 'sensor.replace_me_hallway_humidity',
                       smoke: 'binary_sensor.smoke_sensor_158d0001d640e6' },
    puja_room:       { lights: ['switch.replace_me_puja_room_spotlight'] },
    stairs:          { lights: ['switch.replace_me_stairs_light'] }
  };
  PH.MAP_ROOMS = ROOMS;

  var STARS = [[4.83, 8.29], [95.3, 7.37], [7.6, 30.39], [93.23, 27.62], [4.14, 88.4],
               [96.34, 91.16], [20.72, 93.92], [79.42, 94.84], [86.33, 18.42], [15.88, 16.57]];


  PH.MAP_GEOMETRY = GEOMETRY;
  PH.MAP_NAMES = { guest_bedroom: 'Guest Bedroom', kid_bedroom: 'Kid Bedroom', master_bedroom: 'Master Bedroom',
    guest_bathroom: 'Guest Bathroom', master_bathroom: 'Master Bathroom', hallway: 'Hallway', puja_room: 'Puja Room', stairs: 'Stairs' };

  // the built-in floor as stored data (entities only; positions live in GEOMETRY)
  PH.builtinFloor = function (overrides) {
    var rooms = {};
    Object.keys(ROOMS).forEach(function (k) { rooms[k] = Object.assign({}, ROOMS[k], overrides && overrides[k]); });
    return { id: 'first', name: 'First Floor', builtin: 'first-floor', rooms: rooms };
  };

  // turn a stored floor into rooms with positions (percent of the image)
  function layout(floor) {
    var out = {};
    if (floor.builtin) {
      Object.keys(GEOMETRY).forEach(function (k) {
        out[k] = { cfg: (floor.rooms && floor.rooms[k]) || ROOMS[k] || {}, g: GEOMETRY[k], art: true };
      });
      return out;
    }
    (floor.rooms || []).forEach(function (r) {
      var x = r.rect[0], y = r.rect[1], w = r.rect[2], h = r.rect[3], cx = x + w / 2, cy = y + h / 2;
      var n = (r.lights || []).length || 1;
      var lamps = [];
      for (var i = 0; i < n; i++) lamps.push([cx + (i - (n - 1) / 2) * Math.min(5, w / (n + 1)), cy]);
      out[r.id] = { cfg: r, art: false, rect: r.rect, name: r.name, g: {
        box: [cx, cy, w], lamps: lamps,
        trail: { kind: h > w * 1.6 ? 'long' : 'straight', at: [cx + Math.min(6, w / 4), cy], rotate: w > h * 1.4 ? 90 : 0, width: Math.min(3.2, w / 5) },
        smoke: [x + w - 2.5, y + 4], readings: [x + 1.8, y + h - 8.5]
      } };
    });
    return out;
  }

  // the rooms as the pen draws them: [x, y, w, h] in px of the art (the walls lie between them)
  var HOUSE = [178, 345, 1042, 568];
  var ROOM_PX = {
    guest_bedroom: [196, 360, 345, 298], kid_bedroom: [562, 360, 316, 298], master_bedroom: [903, 360, 300, 298],
    guest_bathroom: [198, 682, 245, 228], master_bathroom: [962, 682, 241, 228], hallway: [447, 682, 441, 88],
    puja_room: [457, 778, 186, 132], stairs: [650, 778, 238, 132]
  };
  var SWEAR = 'I solemnly swear that I am up to no good', MANAGED = 'Mischief managed';
  var lastInk = 0;

  // a rectangle as a slightly shaky pen line (the wobble is baked in, so it costs nothing to draw)
  function wobblyRect(x, y, w, h, seed) {
    var pts = [], step = 22;
    function n(t) { return Math.sin(t * 0.21 + seed * 1.7) * 0.9 + Math.sin(t * 0.057 + seed) * 1.3; }
    function edge(x0, y0, x1, y1, nx, ny) {
      var len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(len / step));
      for (var i = 0; i < k; i++) {
        var t = i / k, j = n(pts.length + seed * 13);
        pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
      }
    }
    edge(x, y, x + w, y, 0, 1); edge(x + w, y, x + w, y + h, 1, 0);
    edge(x + w, y + h, x, y + h, 0, 1); edge(x, y + h, x, y, 1, 0);
    pts.push([x + n(seed) * 0.4, y]);
    return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L');
  }
  function reducedMotion() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  var touched = 0;
  document.addEventListener('touchstart', function () { touched = Date.now(); }, { passive: true });
  document.addEventListener('mousedown', function () { touched = Date.now(); });

  PH.register('marauders-map', {
    card: false,
    label: 'Marauder’s Map',
    options: [
      { key: 'thresholds', label: 'Hot above / cold below (°C), humid above (%)', type: 'thresholds' },
      { key: 'followMotion', label: 'Switch to the floor where someone moves', type: 'bool', default: true },
      { key: 'intro', label: 'Ink the map in when it opens', type: 'bool', default: true },
      { key: 'spells', label: 'Show the spells (🔑 → Home Assistant)', type: 'bool', default: true }
    ],
    create: function (el, cfg, ctx) {
      var base = cfg.assets || 'map/';
      var th = Object.assign({ hot: 25, cold: 18, humid: 65 }, (ctx.store.config.settings || {}).thresholds, cfg.thresholds);
      var floors = (ctx.store.config.floors && ctx.store.config.floors.length) ? ctx.store.config.floors : [PH.builtinFloor()];
      var seq = 0, cur = null, R = {}, map, sky, stars, owl, watch = {};
      var intro = cfg.intro !== false && !reducedMotion();
      var inkT = [];

      var tabs = U.el('div', 'mmap-floors');
      var stage = U.el('div', 'mmap-stage');
      el.appendChild(stage);
      el.appendChild(tabs);

      function A(f) { return /^(https?:|data:|blob:)/.test(f) ? f : f.charAt(0) === '/' ? f : base + f; }
      function img(src, x, y, w, cls) {
        var i = U.el('img', 'mmap-el' + (cls ? ' ' + cls : ''));
        i.alt = ''; i.draggable = false;
        if (src) i.src = A(src); else i.style.display = 'none';
        i.style.left = x + '%'; i.style.top = y + '%'; i.style.width = w + '%';
        map.appendChild(i);
        return i;
      }
      function full(src, cls) {
        var i = U.el('img', 'mmap-full' + (cls ? ' ' + cls : ''));
        i.alt = ''; i.draggable = false;
        if (src) i.src = A(src); else i.style.display = 'none';
        map.appendChild(i);
        return i;
      }
      function set(i, src) {
        if (!i || i._src === src) return;
        i._src = src;
        if (src) { i.src = A(src); i.style.display = ''; } else { i.style.display = 'none'; i.removeAttribute('src'); }
      }
      function label(x, y) {
        var s = U.el('span', 'mmap-label', '—');
        s.style.left = x + '%'; s.style.top = y + '%';
        map.appendChild(s);
        return s;
      }

      var ratio = W / H;
      function fit() {
        if (!el.isConnected || !map) return;
        var w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        var mw = Math.min(w, h * ratio), mh = mw / ratio;
        map.style.width = mw + 'px'; map.style.height = mh + 'px';
        map.style.fontSize = Math.max(12, mw * 0.0135) + 'px';
      }
      var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(stage);
      window.addEventListener('resize', fit);

      function build(floor) {
        cur = floor;
        stage.textContent = '';
        map = U.el('div', 'mmap' + (floor.builtin ? ' is-art' : ' is-plain'));
        stage.appendChild(map);
        ratio = floor.builtin ? W / H : (floor.width && floor.height ? floor.width / floor.height : 4 / 3);
        var baseImg = full(floor.builtin ? 'floorplan.jpg' : floor.image, 'mmap-base');
        if (!floor.builtin && !floor.width) baseImg.onload = function () { ratio = baseImg.naturalWidth / baseImg.naturalHeight; fit(); };
        if (floor.builtin || floor.night) full(floor.builtin ? 'floorplan-night.jpg' : floor.night, 'mmap-night');
        sky = floor.builtin ? full(null, 'mmap-sky') : null;
        stars = STARS.map(function (p) { return img(null, p[0], p[1], 1.5); });
        R = layout(floor);
        var keys = Object.keys(R);
        // climate + glow layers
        keys.forEach(function (k) {
          var r = R[k], b = r.g.box;
          if (r.art) {
            if (r.g.climate) { r.mood = img(null, b[0], b[1], b[2]); r.fog = img(null, b[0], b[1], b[2]); }
          } else {
            r.zone = U.el('div', 'mmap-zone');
            r.zone.style.left = r.rect[0] + '%'; r.zone.style.top = r.rect[1] + '%';
            r.zone.style.width = r.rect[2] + '%'; r.zone.style.height = r.rect[3] + '%';
            r.zone.innerHTML = '<i class="z-glow"></i><i class="z-heat"></i><i class="z-frost"></i><i class="z-fog"><b></b><b></b></i>';
            map.appendChild(r.zone);
          }
        });
        keys.forEach(function (k) {
          var r = R[k], b = r.g.box;
          r.glows = r.art ? (r.g.glows || []).map(function () { return img(null, b[0], b[1], b[2]); }) : [];
        });
        keys.forEach(function (k) {
          var r = R[k], t = r.g.trail;
          if (!t || !r.cfg.motion) return;
          r.trail = img(null, t.at[0], t.at[1], t.width || 3.2, 'mmap-trail');
          r.trail.style.transform = 'translate(-50%,-50%) rotate(' + (t.rotate || 0) + 'deg)';
        });
        keys.forEach(function (k) {
          var r = R[k];
          if (!r.art && r.name) { var nm = label(r.rect[0] + r.rect[2] / 2, r.rect[1] + 3.5); nm.className = 'mmap-room'; nm.textContent = r.name; }
          r.lamps = (r.cfg.lights || []).map(function (id, i) {
            var p = r.g.lamps[i] || r.g.lamps[0];
            var l = img('candle-unknown.svg', p[0], p[1], 3.2, 'mmap-tap mmap-candle');
            l.onclick = function () {
              if (!ctx.state(id)) { ctx.toast(id + ' is not in Home Assistant'); return; }
              l.classList.add('pressed'); setTimeout(function () { l.classList.remove('pressed'); }, 300);
              ctx.call('homeassistant', 'toggle', {}, { entity_id: id });
            };
            return l;
          });
          if (r.cfg.smoke && r.g.smoke) r.smoke = img('smoke-unknown.svg', r.g.smoke[0], r.g.smoke[1], 3.0);
          var rd = r.g.readings;
          if (rd && (r.cfg.temperature || r.cfg.humidity)) {
            img('thermo.svg', rd[0], rd[1], 1.2);
            r.tLabel = label(rd[0] + 0.9, rd[1]);
            img('drop.svg', rd[0], rd[1] + 3.8, 1.2);
            r.hLabel = label(rd[0] + 0.9, rd[1] + 3.8);
          }
        });
        owl = full(null, 'mmap-owl');
        watch = { 'sun.sun': ['_sky'] };
        keys.forEach(function (k) {
          var c = R[k].cfg;
          [c.motion, c.temperature, c.humidity, c.smoke].concat(c.lights || []).forEach(function (id) {
            if (id) (watch[id] = watch[id] || []).push(k);
          });
        });
        updateSky();
        keys.forEach(updateRoom);
        paintTabs();
        fit();
      }

      // ── the ink: a pen draws the walls, the drawing seeps in behind it, then the colours ──
      function clearInk() {
        inkT.forEach(clearTimeout); inkT = [];
        if (!map) return;
        var old = map.querySelector('.mmap-ink'); if (old) old.remove();
        map.classList.remove('inking', 'inked');
      }
      function phrase(box, words) {
        var p = U.el('div', 'mmap-phrase' + (cur && cur.builtin ? ' on-art' : ''));
        p.appendChild(U.el('span', null, words));
        box.appendChild(p);
      }
      function inkLayer(floor) {
        var box = U.el('div', 'mmap-ink');
        var vbW = 1000, vbH = 1000 / ratio, sx = vbW / 100, sy = vbH / 100;
        if (floor.builtin) {
          var paper = U.el('img', 'mmap-paper'); paper.src = A('floorplan-paper.jpg'); paper.alt = '';
          box.appendChild(paper);
          var etch = U.el('img', 'mmap-etch'); etch.src = A('floorplan-ink.webp'); etch.alt = '';
          box.appendChild(etch);
        } else {
          box.appendChild(U.el('div', 'mmap-paper plain'));
          var e2 = U.el('img', 'mmap-etch'); e2.src = A(floor.image); e2.alt = '';
          box.appendChild(e2);
        }
        // the pen: one shaky line per room, the house outline first, then room by room down the house
        var rects = [];
        if (floor.builtin) {
          rects.push({ r: [HOUSE[0] / W * 100, HOUSE[1] / H * 100, HOUSE[2] / W * 100, HOUSE[3] / H * 100], outer: true });
          Object.keys(ROOM_PX).forEach(function (k) { var q = ROOM_PX[k]; rects.push({ r: [q[0] / W * 100, q[1] / H * 100, q[2] / W * 100, q[3] / H * 100] }); });
        } else {
          (floor.rooms || []).forEach(function (rm) { if (rm.rect) rects.push({ r: rm.rect }); });
        }
        rects.sort(function (a, b) { return (b.outer ? 1 : 0) - (a.outer ? 1 : 0) || a.r[1] - b.r[1] || a.r[0] - b.r[0]; });
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + vbW + ' ' + vbH.toFixed(1));
        svg.setAttribute('class', 'mmap-pen');
        rects.forEach(function (o, i) {
          var r = o.r, path = document.createElementNS(NS, 'path');
          path.setAttribute('d', wobblyRect(r[0] * sx, r[1] * sy, r[2] * sx, r[3] * sy, i + 1));
          path.setAttribute('pathLength', '1');
          var d = o.outer ? 0 : 0.35 + (r[1] / 100) * 1.1 + (r[0] / 100) * 0.25;
          path.style.animationDelay = d.toFixed(2) + 's';
          path.style.animationDuration = (o.outer ? 1.5 : 0.85) + 's';
          if (o.outer) path.setAttribute('class', 'outer');
          svg.appendChild(path);
        });
        box.appendChild(svg);
        // a tap skips to the end
        box.addEventListener('click', function () { finishInk(); });
        return box;
      }
      function finishInk() {
        if (!map || !map.classList.contains('inking')) return;
        inkT.forEach(clearTimeout); inkT = [];
        var box = map.querySelector('.mmap-ink');
        map.classList.remove('inking');
        map.classList.add('inked');
        if (box) box.classList.add('done');
        inkT.push(setTimeout(function () { if (box) box.remove(); map.classList.remove('inked'); }, 1500));
      }
      function play() {
        if (!intro || !map) return;
        clearInk();
        lastInk = Date.now();
        var box = inkLayer(cur);
        phrase(box, SWEAR);
        map.appendChild(box);
        map.classList.add('inking');
        // the marks wait for the ink, then pop in one after another
        [].forEach.call(map.querySelectorAll('.mmap-tap'), function (t, i) { t.style.setProperty('--i', i); });
        inkT.push(setTimeout(finishInk, 3000));
      }
      // to another floor: "Mischief managed" wipes this one away, then the next one is drawn
      function goFloor(f) {
        localStorage.setItem('ph.floor', f.id);
        if (!intro || !map) { build(f); return; }
        clearInk();
        var box = U.el('div', 'mmap-ink leaving');
        var paper = U.el(cur.builtin ? 'img' : 'div', 'mmap-paper' + (cur.builtin ? '' : ' plain'));
        if (cur.builtin) { paper.src = A('floorplan-paper.jpg'); paper.alt = ''; }
        box.appendChild(paper);
        phrase(box, MANAGED);
        map.appendChild(box);
        inkT.push(setTimeout(function () { build(f); play(); }, 1100));
      }

      // ── spells: Home Assistant scenes and scripts, cast from beside the map ──
      var spellBar = U.el('div', 'mmap-spells');
      el.appendChild(spellBar);
      function drawSpells() {
        spellBar.textContent = '';
        var list = cfg.spells === false ? [] : ((ctx.store.config.settings || {}).spells || []);
        spellBar.style.display = list.length ? '' : 'none';
        list.forEach(function (sp) {
          var b = U.el('button', 'mmap-spell');
          b.appendChild(U.el('span', 'mmap-spell-icon', sp.icon || '✨'));
          b.appendChild(U.el('span', 'mmap-spell-name', sp.name));
          b.onclick = function () { cast(sp, b); };
          spellBar.appendChild(b);
        });
      }
      function cast(sp, b) {
        var id = sp.entity || '', dom = id.split('.')[0];
        var svc = { scene: 'turn_on', script: 'turn_on', automation: 'trigger', button: 'press', input_button: 'press' }[dom];
        if (b.disabled) return;
        b.disabled = true;
        (svc ? ctx.call(dom, svc, {}, { entity_id: id }) : ctx.call('homeassistant', 'toggle', {}, { entity_id: id })).then(function () {
          spellFx(sp);
          ctx.fire('professorhome_spell', { name: sp.name, entity_id: id });
          var me = ctx.me;
          ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: 'cast ' + sp.name });
        }, function () {}).then(function () { setTimeout(function () { b.disabled = false; }, 1200); });
      }
      function spellFx(sp) {
        var fx = U.el('div', 'mmap-cast');
        fx.appendChild(U.el('i', 'mmap-cast-ring'));
        for (var i = 0; i < 14; i++) {
          var st = U.el('i', 'mmap-cast-star', '✦');
          st.style.left = (20 + Math.random() * 60) + '%';
          st.style.animationDelay = (Math.random() * 0.7).toFixed(2) + 's';
          st.style.fontSize = (14 + Math.random() * 18).toFixed(0) + 'px';
          fx.appendChild(st);
        }
        var banner = U.el('div', 'mmap-cast-banner');
        banner.appendChild(U.el('span', null, (sp.icon ? sp.icon + ' ' : '') + sp.name + '!'));
        fx.appendChild(banner);
        el.appendChild(fx);
        setTimeout(function () { fx.remove(); }, 2700);
      }
      drawSpells();
      ctx.onData(function (kind) { if (kind === 'config') drawSpells(); });

      function isNight() { var s = ctx.state('sun.sun'); return !!s && s.state === 'below_horizon'; }
      function skyBucket() {
        var s = ctx.state('sun.sun');
        if (!s) return null;
        var az = parseFloat(s.attributes.azimuth); if (isNaN(az)) az = 180;
        var day = s.state === 'above_horizon';
        var p = day ? (az - 60) / 240 : (((az - 300) % 360) + 360) % 360 / 120;
        return (day ? 'day_' : 'night_') + Math.max(0, Math.min(8, Math.round(p * 8)));
      }
      function updateSky() {
        var n = isNight();
        map.classList.toggle('is-night', n);
        var b = skyBucket();
        if (sky) set(sky, b ? 'sky-' + b + '.svg' : null);
        stars.forEach(function (s, i) { set(s, n ? 'star' + (i % 3 + 1) + '.svg?' + i : null); });
        set(owl, n ? 'owl.svg' : null);
      }
      function on(id) { var s = ctx.state(id); return !!s && s.state === 'on'; }

      function updateRoom(k) {
        var r = R[k], c = r.cfg;
        var t = U.num(ctx.state(c.temperature)), h = U.num(ctx.state(c.humidity));
        var mood = t == null ? null : t > th.hot ? 'heat' : t < th.cold ? 'frost' : null;
        var foggy = h != null && h > th.humid;
        var lit = (c.lights || []).some(on);
        if (r.art) {
          if (r.mood) { set(r.mood, mood ? mood + '-' + k + '.svg' : null); set(r.fog, foggy ? 'fog-' + k + '.svg' : null); }
        } else {
          r.zone.classList.toggle('heat', mood === 'heat');
          r.zone.classList.toggle('frost', mood === 'frost');
          r.zone.classList.toggle('fog', foggy);
          r.zone.classList.toggle('lit', lit);
        }
        (c.lights || []).forEach(function (id, i) {
          var st = ctx.state(id);
          if (r.glows[i]) set(r.glows[i], on(id) ? r.g.glows[i] : null);
          set(r.lamps[i], U.missing(st) ? 'candle-unknown.svg' : on(id) ? 'candle-on.svg' : 'candle-off.svg');
          r.lamps[i].classList.toggle('lit', on(id));
          r.lamps[i].title = U.name(st, id);
        });
        if (r.trail) {
          var m = on(c.motion), kind = r.g.trail.kind;
          // a fresh ?n restarts the animation (one URL = one animation clock in the browser)
          if (m && !r.walking) { set(r.trail, 'trail-' + kind + '-walk.svg?' + k + '-' + (++seq)); r.walking = true; }
          else if (!m && r.walking) {
            r.walking = false;
            set(r.trail, 'trail-' + kind + '-fade.svg?' + k + '-' + (++seq));
            clearTimeout(r.fadeT);
            r.fadeT = setTimeout(function () { if (!r.walking) set(r.trail, null); }, 8000);
          }
        }
        if (r.smoke) {
          var ss = ctx.state(c.smoke);
          set(r.smoke, U.missing(ss) ? 'smoke-unknown.svg' : ss.state === 'on' ? 'smoke-alarm.svg' : 'smoke-ok.svg');
        }
        if (r.tLabel) {
          r.tLabel.textContent = U.fmtNum(ctx.state(c.temperature), 1);
          r.hLabel.textContent = U.fmtNum(ctx.state(c.humidity), 0);
        }
      }

      // motion / smoke per floor, for the tab dots and for following people around
      function floorEntities(f, key) {
        var out = [], L = layout(f);
        Object.keys(L).forEach(function (k) { if (L[k].cfg[key]) out.push(L[k].cfg[key]); });
        return out;
      }
      function paintTabs() {
        tabs.textContent = '';
        if (floors.length > 1) floors.forEach(function (f) {
          var b = U.el('button', 'mmap-tab' + (f === cur ? ' on' : ''), f.name);
          if (floorEntities(f, 'motion').some(on)) b.classList.add('moving');
          if (floorEntities(f, 'smoke').some(on)) b.classList.add('alarm');
          b.onclick = function () { if (f !== cur) goFloor(f); };
          tabs.appendChild(b);
        });
        if (intro) {
          var again = U.el('button', 'mmap-tab mmap-again', '✒');
          again.title = 'Draw it again';
          again.onclick = play;
          tabs.appendChild(again);
        }
      }

      var saved = localStorage.getItem('ph.floor');
      build(floors.filter(function (f) { return f.id === saved; })[0] || floors[0]);
      ctx.every(function () { if (map) updateSky(); }, 60000);

      // the map is the Home Assistant module: say so when HA isn't there
      var badge = U.el('button', 'mmap-offline');
      el.appendChild(badge);
      badge.onclick = function () { PH.App.openAdmin('hass'); };
      function hassBadge() {
        var st = ctx.hassStatus;
        badge.style.display = st === 'connected' ? 'none' : '';
        badge.textContent = st === 'off' ? '🏰 Connect Home Assistant to bring the map to life'
          : st === 'signed_out' ? '🏰 Sign this screen in to Home Assistant'
          : st === 'auth_invalid' ? '🏰 Home Assistant refused the sign-in' : '🏰 Reaching Home Assistant…';
      }
      hassBadge();
      ctx.onData(function (kind) { if (kind === 'hass') hassBadge(); });

      return {
        update: function (changed) {
          var todo = {}, other = false;
          changed.forEach(function (id) {
            (watch[id] || []).forEach(function (k) { todo[k] = 1; });
            if (!watch[id] && /^binary_sensor\./.test(id)) other = true;
          });
          Object.keys(todo).forEach(function (k) { if (k === '_sky') updateSky(); else updateRoom(k); });
          if (floors.length > 1 && (other || Object.keys(todo).length)) {
            paintTabs();
            // someone started moving on another floor: go there if nobody is using the screen
            if (cfg.followMotion !== false && Date.now() - touched > 60000) {
              var f = floors.filter(function (f) {
                return f !== cur && floorEntities(f, 'motion').some(function (id) { return changed.indexOf(id) >= 0 && on(id); });
              })[0];
              if (f) goFloor(f);
            }
          }
        },
        // entered = the page was just opened (not just re-drawn): ink the map in
        onShow: function (entered) {
          fit();
          if (entered && Date.now() - lastInk > 4000) play();
        },
        destroy: function () { clearInk(); if (ro) ro.disconnect(); window.removeEventListener('resize', fit); }
      };
    }
  });
})();

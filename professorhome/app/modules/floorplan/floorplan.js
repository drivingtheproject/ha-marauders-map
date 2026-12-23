/* Floor map builder (module package "floorplan").
 *
 * Any home, not just ours: every floor is a day picture (and an optional night picture) with
 *   devices     lights that glow, switches, motion, doors, readings, alarms, scene buttons (Home Assistant)
 *   characters  sun, moon, owl, dog, cat, butterfly, ladybug, bird, bee, hippogriff, or your own file
 *               (animated GIF / WebP / SVG, or a sprite sheet), moving along a path you draw
 *   plants      sunflower, tulip, rose, fern, tree, cactus or your own picture, with a growing animation
 *   atmosphere  night tint, stars, fireflies, clouds, sunrise/sunset glow, rain/snow/fog from a weather entity
 * Everything is placed in % of the picture, so it fits any screen. Kept in config.homeMaps (shared by every screen).
 * Editing: ✎ on the map (grown-up PIN). Card options: map ('' = all floors with tabs), fit (contain | stretch).
 * Works without Home Assistant too: the sun and moon then follow the home's place (🔑 → Home), or 7:00–19:00. */
(function () {
  'use strict';
  var U = PH.util;
  var BASE = (PH.Mods && PH.Mods.base('floorplan')) || 'modules/floorplan/';
  var V = '?v=' + PH.VERSION;

  // ── the built-in characters (files in sprites/, facing right) ──
  // Each animal also has <name>-rest.svg, shown while it stands still: sitting, perched, wings folded.
  // follow 'sun': its place on the path is the time of day (sun) or night (moon) instead of walking it
  var SPRITES = {
    sun:        { label: 'Sun', size: 8, when: 'day', follow: 'sun', motion: 'none', aspect: 1 },
    moon:       { label: 'Moon', size: 7, when: 'night', follow: 'sun', motion: 'none', aspect: 1 },
    owl:        { label: 'Owl', size: 6, when: 'night', motion: 'fly', seconds: 24, mode: 'circle', pause: 6, aspect: 100 / 120 },
    bird:       { label: 'Bird', size: 4.5, when: 'day', motion: 'fly', seconds: 14, mode: 'loop', pause: 10, aspect: 100 / 110 },
    butterfly:  { label: 'Butterfly', size: 3.5, when: 'day', motion: 'flutter', seconds: 30, mode: 'bounce', pause: 5, aspect: 1 },
    bee:        { label: 'Bee', size: 2.6, when: 'day', motion: 'flutter', seconds: 18, mode: 'circle', pause: 4, aspect: 1 },
    ladybug:    { label: 'Ladybug', size: 2.4, when: 'day', motion: 'walk', seconds: 60, mode: 'bounce', pause: 6, tilt: true, aspect: 1 },
    dog:        { label: 'Dog', size: 7, when: 'always', motion: 'walk', seconds: 26, mode: 'bounce', pause: 4, aspect: 100 / 130 },
    cat:        { label: 'Cat', size: 6.5, when: 'always', motion: 'walk', seconds: 34, mode: 'bounce', pause: 8, aspect: 100 / 130 },
    hippogriff: { label: 'Hippogriff', size: 12, when: 'always', motion: 'fly', seconds: 22, mode: 'loop', pause: 20, aspect: 110 / 160 }
  };
  var REST = 4;                                     // seconds it rests at the end when nothing else is set
  var MOTIONS = [['none', 'Just glide'], ['fly', 'Fly (rise and dip)'], ['flutter', 'Flutter (quick wobble)'], ['walk', 'Walk (little steps)'], ['hop', 'Hop']];
  var MODES = [['loop', 'Start again from the first point'], ['bounce', 'Go there and back'], ['circle', 'Go round back to the start']];
  var WHENS = [['always', 'Always'], ['day', 'In the day'], ['night', 'At night'], ['entity', 'When a Home Assistant entity is on']];

  // ── plants: drawn here so each part can grow on its own (s = stem, l1..l3 = leaves, bl = flower) ──
  var PLANTS = {
    sunflower: { label: 'Sunflower', size: 5, svg: function () {
      var petals = '';
      for (var i = 0; i < 14; i++) petals += '<ellipse cx="30" cy="14" rx="3.4" ry="9" fill="#ffc21a" transform="rotate(' + (i * 360 / 14) + ' 30 24)"/>';
      return '<path class="s" pathLength="100" d="M30 100 C27 80 33 60 30 26" stroke="#4f8a2b" stroke-width="3.4" fill="none"/>' +
        '<path class="l1" style="transform-origin:100% 100%" d="M29 74 C18 62 8 68 6 70 C14 76 22 78 29 74Z" fill="#5fa034"/>' +
        '<path class="l2" style="transform-origin:0% 100%" d="M31 58 C42 46 52 52 54 54 C46 60 38 62 31 58Z" fill="#5fa034"/>' +
        '<g class="bl">' + petals + '<circle cx="30" cy="24" r="7.5" fill="#6b3d13"/><circle cx="28" cy="22" r="2" fill="#8a5420"/></g>'; } },
    tulip: { label: 'Tulip', size: 3.4, svg: function () {
      return '<path class="s" pathLength="100" d="M30 100 C31 84 29 66 30 44" stroke="#4f8a2b" stroke-width="3" fill="none"/>' +
        '<path class="l1" style="transform-origin:100% 100%" d="M29 98 C14 84 14 66 18 58 C24 70 28 84 29 98Z" fill="#62a83a"/>' +
        '<path class="l2" style="transform-origin:0% 100%" d="M31 98 C44 86 46 72 44 64 C38 74 33 86 31 98Z" fill="#55972f"/>' +
        '<g class="bl"><path d="M20 30 C20 44 26 48 30 48 C34 48 40 44 40 30 L35 36 L30 26 L25 36Z" fill="#e8344a"/><path d="M30 26 L25 36 L30 48 L35 36Z" fill="#c4213a"/></g>'; } },
    rose: { label: 'Rose', size: 3.6, svg: function () {
      return '<path class="s" pathLength="100" d="M30 100 C26 84 34 66 30 40" stroke="#3f7a25" stroke-width="2.6" fill="none"/>' +
        '<path d="M28 84 l-3 -2 M32 70 l3 -2" stroke="#3f7a25" stroke-width="1.6"/>' +
        '<path class="l1" style="transform-origin:100% 50%" d="M29 78 C20 72 12 76 12 80 C18 84 24 82 29 78Z" fill="#4f8f30"/>' +
        '<path class="l2" style="transform-origin:0% 50%" d="M31 62 C40 56 48 60 48 64 C42 68 36 66 31 62Z" fill="#4f8f30"/>' +
        '<g class="bl"><circle cx="30" cy="34" r="10" fill="#d23a63"/><path d="M30 26 C36 28 38 36 30 40 C24 36 26 30 32 30" stroke="#a51f47" stroke-width="2" fill="none"/>' +
        '<path d="M22 38 C24 44 36 44 38 38" stroke="#a51f47" stroke-width="1.6" fill="none"/></g>'; } },
    fern: { label: 'Fern', size: 6, svg: function () {
      var f = function (cls, d, o) { return '<path class="' + cls + '" style="transform-origin:' + o + '" d="' + d + '" stroke="#3e8a3a" stroke-width="3" fill="none" stroke-linecap="round"/>'; };
      return '<path class="s" pathLength="100" d="M30 100 C30 86 30 76 30 56" stroke="#3e8a3a" stroke-width="3" fill="none"/>' +
        f('l1', 'M30 100 C18 84 8 76 2 74 M22 90 l-6 2 M16 84 l-5 1 M24 92 l-2 -6 M17 86 l-1 -5', '100% 100%') +
        f('l2', 'M30 100 C42 84 52 76 58 74 M38 90 l6 2 M44 84 l5 1 M36 92 l2 -6 M43 86 l1 -5', '0% 100%') +
        f('l3', 'M30 100 C24 74 26 56 38 50 M27 80 l-6 -2 M27 70 l-5 -3 M29 62 l-4 -5 M31 82 l5 -2 M31 72 l5 -4', '50% 100%') +
        '<g class="bl"><path d="M38 50 C42 46 40 42 37 44" stroke="#3e8a3a" stroke-width="3" fill="none" stroke-linecap="round"/></g>'; } },
    tree: { label: 'Tree', size: 11, svg: function () {
      return '<path class="s" pathLength="100" d="M30 100 C29 86 31 70 30 52" stroke="#7a4a22" stroke-width="7" fill="none"/>' +
        '<path d="M30 70 l-10 -10 M30 62 l9 -9" stroke="#7a4a22" stroke-width="3"/>' +
        '<circle class="l1" style="transform-origin:center" cx="18" cy="46" r="14" fill="#4c9a3a"/>' +
        '<circle class="l2" style="transform-origin:center" cx="42" cy="44" r="15" fill="#3f8a32"/>' +
        '<circle class="l3" style="transform-origin:center" cx="30" cy="30" r="17" fill="#55a842"/>' +
        '<g class="bl"><circle cx="20" cy="40" r="3" fill="#e2342c"/><circle cx="38" cy="34" r="3" fill="#e2342c"/><circle cx="44" cy="50" r="3" fill="#e2342c"/><circle cx="28" cy="22" r="3" fill="#e2342c"/></g>'; } },
    cactus: { label: 'Cactus', size: 4, svg: function () {
      return '<path class="s" pathLength="100" d="M30 100 L30 40" stroke="#3f9a5a" stroke-width="12" stroke-linecap="round" fill="none"/>' +
        '<path class="l1" style="transform-origin:100% 100%" d="M25 74 L16 74 L16 58" stroke="#3f9a5a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
        '<path class="l2" style="transform-origin:0% 100%" d="M35 66 L44 66 L44 52" stroke="#3f9a5a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
        '<g class="bl"><circle cx="30" cy="34" r="5" fill="#ff6fa3"/><circle cx="30" cy="34" r="2" fill="#ffd34d"/></g>'; } }
  };
  var GROWS = [['once', 'Grow once, then stay'], ['loop', 'Grow, bloom, fade, again'], ['day', 'Grow through the day (full at sunset)']];

  // ── devices (Home Assistant). Emoji kept to Unicode 9 or older: the frame can't draw newer ones. ──
  var DEVICES = {
    light:  { label: 'Light (glows)', icon: '💡', domains: ['light', 'switch', 'input_boolean'], tap: 'toggle' },
    switch: { label: 'Switch / plug', icon: '🔌', domains: ['switch', 'input_boolean', 'fan', 'light'], tap: 'toggle' },
    motion: { label: 'Motion / presence', icon: '👣', domains: ['binary_sensor'] },
    door:   { label: 'Door / window', icon: '🚪', domains: ['binary_sensor', 'cover', 'lock'] },
    sensor: { label: 'Reading (temperature, …)', icon: '🌡', domains: ['sensor'] },
    alarm:  { label: 'Smoke / leak alarm', icon: '🔥', domains: ['binary_sensor'] },
    button: { label: 'Scene or script button', icon: '✨', domains: ['scene', 'script'], tap: 'run' }
  };
  var ON = { on: 1, open: 1, opening: 1, unlocked: 1, home: 1, playing: 1, detected: 1, 'true': 1 };

  // pictures that ship with the app, to start from
  var EXAMPLE_ART = [
    ['map/floorplan.jpg', 'map/floorplan-night.jpg', 1448, 1086, 'Parchment, first floor'],
    ['map/ground.jpg', 'map/ground-night.jpg', 1672, 941, 'Parchment, ground floor'],
    ['map/bluey-first.jpg', 'map/bluey-first-night.jpg', 1448, 1086, 'Cartoon, first floor'],
    ['map/bluey-ground.jpg', 'map/bluey-ground-night.jpg', 1672, 941, 'Cartoon, ground floor']
  ];

  function uid() { return Math.random().toString(36).slice(2, 9); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }

  // the example everyone sees before they make their own (not saved until ✎ → Save)
  function example() {
    var blu = document.documentElement.dataset.theme === 'bluey';
    return { id: 'example', name: 'Example floor', example: true,
      day: blu ? 'map/bluey-first.jpg' : 'map/floorplan.jpg', night: blu ? 'map/bluey-first-night.jpg' : 'map/floorplan-night.jpg', w: 1448, h: 1086,
      atmosphere: { stars: true, fireflies: true, clouds: true, dusk: true, tint: 0.2 },
      devices: [
        { id: 'd1', kind: 'light', entity: 'light.living_room', x: 49.7, y: 46.9, r: 10 },
        { id: 'd2', kind: 'light', entity: 'light.kitchen', x: 25.4, y: 46.9, r: 10, color: '#ffd27a' },
        { id: 'd3', kind: 'sensor', entity: 'sensor.living_room_temperature', x: 72.7, y: 54 },
        { id: 'd4', kind: 'motion', entity: 'binary_sensor.kitchen_motion', x: 46, y: 68 },
        { id: 'd5', kind: 'alarm', entity: 'binary_sensor.smoke_sensor_158d0001d63f86', x: 52.5, y: 36 }
      ],
      actors: [
        { id: 'a1', sprite: 'sun', path: [[6, 30], [25, 22], [50, 19], [75, 22], [94, 30]] },
        { id: 'a2', sprite: 'moon', path: [[6, 30], [25, 22], [50, 19], [75, 22], [94, 30]] },
        { id: 'a3', sprite: 'owl', path: [[88, 70], [70, 40], [40, 32], [20, 52], [40, 74], [70, 72]] },
        { id: 'a4', sprite: 'butterfly', path: [[10, 86], [22, 80], [34, 88], [48, 82], [60, 90]] },
        { id: 'a5', sprite: 'ladybug', path: [[62, 95], [80, 93], [92, 95]] },
        { id: 'a6', sprite: 'dog', path: [[36, 68], [56, 68]] },
        { id: 'a7', sprite: 'bird', path: [[-4, 14], [30, 8], [60, 12], [104, 6]] },
        { id: 'a8', sprite: 'hippogriff', path: [[104, 24], [70, 12], [40, 14], [-8, 8]] }
      ],
      plants: [
        { id: 'p1', plant: 'sunflower', x: 6, y: 97, size: 5 },
        { id: 'p2', plant: 'tulip', x: 10, y: 97, grow: 'loop', seconds: 40 },
        { id: 'p3', plant: 'tree', x: 95, y: 97, grow: 'day' },
        { id: 'p4', plant: 'rose', x: 89, y: 97 },
        { id: 'p5', plant: 'fern', x: 15, y: 97, grow: 'loop', seconds: 30 }
      ] };
  }

  // ── the sky: day or night, and how far through it (0..1) ──
  // Home Assistant's sun.sun first; else the sun times for the home's place (🔑 → Home); else 7:00–19:00.
  function sunTimes(ms, lat, lon) {
    var rad = Math.PI / 180, J1970 = 2440588, J2000 = 2451545, day = 864e5;
    var d = ms / day - 0.5 + J1970 - J2000, lw = -lon * rad, phi = lat * rad;
    var n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
    var ds = 0.0009 + lw / (2 * Math.PI) + n;
    var M = rad * (357.5291 + 0.98560028 * ds);
    var C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    var L = M + C + rad * 102.9372 + Math.PI;
    var dec = Math.asin(Math.sin(L) * Math.sin(rad * 23.4397));
    var noon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
    var w = Math.acos((Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
    if (isNaN(w)) return null;                      // midnight sun / polar night
    var set = J2000 + 0.0009 + (w + lw) / (2 * Math.PI) + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
    var rise = noon - (set - noon);
    var t = function (j) { return (j + 0.5 - J1970) * day; };
    return { rise: t(rise), set: t(set) };
  }
  function sky(ctx, force) {
    var now = Date.now(), H = 3600e3, rise, set, night;
    var st = ctx.state && ctx.state('sun.sun');
    if (st && st.attributes && st.attributes.next_rising) {
      var nr = Date.parse(st.attributes.next_rising), ns = Date.parse(st.attributes.next_setting);
      night = st.state === 'below_horizon';
      if (night) { rise = nr; set = ns - 24 * H; if (set > now) set -= 24 * H; }
      else { set = ns; rise = nr - 24 * H; if (rise > now) rise -= 24 * H; }
    } else {
      var place = ((ctx.store && ctx.store.config.house) || {}).place;
      var t = place && place.lat != null ? sunTimes(now, place.lat, place.lon) : null;
      if (!t) { var d0 = new Date(); d0.setHours(7, 0, 0, 0); t = { rise: +d0, set: +d0 + 12 * H }; }
      night = now < t.rise || now > t.set;
      if (!night) { rise = t.rise; set = t.set; }
      else if (now < t.rise) { rise = t.rise; var y = place && place.lat != null && sunTimes(now - 864e5, place.lat, place.lon); set = y ? y.set : t.set - 864e5; }
      else { set = t.set; var tm = place && place.lat != null && sunTimes(now + 864e5, place.lat, place.lon); rise = tm ? tm.rise : t.rise + 864e5; }
    }
    // the home's own rule for night (🔑 → Floors → Day and night): always day or night, or an entity
    var rule = ((ctx.store && ctx.store.config.settings) || {}).mapNight || {};
    if (rule.mode === 'day') night = false;
    if (rule.mode === 'night') night = true;
    if (rule.mode === 'entity' && rule.entity && ctx.state) {
      var e = ctx.state(rule.entity);
      if (e && !U.missing(e)) { var hit = rule.state ? e.state === rule.state : /^(on|true|home|open|night|below_horizon)$/.test(e.state); night = rule.invert ? !hit : hit; }
    }
    if (force === 'day') night = false;
    if (force === 'night') night = true;
    var frac = night ? (now - set) / (rise - set) : (now - rise) / (set - rise);
    if (force) frac = 0.5;
    frac = clamp(isFinite(frac) ? frac : 0.5, 0, 1);
    var dusk = !force && (Math.abs(now - rise) < 0.75 * H || Math.abs(now - set) < 0.75 * H);
    return { night: night, frac: frac, dusk: dusk };
  }

  // ── paths ──
  function pathLen(P) { var L = 0; for (var i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }
  function pointAt(P, f) {
    if (P.length < 2) return { x: P[0][0], y: P[0][1], dx: 1, dy: 0 };
    var L = pathLen(P) * f;
    for (var i = 1; i < P.length; i++) {
      var dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], s = Math.hypot(dx, dy);
      if (L <= s || i === P.length - 1) { var k = s ? clamp(L / s, 0, 1) : 0; return { x: P[i - 1][0] + dx * k, y: P[i - 1][1] + dy * k, dx: dx, dy: dy }; }
      L -= s;
    }
  }
  // Web Animations keyframes for a walk along the points (px), turning to face the way it goes.
  // It rests at the end, and when it goes there and back at both ends. Gives back
  //   frames  where it is        go / rest  when the moving and the resting picture show        ms  one round
  function keyframes(P, a, sp) {
    var mode = a.mode || sp.mode || 'loop', turn = P.length - 1;
    if (mode === 'bounce') P = P.concat(P.slice(0, -1).reverse());
    if (mode === 'circle') P = P.concat([P[0]]);
    var total = pathLen(P) || 1, seconds = +(a.seconds || sp.seconds || 20), pause = Math.max(0, restOf(a, sp));
    var tilt = a.tilt != null ? a.tilt : sp.tilt, away = Math.max(0, +(a.away != null ? a.away : sp.away || 0)) * 60;
    function tf(p, f, ang) { return 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px) scaleX(' + f + ') rotate(' + (ang || 0).toFixed(1) + 'deg)'; }
    function seg(i) { return { dx: P[i + 1][0] - P[i][0], dy: P[i + 1][1] - P[i][1] }; }
    function faceOf(s, was) { return Math.abs(s.dx) < 0.5 ? was : s.dx < 0 ? -1 : 1; }
    // rotate() comes before the mirror, so the same lean works both ways
    function ang(s) { if (!tilt) return 0; return clamp(Math.atan2(s.dy, Math.abs(s.dx) || 0.001) * 180 / Math.PI, -40, 40); }
    var t = 0, at = [], still = [], s0 = seg(0), face = faceOf(s0, 1), tr = tf(P[0], face, ang(s0));
    function put(o) { at.push([t, tr, o]); }
    // hidden between runs: it waits out of sight at its start, fades in, goes its path (and rests), then fades out
    var fade = away ? Math.min(0.8, seconds / 6) : 0;
    if (away) { put(0); t = away; put(0); t += fade; if (onFeet(a, sp)) still.push([0, t]); }
    put(1);
    for (var i = 1; i < P.length; i++) {
      var sIn = seg(i - 1);
      t += Math.hypot(sIn.dx, sIn.dy) / total * seconds;
      tr = tf(P[i], face, ang(sIn)); put(1);
      var last = i === P.length - 1;
      if (pause && (last || (mode === 'bounce' && i === turn))) { still.push([t, t + pause]); t += pause; put(1); }
      if (!last) {
        var sOut = seg(i), nf = faceOf(sOut, face);
        if (nf !== face || tilt) { face = nf; tr = tf(P[i], face, ang(sOut)); put(1); }
      }
    }
    if (away) { if (pause || onFeet(a, sp)) still.push([t, t + fade]); t += fade; put(0); }
    var T = t;
    function off(x) { return Math.min(1, x / T); }
    // the two pictures swap at once: every change is a pair of keyframes at the same moment
    function show(during) {
      var out = [], was = during ? 'hidden' : 'visible', is = during ? 'visible' : 'hidden';
      function key(x, v) { out.push({ offset: off(x), visibility: v }); }
      key(0, was);
      still.forEach(function (s) { key(s[0], was); key(s[0], is); key(s[1], is); key(s[1], was); });
      key(T, was);
      return out;
    }
    return {
      frames: at.map(function (k) { var o = { offset: off(k[0]), transform: k[1] }; if (away) o.opacity = k[2]; return o; }),
      go: still.length ? show(false) : null, rest: still.length ? show(true) : null, ms: T * 1000
    };
  }
  function restOf(a, sp) { return +(a.pause != null ? a.pause : sp.pause != null ? sp.pause : REST) || 0; }
  function onFeet(a, sp) { return /^(walk|hop)$/.test(a.motion || sp.motion || ''); }

  // ── a character's picture: a built-in sprite, an animated picture, or a sprite sheet ──
  function spriteEl(a) {
    var sp = SPRITES[a.sprite];
    if (a.src && +a.frames > 1) {
      var d = U.el('div', 'fp-sheet');
      d.style.backgroundImage = 'url("' + a.src + '")';
      d.style.backgroundSize = (+a.frames * 100) + '% 100%';
      d.style.paddingBottom = ((+a.aspect || 1) * 100) + '%';
      d.style.animation = 'fp-sheet ' + (+a.frames / (+a.fps || 8)) + 's steps(' + (+a.frames) + ', jump-none) infinite';
      return d;
    }
    var img = U.el('img');
    img.alt = ''; img.draggable = false;
    img.src = a.src || (BASE + 'sprites/' + (sp ? a.sprite : 'owl') + '.svg' + V);
    return img;
  }
  // the same character standing still. Built-in ones have their own drawing; your own stops at its first frame.
  function restEl(a) {
    var img;
    if (!a.src) {
      if (SPRITES[a.sprite] && SPRITES[a.sprite].follow === 'sun') return null;
      img = U.el('img'); img.alt = ''; img.draggable = false;
      img.src = BASE + 'sprites/' + (SPRITES[a.sprite] ? a.sprite : 'owl') + '-rest.svg' + V;
      return img;
    }
    if (+a.frames > 1) {
      var d = spriteEl(a);
      d.style.animation = ''; d.classList.add('fp-breathe');
      return d;
    }
    // a canvas keeps the first frame of an animated GIF, WebP or SVG
    var c = U.el('canvas', 'fp-breathe');
    img = new Image();
    img.onload = function () {
      var w = Math.min(480, img.naturalWidth || 300);
      c.width = w; c.height = Math.max(1, Math.round(w * ((img.naturalHeight / img.naturalWidth) || +a.aspect || 1)));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    };
    img.src = a.src;
    return c;
  }
  // ── a character on the map: o.el moves; inside, the moving picture (.fp-bob) and the resting one (.fp-rest) take turns ──
  function makeActor(a) {
    var sp = SPRITES[a.sprite] || {}, d = U.el('div', 'fp-actor');
    d.style.width = (a.size || sp.size || 6) + '%';
    var c = U.el('div', 'fp-center'), go = U.el('div', 'fp-bob m-' + (a.motion || sp.motion || 'none')), pic = restEl(a), rest = null;
    go.appendChild(spriteEl(a)); c.appendChild(go);
    if (pic) { rest = U.el('div', 'fp-rest'); rest.appendChild(pic); c.appendChild(rest); }
    d.appendChild(c);
    return { def: a, sp: sp, el: d, go: go, rest: rest, anims: [] };
  }
  function stopActor(o) { o.anims.forEach(function (n) { n.cancel(); }); o.anims = []; }
  // P = its path in px; still = keep it at its first point (while editing)
  function startActor(o, P, still) {
    stopActor(o);
    var a = o.def, sun = (a.follow || o.sp.follow) === 'sun';
    var stays = still || sun || P.length < 2 || !o.el.animate;
    // going with the time of day is too slow to see, so an animal on its feet stands
    o.el.classList.toggle('resting', !!o.rest && stays && (!sun || onFeet(a, o.sp)));
    if (stays) { if (P.length) o.el.style.transform = 'translate(' + P[0][0] + 'px,' + P[0][1] + 'px)'; return; }
    var k = keyframes(P, a, o.sp), time = { duration: k.ms, iterations: Infinity, easing: 'linear', delay: -Math.random() * k.ms * 0.6 };
    o.anims.push(o.el.animate(k.frames, time));
    if (o.rest && k.rest) { o.anims.push(o.go.animate(k.go, time)); o.anims.push(o.rest.animate(k.rest, time)); }
  }
  // off the map (night, or its entity is off): everything waits where it is
  function runActor(o, on) {
    o.anims.forEach(function (n) { if (on && n.playState === 'paused') n.play(); else if (!on && n.playState === 'running') n.pause(); });
  }
  function plantEl(p) {
    var box = U.el('div', 'fp-pin');
    if (p.src || !PLANTS[p.plant]) {
      var img = U.el('img', 'gi'); img.src = p.src || ''; img.alt = ''; img.draggable = false;
      box.appendChild(img);
    } else {
      box.innerHTML = '<svg viewBox="0 0 60 100" preserveAspectRatio="xMidYMax meet">' + PLANTS[p.plant].svg() +
        '<ellipse cx="30" cy="99" rx="14" ry="2.4" fill="#5a3a1c" opacity=".55"/></svg>';
    }
    return box;
  }

  PH.register('floorplan', {
    label: 'Floor map (your own)',
    options: [
      { key: 'map', label: 'Which floor', type: 'select', choices: function (ctx) {
        return [['', 'All floors (tabs to switch)']].concat(((ctx.store.config.homeMaps || {}).maps || []).map(function (m) { return [m.id, m.name]; }));
      } },
      { key: 'fit', label: 'Picture', type: 'select', choices: [['contain', 'Keep its shape'], ['stretch', 'Stretch to fill the box']] }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('fp');
      var saved = function () { var h = ctx.store.config.homeMaps; return h && h.maps && h.maps.length ? h.maps : null; };
      var maps = saved() || [example()];
      var cur = 0, editing = false, draft = null, preview = null, weatherForce = '';
      if (cfg.map) maps.forEach(function (m, i) { if (m.id === cfg.map) cur = i; });

      var bar = U.el('div', 'fp-bar'), wrap = U.el('div', 'fp-wrap'), stage = U.el('div', 'fp-stage');
      wrap.appendChild(stage);
      el.appendChild(bar); el.appendChild(wrap);
      var live = { actors: [], devices: [], plants: [], layers: {} };
      var ro = null, timer = null, S = null;
      // while editing, the map moves into a full-screen sheet (and back after)
      var full = null;
      function host() { return full || el; }

      // each theme has its own set of floors (m.themes; none = every theme). The editor shows them all.
      function themed(ms) {
        var t = document.documentElement.dataset.theme === 'bluey' ? 'bluey' : 'marauder';
        var mine = ms.filter(function (m) { return !m.themes || !m.themes.length || m.themes.indexOf(t) >= 0; });
        return mine.length ? mine : ms;
      }
      function list() { return editing ? draft : themed(maps); }
      function map() { return list()[cur] || list()[0]; }

      // ── fit the picture into the box (keep its shape, or stretch) ──
      function fit() {
        var m = map(); if (!m) return;
        var W = wrap.clientWidth, H = wrap.clientHeight;
        if (!W || !H) return;
        var ar = (m.w || 4) / (m.h || 3), w = W, h = W / ar;
        if (cfg.fit === 'stretch' && !editing) { w = W; h = H; }
        else if (h > H) { h = H; w = H * ar; }
        stage.style.width = w + 'px'; stage.style.height = h + 'px';
        stage.style.fontSize = (w / 100) + 'px';           // 1em = 1% of the picture's width
        if (S && (Math.abs(S.w - w) > 1 || Math.abs(S.h - h) > 1)) { S.w = w; S.h = h; animateAll(); }
        else if (!S) S = { w: w, h: h };
      }

      // ── build the floor ──
      function build() {
        live.actors.forEach(stopActor);
        live = { actors: [], devices: [], plants: [], layers: {} };
        stage.textContent = '';
        var m = map();
        drawBar();
        if (!m) return;
        host().classList.toggle('fp-editing', editing);
        var L = live.layers;
        function layer(n) { var d = U.el('div', 'fp-layer fp-' + n); stage.appendChild(d); L[n] = d; return d; }
        var day = U.el('img', 'fp-day'); day.alt = ''; day.draggable = false;
        if (m.day) day.src = m.day; else stage.classList.add('fp-nopic');
        stage.appendChild(day);
        if (m.night) { var nt = U.el('img', 'fp-night'); nt.alt = ''; nt.src = m.night; nt.draggable = false; stage.appendChild(nt); }
        stage.classList.toggle('has-night', !!m.night);
        if (!m.day) { var hint = U.el('div', 'fp-empty', editing ? 'Add a day picture of this floor (🖼 Day picture) to start.' : 'This floor has no picture yet. Tap ✎ to add one.'); stage.appendChild(hint); }
        var A = m.atmosphere || {};
        layer('tint').style.setProperty('--tint', A.tint == null ? 0.25 : A.tint);
        layer('dusk');
        var skyL = layer('sky');
        if (A.clouds) for (var c = 0; c < 4; c++) { var cl = U.el('i', 'fp-cloud'); cl.style.top = (4 + c * 9) + '%'; cl.style.animationDuration = (90 + c * 37) + 's'; cl.style.animationDelay = (-c * 41) + 's'; skyL.appendChild(cl); }
        var seed = 7;
        function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
        if (A.stars) for (var s = 0; s < 46; s++) { var st = U.el('i', 'fp-star'); st.style.left = (rnd() * 100) + '%'; st.style.top = (rnd() * 100) + '%'; st.style.animationDelay = (-rnd() * 4) + 's'; st.style.fontSize = (0.25 + rnd() * 0.35) + 'em'; skyL.appendChild(st); }
        if (A.fireflies) for (var f = 0; f < 14; f++) { var ff = U.el('i', 'fp-firefly'); ff.style.left = (rnd() * 96) + '%'; ff.style.top = (30 + rnd() * 66) + '%'; ff.style.animationDelay = (-rnd() * 9) + 's, ' + (-rnd() * 3) + 's'; skyL.appendChild(ff); }
        layer('glows'); layer('plants'); layer('actors'); layer('weather'); layer('devices');
        (m.plants || []).forEach(addPlant);
        (m.actors || []).forEach(addActor);
        (m.devices || []).forEach(addDevice);
        if (editing) layer('edit');
        fit();
        S = { w: parseFloat(stage.style.width) || 0, h: parseFloat(stage.style.height) || 0 };
        animateAll();
        refresh();
        if (editing) drawPaths();
      }

      // ── the bar: floor tabs, ✎ ──
      function drawBar() {
        bar.textContent = '';
        bar.classList.remove('mini');
        if (editing) { E.toolbar(bar); return; }
        var ms = list();
        if (!cfg.map && ms.length > 1) ms.forEach(function (m, i) {
          var b = U.el('button', 'fp-tab' + (i === cur ? ' on' : ''), m.name || 'Floor ' + (i + 1));
          b.type = 'button';
          b.onclick = function () { cur = i; build(); };
          bar.appendChild(b);
        });
        if (map() && map().example) bar.appendChild(U.el('span', 'fp-note', 'Example: tap ✎ to make it your home'));
        var ed = U.el('button', 'fp-editbtn', '✎'); ed.type = 'button'; ed.title = 'Change the floor map (grown-ups)';
        ed.onclick = function () { E.enter(); };
        bar.appendChild(ed);
        bar.classList.toggle('mini', bar.children.length === 1);
      }

      // ── plants ──
      function addPlant(p) {
        var def = PLANTS[p.plant] || {};
        var d = U.el('div', 'fp-plant grow-' + (p.grow || 'once') + (p.sway === false ? '' : ' sway'));
        d.style.left = p.x + '%'; d.style.top = p.y + '%';
        d.style.width = (p.size || def.size || 5) + '%';
        d.style.setProperty('--d', (+p.seconds || (p.grow === 'loop' ? 40 : 14)) + 's');
        d.appendChild(plantEl(p));
        live.layers.plants.appendChild(d);
        var o = { def: p, el: d };
        live.plants.push(o);
        if (editing) E.draggable(o, 'plant');
        return o;
      }
      function growPlants(sk) {
        live.plants.forEach(function (o) {
          if ((o.def.grow || 'once') !== 'day') return;
          // paused at how far through the day it is (full all night)
          var f = sk.night ? 1 : sk.frac, D = +o.def.seconds || 14;
          o.el.style.setProperty('--dl', (-f * D * 0.999) + 's');
        });
      }

      // ── characters ──
      function addActor(a) {
        var o = makeActor(a);
        if (a.name) o.el.title = a.name;
        live.layers.actors.appendChild(o.el);
        live.actors.push(o);
        if (editing) E.draggable(o, 'actor');
        return o;
      }
      function pts(a) { return (a.path || []).map(function (p) { return [p[0] / 100 * S.w, p[1] / 100 * S.h]; }); }
      function animateAll() {
        if (!S || !S.w) return;
        live.actors.forEach(function (o) {
          var P = pts(o.def);
          startActor(o, P.length ? P : [[S.w / 2, S.h / 2]], editing);
        });
        refresh();
      }
      function placeSun(sk) {
        live.actors.forEach(function (o) {
          var a = o.def;
          if ((a.follow || o.sp.follow) !== 'sun' || editing || !a.path || !a.path.length) return;
          var p = pointAt(a.path, sk.frac);
          o.el.style.transform = 'translate(' + (p.x / 100 * S.w) + 'px,' + (p.y / 100 * S.h) + 'px)';
        });
      }
      function actorOn(a, sp, sk) {
        var w = a.when || sp.when || 'always';
        if (editing) return true;
        if (w === 'day') return !sk.night;
        if (w === 'night') return sk.night;
        if (w === 'entity') { var st = ctx.state(a.entity); return !!st && (a.state ? st.state === a.state : !!ON[st.state]); }
        return true;
      }

      // ── devices ──
      function addDevice(x) {
        var def = DEVICES[x.kind] || DEVICES.sensor;
        var d = U.el('button', 'fp-dev k-' + x.kind);
        d.type = 'button';
        d.style.left = x.x + '%'; d.style.top = x.y + '%';
        if (x.size) d.style.fontSize = x.size + 'em';
        var ic = U.el('span', 'fp-ic', U.icon(x.icon, def.icon));
        var val = U.el('span', 'fp-val');
        d.appendChild(ic); d.appendChild(val);
        if (x.label) d.appendChild(U.el('span', 'fp-lab', x.label));
        live.layers.devices.appendChild(d);
        var o = { def: x, el: d, val: val };
        if (x.kind === 'light') {
          var g = U.el('i', 'fp-glow');
          g.style.left = x.x + '%'; g.style.top = x.y + '%';
          g.style.width = g.style.height = ((x.r || 10) * 2) + 'em';
          g.style.setProperty('--glow', x.color || '#ffcf6b');
          live.layers.glows.appendChild(g);
          o.glow = g;
        }
        if (editing) E.draggable(o, 'device');
        else d.onclick = function () { tapDevice(x); };
        live.devices.push(o);
        return o;
      }
      function tapDevice(x) {
        var def = DEVICES[x.kind] || {}, st = ctx.state(x.entity);
        if (!x.entity) return;
        if (def.tap === 'toggle') return ctx.call('homeassistant', 'toggle', {}, { entity_id: x.entity });
        if (def.tap === 'run') return ctx.call(x.entity.split('.')[0], 'turn_on', {}, { entity_id: x.entity }).then(function () { PH.toast('✨ ' + U.name(st, x.label || x.entity)); });
        if (st) PH.toast(U.name(st, x.label) + ': ' + st.state + (st.attributes.unit_of_measurement ? ' ' + st.attributes.unit_of_measurement : ''));
      }
      function refreshDevice(o) {
        var x = o.def, st = ctx.state(x.entity), on = !!st && !!ON[st.state];
        var miss = !x.entity || U.missing(st);
        o.el.classList.toggle('on', on); o.el.classList.toggle('missing', miss && !editing);
        if (x.kind === 'sensor') o.val.textContent = miss ? (editing ? '' : '—') : U.fmtNum(st);
        if (x.kind === 'door' && st) o.val.textContent = on ? 'open' : '';
        if (o.glow) {
          var bri = st && st.attributes && st.attributes.brightness != null ? 0.35 + 0.65 * st.attributes.brightness / 255 : 1;
          var rgb = st && st.attributes && st.attributes.rgb_color;
          if (rgb && !x.color) o.glow.style.setProperty('--glow', 'rgb(' + rgb.join(',') + ')');
          o.glow.style.opacity = on || (editing && !x.entity) ? bri : 0;
        }
        o.el.title = (x.label || U.name(st, x.entity || DEVICES[x.kind].label)) + (st ? ': ' + st.state : '');
      }

      // ── the weather on the map ──
      function weather() {
        var A = map().atmosphere || {}, w = weatherForce || '';
        if (!w && A.weather) { var st = ctx.state(A.weather); w = st ? st.state : ''; }
        if (/rain|pour|lightning/.test(w)) return 'rain';
        if (/snow|hail/.test(w)) return 'snow';
        if (/fog/.test(w)) return 'fog';
        return '';
      }

      // ── everything that changes with the time and the house ──
      function refresh() {
        var m = map(); if (!m) return;
        var sk = sky(ctx, preview);
        stage.classList.toggle('night', sk.night);
        stage.classList.toggle('dusk', sk.dusk && !!(m.atmosphere || {}).dusk);
        var w = weather();
        live.layers.weather && (live.layers.weather.className = 'fp-layer fp-weather' + (w ? ' w-' + w : ''));
        live.actors.forEach(function (o) {
          var on = actorOn(o.def, o.sp, sk);
          o.el.classList.toggle('off', !on);
          runActor(o, on);
        });
        placeSun(sk);
        growPlants(sk);
        live.devices.forEach(refreshDevice);
      }

      // ════════════════ the editor ════════════════
      var E = {};
      var sel = null, drawing = null;
      function adminReady() { return PH.Admin ? Promise.resolve() : PH.loadScript('core/admin.js' + V); }
      E.enter = function () {
        PH.family.grownUp(ctx, 'Grown-ups change the floor map').then(function (me) {
          if (!me) return;
          return adminReady().then(function () {
            E.me = me;
            var was = map() && map().id;
            draft = clone(saved() || [example()]);
            cur = Math.max(0, draft.map(function (m) { return m.id; }).indexOf(was));
            draft.forEach(function (m) { if (m.example) { delete m.example; m.id = uid(); m.name = 'Ground floor'; } });
            editing = true; preview = null;
            full = U.el('div', 'fp fp-full parchment');
            full.appendChild(bar); full.appendChild(wrap);
            document.body.appendChild(full);
            build();
            PH.toast('Drag things to move them, tap one to change it.');
          });
        });
      };
      E.leave = function () {
        var was = map() && map().id;
        editing = false; preview = null; drawing = null; closePanel();
        cur = Math.max(0, themed(maps).map(function (m) { return m.id; }).indexOf(was));
        el.appendChild(bar); el.appendChild(wrap);
        if (full) full.remove();
        full = null;
        build();
      };
      E.save = function () {
        var keep = clone(draft);
        ctx.store.edit('config', function (c) { c.homeMaps = { maps: keep }; }, { who: E.me ? E.me.name : '', what: 'changed the floor maps' })
          .then(function () { PH.toast('Floor map saved'); });
        maps = keep;
        E.leave();
      };
      E.cancel = function () {
        PH.ask('Forget the changes?', null, [{ label: 'Forget them', value: true, cls: 'danger' }]).then(function (ok) { if (ok) { maps = saved() || [example()]; cur = Math.min(cur, maps.length - 1); E.leave(); } });
      };

      E.toolbar = function (b) {
        var ui = PH.Admin.ui;
        function tb(label, fn, cls) { var x = ui.btn(label, 'small ' + (cls || 'ghost'), fn); b.appendChild(x); return x; }
        if (drawing) {
          b.appendChild(U.el('span', 'fp-drawhint', '✏️ Click the map where it goes, point by point. Drag to move things (' + drawing.path.length + ' so far).'));
          tb('↶ Undo point', function () { if (drawing.path.length) drawing.path.pop(); build(); drawBar(); });
          tb('✓ Done', function () { E.finishPath(); }, '');
          return;
        }
        var floors = ui.select(draft.map(function (m, i) { return [i, m.name || 'Floor ' + (i + 1)]; }), cur);
        floors.onchange = function () { cur = +floors.value; closePanel(); build(); };
        b.appendChild(floors);
        tb('⚙ Floor', function () { E.floorPanel(); });
        tb('＋ Floor', function () { draft.push({ id: uid(), name: 'Floor ' + (draft.length + 1), devices: [], actors: [], plants: [], atmosphere: { stars: true, tint: 0.25 } }); cur = draft.length - 1; build(); E.floorPanel(); });
        b.appendChild(U.el('span', 'fp-sep'));
        tb('＋ Device', function () { E.addDevice(); });
        tb('＋ Character', function () { E.pickCharacter(); });
        tb('＋ Plant', function () { E.pickPlant(); });
        tb('🌤 Sky & weather', function () { E.skyPanel(); });
        b.appendChild(U.el('span', 'fp-sep'));
        tb(preview === 'night' ? '☀️ Show day' : '🌙 Show night', function () { preview = preview === 'night' ? 'day' : 'night'; drawBar(); refresh(); });
        b.appendChild(U.el('span', 'fp-grow'));
        tb('Cancel', E.cancel);
        tb('Save', E.save, '');
      };

      // ── side panel ──
      var panel = null;
      function closePanel() { var pn = panel; panel = null; if (pn && pn.parentNode) pn.parentNode.removeChild(pn); if (sel) { sel.el.classList.remove('sel'); sel = null; } }
      function openPanel(title) {
        closePanel();
        panel = U.el('div', 'fp-panel parchment');
        var h = U.el('div', 'fp-panel-head');
        h.appendChild(U.el('b', null, title));
        var x = U.el('button', 'fp-x', '✕'); x.type = 'button'; x.onclick = function () { closePanel(); drawPaths(); };
        h.appendChild(x);
        panel.appendChild(h);
        host().appendChild(panel);
        return panel;
      }
      function rebuildKeep(o, kind) {
        // rebuild the floor and keep the same thing picked
        build();
        var arr = kind === 'actor' ? live.actors : kind === 'plant' ? live.plants : live.devices;
        arr.forEach(function (n) { if (n.def.id === o.def.id) { sel = n; n.el.classList.add('sel'); } });
        drawPaths();
      }
      function upload(file, keepAsIs) {
        var A = PH.Admin;
        if (keepAsIs) return ctx.server.uploadFile ? ctx.server.uploadFile(file) : A.upload(ctx, file);
        return A.upload(ctx, file);
      }
      function filePick(accept, label, fn) {
        var w = U.el('label', 'ph-btn small ghost fp-file', label);
        var i = U.el('input'); i.type = 'file'; i.accept = accept;
        i.onchange = function () { if (i.files[0]) fn(i.files[0]); i.value = ''; };
        w.appendChild(i);
        return w;
      }

      // floor name, pictures, delete
      E.floorPanel = function () {
        var ui = PH.Admin.ui, m = map(), p = openPanel('⚙ This floor');
        var nm = ui.text(m.name, 'Floor name'); nm.oninput = function () { m.name = nm.value; };
        nm.onchange = function () { drawBar(); };
        p.appendChild(ui.field('Name', nm));
        var th = ui.picks(PH.App.THEMES.map(function (t) { return [t[0], t[1].split(' (')[0]]; }), m.themes || []);
        th.addEventListener('change', function () { var v = th.value(); if (v.length) m.themes = v; else delete m.themes; });
        p.appendChild(ui.field('Shown in these themes (none ticked = every theme)', th));
        function pics() {
          var r = U.el('div', 'fp-pics');
          [['day', '🖼 Day picture'], ['night', '🌙 Night picture (optional)']].forEach(function (k) {
            var c = U.el('div', 'fp-pic');
            if (m[k[0]]) { var im = U.el('img'); im.src = m[k[0]]; c.appendChild(im); }
            c.appendChild(filePick('image/*', k[1], function (f) {
              PH.toast('Uploading…');
              upload(f).then(function (res) {
                m[k[0]] = res.url;
                if (k[0] === 'day' && res.width) { m.w = res.width; m.h = res.height; }
                build(); E.floorPanel();
              }, function (e) { PH.toast(e.message); });
            }));
            if (m[k[0]] && k[0] === 'night') c.appendChild(ui.btn('No night picture', 'small ghost', function () { delete m.night; build(); E.floorPanel(); }));
            r.appendChild(c);
          });
          return r;
        }
        p.appendChild(pics());
        p.appendChild(U.el('small', 'ad-hint', 'Use any picture: a drawing, a plan from the estate agent, a photo from above. No night picture? The day one is darkened at night. Both should be the same size.'));
        var ex = ui.select([['', 'Or start from a picture that comes with the app…']].concat(EXAMPLE_ART.map(function (e, i) { return [i, e[4]]; })), '');
        ex.onchange = function () { var e = EXAMPLE_ART[+ex.value]; if (!e) return; m.day = e[0]; m.night = e[1]; m.w = e[2]; m.h = e[3]; build(); E.floorPanel(); };
        p.appendChild(ex);
        p.appendChild(ui.row(
          ui.btn('↑ Move up', 'small ghost', function () { if (cur > 0) { draft.splice(cur - 1, 0, draft.splice(cur, 1)[0]); cur--; build(); E.floorPanel(); } }),
          ui.btn('Delete this floor', 'small ghost danger', function () {
            PH.ask('Delete ' + (m.name || 'this floor') + '?', 'Everything on it goes too (nothing is kept until you Save).', [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
              if (!ok) return;
              draft.splice(cur, 1);
              if (!draft.length) draft.push({ id: uid(), name: 'Ground floor', devices: [], actors: [], plants: [], atmosphere: { stars: true, tint: 0.25 } });
              cur = Math.max(0, cur - 1); closePanel(); build();
            });
          })));
      };

      // sky & weather
      E.skyPanel = function () {
        var ui = PH.Admin.ui, m = map(), A = m.atmosphere = m.atmosphere || {}, p = openPanel('🌤 Sky & weather');
        function ck(key, label) { var c = ui.check(A[key], label); c.input.onchange = function () { A[key] = c.input.checked; build(); E.skyPanel(); }; p.appendChild(c); }
        ck('stars', '✨ Twinkling stars at night');
        ck('fireflies', '🌟 Fireflies at night');
        ck('clouds', '☁️ Clouds drifting by in the day');
        ck('dusk', '🌅 Warm glow at sunrise and sunset');
        var tint = U.el('input'); tint.type = 'range'; tint.min = 0; tint.max = 0.8; tint.step = 0.05; tint.value = A.tint == null ? 0.25 : A.tint;
        tint.oninput = function () { A.tint = +tint.value; live.layers.tint.style.setProperty('--tint', A.tint); };
        p.appendChild(ui.field('How dark the night is', tint));
        var w = PH.Admin.entityPicker(ctx, ['weather'], A.weather || '');
        w.addEventListener('change', function () { A.weather = w.value || undefined; refresh(); });
        p.appendChild(ui.field('Rain, snow and fog from (a weather entity)', w));
        var tryW = ui.select([['', 'Show the real weather'], ['rainy', 'Try: rain'], ['snowy', 'Try: snow'], ['fog', 'Try: fog']], weatherForce);
        tryW.onchange = function () { weatherForce = tryW.value; refresh(); };
        p.appendChild(tryW);
        p.appendChild(U.el('small', 'ad-hint', 'Day and night follow Home Assistant’s sun, or the home’s place in 🔑 → Home. The sun and moon are characters: ＋ Character → Sun / Moon, then draw their path across the sky.'));
      };

      // ── devices ──
      E.addDevice = function () {
        var x = { id: uid(), kind: 'light', x: 50, y: 50, r: 10 };
        map().devices = map().devices || [];
        map().devices.push(x);
        build();
        var o = live.devices.filter(function (n) { return n.def === x; })[0];
        E.devicePanel(o);
      };
      E.devicePanel = function (o) {
        var ui = PH.Admin.ui, x = o.def, p = openPanel('Device');
        sel = o; o.el.classList.add('sel');
        var kind = ui.select(Object.keys(DEVICES).map(function (k) { return [k, DEVICES[k].icon + ' ' + DEVICES[k].label]; }), x.kind);
        kind.onchange = function () { x.kind = kind.value; rebuildKeep(o, 'device'); E.devicePanel(sel); };
        p.appendChild(ui.field('What it is', kind));
        var ent = PH.Admin.entityPicker(ctx, DEVICES[x.kind].domains, x.entity || '');
        ent.addEventListener('change', function () { x.entity = ent.value || undefined; refreshDevice(o); });
        p.appendChild(ui.field('Home Assistant entity', ent));
        var lab = ui.text(x.label || '', 'e.g. Kitchen'); lab.onchange = function () { x.label = lab.value || undefined; rebuildKeep(o, 'device'); E.devicePanel(sel); };
        p.appendChild(ui.field('Name on the map (optional)', lab));
        var ic = ui.text(x.icon || '', DEVICES[x.kind].icon); ic.className = 'ad-small';
        ic.onchange = function () { x.icon = ic.value || undefined; rebuildKeep(o, 'device'); E.devicePanel(sel); };
        p.appendChild(ui.field('Icon (an emoji)', ic));
        var size = U.el('input'); size.type = 'range'; size.min = 0.6; size.max = 3; size.step = 0.1; size.value = x.size || 1;
        size.oninput = function () { x.size = +size.value; o.el.style.fontSize = x.size + 'em'; };
        p.appendChild(ui.field('Size', size));
        if (x.kind === 'light') {
          var r = U.el('input'); r.type = 'range'; r.min = 3; r.max = 40; r.step = 1; r.value = x.r || 10;
          r.oninput = function () { x.r = +r.value; o.glow.style.width = o.glow.style.height = (x.r * 2) + 'em'; o.glow.style.opacity = 1; };
          p.appendChild(ui.field('How far the light reaches', r));
          var col = U.el('input'); col.type = 'color'; col.value = x.color || '#ffcf6b';
          col.oninput = function () { x.color = col.value; o.glow.style.setProperty('--glow', x.color); o.glow.style.opacity = 1; };
          p.appendChild(ui.field('Light colour (coloured bulbs use their own)', col));
        }
        p.appendChild(ui.row(ui.btn('Delete', 'small ghost danger', function () {
          var arr = map().devices; arr.splice(arr.indexOf(x), 1); closePanel(); build();
        })));
      };

      // ── characters ──
      function pickGrid(title, items, onPick) {
        var p = openPanel(title), g = U.el('div', 'fp-grid');
        items.forEach(function (it) {
          var b = U.el('button', 'fp-gpick'); b.type = 'button';
          if (it.img) { var im = U.el('img'); im.src = it.img; im.alt = ''; b.appendChild(im); }
          else if (it.svg) { var s = U.el('div', 'fp-gsvg'); s.innerHTML = it.svg; b.appendChild(s); }
          else b.appendChild(U.el('span', 'fp-gic', it.icon || '📁'));
          b.appendChild(U.el('small', null, it.label));
          b.onclick = function () { onPick(it); };
          if (it.file) { b.onclick = null; var i = U.el('input'); i.type = 'file'; i.accept = it.file; i.onchange = function () { if (i.files[0]) onPick(it, i.files[0]); }; b.appendChild(i); b.classList.add('fp-file'); }
          g.appendChild(b);
        });
        p.appendChild(g);
        return p;
      }
      E.pickCharacter = function () {
        var items = Object.keys(SPRITES).map(function (k) { return { key: k, label: SPRITES[k].label, img: BASE + 'sprites/' + k + '.svg' + V }; });
        items.push({ key: 'own', label: 'Your own (GIF, WebP, PNG, SVG)', file: 'image/*' });
        var p = pickGrid('＋ Character', items, function (it, file) {
          if (it.key !== 'own') return start({ id: uid(), sprite: it.key, path: [] });
          PH.toast('Uploading…');
          upload(file, true).then(function (res) {
            var img = new Image();
            img.onload = function () { start({ id: uid(), sprite: 'own', name: file.name.replace(/\.\w+$/, ''), src: res.url, aspect: img.naturalHeight / img.naturalWidth || 1, motion: 'walk', when: 'always', seconds: 20, mode: 'bounce', path: [] }); };
            img.onerror = function () { start({ id: uid(), sprite: 'own', src: res.url, path: [] }); };
            img.src = res.url;
          }, function (e) { PH.toast(e.message); });
        });
        p.appendChild(U.el('small', 'ad-hint', 'Then click (or tap) the map point by point where it should go. The sun and moon move along their path with the time of day; the others walk or fly it. Your own: an animated GIF/WebP/SVG plays as it is; a sprite sheet (frames side by side in one picture) is set up in the next step.'));
        function start(a) {
          map().actors = map().actors || [];
          map().actors.push(a);
          closePanel(); build();
          drawing = a; drawBar(); drawPaths();
        }
      };
      E.finishPath = function () {
        var a = drawing; drawing = null;
        if (a.path.length < 1) a.path.push([50, 50]);
        build();
        var o = live.actors.filter(function (n) { return n.def.id === a.id; })[0];
        if (o) E.actorPanel(o);
      };
      E.actorPanel = function (o) {
        var ui = PH.Admin.ui, a = o.def, sp = o.sp, p = openPanel(a.name || sp.label || 'Character');
        sel = o; o.el.classList.add('sel'); drawPaths();
        function v(k, d) { return a[k] != null ? a[k] : sp[k] != null ? sp[k] : d; }
        function set(k, val, again) { if (val === '' || val == null) delete a[k]; else a[k] = val; if (again) { rebuildKeep(o, 'actor'); E.actorPanel(sel); } }
        var nm = ui.text(a.name || '', sp.label || 'Name'); nm.onchange = function () { set('name', nm.value); };
        p.appendChild(ui.field('Name', nm));
        var size = U.el('input'); size.type = 'range'; size.min = 1; size.max = 30; size.step = 0.5; size.value = v('size', 6);
        size.oninput = function () { a.size = +size.value; o.el.style.width = a.size + '%'; };
        p.appendChild(ui.field('Size', size));
        var when = ui.select(WHENS, v('when', 'always'));
        when.onchange = function () { set('when', when.value, true); };
        p.appendChild(ui.field('When it is on the map', when));
        if (v('when') === 'entity') {
          var ent = PH.Admin.entityPicker(ctx, ['binary_sensor', 'input_boolean', 'switch', 'light', 'person', 'media_player', 'sensor'], a.entity || '');
          ent.addEventListener('change', function () { set('entity', ent.value); });
          p.appendChild(ui.field('Entity (e.g. garden motion: the dog runs out)', ent));
        }
        var follow = ui.select([['path', 'Walks or flies its path'], ['sun', 'Moves with the time of day (like the sun)']], v('follow', 'path'));
        follow.onchange = function () { set('follow', follow.value, true); };
        p.appendChild(ui.field('How it moves', follow));
        if (v('follow', 'path') !== 'sun') {
          var secs = ui.num(v('seconds', 20), 1); secs.onchange = function () { set('seconds', +secs.value || 20, true); };
          var pause = ui.num(v('pause', REST), 0); pause.onchange = function () { set('pause', +pause.value || 0, true); };
          p.appendChild(ui.row(ui.field('Seconds for the path', secs), ui.field('Rest when it stops (s, 0 = never)', pause)));
          var away = ui.num(v('away', 0), 0); away.step = 'any'; away.onchange = function () { set('away', +away.value > 0 ? +away.value : null, true); };
          p.appendChild(ui.field('Hidden between runs (minutes, 0 = always there)', away));
          var mode = ui.select(MODES, v('mode', 'loop')); mode.onchange = function () { set('mode', mode.value, true); };
          p.appendChild(ui.field('At the end', mode));
          var mo = ui.select(MOTIONS, v('motion', 'none')); mo.onchange = function () { set('motion', mo.value, true); };
          p.appendChild(ui.field('Movement', mo));
          var tilt = ui.check(v('tilt', false), 'Lean into turns (for creatures seen from above)');
          tilt.input.onchange = function () { set('tilt', tilt.input.checked, true); };
          p.appendChild(tilt);
        }
        if (a.src) {
          var fr = ui.num(a.frames || 1, 1), fps = ui.num(a.fps || 8, 1);
          fr.onchange = function () { set('frames', +fr.value > 1 ? +fr.value : null); fixAspect(); };
          fps.onchange = function () { set('fps', +fps.value || 8, true); };
          p.appendChild(ui.row(ui.field('Sprite sheet: frames side by side', fr), ui.field('Frames a second', fps)));
          p.appendChild(U.el('small', 'ad-hint', 'Leave frames at 1 for an animated GIF, WebP or SVG.'));
          p.appendChild(filePick('image/*', 'Change the picture', function (f) {
            upload(f, true).then(function (res) { a.src = res.url; fixAspect(); }, function (e) { PH.toast(e.message); });
          }));
        }
        function fixAspect() {
          var img = new Image();
          img.onload = function () { a.aspect = img.naturalHeight / (img.naturalWidth / (+a.frames || 1)); rebuildKeep(o, 'actor'); E.actorPanel(sel); };
          img.src = a.src;
        }
        p.appendChild(U.el('small', 'ad-hint', 'Drag the dots on the map to change the path, or the character to move all of it.'));
        p.appendChild(ui.row(
          ui.btn('✏️ Draw the path again', 'small ghost', function () { a.path = []; closePanel(); build(); drawing = a; drawBar(); drawPaths(); }),
          ui.btn('＋ Point at the end', 'small ghost', function () { closePanel(); drawing = a; build(); drawBar(); drawPaths(); }),
          ui.btn('Delete', 'small ghost danger', function () { var arr = map().actors; arr.splice(arr.indexOf(a), 1); closePanel(); build(); })));
      };

      // ── plants ──
      E.pickPlant = function () {
        var items = Object.keys(PLANTS).map(function (k) { return { key: k, label: PLANTS[k].label, svg: '<svg viewBox="0 0 60 100">' + PLANTS[k].svg() + '</svg>' }; });
        items.push({ key: 'own', label: 'Your own picture', file: 'image/*' });
        var p = pickGrid('＋ Plant', items, function (it, file) {
          if (it.key !== 'own') return add({ id: uid(), plant: it.key, x: 50, y: 60 });
          upload(file, true).then(function (res) { add({ id: uid(), plant: 'own', src: res.url, x: 50, y: 60, size: 6 }); }, function (e) { PH.toast(e.message); });
        });
        p.appendChild(U.el('small', 'ad-hint', 'It appears in the middle; drag it to where it grows (its foot is the bottom of the plant).'));
        function add(pl) {
          map().plants = map().plants || [];
          map().plants.push(pl);
          build();
          E.plantPanel(live.plants.filter(function (n) { return n.def === pl; })[0]);
        }
      };
      E.plantPanel = function (o) {
        var ui = PH.Admin.ui, x = o.def, p = openPanel((PLANTS[x.plant] || {}).label || 'Plant');
        sel = o; o.el.classList.add('sel');
        var size = U.el('input'); size.type = 'range'; size.min = 1; size.max = 30; size.step = 0.5; size.value = x.size || (PLANTS[x.plant] || {}).size || 5;
        size.oninput = function () { x.size = +size.value; o.el.style.width = x.size + '%'; };
        p.appendChild(ui.field('Size', size));
        var g = ui.select(GROWS, x.grow || 'once'); g.onchange = function () { x.grow = g.value; rebuildKeep(o, 'plant'); E.plantPanel(sel); };
        p.appendChild(ui.field('Growing', g));
        var secs = ui.num(x.seconds || (x.grow === 'loop' ? 40 : 14), 2); secs.onchange = function () { x.seconds = +secs.value || undefined; rebuildKeep(o, 'plant'); E.plantPanel(sel); };
        p.appendChild(ui.field('Seconds to grow (and to fade, again)', secs));
        var sw = ui.check(x.sway !== false, 'Sways in the breeze'); sw.input.onchange = function () { x.sway = sw.input.checked; rebuildKeep(o, 'plant'); E.plantPanel(sel); };
        p.appendChild(sw);
        p.appendChild(ui.row(
          ui.btn('▶ Grow again', 'small ghost', function () { rebuildKeep(o, 'plant'); E.plantPanel(sel); }),
          ui.btn('Delete', 'small ghost danger', function () { var arr = map().plants; arr.splice(arr.indexOf(x), 1); closePanel(); build(); })));
      };

      // ── dragging things around (and tapping them to change them) ──
      function pct(e) {
        var r = stage.getBoundingClientRect();
        return [r1((e.clientX - r.left) / r.width * 100), r1((e.clientY - r.top) / r.height * 100)];
      }
      E.draggable = function (o, kind) {
        o.el.addEventListener('pointerdown', function (e) {
          if (e.button) return;
          e.preventDefault(); e.stopPropagation();
          var ev0 = e, start = pct(e), moved = false, d = o.def;
          var orig = kind === 'actor' ? clone(d.path || []) : [d.x, d.y];
          try { o.el.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
          function move(ev) {
            var q = pct(ev), dx = q[0] - start[0], dy = q[1] - start[1];
            if (!moved && Math.abs(dx) + Math.abs(dy) < 0.8) return;
            moved = true;
            if (kind === 'actor') {
              d.path = orig.map(function (p) { return [r1(p[0] + dx), r1(p[1] + dy)]; });
              if (d.path.length) o.el.style.transform = 'translate(' + (d.path[0][0] / 100 * S.w) + 'px,' + (d.path[0][1] / 100 * S.h) + 'px)';
              drawPaths();
            } else {
              d.x = r1(clamp(orig[0] + dx, -5, 105)); d.y = r1(clamp(orig[1] + dy, -5, 105));
              o.el.style.left = d.x + '%'; o.el.style.top = d.y + '%';
              if (o.glow) { o.glow.style.left = d.x + '%'; o.glow.style.top = d.y + '%'; }
            }
          }
          function up() {
            o.el.removeEventListener('pointermove', move);
            o.el.removeEventListener('pointerup', up);
            o.el.removeEventListener('pointercancel', up);
            if (moved) { if (kind === 'actor') build(); if (drawing) drawBar(); }
            else if (drawing) addPoint(pct(ev0));
            else (kind === 'actor' ? E.actorPanel : kind === 'plant' ? E.plantPanel : E.devicePanel)(o);
          }
          o.el.addEventListener('pointermove', move);
          o.el.addEventListener('pointerup', up);
          o.el.addEventListener('pointercancel', up);
        });
      };

      // ── paths: drawn over the map while editing, with a dot per point to drag ──
      var SVGNS = 'http://www.w3.org/2000/svg';
      function drawPaths() {
        var L = live.layers.edit;
        if (!L) return;
        L.textContent = '';
        var svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
        L.appendChild(svg);
        (map().actors || []).forEach(function (a) {
          var on = drawing === a || (sel && sel.def === a);
          if (!a.path || !a.path.length) return;
          var pl = document.createElementNS(SVGNS, 'polyline');
          var P = a.path.slice();
          if ((a.mode || (SPRITES[a.sprite] || {}).mode) === 'circle' && P.length > 2) P = P.concat([P[0]]);
          pl.setAttribute('points', P.map(function (p) { return p.join(','); }).join(' '));
          pl.setAttribute('class', 'fp-path' + (on ? ' on' : ''));
          svg.appendChild(pl);
          if (!on) return;
          a.path.forEach(function (p, i) {
            var h = U.el('i', 'fp-handle' + (i === 0 ? ' first' : ''));
            h.style.left = p[0] + '%'; h.style.top = p[1] + '%';
            h.title = i === 0 ? 'Start' : 'Point ' + (i + 1);
            h.addEventListener('pointerdown', function (e) {
              if (e.button) return;
              e.preventDefault(); e.stopPropagation();
              try { h.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
              function mv(ev) { var q = pct(ev); a.path[i] = q; h.style.left = q[0] + '%'; h.style.top = q[1] + '%'; pl.setAttribute('points', a.path.map(function (pp) { return pp.join(','); }).join(' ')); if (i === 0 && sel) sel.el.style.transform = 'translate(' + (q[0] / 100 * S.w) + 'px,' + (q[1] / 100 * S.h) + 'px)'; }
              function upH() { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', upH); drawPaths(); }
              h.addEventListener('pointermove', mv); h.addEventListener('pointerup', upH);
            });
            // double-tap a dot to take it out
            h.addEventListener('dblclick', function (e) { e.stopPropagation(); if (a.path.length > 1) { a.path.splice(i, 1); drawPaths(); } });
            L.appendChild(h);
          });
        });
        L.classList.toggle('drawing', !!drawing);
      }
      function addPoint(q) {
        drawing.path.push(q); drawPaths(); drawBar();
        if (drawing.path.length === 1) { build(); if (drawing) drawBar(); }
      }
      stage.addEventListener('pointerdown', function (e) {
        if (!editing) return;
        if (drawing) {
          // a click (left button or a tap, without dragging) adds a point; a drag adds nothing
          if (e.button) return;
          e.preventDefault();
          var sx = e.clientX, sy = e.clientY, at0 = pct(e), far = false;
          var mv = function (ev) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 8) far = true; };
          var up = function () {
            window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
            if (!far && drawing) addPoint(at0);
          };
          var cancel = function () { far = true; up(); };
          window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
          return;
        }
        if (e.target === stage || e.target.classList.contains('fp-layer') || e.target.classList.contains('fp-day') || e.target.classList.contains('fp-night')) { closePanel(); drawPaths(); }
      });

      // ── go ──
      build();
      if (window.ResizeObserver) { ro = new ResizeObserver(function () { fit(); }); ro.observe(wrap); }
      timer = ctx.every(refresh, 30000);

      return {
        update: function () { if (!editing || !drawing) refresh(); },
        destroy: function () {
          if (ro) ro.disconnect();
          if (full) full.remove();
          live.actors.forEach(stopActor);
          if (panel) panel.remove();
        }
      };
    }
  });
  // shared with life.js (characters and plants on the House Map)
  PH.FLOORPLAN = { SPRITES: SPRITES, PLANTS: PLANTS, DEVICES: DEVICES, sky: sky, keyframes: keyframes, pointAt: pointAt,
    makeActor: makeActor, startActor: startActor, stopActor: stopActor, runActor: runActor, REST: REST,
    spriteEl: spriteEl, plantEl: plantEl, MOTIONS: MOTIONS, MODES: MODES, WHENS: WHENS, GROWS: GROWS, ON: ON, BASE: BASE };
})();

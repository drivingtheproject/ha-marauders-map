/* Marauder's Map: The First Floor.
 * Same art and effects as the picture-elements card, driven straight from HA states.
 * Config (all optional):
 *   assets:     '../marauder/'      folder with floorplan.jpg and the SVG overlays
 *   thresholds: { hot: 25, cold: 18, humid: 65 }
 *   rooms:      { <room>: { lights: [ids], motion: id, temperature: id, humidity: id, smoke: id } }
 *   geometry:   { <room>: {...} }   override positions below (percent of the 1448x1086 image)
 */
(function () {
  'use strict';
  var U = MM.util;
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
  MM.MAP_ROOMS = ROOMS;

  var STARS = [[4.83, 8.29], [95.3, 7.37], [7.6, 30.39], [93.23, 27.62], [4.14, 88.4],
               [96.34, 91.16], [20.72, 93.92], [79.42, 94.84], [86.33, 18.42], [15.88, 16.57]];

  function merge(base, over) {
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = Object.assign({}, base[k], over && over[k]); });
    if (over) Object.keys(over).forEach(function (k) { if (!out[k]) out[k] = Object.assign({}, over[k]); });
    return out;
  }

  MM.register('marauders-map', {
    card: false,
    create: function (el, cfg, ctx) {
      var base = cfg.assets || '../marauder/';
      var th = Object.assign({ hot: 25, cold: 18, humid: 65 }, cfg.thresholds);
      var rooms = merge(ROOMS, cfg.rooms);
      var geo = merge(GEOMETRY, cfg.geometry);
      var seq = 0;

      var map = U.el('div', 'mmap');
      el.appendChild(map);

      function A(f) { return base + f; }
      function img(src, x, y, w, cls) {
        var i = U.el('img', 'mmap-el' + (cls ? ' ' + cls : ''));
        i.alt = '';
        i.draggable = false;
        if (src) i.src = A(src); else i.style.display = 'none';
        i.style.left = x + '%'; i.style.top = y + '%'; i.style.width = w + '%';
        map.appendChild(i);
        return i;
      }
      function full(src, cls) {
        var i = U.el('img', 'mmap-full' + (cls ? ' ' + cls : ''));
        i.alt = ''; i.draggable = false;
        if (src) i.src = A(src);
        map.appendChild(i);
        return i;
      }
      // set an image's file, or hide it with null. Only touches the DOM when it changes.
      function set(i, src) {
        if (i._src === src) return;
        i._src = src;
        if (src) { i.src = A(src); i.style.display = ''; } else { i.style.display = 'none'; i.removeAttribute('src'); }
      }

      // fit the 4:3 map inside whatever box the layout gives it
      function fit() {
        var w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        var mw = Math.min(w, h * W / H), mh = mw * H / W;
        map.style.width = mw + 'px'; map.style.height = mh + 'px';
        map.style.fontSize = Math.max(12, mw * 0.0135) + 'px';
      }
      if (window.ResizeObserver) new ResizeObserver(fit).observe(el);
      window.addEventListener('resize', fit);

      // ── layers, bottom to top ──
      full('floorplan.jpg', 'mmap-base');
      var night = full('floorplan-night.jpg', 'mmap-night');
      var sky = full(null, 'mmap-sky');
      sky.style.display = 'none';
      var stars = STARS.map(function (p) { return img(null, p[0], p[1], 1.5); });

      var R = {};
      Object.keys(rooms).forEach(function (k) {
        var g = geo[k]; if (!g) return;
        var r = R[k] = { cfg: rooms[k], g: g };
        var b = g.box;
        if (g.climate) {
          r.mood = img(null, b[0], b[1], b[2]);
          r.fog = img(null, b[0], b[1], b[2]);
        }
      });
      Object.keys(R).forEach(function (k) {
        var r = R[k], b = r.g.box;
        r.glows = (r.g.glows || []).map(function () { return img(null, b[0], b[1], b[2]); });
      });
      Object.keys(R).forEach(function (k) {
        var r = R[k], t = r.g.trail;
        if (!t || !r.cfg.motion) return;
        r.trail = img(null, t.at[0], t.at[1], t.width || 3.2, 'mmap-trail');
        r.trail.style.transform = 'translate(-50%,-50%) rotate(' + (t.rotate || 0) + 'deg)';
      });
      Object.keys(R).forEach(function (k) {
        var r = R[k];
        r.lamps = (r.cfg.lights || []).map(function (id, i) {
          var p = r.g.lamps[i] || r.g.lamps[0];
          var l = img('lamp-unknown.svg', p[0], p[1], 3.6, 'mmap-tap');
          l.onclick = function () {
            var st = ctx.state(id);
            if (!st) { ctx.toast(id + ' is not in Home Assistant yet'); return; }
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
      var owl = full(null, 'mmap-owl');
      owl.style.display = 'none';

      function label(x, y) {
        var s = U.el('span', 'mmap-label', '—');
        s.style.left = x + '%'; s.style.top = y + '%';
        map.appendChild(s);
        return s;
      }

      // ── state → picture ──
      function isNight() { var s = ctx.state('sun.sun'); return !!s && s.state === 'below_horizon'; }
      function skyBucket() {
        var s = ctx.state('sun.sun');
        if (!s) return null;
        var az = parseFloat(s.attributes.azimuth); if (isNaN(az)) az = 180;
        var day = s.state === 'above_horizon';
        var p = day ? (az - 60) / 240 : (((az - 300) % 360) + 360) % 360 / 120;
        var n = Math.max(0, Math.min(8, Math.round(p * 8)));
        return (day ? 'day_' : 'night_') + n;
      }

      function updateSky() {
        var n = isNight();
        map.classList.toggle('is-night', n);
        var b = skyBucket();
        set(sky, b ? 'sky-' + b + '.svg' : null);
        stars.forEach(function (s, i) { set(s, n ? 'star' + (i % 3 + 1) + '.svg?' + i : null); });
        set(owl, n ? 'owl.svg' : null);
      }

      function on(id) { var s = ctx.state(id); return !!s && s.state === 'on'; }

      function updateRoom(k, first) {
        var r = R[k], c = r.cfg;
        if (r.mood) {
          var t = U.num(ctx.state(c.temperature)), h = U.num(ctx.state(c.humidity));
          set(r.mood, t == null ? null : t > th.hot ? 'heat-' + k + '.svg' : t < th.cold ? 'frost-' + k + '.svg' : null);
          set(r.fog, h != null && h > th.humid ? 'fog-' + k + '.svg' : null);
        }
        (c.lights || []).forEach(function (id, i) {
          var st = ctx.state(id), lit = on(id);
          if (r.glows[i]) set(r.glows[i], lit ? r.g.glows[i] : null);
          set(r.lamps[i], U.missing(st) ? 'lamp-unknown.svg' : lit ? 'lamp-on.svg' : 'lamp-off.svg');
          r.lamps[i].title = U.name(st, id);
        });
        if (r.trail) {
          var m = on(c.motion), kind = r.g.trail.kind;
          // a fresh ?n each time restarts the animation (same URL = same clock in the browser)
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

      // which room cares about which entity
      var watch = { 'sun.sun': ['_sky'] };
      Object.keys(R).forEach(function (k) {
        var c = R[k].cfg;
        [c.motion, c.temperature, c.humidity, c.smoke].concat(c.lights || []).forEach(function (id) {
          if (!id) return;
          (watch[id] = watch[id] || []).push(k);
        });
      });

      function all() { updateSky(); Object.keys(R).forEach(function (k) { updateRoom(k, true); }); }
      all();
      // the sun moves even when nothing else changes
      setInterval(updateSky, 60000);

      return {
        update: function (changed) {
          var todo = {};
          changed.forEach(function (id) { (watch[id] || []).forEach(function (k) { todo[k] = 1; }); });
          Object.keys(todo).forEach(function (k) { if (k === '_sky') updateSky(); else updateRoom(k); });
        },
        onShow: fit
      };
    }
  });
})();

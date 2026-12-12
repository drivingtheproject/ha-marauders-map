/* Demo mode (?mock): a pretend Home Assistant with the same interface as MM.Connection.
 * Lights toggle when tapped, footprints wander between rooms, to-do lists and points work,
 * and a small panel (bottom left) switches day/night and the weather inside. */
(function () {
  'use strict';
  var U = MM.util;

  function S(id, state, attrs) { return { entity_id: id, state: String(state), attributes: attrs || {}, last_changed: new Date().toISOString() }; }

  function MockConnection(config) {
    this.states = {};
    this.status = 'connecting';
    this.url = location.origin;
    this._stateL = []; this._statusL = []; this._todoSubs = {};
    this.todos = {};
    this.night = null;          // null = follow the real clock
    this.config = config;
    this._dataSubs = {};
    this._seed();
  }

  // the map's rooms, with any overrides from config.js
  MM.mockRooms = function (config) {
    var rooms = {}, base = MM.MAP_ROOMS || {}, over = {};
    (config.pages || []).forEach(function (p) { p.modules.forEach(function (m) { if (m.type === 'marauders-map' && m.rooms) over = m.rooms; }); });
    Object.keys(base).concat(Object.keys(over)).forEach(function (k) { rooms[k] = Object.assign({}, base[k], over[k]); });
    return rooms;
  };
  MM.MockConnection = MockConnection;

  MockConnection.prototype = {
    _seed: function () {
      var self = this, st = this.states;
      function put(s) { st[s.entity_id] = s; }
      var rooms = MM.mockRooms(this.config);
      var climate = { guest_bedroom: [21.4, 48], kid_bedroom: [22.1, 52], master_bedroom: [20.6, 45],
                      guest_bathroom: [23.2, 71], master_bathroom: [26.4, 74], hallway: [16.8, 50] };
      Object.keys(rooms).forEach(function (k) {
        var r = rooms[k], c = climate[k] || [21, 50];
        (r.lights || []).forEach(function (id, i) { put(S(id, (k === 'kid_bedroom' || k === 'puja_room') && i === 0 ? 'on' : 'off', { friendly_name: k.replace(/_/g, ' ') + ' light' })); });
        if (r.motion) put(S(r.motion, 'off', { device_class: 'motion' }));
        if (r.smoke) put(S(r.smoke, 'off', { device_class: 'smoke' }));
        if (r.temperature) put(S(r.temperature, c[0], { unit_of_measurement: '°C', device_class: 'temperature' }));
        if (r.humidity) put(S(r.humidity, c[1], { unit_of_measurement: '%', device_class: 'humidity' }));
      });
      [['alex', 'Alex', 'home', 42], ['sam', 'Sam', 'not_home', 18], ['riya', 'Riya', 'home', 65], ['kabir', 'Kabir', 'School', 9]].forEach(function (p) {
        put(S('person.' + p[0], p[2], { friendly_name: p[1] }));
      });
      [['light.living_room', 'on'], ['light.kitchen', 'off'], ['light.dining', 'off'], ['switch.porch_light', 'off'],
       ['binary_sensor.living_room_motion', 'off'], ['binary_sensor.kitchen_motion', 'off']].forEach(function (e) { put(S(e[0], e[1], { friendly_name: e[0].split('.')[1].replace(/_/g, ' ') })); });
      put(S('sensor.living_room_temperature', 22.4, { unit_of_measurement: '°C' }));
      put(S('sensor.living_room_humidity', 47, { unit_of_measurement: '%' }));
      put(S('sensor.kitchen_temperature', 25.9, { unit_of_measurement: '°C' }));
      put(S('sensor.kitchen_humidity', 68, { unit_of_measurement: '%' }));
      [['family', 'Family (Google)'], ['school', 'School'], ['alex', 'Alex (Google)'], ['sam', 'Sam (Google)']].forEach(function (c) {
        put(S('calendar.' + c[0], 'off', { friendly_name: c[1] }));
      });
      var uid = 0;
      function items(arr, doneIdx) { return arr.map(function (s, i) { return { uid: 'u' + (++uid), summary: s, status: (doneIdx || []).indexOf(i) >= 0 ? 'completed' : 'needs_action' }; }); }
      var d2 = new Date(); d2.setDate(d2.getDate() + 2);
      self.todos = {
        'todo.shopping_list': items(['Milk', 'Bread', 'Paneer', 'Bananas', 'Coriander', 'Washing-up liquid', 'Rice', 'Eggs', 'Butter', 'Apples'], [6, 7, 8, 9]),
        'todo.tasks': items(['Book the boiler service', 'Return library books', 'Renew car insurance', 'Fix the garden gate'], [3])
      };
      self.todos['todo.tasks'][0].due = d2.toISOString().slice(0, 10);
      Object.keys(self.todos).forEach(function (id) { put(S(id, self._open(id), { friendly_name: id })); });
      self._sun(true);
    },

    // saved demo data, or a demo family on first visit (?mock&reset starts over)
    _data: function (key) {
      if (/[?&]reset/.test(location.search)) localStorage.removeItem('mm.mock.' + key);
      var v = localStorage.getItem('mm.mock.' + key);
      if (v) return JSON.parse(v);
      var demo = MM.demoData();
      return key === 'marauder_app_config' ? demo.config : demo.activity;
    },
    _browse: function (id) {
      if (/holidays$/.test(id)) return { children: [0, 1, 2, 3].map(function (i) { return { media_content_id: 'demo/holidays/' + i, media_class: 'image', title: ['Beach day', 'Mountain picnic', 'Lantern festival', 'Snowman'][i] + '.jpg' }; }) };
      return { children: [{ media_content_id: id + 'holidays', media_class: 'directory', can_expand: true, title: 'Holidays' }]
        .concat([0, 1, 2].map(function (i) { return { media_content_id: 'demo/home/' + i, media_class: 'image', title: ['Birthday cake', 'Garden', 'First day of school'][i] + '.jpg' }; })) };
    },

    _open: function (id) { return this.todos[id].filter(function (i) { return i.status !== 'completed'; }).length; },

    // sun position: real time of day unless the panel forces day or night
    _sun: function (quiet) {
      var now = new Date(), h = now.getHours() + now.getMinutes() / 60;
      var day = this.night == null ? (h >= 6.5 && h < 18.5) : !this.night;
      var az;
      if (this.night == null) {
        az = day ? 60 + (h - 6.5) / 12 * 240 : (300 + ((h - 18.5 + 24) % 24) / 12 * 120) % 360;
      } else az = this._az != null ? this._az : (day ? 180 : 0);
      var rise = new Date(now), set = new Date(now);
      rise.setHours(6, 30, 0, 0); if (rise < now) rise.setDate(rise.getDate() + 1);
      set.setHours(18, 30, 0, 0); if (set < now) set.setDate(set.getDate() + 1);
      this.states['sun.sun'] = S('sun.sun', day ? 'above_horizon' : 'below_horizon',
        { azimuth: az, next_rising: rise.toISOString(), next_setting: set.toISOString() });
      if (!quiet) this._emit(['sun.sun']);
    },

    onStates: function (fn) { this._stateL.push(fn); },
    onStatus: function (fn) { this._statusL.push(fn); fn(this.status); },
    _emit: function (ch) { var self = this; this._stateL.forEach(function (fn) { fn(ch, self.states); }); },
    set: function (id, state, attrs) {
      var cur = this.states[id] || S(id, state);
      this.states[id] = S(id, state, Object.assign({}, cur.attributes, attrs));
      this._emit([id]);
    },

    connect: function () {
      var self = this;
      setTimeout(function () {
        self.status = 'connected';
        self._statusL.forEach(function (fn) { fn('connected'); });
        self._emit(Object.keys(self.states));
        Object.keys(self._todoSubs).forEach(function (id) { self._pushTodo(id); });
      }, 300);
      // footprints wander: someone walks into a room, then leaves a while later
      var motions = Object.keys(self.states).filter(function (id) { return /motion/.test(id); });
      setInterval(function () {
        var id = motions[Math.floor(Math.random() * motions.length)];
        if (!id || self.states[id].state === 'on') return;
        self.set(id, 'on');
        setTimeout(function () { self.set(id, 'off'); }, 6000 + Math.random() * 6000);
      }, 5000);
      setInterval(function () { self._sun(); }, 60000);
    },

    _pushTodo: function (id) {
      var self = this, items = JSON.parse(JSON.stringify(this.todos[id]));
      (this._todoSubs[id] || []).forEach(function (cb) { cb({ items: items }); });
      if (this.states[id] && this.states[id].state !== String(this._open(id))) this.set(id, this._open(id));
    },

    subscribe: function (msg, onEvent, onError) {
      var self = this;
      if (/^frontend\/subscribe_(system|user)_data$/.test(msg.type)) {
        (self._dataSubs[msg.key] = self._dataSubs[msg.key] || []).push(onEvent);
        setTimeout(function () { onEvent({ value: self._data(msg.key) }); }, 50);
        return;
      }
      if (msg.type === 'todo/item/subscribe') {
        var id = msg.entity_id;
        if (!self.todos[id]) { setTimeout(function () { onError && onError(new Error('Entity not found')); }, 0); return; }
        (self._todoSubs[id] = self._todoSubs[id] || []).push(onEvent);
        if (self.status === 'connected') setTimeout(function () { self._pushTodo(id); }, 0);
        return { close: function () { var a = self._todoSubs[id]; a.splice(a.indexOf(onEvent), 1); } };
      }
    },

    send: function (msg) {
      var self = this;
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (msg.type === 'todo/item/list') {
            if (!self.todos[msg.entity_id]) return reject(new Error('Entity not found'));
            return resolve({ items: JSON.parse(JSON.stringify(self.todos[msg.entity_id])) });
          }
          if (msg.type === 'auth/current_user') return resolve({ name: 'Demo', is_admin: true });
          if (/^frontend\/set_(system|user)_data$/.test(msg.type)) {
            try { localStorage.setItem('mm.mock.' + msg.key, JSON.stringify(msg.value)); } catch (e) { console.warn('demo storage full', e); }
            (self._dataSubs[msg.key] || []).forEach(function (cb) { cb({ value: msg.value }); });
            return resolve(null);
          }
          if (msg.type === 'media_source/browse_media') return resolve(self._browse(msg.media_content_id));
          if (msg.type === 'media_source/resolve_media') return resolve({ url: MM.demoPhoto(msg.media_content_id), mime_type: 'image/jpeg' });
          if (msg.type === 'input_number/create') {
            var id = U.slug(msg.name);
            self.set('input_number.' + id, 0, { min: 0, max: msg.max, friendly_name: msg.name });
            return resolve({ id: id });
          }
          if (msg.type === 'call_service') return self.callService(msg.domain, msg.service, msg.service_data, msg.target).then(resolve, reject);
          resolve(null);
        }, 120);
      });
    },

    callService: function (domain, service, data, target) {
      var self = this, id = target && target.entity_id;
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          var st = self.states[id];
          if (domain === 'homeassistant' && service === 'toggle') {
            if (!st) return reject(new Error('Entity not found'));
            self.set(id, st.state === 'on' ? 'off' : 'on');
          } else if (domain === 'calendar' && service === 'create_event') {
            self._events = self._events || self._makeEvents();
            var ev = { cal: id, summary: data.summary, location: data.location };
            if (data.start_date) { ev.start = { date: data.start_date }; ev.end = { date: data.end_date }; }
            else { ev.start = { dateTime: new Date(data.start_date_time.replace(' ', 'T')).toISOString() }; ev.end = { dateTime: new Date(data.end_date_time.replace(' ', 'T')).toISOString() }; }
            self._events.push(ev);
          } else if (domain === 'input_number' && service === 'set_value') {
            self.set(id, data.value);
          } else if (domain === 'todo') {
            var list = self.todos[id];
            if (!list) return reject(new Error('Entity not found'));
            if (service === 'add_item') list.unshift({ uid: 'n' + Date.now(), summary: data.item, status: 'needs_action', description: data.description });
            if (service === 'update_item') list.forEach(function (i) { if (i.uid === data.item || i.summary === data.item) i.status = data.status; });
            if (service === 'remove_completed_items') self.todos[id] = list.filter(function (i) { return i.status !== 'completed'; });
            self._pushTodo(id);
          }
          resolve({});
        }, 150);
      });
    },

    // calendar events spread over a few weeks; "+ Event" adds to them
    _events: null,
    _makeEvents: function () {
      var ev = [];
      function at(off, h, m, len, title, cal, where) {
        var d = new Date(); d.setDate(d.getDate() + off); d.setHours(h, m || 0, 0, 0);
        ev.push({ cal: cal, summary: title, location: where, start: { dateTime: d.toISOString() }, end: { dateTime: new Date(+d + (len || 60) * 60000).toISOString() } });
      }
      function allDay(off, title, cal, days) {
        var d = new Date(); d.setDate(d.getDate() + off); var e = new Date(d); e.setDate(e.getDate() + (days || 1));
        ev.push({ cal: cal, summary: title, start: { date: MM.data.dayKey(d) }, end: { date: MM.data.dayKey(e) } });
      }
      for (var w = -14; w < 35; w += 7) {
        at(w + 1, 17, 30, 45, 'Riya: swimming', 'calendar.family', 'Leisure centre');
        at(w + 3, 16, 0, 60, 'Kabir: football', 'calendar.family', 'Park');
        at(w + 5, 19, 0, 120, 'Family film night', 'calendar.family');
        at(w + 2, 8, 30, 30, 'Sam: gym', 'calendar.sam');
      }
      at(0, 9, 0, 30, 'Alex: standup call', 'calendar.alex');
      at(0, 12, 30, 60, 'Lunch with Priya', 'calendar.alex', 'Café Rouge');
      at(0, 15, 40, 30, 'Riya: dentist', 'calendar.family');
      at(0, 18, 0, 90, 'Diwali prep', 'calendar.family');
      at(1, 10, 0, 120, 'Farmers market', 'calendar.family');
      at(2, 18, 0, 90, 'Parents evening', 'calendar.school');
      at(4, 7, 45, 60, 'Sam: flight to Delhi', 'calendar.sam');
      allDay(1, 'Non-uniform day', 'calendar.school');
      allDay(6, 'School trip: Science museum', 'calendar.school');
      allDay(9, 'Grandma visiting', 'calendar.family', 4);
      allDay(18, 'Half term', 'calendar.school', 5);
      return ev;
    },
    fetchJSON: function (path) {
      var m = /^\/api\/calendars\/([^?]+)\?start=([^&]+)&end=(.+)$/.exec(path);
      if (!m) return Promise.reject(new Error('not mocked: ' + path));
      this._events = this._events || this._makeEvents();
      var id = m[1], s = new Date(decodeURIComponent(m[2])), e = new Date(decodeURIComponent(m[3]));
      function d(x) { return x.dateTime ? new Date(x.dateTime) : new Date(x.date + 'T00:00'); }
      var out = this._events.filter(function (x) { return x.cal === id && d(x.end) > s && d(x.start) < e; });
      return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(out))); }, 150); });
    },

    resolveUrl: function (p) { return p; }
  };

  // ── demo family, tasks and a second floor ──
  MM.demoData = function () {
    var D = MM.data, today = D.dayKey();
    var cfg = MM.seedConfig({});
    var ids = { alex: 'm_alex', sam: 'm_sam', riya: 'm_riya', kabir: 'm_kabir' };
    cfg.house.name = 'The Burrow on Elm Street';
    cfg.members = [
      { id: ids.alex, name: 'Alex', role: 'admin', person: 'person.alex', pin: D.hashPin('1234'), color: '#8d2a24', calendars: ['calendar.alex'] },
      { id: ids.sam, name: 'Sam', role: 'parent', person: 'person.sam', pin: D.hashPin('1234'), color: '#1f4a7a', calendars: ['calendar.sam'] },
      { id: ids.riya, name: 'Riya', role: 'kid', person: 'person.riya', color: '#2f6b2a', emoji: '🦄' },
      { id: ids.kabir, name: 'Kabir', role: 'kid', person: 'person.kabir', color: '#8a5a12', emoji: '🦖' }
    ];
    function t(id, title, icon, pts, who, part, extra) { return Object.assign({ id: id, title: title, icon: icon, points: pts, assignees: who, part: part, repeat: { type: 'daily' } }, extra); }
    cfg.tasks = [
      t('t1', 'Make your bed', '🛏', 2, [ids.riya, ids.kabir], 'morning'),
      t('t2', 'Brush teeth', '🪥', 1, [ids.riya, ids.kabir], 'morning'),
      t('t3', 'Homework', '📚', 5, [ids.riya], 'afternoon', { repeat: { type: 'weekly', days: [1, 2, 3, 4, 5] } }),
      t('t4', 'Feed the fish', '🐠', 2, [ids.kabir], 'any'),
      t('t5', 'Set the table', '🍽', 3, [ids.riya, ids.kabir], 'evening'),
      t('t6', 'Tidy your room', '🧸', 5, [ids.riya, ids.kabir], 'evening', { approval: true }),
      t('t7', 'Read for 20 minutes', '📖', 3, [ids.kabir], 'evening'),
      t('t8', 'Help wash the car', '🚗', 10, [ids.riya], 'any', { repeat: { type: 'once', date: today }, approval: true })
    ];
    cfg.floors.push({ id: 'ground', name: 'Ground Floor', image: MM.demoPlan(), width: 1200, height: 900, rooms: [
      { id: 'living', name: 'Living Room', rect: [6, 8, 50, 46], lights: ['light.living_room'], motion: 'binary_sensor.living_room_motion', temperature: 'sensor.living_room_temperature', humidity: 'sensor.living_room_humidity' },
      { id: 'kitchen', name: 'Kitchen', rect: [56, 8, 38, 46], lights: ['light.kitchen'], motion: 'binary_sensor.kitchen_motion', temperature: 'sensor.kitchen_temperature', humidity: 'sensor.kitchen_humidity' },
      { id: 'dining', name: 'Dining', rect: [6, 54, 50, 38], lights: ['light.dining'] },
      { id: 'entry', name: 'Entry', rect: [56, 54, 38, 38], lights: ['switch.porch_light'] }
    ] });
    cfg.settings.photoSource = 'demo/';
    cfg.settings.familyCalendar = 'calendar.family';
    var act = D.emptyActivity();
    act.points[ids.riya] = 34; act.points[ids.kabir] = 12; act.points[ids.alex] = 0;
    D.setStatus(act, today, 't1', ids.riya, { state: 'done', at: Date.now(), pts: 2 });
    D.setStatus(act, today, 't2', ids.riya, { state: 'done', at: Date.now(), pts: 1 });
    D.setStatus(act, today, 't2', ids.kabir, { state: 'done', at: Date.now(), pts: 1 });
    for (var i = 1; i <= 4; i++) {          // a streak for Riya
      var d = new Date(); d.setDate(d.getDate() - i); var k = D.dayKey(d);
      D.tasksFor(cfg, act, ids.riya, k).forEach(function (tk) { D.setStatus(act, k, tk.id, ids.riya, { state: 'done', at: +d, pts: tk.points }); });
    }
    act.requests.push({ id: 'r1', member: ids.kabir, reward: cfg.rewards[0].id, name: cfg.rewards[0].name, cost: cfg.rewards[0].cost, at: Date.now() });
    D.addLog(act, { who: 'Riya', what: 'finished “Make your bed” +2' });
    D.addLog(act, { who: 'Kabir', what: 'asked for “' + cfg.rewards[0].name + '”' });
    return { config: cfg, activity: act };
  };

  // an ink plan for the demo ground floor
  MM.demoPlan = function () {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#efe0bd"/>' +
      '<g fill="none" stroke="#2a1709" stroke-width="10"><rect x="72" y="72" width="1056" height="756"/><path d="M672 72V420M72 486H1128M672 486V828"/></g>' +
      '<g fill="none" stroke="#2a1709" stroke-width="3" opacity=".7"><rect x="140" y="140" width="220" height="90" rx="12"/><rect x="420" y="300" width="160" height="90"/>' +
      '<rect x="760" y="110" width="320" height="60"/><circle cx="900" cy="320" r="50"/><rect x="200" y="590" width="300" height="140" rx="20"/><path d="M800 700h200v80"/></g>' +
      '<g fill="#2a1709" opacity=".35"><path d="M600 828a70 70 0 0 1 70-70v70z"/><path d="M672 420a66 66 0 0 1 66 66h-66z"/></g></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  };

  // made-up photos for the demo album
  MM.demoPhoto = function (id) {
    var n = (id.charCodeAt(id.length - 1) || 0) + id.length;
    var hues = [[200, 40], [30, 200], [280, 330], [120, 60], [10, 50], [180, 260], [340, 20]];
    var h = hues[n % hues.length];
    var c = document.createElement('canvas'); c.width = 960; c.height = 640;
    var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 960, 640);
    gr.addColorStop(0, 'hsl(' + h[0] + ',60%,55%)'); gr.addColorStop(1, 'hsl(' + h[1] + ',65%,40%)');
    g.fillStyle = gr; g.fillRect(0, 0, 960, 640);
    g.fillStyle = 'rgba(255,255,255,.25)';
    for (var i = 0; i < 9; i++) { g.beginPath(); g.arc((n * 97 + i * 131) % 960, (n * 53 + i * 89) % 640, 40 + (i * 23) % 90, 0, 7); g.fill(); }
    return c.toDataURL('image/jpeg', 0.8);
  };

  // ── the demo control panel ──
  MM.mockPanel = function (root, conn) {
    var wrap = U.el('div', 'mm-mockpanel');
    var toggle = U.el('button', 'mm-btn small', '✦ Demo');
    var body = U.el('div', 'mm-mockbody');
    wrap.appendChild(toggle); wrap.appendChild(body);
    toggle.onclick = function () { wrap.classList.toggle('open'); };
    var rooms = MM.mockRooms(conn.config);
    function each(key, fn) { Object.keys(rooms).forEach(function (k) { if (rooms[k][key]) fn(rooms[k][key], k); }); }
    function btn(label, fn) { var b = U.el('button', 'mm-btn small ghost', label); b.onclick = fn; body.appendChild(b); return b; }
    btn('Day', function () { conn.night = false; conn._az = null; conn._sun(); });
    btn('Night', function () { conn.night = true; conn._az = null; conn._sun(); });
    btn('Sun moves', function () {
      conn._az = conn.states['sun.sun'].state === 'above_horizon' ? ((conn.states['sun.sun'].attributes.azimuth - 60 + 30) % 240) + 60 : (conn.states['sun.sun'].attributes.azimuth + 15) % 360;
      if (conn.night == null) conn.night = conn.states['sun.sun'].state !== 'above_horizon';
      conn._sun();
    });
    btn('Heat wave', function () { each('temperature', function (id) { conn.set(id, (26 + Math.random() * 3).toFixed(1)); }); });
    btn('Cold snap', function () { each('temperature', function (id) { conn.set(id, (14 + Math.random() * 3).toFixed(1)); }); });
    btn('Steamy', function () { each('humidity', function (id) { conn.set(id, 70 + Math.round(Math.random() * 15)); }); });
    btn('Comfy', function () { each('temperature', function (id) { conn.set(id, (20 + Math.random() * 3).toFixed(1)); }); each('humidity', function (id) { conn.set(id, 45 + Math.round(Math.random() * 10)); }); });
    btn('All lights', function () { each('lights', function (ids) { ids.forEach(function (id) { conn.set(id, 'on'); }); }); });
    btn('Lights off', function () { each('lights', function (ids) { ids.forEach(function (id) { conn.set(id, 'off'); }); }); });
    btn('Everyone walks', function () { each('motion', function (id) { conn.set(id, 'on'); setTimeout(function () { conn.set(id, 'off'); }, 7000); }); });
    btn('Smoke!', function () { var id = conn.states['binary_sensor.smoke_sensor_158d0001d63f86'] ? 'binary_sensor.smoke_sensor_158d0001d63f86' : null; each('smoke', function (s) { id = id || s; }); if (id) { conn.set(id, 'on'); setTimeout(function () { conn.set(id, 'off'); }, 8000); } });
    root.appendChild(wrap);
  };
})();

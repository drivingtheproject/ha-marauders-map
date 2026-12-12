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
        put(S('input_number.' + p[0] + '_points', p[3], { min: 0, max: 100000, step: 1, friendly_name: p[1] + ' points' }));
      });
      put(S('calendar.family', 'off', { friendly_name: 'Family' }));
      put(S('calendar.school', 'off', { friendly_name: 'School' }));
      var uid = 0;
      function items(arr, doneIdx) { return arr.map(function (s, i) { return { uid: 'u' + (++uid), summary: s, status: (doneIdx || []).indexOf(i) >= 0 ? 'completed' : 'needs_action' }; }); }
      var d2 = new Date(); d2.setDate(d2.getDate() + 2);
      self.todos = {
        'todo.shopping_list': items(['Milk', 'Bread', 'Paneer', 'Bananas', 'Coriander', 'Washing-up liquid', 'Rice'], [6]),
        'todo.tasks': items(['Book the boiler service', 'Return library books', 'Renew car insurance', 'Fix the garden gate'], [3]),
        'todo.alex_chores': items(['Take the bins out (+3)', 'Water the plants (+2)', 'Cook dinner (+5)']),
        'todo.sam_chores': items(['Vacuum the stairs (+4)', 'Walk to the post office (+2)']),
        'todo.riya_chores': items(['Make your bed (+2)', 'Homework (+5)', 'Feed the fish (+1)', 'Tidy your desk (+3)'], [0]),
        'todo.kabir_chores': items(['Brush teeth (+1)', 'Put toys away (+2)', 'Read for 20 minutes (+3)'])
      };
      self.todos['todo.tasks'][0].due = d2.toISOString().slice(0, 10);
      Object.keys(self.todos).forEach(function (id) { put(S(id, self._open(id), { friendly_name: id })); });
      self._sun(true);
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
      if (msg.type === 'todo/item/subscribe') {
        var id = msg.entity_id;
        if (!self.todos[id]) { setTimeout(function () { onError && onError(new Error('Entity not found')); }, 0); return; }
        (self._todoSubs[id] = self._todoSubs[id] || []).push(onEvent);
        if (self.status === 'connected') setTimeout(function () { self._pushTodo(id); }, 0);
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
          } else if (domain === 'input_number' && service === 'set_value') {
            self.set(id, data.value);
          } else if (domain === 'todo') {
            var list = self.todos[id];
            if (!list) return reject(new Error('Entity not found'));
            if (service === 'add_item') list.push({ uid: 'n' + Date.now(), summary: data.item, status: 'needs_action' });
            if (service === 'update_item') list.forEach(function (i) { if (i.uid === data.item || i.summary === data.item) i.status = data.status; });
            if (service === 'remove_completed_items') self.todos[id] = list.filter(function (i) { return i.status !== 'completed'; });
            self._pushTodo(id);
          }
          resolve({});
        }, 150);
      });
    },

    fetchJSON: function (path) {
      var m = /^\/api\/calendars\/([^?]+)/.exec(path);
      if (!m) return Promise.reject(new Error('not mocked: ' + path));
      function at(dayOff, h, min) { var d = new Date(); d.setDate(d.getDate() + dayOff); d.setHours(h, min || 0, 0, 0); return { dateTime: d.toISOString() }; }
      function allDay(dayOff) { var d = new Date(); d.setDate(d.getDate() + dayOff); return { date: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }; }
      var ev = m[1] === 'calendar.family' ? [
        { summary: 'Swimming lesson', start: at(0, 17, 30), end: at(0, 18, 15), location: 'Leisure centre' },
        { summary: 'Dinner with grandparents', start: at(0, 19, 30), end: at(0, 21) },
        { summary: 'Farmers market', start: at(1, 9), end: at(1, 11) },
        { summary: 'Diwali shopping', start: at(2, 11), end: at(2, 13), location: 'High street' },
        { summary: 'Dentist: Riya', start: at(3, 15, 40), end: at(3, 16, 10) },
        { summary: 'Bin day', start: allDay(4), end: allDay(5) }
      ] : [
        { summary: 'Non-uniform day', start: allDay(1), end: allDay(2) },
        { summary: 'Parents evening', start: at(2, 18), end: at(2, 19, 30) },
        { summary: 'School trip: Science museum', start: allDay(5), end: allDay(6) }
      ];
      return new Promise(function (r) { setTimeout(function () { r(ev); }, 200); });
    },

    resolveUrl: function (p) { return p; }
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

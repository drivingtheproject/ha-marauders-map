/* Demo mode (?mock): a pretend app server (PH.MockServer: family, lists, calendar, photos,
 * Google, kept in this browser) and a pretend Home Assistant (PH.MockConnection) for the map.
 * Lights toggle when tapped, footprints wander between rooms, and a small panel (bottom left)
 * switches day/night and the weather inside. ?mock&reset starts the demo over. */
(function () {
  'use strict';
  var U = PH.util;

  function S(id, state, attrs) { return { entity_id: id, state: String(state), attributes: attrs || {}, last_changed: new Date().toISOString() }; }

  function MockConnection(config) {
    this.states = {};
    this.status = 'connecting';
    this.url = location.origin;
    this._stateL = []; this._statusL = [];
    this.night = null;          // null = follow the real clock
    this.config = config || {};
    this._seed();
  }

  // the map's rooms, with any overrides from config.js
  PH.mockRooms = function (config) {
    var rooms = {}, base = PH.MAP_ROOMS || {}, over = {};
    (config.pages || []).forEach(function (p) { p.modules.forEach(function (m) { if (m.type === 'marauders-map' && m.rooms) over = m.rooms; }); });
    Object.keys(base).concat(Object.keys(over)).forEach(function (k) { rooms[k] = Object.assign({}, base[k], over[k]); });
    return rooms;
  };
  PH.MockConnection = MockConnection;

  MockConnection.prototype = {
    _seed: function () {
      var self = this, st = this.states;
      function put(s) { st[s.entity_id] = s; }
      var rooms = PH.mockRooms(this.config);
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
      // the Ground Floor's placeholders, so the demo shows them working
      var G = PH.MAP_GROUND;
      if (G) {
        Object.keys(G.rooms).forEach(function (k) {
          var r = G.rooms[k];
          (r.lights || []).forEach(function (id, i) { put(S(id, (k === 'living' && i === 1) || k === 'dining' ? 'on' : 'off', { friendly_name: k + ' light ' + (i + 1) })); });
          if (r.motion) put(S(r.motion, 'off', { device_class: 'motion' }));
          if (r.smoke) put(S(r.smoke, 'off', { device_class: 'smoke' }));
        });
        put(S(G.doors.main_door, 'off', { device_class: 'door', friendly_name: 'Main door' }));
        put(S(G.doors.kitchen_door, 'off', { device_class: 'door', friendly_name: 'Kitchen door' }));
        put(S(G.doors.slide_door, 'on', { device_class: 'door', friendly_name: 'Terrace door' }));
        put(S(G.devices.tv, 'playing', { friendly_name: 'TV' }));
        put(S(G.devices.vacuum, 'docked', { friendly_name: 'Robot vacuum', battery_level: 100 }));
        // the Roborock integration's sensors for the robot and its dock (named like the robot)
        var vb = G.devices.vacuum.split('.')[1];
        [['sensor', 'status', 'charging'], ['sensor', 'battery', '100', { unit_of_measurement: '%', device_class: 'battery' }],
          ['sensor', 'cleaning_progress', '0', { unit_of_measurement: '%' }], ['sensor', 'cleaning_area', '0', { unit_of_measurement: 'm²' }],
          ['sensor', 'cleaning_time', '0', { unit_of_measurement: 'min' }],
          ['binary_sensor', 'clean_water_box', 'off', { device_class: 'problem' }], ['binary_sensor', 'dirty_water_box', 'off', { device_class: 'problem' }],
          ['binary_sensor', 'water_shortage', 'off', { device_class: 'problem' }], ['binary_sensor', 'mop_attached', 'on', { device_class: 'connectivity' }],
          ['binary_sensor', 'mop_drying_status', 'off', { device_class: 'running' }], ['sensor', 'mop_drying_remaining_time', '0', { unit_of_measurement: 'min' }],
          ['binary_sensor', 'charging', 'off', { device_class: 'battery_charging' }],
          ['sensor', 'dock_error', 'ok'], ['sensor', 'vacuum_error', 'none'],
          ['sensor', 'main_brush_time_left', '212', { unit_of_measurement: 'h' }], ['sensor', 'side_brush_time_left', '96', { unit_of_measurement: 'h' }],
          ['sensor', 'filter_time_left', '8', { unit_of_measurement: 'h' }], ['sensor', 'sensor_time_left', '22', { unit_of_measurement: 'h' }],
          ['button', 'resolve_dock_error', 'unknown']
        ].forEach(function (e) { put(S(e[0] + '.' + vb + '_' + e[1], e[2], Object.assign({ friendly_name: 'Robot ' + e[1].replace(/_/g, ' ') }, e[3] || {}))); });
        put(S(G.devices.heating, 'heat', { friendly_name: 'Heating', hvac_action: 'heating', current_temperature: 19.5, temperature: 21 }));
        put(S(G.devices.washer, 'on', { friendly_name: 'Washer' }));
        put(S(G.devices.dryer, 'off', { friendly_name: 'Dryer' }));
        Object.keys(G.power || {}).forEach(function (k) {
          put(S(G.power[k], k === 'washer' ? 'on' : 'off', { friendly_name: k + ' power' }));
        });
        var FS = PH.MAP_FIRST_SHUTTERS || {};
        Object.keys(FS).forEach(function (k) { put(S(FS[k], 'open', { friendly_name: k.replace(/_/g, ' ') + ' shutter', current_position: 100 })); });
        Object.keys(G.shutters).forEach(function (k) {
          put(S(G.shutters[k], 'open', { friendly_name: k.replace(/_/g, ' ') + ' shutter', current_position: 100 }));
        });
      }
      [['alex', 'Alex', 'home', 42], ['sam', 'Sam', 'not_home', 18], ['riya', 'Riya', 'home', 65], ['kabir', 'Kabir', 'School', 9]].forEach(function (p) {
        put(S('person.' + p[0], p[2], { friendly_name: p[1] }));
      });
      [['light.living_room', 'on'], ['light.kitchen', 'off'], ['light.dining', 'off'], ['switch.porch_light', 'off'],
       ['binary_sensor.living_room_motion', 'off'], ['binary_sensor.kitchen_motion', 'off']].forEach(function (e) { put(S(e[0], e[1], { friendly_name: e[0].split('.')[1].replace(/_/g, ' ') })); });
      put(S('sensor.house_power', 1240, { unit_of_measurement: 'W', friendly_name: 'House power' }));
      put(S('sensor.solar_power', 860, { unit_of_measurement: 'W', friendly_name: 'Solar power' }));
      put(S('sensor.energy_today', 7.4, { unit_of_measurement: 'kWh', friendly_name: 'Energy today' }));
      put(S('sensor.solar_energy_today', 5.2, { unit_of_measurement: 'kWh', friendly_name: 'Solar energy today' }));
      put(S('sensor.energy_cost_today', 1.86, { unit_of_measurement: '£', friendly_name: 'Energy cost today' }));
      put(S('binary_sensor.washing_machine_leak', 'off', { device_class: 'moisture', friendly_name: 'Washing machine leak' }));
      put(S('binary_sensor.front_doorbell', 'off', { friendly_name: 'Front doorbell' }));
      put(S('lock.front_door', 'unlocked', { friendly_name: 'Front door lock' }));
      put(S('camera.front_door', 'idle', { friendly_name: 'Front door camera', entity_picture: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180'><rect width='320' height='180' fill='%23384a5c'/><rect x='110' y='30' width='100' height='150' fill='%236b3e1f'/><circle cx='195' cy='110' r='5' fill='%23e0c060'/><circle cx='60' cy='95' r='18' fill='%23f1c27d'/><rect x='42' y='113' width='36' height='60' rx='10' fill='%23c0392b'/><rect x='70' y='120' width='30' height='22' fill='%23a0522d'/><text x='8' y='16' font-size='12' fill='white' font-family='monospace'>FRONT DOOR  LIVE</text></svg>" }));
      put(S('sensor.sam_travel_time', 18, { unit_of_measurement: 'min', friendly_name: 'Sam travel time home' }));
      put(S('sensor.recycling_collection', (function () { var d = new Date(); d.setDate(d.getDate() + (new Date().getHours() >= 16 ? 1 : 0)); return d.toISOString().slice(0, 10); })(), { friendly_name: 'Recycling collection' }));
      put(S('sensor.living_room_temperature', 22.4, { unit_of_measurement: '°C' }));
      put(S('sensor.living_room_humidity', 47, { unit_of_measurement: '%' }));
      put(S('sensor.kitchen_temperature', 25.9, { unit_of_measurement: '°C' }));
      put(S('sensor.kitchen_humidity', 68, { unit_of_measurement: '%' }));
      put(S('scene.lumos', 'scening', { friendly_name: 'All lights on' }));
      put(S('scene.nox', 'scening', { friendly_name: 'All lights off' }));
      put(S('script.muffliato', 'off', { friendly_name: 'Quiet the house' }));
      self._sun(true);
    },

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
      // height of the sun: highest at south, low near sunrise and sunset
      var elev = day ? 5 + 45 * Math.sin(Math.max(0, Math.min(1, (az - 60) / 240)) * Math.PI) : -20;
      this.states['sun.sun'] = S('sun.sun', day ? 'above_horizon' : 'below_horizon',
        { azimuth: az, elevation: Math.round(elev * 10) / 10, next_rising: rise.toISOString(), next_setting: set.toISOString() });
      if (!quiet) this._emit(['sun.sun']);
    },

    // the washer or dryer runs while its power switch is on
    _power: function (id) {
      var G = PH.MAP_GROUND, self = this;
      if (!G || !G.power) return;
      Object.keys(G.power).forEach(function (k) {
        if (G.power[k] === id && G.devices[k]) self.set(G.devices[k], self.states[id].state === 'on' ? 'on' : 'off');
      });
    },

    // shutters roll up and down a step at a time, and stop when told
    _cover: function (id, how) {
      var self = this, t = this._covers = this._covers || {};
      clearInterval(t[id]); delete t[id];
      var pos = +(this.states[id].attributes.current_position || 0);
      if (how === 'stop') { this.set(id, pos <= 0 ? 'closed' : 'open'); return; }
      var dir = how === 'open' ? 1 : -1;
      if (pos === (dir > 0 ? 100 : 0)) { this.set(id, dir > 0 ? 'open' : 'closed'); return; }
      this.set(id, dir > 0 ? 'opening' : 'closing');
      t[id] = setInterval(function () {
        pos = Math.max(0, Math.min(100, pos + dir * 10));
        var end = pos === 0 || pos === 100;
        self.set(id, end ? (pos ? 'open' : 'closed') : (dir > 0 ? 'opening' : 'closing'), { current_position: pos });
        if (end) { clearInterval(t[id]); delete t[id]; }
      }, 500);
    },
    // the robot's own coordinates (mm, y pointing the other way, like a Roborock): it sweeps rows while cleaning
    _vacPos: function () {
      var v = PH.MAP_GROUND && PH.MAP_GROUND.devices.vacuum, st = v && this.states[v];
      var px = [1377, 516];
      if (st && st.state === 'cleaning') {
        if (!this._vac0) this._vac0 = Date.now();
        var rows = [], y, i = 0;
        for (y = 310; y <= 540; y += 46, i++) rows.push(i % 2 ? [[1340, y], [650, y]] : [[650, y], [1340, y]]);
        var pts = [[1377, 516], [1370, 430]].concat([].concat.apply([], rows)), segs = [], total = 0;
        for (i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
        var d = ((Date.now() - this._vac0) / 1000 * 45) % total;
        for (i = 0; i < segs.length && d > segs[i]; i++) d -= segs[i];
        var a = pts[i], b = pts[i + 1] || a, f = segs[i] ? d / segs[i] : 0;
        px = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      } else this._vac0 = 0;
      return PH.mockVacuumCoords(px);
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
      // the map's rooms come from the map module, which may still be loading: wait for it, then fill them in
      var waited = 0;
      (function ready() {
        if (!PH.MAP_ROOMS && (waited += 100) < 4000) { setTimeout(ready, 100); return; }
        self._seed();
        go();
      })();
      function go() {
        self.status = 'connected';
        self._statusL.forEach(function (fn) { fn('connected'); });
        self._emit(Object.keys(self.states));
      }
      // footprints wander: someone walks into a room, then leaves a while later
      setInterval(function () {
        var motions = Object.keys(self.states).filter(function (id) { return /motion/.test(id); });
        var id = motions[Math.floor(Math.random() * motions.length)];
        if (!id || self.states[id].state === 'on') return;
        self.set(id, 'on');
        setTimeout(function () { self.set(id, 'off'); }, 6000 + Math.random() * 6000);
      }, 5000);
      setInterval(function () { self._sun(); }, 60000);
      // doors open and shut now and then; the robot goes for a clean
      var G = PH.MAP_GROUND;
      // the robot's sensors follow what it is doing: battery, progress, then the mop dries on the dock
      setInterval(function () {
        var G = PH.MAP_GROUND; if (!G) return;
        var v = G.devices.vacuum, st = self.states[v]; if (!st) return;
        var b = v.split('.')[1], k = function (d, n) { return d + '.' + b + '_' + n; }, num = function (id) { return +(self.states[id] || {}).state || 0; };
        var bat = num(k('sensor', 'battery')), cleaning = st.state === 'cleaning', home = st.state === 'docked';
        var ch = [];
        function put2(id, val) { if (self.states[id] && String(self.states[id].state) !== String(val)) { self.states[id] = S(id, String(val), self.states[id].attributes); ch.push(id); } }
        put2(k('sensor', 'status'), cleaning ? 'cleaning' : st.state === 'returning' ? 'returning_home' : st.state === 'paused' ? 'paused' : home && bat < 100 ? 'charging' : home ? 'charging_complete' : st.state);
        put2(k('binary_sensor', 'charging'), home && bat < 100 ? 'on' : 'off');
        if (cleaning) {
          if (!self._vstart) self._vstart = Date.now();
          var m = (Date.now() - self._vstart) / 60000 * 6;
          put2(k('sensor', 'battery'), Math.max(15, Math.round(100 - m * 2)));
          put2(k('sensor', 'cleaning_progress'), Math.min(99, Math.round(m * 3)));
          put2(k('sensor', 'cleaning_area'), Math.round(m * 1.6)); put2(k('sensor', 'cleaning_time'), Math.round(m));
        } else {
          if (self._vstart && home) { self._dryUntil = Date.now() + 3 * 60000; put2(k('sensor', 'cleaning_progress'), 100); }
          self._vstart = 0;
          if (home && bat < 100) put2(k('sensor', 'battery'), Math.min(100, bat + 2));
        }
        var dry = self._dryUntil && Date.now() < self._dryUntil;
        put2(k('binary_sensor', 'mop_drying_status'), dry ? 'on' : 'off');
        put2(k('sensor', 'mop_drying_remaining_time'), dry ? Math.ceil((self._dryUntil - Date.now()) / 60000) : 0);
        self.states[v] = S(v, st.state, Object.assign({}, st.attributes, { battery_level: num(k('sensor', 'battery')) }));
        if (ch.length) self._emit(ch);
      }, 2000);
      if (G) setInterval(function () {
        var ds = Object.keys(G.doors).map(function (k) { return G.doors[k]; });
        var id = ds[Math.floor(Math.random() * ds.length)];
        if (self.states[id]) self.set(id, self.states[id].state === 'on' ? 'off' : 'on');
        var v = G.devices.vacuum;
        if (self.states[v] && Math.random() < 0.3) self.set(v, self.states[v].state === 'cleaning' ? 'docked' : 'cleaning');
      }, 7000);
    },

    subscribe: function () { return { close: function () {} }; },

    // a pretend Assist pipeline for the voice assistant (core/assistant.js): it "hears" a demo question, answers about
    // and switches the demo devices, and speaks with the browser's own voice (tts_output.url = mock:<text>)
    sendBinary: function () { return true; },
    stream: function (msg, onEvent) {
      var self = this, done = false, ts = [];
      function later(ms, ev) { ts.push(setTimeout(function () { if (!done) onEvent(ev); }, ms)); }
      var id = self._mockRun = (self._mockRun || 0) + 1;
      later(60, { type: 'run-start', data: { pipeline: 'demo', language: 'en', runner_data: { stt_binary_handler_id: 1, timeout: 300 } } });
      if (msg.start_stage === 'wake_word') return { id: id, ready: Promise.resolve(), close: function () { done = true; ts.forEach(clearTimeout); } };
      var at = 120;
      if (msg.start_stage === 'stt') {
        var asks = ['What’s the temperature in the living room?', 'Turn on the kitchen light', 'Is the main door open?', 'Add bananas and milk to the shopping list', 'Show the calendar'];
        var heard = asks[(self._asks = ((self._asks || 0) + 1)) % asks.length];
        later(300, { type: 'stt-start', data: {} }); later(600, { type: 'stt-vad-start', data: {} }); later(2200, { type: 'stt-vad-end', data: {} });
        later(2500, { type: 'stt-end', data: { stt_output: { text: heard } } });
        at = 2600;
      } else if (msg.start_stage === 'intent') {
        var r = self._answer(msg.input.text);
        later(700, { type: 'intent-end', data: { intent_output: { conversation_id: 'demo', continue_conversation: false,
          response: { response_type: r.type, speech: { plain: { speech: r.say } } } } } });
        if (msg.end_stage === 'tts') later(900, { type: 'tts-end', data: { tts_output: { url: 'mock:' + r.say } } });
        at = 1000;
      } else if (msg.start_stage === 'tts') {
        later(300, { type: 'tts-end', data: { tts_output: { url: 'mock:' + msg.input.text } } }); at = 400;
      }
      later(at, { type: 'run-end', data: {} });
      return { id: id, ready: Promise.resolve(), close: function () { done = true; ts.forEach(clearTimeout); } };
    },
    _answer: function (text) {
      var self = this, t = String(text || '').toLowerCase().replace(/[?.!]/g, '');
      var ids = Object.keys(self.states);
      function name(id) { var s = self.states[id]; return String((s.attributes && s.attributes.friendly_name) || id.split('.')[1].replace(/_/g, ' ')); }
      function find(words, domains) {
        var best = null, bestN = 0;
        ids.forEach(function (id) {
          if (domains && domains.indexOf(id.split('.')[0]) < 0) return;
          var n = 0; name(id).toLowerCase().split(/\s+/).forEach(function (w) { if (w.length > 2 && words.indexOf(w) >= 0) n++; });
          if (n > bestN) { best = id; bestN = n; }
        });
        return best;
      }
      var m = t.match(/turn (on|off) (?:the )?(.+)|switch (on|off) (?:the )?(.+)/);
      if (m) {
        var on = (m[1] || m[3]) === 'on', id = find(m[2] || m[4], ['light', 'switch', 'fan', 'media_player', 'input_boolean']);
        if (!id) return { type: 'error', say: 'Sorry, I couldn’t find a device called ' + (m[2] || m[4]) + '.' };
        self.set(id, on ? 'on' : 'off');
        return { type: 'action_done', say: 'Turned ' + (on ? 'on' : 'off') + ' the ' + name(id) + '.' };
      }
      if (/temperature|how warm|how cold/.test(t)) {
        var tid = find(t, ['sensor']) || ids.filter(function (x) { return /temp/.test(x); })[0];
        if (tid) return { type: 'query_answer', say: 'The ' + name(tid) + ' is ' + self.states[tid].state + ' ' + (self.states[tid].attributes.unit_of_measurement || 'degrees') + '.' };
      }
      var q = t.match(/^is (?:the )?(.+?) (open|closed|on|off)$/);
      if (q) {
        var qid = find(q[1]);
        if (qid) {
          var st = self.states[qid].state, open = st === 'on' || st === 'open';
          var word = /door|window|garage/.test(q[1]) ? (open ? 'open' : 'closed') : (open ? 'on' : 'off');
          return { type: 'query_answer', say: (word === q[2] ? 'Yes, ' : 'No, ') + 'the ' + name(qid) + ' is ' + word + '.' };
        }
      }
      return { type: 'query_answer', say: 'In the demo I know the devices on the map. With an AI agent in Home Assistant I can answer anything.' };
    },


    send: function (msg) {
      var self = this;
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (msg.type === 'auth/current_user') return resolve({ name: 'Demo', is_admin: true });
          if (msg.type === 'fire_event') return resolve(null);
          if (msg.type === 'assist_pipeline/pipeline/list') return resolve({ preferred_pipeline: 'demo', pipelines: [{ id: 'demo', name: 'Home Assistant (demo)', language: 'en',
            stt_engine: 'stt.demo', conversation_engine: 'conversation.demo_ai', tts_engine: 'tts.demo', wake_word_entity: 'wake_word.demo', wake_word_id: 'alexa' }] });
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
            self._power(id);
          } else if ((domain === 'homeassistant' || domain === 'media_player' || domain === 'switch') && /^turn_(on|off)$/.test(service)) {
            if (!st) return reject(new Error('Entity not found'));
            self.set(id, service === 'turn_on' ? (/^media_player\./.test(id) ? 'playing' : 'on') : 'off');
            self._power(id);
          } else if (domain === 'cover' && /^(open|close|stop)_cover$/.test(service)) {
            if (!st) return reject(new Error('Entity not found'));
            self._cover(id, service.split('_')[0]);
          } else if (domain === 'roborock' && service === 'get_vacuum_current_position') {
            if (!st) return reject(new Error('Entity not found'));
            var out = {}; out[id] = self._vacPos();
            return resolve({ context: {}, response: out });
          } else if (domain === 'scene' && (id === 'scene.lumos' || id === 'scene.nox')) {
            var lit = id === 'scene.lumos', ch = [];
            Object.keys(self.states).forEach(function (k) {
              if (/^(switch|light)\./.test(k)) { self.states[k] = S(k, lit ? 'on' : 'off', self.states[k].attributes); ch.push(k); }
            });
            self._emit(ch);
          } else if (domain === 'vacuum' && st) {
            if (service === 'start') self.set(id, 'cleaning');
            else if (service === 'pause') self.set(id, 'paused');
            else if (service === 'return_to_base') { self.set(id, 'returning'); setTimeout(function () { self.set(id, 'docked'); }, 6000); }
          } else if (domain === 'button' && service === 'press' && /resolve_dock_error$/.test(id || '')) {
            self.set(id.replace(/^button\./, 'sensor.').replace(/resolve_dock_error$/, 'dock_error'), 'ok');
          } else if (domain === 'lock' && /^(lock|unlock)$/.test(service)) {
            self.set(id, service + 'ed');
          } else if (domain === 'homeassistant' && service === 'turn_off' && st) {
            self.set(id, 'off');
          } else if (domain === 'input_number' && service === 'set_value') {
            self.set(id, data.value);
          }
          resolve({});
        }, 150);
      });
    },

    resolveUrl: function (p) { return p; }
  };

  // pixels of the Ground Floor -> the demo robot's own coordinates
  PH.mockVacuumCoords = function (p) { return { x: Math.round(25500 + (p[0] - 1385) * 21), y: Math.round(25500 - (p[1] - 530) * 21) }; };

  // ── demo family, tasks and a second floor ──
  PH.demoData = function () {
    var D = PH.data, today = D.dayKey();
    var cfg = PH.seedConfig({});
    var ids = { alex: 'm_alex', sam: 'm_sam', riya: 'm_riya', kabir: 'm_kabir' };
    cfg.house.name = '';   // the theme's own name: MARAUDEROS
    cfg.members = [
      { id: ids.alex, name: 'Alex', role: 'admin', person: 'person.alex', pin: D.hashPin('1234'), color: '#8d2a24', calendars: ['g:alex'] },
      { id: ids.sam, name: 'Sam', role: 'parent', person: 'person.sam', eta: 'sensor.sam_travel_time', pin: D.hashPin('1234'), color: '#1f4a7a', calendars: ['g:sam'] },
      { id: ids.riya, name: 'Riya', nick: 'Riri', role: 'kid', person: 'person.riya', birthday: (function () { var d = new Date(); d.setDate(d.getDate() + 3); d.setFullYear(d.getFullYear() - 9); return D.dayKey(d); })(), color: '#2f6b2a', emoji: '🦄' },
      { id: ids.kabir, name: 'Kabir', role: 'kid', person: 'person.kabir', color: '#8a5a12', emoji: '🦖' }
    ];
    function t(id, title, icon, pts, who, part, extra) { return Object.assign({ id: id, title: title, icon: icon, points: pts, assignees: who, part: part, repeat: { type: 'daily' } }, extra); }
    cfg.tasks = [
      t('t1', 'Make your bed', '🛏', 2, [ids.riya, ids.kabir], 'morning'),
      t('t2', 'Brush teeth', '🪥', 1, [ids.riya, ids.kabir], 'morning'),
      t('t3', 'Homework', '📚', 5, [ids.riya], 'afternoon', { repeat: { type: 'weekly', days: [1, 2, 3, 4, 5] }, homework: true }),
      t('t4', 'Feed the fish', '🐠', 2, [ids.kabir], 'any'),
      t('t5', 'Set the table', '🍽', 3, [ids.riya, ids.kabir], 'evening'),
      t('t6', 'Tidy your room', '🧸', 5, [ids.riya, ids.kabir], 'evening', { approval: true }),
      t('t7', 'Read for 20 minutes', '📖', 3, [ids.kabir], 'evening'),
      t('t8', 'Help wash the car', '🚗', 10, [ids.riya], 'any', { repeat: { type: 'once', date: today }, approval: true })
    ];
    cfg.calendars = [
      { id: 'local', type: 'local', name: 'Family' },
      { id: 'g:alex', type: 'google', gid: 'alex', name: 'Alex (Google)', writable: true },
      { id: 'g:sam', type: 'google', gid: 'sam', name: 'Sam (Google)', writable: true },
      { id: 'g:school', type: 'google', gid: 'school', name: 'School', writable: false, color: '#5a2a7a' }
    ];
    cfg.settings.familyCalendar = 'local';
    cfg.settings.spells = [{ id: 'lumos', name: 'Lumos', icon: '💡', entity: 'scene.lumos' }, { id: 'nox', name: 'Nox', icon: '🌑', entity: 'scene.nox' },
      { id: 'muff', name: 'Muffliato', icon: '🤫', entity: 'script.muffliato' }];
    // the demo robot is calibrated, so it shows its live spot while it cleans
    (cfg.floors || []).forEach(function (f) {
      if (f.builtin === 'ground-floor') f.vacuum = { every: 2, points: [[1385, 530], [650, 300], [1340, 560]].map(function (p) {
        var r = PH.mockVacuumCoords(p); return { rx: r.x, ry: r.y, x: p[0], y: p[1] };
      }) };
    });
    var wk = new Date(); wk.setDate(wk.getDate() + 3);
    cfg.settings.bins = [
      { id: 'b1', icon: '♻️', name: 'Recycling', color: '#1f6fb0', entity: 'sensor.recycling_collection' },
      { id: 'b2', icon: '🗑', name: 'General waste', color: '#4a4a4a', weekday: wk.getDay(), every: 2, start: D.dayKey(wk) },
      { id: 'b3', icon: '🌿', name: 'Garden', color: '#2f6b2a', weekday: (wk.getDay() + 2) % 7, every: 1 }
    ];
    (cfg.pages || []).forEach(function (pg) { (pg.modules || []).forEach(function (m) {
      if (m.type === 'energy') Object.assign(m, { power: 'sensor.house_power', solar: 'sensor.solar_power', today: 'sensor.energy_today', cost: 'sensor.energy_cost_today' });
      if (m.type === 'marauders-map') m.energy = 'sensor.house_power';
    }); });
    cfg.settings.alerts = { auto: true, items: [] };
    // 3.40 wall features, all on in the demo
    cfg.settings.doorbell = { on: true, button: 'binary_sensor.front_doorbell', camera: 'camera.front_door', lock: 'lock.front_door', name: 'Front door', live: true, pin: true, say: true };
    cfg.settings.saver = { on: true, minutes: 5, source: 'all', seconds: 12, pan: true, clock: true, weather: true, dark: 'night' };
    cfg.settings.briefing = { on: true, from: '06:00', to: '10:00', when: 'wake', speak: true, stay: 3 };
    cfg.settings.messages = { popup: true, chime: true, nightQuiet: true, stay: 10 };
    cfg.settings.streaks = { on: true, celebrate: true };
    cfg.settings.binsRemind = { on: true, at: '19:00', chime: true };
    cfg.settings.energy = { power: 'sensor.house_power', solar: 'sensor.solar_power', today: 'sensor.energy_today', cost: 'sensor.energy_cost_today', solarToday: 'sensor.solar_energy_today', high: 3000 };
    cfg.settings.homeProfile = ids.sam;   // the frame rests on a parent
    // night screen, phone pings, quiet times
    cfg.settings.night = { on: true, from: '22:00', to: '06:30', look: 'clock', idleMin: 1, wakeMin: 2, dim: true, motion: ['binary_sensor.living_room_motion'] };
    cfg.settings.notify = { on: true, targets: ['mobile_app_sams_phone'], approvals: true, unlocks: true };
    cfg.settings.rota = [
      { id: 'ro1', name: 'Empty the dishwasher', icon: '🍽', points: 3, every: 'day', kids: [ids.riya, ids.kabir] },
      { id: 'ro2', name: 'Feed the fish', icon: '🐠', points: 2, every: 'day', kids: [ids.riya, ids.kabir] },
      { id: 'ro3', name: 'Take the recycling out', icon: '♻️', points: 5, every: 'week', kids: [ids.riya, ids.kabir] }
    ];
    var bagFor = {}; bagFor.every = ['Lunch box', 'Water bottle', 'Reading book']; bagFor['2'] = ['PE kit']; bagFor['5'] = ['Library book'];
    var bagK = { every: ['Lunch box', 'Water bottle'], '3': ['Swimming kit'], '5': ['Show and tell toy'] };
    cfg.settings.bag = {}; cfg.settings.bag[ids.riya] = bagFor; cfg.settings.bag[ids.kabir] = bagK;
    cfg.settings.guest = { ssid: 'Burrow-Guest', password: 'gnomes-in-the-garden', security: 'WPA', rules: 'Shoes off at the door\nThe owl is not a toy\nQuiet after 21:00', note: 'Spare towels are in the hall cupboard.', doorCode: '4821', codePin: true };
    cfg.settings.quiet = [
      { id: 'q1', name: 'Bedtime', icon: '🌙', kind: 'lock', from: '19:30', to: '07:00', days: [], kids: [] },
      { id: 'q2', name: 'School', icon: '🏫', kind: 'lock', from: '08:30', to: '15:00', days: [1, 2, 3, 4, 5], kids: [] },
      { id: 'q3', name: 'Homework first', icon: '📚', kind: 'homework', from: '15:00', to: '19:30', days: [1, 2, 3, 4, 5], kids: [], earn: 'both', readMin: 20 }
    ];
    cfg.settings.hass = { url: 'http://demo-home-assistant:8123' };
    var act = D.emptyActivity();
    act.points[ids.riya] = 34; act.points[ids.kabir] = 12; act.points[ids.alex] = 0;
    D.setStatus(act, today, 't1', ids.riya, { state: 'done', at: Date.now(), pts: 2 });
    D.setStatus(act, today, 't2', ids.riya, { state: 'done', at: Date.now(), pts: 1 });
    D.setStatus(act, today, 't2', ids.kabir, { state: 'done', at: Date.now(), pts: 1 });
    for (var i = 1; i <= 4; i++) {          // a streak for Riya
      var d = new Date(); d.setDate(d.getDate() - i); var k = D.dayKey(d);
      D.tasksFor(cfg, act, ids.riya, k).forEach(function (tk) { D.setStatus(act, k, tk.id, ids.riya, { state: 'done', at: +d, pts: tk.points }); });
    }
    // reading minutes for the last week, and some pocket money
    act.reading = [];
    [[0, ids.kabir, 15], [1, ids.kabir, 25], [2, ids.kabir, 20], [3, ids.kabir, 30], [0, ids.riya, 20], [1, ids.riya, 20], [2, ids.riya, 10], [4, ids.riya, 25]].forEach(function (r, j) {
      var d = new Date(); d.setDate(d.getDate() - r[0]);
      act.reading.push({ id: 'rd' + j, member: r[1], kind: j % 3 ? 'reading' : 'homework', minutes: r[2], day: D.dayKey(d), at: +d });
    });
    act.money = {}; act.money[ids.riya] = 3.5; act.money[ids.kabir] = 1;
    act.moneyLog = [{ member: ids.riya, delta: 2, why: 'swapped 20 points', by: 'Alex', at: Date.now() - 86400e3 }];
    act.goals = {}; act.goals[ids.riya] = { name: 'Roller skates', icon: '🛼', cost: 12, kind: 'money', at: Date.now() };
    act.goals[ids.kabir] = { name: 'Dino Lego', icon: '🦖', cost: 40, kind: 'points', at: Date.now() };
    act.goalsDone = [{ member: ids.riya, name: 'Art set', icon: '🎨', cost: 5, kind: 'money', at: Date.now() - 20 * 864e5 }];
    // last week's points, for the star of the week
    [[ids.riya, 18, 8], [ids.kabir, 25, 9], [ids.riya, 6, 10]].forEach(function (x) { act.ledger.push({ at: Date.now() - x[2] * 864e5, member: x[0], delta: x[1], reason: 'Last week' }); });
    act.requests.push({ id: 'r1', member: ids.kabir, reward: cfg.rewards[0].id, name: cfg.rewards[0].name, cost: cfg.rewards[0].cost, at: Date.now() });
    D.addLog(act, { who: 'Riya', what: 'finished “Make your bed” +2' });
    D.addLog(act, { who: 'Kabir', what: 'asked for “' + cfg.rewards[0].name + '”' });
    var lists = D.emptyLists(), n = 0;
    var hol = new Date(); hol.setDate(hol.getDate() + 12);
    lists.countdowns = [{ id: 'cd1', name: 'Holiday in Spain', icon: '✈️', date: D.dayKey(hol) }, { id: 'cd2', name: 'Christmas', icon: '🎄', date: new Date().getFullYear() + '-12-25', yearly: true }];
    lists.notes = [{ id: 'n1', text: 'Back at 6. Dinner is in the fridge!', by: 'Alex', at: Date.now() - 2 * 3600e3, color: '#fff3a8' },
      { id: 'n2', text: 'Don’t forget your PE kit tomorrow 👟', by: 'Sam', at: Date.now() - 26 * 3600e3, color: '#cfe6ff' }];
    lists.meals = { recipes: [
      { id: 'mr1', name: 'Spaghetti bolognese', icon: '🍝', items: ['Spaghetti', 'Mince', 'Tomatoes', 'Onion', 'Garlic'] },
      { id: 'mr2', name: 'Paneer tikka', icon: '🍢', items: ['Paneer', 'Peppers', 'Yoghurt', 'Tikka paste'] },
      { id: 'mr3', name: 'Pizza night', icon: '🍕', items: ['Pizza bases', 'Mozzarella', 'Passata'] },
      { id: 'mr4', name: 'Fish and chips', icon: '🐟', items: ['Fish fillets', 'Potatoes', 'Peas'] }
    ], days: {} };
    [0, 1, 2, 4].forEach(function (k, j) { var d = new Date(); d.setDate(d.getDate() + k); lists.meals.days[D.dayKey(d)] = { recipe: ['mr1', 'mr2', 'mr3', 'mr4'][j], by: j % 2 ? 'Alex' : 'Sam' }; });
    function items(arr, doneIdx, by) {
      return arr.map(function (t, i) { return { id: 'i' + (++n), text: t, done: (doneIdx || []).indexOf(i) >= 0, by: by && by[i], at: Date.now() - n * 3600e3 }; });
    }
    D.list(lists, 'shopping').items = items(['Milk', 'Bread', 'Paneer', 'Bananas', 'Coriander', 'Washing-up liquid', 'Rice', 'Eggs', 'Butter', 'Apples'], [6, 7, 8, 9], [null, null, 'Riya', 'Kabir']);
    D.list(lists, 'todo').items = items(['Book the boiler service', 'Return library books', 'Renew car insurance', 'Fix the garden gate'], [3]);
    var d2 = new Date(); d2.setDate(d2.getDate() + 2);
    D.list(lists, 'todo').items[0].due = D.dayKey(d2);
    var r1 = new Date(); r1.setHours(17, 0, 0, 0); if (r1 < Date.now()) r1.setDate(r1.getDate() + 1);
    var r2 = new Date(); r2.setDate(r2.getDate() + 1); r2.setHours(7, 45, 0, 0);
    lists.reminders = [{ id: 'rm1', text: 'Pack the swimming bag', at: +r1, by: 'Sam' }, { id: 'rm2', text: 'Bins out', at: +r2, by: 'Alex' }];
    lists.timers = [{ id: 'tm1', label: 'Screen time', dur: 20 * 60000, ends: Date.now() + 14 * 60000, by: 'Riya', at: Date.now() - 6 * 60000 }];
    var ev = PH.demoEvents();
    return { config: cfg, activity: act, lists: lists, events: { list: ev.local }, google: ev.google };
  };

  // calendar events over a few weeks: the frame's own calendar, and three pretend Google calendars
  PH.demoEvents = function () {
    var local = [], google = { alex: [], sam: [], school: [] }, n = 0;
    function put(cal, e) {
      e.id = 'e' + (++n);
      if (cal === 'local') { e.cal = 'local'; local.push(e); } else { e.cal = cal; google[cal].push(e); }
    }
    function at(off, h, m, len, title, cal, where) {
      var d = new Date(); d.setDate(d.getDate() + off); d.setHours(h, m || 0, 0, 0);
      put(cal, { summary: title, location: where || '', allDay: false, start: d.toISOString(), end: new Date(+d + (len || 60) * 60000).toISOString() });
    }
    function allDay(off, title, cal, days) {
      var d = new Date(); d.setDate(d.getDate() + off); var e = new Date(d); e.setDate(e.getDate() + (days || 1));
      put(cal, { summary: title, allDay: true, start: PH.data.dayKey(d), end: PH.data.dayKey(e) });
    }
    for (var w = -14; w < 35; w += 7) {
      at(w + 1, 17, 30, 45, 'Riya: swimming', 'local', 'Leisure centre');
      at(w + 3, 16, 0, 60, 'Kabir: football', 'local', 'Park');
      at(w + 5, 19, 0, 120, 'Family film night', 'local');
      at(w + 2, 8, 30, 30, 'Gym', 'sam');
    }
    at(0, 9, 0, 30, 'Standup call', 'alex');
    at(0, 12, 30, 60, 'Lunch with Priya', 'alex', 'Café Rouge');
    at(0, 15, 40, 30, 'Riya: dentist', 'local');
    at(0, 18, 0, 90, 'Diwali prep', 'local');
    at(1, 10, 0, 120, 'Farmers market', 'local');
    at(2, 18, 0, 90, 'Parents evening', 'school');
    at(4, 7, 45, 60, 'Flight to Delhi', 'sam');
    allDay(1, 'Non-uniform day', 'school');
    allDay(6, 'School trip: Science museum', 'school');
    allDay(9, 'Grandma visiting', 'local', 4);
    allDay(18, 'Half term', 'school', 5);
    return { local: local, google: google };
  };

  // ── pretend app server, kept in this browser's storage ──
  function MockServer() {
    this.status = 'connecting';
    this._statusListeners = [];
    this._h = null;
    var fresh = /[?&]reset/.test(location.search);
    var demo = null, self = this;
    this.docs_ = {};
    ['config', 'activity', 'lists', 'events'].forEach(function (k) {
      var v = fresh ? null : localStorage.getItem('ph.mock.doc.' + k);
      if (v) self.docs_[k] = JSON.parse(v);
      else { demo = demo || PH.demoData(); self.docs_[k] = { rev: 1, value: demo[k] }; }
    });
    var g = fresh ? null : localStorage.getItem('ph.mock.google');
    this.gEvents = g ? JSON.parse(g) : (demo || PH.demoData()).google;
    this.photos_ = ['Beach day', 'Mountain picnic', 'Lantern festival', 'Snowman', 'Birthday cake', 'Garden', 'First day of school']
      .map(function (t, i) { return { name: t + '.jpg', url: PH.demoPhoto('demo/' + i), at: Date.now() - i * 864e5 }; });
  }
  PH.MockServer = MockServer;
  MockServer.prototype = Object.create(PH.Server.prototype);
  MockServer.prototype.constructor = MockServer;
  Object.assign(MockServer.prototype, {
    _later: function (fn, ms) { return new Promise(function (res, rej) { setTimeout(function () { try { res(fn()); } catch (e) { rej(e); } }, ms || 80); }); },
    _save: function (k) { try { localStorage.setItem('ph.mock.doc.' + k, JSON.stringify(this.docs_[k])); } catch (e) { console.warn('demo storage full', e); } },
    docs: function () { var d = this.docs_; return this._later(function () { return JSON.parse(JSON.stringify(d)); }); },
    put: function (key, value, rev, by) {
      var self = this;
      return this._later(function () {
        var cur = self.docs_[key] || { rev: 0, value: null };
        if (cur.rev !== rev) { var e = new Error('conflict'); e.status = 409; e.body = JSON.parse(JSON.stringify(cur)); throw e; }
        if (key === 'activity' && PH.quiet) { try { PH.quiet.preview(cur.value, value); } catch (e) { console.error(e); } }
        self.docs_[key] = { rev: rev + 1, value: JSON.parse(JSON.stringify(value)) };
        self._save(key);
        if (self._h) self._h.doc({ key: key, rev: rev + 1, value: JSON.parse(JSON.stringify(value)), by: by });
        return { rev: rev + 1 };
      });
    },
    stream: function (h) { var self = this; this._h = h; setTimeout(function () { self._setStatus('connected'); }, 50); return { close: function () {} }; },
    photos: function () { var p = this.photos_; return this._later(function () { return p.slice(); }); },
    // a made-up forecast in Open-Meteo's shape: mild, rain in the afternoon
    weather: function () {
      return this._later(function () {
        var now = new Date(), t0 = new Date(now); t0.setHours(0, 0, 0, 0);
        var times = [], temp = [], rain = [], code = [];
        for (var h = 0; h < 48; h++) {
          var d = new Date(+t0 + h * 3600000), hr = h % 24;
          times.push(d.toISOString().slice(0, 16)); temp.push(+(7 + 5 * Math.sin((hr - 9) / 24 * Math.PI * 2)).toFixed(1));
          rain.push(hr >= 15 && hr <= 18 ? 70 : 10); code.push(hr >= 15 && hr <= 18 ? 61 : 3);
        }
        return { current: { temperature_2m: 9.2, apparent_temperature: 6.8, weather_code: 3, wind_speed_10m: 18 },
          hourly: { time: times, temperature_2m: temp, precipitation_probability: rain, weather_code: code },
          daily: { time: [times[0].slice(0, 10), times[24].slice(0, 10)], temperature_2m_max: [12, 10], temperature_2m_min: [3, 2], precipitation_probability_max: [70, 20], uv_index_max: [2, 1], weather_code: [61, 3] } };
      });
    },
    backupUrl: function () {
      var docs = {}, d = this.docs_; Object.keys(d).forEach(function (k) { docs[k] = d[k].value; });
      return URL.createObjectURL(new Blob([JSON.stringify({ app: 'professorhome', version: PH.VERSION, at: Date.now(), docs: docs })], { type: 'application/json' }));
    },
    mqtt: function (what, a) {
      var self = this; self._mq = self._mq || { sent: 0 };
      return this._later(function () {
        var mq = (PH.App.store.config.settings || {}).mqtt || {};
        if (what === 'setup') { self._mq.broker = { host: a.host, port: a.port, user: a.user, tls: a.tls, password: !!a.password }; return { ok: true }; }
        if (what === 'forget') { delete self._mq.broker; return { ok: true }; }
        if (what === 'test') { if (!mq.on) throw new Error('Switch MQTT on and save first'); self._mq.sent++; PH.toast('📡 ' + (mq.base || 'professorhome') + '/event/test: Hello from ProfessorHome'); return { ok: true, topic: (mq.base || 'professorhome') + '/event/test' }; }
        return { on: !!mq.on, via: mq.via || 'hass', base: mq.base || 'professorhome', broker: self._mq.broker || null, connected: true, error: '', sent: self._mq.sent };
      });
    },
    backups: function () { return this._later(function () { return [1, 2, 3].map(function (i) { var d = new Date(Date.now() - i * 864e5); return { name: 'store-' + PH.data.dayKey(d) + '.json', at: +d, size: 48000 + i * 100 }; }); }); },
    restore: function (what) {
      var self = this;
      return this._later(function () {
        if (what.from) { PH.toast('The demo keeps no daily copies; try a downloaded file'); return { ok: false }; }
        Object.keys(what.docs || {}).forEach(function (k) {
          var cur = self.docs_[k] || { rev: 0 };
          self.docs_[k] = { rev: cur.rev + 1, value: what.docs[k] }; self._save(k);
          if (self._h) self._h.doc({ key: k, rev: cur.rev + 1, value: JSON.parse(JSON.stringify(what.docs[k])), by: 'restore' });
        });
        return { ok: true };
      });
    },
    notifyServices: function () { return this._later(function () { return ['mobile_app_sams_phone', 'mobile_app_priyas_phone']; }); },
    notifyTest: function () { return this._later(function () { PH.toast('📱 To phones: ProfessorHome – Pings work!'); return { ok: true }; }); },
    // the demo has the built-in modules and a pretend marketplace
    modules: function (what, a) {
      var self = this;
      return this._later(function () {
        var own = self.ownMods_ = self.ownMods_ || [];
        var builtin = [{ id: 'floorplan', name: 'Floor map builder', version: '1.1.1', author: 'ProfessorHome', icon: '🗺', where: 'builtin', base: 'modules/floorplan/',
          description: 'Draw your own home: day and night pictures, lights and sensors, animals that walk your paths, growing plants.',
          types: [{ type: 'floorplan', label: 'Floor map (your own)', icon: '🗺', description: 'Your home on a picture, with animals, plants, sun and moon', grow: true }],
          scripts: ['floorplan.js', 'life.js'], styles: ['floorplan.css'] }];
        if (what === 'market') return { name: 'ProfessorHome modules (demo)', modules: [
          { id: 'floorplan', name: 'Floor map builder', version: '1.0.0', author: 'ProfessorHome', icon: '🗺', description: 'Your own floor maps with animals, plants, sun and moon.', url: 'https://example.com/floorplan/module.json' },
          { id: 'hello-card', name: 'Hello card (example)', version: '1.0.0', author: 'ProfessorHome', icon: '👋', description: 'The smallest module there is: a template to copy when you write your own.', url: 'https://example.com/hello-card/module.json' }] };
        if (what === 'install' || what === 'upload') {
          var m = { id: 'hello-card', name: 'Hello card (example)', version: '1.0.0', author: 'ProfessorHome', icon: '👋', where: 'own', base: 'modules/hello-card/',
            description: 'The smallest module there is.', types: [{ type: 'hello-card', label: 'Hello card', icon: '👋', description: 'Says hello', grow: false }], scripts: ['hello-card.js'], styles: [] };
          self.ownMods_ = own.filter(function (x) { return x.id !== m.id; }).concat([m]);
          return { module: m };
        }
        if (what === 'remove') { self.ownMods_ = own.filter(function (x) { return x.id !== a; }); return { ok: true }; }
        return { modules: builtin.concat(own), folder: '/data/modules', market: 'https://raw.githubusercontent.com/…/marketplace/index.json' };
      });
    },
    uploadFile: function (file) {
      return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res({ url: r.result }); }; r.readAsDataURL(file); });
    },
    uploadVoice: function (blob) {
      return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res({ url: r.result }); }; r.readAsDataURL(blob); });
    },
    uploadPhoto: function (blob, name) {
      var self = this;
      return new Promise(function (res) {
        var r = new FileReader();
        r.onload = function () {
          var ph = { name: name || 'photo.jpg', url: r.result, at: Date.now() };
          self.photos_.unshift(ph);
          if (self._h && self._h.photos) self._h.photos();
          res(ph);
        };
        r.readAsDataURL(blob);
      });
    },
    deletePhoto: function (name) {
      var self = this;
      return this._later(function () { self.photos_ = self.photos_.filter(function (p) { return p.name !== name; }); if (self._h && self._h.photos) self._h.photos(); return {}; });
    },
    google: function (what, a, b, c) {
      var self = this, G = this.gEvents;
      function save() { try { localStorage.setItem('ph.mock.google', JSON.stringify(G)); } catch (e) {} }
      function d(x) { return x.length === 10 ? new Date(x + 'T00:00') : new Date(x); }
      return this._later(function () {
        switch (what) {
          case 'status': return { configured: true, signedIn: true, demo: true };
          case 'calendars': return [
            { id: 'alex', name: 'Alex (Google)', color: '#8d2a24', primary: true, writable: true },
            { id: 'sam', name: 'Sam (Google)', color: '#1f4a7a', writable: true },
            { id: 'school', name: 'School', color: '#5a2a7a', writable: false },
            { id: 'holidays', name: 'Holidays in India', color: '#2f6b2a', writable: false }];
          case 'events': return (G[a] || []).filter(function (e) { return d(e.end) > b && d(e.start) < c; });
          case 'create': var e = Object.assign({}, a, { id: 'g' + Date.now() }); (G[a.cal] = G[a.cal] || []).push(e); save(); return e;
          case 'update': (G[a] || []).forEach(function (e) { if (e.id === b) Object.assign(e, c, { id: b, cal: a }); }); save(); return c;
          case 'remove': G[a] = (G[a] || []).filter(function (e) { return e.id !== b; }); save(); return {};
          case 'start': return { url: 'https://accounts.google.com/o/oauth2/v2/auth?demo' };
          case 'finish': return { ok: true };
          case 'signout': return { configured: true, signedIn: false };
        }
      }, 150);
    },
    outlook: function (what) { return this._later(function () { if (what === 'status') return { configured: false, signedIn: false }; throw new Error('Outlook is not in the demo'); }); },
    immich: function (what) { var self = this; return this._later(function () { if (what === 'status') return { configured: false }; if (/^photos/.test(what)) return [];
      if (what === 'onthisday') return self.photos_.slice(0, 3).map(function (p, i) { return { url: p.url, title: p.name, year: new Date().getFullYear() - (i + 2) }; }); throw new Error('Immich is not in the demo'); }); },
    geocode: function (q) { return this._later(function () { return [{ name: 'Leeds', region: 'England', country: 'United Kingdom', countryCode: 'GB', lat: 53.8, lon: -1.55, timezone: 'Europe/London' }, { name: 'Pune', region: 'Maharashtra', country: 'India', countryCode: 'IN', lat: 18.52, lon: 73.86, timezone: 'Asia/Kolkata' }].filter(function (x) { return x.name.toLowerCase().indexOf(q.toLowerCase().slice(0, 2)) === 0; }); }); },
    hass: function (what) { return this._later(function () { if (what === 'status') return { url: 'http://demo-home-assistant:8123', shared: false }; throw new Error('Home Assistant is pretend in the demo'); }); },
    hassToken: function () { return Promise.reject(new Error('Not in the demo')); }
  });

  // made-up photos for the demo album
  PH.demoPhoto = function (id) {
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
  PH.mockPanel = function (root, conn) {
    var wrap = U.el('div', 'ph-mockpanel');
    var toggle = U.el('button', 'ph-btn small', '✦ Demo');
    var body = U.el('div', 'ph-mockbody');
    wrap.appendChild(toggle); wrap.appendChild(body);
    toggle.onclick = function () { wrap.classList.toggle('open'); };
    var rooms = PH.mockRooms(conn.config);
    if (PH.MAP_GROUND) Object.keys(PH.MAP_GROUND.rooms).forEach(function (k) { rooms['ground_' + k] = PH.MAP_GROUND.rooms[k]; });
    function each(key, fn) { Object.keys(rooms).forEach(function (k) { if (rooms[k][key]) fn(rooms[k][key], k); }); }
    function btn(label, fn) { var b = U.el('button', 'ph-btn small ghost', label); b.onclick = fn; body.appendChild(b); return b; }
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
    var G = PH.MAP_GROUND;
    if (G) {
      btn('Doors open', function () { Object.keys(G.doors).forEach(function (k) { conn.set(G.doors[k], 'on'); }); });
      btn('Doors shut', function () { Object.keys(G.doors).forEach(function (k) { conn.set(G.doors[k], 'off'); }); });
      ['washer', 'dryer'].forEach(function (k) {
        btn(k === 'washer' ? 'Washer on/off' : 'Dryer on/off', function () {
          var id = G.power[k];
          conn.set(id, conn.states[id].state === 'on' ? 'off' : 'on'); conn._power(id);
        });
      });
      btn('Shutters', function () {
        var FS = PH.MAP_FIRST_SHUTTERS || {};
        var ids = Object.keys(G.shutters).map(function (k) { return G.shutters[k]; }).concat(Object.keys(FS).map(function (k) { return FS[k]; }));
        var shut = conn.states[ids[0]].state !== 'closed';
        ids.forEach(function (id) { conn.set(id, shut ? 'closed' : 'open', { current_position: shut ? 0 : 100 }); });
      });
            btn('Robot cleans', function () { var v = G.devices.vacuum; conn.set(v, conn.states[v].state === 'cleaning' ? 'docked' : 'cleaning'); });
      var vb = G.devices.vacuum.split('.')[1], flip = function (id, a, b) { conn.set(id, conn.states[id].state === a ? b : a); };
      btn('Dock: clean water', function () { flip('binary_sensor.' + vb + '_clean_water_box', 'on', 'off'); });
      btn('Dock: dirty water', function () { flip('binary_sensor.' + vb + '_dirty_water_box', 'on', 'off'); });
      btn('Dock: error', function () { flip('sensor.' + vb + '_dock_error', 'duct_blockage', 'ok'); });
      btn('Dock: mop drying', function () { conn._dryUntil = conn._dryUntil > Date.now() ? 0 : Date.now() + 3 * 60000; });
    }
    btn('Everyone walks', function () { each('motion', function (id) { conn.set(id, 'on'); setTimeout(function () { conn.set(id, 'off'); }, 7000); }); });
    btn('Doorbell!', function () { conn.set('binary_sensor.front_doorbell', 'on'); setTimeout(function () { conn.set('binary_sensor.front_doorbell', 'off'); }, 3000); });
    btn('Leak!', function () { conn.set('binary_sensor.washing_machine_leak', 'on'); setTimeout(function () { conn.set('binary_sensor.washing_machine_leak', 'off'); }, 8000); });
    btn('Power spike', function () { conn.set('sensor.house_power', 3000 + Math.round(Math.random() * 2500), { unit_of_measurement: 'W', friendly_name: 'House power' }); });
    btn('Night screen', function () { PH.night.test(); });
    btn('Smoke!', function () { var id = conn.states['binary_sensor.smoke_sensor_158d0001d63f86'] ? 'binary_sensor.smoke_sensor_158d0001d63f86' : null; each('smoke', function (s) { id = id || s; }); if (id) { conn.set(id, 'on'); setTimeout(function () { conn.set(id, 'off'); }, 8000); } });
    root.appendChild(wrap);
  };
})();

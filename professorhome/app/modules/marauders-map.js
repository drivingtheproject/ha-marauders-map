/* House Map (was the Marauder's Map; type 'marauders-map' kept so saved pages still work): every floor of the house, with a switcher when there is more than one.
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

  // ── the Ground Floor: the parchment plan (1672 x 941), laid out from the family's device placement drawing.
  // Positions are pixels of the art; replace_me_ entities are placeholders until the real ones are chosen
  // (🔑 → Floors → Ground Floor).
  var GW = 1672, GH = 941;
  function gx(x) { return +(x / GW * 100).toFixed(2); }
  function gy(y) { return +(y / GH * 100).toFixed(2); }
  function gp(p) { return [gx(p[0]), gy(p[1])]; }
  function gr(r) { return [gx(r[0]), gy(r[1]), gx(r[2]), gy(r[3])]; }
  var GROUND_PX = {
    kitchen:  { zones: [[265, 273, 355, 280]], label: [385, 292], lamps: [[560, 415]], smoke: [548, 330],
                trail: { kind: 'straight', at: [350, 410], rotate: 0 }, readings: [282, 520] },
    dining:   { zones: [[620, 273, 300, 280]], label: [662, 292], lamps: [[895, 420]],
                readings: [880, 520] },
    // lampGlow: a light that lights only part of the house (by its index in lamps); the others light the room
    living:   { zones: [[920, 273, 488, 282]], label: [1180, 292], lamps: [[1205, 395], [1378, 300]],
                lampGlow: { 1: [[1250, 273, 158, 150]] }, lampIcons: { 1: 'floorlamp' },
                trail: { kind: 'straight', at: [1110, 360], rotate: 90 }, readings: [940, 300] },
    wc:       { zones: [[265, 567, 138, 145]], label: [334, 700], lamps: [[345, 645]],
                trail: { kind: 'short', at: [316, 640], rotate: 0, width: 3.6 }, readings: [282, 585] },
    hallway:  { zones: [[415, 567, 507, 150]], label: [810, 700], lamps: [[470, 640], [655, 640]],
                trail: { kind: 'long', at: [790, 625], rotate: 90 }, readings: [430, 690] },
    foyer:    { zones: [[265, 722, 303, 136]], label: [345, 742], lamps: [[530, 785]], lampGlow: { 0: [[548, 722, 274, 136]] },
                trail: { kind: 'straight', at: [436, 752], rotate: 19, width: 2.6 }, readings: [282, 800] },
    stairs:   { zones: [[570, 730, 252, 128]] },
    laundry:  { zones: [[935, 568, 473, 162], [835, 730, 573, 128]], label: [1170, 588], lamps: [[1180, 690], [885, 790]],
                lampGlow: { 1: [[835, 730, 175, 128]] },
                smoke: [1045, 690], trail: { kind: 'straight', at: [1110, 700], rotate: 0 }, readings: [950, 610] }
  };
  var GROUND_GEOMETRY = {};
  Object.keys(GROUND_PX).forEach(function (k) {
    var q = GROUND_PX[k], z = q.zones[0];
    GROUND_GEOMETRY[k] = {
      zones: q.zones.map(gr), label: q.label && gp(q.label),
      box: [gx(z[0] + z[2] / 2), gy(z[1] + z[3] / 2), gx(z[2])],
      lamps: (q.lamps || [[z[0] + z[2] / 2, z[1] + z[3] / 2]]).map(gp),
      smoke: q.smoke && gp(q.smoke), readings: q.readings && gp(q.readings),
      trail: q.trail && Object.assign({}, q.trail, { at: gp(q.trail.at) }),
      lampIcons: q.lampIcons,
      lampGlow: q.lampGlow && Object.keys(q.lampGlow).reduce(function (o, i) { o[i] = q.lampGlow[i].map(gr); return o; }, {})
    };
  });
  var GROUND_ROOMS = {
    kitchen: { lights: ['light.replace_me_kitchen_ceiling_light'], motion: 'binary_sensor.replace_me_kitchen_motion',
               smoke: 'binary_sensor.replace_me_kitchen_smoke' },
    dining:  { lights: ['light.replace_me_dining_ceiling_light'] },
    living:  { lights: ['light.replace_me_living_room_ceiling_light', 'light.replace_me_living_room_lamp'],
               motion: 'binary_sensor.replace_me_living_room_motion' },
    wc:      { lights: ['light.replace_me_wc_ceiling_light'], motion: 'binary_sensor.replace_me_wc_motion' },
    hallway: { lights: ['light.replace_me_hallway_ceiling_light_1', 'light.replace_me_hallway_ceiling_light_2'],
               motion: 'binary_sensor.replace_me_hallway_motion' },
    foyer:   { lights: ['light.replace_me_foyer_ceiling_light'], motion: 'binary_sensor.replace_me_foyer_motion' },
    stairs:  {},
    laundry: { lights: ['light.replace_me_laundry_ceiling_light_1', 'light.replace_me_laundry_ceiling_light_2'],
               motion: 'binary_sensor.replace_me_laundry_motion', smoke: 'binary_sensor.replace_me_laundry_smoke' }
  };
  var GROUND_NAMES = { kitchen: 'Kitchen', dining: 'Dining', living: 'Living Room', wc: 'WC', hallway: 'Hallway',
    foyer: 'Foyer', stairs: 'Stairs', laundry: 'Laundry Room' };
  // doors with a sensor: swing doors turn on their hinge, the terrace door slides along its track
  var GROUND_DOORS = {
    main_door:    { name: 'Main door', kind: 'swing', hinge: [368, 861], length: 61, closed: 0, open: -90 },
    kitchen_door: { name: 'Kitchen door', kind: 'swing', hinge: [268, 546], length: 55, closed: -90, open: 0, shutter: 'kitchen_door' },
    slide_door:   { name: 'Terrace sliding door', kind: 'slide', track: [706, 260, 958, 272], slide: 118, shutter: 'terrace_door' }
  };
  var GROUND_DOOR_SENSORS = { main_door: 'binary_sensor.replace_me_main_door', kitchen_door: 'binary_sensor.replace_me_kitchen_door',
    slide_door: 'binary_sensor.replace_me_terrace_door' };
  // windows the sun shines in through (inside edge of the wall, and which way is in), each with a shutter
  var GROUND_WINDOWS = {
    kitchen_south: { name: 'Kitchen window (terrace side)', from: [322, 274], to: [604, 274], inward: [0, 1], wall: 8 },
    terrace_door:  { name: 'Terrace sliding door', from: [706, 274], to: [958, 274], inward: [0, 1], wall: 8 },
    living_south:  { name: 'Living room window', from: [1063, 274], to: [1349, 274], inward: [0, 1], wall: 8 },
    // the small door in the kitchen's east wall has a shutter too (no sunbeam: it's a door, and the user wants no east window)
    kitchen_door:  { name: 'Kitchen door', from: [267, 493], to: [267, 548], inward: [1, 0], wall: 9, noSun: true }
  };
  var GROUND_SHUTTERS = { kitchen_south: 'cover.replace_me_kitchen_shutter', terrace_door: 'cover.replace_me_terrace_shutter',
    living_south: 'cover.replace_me_living_room_shutter', kitchen_door: 'cover.replace_me_kitchen_door_shutter' };
  // appliances: drawn in the art already, they glow or spin while they are working; the robot has no drawing, so it gets one
  var GROUND_DEVICES = {
    tv:      { name: 'TV', kind: 'tv', box: [1378, 350, 32, 134] },
    vacuum:  { name: 'Robot vacuum', kind: 'vacuum', dock: [1377, 516], station: [1377, 540, 54, 30, 'up'],
               path: [[1377, 516], [1355, 425], [980, 425], [900, 535], [640, 535], [620, 300], [940, 300], [1340, 300], [1355, 425], [1377, 516]] },
    heating: { name: 'Heating', kind: 'heater', box: [1302, 690, 96, 172] },
    washer:  { name: 'Washer', kind: 'washer', box: [1050, 798, 48, 62], drum: [1074, 832] },
    dryer:   { name: 'Dryer', kind: 'dryer', box: [1100, 798, 50, 62], drum: [1125, 832] }
  };
  // switches that turn the washer and dryer on and off (tap them on the map)
  var GROUND_POWER = { washer: 'switch.replace_me_washer_power', dryer: 'switch.replace_me_dryer_power' };
  var GROUND_DEVICE_ENTITIES = { tv: 'media_player.replace_me_tv', vacuum: 'vacuum.replace_me_robot_vacuum',
    heating: 'climate.replace_me_heating', washer: 'binary_sensor.replace_me_washer_running', dryer: 'binary_sensor.replace_me_dryer_running' };
  var GROUND_HOUSE = [250, 258, 1170, 617];

  // the First Floor's windows (pixels of floorplan.jpg) and their shutters
  var FIRST_WINDOWS = {
    guest_bedroom:  { name: 'Guest bedroom window', from: [275, 362], to: [467, 362], inward: [0, 1], wall: 12 },
    kid_bedroom:    { name: 'Kid bedroom window', from: [627, 362], to: [819, 362], inward: [0, 1], wall: 12 },
    master_bedroom: { name: 'Master bedroom window', from: [944, 362], to: [1136, 362], inward: [0, 1], wall: 12 },
    guest_bathroom: { name: 'Guest bathroom window (east)', from: [196, 724], to: [196, 762], inward: [1, 0], wall: 11 }
  };
  var FIRST_SHUTTERS = { guest_bedroom: 'cover.replace_me_guest_bedroom_shutter', kid_bedroom: 'cover.replace_me_kid_bedroom_shutter',
    master_bedroom: 'cover.replace_me_master_bedroom_shutter', guest_bathroom: 'cover.replace_me_guest_bathroom_shutter' };

  // the built-in floors: their art, where things sit, and the entities they start with
  var ART = {
    'first-floor': { id: 'first', name: 'First Floor', w: W, h: H, base: 'floorplan.jpg', night: 'floorplan-night.jpg',
      paper: 'floorplan-paper.jpg', ink: 'floorplan-ink.webp', sky: 'sky-', view: [118, 250, 1330, 990],
      bluey: { view: [128, 250, 1272, 980], base: 'bluey-first.jpg', night: 'bluey-first-night.jpg', paper: 'bluey-first-paper.jpg', ink: 'bluey-first-ink.webp' },
      windows: FIRST_WINDOWS, shutters: FIRST_SHUTTERS, inside: [196, 362, 1007, 548],
      sunPath: { x0: 230, x1: 1170, y: 309, lift: 8, aim: [700, 1150] }, geometry: GEOMETRY, rooms: ROOMS, names: PH.MAP_NAMES },
    'ground-floor': { id: 'ground', name: 'Ground Floor', w: GW, h: GH, base: 'ground.jpg', night: 'ground-night.jpg',
      paper: 'ground-paper.jpg', ink: 'ground-ink.webp', sky: 'ground-sky-',
      bluey: { view: [205, 84, 1470, 922], base: 'bluey-ground.jpg', night: 'bluey-ground-night.jpg', paper: 'bluey-ground-paper.jpg', ink: 'bluey-ground-ink.webp' },
      sunPath: { x0: 300, x1: 1340, y: 138, lift: 26, aim: [836, 900] }, geometry: GROUND_GEOMETRY, rooms: GROUND_ROOMS, names: GROUND_NAMES,
      doors: GROUND_DOORS, doorSensors: GROUND_DOOR_SENSORS, windows: GROUND_WINDOWS, shutters: GROUND_SHUTTERS, inside: [266, 273, 1140, 587], power: GROUND_POWER,
      // furniture the robot vacuum drives UNDER (island + stools, dining table + chairs, L-sofa); art px [x, y, w, h], same in both themes
      furniture: [[429, 317, 72, 149], [699, 319, 160, 204], [1051, 435, 64, 62], [1051, 492, 298, 58]], devices: GROUND_DEVICES, deviceEntities: GROUND_DEVICE_ENTITIES }
  };
  PH.MAP_ART = ART;
  PH.MAP_GROUND = { rooms: GROUND_ROOMS, doors: GROUND_DOOR_SENSORS, devices: GROUND_DEVICE_ENTITIES, shutters: GROUND_SHUTTERS,
    power: GROUND_POWER };
  PH.MAP_FIRST_SHUTTERS = FIRST_SHUTTERS;

  // a built-in floor as stored data (entities only; positions live in the tables above)
  PH.builtinFloor = function (overrides, which) {
    var a = ART[which || 'first-floor'], rooms = {};
    Object.keys(a.rooms).forEach(function (k) { rooms[k] = Object.assign({}, a.rooms[k], overrides && overrides[k]); });
    var f = { id: a.id, name: a.name, builtin: which || 'first-floor', rooms: rooms };
    if (a.doorSensors) f.doors = Object.assign({}, a.doorSensors);
    if (a.deviceEntities) f.devices = Object.assign({}, a.deviceEntities);
    if (a.shutters) f.shutters = Object.assign({}, a.shutters);
    if (a.power) f.power = Object.assign({}, a.power);
    return f;
  };
  // the floors to show: what the grown-ups saved, plus the Ground Floor for houses set up before it existed
  PH.mapFloors = function (config) {
    var list = (config.floors && config.floors.length) ? config.floors.slice() : [PH.builtinFloor()];
    // the demo used to bring its own sketched ground floor: the real one replaces it
    list = list.filter(function (f) { return !(f.id === 'ground' && !f.builtin && /^data:image\/svg/.test(f.image || '')); });
    if (!(config.floorsV >= 2) && !list.some(function (f) { return f.builtin === 'ground-floor'; })) {
      list.unshift(PH.builtinFloor(null, 'ground-floor'));
    }
    return list;
  };
  // the floors a theme shows (🔑 → Floors → Floors for each theme): floor.themes = ['marauder', 'bluey']; none ticked = every theme
  PH.themeFloors = function (config, theme) {
    theme = theme || (document.documentElement.dataset.theme === 'bluey' ? 'bluey' : 'marauder');
    var all = PH.mapFloors(config);
    var mine = all.filter(function (f) { return !f.themes || !f.themes.length || f.themes.indexOf(theme) >= 0; });
    return mine.length ? mine : all;
  };
  // the robot vacuum's own coordinates (from its map) -> pixels of the floor art, from calibration points
  // [{rx, ry, x, y}]: 3 or more points fit any turn, flip or stretch; 2 points assume the axes line up
  PH.mapVacuumTransform = function (points) {
    var p = (points || []).filter(function (q) { return q && [q.rx, q.ry, q.x, q.y].every(function (v) { return typeof v === 'number' && isFinite(v); }); });
    function solve(m, v) {      // 3x3 Cramer's rule
      function det(a) { return a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]); }
      var d = det(m);
      if (Math.abs(d) < 1e-9) return null;
      return [0, 1, 2].map(function (c) { return det(m.map(function (r, i) { return r.map(function (x, j) { return j === c ? v[i] : x; }); })) / d; });
    }
    if (p.length >= 3) {
      // least squares: x = a·rx + b·ry + c (and the same for y); work around the mean so big numbers stay accurate
      var mx = 0, my = 0;
      p.forEach(function (q) { mx += q.rx / p.length; my += q.ry / p.length; });
      var M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], vx = [0, 0, 0], vy = [0, 0, 0];
      p.forEach(function (q) {
        var r = [q.rx - mx, q.ry - my, 1];
        for (var i = 0; i < 3; i++) { vx[i] += r[i] * q.x; vy[i] += r[i] * q.y; for (var j = 0; j < 3; j++) M[i][j] += r[i] * r[j]; }
      });
      var ax = solve(M, vx), ay = solve(M, vy);
      if (ax && ay) return function (rx, ry) { var u = rx - mx, v = ry - my; return [ax[0] * u + ax[1] * v + ax[2], ay[0] * u + ay[1] * v + ay[2]]; };
    }
    if (p.length >= 2) {
      var a = p[0], b = p[p.length - 1];
      if (a.rx === b.rx || a.ry === b.ry) return null;
      var sx = (b.x - a.x) / (b.rx - a.rx), sy = (b.y - a.y) / (b.ry - a.ry);
      return function (rx, ry) { return [a.x + (rx - a.rx) * sx, a.y + (ry - a.ry) * sy]; };
    }
    return null;
  };
  // where the robot is now, in its own coordinates: from an attribute (map-extractor cameras give vacuum_position)
  // or by asking the Roborock integration (roborock.get_vacuum_current_position answers with x and y)
  PH.vacuumPosition = function (ctx, vacuum, source, quiet) {
    var src = source || vacuum, st = ctx.state(src), a = st && st.attributes || {};
    var vp = a.vacuum_position || a.robot_position || a.position;
    if (vp && typeof vp === 'object' && vp.x != null) return Promise.resolve({ x: +vp.x, y: +vp.y });
    if (!/^vacuum\./.test(src || '')) return Promise.reject(new Error(src ? src + ' has no vacuum_position' : 'no robot vacuum chosen'));
    return ctx.call('roborock', 'get_vacuum_current_position', {}, { entity_id: src }, true, quiet).then(function (r) {
      var res = r && r.response || r || {}, q = res[src] || res[Object.keys(res)[0]];
      if (!q || q.x == null) throw new Error('no position in the answer');
      return { x: +q.x, y: +q.y };
    });
  };
  // ── Roborock: the robot and its dock station, from the entities the Roborock integration makes ──
  // They share the robot's name: vacuum.roborock_s8 → sensor.roborock_s8_status, binary_sensor.roborock_s8_dirty_water_box …
  // Any of them can be picked by hand in 🔑 → Floors (floor.dock { key: entity }).
  var DOCK_PARTS = [
    ['status', 'sensor', ['status'], 'Status'],
    ['battery', 'sensor', ['battery'], 'Battery'],
    ['progress', 'sensor', ['cleaning_progress'], 'Cleaning progress'],
    ['area', 'sensor', ['cleaning_area'], 'Cleaned area'],
    ['time', 'sensor', ['cleaning_time'], 'Cleaning time'],
    ['clean', 'binary_sensor', ['clean_water_box', 'clean_water_tank', 'clean_water'], 'Clean water tank'],
    ['dirty', 'binary_sensor', ['dirty_water_box', 'dirty_water_tank', 'dirty_water'], 'Dirty water tank'],
    ['shortage', 'binary_sensor', ['water_shortage'], 'Water shortage'],
    ['fluid', 'binary_sensor', ['cleaning_fluid'], 'Cleaning fluid'],
    ['mop', 'binary_sensor', ['mop_attached'], 'Mop attached'],
    ['waterbox', 'binary_sensor', ['water_box_attached'], 'Water box attached'],
    ['drying', 'binary_sensor', ['mop_drying_status', 'mop_drying'], 'Mop drying'],
    ['dryLeft', 'sensor', ['mop_drying_remaining_time'], 'Drying time left'],
    ['charging', 'binary_sensor', ['charging'], 'Charging'],
    ['dockError', 'sensor', ['dock_error'], 'Dock error'],
    ['vacError', 'sensor', ['vacuum_error'], 'Robot error'],
    ['mainBrush', 'sensor', ['main_brush_time_left'], 'Main brush'],
    ['sideBrush', 'sensor', ['side_brush_time_left'], 'Side brush'],
    ['filter', 'sensor', ['filter_time_left'], 'Filter'],
    ['sensors', 'sensor', ['sensor_time_left'], 'Sensors'],
    ['dockBrush', 'sensor', ['maintenance_brush_time_left'], 'Dock brush'],
    ['strainer', 'sensor', ['strainer_time_left'], 'Dock strainer'],
    ['resolve', 'button', ['resolve_dock_error'], 'Resolve dock error']
  ];
  PH.DOCK_PARTS = DOCK_PARTS;
  PH.roborock = {
    // the entity for each part: the family's pick, else the one named like the robot
    parts: function (ctx, vac, over) {
      var out = {}, base = String(vac || '').split('.')[1] || '', states = ctx.states || {};
      DOCK_PARTS.forEach(function (p) {
        if (over && over[p[0]]) { out[p[0]] = over[p[0]]; return; }
        if (!base) return;
        for (var i = 0; i < p[2].length; i++) {
          var id = p[1] + '.' + base + '_' + p[2][i];
          if (states[id]) { out[p[0]] = id; return; }
        }
      });
      return out;
    },
    // what the robot and the dock are up to, in words and flags for the drawing
    info: function (ctx, vac, parts) {
      var st = ctx.state(vac), a = (st && st.attributes) || {};
      var g = function (k) { var s = parts[k] && ctx.state(parts[k]); return U.missing(s) ? null : s; };
      var val = function (k) { var s = g(k); return s ? s.state : null; };
      var on = function (k) { var s = g(k); return s ? s.state === 'on' : null; };
      var okText = function (v) { return v == null || /^(ok|none|no_error|0|false|off)$/i.test(String(v)); };
      var status = val('status') || a.status || (st && st.state) || 'unknown';
      var bat = g('battery') ? parseFloat(val('battery')) : a.battery_level != null ? +a.battery_level : null;
      var i = {
        state: st ? st.state : 'unavailable', status: String(status).replace(/_/g, ' '),
        battery: isFinite(bat) ? Math.round(bat) : null, progress: g('progress') ? parseFloat(val('progress')) : null,
        area: g('area') ? val('area') + ' ' + (g('area').attributes.unit_of_measurement || 'm²') : null,
        time: g('time') ? val('time') + ' ' + (g('time').attributes.unit_of_measurement || 'min') : null,
        // the dock's tank sensors are "problem" sensors: on = it needs you (clean tank empty, dirty tank full)
        cleanLow: on('clean') || on('shortage'), dirtyFull: on('dirty'), fluidLow: on('fluid'),
        hasClean: !!parts.clean || !!parts.shortage, hasDirty: !!parts.dirty,
        drying: on('drying'), dryLeft: g('dryLeft') ? val('dryLeft') + ' ' + (g('dryLeft').attributes.unit_of_measurement || 'min') : null,
        mop: on('mop'), waterbox: on('waterbox'), charging: on('charging'),
        dockError: okText(val('dockError')) ? null : String(val('dockError')).replace(/_/g, ' '),
        vacError: okText(val('vacError')) ? (st && st.state === 'error' ? (a.error || 'error') : null) : String(val('vacError')).replace(/_/g, ' ')
      };
      i.docked = /docked|charging|idle/.test(i.state) && !/return/.test(String(status));
      i.returning = i.state === 'returning' || /return|docking/.test(String(status));
      i.cleaning = i.state === 'cleaning' || /clean|mopping|vacuuming/.test(String(status)) && !i.returning && !/^(charging|idle)/.test(String(status));
      i.attention = !!(i.cleanLow || i.dirtyFull || i.fluidLow || i.dockError || i.vacError);
      return i;
    }
  };
  PH.seedFloors = function () { return [PH.builtinFloor(null, 'ground-floor'), PH.builtinFloor()]; };

  // turn a stored floor into rooms with positions (percent of the image)
  function layout(floor) {
    var out = {};
    if (floor.builtin) {
      var a = ART[floor.builtin] || ART['first-floor'];
      Object.keys(a.geometry).forEach(function (k) {
        var g = a.geometry[k];
        out[k] = { cfg: (floor.rooms && floor.rooms[k]) || a.rooms[k] || {}, g: g, art: true,
          rects: g.zones || null, name: g.label ? a.names[k] : null };
      });
      return out;
    }
    (floor.rooms || []).forEach(function (r) {
      var x = r.rect[0], y = r.rect[1], w = r.rect[2], h = r.rect[3], cx = x + w / 2, cy = y + h / 2;
      var n = (r.lights || []).length || 1;
      var lamps = [];
      for (var i = 0; i < n; i++) lamps.push([cx + (i - (n - 1) / 2) * Math.min(5, w / (n + 1)), cy]);
      out[r.id] = { cfg: r, art: false, rects: [r.rect], name: r.name, g: {
        box: [cx, cy, w], lamps: lamps, label: [cx, y + 3.5],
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
  ART['first-floor'].house = HOUSE;
  ART['first-floor'].pen = Object.keys(ROOM_PX).map(function (k) { return ROOM_PX[k]; });
  ART['ground-floor'].house = GROUND_HOUSE;
  ART['ground-floor'].pen = [].concat.apply([], Object.keys(GROUND_PX).map(function (k) { return GROUND_PX[k].zones; }));
  // the built-in floor's pictures; the Bluey theme has its own cartoon drawings of the same house (same layout, so everything lines up)
  // spells have playful game names in the Bluey theme (a family's own Bluey name wins)
  PH.BLUEY_SPELLS = { lumos: ['Feather Wand', '🪶'], nox: ['Magic Xylophone', '🎶'], muffliato: ['Asparagus', '🌱'],
    'nox maxima': ['Sleepytime', '🌙'], alohomora: ['Open Sesame', '🔓'], colloportus: ['Keepy Locky', '🔒'],
    'accio coffee': ['Mind Powers: Coffee', '☕'], 'expecto patronum': ['Guard Dog', '🐾'] };
  PH.spellLook = function (sp) {
    if (document.documentElement.dataset.theme !== 'bluey') return { name: sp.name, icon: sp.icon || '✨' };
    var d = PH.BLUEY_SPELLS[String(sp.name || '').trim().toLowerCase()];
    return { name: sp.blueyName || (d && d[0]) || sp.name, icon: sp.blueyIcon || (d && d[1]) || sp.icon || '✨' };
  };
  // ── map icons a family can choose per light / sensor (🔑 → Floors). 'auto' = the theme's own look:
  // Marauder candles and footprints; Bluey ceiling lights (lamps get a lamp) and paw prints.
  PH.MAP_ICONS = {
    light: [['auto', 'Theme default'], ['ceiling', 'Ceiling light'], ['pendant', 'Pendant'], ['spot', 'Spotlight'],
      ['floorlamp', 'Floor lamp'], ['tablelamp', 'Table lamp'], ['wall', 'Wall light'], ['strip', 'LED strip'],
      ['bulb', 'Bulb'], ['candle', 'Candle']],
    motion: [['auto', 'Theme default'], ['footprints', 'Footprints'], ['paws', 'Paw prints'], ['none', 'Nothing']],
    smoke: [['auto', 'Theme default'], ['puff', 'Smoke puff'], ['detector', 'Ceiling detector']],
    vacuum: [['auto', 'Theme default'], ['round', 'Round robot'], ['dshape', 'D-shaped robot']]
  };
  function blueyNow() { return document.documentElement.dataset.theme === 'bluey'; }
  // the light shape for a light: the family's choice, else the theme's (a lamp entity or an art hint gets a lamp)
  PH.lightShape = function (choice, id, hint) {
    if (choice && choice !== 'auto') return choice;
    if (!blueyNow()) return 'candle';
    if (hint) return hint;
    id = String(id || '').toLowerCase();
    return /lamp/.test(id) ? 'floorlamp' : /spot/.test(id) ? 'spot' : /strip|led_?band/.test(id) ? 'strip' :
      /pendant/.test(id) ? 'pendant' : /sconce|wall_?light/.test(id) ? 'wall' : 'ceiling';
  };
  // file for a choosable icon in a state: light on/off/unknown, smoke ok/alarm/unknown, vacuum
  PH.mapIconFile = function (kind, shape, st) {
    if (kind === 'light') return (shape === 'candle' ? 'candle-' : shape === 'bulb' ? 'bulb-' : 'light-' + shape + '-') + (st || 'on') + '.svg';
    if (kind === 'smoke') return (shape === 'detector' ? 'smoke-det-' : 'smoke-') + (st || 'ok') + '.svg';
    if (kind === 'vacuum') return (shape === 'dshape' ? 'vacuum-d' : 'vacuum') + (blueyNow() ? '-bluey' : '') + '.svg';
    if (kind === 'motion') return shape === 'none' ? null : (shape === 'paws' ? 'bluey-trail-' : 'trail-') + 'straight-walk.svg';
    return null;
  };
  PH.mapIconShape = function (kind, choice) {
    if (choice && choice !== 'auto') return choice;
    if (kind === 'motion') return blueyNow() ? 'paws' : 'footprints';
    if (kind === 'smoke') return 'puff';
    if (kind === 'vacuum') return 'round';
    return choice;
  };
  function themeNow() { return document.documentElement.dataset.theme === 'bluey' ? 'bluey' : 'marauder'; }
  // the pictures a floor uses in this theme (🔑 → Floors → Pictures): floor.art = { marauder: { day, night }, bluey: { day, night } }
  function picksOf(floor) { var p = floor && floor.art && floor.art[themeNow()]; return p && (p.day || p.night) ? p : null; }
  // every picture that ships with the map, for the pickers; view = the part of it that is the house (cropped like the built-in floors)
  var PICTURES = [];
  var PIC_VIEW = {};
  Object.keys(ART).forEach(function (k) {
    var a = ART[k], b = a.bluey || {};
    PICTURES.push([a.base, 'Parchment ' + a.name + ' (day)'], [a.night, 'Parchment ' + a.name + ' (night)']);
    if (b.base) PICTURES.push([b.base, 'Cartoon ' + a.name + ' (day)'], [b.night, 'Cartoon ' + a.name + ' (night)']);
    PIC_VIEW[a.base] = a.view || null; if (b.base) PIC_VIEW[b.base] = b.view || null;
  });
  PH.MAP_PICTURES = PICTURES;
  var picked = {};
  function artOf(floor) {
    var a = floor && floor.builtin ? (ART[floor.builtin] || ART['first-floor']) : null;
    if (a && a.bluey && themeNow() === 'bluey') a = a._bluey || (a._bluey = Object.assign({}, a, a.bluey, { theme: 'bluey' }));
    var p = a && picksOf(floor);
    if (!p) return a;
    var key = floor.builtin + '|' + themeNow() + '|' + (p.day || '') + '|' + (p.night || '');
    if (picked[key]) return picked[key];
    var o = Object.assign({}, a);
    if (p.day && p.day !== a.base) {
      o.base = o.paper = o.ink = p.day;
      o.view = PIC_VIEW.hasOwnProperty(p.day) ? PIC_VIEW[p.day] : null;
    }
    if (p.night) o.night = p.night;
    return (picked[key] = o);
  }
  // a floor of your own: its picture, or the one picked for this theme
  function dayPic(floor) { var p = picksOf(floor); return (p && p.day) || floor.image; }
  function nightPic(floor) { var p = picksOf(floor); return (p && p.night) || floor.night; }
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

  // things the family can add to a floor themselves (✎ on the map → ＋ Add)
  var XKINDS = {
    light: { label: '💡 Light', icon: '💡', domains: ['light', 'switch', 'input_boolean'] },
    switch: { label: '🔌 Switch or plug', icon: '🔌', domains: ['switch', 'input_boolean', 'fan', 'light'] },
    motion: { label: '👣 Motion sensor', icon: '👣', domains: ['binary_sensor'] },
    smoke: { label: '🔥 Smoke or gas alarm', icon: '🔥', domains: ['binary_sensor'] },
    door: { label: '🚪 Door or window', icon: '🚪', domains: ['binary_sensor', 'cover', 'lock'] },
    temperature: { label: '🌡 Temperature', icon: '🌡', domains: ['sensor', 'climate'] },
    humidity: { label: '💧 Humidity', icon: '💧', domains: ['sensor'] },
    sensor: { label: '📟 Any other sensor', icon: '📟', domains: ['sensor', 'binary_sensor', 'input_number', 'input_select', 'weather', 'media_player', 'climate', 'vacuum', 'person', 'device_tracker'] }
  };
  PH.MAP_XKINDS = XKINDS;

  PH.register('marauders-map', {
    card: false,
    label: 'House Map',
    options: [
      { key: 'floor', label: 'Floor', type: 'select', choices: function (ctx) {
        return [['', 'All floors (buttons to switch, starts on the Ground Floor)']].concat(PH.mapFloors(ctx.store.config).map(function (f) { return [f.id, 'Only ' + f.name]; }));
      } },
      { key: 'split', label: 'All floors at once', type: 'select', choices: [['', 'No: one floor at a time'], ['side', 'Yes: side by side'], ['stack', 'Yes: one above the other']] },
      { key: 'thresholds', label: 'Hot above / cold below (°C), humid above (%)', type: 'thresholds' },
      { key: 'stretch', label: 'Stretch the map to fill its space (off: keep its shape)', type: 'bool', default: true },
      { key: 'followMotion', label: 'Switch to the floor where someone moves', type: 'bool', default: true },
      { key: 'intro', label: 'Ink the map in when it opens', type: 'bool', default: true },
      { key: 'spells', label: 'Show the spells (🔑 → Spells)', type: 'bool', default: true },
      { key: 'people', label: 'Show the family’s faces (home, or minutes to home)', type: 'bool', default: true },
      { key: 'energy', label: 'Power now, shown above the map (a sensor in W or kW)', type: 'entity', domain: 'sensor' },
      { key: 'editable', label: 'Show the ✎ button (grown-ups move and add sensors on the map)', type: 'bool', default: true }
    ],
    create: function (el, cfg, ctx) {
      var base = cfg.assets || 'map/';
      var th = Object.assign({ hot: 25, cold: 18, humid: 65 }, (ctx.store.config.settings || {}).thresholds, cfg.thresholds);
      var everyFloor = PH.mapFloors(ctx.store.config), allFloors = PH.themeFloors(ctx.store.config);
      // every floor at once: one map per floor, side by side or one above the other
      if (cfg.split && !cfg.floor && allFloors.length > 1) {
        el.classList.add('mmap-split', 'split-' + (cfg.split === 'stack' ? 'stack' : 'side'));
        // side by side on a screen turned upright: put the floors one above the other instead
        if (cfg.split !== 'stack') {
          var upright = function () { el.classList.toggle('auto-stack', el.clientHeight > el.clientWidth * 1.05); };
          if (window.ResizeObserver) new ResizeObserver(upright).observe(el);
          window.addEventListener('resize', upright);
          setTimeout(upright, 0);
        }
        var def = PH.modules['marauders-map'];
        var subs = allFloors.map(function (f, i) {
          var pane = U.el('div', 'ph-marauders-map mmap-pane');
          el.appendChild(pane);
          return def.create(pane, Object.assign({}, cfg, { split: '', floor: f.id, followMotion: false, spells: i === 0 && cfg.spells !== false }), ctx);
        });
        var each = function (fn) { return function () { var a = arguments; subs.forEach(function (x) { if (x && x[fn]) x[fn].apply(x, a); }); }; };
        return { update: each('update'), onShow: each('onShow'), destroy: each('destroy') };
      }
      // one chosen floor, or all of them with buttons
      var floors = cfg.floor ? everyFloor.filter(function (f) { return f.id === cfg.floor; }) : allFloors;
      if (!floors.length) floors = allFloors;
      var movers = {}, extras = [], editing = false, draft = null, editBar = null, panelEl = null;
      var dockPrefix = '', seq = 0, cur = null, R = {}, map, sky, stars, owl, critter, watch = {}, doors = [], devices = [], furn = null;
      var intro = cfg.intro !== false && !reducedMotion();
      var inkT = [];

      // a bar above the map (spells on the left, floor buttons on the right), so nothing covers walls or doors
      var bar = U.el('div', 'mmap-bar');
      var tabs = U.el('div', 'mmap-floors');
      var stage = U.el('div', 'mmap-stage');
      el.appendChild(bar);
      el.appendChild(stage);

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
      // copies of the map's furniture, drawn on top of the robot vacuum so it slides under tables and sofas
      function furnitureLayer(art) {
        var box = U.el('div', 'mmap-furn');
        art.furniture.forEach(function (r) {
          var piece = U.el('div', 'mmap-furn-piece');
          piece.style.left = r[0] / art.w * 100 + '%'; piece.style.top = r[1] / art.h * 100 + '%';
          piece.style.width = r[2] / art.w * 100 + '%'; piece.style.height = r[3] / art.h * 100 + '%';
          [[art.base, 'f-base'], [art.night, 'f-night']].forEach(function (s) {
            if (!s[0]) return;
            var i = U.el('img', s[1]);
            i.alt = ''; i.draggable = false; i.src = A(s[0]);
            i.style.width = art.w / r[2] * 100 + '%'; i.style.height = art.h / r[3] * 100 + '%';
            i.style.left = -r[0] / r[2] * 100 + '%'; i.style.top = -r[1] / r[3] * 100 + '%';
            piece.appendChild(i);
          });
          box.appendChild(piece);
        });
        map.appendChild(box);
        return box;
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

      // ── doors (drawn open or shut from their sensors) and appliances (glow or spin while they work) ──
      var SVGNS = 'http://www.w3.org/2000/svg';
      function svgEl(tag, attrs, parent) {
        var e = document.createElementNS(SVGNS, tag);
        Object.keys(attrs || {}).forEach(function (a) { e.setAttribute(a, attrs[a]); });
        if (parent) parent.appendChild(e);
        return e;
      }
      function pick(saved, defaults, k) { return saved && Object.prototype.hasOwnProperty.call(saved, k) ? saved[k] : defaults[k]; }
      function since(st) {
        var t = st && Date.parse(st.last_changed);
        if (!t) return '';
        var m = Math.round((Date.now() - t) / 60000);
        return m < 1 ? ' just now' : m < 60 ? ' for ' + m + ' min' : ' for ' + Math.round(m / 60) + ' h';
      }
      function tellState(name, id, words) {
        var st = ctx.state(id);
        if (!id) return;
        if (U.missing(st)) { ctx.toast(name + ': ' + id + ' is not in Home Assistant yet'); return; }
        ctx.toast(name + ' ' + words(st) + since(st));
      }
      function buildDoors(floor, art) {
        doors = [];
        if (!art || !art.doors) return;
        var svg = svgEl('svg', { viewBox: '0 0 ' + art.w + ' ' + art.h, 'class': 'mmap-doors', preserveAspectRatio: 'none' });
        Object.keys(art.doors).forEach(function (k) {
          var d = art.doors[k], id = pick(floor.doors, art.doorSensors, k);
          var g = svgEl('g', { 'class': 'mmap-door door-' + d.kind }, svg), o = { id: id, d: d, g: g };
          if (d.kind === 'swing') {
            var hx = d.hinge[0], hy = d.hinge[1], L = d.length, rad = Math.PI / 180;
            var c = [hx + L * Math.cos(d.closed * rad), hy + L * Math.sin(d.closed * rad)];
            var op = [hx + L * Math.cos(d.open * rad), hy + L * Math.sin(d.open * rad)];
            var sweep = d.open > d.closed ? 1 : 0;
            svgEl('path', { 'class': 'd-wedge', d: 'M' + hx + ' ' + hy + 'L' + c.join(' ') + 'A' + L + ' ' + L + ' 0 0 ' + sweep + ' ' + op.join(' ') + 'Z' }, g);
            svgEl('path', { 'class': 'd-arc', d: 'M' + c.join(' ') + 'A' + L + ' ' + L + ' 0 0 ' + sweep + ' ' + op.join(' ') }, g);
            o.leaf = svgEl('rect', { 'class': 'd-leaf', x: hx, y: hy - 2.5, width: L, height: 5, rx: 1 }, g);
            o.leaf.style.transformOrigin = hx + 'px ' + hy + 'px';
            svgEl('circle', { 'class': 'd-hinge', cx: hx, cy: hy, r: 3.2 }, g);
            o.hit = svgEl('circle', { 'class': 'd-hit', cx: hx + L * 0.45, cy: hy - L * 0.25 * (d.open < 0 ? 1 : -1), r: L * 0.75 }, g);
          } else {
            var t = d.track, x0 = t[0], y0 = t[1], x1 = t[2], y1 = t[3], mid = (x0 + x1) / 2, hh = (y1 - y0) / 2;
            // the right-hand panel slides left, over the fixed left-hand one
            o.gap = svgEl('rect', { 'class': 'd-gap', x: x1 - d.slide + 2, y: y0 - 4, width: d.slide - 4, height: y1 - y0 + 26, rx: 8 }, g);
            svgEl('rect', { 'class': 'd-panel', x: x0, y: y0 + hh, width: mid - x0 + 2, height: hh - 1 }, g);
            o.leaf = svgEl('rect', { 'class': 'd-panel d-move', x: mid - 2, y: y0 + 1, width: x1 - mid + 2, height: hh - 1 }, g);
            o.hit = svgEl('rect', { 'class': 'd-hit', x: x0, y: y0 - 20, width: x1 - x0, height: y1 - y0 + 40 }, g);
          }
          o.hit.addEventListener('click', function () {
            var win = d.shutter && art.windows && art.windows[d.shutter], sid = win && pick(floor.shutters, art.shutters, d.shutter);
            if (sid) { shutterPanel(d.name, sid, o.id); return; }
            tellState(d.name, o.id, function (st) { return st.state === 'on' ? 'is open' : 'is shut'; });
          });
          doors.push(o);
        });
        map.appendChild(svg);
      }
      // the dock station, seen from above: the ramp and mop tray in front, the clean and dirty water tanks at the back (against the wall)
      function stationSvg(facing) {
        // drawn with its back to the right; 'up' turns it so the back (the tanks) is against a wall below it
        var up = facing === 'up';
        return '<svg viewBox="' + (up ? '0 0 64 40' : '0 0 40 64') + '" class="dk-svg" aria-hidden="true">' + (up ? '<g transform="translate(64 0) rotate(90)">' : '<g>') +
          '<rect class="dk-body" x="3" y="2" width="35" height="60" rx="7"/>' +
          '<rect class="dk-ramp" x="5" y="10" width="13" height="44" rx="4"/>' +
          '<path class="dk-ridge" d="M7 18h9M7 24h9M7 30h9M7 36h9M7 42h9M7 48h9"/>' +
          '<g class="dk-tank clean"><rect class="dk-tbox" x="20" y="5" width="15" height="25" rx="3.5"/>' +
          '<clipPath id="dkc' + seq + '"><rect x="21.5" y="6.5" width="12" height="22" rx="2.5"/></clipPath>' +
          '<rect class="dk-water" clip-path="url(#dkc' + seq + ')" x="21" y="6" width="13" height="23"/>' +
          '<path class="dk-drop" d="M27.5 12.5c2.4 3 3.4 4.6 3.4 6.2a3.4 3.4 0 0 1-6.8 0c0-1.6 1-3.2 3.4-6.2z"/></g>' +
          '<g class="dk-tank dirty"><rect class="dk-tbox" x="20" y="34" width="15" height="25" rx="3.5"/>' +
          '<clipPath id="dkd' + seq + '"><rect x="21.5" y="35.5" width="12" height="22" rx="2.5"/></clipPath>' +
          '<rect class="dk-water" clip-path="url(#dkd' + (seq++) + ')" x="21" y="35" width="13" height="23"/>' +
          '<path class="dk-swirl" d="M24 46c2-3 5-3 7 0M24 50c2-3 5-3 7 0"/></g>' +
          '<circle class="dk-led" cx="11.5" cy="6.5" r="2.2"/>' +
          '<path class="dk-dry" d="M8 20q2 -3 4 0t4 0M8 31q2 -3 4 0t4 0M8 42q2 -3 4 0t4 0"/>' +
          '</g></svg>';
      }
      function buildDevices(floor, art) {
        devices = [];
        if (!art || !art.devices) return;
        Object.keys(art.devices).forEach(function (k) {
          var d = art.devices[k], id = pick(floor.devices, art.deviceEntities, k), o = { id: id, d: d };
          o.power = art.power ? pick(floor.power, art.power, k) : null;
          if (!id && !o.power) return;
          var X = function (x) { return x / art.w * 100; }, Y = function (y) { return y / art.h * 100; };
          if (d.kind === 'vacuum') {
            if (d.station) {
              var sb = d.station;
              o.station = U.el('div', 'mmap-dock mmap-tap');
              o.station.innerHTML = stationSvg(sb[4]);
              o.station.style.left = X(sb[0]) + '%'; o.station.style.top = Y(sb[1]) + '%';
              o.station.style.width = X(sb[2]) + '%'; o.station.style.height = Y(sb[3]) + '%';
              o.chip = U.el('div', 'mmap-dockchip');
              if (sb[4] === 'up') { o.chip.style.left = X(d.dock[0]) + '%'; o.chip.style.top = Y(d.dock[1] - 22) + '%'; o.chip.classList.add('above'); }
              else { o.chip.style.left = X(sb[0] - sb[2] * 0.6) + '%'; o.chip.style.top = Y(sb[1] + sb[3] / 2 + 4) + '%'; }
              map.appendChild(o.station); map.appendChild(o.chip);
              o.station.addEventListener('click', function () { vacuumPanel(o, floor); });
              o.chip.addEventListener('click', function () { vacuumPanel(o, floor); });
            }
            o.el = img(PH.mapIconFile('vacuum', PH.mapIconShape('vacuum', (floor.icons || {})[k])), X(d.dock[0]), Y(d.dock[1]), 2.1, 'mmap-tap mmap-vacuum');
            if (furn) { map.insertBefore(o.el, furn); o.el.classList.add('under'); }   // the furniture layer sits above the robot
            o.floor = floor;
            o.path = d.path.map(function (p) { return { left: X(p[0]) + '%', top: Y(p[1]) + '%' }; });
            o.live = vacuumLive(floor, art, o);
          } else {
            o.el = U.el('div', 'mmap-dev dev-' + d.kind);
            var b = d.box;
            o.el.style.left = X(b[0]) + '%'; o.el.style.top = Y(b[1]) + '%';
            o.el.style.width = X(b[2]) + '%'; o.el.style.height = Y(b[3]) + '%';
            o.el.appendChild(U.el('i', 'dev-glow'));
            if (d.kind === 'heater') for (var i = 0; i < 3; i++) o.el.appendChild(U.el('i', 'dev-wave w' + i));
            o.el.appendChild(U.el('b', 'dev-q', '?'));
            map.appendChild(o.el);
            if (d.drum) {
              o.drum = U.el('i', 'mmap-drum');
              o.drum.style.left = X(d.drum[0]) + '%'; o.drum.style.top = Y(d.drum[1]) + '%';
              map.appendChild(o.drum);
            }
          }
          o.el.classList.add('mmap-tap');
          o.el.addEventListener('click', function () {
            if (o.power) { switchPower(o); return; }
            if (d.kind === 'vacuum' && id) { vacuumPanel(o, floor); return; }
            if (d.kind === 'tv' && /^(media_player|switch|light|input_boolean|remote)\./.test(id || '')) { switchTv(o); return; }
            tellState(d.name, id, function (st) {
              var s = String(st.state).replace(/_/g, ' '), a = st.attributes || {};
              if (d.kind === 'heater' && a.current_temperature != null) s += ', ' + a.current_temperature + '° now' + (a.temperature != null ? ', set to ' + a.temperature + '°' : '');
              return 'is ' + s;
            });
          });
          devices.push(o);
        });
      }
      // ── sunlight: through each window that faces the sun, while its shutter is open ──
      var sunlit = null;
      function buildSun(floor, art) {
        sunlit = null;
        if (!art || !art.windows) return;
        var svg = svgEl('svg', { viewBox: '0 0 ' + art.w + ' ' + art.h, 'class': 'mmap-sunlight', preserveAspectRatio: 'none' });
        var defs = svgEl('defs', {}, svg), uid = 'sun' + (++seq);
        var clip = svgEl('clipPath', { id: uid + 'c' }, defs), ins = art.inside;
        svgEl('rect', { x: ins[0], y: ins[1], width: ins[2], height: ins[3] }, clip);
        var g = svgEl('g', { 'clip-path': 'url(#' + uid + 'c)' }, svg);
        sunlit = { svg: svg, wins: [] };
        Object.keys(art.windows).forEach(function (k, i) {
          var w = art.windows[k], id = pick(floor.shutters, art.shutters, k);
          var grad = svgEl('linearGradient', { id: uid + i, gradientUnits: 'userSpaceOnUse' }, defs);
          svgEl('stop', { offset: '0', 'stop-color': '#ffd04d', 'stop-opacity': '.42' }, grad);
          svgEl('stop', { offset: '.5', 'stop-color': '#ffd86a', 'stop-opacity': '.2' }, grad);
          svgEl('stop', { offset: '1', 'stop-color': '#ffd25a', 'stop-opacity': '0' }, grad);
          var beam = svgEl('polygon', { 'class': 'sun-beam', fill: 'url(#' + uid + i + ')' }, g);
          // a closed shutter: slats over the window
          var len = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]), horiz = w.inward[1] !== 0;
          var sh = svgEl('rect', { 'class': 'sun-shutter', x: Math.min(w.from[0], w.to[0]) - (horiz ? 0 : 9), y: Math.min(w.from[1], w.to[1]) - (horiz ? 9 : 0),
            width: horiz ? len : 9, height: horiz ? 9 : len }, svg);
          sunlit.wins.push({ w: w, id: id, beam: beam, grad: grad, shutter: sh });
        });
        map.appendChild(svg);
      }
      function shutterOpen(id) {
        var st = ctx.state(id);
        if (!id || U.missing(st)) return 1;          // no shutter (yet): the window is open
        var pos = parseFloat((st.attributes || {}).current_position);
        if (!isNaN(pos)) return Math.max(0, Math.min(1, pos / 100));
        return st.state === 'closed' ? 0 : 1;
      }
      function updateSun() {
        if (!sunlit) return;
        var s = ctx.state('sun.sun'), up = !!s && s.state === 'above_horizon' && !isNight();   // the night picture: no sunbeams
        var az = s ? parseFloat(s.attributes.azimuth) : NaN, el = s ? parseFloat(s.attributes.elevation) : NaN;
        if (isNaN(el)) el = 35;
        var rad = Math.PI / 180, gdx = Math.sin(az * rad), gdy = -Math.cos(az * rad);   // the way the light travels (south is up)
        // the rays come from the sun drawn above the house: the same place as the sky picture puts it
        var art = artOf(cur), b = skyBucket(), dx = gdx, dy = gdy;
        if (art && art.sunPath && b && b.indexOf('day_') === 0) {
          var t = +b.slice(4) / 8, sp = art.sunPath;
          var sx = sp.x0 + t * (sp.x1 - sp.x0), sy = sp.y - Math.sin(Math.PI * t) * sp.lift;
          var vx = sp.aim[0] - sx, vy = sp.aim[1] - sy, vl = Math.hypot(vx, vy);
          dx = vx / vl; dy = vy / vl;
        }
        // low sun reaches deep into the room, high sun only a little
        var reach = Math.max(120, Math.min(380, 80 / Math.tan(Math.max(4, el) * rad)));
        sunlit.wins.forEach(function (o) {
          var w = o.w, open = shutterOpen(o.id);
          // only windows on the sun's side of the house get any (by the real compass)
          var face = up && !isNaN(az) ? gdx * w.inward[0] + gdy * w.inward[1] : 0;
          o.shutter.style.opacity = (1 - open).toFixed(2);
          var strength = face > 0.12 && !w.noSun ? Math.min(1, 0.45 + face) * open * Math.min(1, Math.max(0.3, el / 10)) : 0;
          o.beam.style.opacity = strength.toFixed(2);
          if (!strength) return;
          var ex = dx * reach, ey = dy * reach, a = w.from, b = w.to;
          o.beam.setAttribute('points', [a, b, [b[0] + ex, b[1] + ey], [a[0] + ex, a[1] + ey]].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '));
          var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          o.grad.setAttribute('x1', mx); o.grad.setAttribute('y1', my);
          o.grad.setAttribute('x2', mx + ex); o.grad.setAttribute('y2', my + ey);
        });
      }

      // ── shutters: a small handle on each window; a tap brings up ▲ ■ ▼ ──
      function buildShutters(floor, art) {
        if (!art || !art.windows) return;
        var svg = svgEl('svg', { viewBox: '0 0 ' + art.w + ' ' + art.h, 'class': 'mmap-shutters', preserveAspectRatio: 'none' });
        var doorWins = {};
        Object.keys(art.doors || {}).forEach(function (k) { if (art.doors[k].shutter) doorWins[art.doors[k].shutter] = 1; });
        Object.keys(art.windows).forEach(function (k) {
          var w = art.windows[k], id = pick(floor.shutters, art.shutters, k);
          if (!id) return;
          var len = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]), horiz = w.inward[1] !== 0;
          var x = Math.min(w.from[0], w.to[0]), y = Math.min(w.from[1], w.to[1]);
          var g = svgEl('g', { 'class': 'mmap-shutter' }, svg);
          // the whole window strip is tappable (the sliding door's own tap covers its strip)
          if (!doorWins[k]) svgEl('rect', { 'class': 's-hit', x: x - (horiz ? 0 : 16), y: y - (horiz ? 16 : 0), width: horiz ? len : 32, height: horiz ? 32 : len }, g);
          // the control sits on the wall just to the right of the window (below it, for a window in a side wall),
          // like a real shutter switch; its own tap area, so it works even beside the sliding door
          var depth = w.wall || 9;                                  // half the wall's thickness, from the inside edge
          var mx, my;
          if (horiz) { mx = Math.max(w.from[0], w.to[0]) + 14; my = w.from[1] - w.inward[1] * depth; }
          else { mx = w.from[0] - w.inward[0] * depth; my = Math.max(w.from[1], w.to[1]) + 14; }
          svgEl('circle', { 'class': 's-pad', cx: mx, cy: my, r: 22 }, g);
          svgEl('rect', { 'class': 's-knob', x: mx - 8, y: my - 10, width: 16, height: 20, rx: 4 }, g);
          svgEl('path', { 'class': 's-glyph', d: 'M' + (mx - 4) + ' ' + (my - 1.5) + 'l4 -5l4 5zM' + (mx - 4) + ' ' + (my + 1.5) + 'l4 5l4 -5z' }, g);
          g.addEventListener('click', function () { shutterPanel(w.name, id); });
        });
        map.appendChild(svg);
      }
      var panel = null;       // the open shutter controls, kept up to date while open
      function shutterWords(id) {
        var st = ctx.state(id);
        if (U.missing(st)) return id + ' is not in Home Assistant yet';
        var pos = (st.attributes || {}).current_position, s = String(st.state);
        return 'Shutter ' + (s === 'opening' ? 'going up' : s === 'closing' ? 'going down' : s === 'open' ? 'up' : s === 'closed' ? 'down' : s) +
          (pos != null && s !== 'closed' && s !== 'open' ? ' · ' + pos + '% open' : pos != null && s === 'open' && pos < 100 ? ' · ' + pos + '% open' : '');
      }
      function shutterPanel(name, id, doorId) {
        if (panel) panel.close();
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment mmap-shutterbox');
        box.appendChild(U.el('h2', null, name));
        var line = U.el('p', 'sb-state'), door = doorId ? U.el('p', 'sb-door') : null;
        box.appendChild(line);
        if (door) box.appendChild(door);
        var bar = U.el('div', 'sb-bar'), fill = U.el('i');
        bar.appendChild(fill);
        box.appendChild(bar);
        var row = U.el('div', 'ph-modal-buttons sb-buttons');
        function go(svc, label, words) {
          var b = U.el('button', 'ph-btn sb-' + svc, label);
          b.onclick = function (e) {
            e.stopPropagation();
            if (U.missing(ctx.state(id))) { ctx.toast(id + ' is not in Home Assistant yet'); return; }
            ctx.call('cover', svc + '_cover', {}, { entity_id: id }).then(function () {
              if (!words) return;
              var me = ctx.me;
              ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: words + ' the ' + name.toLowerCase() + ' shutter' });
            }, function () {});
          };
          row.appendChild(b);
        }
        go('open', '▲ Up', 'raised'); go('stop', '■ Stop'); go('close', '▼ Down', 'lowered');
        var done = U.el('button', 'ph-btn ghost', 'Close');
        row.appendChild(done);
        box.appendChild(row);
        back.appendChild(box);
        function close() { back.remove(); if (panel && panel.id === id) panel = null; }
        done.onclick = close;
        back.onclick = function (e) { if (e.target === back) close(); };
        document.body.appendChild(back);
        panel = { id: id, door: doorId, close: close, paint: function () {
          line.textContent = shutterWords(id);
          var st = ctx.state(id), pos = st ? parseFloat((st.attributes || {}).current_position) : NaN;
          if (isNaN(pos)) pos = st && st.state === 'closed' ? 0 : 100;
          fill.style.width = (U.missing(st) ? 0 : pos) + '%';
          box.classList.toggle('moving', !!st && (st.state === 'opening' || st.state === 'closing'));
          if (door) { var ds = ctx.state(doorId); door.textContent = U.missing(ds) ? '' : 'Door ' + (ds.state === 'on' ? 'open' : 'shut') + since(ds); }
        } };
        panel.paint();
      }

      // the TV: a tap asks, then turns it on or off
      function switchTv(o) {
        var st = ctx.state(o.id);
        if (U.missing(st)) { ctx.toast(o.d.name + ': ' + o.id + ' is not in Home Assistant yet'); return; }
        var isOn = working('tv', st), dom = o.id.split('.')[0];
        PH.ask(o.d.name + (isOn ? ' is on' : ' is off'), isOn ? 'Turn it off?' : 'Turn it on?',
          [{ label: isOn ? 'Turn off' : 'Turn on', value: true, cls: isOn ? 'danger' : '' }]).then(function (yes) {
          if (!yes) return;
          var svc = isOn ? 'turn_off' : 'turn_on';
          ctx.call(dom === 'media_player' || dom === 'remote' ? dom : 'homeassistant', svc, {}, { entity_id: o.id }).then(function () {
            var me = ctx.me;
            ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: 'turned the TV ' + (isOn ? 'off' : 'on') });
          }, function () {});
        });
      }

      // ── the robot vacuum's live position (when it has been calibrated in 🔑 → Floors) ──
      function vacuumLive(floor, art, o) {
        var c = floor.vacuum || {}, xf = PH.mapVacuumTransform(c.points);
        if (!xf || !o.id) return null;
        var svg = svgEl('svg', { viewBox: '0 0 ' + art.w + ' ' + art.h, 'class': 'mmap-vtrail', preserveAspectRatio: 'none' });
        var line = svgEl('polyline', { points: '' }, svg);
        map.insertBefore(svg, o.el);
        return { xf: xf, src: c.source || o.id, every: Math.max(1, +c.every || 3) * 1000, art: art, line: line, pts: [], last: 0, failed: 0, busy: false };
      }
      var PARKED = { docked: 1, charging: 1, unavailable: 1, unknown: 1 };
      function vacuumTick(force) {
        devices.forEach(function (o) {
          var L = o.live;
          if (!L) return;
          var st = ctx.state(o.id), parked = U.missing(st) || PARKED[st.state];
          if (parked) {
            if (L.pts.length) { L.pts = []; L.line.setAttribute('points', ''); }
            if (L.on) { L.on = false; o.el.classList.remove('live'); o.el.style.left = o.path[0].left; o.el.style.top = o.path[0].top; }
            return;
          }
          var now = Date.now();
          if (L.busy || (now - L.failed < 60000) || (!force && now - L.last < L.every)) return;
          L.busy = true; L.last = now;
          PH.vacuumPosition(ctx, o.id, L.src, true).then(function (q) {
            L.busy = false;
            var p = L.xf(q.x, q.y), a = L.art;
            p = [Math.max(0, Math.min(a.w, p[0])), Math.max(0, Math.min(a.h, p[1]))];
            if (o.anim) { o.anim.cancel(); o.anim = null; }
            if (!L.on) { L.on = true; o.el.classList.add('live'); }
            o.el.style.transitionDuration = Math.min(L.every, 6000) + 'ms';
            o.el.style.left = (p[0] / a.w * 100) + '%'; o.el.style.top = (p[1] / a.h * 100) + '%';
            var lp = L.pts[L.pts.length - 1];
            if (!lp || Math.hypot(lp[0] - p[0], lp[1] - p[1]) > 4) {
              L.pts.push(p);
              if (L.pts.length > 800) L.pts.shift();
              L.line.setAttribute('points', L.pts.map(function (z) { return z[0].toFixed(0) + ',' + z[1].toFixed(0); }).join(' '));
            }
          }, function (e) {
            // not a Roborock (or HA too old): wander the drawn path instead, and try again in a minute
            L.busy = false; L.failed = Date.now();
            if (L.on) { L.on = false; o.el.classList.remove('live'); }
            console.warn('robot position:', e && e.message);
            updateThings();
          });
        });
      }
      ctx.every(function () { if (map) vacuumTick(); }, 1000);

      // ── the dock and the robot's state on the map ──
      function paintDock(o, miss) {
        var parts = PH.roborock.parts(ctx, o.id, o.floor && o.floor.dock), i = PH.roborock.info(ctx, o.id, parts);
        o.info = i;
        o.el.classList.toggle('returning', !miss && i.returning);
        o.el.classList.toggle('lowbat', i.battery != null && i.battery < 20);
        if (!o.station) return;
        var c = o.station.classList;
        c.toggle('unknown', miss);
        c.toggle('clean-low', !!i.cleanLow); c.toggle('dirty-full', !!i.dirtyFull);
        c.toggle('no-clean', !i.hasClean); c.toggle('no-dirty', !i.hasDirty);
        c.toggle('drying', !!i.drying); c.toggle('error', !!i.dockError);
        c.toggle('charging', !miss && (i.charging || (i.docked && i.battery != null && i.battery < 100)));
        c.toggle('busy', !miss && i.cleaning);
        var bits = [];
        if (i.dockError || i.vacError) bits.push('⚠️');
        if (i.cleanLow) bits.push('💧');
        if (i.dirtyFull) bits.push('🪣');
        if (i.fluidLow) bits.push('🧴');
        if (i.drying) bits.push('〰️');
        if (i.battery != null && !miss && !(i.docked && i.battery >= 100 && !bits.length)) bits.push((i.charging || (i.docked && i.battery < 100) ? '⚡' : '🔋') + i.battery + '%');
        if (i.cleaning && i.progress != null && isFinite(i.progress)) bits.push(Math.round(i.progress) + '%✓');
        o.chip.textContent = bits.join(' ');
        o.chip.classList.toggle('alert', i.attention);
        o.chip.style.display = bits.length ? '' : 'none';
      }
      // a tap on the robot or its dock: everything about it, and the buttons
      function vacuumPanel(o, floor) {
        var st = ctx.state(o.id);
        if (U.missing(st)) { ctx.toast('Robot vacuum: ' + o.id + ' is not in Home Assistant yet'); return; }
        var parts = PH.roborock.parts(ctx, o.id, floor && floor.dock), i = PH.roborock.info(ctx, o.id, parts);
        var box = U.el('div', 'vp-box');
        var head = U.el('div', 'vp-head');
        head.appendChild(U.el('div', 'vp-status', (i.vacError ? '⚠️ ' : i.cleaning ? '🧹 ' : i.returning ? '🏠 ' : i.docked ? '🔌 ' : '🤖 ') + i.status.charAt(0).toUpperCase() + i.status.slice(1)));
        if (i.battery != null) {
          var bat = U.el('div', 'vp-bat' + (i.battery < 20 ? ' low' : '')), fill = U.el('i'); fill.style.width = i.battery + '%';
          bat.appendChild(fill); bat.appendChild(U.el('span', null, (i.charging ? '⚡ ' : '') + i.battery + '%'));
          head.appendChild(bat);
        }
        box.appendChild(head);
        function line(icon, label, value, bad) {
          var r = U.el('div', 'vp-line' + (bad ? ' bad' : ''));
          r.appendChild(U.el('span', 'vp-ic', icon)); r.appendChild(U.el('span', 'vp-lab', label)); r.appendChild(U.el('b', null, value));
          box.appendChild(r);
        }
        if (i.vacError) line('⚠️', 'Robot', i.vacError, true);
        if (i.cleaning) {
          if (i.progress != null && isFinite(i.progress)) line('📈', 'Progress', Math.round(i.progress) + '%');
          if (i.area) line('📐', 'Cleaned', i.area);
          if (i.time) line('⏱', 'Time', i.time);
        }
        box.appendChild(U.el('h3', 'vp-sub', '🏠 Dock station'));
        if (i.dockError) line('⚠️', 'Dock', i.dockError, true);
        if (i.hasClean) line('💧', 'Clean water tank', i.cleanLow ? 'Empty: fill it up' : 'OK', i.cleanLow);
        if (i.hasDirty) line('🪣', 'Dirty water tank', i.dirtyFull ? 'Full: empty it' : 'OK', i.dirtyFull);
        if (parts.fluid) line('🧴', 'Cleaning fluid', i.fluidLow ? 'Running out' : 'OK', i.fluidLow);
        if (parts.drying) line('〰️', 'Mop drying', i.drying ? 'Drying' + (i.dryLeft ? ' · ' + i.dryLeft + ' left' : '') : 'Off');
        if (parts.mop) line('🧽', 'Mop', i.mop ? 'Attached' : 'Not attached');
        if (!i.hasClean && !i.hasDirty && !parts.dockError) box.appendChild(U.el('p', 'ph-muted', 'No dock sensors found for ' + o.id + '. Pick them in 🔑 → Floors → 🏠 Dock station.'));
        // brushes and filters: hours left, the ones running out first
        var care = [['mainBrush', 'Main brush'], ['sideBrush', 'Side brush'], ['filter', 'Filter'], ['sensors', 'Sensors'], ['dockBrush', 'Dock brush'], ['strainer', 'Dock strainer']]
          .filter(function (c) { return parts[c[0]] && !U.missing(ctx.state(parts[c[0]])); })
          .map(function (c) { var s = ctx.state(parts[c[0]]); return [c[1], parseFloat(s.state), s.attributes.unit_of_measurement || 'h']; });
        if (care.length) {
          box.appendChild(U.el('h3', 'vp-sub', '🧰 Care'));
          var cw = U.el('div', 'vp-care');
          care.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (c) {
            var hrs = c[2] === 's' ? c[1] / 3600 : c[2] === 'min' ? c[1] / 60 : c[1];
            cw.appendChild(U.el('span', 'vp-chip' + (hrs < 10 ? ' bad' : ''), c[0] + ' ' + Math.round(hrs) + ' h'));
          });
          box.appendChild(cw);
        }
        var btns = [];
        if (i.cleaning) btns.push({ label: '⏸ Pause', value: 'pause' }); else btns.push({ label: '▶️ Clean', value: 'start' });
        if (!i.docked) btns.push({ label: '🏠 Go home', value: 'return_to_base', cls: 'ghost' });
        btns.push({ label: '🔔 Find it', value: 'locate', cls: 'ghost' });
        if (i.dockError && parts.resolve) btns.push({ label: '🔧 Resolve dock error', value: 'resolve', cls: 'ghost' });
        ctx.ask(o.d.name, box, btns).then(function (v) {
          if (!v) return;
          var done = v === 'resolve' ? ctx.call('button', 'press', {}, { entity_id: parts.resolve }) : ctx.call('vacuum', v, {}, { entity_id: o.id });
          done.then(function () {
            var me = ctx.me, what = { start: 'started the robot vacuum', pause: 'paused the robot vacuum', return_to_base: 'sent the robot vacuum home', locate: 'looked for the robot vacuum', resolve: 'cleared the dock error' }[v];
            ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: what });
          }, function () {});
        });
      }

      // washer and dryer: a tap asks, then turns the power switch on or off
      function switchPower(o) {
        var st = ctx.state(o.power);
        if (U.missing(st)) { ctx.toast(o.d.name + ': ' + o.power + ' is not in Home Assistant yet'); return; }
        var isOn = st.state === 'on';
        PH.ask(o.d.name + (isOn ? ' is on' : ' is off'), isOn ? 'Turn it off?' : 'Turn it on?',
          [{ label: isOn ? 'Turn off' : 'Turn on', value: true, cls: isOn ? 'danger' : '' }]).then(function (yes) {
          if (!yes) return;
          ctx.call('homeassistant', 'toggle', {}, { entity_id: o.power }).then(function () {
            var me = ctx.me;
            ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: 'turned the ' + o.d.name.toLowerCase() + (isOn ? ' off' : ' on') });
          }, function () {});
        });
      }
      var BUSY = { on: 1, running: 1, run: 1, washing: 1, wash: 1, drying: 1, dry: 1, rinse: 1, rinsing: 1, spin: 1, spinning: 1 };
      function working(kind, st) {
        if (U.missing(st)) return false;
        var s = String(st.state).toLowerCase(), a = st.attributes || {};
        if (kind === 'heater') return a.hvac_action ? a.hvac_action === 'heating' : (s === 'heat' || s === 'on' || s === 'heating');
        if (kind === 'vacuum') return s === 'cleaning';
        if (kind === 'tv') return s === 'on' || s === 'playing' || s === 'paused' || s === 'idle' || s === 'buffering';
        return !!BUSY[s];
      }
      function updateThings() {
        updateSun();
        if (panel) panel.paint();
        vacuumTick();
        doors.forEach(function (o) {
          var st = ctx.state(o.id), miss = U.missing(st), open = !miss && st.state === 'on';
          o.g.classList.toggle('open', open);
          o.g.classList.toggle('unknown', miss);
          if (o.d.kind === 'swing') o.leaf.style.transform = 'rotate(' + (open ? o.d.open : o.d.closed) + 'deg)';
          else o.leaf.style.transform = open ? 'translateX(' + (-o.d.slide) + 'px)' : '';
        });
        devices.forEach(function (o) {
          var st = ctx.state(o.id), miss = U.missing(st), on = working(o.d.kind, st);
          // no running sensor (yet): the power switch says whether it is working
          var pw = o.power ? ctx.state(o.power) : null;
          if (miss && pw && !U.missing(pw)) { miss = false; on = pw.state === 'on'; st = pw; }
          o.el.classList.toggle('on', on);
          o.el.classList.toggle('unknown', miss);
          o.el.title = o.d.name + (miss ? ' (' + o.id + ')' : ': ' + st.state);
          if (o.drum) o.drum.classList.toggle('on', on);
          if (o.d.kind === 'vacuum') {
            paintDock(o, miss);
            o.el.classList.toggle('error', !miss && st.state === 'error');
            if (on && !o.anim && o.el.animate && !(o.live && (o.live.on || Date.now() - o.live.failed > 60000))) {
              o.anim = o.el.animate(o.path, { duration: 46000, iterations: Infinity, easing: 'linear' });
            } else if (!on && o.anim) { o.anim.cancel(); o.anim = null; }
          }
        });
      }

      var ratio = W / H, view = null;
      function fit() {
        if (!el.isConnected || !map) return;
        var w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        var mw = Math.min(w, h * ratio), mh = mw / ratio;
        if (cfg.stretch !== false) {
          // fill the space (everything on the map is placed in percent), but never squash or pull it out of
          // shape by more than a quarter: on a screen turned upright the map keeps its look and sits in the middle
          var nat = view ? (view[2] - view[0]) / (view[3] - view[1]) : ratio, sr = w / h, MAXS = 1.25;
          var r2 = Math.max(nat / MAXS, Math.min(nat * MAXS, sr));
          if (sr > r2) { mh = h; mw = h * r2; } else { mw = w; mh = w / r2; }
        }
        var v = view;
        if (v) {
          // only part of the picture is shown (the house, without the empty margin round it): the whole map is
          // made bigger and slid so that part fills the space; everything on it still lines up
          var a = artOf(cur), fw = mw / ((v[2] - v[0]) / a.w), fh = mh / ((v[3] - v[1]) / a.h);
          stage.classList.add('cropped');
          map.style.width = fw + 'px'; map.style.height = fh + 'px';
          map.style.left = ((w - mw) / 2 - v[0] / a.w * fw) + 'px'; map.style.top = ((h - mh) / 2 - v[1] / a.h * fh) + 'px';
          map.style.fontSize = Math.max(12, Math.min(fw, fh * a.w / a.h) * 0.0135) + 'px';
          return;
        }
        stage.classList.remove('cropped');
        map.style.left = map.style.top = '';
        map.style.width = mw + 'px'; map.style.height = mh + 'px';
        map.style.fontSize = Math.max(12, Math.min(mw, mh * ratio) * 0.0135) + 'px';
      }
      var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(stage);
      window.addEventListener('resize', fit);

      // icons follow the theme (candles + footprints, or ceiling lights + paw prints) unless the family chose one
      // ── places: where a thing sits (the family can drag it), and the things they added themselves ──
      function pos(key, def) { var p = cur && cur.place && cur.place[key]; return p && p.length === 2 ? p : def; }
      function mover(key, p, els, info) {
        movers[key] = { key: key, x: p[0], y: p[1], els: els, info: info || {} };
        els.forEach(function (e) { e[0].setAttribute('data-mv', key); });
      }
      function moveTo(mv, x, y) {
        mv.x = x; mv.y = y;
        mv.els.forEach(function (e) { e[0].style.left = (x + e[1]) + '%'; e[0].style.top = (y + e[2]) + '%'; });
      }
      function chip(x, y, icon, cls) {
        var c = U.el('div', 'mmap-xchip mmap-tap' + (cls ? ' ' + cls : ''));
        c.style.left = x + '%'; c.style.top = y + '%';
        c.appendChild(U.el('i', null, icon));
        c._v = U.el('span', null, '');
        c.appendChild(c._v);
        map.appendChild(c);
        return c;
      }
      function buildExtras(floor) {
        (floor.extras || []).forEach(function (x) {
          var K = XKINDS[x.kind] || XKINDS.sensor, p = pos('x:' + x.id, [x.x, x.y]), o = { x: x, K: K }, e;
          if (x.kind === 'light') {
            o.shape = PH.lightShape(x.icon, x.entity);
            e = img(PH.mapIconFile('light', o.shape, 'unknown'), p[0], p[1], 3.4, 'mmap-tap mmap-candle lamp-' + o.shape);
          } else if (x.kind === 'motion') {
            o.pre = PH.mapIconShape('motion', x.icon) === 'paws' ? 'bluey-trail-' : 'trail-';
            e = img(null, p[0], p[1], 2.6, 'mmap-trail');
            e.style.transform = 'translate(-50%,-50%) rotate(' + (+x.rotate || 0) + 'deg)';
          } else if (x.kind === 'smoke') {
            o.shape = PH.mapIconShape('smoke', x.icon);
            e = img(PH.mapIconFile('smoke', o.shape, 'unknown'), p[0], p[1], 2.3, 'mmap-tap');
          } else e = chip(p[0], p[1], K.icon, 'x-' + x.kind);
          o.el = e;
          mover('x:' + x.id, p, [[e, 0, 0]], { extra: x, name: x.name || K.label });
          e.addEventListener('click', function () {
            if (editing) return;
            if (x.kind === 'light' || x.kind === 'switch') {
              if (!ctx.state(x.entity)) { ctx.toast((x.entity || 'This') + ' is not in Home Assistant'); return; }
              ctx.call('homeassistant', 'toggle', {}, { entity_id: x.entity });
            } else tellState(x.name || U.name(ctx.state(x.entity), x.entity), x.entity, function (st) { return 'is ' + fmtState(st); });
          });
          extras.push(o);
        });
      }
      function fmtState(st) {
        var u = (st.attributes || {}).unit_of_measurement;
        return isNaN(parseFloat(st.state)) ? String(st.state).replace(/_/g, ' ') : U.fmtNum(st);
      }
      function updateExtra(o) {
        var x = o.x, st = ctx.state(x.entity), miss = U.missing(st), isOn = !miss && /^(on|open|unlocked|opening|home|playing)$/.test(st.state);
        if (x.kind === 'light') { set(o.el, PH.mapIconFile('light', o.shape, miss ? 'unknown' : isOn ? 'on' : 'off')); o.el.classList.toggle('lit', isOn); }
        else if (x.kind === 'smoke') set(o.el, PH.mapIconFile('smoke', o.shape, miss ? 'unknown' : isOn ? 'alarm' : 'ok'));
        else if (x.kind === 'motion') {
          if (isOn && !o.walking) { set(o.el, o.pre + 'straight-walk.svg?x' + x.id + '-' + (++seq)); o.walking = true; }
          else if (!isOn && o.walking) {
            o.walking = false; set(o.el, o.pre + 'straight-fade.svg?x' + x.id + '-' + (++seq));
            clearTimeout(o.fadeT); o.fadeT = setTimeout(function () { if (!o.walking && !editing) set(o.el, null); }, 8000);
          }
        } else {
          o.el.classList.toggle('on', isOn); o.el.classList.toggle('unknown', miss);
          o.el._v.textContent = miss ? '—' : x.kind === 'switch' || x.kind === 'door' ? '' : x.kind === 'temperature' ? U.fmtNum(st, 1) : x.kind === 'humidity' ? U.fmtNum(st, 0) : fmtState(st);
        }
        o.el.title = (x.name || U.name(st, x.entity || '')) + (miss ? '' : ': ' + fmtState(st));
      }

      // ── ✎ editing the map: drag things, tap one to change or delete it, ＋ to add, then Save ──
      // ── characters and plants (from the Floor map builder package: modules/floorplan/life.js) ──
      var life = null;
      function lifeReady() {
        if (PH.FloorLife) return Promise.resolve();
        if (!PH.Mods || !PH.Mods.packages.floorplan) return Promise.reject(new Error('Characters need the Floor map builder module (🔑 → 📦 Modules)'));
        return PH.Mods.loadPackage('floorplan');
      }
      function mountLife(floor, now) {
        if (life) { life.destroy(); life = null; }
        var data = editing && draft ? draft : floor;
        if (!editing && !(floor.actors && floor.actors.length) && !(floor.plants && floor.plants.length)) return;
        var m = map;
        function go() {
          if (map !== m || !PH.FloorLife) return;
          if (life) life.destroy();
          life = PH.FloorLife.mount(m, { actors: data.actors || (data.actors = []), plants: data.plants || (data.plants = []) }, ctx, {
            night: isNight, editing: editing,
            panel: function (title) { var p = editPanel(title); p.classList.add('fp-panelhost'); return p; },
            closePanel: closePanel
          });
          life.map = m;
        }
        if (now && PH.FloorLife) return go();
        lifeReady().then(go, function () { /* the package is off: no characters */ });
      }
      var editBase = null;
      function adminReady() { return PH.Admin ? Promise.resolve() : PH.loadScript('core/admin.js?v=' + PH.VERSION); }
      function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
      function editEnter() {
        PH.family.grownUp(ctx, 'Grown-ups change the map').then(function (m) {
          if (!m) return;
          return adminReady().then(function () {
            editBase = cur; editing = true;
            draft = { place: clone(cur.place), extras: clone(cur.extras || []), rooms: {}, actors: clone(cur.actors || []), plants: clone(cur.plants || []) };
            if (!Array.isArray(draft.actors)) draft.actors = [];
            if (!Array.isArray(draft.plants)) draft.plants = [];
            if (!Array.isArray(draft.extras)) draft.extras = [];
            editStart();
          });
        });
      }
      function preview() {
        var f = Object.assign({}, editBase, { place: draft.place, extras: draft.extras, actors: draft.actors, plants: draft.plants });
        if (Object.keys(draft.rooms).length) f.rooms = Object.assign({}, editBase.rooms, draft.rooms);
        closePanel();
        build(f);
      }
      function editStart() {
        map.classList.add('editing');
        map.addEventListener('click', function (e) { if (editing && !(e.target.closest && e.target.closest('.fp-drawbar'))) { e.stopPropagation(); e.preventDefault(); } }, true);
        // motion trails are invisible until someone moves: show them while editing so they can be moved
        Object.keys(movers).forEach(function (k) {
          var mv = movers[k], e = mv.els[0][0];
          if (e.classList.contains('mmap-trail') && !e.getAttribute('src')) {
            var rr = mv.info.room ? R[mv.info.room] : null;
            set(e, (rr ? rr.trailPre + rr.trailKind : (mv.info.extra && PH.mapIconShape('motion', mv.info.extra.icon) === 'paws' ? 'bluey-trail-' : 'trail-') + 'straight') + '-walk.svg?edit-' + k);
          }
        });
        spellBar.style.display = 'none';
        tabs.style.display = 'none';
        if (editBar) editBar.remove();
        editBar = U.el('div', 'mmap-editbar');
        editBar.appendChild(U.el('span', 'mmap-edithint', '✎ ' + cur.name + ': drag a tool onto the map to add · drag to move · tap to change'));
        // the toolbar: one button per kind of device or sensor to add, and the list of what is on this floor
        var tools = U.el('div', 'mmap-edittools');
        Object.keys(XKINDS).forEach(function (k) {
          var b = U.el('button', 'mmap-tool', XKINDS[k].icon);
          b.type = 'button'; b.title = 'Add: ' + XKINDS[k].label.replace(/^\S+\s/, ''); b.setAttribute('aria-label', b.title);
          b.onclick = function () { if (!b._dragged) addPanel(k); b._dragged = false; };
          toolDrag(b, k);
          tools.appendChild(b);
        });
        // characters (animals, sun, moon) and growing plants: the Floor map builder's, laid over this map (life.js)
        [['🦉', 'Characters', 'addCharacter'], ['🌻', 'Plants', 'addPlant']].forEach(function (t) {
          var b = U.el('button', 'mmap-tool wide', t[0] + ' ' + t[1]); b.type = 'button'; b.title = 'Add: ' + t[1].toLowerCase();
          b.onclick = function () {
            lifeReady().then(function () { if (!life || life.map !== map) mountLife(cur, true); if (life) life[t[2]](); }, function (e) { ctx.toast(e.message); });
          };
          tools.appendChild(b);
        });
        var listB = U.el('button', 'mmap-tool wide', '📋 On this floor'); listB.type = 'button'; listB.onclick = listPanel;
        tools.appendChild(listB);
        editBar.appendChild(tools);
        var save = U.el('button', 'mmap-tab on', '💾 Save'); save.onclick = editSave;
        var cancel = U.el('button', 'mmap-tab', 'Cancel'); cancel.onclick = editCancel;
        editBar.appendChild(save); editBar.appendChild(cancel);
        bar.appendChild(editBar);
        mountLife(cur);
      }
      // 3.38.0: drag a tool from the toolbar and drop it on the map: it is added where it lands
      function toolDrag(b, k) {
        b.addEventListener('pointerdown', function (e) {
          if (e.button) return;
          var sx = e.clientX, sy = e.clientY, ghost = null;
          function inMap(ev) {
            var r = map.getBoundingClientRect();
            return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom ? r : null;
          }
          function move(ev) {
            if (!ghost) {
              if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 8) return;
              ghost = U.el('div', 'mmap-ghost', XKINDS[k].icon);
              document.body.appendChild(ghost);
              b._dragged = true; closePanel();
            }
            ev.preventDefault();
            ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
            var over = !!inMap(ev);
            ghost.classList.toggle('over', over); map.classList.toggle('dropping', over);
          }
          function up(ev) {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
            if (!ghost) return;
            ghost.remove(); map.classList.remove('dropping');
            var r = ev.type === 'pointerup' && inMap(ev);
            if (r) addPanel(k, [+((ev.clientX - r.left) / r.width * 100).toFixed(2), +((ev.clientY - r.top) / r.height * 100).toFixed(2)]);
            else ctx.toast('Drop it on the map to add it');
            setTimeout(function () { b._dragged = false; }, 50);
          }
          window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        });
      }
      function editEnd() {
        editing = false; draft = null; closePanel();
        if (editBar) { editBar.remove(); editBar = null; }
        tabs.style.display = '';
        drawSpells();
      }
      function editCancel() { var f = editBase; editEnd(); build(f); }
      function editSave() {
        var id = editBase.id, d = draft;
        editEnd();
        // the floors are kept in the settings from now on (the built-in ones too), like 🔑 → Floors does
        ctx.store.edit('config', function (c) {
          c.floors = clone(PH.mapFloors(c)); c.floorsV = 2;
          var f = c.floors.filter(function (x) { return x.id === id; })[0];
          if (!f) return;
          f.place = d.place; f.extras = d.extras;
          f.actors = d.actors.length ? d.actors : undefined; f.plants = d.plants.length ? d.plants : undefined;
          if (Object.keys(d.rooms).length) f.rooms = Object.assign({}, f.rooms, d.rooms);
        });
        ctx.toast('Map saved');
      }
      // dragging
      stage.addEventListener('pointerdown', function (e) {
        if (!editing || !map) return;
        var t = e.target.closest ? e.target.closest('[data-mv]') : null;
        if (!t || !map.contains(t)) { if (!e.target.closest('.mmap-editpanel')) closePanel(); return; }
        var mv = movers[t.getAttribute('data-mv')];
        if (!mv) return;
        e.preventDefault();
        var rect = map.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, px = mv.x, py = mv.y, moved = false;
        t.classList.add('dragging');
        function move(ev) {
          var dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
          moved = true;
          moveTo(mv, Math.max(0, Math.min(100, px + dx / rect.width * 100)), Math.max(0, Math.min(100, py + dy / rect.height * 100)));
        }
        function up() {
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          t.classList.remove('dragging');
          if (moved) draft.place[mv.key] = [+mv.x.toFixed(2), +mv.y.toFixed(2)];
          else openPanel(mv);
        }
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
      function closePanel() { var p = panelEl; panelEl = null; if (p && p.parentNode) p.parentNode.removeChild(p); }
      function editPanel(title) {
        closePanel();
        panelEl = U.el('div', 'mmap-editpanel');
        var h = U.el('div', 'ep-head');
        h.appendChild(U.el('b', null, title));
        var x = U.el('button', 'ep-x', '✕'); x.type = 'button'; x.onclick = closePanel;
        h.appendChild(x);
        panelEl.appendChild(h);
        el.appendChild(panelEl);
        // just under the bar (the edit toolbar can wrap onto two lines)
        try {
          var er = el.getBoundingClientRect(), br = bar.getBoundingClientRect(), top = Math.max(8, br.bottom - er.top + 6);
          panelEl.style.top = top + 'px'; panelEl.style.maxHeight = 'calc(100% - ' + (top + 12) + 'px)';
        } catch (e) { /* keep the CSS place */ }
        return panelEl;
      }
      function pField(p, label, input) { var f = U.el('label', 'ep-field'); f.appendChild(U.el('span', null, label)); f.appendChild(input); p.appendChild(f); return input; }
      function pButtons(p, list) {
        var r = U.el('div', 'ep-btns');
        list.forEach(function (b) { if (!b) return; var e = U.el('button', 'ph-btn ' + (b[2] || ''), b[0]); e.type = 'button'; e.onclick = b[1]; r.appendChild(e); });
        p.appendChild(r);
      }
      function roomCfg(k) { return draft.rooms[k] || (draft.rooms[k] = clone(R[k].cfg)); }
      function openPanel(mv) {
        var info = mv.info, p = editPanel(info.name || 'Thing');
        var reset = draft.place[mv.key] || (editBase.place || {})[mv.key] ? ['↺ Back to its place', function () { delete draft.place[mv.key]; preview(); }, 'ghost'] : null;
        if (info.extra) {
          var x = info.extra, K = XKINDS[x.kind] || XKINDS.sensor;
          p.appendChild(U.el('p', 'ep-kind', K.label));
          var ent = pField(p, 'Entity', PH.Admin.entityPicker(ctx, K.domains, x.entity));
          var nm = U.el('input'); nm.type = 'text'; nm.value = x.name || ''; nm.placeholder = 'Name (empty = from Home Assistant)';
          pField(p, 'Name', nm);
          var ic = null;
          if (PH.MAP_ICONS && PH.MAP_ICONS[x.kind]) ic = pField(p, 'Icon', PH.Admin.iconChoice(x.kind, x.icon, function () { return ent.value; }));
          if (x.kind === 'motion') { var rot = U.el('input'); rot.type = 'number'; rot.step = 15; rot.value = +x.rotate || 0; pField(p, 'Walk direction (degrees)', rot); }
          pButtons(p, [
            ['✓ Done', function () {
              var it = draft.extras.filter(function (q) { return q.id === x.id; })[0];
              if (it) { it.entity = ent.value.trim() || undefined; it.name = nm.value.trim() || undefined; if (ic) it.icon = ic.value; if (rot) it.rotate = +rot.value || 0; }
              preview();
            }],
            reset,
            ['🗑 Delete', function () { removeThing(mv); }, 'ghost danger']
          ]);
          return;
        }
        // something that belongs to a room: its entity can be changed or taken off the map
        var c = roomCfg(info.room), fields = [];
        if (info.what === 'light') fields.push(['Light', ['light', 'switch', 'input_boolean'], (c.lights || [])[info.index], function (v) { c.lights[info.index] = v; }]);
        if (info.what === 'motion') fields.push(['Motion sensor', ['binary_sensor'], c.motion, function (v) { c.motion = v; }]);
        if (info.what === 'smoke') fields.push(['Smoke alarm', ['binary_sensor'], c.smoke, function (v) { c.smoke = v; }]);
        if (info.what === 'climate') {
          fields.push(['Temperature', ['sensor'], c.temperature, function (v) { c.temperature = v; }]);
          fields.push(['Humidity', ['sensor'], c.humidity, function (v) { c.humidity = v; }]);
        }
        var inputs = fields.map(function (f) { return pField(p, f[0], PH.Admin.entityPicker(ctx, f[1], f[2])); });
        pButtons(p, [
          ['✓ Done', function () {
            fields.forEach(function (f, i) { var v = inputs[i].value.trim(); if (v) f[3](v); });
            preview();
          }],
          reset,
          ['🗑 Take off the map', function () { removeThing(mv); }, 'ghost danger']
        ]);
      }
      // everything on this floor that can be changed: tap a row to change it, 🗑 to take it off
      function listPanel() {
        var p = editPanel('📋 Devices & sensors on ' + cur.name);
        var keys = Object.keys(movers).filter(function (k) { var i = movers[k].info; return i.extra || i.room; });
        if (!keys.length) p.appendChild(U.el('p', 'ep-kind', 'Nothing yet: add one with the buttons above.'));
        var icon = { light: '💡', motion: '👣', smoke: '🔥', climate: '🌡' };
        keys.sort(function (a, b) { return String(movers[a].info.name).localeCompare(String(movers[b].info.name)); }).forEach(function (k) {
          var mv = movers[k], i = mv.info, x = i.extra;
          var r = U.el('div', 'ep-row');
          var ic = x ? (XKINDS[x.kind] || XKINDS.sensor).icon : icon[i.what] || '📟';
          var ent = x ? x.entity : i.what === 'light' ? ((R[i.room] || {}).cfg || {}).lights && R[i.room].cfg.lights[i.index]
            : i.what === 'motion' ? (R[i.room].cfg || {}).motion : i.what === 'smoke' ? (R[i.room].cfg || {}).smoke : (R[i.room].cfg || {}).temperature;
          var t = U.el('button', 'ep-rowmain');
          t.type = 'button';
          t.appendChild(U.el('span', 'ep-rowic', ic));
          var txt = U.el('span', 'ep-rowtxt');
          txt.appendChild(U.el('b', null, i.name || 'Thing'));
          txt.appendChild(U.el('small', null, ent || 'no entity yet'));
          t.appendChild(txt);
          t.onclick = function () { openPanel(mv); };
          r.appendChild(t);
          var ed = U.el('button', 'ep-rowbtn', '✎'); ed.type = 'button'; ed.title = 'Change'; ed.onclick = function () { openPanel(mv); };
          var del = U.el('button', 'ep-rowbtn danger', '🗑'); del.type = 'button'; del.title = 'Take it off the map';
          del.onclick = function () { removeThing(mv); listPanel(); };
          r.appendChild(ed); r.appendChild(del);
          p.appendChild(r);
        });
        pButtons(p, [['＋ Add something', function () { addPanel(); }]]);
      }
      // take a device or sensor off the map (an added one, or one that belongs to a room)
      function removeThing(mv) {
        var info = mv.info;
        if (info.extra) {
          draft.extras = draft.extras.filter(function (q) { return q.id !== info.extra.id; });
          delete draft.place['x:' + info.extra.id]; preview(); return;
        }
        var c = roomCfg(info.room);
        if (info.what === 'light') {
          var n = (c.lights || []).length;
          c.lights.splice(info.index, 1);
          if (c.icons && c.icons.lights) c.icons.lights.splice(info.index, 1);
          for (var j = info.index; j < n; j++) {
            var a = 'lamp:' + info.room + ':' + j, b = 'lamp:' + info.room + ':' + (j + 1);
            if (draft.place[b]) draft.place[a] = draft.place[b]; else delete draft.place[a];
          }
          delete draft.place['lamp:' + info.room + ':' + (n - 1)];
        }
        if (info.what === 'motion') c.motion = undefined;
        if (info.what === 'smoke') c.smoke = undefined;
        if (info.what === 'climate') { c.temperature = undefined; c.humidity = undefined; }
        preview();
      }
      function addPanel(pre, at) {
        var p = editPanel(at ? '＋ ' + XKINDS[pre].label + ' here' : '＋ Add to ' + cur.name);
        var kind = U.el('select');
        Object.keys(XKINDS).forEach(function (k) { var o = U.el('option', null, XKINDS[k].label); o.value = k; kind.appendChild(o); });
        if (typeof pre === 'string' && XKINDS[pre]) kind.value = pre;
        pField(p, 'What', kind);
        var holder = U.el('div');
        p.appendChild(holder);
        var ent, nm = U.el('input'); nm.type = 'text'; nm.placeholder = 'Name (empty = from Home Assistant)';
        function picker() {
          holder.textContent = '';
          ent = pField(holder, 'Entity', PH.Admin.entityPicker(ctx, XKINDS[kind.value].domains, ''));
        }
        kind.onchange = picker; picker();
        pField(p, 'Name', nm);
        pButtons(p, [['＋ Put it on the map', function () {
          if (!ent.value.trim()) { ctx.toast('Pick the entity first'); return; }
          // it lands in the middle of what is showing; drag it to its place
          var mr = map.getBoundingClientRect(), sr = stage.getBoundingClientRect();
          var cx = ((sr.left + sr.width / 2) - mr.left) / mr.width * 100, cy = ((sr.top + sr.height / 2) - mr.top) / mr.height * 100;
          if (at) { cx = at[0]; cy = at[1]; }
          draft.extras.push({ id: Date.now().toString(36), kind: kind.value, entity: ent.value.trim(), name: nm.value.trim() || undefined,
            x: +cx.toFixed(2), y: +cy.toFixed(2) });
          preview();
          ctx.toast(at ? 'Added: Save when you are done' : 'Added: drag it to its place, then Save');
        }]]);
      }

      function build(floor) {
        cur = floor;
        if (!cfg.floor) PH._mapFloorNow = floor.id;    // a re-draw (after saving the map) comes back to this floor
        movers = {}; extras = [];
        var art = artOf(floor);
        stage.textContent = '';
        map = U.el('div', 'mmap' + (art ? ' is-art art-' + floor.builtin + (art.theme ? ' theme-' + art.theme : '') : ' is-plain'));
        stage.appendChild(map);
        // first open with the ink intro: show plain paper until the pen starts (no flash of the finished map)
        if (intro && !editing && Date.now() - lastInk > 4000) {
          map.classList.add('inkwait');
          map.style.backgroundColor = paperColor();
          var w = map; inkT.push(setTimeout(function () { w.classList.remove('inkwait'); }, 900));
        }
        view = art && art.view || null;
        ratio = view ? (view[2] - view[0]) / (view[3] - view[1]) : art ? art.w / art.h : (floor.width && floor.height ? floor.width / floor.height : 4 / 3);
        var baseImg = full(art ? art.base : dayPic(floor), 'mmap-base');
        if (!art && !floor.width) baseImg.onload = function () { ratio = baseImg.naturalWidth / baseImg.naturalHeight; fit(); };
        if (art || nightPic(floor)) full(art ? art.night : nightPic(floor), 'mmap-night');
        furn = art && art.furniture ? furnitureLayer(art) : null;
        sky = art && art.sky ? full(null, 'mmap-sky') : null;
        stars = STARS.map(function (p) { return img(null, p[0], p[1], 1.5); });
        R = layout(floor);
        var keys = Object.keys(R);
        // climate + glow layers
        keys.forEach(function (k) {
          var r = R[k], b = r.g.box;
          if (!r.rects) {
            if (r.g.climate) { r.mood = img(null, b[0], b[1], b[2], 'mmap-wash'); r.fog = img(null, b[0], b[1], b[2], 'mmap-wash'); }
          } else {
            r.zones = r.rects.map(function (q) {
              var z = U.el('div', 'mmap-zone');
              z.style.left = q[0] + '%'; z.style.top = q[1] + '%';
              z.style.width = q[2] + '%'; z.style.height = q[3] + '%';
              z.innerHTML = '<i class="z-glow"></i><i class="z-heat"></i><i class="z-frost"></i><i class="z-fog"><b></b><b></b></i>';
              map.appendChild(z);
              return z;
            });
            // lights that light only their own corner
            r.lampZones = {};
            Object.keys(r.g.lampGlow || {}).forEach(function (i) {
              r.lampZones[i] = r.g.lampGlow[i].map(function (q) {
                var z = U.el('div', 'mmap-zone mmap-lampzone');
                z.style.left = q[0] + '%'; z.style.top = q[1] + '%';
                z.style.width = q[2] + '%'; z.style.height = q[3] + '%';
                z.innerHTML = '<i class="z-glow"></i>';
                map.appendChild(z);
                return z;
              });
            });
          }
        });
        buildSun(floor, art);
        keys.forEach(function (k) {
          var r = R[k], b = r.g.box;
          r.glows = !r.rects ? (r.g.glows || []).map(function () { return img(null, b[0], b[1], b[2], 'mmap-wash'); }) : [];
        });
        keys.forEach(function (k) {
          // every room with a motion sensor gets footprints: the drawn path, or a short walk across its middle
          var r = R[k], b = r.g.box, t = r.g.trail || (b && { kind: 'straight', at: [b[0], b[1]], rotate: 0, width: 2.6 });
          if (!t || !r.cfg.motion) return;
          r.trailKind = t.kind;
          var ms = PH.mapIconShape('motion', (r.cfg.icons || {}).motion);
          if (ms === 'none') return;
          r.trailPre = ms === 'paws' ? 'bluey-trail-' : 'trail-';
          var tp = pos('trail:' + k, t.at);
          r.trail = img(null, tp[0], tp[1], t.width || 3.2, 'mmap-trail');
          mover('trail:' + k, tp, [[r.trail, 0, 0]], { room: k, what: 'motion', name: (r.name || k) + ' motion' });
          r.trail.style.transform = 'translate(-50%,-50%) rotate(' + (t.rotate || 0) + 'deg)';
        });
        keys.forEach(function (k) {
          var r = R[k];
          if (r.name && r.g.label) { var nm = label(r.g.label[0], r.g.label[1]); nm.className = 'mmap-room'; nm.textContent = r.name; }
          r.lamps = (r.cfg.lights || []).map(function (id, i) {
            var p = pos('lamp:' + k + ':' + i, r.g.lamps[i] || r.g.lamps[0]);
            var shape = PH.lightShape(((r.cfg.icons || {}).lights || [])[i], id, (r.g.lampIcons || {})[i]);
            var l = img(PH.mapIconFile('light', shape, 'unknown'), p[0], p[1], shape === 'candle' || shape === 'bulb' ? 3.2 : 3.6, 'mmap-tap mmap-candle lamp-' + shape);
            l._shape = shape;
            mover('lamp:' + k + ':' + i, p, [[l, 0, 0]], { room: k, what: 'light', index: i, name: (r.name || k) + ' light ' + (i + 1) });
            l.onclick = function () {
              if (!ctx.state(id)) { ctx.toast(id + ' is not in Home Assistant'); return; }
              l.classList.add('pressed'); setTimeout(function () { l.classList.remove('pressed'); }, 300);
              ctx.call('homeassistant', 'toggle', {}, { entity_id: id });
            };
            return l;
          });
          if (r.cfg.smoke && r.g.smoke) {
            var sp = pos('smoke:' + k, r.g.smoke);
            r.smoke = img('smoke-unknown.svg', sp[0], sp[1], 2.3);
            mover('smoke:' + k, sp, [[r.smoke, 0, 0]], { room: k, what: 'smoke', name: (r.name || k) + ' smoke alarm' });
            r.smokeShape = PH.mapIconShape('smoke', (r.cfg.icons || {}).smoke);
          }
          var rd = r.g.readings;
          if (rd && (r.cfg.temperature || r.cfg.humidity)) {
            rd = pos('read:' + k, rd);
            var th1 = img('thermo.svg', rd[0], rd[1], 1.2);
            r.tLabel = label(rd[0] + 0.9, rd[1]);
            var dr1 = img('drop.svg', rd[0], rd[1] + 3.8, 1.2);
            r.hLabel = label(rd[0] + 0.9, rd[1] + 3.8);
            mover('read:' + k, rd, [[th1, 0, 0], [r.tLabel, 0.9, 0], [dr1, 0, 3.8], [r.hLabel, 0.9, 3.8]], { room: k, what: 'climate', name: (r.name || k) + ' temperature & humidity' });
          }
        });
        buildDoors(floor, art);
        buildDevices(floor, art);
        buildShutters(floor, art);
        buildExtras(floor);
        mountLife(floor);
        owl = full(null, 'mmap-owl');
        critter = full(null, 'mmap-critter');
        watch = { 'sun.sun': ['_sky'] }; dockPrefix = '';
        var nw = nightRule();
        if (nw.entity) (watch[nw.entity] = watch[nw.entity] || []).push('_sky');
        extras.forEach(function (o) { if (o.x.entity) (watch[o.x.entity] = watch[o.x.entity] || []).push('_x:' + o.x.id); });
        doors.concat(devices).concat(sunlit ? sunlit.wins : []).forEach(function (d) { if (d.id) (watch[d.id] = watch[d.id] || []).push('_things'); });
        devices.forEach(function (d) {
          if (d.power) (watch[d.power] = watch[d.power] || []).push('_things');
          if (d.live && d.live.src !== d.id) (watch[d.live.src] = watch[d.live.src] || []).push('_things');
          // the dock's sensors (picked by hand, or named like the robot: matched as they change)
          if (d.d.kind === 'vacuum' && d.id) {
            var dp = (d.floor && d.floor.dock) || {};
            Object.keys(dp).forEach(function (k) { if (dp[k]) (watch[dp[k]] = watch[dp[k]] || []).push('_things'); });
            dockPrefix = '.' + (d.id.split('.')[1] || '\u0000') + '_';
          }
        });
        keys.forEach(function (k) {
          var c = R[k].cfg;
          [c.motion, c.temperature, c.humidity, c.smoke].concat(c.lights || []).forEach(function (id) {
            if (id) (watch[id] = watch[id] || []).push(k);
          });
        });
        updateSky();
        keys.forEach(updateRoom);
        updateThings();
        extras.forEach(updateExtra);
        paintTabs();
        fit();
        if (editing) editStart();
      }

      // ── the ink: a pen draws the walls, the drawing seeps in behind it, then the colours ──
      function clearInk() {
        inkT.forEach(clearTimeout); inkT = [];
        if (!map) return;
        var old = map.querySelector('.mmap-ink'); if (old) old.remove();
        map.classList.remove('inking', 'inked');
      }
      function paperColor() { return document.documentElement.dataset.theme === 'bluey' ? '#d0e59c' : '#f0d1a9'; }
      // fetch the paper and ink pictures early, so the draw-in never waits on the network
      floors.forEach(function (f) { var a = artOf(f); if (a) [a.paper, a.ink].forEach(function (u) { var i = new Image(); i.src = A(u); }); });
      function inkLayer(floor) {
        var box = U.el('div', 'mmap-ink waiting');
        box.style.backgroundColor = paperColor();   // solid paper even before its picture is ready
        var vbW = 1000, vbH = 1000 / ratio, sx = vbW / 100, sy = vbH / 100;
        var art = artOf(floor);
        if (art) {
          var paper = U.el('img', 'mmap-paper'); paper.src = A(art.paper); paper.alt = '';
          box.appendChild(paper);
          var etch = U.el('img', 'mmap-etch'); etch.src = A(art.ink); etch.alt = '';
          box.appendChild(etch);
        } else {
          box.appendChild(U.el('div', 'mmap-paper plain'));
          var e2 = U.el('img', 'mmap-etch'); e2.src = A(dayPic(floor)); e2.alt = '';
          box.appendChild(e2);
        }
        // the pen: one shaky line per room, the house outline first, then room by room down the house
        var rects = [];
        if (art) {
          var hs = art.house, pw = art.w, ph = art.h;
          rects.push({ r: [hs[0] / pw * 100, hs[1] / ph * 100, hs[2] / pw * 100, hs[3] / ph * 100], outer: true });
          art.pen.forEach(function (q) { rects.push({ r: [q[0] / pw * 100, q[1] / ph * 100, q[2] / pw * 100, q[3] / ph * 100] }); });
        } else {
          (floor.rooms || []).forEach(function (rm) { if (rm.rect) rects.push({ r: rm.rect }); });
        }
        rects.sort(function (a, b) { return (b.outer ? 1 : 0) - (a.outer ? 1 : 0) || a.r[1] - b.r[1] || a.r[0] - b.r[0]; });
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + vbW + ' ' + vbH.toFixed(1));
        svg.setAttribute('class', 'mmap-pen');
        svg.setAttribute('preserveAspectRatio', 'none');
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
        map.appendChild(box);
        map.classList.add('inking');
        map.classList.remove('inkwait');
        // the marks wait for the ink, then pop in one after another
        [].forEach.call(map.querySelectorAll('.mmap-tap'), function (t, i) { t.style.setProperty('--i', i); });
        // the pen starts once its paper and ink are decoded (at most 0.7 s), so nothing jumps in half-drawn
        var pics = [].slice.call(box.querySelectorAll('img')).map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; });
        var go = function () {
          if (!box.classList.contains('waiting')) return;
          box.classList.remove('waiting');
          inkT.push(setTimeout(finishInk, 3000));
        };
        Promise.all(pics).then(go);
        inkT.push(setTimeout(go, 700));
      }
      // to another floor: "Mischief managed" wipes this one away, then the next one is drawn
      function goFloor(f) {
        localStorage.setItem('ph.floor', f.id);
        if (!intro || !map) { build(f); return; }
        clearInk();
        var box = U.el('div', 'mmap-ink leaving');
        var ca = artOf(cur);
        var paper = U.el(ca ? 'img' : 'div', 'mmap-paper' + (ca ? '' : ' plain'));
        if (ca) { paper.src = A(ca.paper); paper.alt = ''; }
        box.appendChild(paper);
        map.appendChild(box);
        inkT.push(setTimeout(function () { build(f); play(); }, 1100));
      }

      // ── spells: Home Assistant scenes and scripts, cast from beside the map ──
      var spellBar = U.el('div', 'mmap-spells');
      bar.appendChild(spellBar);
      // bins to put out tonight, and the family's faces (home, or how long until they are)
      var news = U.el('div', 'mmap-news');
      bar.appendChild(news);
      bar.appendChild(tabs);
      function drawNews() {
        news.textContent = '';
        if (cfg.split || editing) return;
        PH.bins.due(ctx).forEach(function (u) {
          var c = U.el('button', 'mmap-chip mmap-bin', (u.bin.icon || '🗑') + ' ' + u.bin.name + (u.days === 1 ? ' out tonight' : ' today'));
          if (u.bin.color) c.style.setProperty('--bin', u.bin.color);
          c.onclick = function () { ctx.toast((u.bin.icon || '🗑') + ' ' + u.bin.name + ' is collected ' + (u.days === 1 ? 'tomorrow' : 'today') + '.'); };
          news.appendChild(c);
        });
        var pw = cfg.energy && ctx.state(cfg.energy), w = pw && parseFloat(pw.state);
        if (isFinite(w)) {
          if (/^kW/i.test(String((pw.attributes || {}).unit_of_measurement || ''))) w *= 1000;
          var ch = U.el('span', 'mmap-chip mmap-power' + (w >= 3000 ? ' high' : ''), '⚡ ' + (w >= 1000 ? (w / 1000).toFixed(1) + ' kW' : Math.round(w) + ' W'));
          ch.style.setProperty('--glow', Math.min(1, w / 4000).toFixed(2));
          news.appendChild(ch);
        }
        if (cfg.people === false) return;
        PH.presence.people(ctx).forEach(function (p) {
          if (!p.known) return;
          var f = U.el('div', 'mmap-face' + (p.home ? ' home' : ' away'));
          f.appendChild(PH.family.avatar(ctx, p.member, 30));
          f.title = (p.member.nick || p.member.name) + ': ' + (p.home ? 'home' : p.where) + (p.eta != null ? ', home in ' + p.eta + ' min' : '');
          if (p.eta != null) f.appendChild(U.el('span', 'mmap-eta', p.eta + '′'));
          news.appendChild(f);
        });
      }
      ctx.every(drawNews, 60000);
      setTimeout(function () { drawNews(); fitBar(); }, 0);
      function drawSpells() {
        spellBar.textContent = '';
        spellBar.classList.toggle('bluey', document.documentElement.dataset.theme === 'bluey');
        var list = cfg.spells === false ? [] : ((ctx.store.config.settings || {}).spells || []);
        spellBar.style.display = list.length ? '' : 'none';
        list.forEach(function (sp) {
          var b = U.el('button', 'mmap-spell');
          var look = PH.spellLook(sp);
          b.appendChild(U.el('span', 'mmap-spell-icon', look.icon));
          b.appendChild(U.el('span', 'mmap-spell-name', look.name));
          b.title = look.name; b.setAttribute('aria-label', look.name); b.dataset.name = look.name;
          // a long press shows the name (touch screens have no hover) without casting
          var held = 0, pressT = null;
          b.addEventListener('pointerdown', function () { held = 0; clearTimeout(pressT); pressT = setTimeout(function () { held = 1; peek(b); }, 500); });
          ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { b.addEventListener(t, function () { clearTimeout(pressT); }); });
          b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
          b.onclick = function () { if (held) { held = 0; return; } cast(sp, b); };
          spellBar.appendChild(b);
        });
        fitBar();
      }
      function peek(b) {
        if (!spellBar.classList.contains('compact')) return;
        [].forEach.call(spellBar.children, function (x) { x.classList.remove('peek'); });
        b.classList.add('peek');
        setTimeout(function () { b.classList.remove('peek'); }, 1800);
      }
      // spells shrink to icons only when the bar would otherwise take a second row from the map
      function fitBar() {
        if (!spellBar.children.length) return;
        spellBar.classList.remove('compact');
        var one = spellBar.firstChild.offsetHeight || 44;
        var wraps = spellBar.offsetHeight > one * 1.5 || bar.scrollWidth > bar.clientWidth + 2 || bar.offsetHeight > one * 1.9 + 16 ||
          [].some.call(bar.children, function (c) { return c.offsetHeight && c.offsetTop > spellBar.offsetTop + one * 0.8; });
        spellBar.classList.toggle('compact', wraps);
      }
      window.addEventListener('resize', function () { setTimeout(fitBar, 60); });
      function cast(sp, b) {
        var id = sp.entity || '', dom = id.split('.')[0];
        var svc = { scene: 'turn_on', script: 'turn_on', automation: 'trigger', button: 'press', input_button: 'press' }[dom];
        if (b.disabled) return;
        b.disabled = true;
        (svc ? ctx.call(dom, svc, {}, { entity_id: id }) : ctx.call('homeassistant', 'toggle', {}, { entity_id: id })).then(function () {
          spellFx(sp);
          ctx.fire('professorhome_spell', { name: sp.name, entity_id: id });
          var me = ctx.me;
          ctx.store.edit('activity', function () {}, { who: me ? me.name : 'Someone', what: 'cast ' + PH.spellLook(sp).name });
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
        var look = PH.spellLook(sp);
        banner.appendChild(U.el('span', null, look.icon + ' ' + look.name + '!'));
        fx.appendChild(banner);
        el.appendChild(fx);
        setTimeout(function () { fx.remove(); }, 2700);
      }
      drawSpells();
      ctx.onData(function (kind) { if (kind === 'config') drawSpells(); });

      // which picture shows: the floor's own rule, else the home's (🔑 → Floors → Day and night), else the sun
      function nightRule() {
        var f = cur && cur.nightWhen;
        if (f && f.mode) return f;
        return (ctx.store.config.settings || {}).mapNight || {};
      }
      function isNight() {
        var r = nightRule();
        if (r.mode === 'day') return false;
        if (r.mode === 'night') return true;
        if (r.mode === 'entity' && r.entity) {
          var e = ctx.state(r.entity);
          if (e && !U.missing(e)) { var hit = r.state ? e.state === r.state : /^(on|true|home|open|night|below_horizon)$/.test(e.state); return r.invert ? !hit : hit; }
        }
        var s = ctx.state('sun.sun'); return !!s && s.state === 'below_horizon';
      }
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
        if (b && n !== (b.indexOf('night_') === 0)) b = null;      // night picture by day (or the other way): no sun or moon drawn
        if (sky) { var ca = artOf(cur); set(sky, b ? ca.sky + b + '.svg' : null); }
        stars.forEach(function (s, i) { set(s, n ? 'star' + (i % 3 + 1) + '.svg?' + i : null); });
        // Ground Floor nights: a bat crosses, and later a cat strolls along the terrace (same loop)
        // Bluey nights (any floor): shooting stars instead
        var bl = blueyNow(), visitors = bl || (cur && cur.builtin === 'ground-floor');
        set(owl, n ? (bl ? 'bluey-shooting.svg' : visitors ? 'night-ground.svg' : 'owl.svg') : null);
        if (owl) owl.classList.toggle('visitors', !!visitors);
        // Bluey Ground Floor terrace: Gecky the purple gecko by day, Mr Cottonsocks the naughty toy cat at night
        set(critter, bl && cur && cur.builtin === 'ground-floor' ? (n ? 'bluey-cat.svg' : 'bluey-gecko.svg') : null);
        updateSun();
        if (life) life.refresh();
      }
      function on(id) { var s = ctx.state(id); return !!s && s.state === 'on'; }

      function updateRoom(k) {
        var r = R[k], c = r.cfg;
        var t = U.num(ctx.state(c.temperature)), h = U.num(ctx.state(c.humidity));
        var mood = t == null ? null : t > th.hot ? 'heat' : t < th.cold ? 'frost' : null;
        var foggy = h != null && h > th.humid;
        var own = r.lampZones || {};
        var lit = (c.lights || []).some(function (id, i) { return !own[i] && on(id); });
        Object.keys(own).forEach(function (i) {
          var id = (c.lights || [])[i];
          own[i].forEach(function (z) { z.classList.toggle('lit', !!id && on(id)); });
        });
        if (!r.zones) {
          if (r.mood) { set(r.mood, mood ? mood + '-' + k + '.svg' : null); set(r.fog, foggy ? 'fog-' + k + '.svg' : null); }
        } else {
          r.zones.forEach(function (z) {
            z.classList.toggle('heat', mood === 'heat');
            z.classList.toggle('frost', mood === 'frost');
            z.classList.toggle('fog', foggy);
            z.classList.toggle('lit', lit);
          });
        }
        (c.lights || []).forEach(function (id, i) {
          var st = ctx.state(id);
          if (r.glows[i]) set(r.glows[i], on(id) ? r.g.glows[i] : null);
          set(r.lamps[i], PH.mapIconFile('light', r.lamps[i]._shape, U.missing(st) ? 'unknown' : on(id) ? 'on' : 'off'));
          r.lamps[i].classList.toggle('lit', on(id));
          r.lamps[i].title = U.name(st, id);
        });
        if (r.trail) {
          var m = on(c.motion), kind = r.trailKind;
          // a fresh ?n restarts the animation (one URL = one animation clock in the browser)
          if (m && !r.walking) { set(r.trail, r.trailPre + kind + '-walk.svg?' + k + '-' + (++seq)); r.walking = true; }
          else if (!m && r.walking) {
            r.walking = false;
            set(r.trail, r.trailPre + kind + '-fade.svg?' + k + '-' + (++seq));
            clearTimeout(r.fadeT);
            r.fadeT = setTimeout(function () { if (!r.walking) set(r.trail, null); }, 8000);
          }
        }
        if (r.smoke) {
          var ss = ctx.state(c.smoke);
          set(r.smoke, PH.mapIconFile('smoke', r.smokeShape, U.missing(ss) ? 'unknown' : ss.state === 'on' ? 'alarm' : 'ok'));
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
        if (floors.length === 1 && cfg.floor) tabs.appendChild(U.el('span', 'mmap-tab on mmap-only', floors[0].name));
        if (floors.length > 1) floors.forEach(function (f) {
          var b = U.el('button', 'mmap-tab' + (f === cur ? ' on' : ''), f.name);
          if (floorEntities(f, 'motion').some(on)) b.classList.add('moving');
          if (floorEntities(f, 'smoke').some(on)) b.classList.add('alarm');
          b.onclick = function () { if (f !== cur) goFloor(f); };
          tabs.appendChild(b);
        });
        if (!editing && cfg.editable !== false) {
          var ed = U.el('button', 'mmap-tab mmap-editbtn', '✎');
          ed.title = 'Move, add or change the sensors on this floor (grown-ups)';
          ed.onclick = editEnter;
          tabs.appendChild(ed);
        }
        if (intro && !editing) {
          var again = U.el('button', 'mmap-tab mmap-again', '✒');
          again.title = 'Draw it again';
          again.onclick = play;
          tabs.appendChild(again);
        }
      }

      // the map opens on the Ground Floor (the family's choice), or the only floor it shows
      build(floors.filter(function (f) { return f.id === PH._mapFloorNow; })[0] || floors.filter(function (f) { return f.builtin === 'ground-floor'; })[0] || floors[0]);
      // once a minute: the sky, and every room again (a safety net, so nothing stays drawn after its sensor changed)
      ctx.every(function () { if (map) { updateSky(); Object.keys(R).forEach(updateRoom); } }, 60000);

      // the map is the Home Assistant module: say so when HA isn't there
      var badge = U.el('button', 'mmap-offline');
      el.appendChild(badge);
      badge.onclick = function () { PH.App.openAdmin('connections'); };
      function hassBadge() {
        var st = ctx.hassStatus;
        badge.style.display = st === 'connected' ? 'none' : '';
        badge.textContent = st === 'off' ? '🏰 Connect Home Assistant (🔑 → Connections) to bring the map to life'
          : st === 'signed_out' ? '🏰 Add a Home Assistant token in 🔑 → Connections'
          : st === 'auth_invalid' ? '🏰 Home Assistant refused the sign-in' : '🏰 Reaching Home Assistant…';
      }
      hassBadge();
      ctx.onData(function (kind) { if (kind === 'hass') hassBadge(); });

      return {
        update: function (changed) {
          if (changed.some(function (id) { return /^person\.|^sensor\./.test(id); })) drawNews();
          var todo = {}, other = false;
          changed.forEach(function (id) {
            (watch[id] || []).forEach(function (k) { todo[k] = 1; });
            if (dockPrefix && id.indexOf(dockPrefix) > 0) todo._things = 1;
            if (!watch[id] && /^binary_sensor\./.test(id)) other = true;
          });
          Object.keys(todo).forEach(function (k) {
            if (k === '_sky') updateSky(); else if (k === '_things') updateThings();
            else if (k.indexOf('_x:') === 0) extras.forEach(function (o) { if ('_x:' + o.x.id === k) updateExtra(o); });
            else updateRoom(k);
          });
          if (floors.length > 1 && (other || Object.keys(todo).length)) {
            paintTabs();
            // someone started moving on another floor: go there if nobody is using the screen
            if (cfg.followMotion !== false && !editing && Date.now() - touched > 60000) {
              // (not when the same sensor is also on this floor: then the movement is already shown here)
              var started = function (fl) { return floorEntities(fl, 'motion').some(function (id) { return changed.indexOf(id) >= 0 && on(id); }); };
              var f = started(cur) ? null : floors.filter(function (fl) { return fl !== cur && started(fl); })[0];
              if (f) goFloor(f);
            }
          }
        },
        // entered = the page was just opened (not just re-drawn): ink the map in
        onShow: function (entered) {
          fit();
          if (entered && !editing && Date.now() - lastInk > 4000) play();
          else if (map) map.classList.remove('inkwait');
        },
        destroy: function () { if (life) life.destroy(); if (panel) panel.close(); devices.forEach(function (o) { if (o.anim) o.anim.cancel(); }); clearInk(); if (ro) ro.disconnect(); window.removeEventListener('resize', fit); }
      };
    }
  });
})();

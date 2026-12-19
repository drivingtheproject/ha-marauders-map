/* MQTT: ProfessorHome tells anyone who listens what happens (🔑 → 🔌 Connections → MQTT).
 *
 * settings.mqtt = { on, via: 'hass' | 'broker', base: 'professorhome', discovery: true }
 *   via 'hass'    published through Home Assistant's mqtt.publish action with the shared HA token (no broker details needed)
 *   via 'broker'  straight to an MQTT broker; host/port/user/password kept in secrets.json (POST /api/mqtt/setup)
 *
 * Topics (base = professorhome):
 *   <base>/status                       online | offline (retained)
 *   <base>/event                        every log line: { who, what, at }
 *   <base>/event/<type>                 task_pending, reward_requested, unlock_asked, task_done, points: { member, name, ... }
 *   <base>/kid/<id>                     retained JSON per kid: name, points, money, screen_today, locked, locked_until, tasks_done_today
 *   <base>/approvals                    retained: { pending }
 * With discovery on, Home Assistant gets sensors for each kid (points, screen time today, money, locked) and pending approvals.
 *
 *   GET  /api/mqtt/status   POST /api/mqtt/setup { host, port, user, password }   POST /api/mqtt/forget   POST /api/mqtt/test
 */
'use strict';
const net = require('net');
const tls = require('tls');

// ── a tiny MQTT 3.1.1 client: connect, publish (QoS 0), keep alive, reconnect ──
function str(s) { const b = Buffer.from(String(s), 'utf8'); const l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); }
function len(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return Buffer.from(out); }
function packet(type, flags, body) { return Buffer.concat([Buffer.from([(type << 4) | flags]), len(body.length), body]); }

class Client {
  constructor(o) { this.o = o; this.sock = null; this.ok = false; this.wait = 2000; this.closed = false; this.error = ''; }
  connect() {
    const o = this.o;
    if (this.closed) return;
    const port = +o.port || (o.tls ? 8883 : 1883);
    const s = this.sock = o.tls ? tls.connect({ host: o.host, port, rejectUnauthorized: false }) : net.connect({ host: o.host, port });
    s.setTimeout(90000);
    s.on(o.tls ? 'secureConnect' : 'connect', () => {
      let flags = 0x02;                                     // clean session
      const parts = [str('MQTT'), Buffer.from([4]), null, Buffer.from([0, 60]), str(o.clientId)];
      if (o.will) { flags |= 0x04 | 0x20; parts.push(str(o.will.topic), str(o.will.payload)); }   // will, retained
      if (o.user) { flags |= 0x80; parts.push(str(o.user)); }
      if (o.password) { flags |= 0x40; parts.push(str(o.password)); }
      parts[2] = Buffer.from([flags]);
      s.write(packet(1, 0, Buffer.concat(parts)));
    });
    let buf = Buffer.alloc(0);
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 2) {
        let mul = 1, n = 0, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * mul; mul *= 128; } while (b & 128);
        if (buf.length < i + n) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + n);
        buf = buf.slice(i + n);
        if (type === 2) {                                   // CONNACK
          if (body[1] === 0) { this.ok = true; this.error = ''; this.wait = 2000; if (this.o.onConnect) this.o.onConnect(); }
          else { this.error = ['', 'bad protocol', 'client id refused', 'broker unavailable', 'wrong user name or password', 'not allowed'][body[1]] || 'refused'; s.destroy(); }
        }
      }
    });
    const ping = setInterval(() => { if (this.ok) s.write(Buffer.from([0xc0, 0])); }, 30000);
    const down = e => {
      clearInterval(ping);
      if (e && e.message) this.error = e.code === 'ECONNREFUSED' ? 'nothing listening at ' + o.host + ':' + port : e.message;
      if (this.sock !== s) return;
      this.ok = false; this.sock = null;
      if (!this.closed) { setTimeout(() => this.connect(), this.wait); this.wait = Math.min(this.wait * 2, 60000); }
    };
    s.on('error', down); s.on('close', () => down()); s.on('timeout', () => s.destroy());
  }
  publish(topic, payload, retain) {
    if (!this.ok || !this.sock) return false;
    this.sock.write(packet(3, retain ? 1 : 0, Buffer.concat([str(topic), Buffer.from(String(payload), 'utf8')])));
    return true;
  }
  close() {
    this.closed = true;
    if (this.sock) { try { this.sock.write(Buffer.from([0xe0, 0])); } catch (e) {} this.sock.destroy(); }
    this.sock = null; this.ok = false;
  }
}

module.exports = function (h) {
  const { secrets, saveSecrets, hassCall, config, readJSONBody, send, fail, version } = h;
  let client = null, clientKey = '', sent = 0, lastError = '', lastAt = 0;
  const cache = {};                                         // topic -> last retained payload
  function opts() { const c = config(); return (c && c.settings && c.settings.mqtt) || {}; }
  function base() { return String(opts().base || 'professorhome').replace(/[#+]/g, '').replace(/\/+$/, '') || 'professorhome'; }
  function on() { return !!opts().on; }
  function via() { return opts().via === 'broker' ? 'broker' : 'hass'; }

  function ensureClient() {
    const b = secrets().mqtt || {};
    const want = on() && via() === 'broker' && b.host ? JSON.stringify([b.host, b.port, b.user, b.password, b.tls, base()]) : '';
    if (want === clientKey) return client;
    if (client) { client.publish(client.o.will.topic, 'offline', true); client.close(); }
    client = null; clientKey = want;
    if (!want) return null;
    client = new Client({ host: b.host, port: b.port, user: b.user, password: b.password, tls: b.tls, clientId: 'professorhome-' + Math.random().toString(16).slice(2, 8),
      will: { topic: base() + '/status', payload: 'offline' },
      onConnect: () => { Object.keys(cache).forEach(k => delete cache[k]); publish(base() + '/status', 'online', true); discovery(); states(); } });
    client.connect();
    return client;
  }

  function publish(topic, payload, retain) {
    if (!on()) return Promise.resolve(false);
    const p = typeof payload === 'string' ? payload : JSON.stringify(payload);
    if (retain) { if (cache[topic] === p) return Promise.resolve(true); cache[topic] = p; }
    lastAt = Date.now();
    if (via() === 'broker') {
      const c = ensureClient();
      const ok = !!(c && c.publish(topic, p, retain));
      if (ok) sent++; else if (retain) delete cache[topic];
      return Promise.resolve(ok);
    }
    return hassCall('mqtt', 'publish', { topic, payload: p, retain: !!retain, qos: 0 })
      .then(() => { sent++; lastError = ''; return true; }, e => { if (retain) delete cache[topic]; lastError = e.message; return false; });
  }

  // ── what each kid is up to ──
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function kids() { const c = config() || {}; return (c.members || []).filter(m => m.role === 'kid'); }
  function slug(m) { return String(m.id).toLowerCase().replace(/[^a-z0-9_]/g, '_'); }
  function activity() { return h.activity() || {}; }
  function kidState(m, a) {
    const day = dayKey(), lock = (a.locks || {})[m.id] || 0;
    const done = Object.keys((a.done || {})[day] || {}).filter(t => { const s = a.done[day][t][m.id]; return s && s.state === 'done'; }).length;
    return { id: m.id, name: m.nick || m.name, points: (a.points || {})[m.id] || 0, money: (a.money || {})[m.id] || 0,
      screen_today: ((a.screen || {})[day] || {})[m.id] || 0, locked: lock > Date.now() ? 'on' : 'off', locked_until: lock > Date.now() ? new Date(lock).toISOString() : null,
      tasks_done_today: done };
  }
  function pendingCount(a) {
    let n = (a.requests || []).length + (a.unlockAsks || []).length;
    Object.keys(a.done || {}).forEach(d => Object.keys(a.done[d] || {}).forEach(t => Object.keys(a.done[d][t] || {}).forEach(m => { if (a.done[d][t][m].state === 'pending') n++; })));
    return n;
  }
  function states() {
    if (!on()) return;
    const a = activity();
    kids().forEach(m => publish(base() + '/kid/' + slug(m), kidState(m, a), true));
    publish(base() + '/approvals', { pending: pendingCount(a) }, true);
  }

  // Home Assistant MQTT discovery: a ProfessorHome device with a few sensors per kid
  function discovery() {
    if (!on() || opts().discovery === false) return;
    const dev = { identifiers: ['professorhome'], name: 'ProfessorHome', manufacturer: 'ProfessorHome', sw_version: version() };
    const avail = { availability_topic: base() + '/status' };
    const one = (comp, id, cfg) => publish('homeassistant/' + comp + '/professorhome/' + id + '/config', Object.assign({ unique_id: 'professorhome_' + id, object_id: 'professorhome_' + id, device: dev }, via() === 'broker' ? avail : {}, cfg), true);
    kids().forEach(m => {
      const t = base() + '/kid/' + slug(m), n = m.nick || m.name, s = slug(m);
      one('sensor', s + '_points', { name: n + ' points', state_topic: t, value_template: '{{ value_json.points }}', icon: 'mdi:star-circle', state_class: 'measurement' });
      one('sensor', s + '_screen_today', { name: n + ' screen time today', state_topic: t, value_template: '{{ value_json.screen_today }}', unit_of_measurement: 'min', icon: 'mdi:tablet' });
      one('sensor', s + '_money', { name: n + ' pocket money', state_topic: t, value_template: '{{ value_json.money }}', icon: 'mdi:piggy-bank',
        unit_of_measurement: ((config() || {}).settings || {}).currency || 'GBP', device_class: 'monetary' });
      one('sensor', s + '_tasks_today', { name: n + ' tasks done today', state_topic: t, value_template: '{{ value_json.tasks_done_today }}', icon: 'mdi:check-circle' });
      one('binary_sensor', s + '_locked', { name: n + ' screen time locked', state_topic: t, value_template: '{{ value_json.locked | upper }}', icon: 'mdi:lock-clock' });
    });
    one('sensor', 'approvals', { name: 'Waiting for a grown-up', state_topic: base() + '/approvals', value_template: '{{ value_json.pending }}', icon: 'mdi:account-clock' });
  }

  // after every write of the activity or config document
  function watch(key, before, after) {
    if (!on()) return;
    if (key === 'config') { setTimeout(() => { discovery(); states(); }, 500); return; }
    if (key !== 'activity' || !after) return;
    before = before || {};
    const c = config() || {}, name = id => { const m = (c.members || []).find(x => x.id === id); return m ? m.nick || m.name : id; };
    const ev = (type, data) => publish(base() + '/event/' + type, Object.assign({ type, at: Date.now() }, data), false);
    // the log: everything people did, as written in 🔑 → Log
    const top = before.log && before.log[0] ? before.log[0].at : 0;
    (after.log || []).filter(l => l.at > top).reverse().forEach(l => publish(base() + '/event', { who: l.who, what: l.what, at: l.at }, false));
    // a few things worth an automation of their own
    const had = new Set((before.requests || []).map(r => r.id));
    (after.requests || []).forEach(r => { if (!had.has(r.id)) ev('reward_requested', { member: r.member, name: name(r.member), reward: r.name, cost: r.cost }); });
    const asked = new Set((before.unlockAsks || []).map(r => r.id));
    (after.unlockAsks || []).forEach(r => { if (!asked.has(r.id)) ev('unlock_asked', { member: r.member, name: name(r.member), why: r.why || '' }); });
    Object.keys(after.done || {}).forEach(day => Object.keys(after.done[day] || {}).forEach(tid => Object.keys(after.done[day][tid] || {}).forEach(mid => {
      const s = after.done[day][tid][mid], o = before.done && before.done[day] && before.done[day][tid] && before.done[day][tid][mid];
      if (!s || (o && o.state === s.state)) return;
      const t = (c.tasks || []).find(x => x.id === tid) || { title: tid };
      if (s.state === 'done' || s.state === 'pending') ev(s.state === 'done' ? 'task_done' : 'task_pending', { member: mid, name: name(mid), task: t.title, points: s.pts || 0, day });
    })));
    Object.keys(after.points || {}).forEach(id => {
      const was = (before.points || {})[id] || 0, now = after.points[id];
      if (was !== now) ev('points', { member: id, name: name(id), points: now, change: now - was });
    });
    states();
  }

  // every minute: locks run out, a new day starts
  setInterval(() => { if (on()) { ensureClient(); states(); } }, 60000);
  setTimeout(() => { if (on()) { ensureClient(); if (via() === 'hass') publish(base() + '/status', 'online', true).then(() => { discovery(); states(); }); } }, 3000);

  async function route(req, res, rest) {
    const m = req.method;
    if (rest === 'status' && m === 'GET') {
      const b = secrets().mqtt || {};
      return send(res, 200, { on: on(), via: via(), base: base(), broker: b.host ? { host: b.host, port: b.port || '', user: b.user || '', tls: !!b.tls, password: !!b.password } : null,
        connected: via() === 'broker' ? !!(client && client.ok) : !lastError, error: via() === 'broker' ? (client && client.error) || '' : lastError, sent, lastAt });
    }
    if (rest === 'setup' && m === 'POST') {
      const b = await readJSONBody(req);
      const host = String(b.host || '').trim();
      if (!/^[\w.-]+$/.test(host)) return fail(res, 400, 'Like 192.168.68.122 or core-mosquitto');
      const old = secrets().mqtt || {};
      secrets().mqtt = { host, port: +b.port || undefined, user: String(b.user || '').trim() || undefined, tls: !!b.tls,
        password: b.password ? String(b.password) : (b.user && old.user === String(b.user).trim() ? old.password : undefined) };
      saveSecrets();
      ensureClient();
      return send(res, 200, { ok: true });
    }
    if (rest === 'forget' && m === 'POST') {
      delete secrets().mqtt; saveSecrets(); ensureClient();
      return send(res, 200, { ok: true });
    }
    if (rest === 'test' && m === 'POST') {
      if (!on()) return fail(res, 400, 'Switch MQTT on and save first');
      ensureClient();
      if (via() === 'broker') await new Promise(r => setTimeout(r, client && !client.ok ? 1500 : 0));
      const ok = await publish(base() + '/event/test', { type: 'test', at: Date.now(), message: 'Hello from ProfessorHome' }, false);
      if (!ok) return fail(res, 502, (via() === 'broker' ? (client && client.error) || 'Not connected to the broker' : lastError) || 'Could not publish');
      Object.keys(cache).forEach(k => delete cache[k]);
      discovery(); states();
      return send(res, 200, { ok: true, topic: base() + '/event/test' });
    }
    return fail(res, 404, 'not found');
  }
  return { watch, route, Client };
};

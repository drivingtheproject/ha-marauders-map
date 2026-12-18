/* Home Assistant with one long-lived token kept on this server (secrets.json), so every screen
 * can show and switch things without signing in, and no browser ever sees the token.
 *
 *   GET  /api/hass/status     { url, shared, ok, version, error }   shared = a token is saved
 *   POST /api/hass/setup      { url, token }  checks it against HA, then keeps it (token optional to keep the old one)
 *   POST /api/hass/forget     drops the token
 *   GET  /api/hass/tts/<file> the assistant's spoken answer (HA's /api/tts_proxy/<file>), passed through so a screen
 *                             on https can play it (HA on plain http would be blocked as mixed content)
 *   GET  /api/hass/camera/<camera.x>[?stream=1]  a camera's picture (or live MJPEG), for the doorbell pop-up:
 *                             through here for the same reason, and so a screen without its own sign-in can show it
 *   WS   /api/hass/websocket  HA's WebSocket API, relayed: the screen's first message (its "auth") is
 *                             swapped for one carrying the saved token; after that the bytes pass straight through.
 */
'use strict';
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

module.exports = function (h) {
  const { secrets, saveSecrets, readJSONBody, send, fail, hassUrl, setHassUrl } = h;
  function s() { return (secrets().hass = secrets().hass || {}); }

  async function check(url, token) {
    const r = await fetch(url + '/api/', { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Home Assistant refused the token'), { status: 400 });
    if (!r.ok) throw Object.assign(new Error('Home Assistant answered ' + r.status), { status: 502 });
    const c = await fetch(url + '/api/config', { headers: { Authorization: 'Bearer ' + token } }).then(x => x.ok ? x.json() : {}, () => ({}));
    return { version: c.version || '', name: c.location_name || '' };
  }

  async function route(req, res, rest) {
    const m = req.method;
    if (rest === 'status' && m === 'GET') {
      const url = hassUrl(), out = { url, shared: !!s().token };
      if (url && s().token) {
        try { Object.assign(out, await check(url, s().token), { ok: true }); }
        catch (e) { out.ok = false; out.error = e.cause ? 'Could not reach ' + url : e.message; }
      }
      return send(res, 200, out);
    }
    if (rest === 'setup' && m === 'POST') {
      const b = await readJSONBody(req);
      const url = String(b.url || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\/[^/\s]+$/.test(url)) return fail(res, 400, 'Like http://192.168.68.122:8123');
      const token = String(b.token || '').trim() || s().token;
      if (!token) return fail(res, 400, 'Paste a long-lived access token');
      let info;
      try { info = await check(url, token); }
      catch (e) { return fail(res, e.status || 502, e.cause ? 'Could not reach Home Assistant at ' + url : e.message); }
      s().token = token;
      saveSecrets();
      setHassUrl(url, true);
      return send(res, 200, Object.assign({ ok: true }, info));
    }
    if (rest.startsWith('tts/') && m === 'GET') {
      const name = rest.slice(4), url = hassUrl();
      if (!/^[\w.-]{1,200}$/.test(name)) return fail(res, 400, 'bad name');
      if (!url) return fail(res, 409, 'Home Assistant is not set up on the server');
      let r;
      try {
        r = await fetch(url + '/api/tts_proxy/' + name, { headers: s().token ? { Authorization: 'Bearer ' + s().token } : {} });
      } catch (e) { return fail(res, 502, 'Could not reach Home Assistant'); }
      if (!r.ok || !r.body) return fail(res, r.status === 404 ? 404 : 502, 'Home Assistant answered ' + r.status);
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'audio/mpeg', 'Cache-Control': 'no-store' });
      const rd = r.body.getReader();
      try {
        for (;;) { const c = await rd.read(); if (c.done) break; if (!res.write(Buffer.from(c.value))) await new Promise(ok => res.once('drain', ok)); }
      } catch (e) { /* HA or the screen went away */ }
      return res.end();
    }
    const cam = rest.match(/^camera\/(camera\.[\w]{1,120})$/);
    if (cam && m === 'GET') {
      const url = hassUrl();
      if (!url || !s().token) return fail(res, 409, 'Home Assistant is not set up on the server');
      const live = /[?&]stream=1/.test(req.url);
      let r;
      try {
        r = await fetch(url + '/api/camera_proxy' + (live ? '_stream' : '') + '/' + cam[1], { headers: { Authorization: 'Bearer ' + s().token } });
      } catch (e) { return fail(res, 502, 'Could not reach Home Assistant'); }
      if (!r.ok || !r.body) return fail(res, r.status === 404 ? 404 : 502, 'Home Assistant answered ' + r.status);
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'no-store' });
      const rd = r.body.getReader();
      req.on('close', () => { try { rd.cancel(); } catch (e) {} });
      try {
        for (;;) { const c = await rd.read(); if (c.done) break; if (!res.write(Buffer.from(c.value))) await new Promise(ok => res.once('drain', ok)); }
      } catch (e) { /* the screen closed it */ }
      return res.end();
    }
    if (rest === 'forget' && m === 'POST') {
      secrets().hass = {};
      saveSecrets();
      setHassUrl(hassUrl(), false);
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, 'not found');
  }

  // ── the WebSocket relay ──
  // one frame from the browser: [fin/opcode][mask|len][ext len][mask key][payload]
  function readFrame(buf) {
    if (buf.length < 2) return null;
    let len = buf[1] & 127, off = 2;
    if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buf.length < 10) return null; len = Number(buf.readBigUInt64BE(2)); off = 10; }
    const masked = buf[1] & 128;
    const key = masked ? buf.slice(off, off + 4) : null;
    if (masked) off += 4;
    if (buf.length < off + len) return null;
    const data = Buffer.from(buf.slice(off, off + len));
    if (key) for (let i = 0; i < data.length; i++) data[i] ^= key[i & 3];
    return { opcode: buf[0] & 15, data, size: off + len };
  }
  // a text frame as a client sends it (masked)
  function textFrame(str) {
    const data = Buffer.from(str), key = crypto.randomBytes(4), n = data.length;
    const head = n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0x80 | 126, n >> 8, n & 255]);
    for (let i = 0; i < n; i++) data[i] ^= key[i & 3];
    return Buffer.concat([head, key, data]);
  }

  function upgrade(req, sock, head) {
    const base = hassUrl(), token = s().token;
    const refuse = (code, why) => { sock.end('HTTP/1.1 ' + code + ' ' + why + '\r\nConnection: close\r\n\r\n'); };
    if (!base || !token) return refuse(409, 'Home Assistant is not set up on the server');
    const key = req.headers['sec-websocket-key'];
    if (!key) return refuse(400, 'Bad Request');
    const u = new URL(base);
    const secure = u.protocol === 'https:', port = +u.port || (secure ? 443 : 80);
    const up = secure ? tls.connect({ host: u.hostname, port, servername: u.hostname }) : net.connect({ host: u.hostname, port });
    const ready = secure ? 'secureConnect' : 'connect';
    let fromScreen = head && head.length ? Buffer.from(head) : Buffer.alloc(0), authed = false, upReady = false;
    sock.setNoDelay(true);
    up.on(ready, () => {
      upReady = true;
      up.setNoDelay(true);
      // the browser's own key, so HA's answer (Sec-WebSocket-Accept) is right for the browser too
      up.write('GET /api/websocket HTTP/1.1\r\nHost: ' + u.host + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
      up.pipe(sock);
      pump();
    });
    function pump() {
      if (authed || !upReady) return;
      const f = readFrame(fromScreen);
      if (!f) return;
      let msg = null;
      try { msg = JSON.parse(f.data.toString('utf8')); } catch (e) {}
      if (f.opcode !== 1 || !msg || msg.type !== 'auth') { sock.destroy(); up.destroy(); return; }
      authed = true;
      up.write(textFrame(JSON.stringify({ type: 'auth', access_token: token })));
      const restBytes = fromScreen.slice(f.size);
      fromScreen = null;
      if (restBytes.length) up.write(restBytes);
      sock.pipe(up);
    }
    function onData(d) {
      if (authed) return;
      fromScreen = Buffer.concat([fromScreen, d]);
      if (fromScreen.length > 65536) { sock.destroy(); up.destroy(); return; }
      pump();
    }
    sock.on('data', onData);
    // once piping, stop buffering
    const close = () => { sock.destroy(); up.destroy(); };
    sock.on('error', close); up.on('error', close);
    sock.on('close', close); up.on('close', close);
    // sock.pipe(up) also emits 'data' to onData, which ignores it once authed
  }

  return { route, upgrade };
};

#!/usr/bin/env node
/* ProfessorHome server: serves the family app and keeps its data. No dependencies, Node 18+.
 *
 *   GET  /                      the app (../app)
 *   GET  /api/docs              every stored document  { key: { rev, value } }
 *   PUT  /api/docs/:key         { value, rev }  rev = the rev you changed; 409 + the newer doc if someone was faster
 *   GET  /api/stream            server-sent events: "doc" { key, rev, value } whenever a document changes
 *   GET  /api/photos            [{ name, url, at }]       POST /api/photos?name=x.jpg (raw image body)
 *   DELETE /api/photos/:name    GET /photos/:name
 *   /api/google/...             Google Calendar, signed in with the family's own Google key (see README)
 *   /api/outlook/...            Outlook / Microsoft 365 calendars (outlook.js)
 *   /api/immich/...             photos from an Immich server (immich.js)
 *   POST /api/message           { text, by, to, urgent }: a message for the wall (pops up on every screen)
 *   GET  /api/bins/ics          the bin calendar link from 🔑 → Bins, fetched here { text } (kept 3 hours, ?fresh=1)
 *   POST /api/hass/token        passes a Home Assistant sign-in to the HA address in settings
 *                               (HA does not answer cross-site token requests from a browser)
 *   /api/hass/...               one long-lived HA token kept here, HA relayed to every screen (hass.js)
 *
 * Data lives in DATA_DIR (default ../data; /data in the add-on): professorhome.db (SQLite, see db.js), photos/, uploads/, backups/.
 * The secrets in it (Google, Outlook, Immich, MQTT and Home Assistant keys) are never sent to a browser. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.env.PORT || 8099;
const APP_DIR = path.resolve(process.env.APP_DIR || path.join(__dirname, '..', 'app'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const PHOTOS = path.join(DATA_DIR, 'photos');
const UPLOADS = path.join(DATA_DIR, 'uploads');       // floor plans and other pictures that are not album photos
const MAX_PHOTO = 40 * 1024 * 1024;
const MAX_JSON = 8 * 1024 * 1024;
const GOOGLE_REDIRECT = 'http://127.0.0.1:53682/';
const GOOGLE_TOKEN = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';      // overridable for tests
const GEOCODE = process.env.GEOCODE_URL || 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER = process.env.WEATHER_URL || 'https://api.open-meteo.com/v1/forecast';
let weatherCache = { key: '', at: 0, data: null };
let binsIcsCache = { url: '', at: 0, text: '' };
const GOOGLE_API = process.env.GOOGLE_API_URL || 'https://www.googleapis.com/calendar/v3';
const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events';

fs.mkdirSync(PHOTOS, { recursive: true });
fs.mkdirSync(UPLOADS, { recursive: true });
const mods = require('./modules')(APP_DIR, DATA_DIR);   // 🔑 → 🧩 Modules: the family's own module packages

// ── small JSON files, written atomically ────────────────────────────────────
function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJSON(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

// the family's data: SQLite (db.js), or the old JSON files on a Node without node:sqlite
const DB = require('./db')(DATA_DIR);
const store = { docs: DB.docs };
const secrets = DB.secrets();
function saveSecrets() { DB.saveSecrets(); }

// keep a daily JSON copy of every document for 14 days (🔑 → 💾 Backup can go back to one)
function backup() {
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const f = path.join(dir, 'store-' + day + '.json');
  if (!fs.existsSync(f) && Object.keys(store.docs).length) writeJSON(f, store);
  fs.readdirSync(dir).filter(n => /^store-\d{4}-\d\d-\d\d\.json$/.test(n)).sort().reverse().slice(14).forEach(n => fs.unlinkSync(path.join(dir, n)));
}
setInterval(backup, 3600 * 1000);
backup();

// ── live updates ────────────────────────────────────────────────────────────
const clients = new Set();
function broadcast(event, data) {
  const msg = 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
  clients.forEach(res => res.write(msg));
}
setInterval(() => clients.forEach(res => res.write(': ping\n\n')), 25000);

// ── helpers ─────────────────────────────────────────────────────────────────
function send(res, status, body, headers) {
  const isBuf = Buffer.isBuffer(body);
  const data = isBuf ? body : JSON.stringify(body === undefined ? {} : body);
  res.writeHead(status, Object.assign({
    'Content-Type': isBuf ? 'application/octet-stream' : 'application/json',
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(data);
}
function fail(res, status, message) { send(res, status, { error: message }); }

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > max) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); return; }
      parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
async function readJSONBody(req) {
  const b = await readBody(req, MAX_JSON);
  if (!b.length) return {};
  try { return JSON.parse(b.toString('utf8')); } catch (e) { throw Object.assign(new Error('bad JSON'), { status: 400 }); }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.yaml': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};
function serveFile(req, res, root, rel, cache) {
  const file = path.join(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) return fail(res, 403, 'no');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return fail(res, 404, 'not found');
    const etag = '"' + st.size.toString(36) + '-' + st.mtimeMs.toString(36) + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    const head = {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      ETag: etag, 'Accept-Ranges': 'bytes',
      'Cache-Control': cache || 'no-cache'
    };
    // byte ranges: Safari and iPhones only play audio (voice notes) when the server can send parts of it
    const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (rg && st.size && (rg[1] || rg[2])) {
      let a = rg[1] ? +rg[1] : Math.max(0, st.size - +rg[2]), z = rg[1] && rg[2] ? Math.min(+rg[2], st.size - 1) : st.size - 1;
      if (a > z || a >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
      res.writeHead(206, Object.assign(head, { 'Content-Range': 'bytes ' + a + '-' + z + '/' + st.size, 'Content-Length': z - a + 1 }));
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(file, { start: a, end: z }).pipe(res);
    }
    res.writeHead(200, Object.assign(head, { 'Content-Length': st.size }));
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

// ── documents (family, tasks, activity, lists, events, ...) ─────────────────
const KEY_RE = /^[a-z][a-z0-9_-]{0,40}$/;
function putDoc(key, value, baseRev, by) {
  const cur = store.docs[key];
  const rev = cur ? cur.rev : 0;
  if (baseRev !== rev) return { conflict: true, doc: cur || { rev: 0, value: null } };
  const doc = { rev: rev + 1, value: value, at: Date.now() };
  store.docs[key] = doc;
  DB.saveDoc(key);
  if (key === 'activity') { try { notify.watch(cur && cur.value, value); } catch (e) { console.error(e); } }
  docWatchers.forEach(fn => { try { fn(key, cur && cur.value, value); } catch (e) { console.error(e); } });
  broadcast('doc', { key: key, rev: doc.rev, value: value, by: by ? String(by).slice(0, 20) : undefined });
  return { doc: doc };
}

// ── photos ──────────────────────────────────────────────────────────────────
const PHOTO_RE = /^[\w .()-]{1,120}\.(jpe?g|png|webp|gif)$/i;
function listPhotos() {
  return fs.readdirSync(PHOTOS).filter(n => PHOTO_RE.test(n)).map(n => {
    const st = fs.statSync(path.join(PHOTOS, n));
    return { name: n, url: '/photos/' + encodeURIComponent(n), at: st.mtimeMs, size: st.size };
  }).sort((a, b) => b.at - a.at);
}
function freeName(name, dir, want) {
  dir = dir || PHOTOS;
  let base = path.basename(name).replace(/[^\w .()-]+/g, '_').slice(0, 100) || 'photo.jpg';
  if (want) base = base.replace(/\.[^.]*$/, '') + want;             // the type the file really is
  else if (!PHOTO_RE.test(base)) base = base.replace(/\.[^.]*$/, '') + '.jpg';
  const ext = path.extname(base), stem = base.slice(0, -ext.length);
  let n = base, i = 1;
  while (fs.existsSync(path.join(dir, n))) n = stem + '-' + (i++) + ext;
  return n;
}

// ── Google Calendar (the family's own OAuth client, "Desktop app" type) ─────
const google = {
  status() {
    const g = secrets.google || {};
    return { configured: !!(g.clientId && g.clientSecret), signedIn: !!g.refreshToken, email: g.email || null };
  },
  start(body) {
    const g = secrets.google = secrets.google || {};
    if (body.clientId) g.clientId = String(body.clientId).trim();
    if (body.clientSecret) g.clientSecret = String(body.clientSecret).trim();
    if (!g.clientId || !g.clientSecret) throw Object.assign(new Error('Paste the Client ID and Client secret first'), { status: 400 });
    g.state = crypto.randomBytes(12).toString('hex');
    g.verifier = crypto.randomBytes(32).toString('base64url');
    saveSecrets();
    const challenge = crypto.createHash('sha256').update(g.verifier).digest('base64url');
    const q = new URLSearchParams({
      client_id: g.clientId, redirect_uri: GOOGLE_REDIRECT, response_type: 'code', scope: GOOGLE_SCOPES,
      access_type: 'offline', prompt: 'consent', state: g.state, code_challenge: challenge, code_challenge_method: 'S256'
    });
    return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q };
  },
  async finish(body) {
    const g = secrets.google || {};
    let u;
    try { u = new URL(String(body.url || '').trim()); } catch (e) { throw Object.assign(new Error('That is not the address from the browser bar'), { status: 400 }); }
    if (u.searchParams.get('error')) throw Object.assign(new Error('Google said: ' + u.searchParams.get('error')), { status: 400 });
    const code = u.searchParams.get('code');
    if (!code) throw Object.assign(new Error('No code in that address. Copy the whole address from the bar.'), { status: 400 });
    if (g.state && u.searchParams.get('state') !== g.state) throw Object.assign(new Error('That sign-in is from an older attempt. Start again.'), { status: 400 });
    const scope = u.searchParams.get('scope') || '';
    const t = await google.token({ grant_type: 'authorization_code', code, redirect_uri: GOOGLE_REDIRECT, code_verifier: g.verifier });
    if (!t.refresh_token) throw Object.assign(new Error('Google gave no lasting sign-in. Remove the app\'s access in your Google account and try again.'), { status: 400 });
    g.refreshToken = t.refresh_token;
    g.accessToken = t.access_token; g.expires = Date.now() + (t.expires_in - 60) * 1000;
    delete g.state; delete g.verifier;
    saveSecrets();
    return { ok: true, partial: scope && scope.indexOf('calendar.events') < 0 };
  },
  async token(fields) {
    const g = secrets.google || {};
    const r = await fetch(GOOGLE_TOKEN, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(Object.assign({ client_id: g.clientId, client_secret: g.clientSecret }, fields))
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = j.error === 'invalid_grant' ? 'The Google sign-in has expired. Sign in again from 🔑 → Calendars.'
        : j.error === 'invalid_client' ? 'Google did not accept the Client ID or secret.' : 'Google: ' + (j.error_description || j.error || r.status);
      throw Object.assign(new Error(msg), { status: 502, expired: j.error === 'invalid_grant' });
    }
    return j;
  },
  async access() {
    const g = secrets.google || {};
    if (!g.refreshToken) throw Object.assign(new Error('Google is not signed in'), { status: 409 });
    if (g.accessToken && g.expires > Date.now()) return g.accessToken;
    const t = await google.token({ grant_type: 'refresh_token', refresh_token: g.refreshToken });
    g.accessToken = t.access_token; g.expires = Date.now() + (t.expires_in - 60) * 1000;
    saveSecrets();
    return g.accessToken;
  },
  async api(method, p, body) {
    const tok = await google.access();
    const r = await fetch(GOOGLE_API + p, {
      method, headers: Object.assign({ Authorization: 'Bearer ' + tok }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    if (r.status === 204) return {};
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Google refused that: ' + ((j.error && j.error.message) || r.status)), { status: r.status === 404 ? 404 : 502 });
    return j;
  },
  // event in our shape <-> Google's
  fromGoogle(e, cal) {
    return {
      id: e.id, cal: cal, summary: e.summary || '', location: e.location || '', description: e.description || '',
      allDay: !!(e.start && e.start.date), start: e.start && (e.start.dateTime || e.start.date), end: e.end && (e.end.dateTime || e.end.date),
      recurring: !!e.recurringEventId, link: e.htmlLink
    };
  },
  toGoogle(e) {
    const g = { summary: e.summary, location: e.location || '', description: e.description || '' };
    if (e.allDay) { g.start = { date: e.start.slice(0, 10), dateTime: null }; g.end = { date: e.end.slice(0, 10), dateTime: null }; }
    else {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      g.start = { dateTime: new Date(e.start).toISOString(), timeZone: e.timeZone || tz, date: null };
      g.end = { dateTime: new Date(e.end).toISOString(), timeZone: e.timeZone || tz, date: null };
    }
    return g;
  }
};

async function googleRoute(req, res, rest, q) {
  const m = req.method;
  if (rest === 'status' && m === 'GET') return send(res, 200, google.status());
  if (rest === 'start' && m === 'POST') return send(res, 200, google.start(await readJSONBody(req)));
  if (rest === 'finish' && m === 'POST') return send(res, 200, await google.finish(await readJSONBody(req)));
  if (rest === 'signout' && m === 'POST') {
    const g = secrets.google || {};
    if (g.refreshToken) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(g.refreshToken), { method: 'POST' }).catch(() => {});
    delete g.refreshToken; delete g.accessToken;
    if ((await readJSONBody(req)).forget) secrets.google = {};
    saveSecrets();
    return send(res, 200, google.status());
  }
  if (rest === 'calendars' && m === 'GET') {
    const j = await google.api('GET', '/users/me/calendarList?maxResults=250');
    return send(res, 200, (j.items || []).map(c => ({
      id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, primary: !!c.primary,
      writable: c.accessRole === 'owner' || c.accessRole === 'writer'
    })));
  }
  const em = rest.match(/^events(?:\/([^/]+)\/([^/]+))?$/);
  if (em) {
    if (m === 'GET' && !em[1]) {
      const cal = q.get('cal');
      if (!cal) return fail(res, 400, 'cal missing');
      const p = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '500', timeMin: q.get('start'), timeMax: q.get('end') });
      const j = await google.api('GET', '/calendars/' + encodeURIComponent(cal) + '/events?' + p);
      return send(res, 200, (j.items || []).filter(e => e.status !== 'cancelled').map(e => google.fromGoogle(e, cal)));
    }
    if (m === 'POST' && !em[1]) {
      const b = await readJSONBody(req);
      if (!b.cal || !b.summary || !b.start || !b.end) return fail(res, 400, 'cal, summary, start and end are needed');
      const j = await google.api('POST', '/calendars/' + encodeURIComponent(b.cal) + '/events', google.toGoogle(b));
      return send(res, 200, google.fromGoogle(j, b.cal));
    }
    const cal = decodeURIComponent(em[1] || ''), id = decodeURIComponent(em[2] || '');
    if (m === 'PATCH' && id) {
      const b = await readJSONBody(req);
      const j = await google.api('PATCH', '/calendars/' + encodeURIComponent(cal) + '/events/' + encodeURIComponent(id), google.toGoogle(b));
      return send(res, 200, google.fromGoogle(j, cal));
    }
    if (m === 'DELETE' && id) {
      await google.api('DELETE', '/calendars/' + encodeURIComponent(cal) + '/events/' + encodeURIComponent(id));
      return send(res, 200, { ok: true });
    }
  }
  return fail(res, 404, 'not found');
}

// ── Home Assistant sign-in relay ────────────────────────────────────────────
function hassUrl() {
  const c = store.docs.config && store.docs.config.value;
  const u = (c && c.settings && c.settings.hass && c.settings.hass.url) || (secrets.hass && secrets.hass.url);
  return u ? String(u).replace(/\/+$/, '') : '';
}
// the address goes in the settings every screen reads; "shared" tells screens to come through this server
function setHassUrl(url, shared) {
  secrets.hass = Object.assign({}, secrets.hass, { url: url });
  saveSecrets();
  const cur = store.docs.config;
  if (!cur || !cur.value) return;
  const v = JSON.parse(JSON.stringify(cur.value));
  v.settings = v.settings || {};
  v.settings.hass = Object.assign({}, v.settings.hass, { url: url, shared: !!shared });
  putDoc('config', v, cur.rev, 'server');
}
async function hassToken(req, res) {
  const b = await readJSONBody(req);
  const base = hassUrl();
  if (!base) return fail(res, 400, 'Set the Home Assistant address in 🔑 → Home Assistant first');
  const fields = {};
  ['grant_type', 'code', 'refresh_token', 'client_id'].forEach(k => { if (b[k]) fields[k] = String(b[k]); });
  try {
    const r = await fetch(base + '/auth/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields)
    });
    const text = await r.text();
    res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(text);
  } catch (e) { fail(res, 502, 'Could not reach Home Assistant at ' + base); }
}

// ── Outlook and Immich (their own files) ──────────────────────────────────
const helpers = {
  secrets: () => secrets, saveSecrets, readJSONBody, send, fail,
  setting: name => { const c = store.docs.config && store.docs.config.value; return c && c.settings ? c.settings[name] : undefined; }
};
const outlookRoute = require('./outlook')(helpers);
const immichRoute = require('./immich')(helpers);
const hass = require('./hass')(Object.assign({ hassUrl, setHassUrl }, helpers));

// Home Assistant's REST API with the shared token (for pings to phones and MQTT through HA)
async function hassFetch(pathname, body) {
  const url = hassUrl(), token = secrets.hass && secrets.hass.token;
  if (!url || !token) throw new Error('Home Assistant is not connected on the server (🔑 → Connections)');
  const r = await fetch(url + pathname, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error('Home Assistant answered ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 120));
  return r.json().catch(() => null);
}
const hassCall = (domain, service, data) => hassFetch('/api/services/' + domain + '/' + service, data || {});
const hassGet = p => hassFetch(p);
const config = () => store.docs.config && store.docs.config.value;
const docWatchers = [];
const notify = require('./notify')(Object.assign({ hassCall, hassGet, config }, helpers));
const mqtt = require('./mqtt')(Object.assign({ hassCall, config, activity: () => store.docs.activity && store.docs.activity.value,
  version: () => require('./package.json').version }, helpers));
docWatchers.push(mqtt.watch);
const updateRoute = require('./update')(Object.assign({ version: () => require('./package.json').version,
  onUpdating: () => broadcast('updating', { from: require('./package.json').version }) }, helpers));

// ── router ──────────────────────────────────────────────────────────────────
async function route(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  const m = req.method;

  if (p === '/api/ping') return send(res, 200, { ok: true, version: require('./package.json').version, storage: DB.engine });
  if (p === '/api/storage' && m === 'GET') {
    return send(res, 200, { engine: DB.engine, file: path.basename(DB.file), size: DB.size(), docs: Object.keys(store.docs).length, node: process.version });
  }
  if (p === '/api/docs' && m === 'GET') {
    const out = {};
    Object.keys(store.docs).forEach(k => { out[k] = { rev: store.docs[k].rev, value: store.docs[k].value }; });
    return send(res, 200, out);
  }
  const dm = p.match(/^\/api\/docs\/([^/]+)$/);
  if (dm && m === 'PUT') {
    if (!KEY_RE.test(dm[1])) return fail(res, 400, 'bad key');
    const b = await readJSONBody(req);
    const r = putDoc(dm[1], b.value === undefined ? null : b.value, +b.rev || 0, b.by);
    if (r.conflict) return send(res, 409, { rev: r.doc.rev, value: r.doc.value });
    return send(res, 200, { rev: r.doc.rev });
  }
  // ── backup and restore (🔑 → 💾 Backup). Secrets (tokens) and photo files are not in it. ──
  if (p === '/api/backup' && m === 'GET') {
    const docs = {};
    Object.keys(store.docs).forEach(k => { docs[k] = store.docs[k].value; });
    const day = new Date().toISOString().slice(0, 10);
    return send(res, 200, Buffer.from(JSON.stringify({ app: 'professorhome', version: require('./package.json').version, at: Date.now(), docs }, null, 1)),
      { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="professorhome-backup-' + day + '.json"' });
  }
  if (p === '/api/backups' && m === 'GET') {
    const dir = path.join(DATA_DIR, 'backups');
    let list = [];
    try { list = fs.readdirSync(dir).filter(n => /^store-[\w-]+\.json$/.test(n)).map(n => { const st = fs.statSync(path.join(dir, n)); return { name: n, at: st.mtimeMs, size: st.size }; }); } catch (e) {}
    return send(res, 200, list.sort((a, b) => b.name.localeCompare(a.name)));
  }
  if (p === '/api/restore' && m === 'POST') {
    const b = await readJSONBody(req);
    let docs = null;
    if (b.from) {
      if (!/^store-[\w-]+\.json$/.test(b.from)) return fail(res, 400, 'bad name');
      const old = readJSON(path.join(DATA_DIR, 'backups', b.from), null);
      if (!old || !old.docs) return fail(res, 404, 'That copy is gone');
      docs = {}; Object.keys(old.docs).forEach(k => { docs[k] = old.docs[k] && old.docs[k].value; });
    } else if (b.docs && typeof b.docs === 'object') docs = b.docs;
    if (!docs || !docs.config || typeof docs.config !== 'object') return fail(res, 400, 'That is not a ProfessorHome backup');
    // keep what there is now, in case
    const dir = path.join(DATA_DIR, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
    fs.writeFileSync(path.join(dir, 'store-' + stamp + '-before-restore.json'), JSON.stringify(store));
    Object.keys(docs).forEach(k => {
      if (!KEY_RE.test(k)) return;
      const cur = store.docs[k];
      store.docs[k] = { rev: (cur ? cur.rev : 0) + 1, value: docs[k], at: Date.now() };
      broadcast('doc', { key: k, rev: store.docs[k].rev, value: docs[k], by: 'restore' });
    });
    DB.saveDocs(Object.keys(docs).filter(k => KEY_RE.test(k)));
    return send(res, 200, { ok: true, docs: Object.keys(docs).length });
  }
  if (p === '/api/stream' && m === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    // which version this server is: a screen still on an older app reloads itself (after an update)
    res.write('event: hello\ndata: ' + JSON.stringify({ version: require('./package.json').version }) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (p === '/api/photos' && m === 'GET') return send(res, 200, listPhotos());
  if (p === '/api/photos' && m === 'POST') {
    const type = (req.headers['content-type'] || '').toLowerCase();
    if (!/^image\/(jpeg|png|webp|gif)/.test(type)) return fail(res, 415, 'JPEG, PNG, WebP or GIF only');
    const body = await readBody(req, MAX_PHOTO);
    let name = u.searchParams.get('name') || ('photo-' + Date.now() + '.' + type.split('/')[1].replace('jpeg', 'jpg'));
    name = freeName(name);
    fs.writeFileSync(path.join(PHOTOS, name), body);
    broadcast('photos', {});
    return send(res, 200, { name: name, url: '/photos/' + encodeURIComponent(name) });
  }
  if (p === '/api/uploads' && m === 'POST') {
    const type = (req.headers['content-type'] || '').toLowerCase();
    if (!/^(image\/(jpeg|png|webp|gif|svg\+xml)|audio\/(webm|ogg|mp4|mpeg))/.test(type)) return fail(res, 415, 'pictures or voice notes only');
    const body = await readBody(req, MAX_PHOTO);
    const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg',
      'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/mpeg': '.mp3' };
    const name = freeName(u.searchParams.get('name') || 'picture.jpg', UPLOADS, EXT[type.split(';')[0].trim()] || '.jpg');
    fs.writeFileSync(path.join(UPLOADS, name), body);
    return send(res, 200, { name: name, url: '/uploads/' + encodeURIComponent(name) });
  }
  const pm = p.match(/^\/api\/photos\/([^/]+)$/);
  if (pm && m === 'DELETE') {
    if (!PHOTO_RE.test(pm[1])) return fail(res, 400, 'bad name');
    try { fs.unlinkSync(path.join(PHOTOS, pm[1])); } catch (e) { return fail(res, 404, 'not found'); }
    broadcast('photos', {});
    return send(res, 200, { ok: true });
  }
  if (p.startsWith('/api/google/')) return googleRoute(req, res, p.slice(12), u.searchParams);
  if (p.startsWith('/api/outlook/')) return outlookRoute(req, res, p.slice(13), u.searchParams);
  if (p.startsWith('/api/immich/')) return immichRoute(req, res, p.slice(12), u.searchParams);
  if (p === '/api/hass/token' && m === 'POST') return hassToken(req, res);
  if (p.startsWith('/api/hass/')) return hass.route(req, res, p.slice(10));
  if (p.startsWith('/api/notify/')) return notify.route(req, res, p.slice(12));
  if (p.startsWith('/api/mqtt/')) return mqtt.route(req, res, p.slice(10));
  if (p.startsWith('/api/update/')) return updateRoute(req, res, p.slice(12), u.searchParams);
  // a message for the wall from outside the app (a Home Assistant automation, a phone shortcut):
  // POST /api/message { text, by, to (a member's name or id, optional), urgent }. It pops up on every screen.
  if (p === '/api/message' && m === 'POST') {
    const b = await readJSONBody(req);
    const text = String(b.text || b.message || '').trim().slice(0, 300);
    if (!text) return fail(res, 400, 'text is missing');
    const conf = (store.docs.config && store.docs.config.value) || {};
    const want = String(b.to || '').trim().toLowerCase();
    const to = want ? ((conf.members || []).filter(x => x.id === b.to || String(x.name || '').toLowerCase() === want || String(x.nick || '').toLowerCase() === want)[0] || {}).id : undefined;
    const cur = store.docs.lists || { rev: 0, value: null };
    const lists = JSON.parse(JSON.stringify(cur.value || { lists: [] }));
    const now = Date.now();
    lists.notes = (lists.notes || []).filter(n => now - n.at < 30 * 86400000);
    const note = { id: now.toString(36) + crypto.randomBytes(2).toString('hex'), text, by: String(b.by || b.from || 'Home Assistant').slice(0, 30), at: now,
      color: '#cfe6ff', to: to || undefined, urgent: b.urgent ? true : undefined, via: 'api' };
    lists.notes.push(note);
    const r = putDoc('lists', lists, cur.rev, 'server');
    if (r.conflict) return fail(res, 409, 'busy, try again');
    return send(res, 200, { ok: true, id: note.id });
  }
  if (p === '/api/geocode' && m === 'GET') {
    // place search for 🔑 → Home (Open-Meteo, free, no key)
    const q = (u.searchParams.get('q') || '').trim().slice(0, 80);
    if (q.length < 2) return send(res, 200, []);
    try {
      const r = await fetch(GEOCODE + '?count=6&language=en&format=json&name=' + encodeURIComponent(q));
      const j = await r.json();
      return send(res, 200, (j.results || []).map(x => ({
        name: x.name, region: x.admin1 || '', country: x.country || '', countryCode: x.country_code || '',
        lat: x.latitude, lon: x.longitude, timezone: x.timezone || ''
      })));
    } catch (e) { return fail(res, 502, 'Could not search places right now'); }
  }
  if (p === '/api/bins/ics' && m === 'GET') {
    // the council's bin calendar link from 🔑 → Bins (only that link, so the server is no open proxy), kept for 3 hours
    const conf = store.docs.config && store.docs.config.value, bc = (conf && conf.settings && conf.settings.binCal) || {};
    const url = String(bc.url || '').trim().replace(/^webcals?:\/\//i, 'https://');
    if (!/^https?:\/\//i.test(url)) return fail(res, 409, 'Add the bin calendar link in 🔑 → Bins first');
    const fresh = u.searchParams.get('fresh') === '1';
    if (!fresh && binsIcsCache.url === url && Date.now() - binsIcsCache.at < 3 * 3600000) return send(res, 200, { text: binsIcsCache.text, at: binsIcsCache.at });
    try {
      const get = x => fetch(x, { headers: { Accept: 'text/calendar, */*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      // webcal:// is usually https, sometimes plain http
      const r = await get(url).catch(e => { if (/^webcal:/i.test(bc.url.trim())) return get(url.replace(/^https:/i, 'http:')); throw e; });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      if (text.length > 3 * 1024 * 1024) throw new Error('too big');
      if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('not a calendar');
      binsIcsCache = { url, at: Date.now(), text };
      return send(res, 200, { text, at: binsIcsCache.at });
    } catch (e) {
      if (binsIcsCache.url === url && binsIcsCache.text) return send(res, 200, { text: binsIcsCache.text, at: binsIcsCache.at, stale: true });
      return fail(res, 502, 'Could not fetch the bin calendar (' + e.message + ')');
    }
  }
  if (p === '/api/weather' && m === 'GET') {
    // today's and tomorrow's weather for the house (Open-Meteo, free, no key), kept for 20 minutes
    const conf = store.docs.config && store.docs.config.value, place = (conf && conf.house && conf.house.place) || {};
    const lat = +(u.searchParams.get('lat') || place.lat), lon = +(u.searchParams.get('lon') || place.lon);
    if (!isFinite(lat) || !isFinite(lon) || (!lat && !lon)) return fail(res, 409, 'Set the home’s place in 🔑 → Home first');
    const key = lat.toFixed(2) + ',' + lon.toFixed(2);
    if (weatherCache.key === key && Date.now() - weatherCache.at < 20 * 60000) return send(res, 200, weatherCache.data);
    try {
      const r = await fetch(WEATHER + '?latitude=' + lat + '&longitude=' + lon + '&timezone=auto&forecast_days=2' +
        '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m' +
        '&hourly=temperature_2m,precipitation_probability,weather_code' +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,weather_code,sunrise,sunset');
      if (!r.ok) throw new Error('weather ' + r.status);
      const data = await r.json();
      weatherCache = { key, at: Date.now(), data };
      return send(res, 200, data);
    } catch (e) { return fail(res, 502, 'Could not get the weather right now'); }
  }
  // ── modules (🔑 → 🧩 Modules) ──
  if (p === '/api/modules' && m === 'GET') return send(res, 200, { modules: mods.list(), folder: mods.OWN, market: mods.DEFAULT_MARKET });
  if (p === '/api/modules/market' && m === 'GET') return send(res, 200, await mods.market(u.searchParams.get('url') || ''));
  if (p === '/api/modules/install' && m === 'POST') {
    const b = await readJSONBody(req);
    return send(res, 200, { module: await mods.installUrl(String(b.url || '').trim()) });
  }
  if (p === '/api/modules/upload' && m === 'POST') return send(res, 200, { module: mods.installZip(await readBody(req, 30 * 1024 * 1024)) });
  const modm = p.match(/^\/api\/modules\/([^/]+)$/);
  if (modm && m === 'DELETE') { mods.remove(modm[1]); return send(res, 200, { ok: true }); }
  if (p.startsWith('/api/')) return fail(res, 404, 'not found');

  if (m !== 'GET' && m !== 'HEAD') return fail(res, 405, 'no');
  if (p.startsWith('/photos/')) return serveFile(req, res, PHOTOS, p.slice(8), 'public, max-age=86400');
  if (p.startsWith('/uploads/')) return serveFile(req, res, UPLOADS, p.slice(9), 'public, max-age=86400');
  if (p.startsWith('/ext/')) return serveFile(req, res, mods.OWN, p.slice(5));      // the family's own modules
  // /admin is the app opening straight into the Grown-ups' Room
  if (p === '/admin/') { res.writeHead(302, { Location: '/admin' + (u.search || '') }); return res.end(); }
  if (p === '/guide') { res.writeHead(302, { Location: 'guide/' }); return res.end(); }
  if (p === '/guide/') return serveFile(req, res, APP_DIR, 'guide/index.html');   // the HTML guide (tools/build-guide.js)
  return serveFile(req, res, APP_DIR, p === '/' || p === '/admin' ? 'index.html' : p.slice(1));
}

function handle(req, res) {
  route(req, res).catch(e => {
    if (!e.status) console.error(e);
    if (!res.headersSent) fail(res, e.status || 500, e.message || 'error');
    else res.end();
  });
}
function upgrade(req, sock, head) {
  if (new URL(req.url, 'http://x').pathname === '/api/hass/websocket') return hass.upgrade(req, sock, head);
  sock.destroy();
}
const server = http.createServer(handle);
server.on('upgrade', upgrade);
server.listen(PORT, () => console.log('ProfessorHome on http://0.0.0.0:' + PORT + '  (data: ' + DATA_DIR + ')'));

// HTTPS too (HTTPS_PORT, 8443; 0 = off). Browsers only lend a page the microphone (voice notes) on https:// or localhost.
// Uses DATA_DIR/tls/cert.pem + key.pem: your own, or a self-signed pair made here with openssl on first start.
const HTTPS_PORT = process.env.HTTPS_PORT == null ? 8443 : +process.env.HTTPS_PORT;
if (HTTPS_PORT) {
  const tls = require('./tls');
  const pair = tls.ensure(path.join(DATA_DIR, 'tls'));
  if (pair) {
    const secure = require('https').createServer(pair, handle);
    secure.on('upgrade', upgrade);
    secure.on('error', e => console.log('HTTPS is off: ' + e.message));
    secure.listen(HTTPS_PORT, () => console.log('ProfessorHome on https://0.0.0.0:' + HTTPS_PORT + (pair.selfSigned ? '  (self-signed certificate)' : '')));
  }
}

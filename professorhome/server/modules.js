/* Modules you add yourself (🔑 → 📦 Modules).
 *
 * A module package is a folder with a module.json in it:
 *   { "id": "floorplan", "name": "Floor map builder", "version": "1.0.0", "author": "...", "icon": "🗺",
 *     "description": "...", "types": [{ "type": "floorplan", "label": "Floor map", "icon": "🗺", "description": "..." }],
 *     "scripts": ["floorplan.js"], "styles": ["floorplan.css"], "files": ["sprites/owl.svg", ...] }
 * Each script calls PH.register(type, {...}) like a built-in module does (docs/modules.md).
 *
 * Where they come from:
 *   app/modules/<id>/module.json     ship with the app (served at /modules/<id>/)
 *   DATA_DIR/modules/<id>/module.json  the family's own: copied in by hand, installed from the
 *                                      marketplace or a link, or uploaded as a .zip (served at /ext/<id>/)
 * A family module with the same id as a built-in one wins (that is how a built-in one gets updated).
 * No dependencies: the .zip reader below handles stored and deflated files, which is what every zip tool writes. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const FILE_RE = /^[\w.@-]+(\/[\w.@-]+)*$/;
const MAX_TOTAL = 30 * 1024 * 1024;
const MAX_FILES = 300;
const DEFAULT_MARKET = process.env.MODULE_MARKET_URL ||
  'https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/marketplace/index.json';

module.exports = function (APP_DIR, DATA_DIR) {
  const OWN = path.join(DATA_DIR, 'modules');
  const BUILTIN = path.join(APP_DIR, 'modules');
  fs.mkdirSync(OWN, { recursive: true });
  let marketCache = { url: '', at: 0, data: null };

  function bad(msg, status) { return Object.assign(new Error(msg), { status: status || 400 }); }
  function safeName(n) { return typeof n === 'string' && FILE_RE.test(n) && n.split('/').indexOf('..') < 0 && n.length < 200; }

  // a module.json made safe to hand to the browser
  function clean(m, where, dir) {
    if (!m || typeof m !== 'object' || !ID_RE.test(m.id || '')) return null;
    const list = k => (Array.isArray(m[k]) ? m[k] : m[k] ? [m[k]] : []).filter(safeName);
    const types = (Array.isArray(m.types) ? m.types : []).filter(t => t && ID_RE.test(t.type || '')).map(t => ({
      type: t.type, label: String(t.label || t.type).slice(0, 60), icon: String(t.icon || m.icon || '📦').slice(0, 12),
      description: String(t.description || '').slice(0, 200), grow: t.grow !== false
    }));
    return {
      id: m.id, name: String(m.name || m.id).slice(0, 60), version: String(m.version || '0.0.0').slice(0, 20),
      author: String(m.author || '').slice(0, 60), icon: String(m.icon || '📦').slice(0, 12),
      description: String(m.description || '').slice(0, 400), homepage: /^https?:\/\//.test(m.homepage || '') ? m.homepage : '',
      minApp: String(m.minApp || ''), types: types, scripts: list('scripts'), styles: list('styles'),
      where: where, base: (where === 'builtin' ? 'modules/' : 'ext/') + m.id + '/', folder: dir
    };
  }
  function readDir(root, where) {
    let names = [];
    try { names = fs.readdirSync(root); } catch (e) { return []; }
    return names.map(n => {
      const dir = path.join(root, n);
      try {
        if (!fs.statSync(dir).isDirectory()) return null;
        const m = clean(JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8')), where, n);
        // the folder name is the id (a copied folder named differently still works, under its folder name)
        if (m && m.id !== n) { m.id = n; m.base = (where === 'builtin' ? 'modules/' : 'ext/') + n + '/'; }
        return m;
      } catch (e) { return null; }
    }).filter(Boolean);
  }
  function list() {
    const out = {};
    readDir(BUILTIN, 'builtin').forEach(m => { out[m.id] = m; });
    readDir(OWN, 'own').forEach(m => { if (out[m.id]) m.replaces = out[m.id].version; out[m.id] = m; });
    return Object.keys(out).sort().map(k => out[k]);
  }

  // put a set of files in DATA_DIR/modules/<id>, replacing what was there
  function writeModule(manifest, files) {
    const m = clean(manifest, 'own');
    if (!m) throw bad('module.json needs an "id" (small letters, numbers, - or _)');
    if (!m.scripts.length) throw bad('module.json needs "scripts": the .js file(s) that register the module');
    m.scripts.concat(m.styles).forEach(f => { if (!files[f]) throw bad('module.json names ' + f + ' but it is not in the module'); });
    const tmp = path.join(OWN, '.' + m.id + '-' + Date.now());
    fs.mkdirSync(tmp, { recursive: true });
    try {
      Object.keys(files).forEach(f => {
        const to = path.join(tmp, f);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, files[f]);
      });
      const dest = path.join(OWN, m.id);
      const old = dest + '.old-' + Date.now();
      if (fs.existsSync(dest)) fs.renameSync(dest, old);
      fs.renameSync(tmp, dest);
      if (fs.existsSync(old)) fs.rmSync(old, { recursive: true, force: true });
    } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
    return list().find(x => x.id === m.id);
  }

  // ── install from a link to its module.json (the marketplace does this too) ──
  async function fetchBuf(url, max) {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw bad('Could not download ' + url + ' (' + r.status + ')', 502);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > max) throw bad('Too big: ' + url, 413);
    return b;
  }
  async function installUrl(url) {
    if (!/^https?:\/\//i.test(url || '')) throw bad('Give the full link to the module’s module.json (or its .zip)');
    if (/\.zip(\?|$)/i.test(url)) return installZip(await fetchBuf(url, MAX_TOTAL));
    const raw = await fetchBuf(url, 256 * 1024);
    let manifest;
    try { manifest = JSON.parse(raw.toString('utf8')); } catch (e) { throw bad('That link is not a module.json'); }
    const m = clean(manifest, 'own');
    if (!m) throw bad('module.json needs an "id"');
    const names = new Set(['module.json'].concat(m.scripts, m.styles, (Array.isArray(manifest.files) ? manifest.files : []).filter(safeName)));
    if (names.size > MAX_FILES) throw bad('Too many files');
    const files = { 'module.json': raw };
    let total = raw.length;
    for (const n of names) {
      if (files[n]) continue;
      files[n] = await fetchBuf(new URL(n, url).href, MAX_TOTAL);
      total += files[n].length;
      if (total > MAX_TOTAL) throw bad('The module is too big (30 MB at most)', 413);
    }
    return writeModule(manifest, files);
  }

  // ── a .zip: module.json at the top, or in one folder (like a GitHub download) ──
  function unzip(buf) {
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw bad('That is not a .zip file');
    const count = buf.readUInt16LE(eocd + 10);
    let at = buf.readUInt32LE(eocd + 16);
    if (count > MAX_FILES * 2) throw bad('Too many files in the .zip');
    const out = {};
    let total = 0;
    for (let i = 0; i < count; i++) {
      if (buf.readUInt32LE(at) !== 0x02014b50) throw bad('The .zip is damaged');
      const method = buf.readUInt16LE(at + 10), csize = buf.readUInt32LE(at + 20), usize = buf.readUInt32LE(at + 24);
      const nlen = buf.readUInt16LE(at + 28), xlen = buf.readUInt16LE(at + 30), clen = buf.readUInt16LE(at + 32);
      const local = buf.readUInt32LE(at + 42);
      const name = buf.slice(at + 46, at + 46 + nlen).toString('utf8');
      at += 46 + nlen + xlen + clen;
      if (name.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store)/.test(name)) continue;
      if (buf.readUInt32LE(local) !== 0x04034b50) throw bad('The .zip is damaged');
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.slice(start, start + csize);
      total += usize;
      if (total > MAX_TOTAL) throw bad('The module is too big (30 MB at most)', 413);
      if (method === 0) out[name] = data;
      else if (method === 8) out[name] = zlib.inflateRawSync(data, { maxOutputLength: MAX_TOTAL });
      else throw bad('The .zip uses a packing this server can’t read (use normal zip)');
    }
    return out;
  }
  function installZip(buf) {
    const all = unzip(buf);
    const man = Object.keys(all).filter(n => /(^|\/)module\.json$/.test(n)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
    if (!man) throw bad('No module.json in the .zip');
    const prefix = man.slice(0, -'module.json'.length);
    let manifest;
    try { manifest = JSON.parse(all[man].toString('utf8')); } catch (e) { throw bad('module.json in the .zip is not valid JSON'); }
    const files = {};
    Object.keys(all).forEach(n => {
      if (!n.startsWith(prefix)) return;
      const rel = n.slice(prefix.length);
      if (safeName(rel)) files[rel] = all[n];
    });
    return writeModule(manifest, files);
  }

  function remove(id) {
    if (!ID_RE.test(id || '')) throw bad('bad id');
    const dir = path.join(OWN, id);
    if (!fs.existsSync(dir)) throw bad('Only modules you added can be removed', 404);
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // the marketplace: a JSON list of modules, each with a link to its module.json or .zip
  async function market(url) {
    url = url || DEFAULT_MARKET;
    if (!/^https?:\/\//i.test(url)) throw bad('The marketplace link must start with https://');
    if (marketCache.url === url && Date.now() - marketCache.at < 10 * 60 * 1000) return marketCache.data;
    const b = await fetchBuf(url, 1024 * 1024);
    let j;
    try { j = JSON.parse(b.toString('utf8')); } catch (e) { throw bad('The marketplace list is not JSON', 502); }
    const items = (Array.isArray(j) ? j : j.modules || []).filter(x => x && ID_RE.test(x.id || '') && /^https?:\/\//.test(x.url || ''))
      .map(x => ({ id: x.id, name: String(x.name || x.id).slice(0, 60), version: String(x.version || '').slice(0, 20),
        author: String(x.author || '').slice(0, 60), icon: String(x.icon || '📦').slice(0, 12),
        description: String(x.description || '').slice(0, 400), url: new URL(x.url, url).href,
        homepage: /^https?:\/\//.test(x.homepage || '') ? x.homepage : '' }));
    const data = { name: String(j.name || 'Modules').slice(0, 60), url: url, modules: items };
    marketCache = { url, at: Date.now(), data };
    return data;
  }

  return { list, installUrl, installZip, remove, market, OWN, DEFAULT_MARKET };
};

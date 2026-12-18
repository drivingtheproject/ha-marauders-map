/* Photos from an Immich server (e.g. on the same Synology). The API key stays on the server;
 * the frame gets pictures through /api/immich/img/<id>, so it never needs the key. */
'use strict';
module.exports = function (h) {
  const { secrets, saveSecrets, readJSONBody, send, fail, setting } = h;
  function s() { return (secrets().immich = secrets().immich || {}); }
  let cache = { key: '', at: 0, list: [] };
  let otd = { day: '', list: [] };

  async function api(p) {
    const c = s();
    if (!c.url || !c.apiKey) throw Object.assign(new Error('Immich is not set up'), { status: 409 });
    const r = await fetch(c.url + '/api' + p, { headers: { 'x-api-key': c.apiKey, Accept: 'application/json' } });
    if (!r.ok) throw Object.assign(new Error('Immich said ' + r.status + (r.status === 401 ? ' (check the API key)' : '')), { status: 502 });
    return r.json();
  }

  return async function route(req, res, rest, q) {
    const m = req.method;
    if (rest === 'status' && m === 'GET') return send(res, 200, { configured: !!(s().url && s().apiKey), url: s().url || '' });
    if (rest === 'setup' && m === 'POST') {
      const b = await readJSONBody(req);
      const url = String(b.url || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
      if (!/^https?:\/\/[^\s]+$/.test(url)) return fail(res, 400, 'Like http://192.168.68.10:2283');
      const old = Object.assign({}, s());
      s().url = url;
      if (b.apiKey) s().apiKey = String(b.apiKey).trim();
      try { await api('/albums'); } catch (e) { secrets().immich = old; return fail(res, 400, 'Could not open Immich: ' + e.message); }
      saveSecrets(); cache.at = 0;
      return send(res, 200, { ok: true });
    }
    if (rest === 'forget' && m === 'POST') { secrets().immich = {}; saveSecrets(); return send(res, 200, { ok: true }); }
    if (rest === 'albums' && m === 'GET') {
      const [own, shared] = await Promise.all([api('/albums'), api('/albums?shared=true').catch(() => [])]);
      const seen = {};
      return send(res, 200, own.concat(shared).filter(a => !seen[a.id] && (seen[a.id] = 1))
        .map(a => ({ id: a.id, name: a.albumName, count: a.assetCount })));
    }
    if (rest === 'photos' && m === 'GET') {
      // ?albums=a,b: only those (the photo screensaver can show its own albums), else the ones chosen in 🔌 Connections
      const want = String((q && q.get('albums')) || '').split(',').filter(a => /^[\w-]{8,64}$/.test(a));
      const albums = want.length ? want : (setting('immich') || {}).albums || [];
      if (!s().url || !albums.length) return send(res, 200, []);
      const key = albums.join();
      if (cache.key !== key || Date.now() - cache.at > 15 * 60000) {
        const lists = await Promise.all(albums.map(id => api('/albums/' + encodeURIComponent(id)).catch(() => ({ assets: [] }))));
        const out = [];
        lists.forEach(a => (a.assets || []).forEach(x => {
          if (x.type === 'IMAGE') out.push({ url: '/api/immich/img/' + x.id, title: x.originalFileName || '' });
        }));
        cache = { key, at: Date.now(), list: out };
      }
      return send(res, 200, cache.list);
    }
    // "on this day": photos taken on today's date in earlier years (kept for the day)
    if (rest === 'onthisday' && m === 'GET') {
      if (!s().url || !s().apiKey) return send(res, 200, []);
      const now = new Date(), day = now.toISOString().slice(0, 10);
      if (otd.day === day) return send(res, 200, otd.list);
      const out = [];
      for (let y = 1; y <= 15; y++) {
        const a = new Date(now.getFullYear() - y, now.getMonth(), now.getDate()), b = new Date(a.getTime() + 86400000);
        try {
          const r = await fetch(s().url + '/api/search/metadata', { method: 'POST', headers: { 'x-api-key': s().apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ takenAfter: a.toISOString(), takenBefore: b.toISOString(), type: 'IMAGE', size: 12 }) });
          if (!r.ok) continue;
          const j = await r.json();
          ((j.assets && j.assets.items) || []).forEach(x => out.push({ url: '/api/immich/img/' + x.id, title: x.originalFileName || '', year: a.getFullYear(), at: x.fileCreatedAt || x.localDateTime || '' }));
        } catch (e) { /* that year: nothing */ }
      }
      otd = { day, list: out };
      return send(res, 200, out);
    }
    const im = rest.match(/^img\/([\w-]{8,64})$/);
    if (im && m === 'GET') {
      const c = s();
      if (!c.url) return fail(res, 404, 'not set up');
      const r = await fetch(c.url + '/api/assets/' + im[1] + '/thumbnail?size=preview', { headers: { 'x-api-key': c.apiKey } });
      if (!r.ok) return fail(res, 502, 'Immich said ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400' });
      return res.end(buf);
    }
    return fail(res, 404, 'not found');
  };
};

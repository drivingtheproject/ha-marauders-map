/* Updates over the air.
 *  - What's new: the newest app and kiosk versions on GitHub (the main branch builds the Docker image and holds the APK).
 *  - The app itself: Watchtower (a helper container next to this one, docker-compose.yml) pulls the new image and
 *    restarts this container when asked through its HTTP API. This server never gets control of Docker.
 *    Its address and token come from WATCHTOWER_URL / WATCHTOWER_TOKEN, or from 🔑 → 🔄 Updates (kept in the secrets).
 *  - The kiosk app updates itself on the frame (android-kiosk/README.md); the Updates page asks it from the frame. */
'use strict';
const REPO = 'https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/';
module.exports = function (h) {
  const { secrets, saveSecrets, readJSONBody, send, fail, version, onUpdating } = h;
  let cache = { at: 0, latest: null, error: '' };
  let last = { at: 0, status: '' };

  function wt() {
    const s = secrets().watchtower || {};
    const url = String(s.url || process.env.WATCHTOWER_URL || '').trim().replace(/\/+$/, '');
    const token = s.token || process.env.WATCHTOWER_TOKEN || '';
    return { url, token, fromEnv: !s.url && !!process.env.WATCHTOWER_URL };
  }
  async function getJSON(u) {
    const r = await fetch(u + '?t=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('GitHub answered ' + r.status);
    return r.json();
  }
  async function latest(fresh) {
    if (!fresh && cache.latest && Date.now() - cache.at < 10 * 60000) return cache;
    try {
      const [app, kiosk] = await Promise.all([getJSON(REPO + 'professorhome/server/package.json'), getJSON(REPO + 'android-kiosk/build/version.json').catch(() => null)]);
      cache = { at: Date.now(), latest: { app: app.version, kiosk: kiosk ? kiosk.versionName : '' }, error: '' };
    } catch (e) { cache = { at: Date.now(), latest: cache.latest, error: 'Could not check GitHub: ' + e.message }; }
    return cache;
  }
  // 1.2.10 > 1.2.9
  function newer(a, b) {
    const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
    return false;
  }

  return async function route(req, res, rest, q) {
    const m = req.method;
    if (rest === 'status' && m === 'GET') {
      const c = await latest(q.get('fresh') === '1'), w = wt();
      return send(res, 200, {
        version: version(), latest: c.latest, checkedAt: c.at, error: c.error,
        appNewer: !!(c.latest && newer(c.latest.app, version())),
        watchtower: { configured: !!(w.url && w.token), url: w.url, fromEnv: w.fromEnv }, last
      });
    }
    if (rest === 'setup' && m === 'POST') {
      const b = await readJSONBody(req);
      const url = String(b.url || '').trim().replace(/\/+$/, '');
      if (url && !/^https?:\/\/[^\s]+$/.test(url)) return fail(res, 400, 'Like http://watchtower:8080');
      const s = secrets().watchtower = Object.assign({}, secrets().watchtower);
      s.url = url;
      if (b.token) s.token = String(b.token).trim();
      if (!url) delete s.token;
      saveSecrets();
      return send(res, 200, { ok: true });
    }
    if (rest === 'app' && m === 'POST') {
      const w = wt();
      if (!w.url || !w.token) return fail(res, 409, 'Watchtower is not set up (see 🔄 Updates)');
      // Watchtower stops this container while it answers, so the screen gets its answer first
      // and then waits for the new version on /api/ping.
      last = { at: Date.now(), status: 'asked Watchtower to update' };
      send(res, 202, { ok: true, from: version() });
      if (onUpdating) onUpdating();
      setTimeout(async () => {
        try {
          const r = await fetch(w.url + '/v1/update', { method: 'POST', headers: { Authorization: 'Bearer ' + w.token }, signal: AbortSignal.timeout(10 * 60000) });
          last = { at: Date.now(), status: r.ok ? 'Watchtower finished: already the newest image, or the update did not need a restart' : 'Watchtower answered ' + r.status + (r.status === 401 ? ' (check the token)' : '') };
        } catch (e) { last = { at: Date.now(), status: 'Could not reach Watchtower at ' + w.url + ': ' + e.message }; }
        console.log('update: ' + last.status);
      }, 300);
      return;
    }
    return fail(res, 404, 'not found');
  };
};

/* Pings to the grown-ups' phones through Home Assistant's notify actions (the companion app).
 * The server watches the activity document, so each thing is sent once, whichever screen it happened on.
 *
 * settings.notify = { on, targets: ['mobile_app_sams_phone', ...], approvals (true), unlocks (true), link }
 *   GET  /api/notify/services   the notify actions Home Assistant has
 *   POST /api/notify/test       { targets? } sends a test ping
 * Needs the shared Home Assistant token (🔑 → Connections). */
'use strict';

// what's new that a grown-up should see (the same rules as app/core/quiet.js PH.notifyDiff)
function diff(before, after, cfg, n) {
  const out = [];
  const name = id => { const m = (cfg.members || []).find(x => x.id === id); return m ? m.name : 'Someone'; };
  if (n.approvals !== false) {
    const had = new Set((before.requests || []).map(r => r.id));
    (after.requests || []).forEach(r => { if (!had.has(r.id)) out.push({ title: '🎁 ' + name(r.member) + ' wants a reward', message: r.name + ' (' + r.cost + ' points)' }); });
    Object.keys(after.done || {}).forEach(day => Object.keys(after.done[day] || {}).forEach(tid => Object.keys(after.done[day][tid] || {}).forEach(mid => {
      const s = after.done[day][tid][mid], o = before.done && before.done[day] && before.done[day][tid] && before.done[day][tid][mid];
      if (s && s.state === 'pending' && !(o && o.state === 'pending')) {
        const t = (cfg.tasks || []).find(x => x.id === tid) || { title: 'a task' };
        out.push({ title: '✅ ' + name(mid) + ' finished a task', message: '“' + t.title + '” needs your OK' });
      }
    })));
  }
  if (n.unlocks !== false) {
    const asked = new Set((before.unlockAsks || []).map(r => r.id));
    (after.unlockAsks || []).forEach(r => { if (!asked.has(r.id)) out.push({ title: '🙋 ' + name(r.member) + ' asks to be unlocked', message: r.why || 'Screen time is used up' }); });
  }
  return out;
}

module.exports = function (h) {
  const { hassCall, hassGet, config, readJSONBody, send, fail } = h;
  function settings() { const c = config(); return (c && c.settings && c.settings.notify) || {}; }

  function ping(msg, targets) {
    const n = settings();
    const data = { group: 'professorhome' };
    if (n.link) { data.url = n.link + '?admin=approvals'; data.clickAction = data.url; }
    return Promise.all((targets || n.targets || []).map(t =>
      hassCall('notify', String(t).replace(/^notify\./, ''), { title: msg.title, message: msg.message, data })
        .catch(e => console.error('notify ' + t + ': ' + e.message))));
  }

  // called by the server after every write of the activity document
  function watch(before, after) {
    const n = settings();
    if (!n.on || !(n.targets || []).length || !before || !after) return;
    diff(before, after, config() || {}, n).forEach(m => ping(m));
  }

  async function route(req, res, rest) {
    if (rest === 'services' && req.method === 'GET') {
      try {
        const all = await hassGet('/api/services');
        const nt = (all || []).find(d => d.domain === 'notify');
        return send(res, 200, Object.keys((nt && nt.services) || {}).filter(s => s !== 'send_message' && s !== 'persistent_notification').sort());
      } catch (e) { return fail(res, 502, e.message); }
    }
    if (rest === 'test' && req.method === 'POST') {
      const b = await readJSONBody(req);
      const targets = Array.isArray(b.targets) && b.targets.length ? b.targets : settings().targets;
      if (!targets || !targets.length) return fail(res, 400, 'Pick a phone first');
      try {
        for (const t of targets) await hassCall('notify', String(t).replace(/^notify\./, ''), { title: '📱 ProfessorHome', message: 'Pings work! You’ll get approvals and unlock requests here.' });
        return send(res, 200, { ok: true });
      } catch (e) { return fail(res, 502, e.message); }
    }
    return fail(res, 404, 'not found');
  }
  return { watch, route, diff };
};

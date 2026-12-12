/* Outlook / Microsoft 365 calendars through Microsoft Graph, signed in on the server.
 * Sign-in is Microsoft's "device code" flow: the admin page shows a short code, someone opens
 * microsoft.com/devicelogin on any phone, types it and signs in. Needs the family's own free
 * "app registration" (Client ID, public client flows allowed): steps in the README. */
'use strict';
const AUTH = process.env.MS_AUTH_URL || 'https://login.microsoftonline.com/common/oauth2/v2.0';     // overridable for tests
const GRAPH = process.env.MS_GRAPH_URL || 'https://graph.microsoft.com/v1.0';
const SCOPES = 'offline_access User.Read Calendars.ReadWrite';

module.exports = function (h) {
  const { secrets, saveSecrets, readJSONBody, send, fail } = h;
  function o() { return (secrets().outlook = secrets().outlook || {}); }
  let pending = null;            // { code, uri, expires, device, interval }

  async function token(fields) {
    const r = await fetch(AUTH + '/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(Object.assign({ client_id: o().clientId }, fields))
    });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, j };
  }
  function keep(j) {
    const s = o();
    s.accessToken = j.access_token; s.expires = Date.now() + (j.expires_in - 60) * 1000;
    if (j.refresh_token) s.refreshToken = j.refresh_token;
    saveSecrets();
  }
  async function access() {
    const s = o();
    if (!s.refreshToken) throw Object.assign(new Error('Outlook is not signed in'), { status: 409 });
    if (s.accessToken && s.expires > Date.now()) return s.accessToken;
    const t = await token({ grant_type: 'refresh_token', refresh_token: s.refreshToken, scope: SCOPES });
    if (!t.ok) throw Object.assign(new Error(t.j.error === 'invalid_grant' ? 'The Outlook sign-in has expired. Sign in again from 🔑 → Calendars.' : 'Microsoft: ' + (t.j.error_description || t.j.error)), { status: 502 });
    keep(t.j);
    return s.accessToken;
  }
  async function graph(method, p, body, tz) {
    const tok = await access();
    const headers = { Authorization: 'Bearer ' + tok };
    if (body) headers['Content-Type'] = 'application/json';
    if (tz) headers.Prefer = 'outlook.timezone="' + tz.replace(/"/g, '') + '"';
    const r = await fetch(GRAPH + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 204) return {};
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Outlook refused that: ' + ((j.error && j.error.message) || r.status)), { status: 502 });
    return j;
  }
  // poll until someone finishes signing in on their phone
  function poll() {
    if (!pending) return;
    setTimeout(async () => {
      if (!pending) return;
      if (Date.now() > pending.expires) { pending = null; return; }
      const t = await token({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: pending.device }).catch(() => null);
      if (t && t.ok) { keep(t.j); pending = null; return; }
      const err = t && t.j.error;
      if (err && err !== 'authorization_pending' && err !== 'slow_down') { pending = { failed: t.j.error_description || err }; return; }
      if (err === 'slow_down') pending.interval += 5;
      poll();
    }, (pending.interval || 5) * 1000);
  }

  function fromGraph(e, cal) {
    const allDay = !!e.isAllDay;
    const t = x => (allDay ? x.dateTime.slice(0, 10) : x.dateTime.replace(/\.\d+$/, ''));
    return {
      id: e.id, cal, summary: e.subject || '', location: (e.location && e.location.displayName) || '',
      description: e.bodyPreview || '', allDay, start: t(e.start), end: t(e.end), recurring: e.type === 'occurrence' || e.type === 'exception'
    };
  }
  function toGraph(e) {
    const g = { subject: e.summary, location: { displayName: e.location || '' }, body: { contentType: 'text', content: e.description || '' }, isAllDay: !!e.allDay };
    if (e.allDay) {
      const tz = e.timeZone || 'UTC';
      g.start = { dateTime: e.start.slice(0, 10) + 'T00:00:00', timeZone: tz };
      g.end = { dateTime: e.end.slice(0, 10) + 'T00:00:00', timeZone: tz };
    } else {
      g.start = { dateTime: new Date(e.start).toISOString().replace('Z', ''), timeZone: 'UTC' };
      g.end = { dateTime: new Date(e.end).toISOString().replace('Z', ''), timeZone: 'UTC' };
    }
    return g;
  }

  return async function route(req, res, rest, q) {
    const m = req.method;
    if (rest === 'status' && m === 'GET') {
      const s = o();
      return send(res, 200, { configured: !!s.clientId, signedIn: !!s.refreshToken,
        pending: pending && !pending.failed ? { code: pending.code, uri: pending.uri } : null, failed: pending && pending.failed || null });
    }
    if (rest === 'start' && m === 'POST') {
      const b = await readJSONBody(req);
      if (b.clientId) { o().clientId = String(b.clientId).trim(); saveSecrets(); }
      if (!o().clientId) return fail(res, 400, 'Paste the Application (client) ID first');
      const r = await fetch(AUTH + '/devicecode', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: o().clientId, scope: SCOPES }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return fail(res, 400, 'Microsoft: ' + (j.error_description || j.error || r.status));
      pending = { code: j.user_code, uri: j.verification_uri, device: j.device_code, interval: j.interval || 5, expires: Date.now() + j.expires_in * 1000 };
      poll();
      return send(res, 200, { code: j.user_code, uri: j.verification_uri });
    }
    if (rest === 'signout' && m === 'POST') {
      const s = o(); delete s.refreshToken; delete s.accessToken; pending = null; saveSecrets();
      return send(res, 200, { ok: true });
    }
    if (rest === 'calendars' && m === 'GET') {
      const j = await graph('GET', '/me/calendars?$top=100');
      return send(res, 200, (j.value || []).map(c => ({ id: c.id, name: c.name, color: c.hexColor || null, writable: !!c.canEdit, primary: !!c.isDefaultCalendar })));
    }
    const em = rest.match(/^events(?:\/([^/]+))?$/);
    if (em) {
      if (m === 'GET' && !em[1]) {
        const cal = q.get('cal');
        const p = new URLSearchParams({ startDateTime: q.get('start'), endDateTime: q.get('end'), $top: '500', $orderby: 'start/dateTime' });
        const j = await graph('GET', '/me/calendars/' + encodeURIComponent(cal) + '/calendarView?' + p, null, q.get('tz') || 'UTC');
        return send(res, 200, (j.value || []).filter(e => !e.isCancelled).map(e => fromGraph(e, cal)));
      }
      if (m === 'POST' && !em[1]) {
        const b = await readJSONBody(req);
        const j = await graph('POST', '/me/calendars/' + encodeURIComponent(b.cal) + '/events', toGraph(b));
        return send(res, 200, { id: j.id });
      }
      const id = decodeURIComponent(em[1] || '');
      if (m === 'PATCH' && id) { await graph('PATCH', '/me/events/' + encodeURIComponent(id), toGraph(await readJSONBody(req))); return send(res, 200, { ok: true }); }
      if (m === 'DELETE' && id) { await graph('DELETE', '/me/events/' + encodeURIComponent(id)); return send(res, 200, { ok: true }); }
    }
    return fail(res, 404, 'not found');
  };
};

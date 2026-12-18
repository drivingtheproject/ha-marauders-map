/* The Home Assistant module's connection: sign-in (HA login page or a long-lived token) and the
 * WebSocket API. Only modules that show HA things use it (the map, presence on the family board);
 * the rest of the app works without Home Assistant. Plain ES2017, runs on Chrome 106. */
(function () {
  'use strict';
  var PH = window.PH = window.PH || {};
  var KEY = 'ph.auth';

  function trimUrl(u) { return String(u || '').replace(/\/+$/, ''); }

  // ── auth ─────────────────────────────────────────────────────────────────
  // Kept only in this browser's localStorage, never on the app server.
  var Auth = PH.Auth = {
    data: null,
    load: function () {
      try { this.data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { this.data = null; }
      return this.data;
    },
    save: function (d) { this.data = d; localStorage.setItem(KEY, JSON.stringify(d)); },
    clear: function () { this.data = null; localStorage.removeItem(KEY); },
    hassUrl: function () { return this.data && this.data.hassUrl; },

    useToken: function (hassUrl, token) {
      this.save({ type: 'token', hassUrl: trimUrl(hassUrl), access_token: token.trim() });
    },

    // HA's own login page. HA sends the browser back here with ?code=..., and the app server
    // swaps the code for a token (HA does not answer a browser's token request from another site).
    startLogin: function (hassUrl) {
      hassUrl = trimUrl(hassUrl);
      var state = Math.random().toString(36).slice(2);
      sessionStorage.setItem('ph.oauth', JSON.stringify({ state: state, hassUrl: hassUrl }));
      var clientId = location.origin + '/';
      var redirect = location.origin + location.pathname + '?setup';
      location.href = hassUrl + '/auth/authorize?response_type=code' +
        '&client_id=' + encodeURIComponent(clientId) +
        '&redirect_uri=' + encodeURIComponent(redirect) +
        '&state=' + encodeURIComponent(state);
    },

    // Picks up ?code=... after the HA login page, and #token=... for setting a
    // long-lived token from a URL (the part after # is never sent to a server).
    handleRedirect: function () {
      var self = this;
      if (location.hash.indexOf('token=') >= 0) {
        var hp = new URLSearchParams(location.hash.slice(1));
        self.useToken(hp.get('hass') || location.origin, hp.get('token'));
        history.replaceState(null, '', location.pathname + location.search);
      }
      var qp = new URLSearchParams(location.search);
      var code = qp.get('code');
      if (!code) return Promise.resolve();
      var pending = JSON.parse(sessionStorage.getItem('ph.oauth') || 'null');
      var state = qp.get('state');
      qp.delete('code'); qp.delete('state');
      var rest = qp.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : ''));
      if (!pending || pending.state !== state) return Promise.resolve();
      sessionStorage.removeItem('ph.oauth');
      return self._tokenRequest(pending.hassUrl, {
        grant_type: 'authorization_code', code: code, client_id: location.origin + '/'
      }).then(function (t) {
        self.save({
          type: 'oauth', hassUrl: pending.hassUrl, clientId: location.origin + '/',
          access_token: t.access_token, refresh_token: t.refresh_token,
          expires: Date.now() + t.expires_in * 1000
        });
      });
    },

    _tokenRequest: function (hassUrl, fields) {
      var body = Object.keys(fields).map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(fields[k]);
      }).join('&');
      void body;
      return PH.App.server.hassToken(fields).catch(function (err) {
        if (err.status === 400 || err.status === 401 || err.status === 403) { var e = new Error('login expired'); e.auth = true; throw e; }
        throw err;
      });
    },

    getAccessToken: function () {
      var d = this.data, self = this;
      if (!d) { var e = new Error('not signed in'); e.auth = true; return Promise.reject(e); }
      if (d.type !== 'oauth' || d.expires - 60000 > Date.now()) return Promise.resolve(d.access_token);
      return self._tokenRequest(d.hassUrl, {
        grant_type: 'refresh_token', refresh_token: d.refresh_token, client_id: d.clientId
      }).then(function (t) {
        d.access_token = t.access_token;
        d.expires = Date.now() + t.expires_in * 1000;
        self.save(d);
        return d.access_token;
      });
    }
  };

  // every screen through the app server, which adds the long-lived token it keeps (🔑 → Connections)
  PH.RelayAuth = { getAccessToken: function () { return Promise.resolve('kept-on-the-server'); } };
  PH.relayUrl = function () { return (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/hass/websocket'; };

  // ── connection ───────────────────────────────────────────────────────────
  function Connection(hassUrl, auth, wsUrl) {
    this.url = trimUrl(hassUrl);
    this.wsUrl = wsUrl || this.url.replace(/^http/, 'ws') + '/api/websocket';
    this.auth = auth;
    this.states = {};
    this.status = 'connecting';
    this._id = 1;
    this._pending = {};
    this._subs = {};
    this._stateListeners = [];
    this._statusListeners = [];
    this._backoff = 1000;
    this._resubscribe = [];       // generic subscriptions to restore after a reconnect
  }
  PH.Connection = Connection;

  Connection.prototype = {
    onStates: function (fn) { this._stateListeners.push(fn); },
    onStatus: function (fn) { this._statusListeners.push(fn); fn(this.status); },
    _setStatus: function (s, detail) {
      this.status = s;
      this._statusListeners.forEach(function (fn) { fn(s, detail); });
    },
    _emit: function (changed) {
      var self = this;
      this._stateListeners.forEach(function (fn) { try { fn(changed, self.states); } catch (e) { console.error(e); } });
    },

    connect: function () {
      var self = this;
      clearTimeout(self._retry);
      self._setStatus('connecting');
      self.auth.getAccessToken().then(function (token) {
        var ws = new WebSocket(self.wsUrl);
        self.ws = ws;
        ws.onmessage = function (e) { self._onMessage(JSON.parse(e.data), token); };
        ws.onclose = function () { if (self.ws === ws) self._onClose(); };
        ws.onerror = function () { /* onclose follows */ };
      }).catch(function (err) {
        if (err.auth) self._setStatus('auth_invalid', err.message);
        else self._scheduleRetry();
      });
    },

    _scheduleRetry: function () {
      var self = this;
      self._setStatus('disconnected');
      self._retry = setTimeout(function () { self.connect(); }, self._backoff);
      self._backoff = Math.min(self._backoff * 2, 30000);
    },

    _onClose: function () {
      clearInterval(this._ping);
      var p = this._pending; this._pending = {};
      Object.keys(p).forEach(function (id) { p[id].reject(new Error('connection lost')); });
      var st = this._streams || {}; this._streams = {};
      Object.keys(st).forEach(function (id) { try { st[id]({ type: 'error', data: { code: 'connection-lost', message: 'connection lost' } }); } catch (e) { console.error(e); } });
      this._subs = {};
      if (this.status === 'auth_invalid' || this._closed) return;
      this._scheduleRetry();
    },

    _onMessage: function (m, token) {
      var self = this;
      if (m.type === 'auth_required') {
        self.ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      } else if (m.type === 'auth_ok') {
        self._backoff = 1000;
        self.haVersion = m.ha_version;
        self._setStatus('connected');
        self._subscribeEntities();
        self._resubscribe.forEach(function (s) { s(); });
        clearInterval(self._ping);
        self._ping = setInterval(function () { self._heartbeat(); }, 30000);
        self._watchWake();
      } else if (m.type === 'auth_invalid') {
        self._setStatus('auth_invalid', m.message);
        self.ws.close();
      } else if (m.type === 'result' || m.type === 'pong') {
        var p = self._pending[m.id];
        if (!p) return;
        delete self._pending[m.id];
        if (m.type === 'pong' || m.success) p.resolve(m.result);
        else { var e = new Error((m.error && m.error.message) || 'request failed'); e.code = m.error && m.error.code; p.reject(e); }
      } else if (m.type === 'event') {
        var cb = self._subs[m.id];
        if (cb) cb(m.event);
      }
    },

    // a ping every 30 s, and straight away when the screen wakes up or the network comes back. No pong in time:
    // the line is dead (a sleeping frame, Wi-Fi, the NAS) even if the browser still calls it open, so drop it now
    // and reconnect; the fresh connection sends every state again, so nothing stays stuck (like footprints whose
    // motion sensor went clear while the line was dead)
    _heartbeat: function (wait) {
      var self = this, ws = self.ws;
      if (!ws || self.status !== 'connected' || self._pinging) return;
      self._pinging = true;
      var t = setTimeout(function () { self._pinging = false; if (self.ws === ws) self._drop(); }, wait || 10000);
      self.send({ type: 'ping' }).then(function () { clearTimeout(t); self._pinging = false; }, function () {});
    },
    _drop: function () {
      var ws = this.ws;
      if (!ws) return;
      this.ws = null;
      ws.onclose = ws.onmessage = null;
      try { ws.close(); } catch (e) { /* already gone */ }
      this._pinging = false;
      this._onClose();
    },
    _watchWake: function () {
      var self = this;
      if (self._wake) return;
      self._wake = function () { if (!document.hidden) self._heartbeat(5000); };
      document.addEventListener('visibilitychange', self._wake);
      window.addEventListener('online', self._wake);
      window.addEventListener('focus', self._wake);
    },

    send: function (msg) {
      var self = this;
      return new Promise(function (resolve, reject) {
        if (!self.ws || self.ws.readyState !== 1 || self.status !== 'connected') {
          reject(new Error('not connected')); return;
        }
        msg.id = self._id++;
        self._pending[msg.id] = { resolve: resolve, reject: reject };
        self.ws.send(JSON.stringify(msg));
      });
    },

    // Subscribes now (or once connected) and again after every reconnect.
    // onError(err) is called if HA rejects it, e.g. an unknown command on an older HA.
    subscribe: function (msg, onEvent, onError) {
      var self = this, curId = null, closed = false;
      function go() {
        if (closed) return;
        var m = JSON.parse(JSON.stringify(msg));
        var p = self.send(m);
        curId = m.id;
        self._subs[m.id] = onEvent;
        p.catch(function (e) { delete self._subs[m.id]; if (onError && e.message !== 'connection lost') onError(e); });
      }
      self._resubscribe.push(go);
      if (self.status === 'connected') go();
      return {
        close: function () {
          closed = true;
          var i = self._resubscribe.indexOf(go); if (i >= 0) self._resubscribe.splice(i, 1);
          if (curId != null && self._subs[curId]) {
            delete self._subs[curId];
            self.send({ type: 'unsubscribe_events', subscription: curId }).catch(function () {});
          }
        }
      };
    },

    // subscribe_entities sends compressed states: a = added, c = changed (+ set / - removed), r = removed
    _subscribeEntities: function () {
      var self = this;
      var m = { type: 'subscribe_entities' };
      self.send(m).catch(function (e) { console.error('subscribe_entities failed', e); });
      self._subs[m.id] = function (ev) {
        var changed = [], st = self.states;
        if (ev.a) {
          Object.keys(ev.a).forEach(function (id) {
            var v = ev.a[id];
            st[id] = { entity_id: id, state: v.s, attributes: v.a || {}, last_changed: v.lc, last_updated: v.lu || v.lc };
            changed.push(id);
          });
        }
        if (ev.c) {
          Object.keys(ev.c).forEach(function (id) {
            var cur = st[id]; if (!cur) return;
            var n = { entity_id: id, state: cur.state, attributes: Object.assign({}, cur.attributes),
                      last_changed: cur.last_changed, last_updated: cur.last_updated };
            var add = ev.c[id]['+'], del = ev.c[id]['-'];
            if (add) {
              if ('s' in add) n.state = add.s;
              if (add.a) Object.assign(n.attributes, add.a);
              if (add.lc) n.last_changed = n.last_updated = add.lc;
              if (add.lu) n.last_updated = add.lu;
            }
            if (del && del.a) del.a.forEach(function (k) { delete n.attributes[k]; });
            st[id] = n;
            changed.push(id);
          });
        }
        if (ev.r) ev.r.forEach(function (id) { delete st[id]; changed.push(id); });
        self._emit(changed);
      };
    },

    // A one-off command that answers with a stream of events (assist_pipeline/run). Not restored after a
    // reconnect: onEvent gets { type: 'error', data: { code: 'connection-lost' } } instead. Returns { id, ready, close }.
    stream: function (msg, onEvent) {
      var self = this, m = JSON.parse(JSON.stringify(msg)), done = false;
      var ready = self.send(m);
      var id = m.id;
      var lost = function (ev) { if (!done) { done = true; onEvent(ev); } };
      if (id != null) { self._subs[id] = function (ev) { if (!done) onEvent(ev); }; (self._streams = self._streams || {})[id] = lost; }
      ready.catch(function (e) {
        if (done) return;
        done = true; delete self._subs[id]; if (self._streams) delete self._streams[id];
        onEvent({ type: 'error', data: { code: e.message === 'connection lost' ? 'connection-lost' : (e.code || 'failed'), message: e.message } });
      });
      return {
        id: id, ready: ready,
        close: function (cancel) {
          if (done) return;
          done = true;
          if (self._streams) delete self._streams[id];
          if (id != null && self._subs[id]) {
            delete self._subs[id];
            if (cancel) self.send({ type: 'unsubscribe_events', subscription: id }).catch(function () {});
          }
        }
      };
    },
    // raw bytes to a binary handler (the microphone for assist_pipeline/run): [handler id][16-bit PCM]
    sendBinary: function (handler, bytes) {
      if (!this.ws || this.ws.readyState !== 1 || this.status !== 'connected') return false;
      var n = bytes ? bytes.byteLength : 0, out = new Uint8Array(1 + n);
      out[0] = handler;
      if (n) out.set(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, n), 1);
      this.ws.send(out.buffer);
      return true;
    },

    callService: function (domain, service, data, target, returnResponse) {
      var m = { type: 'call_service', domain: domain, service: service, service_data: data || {} };
      if (target) m.target = target;
      if (returnResponse) m.return_response = true;
      return this.send(m);
    },

    close: function () {
      this._closed = true;
      clearTimeout(this._retry); clearInterval(this._ping);
      if (this.ws) { var ws = this.ws; this.ws = null; ws.close(); }
      if (this._wake) {
        document.removeEventListener('visibilitychange', this._wake);
        window.removeEventListener('online', this._wake); window.removeEventListener('focus', this._wake);
        this._wake = null;
      }
      this._setStatus('off');
    },

    resolveUrl: function (path) { return /^https?:/.test(path) ? path : this.url + path; }
  };
})();

/* The app's own server (professorhome/server): stored documents with live updates, photos, Google Calendar.
 * Nothing here needs Home Assistant. In ?mock mode PH.MockServer (core/mock.js) stands in for it. */
(function () {
  'use strict';
  var PH = window.PH = window.PH || {};
  // tells our own saves apart from other screens' when they come back over the live stream
  PH.clientId = Math.random().toString(36).slice(2, 10);

  function Server(base) {
    this.base = base || '';
    this.status = 'connecting';
    this._statusListeners = [];
  }
  PH.Server = Server;

  Server.prototype = {
    api: function (method, path, body, raw) {
      var opts = { method: method, headers: {} };
      if (raw) { opts.body = raw.blob; opts.headers['Content-Type'] = raw.type; }
      else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
      return fetch(this.base + path, opts).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok) return j;
          var e = new Error(j.error || ('The server said ' + r.status));
          e.status = r.status; e.body = j;
          throw e;
        });
      });
    },
    onStatus: function (fn) { this._statusListeners.push(fn); fn(this.status); },
    _setStatus: function (s) {
      if (s === this.status) return;
      this.status = s;
      this._statusListeners.forEach(function (fn) { fn(s); });
    },

    // ── documents ──
    docs: function () { return this.api('GET', '/api/docs'); },
    // resolves { rev }; a conflict rejects with e.status 409 and e.body = { rev, value } (the newer doc)
    put: function (key, value, rev, by) { return this.api('PUT', '/api/docs/' + key, { value: value, rev: rev, by: by }); },
    // handlers: { doc({key, rev, value}), photos(), resync() }
    stream: function (h) {
      var self = this, es, wasDown = false;
      function open() {
        es = new EventSource(self.base + '/api/stream');
        es.onopen = function () {
          self._setStatus('connected');
          if (wasDown && h.resync) h.resync();
          wasDown = false;
        };
        es.onerror = function () { wasDown = true; self._setStatus('disconnected'); };
        es.addEventListener('doc', function (e) { if (h.doc) h.doc(JSON.parse(e.data)); });
        es.addEventListener('photos', function () { if (h.photos) h.photos(); });
        es.addEventListener('hello', function (e) { if (h.hello) h.hello(JSON.parse(e.data)); });
        es.addEventListener('updating', function (e) { if (h.updating) h.updating(JSON.parse(e.data)); });
      }
      open();
      return { close: function () { es.close(); } };
    },

    // ── photos ──
    photos: function () { return this.api('GET', '/api/photos'); },
    uploadPhoto: function (blob, name) {
      return this.api('POST', '/api/photos?name=' + encodeURIComponent(name || 'photo.jpg'), undefined, { blob: blob, type: blob.type || 'image/jpeg' });
    },
    deletePhoto: function (name) { return this.api('DELETE', '/api/photos/' + encodeURIComponent(name)); },

    // ── Google Calendar ──
    google: function (what, a, b, c) {
      var s = this;
      switch (what) {
        case 'status': return s.api('GET', '/api/google/status');
        case 'start': return s.api('POST', '/api/google/start', a || {});
        case 'finish': return s.api('POST', '/api/google/finish', { url: a });
        case 'signout': return s.api('POST', '/api/google/signout', { forget: !!a });
        case 'calendars': return s.api('GET', '/api/google/calendars');
        case 'events': return s.api('GET', '/api/google/events?cal=' + encodeURIComponent(a) + '&start=' + encodeURIComponent(b.toISOString()) + '&end=' + encodeURIComponent(c.toISOString()));
        case 'create': return s.api('POST', '/api/google/events', a);
        case 'update': return s.api('PATCH', '/api/google/events/' + encodeURIComponent(a) + '/' + encodeURIComponent(b), c);
        case 'remove': return s.api('DELETE', '/api/google/events/' + encodeURIComponent(a) + '/' + encodeURIComponent(b));
      }
      return Promise.reject(new Error('unknown ' + what));
    },

    // ── Outlook / Microsoft 365 ──
    outlook: function (what, a, b, c) {
      var s = this, tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      switch (what) {
        case 'status': return s.api('GET', '/api/outlook/status');
        case 'start': return s.api('POST', '/api/outlook/start', a || {});
        case 'signout': return s.api('POST', '/api/outlook/signout', {});
        case 'calendars': return s.api('GET', '/api/outlook/calendars');
        case 'events': return s.api('GET', '/api/outlook/events?cal=' + encodeURIComponent(a) + '&start=' + encodeURIComponent(b.toISOString()) + '&end=' + encodeURIComponent(c.toISOString()) + '&tz=' + encodeURIComponent(tz));
        case 'create': return s.api('POST', '/api/outlook/events', a);
        case 'update': return s.api('PATCH', '/api/outlook/events/' + encodeURIComponent(b), c);
        case 'remove': return s.api('DELETE', '/api/outlook/events/' + encodeURIComponent(b));
      }
      return Promise.reject(new Error('unknown ' + what));
    },

    // ── MQTT: status, setup { host, port, user, password, tls }, forget, test ──
    mqtt: function (what, a) { return what === 'status' ? this.api('GET', '/api/mqtt/status') : this.api('POST', '/api/mqtt/' + what, a || {}); },

    // ── backup and restore ──
    backupUrl: function () { return '/api/backup'; },
    backups: function () { return this.api('GET', '/api/backups'); },
    restore: function (what) { return this.api('POST', '/api/restore', what); },

    // ── pings to the grown-ups' phones (Home Assistant notify) ──
    notifyServices: function () { return this.api('GET', '/api/notify/services'); },
    notifyTest: function (targets) { return this.api('POST', '/api/notify/test', { targets: targets }); },

    // ── updates over the air (🔑 → 🔄 Updates) ──
    update: function (what, a) {
      if (what === 'status') return this.api('GET', '/api/update/status' + (a ? '?fresh=1' : ''));
      return this.api('POST', '/api/update/' + what, a || {});     // setup { url, token }, app
    },
    ping: function () { return this.api('GET', '/api/ping'); },
    // 🔑 → 🧩 Modules: list, marketplace, install (link or .zip), remove
    modules: function (what, a) {
      if (what === 'market') return this.api('GET', '/api/modules/market' + (a ? '?url=' + encodeURIComponent(a) : ''));
      if (what === 'install') return this.api('POST', '/api/modules/install', { url: a });
      if (what === 'upload') return this.api('POST', '/api/modules/upload', undefined, { blob: a, type: 'application/zip' });
      if (what === 'remove') return this.api('DELETE', '/api/modules/' + encodeURIComponent(a));
      return this.api('GET', '/api/modules');
    },
    // a file kept as it is (animated GIF/WebP/SVG characters keep their animation and see-through parts)
    uploadFile: function (file, name) {
      return this.api('POST', '/api/uploads?name=' + encodeURIComponent(name || file.name || 'file'), undefined, { blob: file, type: file.type || 'image/png' });
    },

    // ── weather for the house, and voice notes ──
    weather: function () { return this.api('GET', '/api/weather'); },
    uploadVoice: function (blob) {
      var ext = /ogg/.test(blob.type) ? 'ogg' : /mp4|m4a/.test(blob.type) ? 'm4a' : 'webm';
      return this.api('POST', '/api/uploads?name=voice-' + Date.now() + '.' + ext, undefined, { blob: blob, type: (blob.type || 'audio/webm').split(';')[0] });
    },

    // ── Immich photos ──
    immich: function (what, a) {
      if (what === 'setup') return this.api('POST', '/api/immich/setup', a);
      if (what === 'forget') return this.api('POST', '/api/immich/forget', {});
      return this.api('GET', '/api/immich/' + what);       // status, albums, photos
    },

    // ── Home Assistant through this server, with the token kept there ──
    hass: function (what, a) {
      if (what === 'setup') return this.api('POST', '/api/hass/setup', a);
      if (what === 'forget') return this.api('POST', '/api/hass/forget', {});
      return this.api('GET', '/api/hass/status');
    },

    geocode: function (q) { return this.api('GET', '/api/geocode?q=' + encodeURIComponent(q)); },

    // Home Assistant sign-in (HA does not answer a browser's token request from another site)
    hassToken: function (fields) { return this.api('POST', '/api/hass/token', fields); }
  };

  // a photo picked on a phone, made smaller before it is sent (keeps the frame quick)
  PH.shrinkImage = function (file, max, quality) {
    max = max || 2400;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        if (s === 1 && file.size < 3e6 && /jpe?g|png|webp/.test(file.type)) { URL.revokeObjectURL(url); resolve({ blob: file, w: im.naturalWidth, h: im.naturalHeight }); return; }
        var c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve({ blob: b, w: c.width, h: c.height }) : reject(new Error('could not read the picture')); }, 'image/jpeg', quality || 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('could not read the picture')); };
      im.src = url;
    });
  };
})();

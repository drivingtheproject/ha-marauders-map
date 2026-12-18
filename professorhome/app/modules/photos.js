/* Photo album: a slow, cross-fading slideshow. Photos come from the app server: the ones the
 * family uploads (🔑 → Photos, from a phone too) and, when set up, an Immich server.
 * Also used for the full-screen slideshow when the frame is left alone (Settings).
 * Options: title, seconds per photo, captions. */
(function () {
  'use strict';
  var U = PH.util;

  // every photo to show: [{ url, title }]
  // opts.source: 'all' (default) | 'uploads' | 'immich' | 'onthisday'; opts.albums: Immich album ids (else the ones in 🔌 Connections)
  PH.photoList = function (ctx, opts) {
    var srv = ctx.server, o = opts || {}, src = o.source || 'all';
    function own() { return srv.photos().then(function (ps) { return ps.map(function (p) { return { url: p.url, title: p.name }; }); }).catch(function () { return []; }); }
    function imm() {
      var a = (o.albums || []).filter(Boolean);
      return srv.immich ? srv.immich('photos' + (a.length ? '?albums=' + a.map(encodeURIComponent).join(',') : '')).catch(function () { return []; }) : Promise.resolve([]);
    }
    if (src === 'uploads') return own();
    if (src === 'immich') return imm();
    if (src === 'onthisday') {
      return (srv.immich ? srv.immich('onthisday').catch(function () { return []; }) : Promise.resolve([])).then(function (l) {
        return l.length ? l.map(function (x) { return { url: x.url, title: x.year ? x.year + '' : x.title }; }) : Promise.all([own(), imm()]).then(function (r) { return r[0].concat(r[1]); });
      });
    }
    return Promise.all([own(), imm()]).then(function (r) { return r[0].concat(r[1]); });
  };

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // the slideshow itself; returns { stop }
  PH.slideshow = function (box, ctx, opts) {
    opts = opts || {};
    box.classList.add('ph-slides');
    if (opts.pan) box.classList.add('kb');          // a slow zoom and drift on each photo
    var layers = [U.el('div', 'ph-slide'), U.el('div', 'ph-slide')];
    layers.forEach(function (l) { box.appendChild(l); });
    var cap = U.el('div', 'ph-slide-cap');
    if (opts.captions !== false) box.appendChild(cap);
    var list = [], i = 0, front = 0, timer = null, stopped = false;
    function next() {
      if (stopped || !list.length) return;
      var item = list[i++ % list.length];
      if (i % list.length === 0) shuffle(list);
      var url = item.url;
      var im = new Image();
      im.onload = function () {
        if (stopped) return;
        var back = layers[1 - front];
        back.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")';
        back.classList.remove('show'); void back.offsetWidth;
        back.classList.add('show');
        layers[front].classList.remove('show');
        front = 1 - front;
        cap.textContent = (item.title || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
      };
      im.onerror = function () { setTimeout(next, 1000); };
      im.src = url;
    }
    var empty = null;
    function load() {
      return PH.photoList(ctx, opts).then(function (ps) {
        if (empty) { empty.remove(); empty = null; }
        var first = !list.length;
        list = shuffle(ps.slice(0, opts.max || 1000));
        if (!list.length) { empty = U.el('p', 'ph-muted ph-slide-empty', 'No photos yet. Add some from 🔑 → Photos (a phone works too).'); box.appendChild(empty); return; }
        if (first) { next(); clearInterval(timer); timer = setInterval(next, (opts.seconds || 20) * 1000); }
      });
    }
    load();
    var off = ctx.onData ? ctx.onData(function (kind) { if (kind === 'photos') load(); }) : null;
    return { stop: function () { stopped = true; clearInterval(timer); if (off) off(); } };
  };

  PH.register('photos', {
    label: 'Photo album',
    options: [
      { key: 'title', label: 'Title (empty = none)', type: 'text' },
      { key: 'seconds', label: 'Seconds per photo', type: 'number' },
      { key: 'captions', label: 'Show file names', type: 'bool', default: true }
    ],
    create: function (el, cfg, ctx) {
      if (cfg.title) el.appendChild(U.el('h2', 'ph-title', cfg.title));
      var box = U.el('div', 'ph-photo-box');
      el.appendChild(box);
      var show = PH.slideshow(box, ctx, cfg);
      return { destroy: show.stop };
    }
  });
})();

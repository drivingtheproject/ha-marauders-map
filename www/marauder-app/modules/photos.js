/* Photo album: a slow, cross-fading slideshow from a Home Assistant media folder
 * (Media → Local media, or any media source such as Immich or Google Photos integrations).
 * Also used for the full-screen slideshow when the frame is left alone (Settings).
 * Options: title, source (media-source://...), seconds per photo, captions. */
(function () {
  'use strict';
  var U = MM.util;
  var DEFAULT = 'media-source://media_source/local/';

  // walk a media folder (a few levels deep) and collect pictures
  function collect(ctx, id, depth, out, max) {
    return ctx.conn.send({ type: 'media_source/browse_media', media_content_id: id }).then(function (r) {
      var dirs = [];
      (r.children || []).forEach(function (c) {
        if (out.length >= max) return;
        if (c.media_class === 'image' || /^image\//.test(c.media_content_type || '')) out.push({ id: c.media_content_id, title: c.title });
        else if (c.can_expand && depth > 0) dirs.push(c.media_content_id);
      });
      return dirs.reduce(function (p, d) { return p.then(function () { if (out.length < max) return collect(ctx, d, depth - 1, out, max); }); }, Promise.resolve());
    });
  }

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // the slideshow itself; returns { stop }
  MM.slideshow = function (box, ctx, opts) {
    opts = opts || {};
    box.classList.add('mm-slides');
    var layers = [U.el('div', 'mm-slide'), U.el('div', 'mm-slide')];
    layers.forEach(function (l) { box.appendChild(l); });
    var cap = U.el('div', 'mm-slide-cap');
    if (opts.captions !== false) box.appendChild(cap);
    var list = [], i = 0, front = 0, timer = null, stopped = false;
    var source = opts.source || ((ctx.store && ctx.store.config.settings) || {}).photoSource || DEFAULT;
    function next() {
      if (stopped || !list.length) return;
      var item = list[i++ % list.length];
      if (i % list.length === 0) shuffle(list);
      ctx.conn.send({ type: 'media_source/resolve_media', media_content_id: item.id, expires: 3600 }).then(function (r) {
        var url = ctx.conn.resolveUrl(r.url);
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
      }).catch(function () { setTimeout(next, 3000); });
    }
    collect(ctx, source, 3, list, opts.max || 400).then(function () {
      if (!list.length) { box.appendChild(U.el('p', 'mm-muted mm-slide-empty', 'No photos in ' + source + ' yet. Add some under Media in Home Assistant.')); return; }
      shuffle(list);
      next();
      timer = setInterval(next, (opts.seconds || 20) * 1000);
    }).catch(function (e) {
      box.appendChild(U.el('p', 'mm-muted mm-slide-empty', 'Can’t open ' + source + ': ' + e.message));
    });
    return { stop: function () { stopped = true; clearInterval(timer); } };
  };

  MM.register('photos', {
    label: 'Photo album',
    options: [
      { key: 'title', label: 'Title (empty = none)', type: 'text' },
      { key: 'source', label: 'Media folder (empty = the one in Settings)', type: 'text' },
      { key: 'seconds', label: 'Seconds per photo', type: 'number' },
      { key: 'captions', label: 'Show file names', type: 'bool', default: true }
    ],
    create: function (el, cfg, ctx) {
      if (cfg.title) el.appendChild(U.el('h2', 'mm-title', cfg.title));
      var box = U.el('div', 'mm-photo-box');
      el.appendChild(box);
      var show = MM.slideshow(box, ctx, cfg);
      return { destroy: show.stop };
    }
  });
})();

/* Photo of the day: one photo for the whole day. When Immich is set up and there are photos taken on this
 * date in earlier years, it shows those first ("On this day · 2021, 5 years ago"); otherwise a photo from the
 * album, the same one all day. ‹ › look through the day's memories. Options: title, captions. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;
  function seed(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

  PH.register('photoday', {
    label: 'Photo of the day',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'captions', label: 'Show the year or name', type: 'bool', default: true }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-photoday');
      var list = [], i = 0, day = D.dayKey(), memories = false;
      var head = U.el('h2', 'ph-title', cfg.title || '🖼 Photo of the day');
      var frame = U.el('div', 'pd-frame'), pic = U.el('div', 'pd-pic'), cap = U.el('div', 'pd-cap');
      var prev = U.el('button', 'pd-nav prev', '‹'), next = U.el('button', 'pd-nav next', '›');
      frame.appendChild(pic); frame.appendChild(cap); frame.appendChild(prev); frame.appendChild(next);
      el.appendChild(head); el.appendChild(frame);
      prev.onclick = function () { i = (i - 1 + list.length) % list.length; show(); };
      next.onclick = function () { i = (i + 1) % list.length; show(); };
      function show() {
        prev.style.display = next.style.display = list.length > 1 ? '' : 'none';
        if (!list.length) { pic.style.backgroundImage = ''; cap.textContent = 'No photos yet: add some in 🔑 → Photos, or connect Immich.'; return; }
        var p = list[i];
        pic.style.backgroundImage = 'url("' + String(p.url).replace(/"/g, '%22') + '")';
        if (cfg.captions === false) { cap.textContent = ''; return; }
        var yrs = p.year ? new Date().getFullYear() - p.year : 0;
        cap.textContent = memories ? '📅 On this day · ' + p.year + (yrs ? ' (' + yrs + (yrs === 1 ? ' year' : ' years') + ' ago)' : '') : (p.title || '').replace(/\.[a-z]{3,4}$/i, '');
        head.textContent = cfg.title || (memories ? '📅 On this day' : '🖼 Photo of the day');
      }
      function load() {
        day = D.dayKey();
        var otd = ctx.server.immich ? ctx.server.immich('onthisday').catch(function () { return []; }) : Promise.resolve([]);
        otd.then(function (m) {
          if (m && m.length) { memories = true; list = m; i = seed(day) % m.length; show(); return; }
          return PH.photoList ? PH.photoList(ctx) : (ctx.server.photos().then(function (ps) { return ps.map(function (p) { return { url: p.url, title: p.name }; }); }));
        }).then(function (all) {
          if (!all) return;
          memories = false;
          // the same photo all day, and today's few others next to it
          var start = all.length ? seed(day) % all.length : 0;
          list = all.slice(start).concat(all.slice(0, start)).slice(0, 5);
          i = 0; show();
        }).catch(function () { list = []; show(); });
      }
      show(); load();
      ctx.every(function () { if (D.dayKey() !== day) load(); }, 10 * 60000);
      return {};
    }
  });
})();

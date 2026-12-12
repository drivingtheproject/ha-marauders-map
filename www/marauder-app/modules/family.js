/* Family: who is home, and everyone's reward points.
 * Members come from config.family.members, or every person.* entity in HA.
 * Config: { compact: false, title: 'Family' }
 * Tap someone (full view) to give or take points. */
(function () {
  'use strict';
  var U = MM.util;

  MM.avatar = function (ctx, m) {
    var a = U.el('div', 'mm-avatar');
    a.style.borderColor = m.color;
    a.style.background = m.color;
    a.textContent = m.name.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    if (m.picture) {
      var im = U.el('img'); im.alt = '';
      im.onerror = function () { im.remove(); };
      im.src = ctx.conn.resolveUrl(m.picture);
      a.appendChild(im);
    }
    return a;
  };

  function where(st) {
    if (!st || U.missing(st)) return 'Whereabouts unknown';
    if (st.state === 'home') return 'At home';
    if (st.state === 'not_home') return 'Out and about';
    return 'At ' + st.state.replace(/_/g, ' ');
  }

  MM.register('family', {
    create: function (el, cfg, ctx) {
      var compact = !!cfg.compact;
      el.classList.toggle('compact', compact);
      if (!compact) el.appendChild(U.el('h2', 'mm-title', cfg.title || 'Family'));
      var row = U.el('div', 'mm-family-row');
      el.appendChild(row);
      var watched = {};

      function render() {
        row.textContent = '';
        watched = {};
        var ms = ctx.members();
        if (!ms.length) { row.appendChild(U.el('p', 'mm-muted', 'No people in Home Assistant yet (Settings → People).')); return; }
        ms.forEach(function (m) {
          watched[m.person] = watched[m.points] = 1;
          var st = ctx.state(m.person), pts = MM.points.get(ctx, m);
          var card = U.el('div', 'mm-member' + (st && st.state === 'home' ? ' home' : ' away'));
          card.appendChild(MM.avatar(ctx, m));
          var info = U.el('div', 'mm-member-info');
          info.appendChild(U.el('div', 'mm-member-name', m.name));
          if (!compact) info.appendChild(U.el('div', 'mm-member-where', where(st)));
          var p = U.el('div', 'mm-points', pts == null ? (compact ? '' : 'Set up points') : '⭐ ' + pts);
          info.appendChild(p);
          card.appendChild(info);
          card.title = where(st);
          if (!compact) card.onclick = function () {
            if (pts == null) { MM.points.create(ctx, m); return; }
            ctx.ask('Points for ' + m.name, m.name + ' has ' + pts + ' points.', [
              { label: '+1', value: 1 }, { label: '+5', value: 5 }, { label: '−1', value: -1, cls: 'ghost' }, { label: '−5', value: -5, cls: 'ghost' }
            ]).then(function (d) { if (d) MM.points.add(ctx, m, d); });
          };
          row.appendChild(card);
        });
      }
      render();
      return {
        update: function (ch) {
          if (ch.some(function (id) { return watched[id] || id.indexOf('person.') === 0; })) render();
        }
      };
    }
  });
})();

/* Family board: a progress ring per person for today's tasks, points, streak and who's home.
 * Tap someone to open their list for today.
 * Options: title, who ('all' | 'kids' | 'grown-ups'), compact (small row for a sidebar). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;

  function where(p) {
    if (!p || p === 'unknown' || p === 'unavailable') return '';
    if (p === 'home') return 'At home';
    if (p === 'not_home') return 'Out and about';
    return 'At ' + p.replace(/_/g, ' ');
  }

  PH.register('family', {
    label: 'Family board',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'who', label: 'Show', type: 'select', choices: [['all', 'Everyone'], ['kids', 'Kids'], ['grown-ups', 'Grown-ups']] },
      { key: 'compact', label: 'Small (for a side column)', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      var compact = !!cfg.compact;
      el.classList.toggle('compact', compact);
      var watch = {};
      function draw() {
        el.textContent = '';
        if (!compact) el.appendChild(U.el('h2', 'ph-title', cfg.title || 'The Family'));
        var ms = F.members(ctx, cfg.who || 'all');
        watch = {};
        if (!ms.length) {
          var p = U.el('div', 'ph-empty');
          p.appendChild(U.el('p', 'ph-muted', 'Nobody here yet.'));
          var b = U.el('button', 'ph-btn small', 'Add the family');
          b.onclick = function () { PH.App.openAdmin('people'); };
          p.appendChild(b);
          el.appendChild(p);
          return;
        }
        var grid = U.el('div', 'ph-board');
        ms.forEach(function (m) {
          if (m.person) watch[m.person] = 1;
          var pr = D.progress(ctx.store.config, ctx.store.activity, m.id);
          var streak = compact ? 0 : D.streak(ctx.store.config, ctx.store.activity, m.id);
          var card = U.el('button', 'ph-face');
          card.appendChild(F.ring(ctx, m, compact ? 74 : 132, pr.done, pr.total));
          card.appendChild(U.el('div', 'ph-face-name', m.nick || m.name));
          if (!compact && pr.total) card.appendChild(U.el('div', 'ph-face-count', pr.done >= pr.total ? 'All done!' : pr.done + ' of ' + pr.total));
          var pill = U.el('div', 'ph-coin', '⭐ ' + m.points);
          if (streak > 1) pill.appendChild(U.el('span', 'ph-streak', ' 🔥' + streak));
          card.appendChild(pill);
          if (!compact && where(m.presence)) card.appendChild(U.el('div', 'ph-face-where', where(m.presence)));
          card.onclick = function () {
            var s = ctx.store.config.settings || {};
            if (s.kidPins && m.pin) F.pin(ctx, m.name, [m]).then(function (ok) { if (ok) F.taskSheet(ctx, m); });
            else F.taskSheet(ctx, m);
          };
          grid.appendChild(card);
        });
        el.appendChild(grid);
      }
      draw();
      ctx.onData(draw);
      ctx.every(draw, 10 * 60000);          // parts of the day and streaks move on
      return { update: function (ch) { if (ch.some(function (id) { return watch[id]; })) draw(); } };
    }
  });
})();

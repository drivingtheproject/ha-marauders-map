/* Chore streaks: each kid's run of days with every task done, their best, the last two weeks as dots, and how far
 * the next streak bonus is (🔑 → ✨ Wall features → Chore streaks). Works without Home Assistant.
 * Options: title, days (dots to show, 14). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  PH.register('streaks', {
    label: 'Chore streaks',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'days', label: 'Days to show', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-streaks');
      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || '🔥 Streaks'));
        var conf = ctx.store.config, act = ctx.store.activity, K = PH.streaks;
        var kids = F.members(ctx, 'kids');
        if (!kids.length) { el.appendChild(U.el('p', 'ph-muted', 'Add the kids and their tasks in 🔑 → People and Tasks.')); return; }
        var list = U.el('div', 'sk-list ph-scroll');
        kids.forEach(function (m) {
          var n = D.streak(conf, act, m.id), best = Math.max(n, +((act.streakBest || {})[m.id]) || 0);
          var r = U.el('div', 'sk-kid');
          r.appendChild(F.avatar(ctx, m, 48));
          var mid = U.el('div', 'sk-mid');
          var top = U.el('div', 'sk-top');
          top.appendChild(U.el('b', null, m.nick || m.name));
          top.appendChild(U.el('span', 'sk-flame' + (n >= 3 ? ' hot' : ''), (n ? '🔥 ' : '') + n + (n === 1 ? ' day' : ' days')));
          if (best > n) top.appendChild(U.el('small', 'sk-best', 'best ' + best));
          mid.appendChild(top);
          var dots = U.el('div', 'sk-dots');
          K.days(conf, act, m.id, Math.max(5, Math.min(31, +cfg.days || 14))).forEach(function (d) {
            var dot = U.el('i', 'sk-dot ' + d.state + (d.today ? ' today' : ''));
            dot.title = d.day + ': ' + ({ all: 'all done', some: 'some done', none: 'not done', free: 'no tasks' })[d.state];
            dots.appendChild(dot);
          });
          mid.appendChild(dots);
          var nx = K.on() ? K.next(n) : null;
          if (nx) {
            var bar = U.el('div', 'sk-bar'), fill = U.el('i');
            var prev = K.milestones().filter(function (x) { return x.days <= n; }).reduce(function (p, x) { return Math.max(p, +x.days); }, 0);
            fill.style.width = ((n - prev) / (nx.days - prev) * 100).toFixed(0) + '%';
            bar.appendChild(fill); mid.appendChild(bar);
            mid.appendChild(U.el('small', 'sk-next', nx.left + (nx.left === 1 ? ' more day' : ' more days') + ' for ' + (nx.bonus ? '+' + nx.bonus + ' ' + PH.App.pointIcon() : 'a ' + nx.days + '-day streak')));
          }
          r.appendChild(mid);
          r.onclick = function () { F.taskSheet(ctx, m); };
          list.appendChild(r);
        });
        el.appendChild(list);
      }
      draw();
      ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      ctx.every(draw, 30 * 60000);
      return {};
    }
  });
})();

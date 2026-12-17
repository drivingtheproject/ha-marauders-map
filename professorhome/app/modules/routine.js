/* Morning and bedtime routines: big picture cards for the kids, one column each. They are the family's
 * tasks for that part of the day (made in 🔑 → Tasks), so ticking one earns its points as usual.
 * When a kid finishes the whole routine they get a cheer (and a bonus, if set).
 * Options: title, part ('auto' = morning before noon, bedtime from 5 pm | 'morning' | 'afternoon' | 'evening'), bonus (points, 0). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  var NAMES = { morning: ['🌅', 'Morning routine'], afternoon: ['🎒', 'After school'], evening: ['🌙', 'Bedtime routine'] };

  PH.register('routine', {
    label: 'Morning & bedtime routine',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'part', label: 'Which routine', type: 'select', choices: [['auto', 'Whichever fits the time of day'], ['morning', 'Morning'], ['afternoon', 'After school'], ['evening', 'Bedtime']] },
      { key: 'bonus', label: 'Bonus points for finishing it all (0 = none)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-routine');
      function part() {
        if (cfg.part && cfg.part !== 'auto') return cfg.part;
        var h = new Date().getHours();
        return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
      }
      function draw() {
        el.textContent = '';
        var p = part(), day = D.dayKey(), act = ctx.store.activity, conf = ctx.store.config;
        el.appendChild(U.el('h2', 'ph-title', cfg.title || NAMES[p][0] + ' ' + NAMES[p][1]));
        var kids = F.members(ctx, 'kids').filter(function (m) { return D.tasksFor(conf, act, m.id, day).some(function (t) { return t.part === p; }); });
        if (!kids.length) { el.appendChild(U.el('p', 'ph-muted', 'No ' + NAMES[p][1].toLowerCase() + ' yet. Add tasks for the ' + (p === 'evening' ? 'evening' : p) + ' in 🔑 → Tasks.')); return; }
        var cols = U.el('div', 'rt-cols');
        kids.forEach(function (m) {
          var ts = D.tasksFor(conf, act, m.id, day).filter(function (t) { return t.part === p; });
          var done = ts.filter(function (t) { var s = D.status(act, day, t.id, m.id); return s && s.state !== 'missed'; }).length;
          var col = U.el('div', 'rt-col' + (done === ts.length ? ' all' : ''));
          var h = U.el('div', 'rt-who');
          h.appendChild(F.ring(ctx, m, 48, done, ts.length));
          h.appendChild(U.el('b', null, m.nick || m.name));
          h.appendChild(U.el('span', 'rt-count', done === ts.length ? 'All done! 🎉' : done + ' of ' + ts.length));
          col.appendChild(h);
          var grid = U.el('div', 'rt-cards');
          ts.forEach(function (t) {
            var st = D.status(act, day, t.id, m.id);
            var c = U.el('button', 'rt-card' + (st ? ' ' + st.state : ''));
            c.appendChild(U.el('span', 'rt-pic', U.icon(t.icon, '✨')));
            c.appendChild(U.el('span', 'rt-name', t.title));
            c.appendChild(U.el('span', 'rt-tick', st && st.state === 'done' ? '✓' : st && st.state === 'pending' ? '⏳' : ''));
            c.onclick = function () {
              var r = F.toggleTask(ctx, t, m, day);
              if (r === 'done') {
                F.burst(c, '+' + (t.points || 0) + ' ' + PH.App.pointIcon());
                if (done + 1 === ts.length) finished(m, p, day);
              }
              if (r === 'pending') ctx.toast('Sent to a grown-up to check');
            };
            grid.appendChild(c);
          });
          col.appendChild(grid);
          cols.appendChild(col);
        });
        el.appendChild(cols);
      }
      function finished(m, p, day) {
        ctx.toast('🎉 ' + (m.nick || m.name) + ' finished the ' + NAMES[p][1].toLowerCase() + '!');
        var bonus = +cfg.bonus || 0;
        if (!bonus) return;
        var key = day + ':' + p + ':' + m.id;
        ctx.store.edit('activity', function (a) {
          a.routineDone = (a.routineDone || []).filter(function (k) { return k >= D.dayKey(new Date(Date.now() - 7 * 86400000)); });
          if (a.routineDone.indexOf(key) >= 0) return;
          a.routineDone.push(key);
          D.addPoints(a, m.id, bonus, PH.App.bonusIcon() + ' ' + NAMES[p][1] + ' all done');
        });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      ctx.every(draw, 10 * 60000);
      return { destroy: off };
    }
  });
})();

/* Today's tasks: a column per person, grouped by morning / afternoon / evening, the part
 * of the day we're in first. Tick to earn points (or send it for a grown-up to check).
 * Options: title, who ('kids' | 'all'). */
(function () {
  'use strict';
  var U = MM.util, D = MM.data, F = MM.family;
  MM.register('tasks', {
    label: 'Tasks for today',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'who', label: 'Show', type: 'select', choices: [['kids', 'Kids'], ['all', 'Everyone with tasks']] }
    ],
    create: function (el, cfg, ctx) {
      function draw() {
        el.textContent = '';
        var head = U.el('h2', 'mm-title', cfg.title || 'Today’s tasks');
        var add = U.el('button', 'mm-link', '+ task');
        add.onclick = function () { MM.App.openAdmin('tasks'); };
        head.appendChild(add);
        el.appendChild(head);
        var day = D.dayKey();
        var ms = F.members(ctx, cfg.who || 'kids').filter(function (m) {
          return cfg.who !== 'all' || D.tasksFor(ctx.store.config, ctx.store.activity, m.id, day).length;
        });
        if (!ms.length) { el.appendChild(U.el('p', 'mm-muted', 'No tasks yet. A grown-up can add some from the admin pages.')); return; }
        var cols = U.el('div', 'mm-task-cols');
        ms.forEach(function (m) {
          var col = U.el('div', 'mm-task-col');
          var h = U.el('div', 'mm-task-colhead');
          h.style.borderColor = m.color;
          var pr = D.progress(ctx.store.config, ctx.store.activity, m.id);
          h.appendChild(F.ring(ctx, m, 58, pr.done, pr.total));
          var n = U.el('div', 'mm-task-who');
          n.appendChild(U.el('div', 'mm-face-name', m.name));
          var streak = D.streak(ctx.store.config, ctx.store.activity, m.id);
          n.appendChild(U.el('div', 'mm-coin small', '⭐ ' + m.points + (streak > 1 ? '  🔥' + streak : '')));
          h.appendChild(n);
          col.appendChild(h);
          col.appendChild(F.taskList(ctx, m, { empty: 'Free day!' }));
          cols.appendChild(col);
        });
        el.appendChild(cols);
      }
      draw();
      ctx.onData(draw);
      var day = D.dayKey();
      ctx.every(function () { if (D.dayKey() !== day) { day = D.dayKey(); draw(); } }, 60000);
      ctx.every(draw, 15 * 60000);
      return {};
    }
  });
})();

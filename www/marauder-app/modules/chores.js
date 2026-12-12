/* Chores: one HA to-do list per family member. Ticking a chore earns points.
 * Points come from the chore's name, like "Make your bed (+5)", else defaultPoints.
 * Config: { title: 'Chores', defaultPoints: 1, resetDaily: true }
 *   resetDaily: after midnight, ticked chores are unticked so they can be done again. */
(function () {
  'use strict';
  var U = MM.util;
  var PTS = /\s*\(\+?(\d+)\)\s*$|\s+\+(\d+)\s*$/;

  function parse(item, def) {
    var m = PTS.exec(item.summary || '');
    if (m) return { name: item.summary.slice(0, m.index), pts: +(m[1] || m[2]) };
    var d = /points?\s*[:=]\s*(\d+)/i.exec(item.description || '');
    return { name: item.summary, pts: d ? +d[1] : def };
  }

  MM.register('chores', {
    create: function (el, cfg, ctx) {
      var def = cfg.defaultPoints == null ? 1 : cfg.defaultPoints;
      el.appendChild(U.el('h2', 'mm-title', cfg.title || 'Chores'));
      var cols = U.el('div', 'mm-chores-cols');
      el.appendChild(cols);
      var built = null, watchers = [], lists = {};

      function build() {
        var ms = ctx.members();
        var key = ms.map(function (m) { return m.chores; }).join();
        if (key === built) return;
        built = key;
        cols.textContent = '';
        watchers = [];
        ms.forEach(function (m) {
          var col = U.el('div', 'mm-chore-col');
          var head = U.el('div', 'mm-chore-head');
          head.style.borderColor = m.color;
          head.appendChild(MM.avatar(ctx, m));
          head.appendChild(U.el('span', 'mm-member-name', m.name));
          var pts = U.el('span', 'mm-points');
          head.appendChild(pts);
          col.appendChild(head);
          var body = U.el('div', 'mm-chore-list mm-scroll');
          col.appendChild(body);
          cols.appendChild(col);
          var L = lists[m.chores] = { m: m, pts: pts, body: body, items: [] };
          showPoints(L);
          watchers.push(MM.watchTodo(ctx, m.chores, function (its, err) {
            if (its) { L.items = its; maybeReset(L); }
            render(L, err);
          }));
        });
      }

      function showPoints(L) {
        var p = MM.points.get(ctx, L.m);
        L.pts.textContent = p == null ? '' : '⭐ ' + p;
      }

      function render(L, err) {
        var b = L.body;
        b.textContent = '';
        if (err) { b.appendChild(U.el('p', 'mm-muted', 'Make a Local To-do list called “' + L.m.name + ' chores” (' + L.m.chores + ').')); return; }
        if (!L.items.length) { b.appendChild(U.el('p', 'mm-muted', 'No chores. Lucky!')); return; }
        L.items.slice().sort(function (a, c) { return (a.status === 'completed') - (c.status === 'completed'); }).forEach(function (it) {
          var c = parse(it, def), done = it.status === 'completed';
          var r = U.el('div', 'mm-todo-item mm-chore' + (done ? ' done' : ''));
          r.appendChild(U.el('span', 'mm-check'));
          r.appendChild(U.el('span', 'mm-todo-text', c.name));
          if (c.pts) r.appendChild(U.el('span', 'mm-chore-pts', '+' + c.pts));
          r.onclick = function () {
            if (r.classList.contains('busy')) return;
            r.classList.add('busy');
            r.classList.toggle('done');
            ctx.call('todo', 'update_item', { item: it.uid || it.summary, status: done ? 'needs_action' : 'completed' }, { entity_id: L.m.chores })
              .then(function () {
                if (!c.pts) return;
                return MM.points.add(ctx, L.m, done ? -c.pts : c.pts).then(function () {
                  if (!done) celebrate(r, c.pts);
                });
              }).catch(function () {}).then(function () { r.classList.remove('busy'); });
          };
          b.appendChild(r);
        });
      }

      function celebrate(r, n) {
        var s = U.el('span', 'mm-burst', '+' + n + ' ⭐');
        r.appendChild(s);
        setTimeout(function () { s.remove(); }, 1500);
      }

      // untick yesterday's chores once per day (without taking points back)
      function maybeReset(L) {
        if (cfg.resetDaily === false) return;
        var today = new Date().toDateString(), k = 'mm.choresReset.' + L.m.chores;
        var last = localStorage.getItem(k);
        if (last === today) return;
        localStorage.setItem(k, today);
        if (!last) return;
        L.items.filter(function (i) { return i.status === 'completed'; }).forEach(function (i) {
          ctx.conn.callService('todo', 'update_item', { item: i.uid || i.summary, status: 'needs_action' }, { entity_id: L.m.chores }).catch(function () {});
        });
      }
      setInterval(function () { Object.keys(lists).forEach(function (k) { maybeReset(lists[k]); }); }, 5 * 60000);

      build();
      return {
        update: function (ch) {
          if (ch.some(function (id) { return id.indexOf('person.') === 0; })) build();
          Object.keys(lists).forEach(function (k) { if (ch.indexOf(lists[k].m.points) >= 0) showPoints(lists[k]); });
          watchers.forEach(function (w) { w.update(ch); });
        }
      };
    }
  });
})();

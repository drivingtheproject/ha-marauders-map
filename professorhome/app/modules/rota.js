/* Chore rota: jobs that take turns between the kids, fairly, every day or every week, plus this week's
 * scoreboard and the star of the week (most points earned since Monday; last week's star stays on show).
 * settings.rota [{ id, name, icon, points, kids: [ids], every: 'day' | 'week' }]   (🔑 → 🔄 Chore rota)
 * activity.rotaDone { periodKey: { choreId: { member, at } } }
 * Options: title, board (show the scoreboard, true). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  var DAY = 864e5;

  function monday(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function dayNo(d) { var x = new Date(d); return Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / DAY); }
  // whose turn it is: walks round the kids, and each chore starts one further along so the jobs spread out
  function turn(ch, i, d) {
    var kids = ch.kids || [];
    if (!kids.length) return null;
    var n = ch.every === 'week' ? Math.floor((dayNo(monday(d)) + 3) / 7) : dayNo(d);
    return kids[((n + i) % kids.length + kids.length) % kids.length];
  }
  function key(ch, d) { return ch.every === 'week' ? 'w' + D.dayKey(monday(d)) : D.dayKey(d); }
  // points each kid earned between two times (from the points ledger)
  function earned(act, from, to) {
    var out = {};
    (act.ledger || []).forEach(function (l) { if (l.at >= from && l.at < to && l.delta > 0) out[l.member] = (out[l.member] || 0) + l.delta; });
    return out;
  }
  PH.rota = { turn: turn, key: key, earned: earned, monday: monday };

  PH.register('rota', {
    label: 'Chore rota',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'board', label: 'Show this week’s scoreboard and star', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-rota');
      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || '🔄 Whose turn?'));
        var st = ctx.store.config.settings || {}, chores = st.rota || [], act = ctx.store.activity, now = new Date();
        var box = U.el('div', 'ro-list ph-scroll');
        if (!chores.length) box.appendChild(U.el('p', 'ph-muted', 'Add jobs that take turns in 🔑 → 🔄 Chore rota.'));
        chores.forEach(function (ch, i) {
          var who = D.member(ctx.store.config, turn(ch, i, now));
          if (!who) return;
          var k = key(ch, now), done = act.rotaDone && act.rotaDone[k] && act.rotaDone[k][ch.id];
          var r = U.el('button', 'ro-row' + (done ? ' done' : ''));
          r.appendChild(U.el('span', 'ro-icon', ch.icon || '🧽'));
          var t = U.el('span', 'ro-text');
          t.appendChild(U.el('b', null, ch.name));
          var next = D.member(ctx.store.config, turn(ch, i, new Date(+now + (ch.every === 'week' ? 7 : 1) * DAY)));
          t.appendChild(U.el('small', 'ph-muted', (ch.every === 'week' ? 'This week' : 'Today') + (next && next.id !== who.id ? ' · next: ' + (next.nick || next.name) : '')));
          r.appendChild(t);
          r.appendChild(F.avatar(ctx, who, 36));
          r.appendChild(U.el('span', 'ro-tick', done ? '✓' : (ch.points ? '+' + ch.points : '○')));
          r.onclick = function () { tick(ch, who, k, done); };
          box.appendChild(r);
        });
        el.appendChild(box);
        if (cfg.board !== false) board();
      }
      function board() {
        var act = ctx.store.activity, mon = monday(new Date()), kids = F.members(ctx, 'kids');
        if (!kids.length) return;
        var week = earned(act, +mon, Date.now() + 1), last = earned(act, +mon - 7 * DAY, +mon);
        var sb = U.el('div', 'ro-board');
        sb.appendChild(U.el('h3', null, '🏆 This week'));
        var top = kids.slice().sort(function (a, b) { return (week[b.id] || 0) - (week[a.id] || 0); });
        top.forEach(function (m, i) {
          var r = U.el('div', 'ro-score' + (i === 0 && week[m.id] ? ' lead' : ''));
          r.appendChild(U.el('span', 'ro-place', i === 0 && week[m.id] ? '⭐' : String(i + 1)));
          r.appendChild(F.avatar(ctx, m, 26));
          r.appendChild(U.el('span', 'ro-sname', m.nick || m.name));
          r.appendChild(U.el('b', null, PH.App.pointIcon() + ' ' + (week[m.id] || 0)));
          sb.appendChild(r);
        });
        var star = kids.slice().sort(function (a, b) { return (last[b.id] || 0) - (last[a.id] || 0); })[0];
        if (star && last[star.id]) sb.appendChild(U.el('div', 'ro-star', '🌟 Last week’s star: ' + (star.nick || star.name) + ' (' + last[star.id] + ')'));
        el.appendChild(sb);
      }
      function tick(ch, who, k, done) {
        var me = ctx.me;
        if (me && me.role === 'kid' && me.id !== who.id) { ctx.toast('It’s ' + (who.nick || who.name) + '’s turn'); return; }
        ctx.store.edit('activity', function (a) {
          var rd = a.rotaDone = a.rotaDone || {};
          Object.keys(rd).sort().slice(0, -30).forEach(function (x) { delete rd[x]; });
          rd[k] = rd[k] || {};
          if (done) { delete rd[k][ch.id]; if (ch.points) D.addPoints(a, who.id, -ch.points, 'Undo: ' + ch.name); }
          else { rd[k][ch.id] = { member: who.id, at: Date.now() }; if (ch.points) D.addPoints(a, who.id, +ch.points, '🔄 ' + ch.name); }
        }, { who: (me || who).name, what: (done ? 'unticked ' : 'did ') + '“' + ch.name + '”' + (done ? '' : ' (' + who.name + '’s turn)') + (ch.points && !done ? ' +' + ch.points : '') })
          .then(function () { if (!done) F.burst(el); });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      ctx.every(draw, 30 * 60000);
      return { destroy: off };
    }
  });
})();

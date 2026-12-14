/* The week in our house: chores, points, reading, screen time, riddles and the week's photos, per kid,
 * plus a family total. From Sunday 17:00 to Monday it sums up the week just ending; ‹ › looks at other weeks.
 * Options: title, popup (show it full screen once on Sunday evening, false). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family, DAY = 864e5;

  function monday(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function inRange(k, from, to) { return k >= D.dayKey(from) && k < D.dayKey(to); }

  // the numbers for the week starting `from` (a Monday)
  function stats(ctx, from) {
    var act = ctx.store.activity || {}, to = new Date(+from + 7 * DAY), out = {};
    F.members(ctx, 'kids').forEach(function (m) { out[m.id] = { tasks: 0, points: 0, reading: 0, screen: 0, riddles: 0, chores: 0, bag: 0 }; });
    function s(id) { return out[id]; }
    Object.keys(act.done || {}).forEach(function (day) {
      if (!inRange(day, from, to)) return;
      Object.keys(act.done[day]).forEach(function (t) { Object.keys(act.done[day][t]).forEach(function (m) { if (s(m) && act.done[day][t][m].state === 'done') s(m).tasks++; }); });
    });
    (act.ledger || []).forEach(function (l) { if (s(l.member) && l.at >= +from && l.at < +to && l.delta > 0) s(l.member).points += l.delta; });
    (act.reading || []).forEach(function (e) { if (s(e.member) && inRange(e.day, from, to)) s(e.member).reading += +e.minutes || 0; });
    Object.keys(act.screen || {}).forEach(function (day) { if (inRange(day, from, to)) Object.keys(act.screen[day]).forEach(function (m) { if (s(m)) s(m).screen += act.screen[day][m]; }); });
    Object.keys(act.riddles || {}).forEach(function (day) { if (inRange(day, from, to)) Object.keys(act.riddles[day]).forEach(function (m) { if (s(m)) s(m).riddles += act.riddles[day][m]; }); });
    Object.keys(act.rotaDone || {}).forEach(function (k) {
      var day = k.charAt(0) === 'w' ? k.slice(1) : k;
      if (inRange(day, from, to)) Object.keys(act.rotaDone[k]).forEach(function (c) { var r = act.rotaDone[k][c]; if (s(r.member)) s(r.member).chores++; });
    });
    return out;
  }
  PH.weekStats = stats;

  function weekShown() {
    var now = new Date(), mon = monday(now);
    // Sunday from 17:00 and all of Monday: the week that is ending
    if ((now.getDay() === 0 && now.getHours() >= 17) || now.getDay() === 1) return now.getDay() === 1 ? new Date(+mon - 7 * DAY) : mon;
    return mon;
  }

  function render(box, ctx, from, onNav) {
    box.textContent = '';
    var to = new Date(+from + 6 * DAY), st = stats(ctx, from), kids = F.members(ctx, 'kids');
    var head = U.el('div', 'rc-head');
    var prev = U.el('button', 'ph-btn small ghost', '‹'), next = U.el('button', 'ph-btn small ghost', '›');
    prev.onclick = function () { onNav(-1); }; next.onclick = function () { onNav(1); };
    next.disabled = +from >= +monday(new Date());
    head.appendChild(prev);
    head.appendChild(U.el('span', 'rc-range', from.toLocaleDateString(ctx.locale, { day: 'numeric', month: 'short' }) + ' – ' + to.toLocaleDateString(ctx.locale, { day: 'numeric', month: 'short' })));
    head.appendChild(next);
    box.appendChild(head);
    var tot = { tasks: 0, points: 0, reading: 0, chores: 0 };
    var star = null;
    var grid = U.el('div', 'rc-kids');
    kids.forEach(function (m) {
      var x = st[m.id];
      Object.keys(tot).forEach(function (k) { tot[k] += x[k]; });
      if (!star || x.points > st[star.id].points) star = m;
      var c = U.el('div', 'rc-kid');
      var h = U.el('div', 'rc-khead'); h.appendChild(F.avatar(ctx, m, 34)); h.appendChild(U.el('b', null, m.nick || m.name)); c.appendChild(h);
      [['✅', x.tasks, 'tasks'], [PH.App.pointIcon(), x.points, 'points'], ['📖', x.reading, 'min reading'], ['🔄', x.chores, 'rota jobs'], ['🧩', x.riddles, 'riddles'], ['📱', x.screen, 'min screen']].forEach(function (r) {
        if (!r[1] && (r[2] === 'riddles' || r[2] === 'rota jobs')) return;
        var line = U.el('div', 'rc-line'); line.appendChild(U.el('span', 'rc-ic', r[0])); line.appendChild(U.el('b', null, String(r[1]))); line.appendChild(U.el('span', 'ph-muted', ' ' + r[2])); c.appendChild(line);
      });
      grid.appendChild(c);
    });
    if (star && st[star.id].points) box.appendChild(U.el('div', 'rc-star', '🌟 Star of the week: ' + (star.nick || star.name) + ' with ' + st[star.id].points + ' points!'));
    box.appendChild(grid);
    box.appendChild(U.el('div', 'rc-total', '👪 Together: ' + tot.tasks + ' tasks, ' + tot.chores + ' rota jobs, ' + tot.reading + ' minutes of reading'));
    var pics = U.el('div', 'rc-photos');
    box.appendChild(pics);
    ctx.server.photos().then(function (ps) {
      var wk = ps.filter(function (p) { return p.at >= +from && p.at < +from + 7 * DAY; });
      (wk.length ? wk : []).slice(0, 4).forEach(function (p) { var i = U.el('div', 'rc-pic'); i.style.backgroundImage = 'url("' + p.url + '")'; pics.appendChild(i); });
      if (wk.length) pics.insertBefore(U.el('div', 'gu-label', '📸 This week’s photos'), pics.firstChild);
    }).catch(function () {});
  }

  PH.recapScreen = function (ctx) {
    var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment rc-full');
    box.appendChild(U.el('h2', null, '📊 Our week'));
    var body = U.el('div'); box.appendChild(body);
    var from = weekShown();
    function nav(d) { from = new Date(+from + d * 7 * DAY); render(body, ctx, from, nav); }
    render(body, ctx, from, nav);
    var ok = U.el('button', 'ph-btn', 'Done'); ok.onclick = function () { back.remove(); };
    box.appendChild(ok); back.appendChild(box);
    back.onclick = function (e) { if (e.target === back) back.remove(); };
    document.body.appendChild(back);
  };

  PH.register('recap', {
    label: 'Our week',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'popup', label: 'Show it full screen on Sunday evening', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-recap');
      var from = weekShown(), body = U.el('div', 'rc-body ph-scroll');
      el.appendChild(U.el('h2', 'ph-title', cfg.title || '📊 Our week'));
      el.appendChild(body);
      function nav(d) { from = new Date(+from + d * 7 * DAY); draw(); }
      function draw() { render(body, ctx, from, nav); }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity') draw(); });
      ctx.every(function () {
        var now = new Date();
        if (cfg.popup && now.getDay() === 0 && now.getHours() >= 18) {
          var k = 'ph.recap.' + D.dayKey(now);
          if (!localStorage.getItem(k) && !document.querySelector('.ph-modal-back,.ph-night,.ph-admin')) { localStorage.setItem(k, '1'); PH.recapScreen(ctx); }
        }
      }, 60000);
      return { destroy: off };
    }
  });
})();

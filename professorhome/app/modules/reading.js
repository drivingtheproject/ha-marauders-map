/* Reading & homework log: kids (or a grown-up for them) log minutes read or spent on homework.
 * Each kid has a bar for today against the goal, the last 7 days, and a streak of days that met the goal.
 * Kept in the app server's activity document (activity.reading). Points can be earned per minutes logged.
 * Options: title, goal (minutes a day, 20), pointsPer (minutes for 1 point, 10; 0 = none), kinds ('both' | 'reading' | 'homework'). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  var KINDS = { reading: ['📖', 'Reading'], homework: ['✏️', 'Homework'] };

  function entries(ctx) { return (ctx.store.activity && ctx.store.activity.reading) || []; }
  function dayOffset(n) { var d = new Date(); d.setDate(d.getDate() - n); return D.dayKey(d); }
  function minutesOn(list, id, day) { return list.filter(function (e) { return e.member === id && e.day === day; }).reduce(function (s, e) { return s + e.minutes; }, 0); }
  // days in a row (ending today, or yesterday if today isn't done yet) that met the goal
  function streak(list, id, goal) {
    var n = 0, i = minutesOn(list, id, dayOffset(0)) >= goal ? 0 : 1;
    for (; i < 400; i++) { if (minutesOn(list, id, dayOffset(i)) >= goal) n++; else break; }
    return n;
  }
  PH.readingStreak = streak;

  PH.register('reading', {
    label: 'Reading & homework',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'goal', label: 'Goal a day (minutes)', type: 'number' },
      { key: 'pointsPer', label: 'One point for every … minutes (0 = no points)', type: 'number' },
      { key: 'kinds', label: 'What to log', type: 'select', choices: [['both', 'Reading and homework'], ['reading', 'Only reading'], ['homework', 'Only homework']] }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-reading');
      var goal = +cfg.goal > 0 ? +cfg.goal : 20, per = cfg.pointsPer == null || cfg.pointsPer === '' ? 10 : +cfg.pointsPer;
      var kinds = cfg.kinds === 'reading' || cfg.kinds === 'homework' ? [cfg.kinds] : ['reading', 'homework'];
      function draw() {
        el.textContent = '';
        var head = U.el('div', 'rd-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || (kinds.length > 1 ? '📚 Reading & homework' : KINDS[kinds[0]][0] + ' ' + KINDS[kinds[0]][1])));
        var add = U.el('button', 'ph-btn small', '＋ Log time');
        add.onclick = function () { log(); };
        head.appendChild(add);
        el.appendChild(head);
        var list = entries(ctx), kids = F.members(ctx, 'kids');
        if (!kids.length) kids = F.members(ctx);
        var box = U.el('div', 'rd-kids ph-scroll');
        kids.forEach(function (m) {
          var today = minutesOn(list, m.id, dayOffset(0)), st = streak(list, m.id, goal);
          var r = U.el('div', 'rd-kid');
          var top = U.el('div', 'rd-top');
          top.appendChild(F.avatar(ctx, m, 40));
          top.appendChild(U.el('b', 'rd-name', m.nick || m.name));
          top.appendChild(U.el('span', 'rd-today', today + ' / ' + goal + ' min' + (today >= goal ? ' ✓' : '')));
          if (st) top.appendChild(U.el('span', 'rd-streak', '🔥 ' + st));
          r.appendChild(top);
          var bar = U.el('div', 'rd-bar'), fill = U.el('i');
          fill.style.width = Math.min(100, today / goal * 100) + '%';
          bar.appendChild(fill); r.appendChild(bar);
          // the week: a little column per day, oldest first
          var wk = U.el('div', 'rd-week');
          for (var i = 6; i >= 0; i--) {
            var d = dayOffset(i), mins = minutesOn(list, m.id, d), c = U.el('div', 'rd-day' + (mins >= goal ? ' met' : '') + (i === 0 ? ' today' : ''));
            var col = U.el('i'); col.style.height = Math.min(100, mins / goal * 100) + '%';
            c.appendChild(col);
            var dd = new Date(); dd.setDate(dd.getDate() - i);
            c.appendChild(U.el('small', null, dd.toLocaleDateString(ctx.locale, { weekday: 'narrow' })));
            c.title = mins + ' min';
            wk.appendChild(c);
          }
          r.appendChild(wk);
          r.onclick = function (e) { if (e.target.closest && e.target.closest('button')) return; log(m); };
          box.appendChild(r);
        });
        el.appendChild(box);
      }
      function log(m) {
        var pickWho = m ? Promise.resolve(m) : (ctx.me && ctx.me.role === 'kid' ? Promise.resolve(ctx.me) :
          ctx.ask('Who is logging?', '', (F.members(ctx, 'kids').length ? F.members(ctx, 'kids') : F.members(ctx)).map(function (x) { return { label: x.nick || x.name, value: x }; })));
        pickWho.then(function (who) {
          if (!who) return null;
          var pickKind = kinds.length > 1 ? ctx.ask('What did ' + (who.nick || who.name) + ' do?', '', kinds.map(function (k) { return { label: KINDS[k][0] + ' ' + KINDS[k][1], value: k }; })) : Promise.resolve(kinds[0]);
          return pickKind.then(function (kind) {
            if (!kind) return null;
            return ctx.ask(KINDS[kind][0] + ' How long?', '', [10, 15, 20, 30, 45, 60].map(function (n) { return { label: n + ' min', value: n }; })).then(function (min) {
              if (!min) return;
              var pts = per > 0 ? Math.floor(min / per) : 0;
              ctx.store.edit('activity', function (a) {
                a.reading = (a.reading || []).filter(function (e) { return e.at > Date.now() - 400 * 86400000; });
                a.reading.push({ id: D.id(), member: who.id, kind: kind, minutes: min, day: D.dayKey(), at: Date.now(), by: ctx.me ? ctx.me.name : null });
                if (pts) D.addPoints(a, who.id, pts, KINDS[kind][0] + ' ' + min + ' min ' + KINDS[kind][1].toLowerCase());
              }, { who: ctx.me ? ctx.me.name : who.name, what: 'logged ' + min + ' min of ' + KINDS[kind][1].toLowerCase() + ' for ' + who.name }).then(function () {
                ctx.toast('Well done, ' + (who.nick || who.name) + '! ' + min + ' min' + (pts ? ' · +' + pts + ' ' + PH.App.pointIcon() : ''));
              });
            });
          });
        });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      return { destroy: off };
    }
  });
})();

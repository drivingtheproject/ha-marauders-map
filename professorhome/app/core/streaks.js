/* Chore streaks: a day counts when every one of a kid's tasks for that day is done (PH.data.streak). Reaching a
 * milestone (3, 7, 14, 30 days in a row by default) gives bonus points once per run, with a celebration.
 * Breaking the run starts the milestones again. Also: how many times a week a reward may be claimed.
 *
 * settings.streaks = { on, milestones: [{ days, bonus }], celebrate (true) }
 * activity.streakAwards = { memberId: highest milestone given in the current run }, activity.streakBest = { memberId: days }
 * activity.claims = [{ member, reward, at }] (14 days): rewards given, for reward.perWeek. */
(function () {
  'use strict';
  var PH = window.PH, D = PH.data;
  var K = PH.streaks = {};
  K.DEFAULT = [{ days: 3, bonus: 5 }, { days: 7, bonus: 15 }, { days: 14, bonus: 30 }, { days: 30, bonus: 75 }];

  function cfg() { return ((PH.App.store && PH.App.store.config.settings) || {}).streaks || {}; }
  K.on = function () { return !!cfg().on; };
  K.milestones = function () {
    var m = cfg().milestones;
    return (m && m.length ? m : K.DEFAULT).filter(function (x) { return +x.days > 0; }).slice().sort(function (a, b) { return a.days - b.days; });
  };
  // the next milestone after `n` days: { days, bonus, left } or null
  K.next = function (n) {
    var m = K.milestones().filter(function (x) { return x.days > n; })[0];
    return m ? { days: +m.days, bonus: +m.bonus || 0, left: m.days - n } : null;
  };
  // the last 14 days for one kid, oldest first: 'all' | 'some' | 'none' | 'free' (no tasks) ; today may be 'today'
  K.days = function (conf, act, id, count) {
    var out = [], d = new Date();
    d.setDate(d.getDate() - ((count || 14) - 1));
    for (var i = 0; i < (count || 14); i++) {
      var k = D.dayKey(d), due = D.tasksFor(conf, act, id, k);
      var done = due.filter(function (t) { var s = D.status(act, k, t.id, id); return s && s.state === 'done'; }).length;
      out.push({ day: k, date: new Date(d), state: !due.length ? 'free' : done === due.length ? 'all' : done ? 'some' : 'none', today: i === (count || 14) - 1 });
      d.setDate(d.getDate() + 1);
    }
    return out;
  };

  // give milestone bonuses that are due (every screen may run it: the saved data makes sure it happens once)
  K.check = function () {
    var App = PH.App, ctx = App.ctx;
    if (!K.on() || !ctx || !App.store || !App.store.activity || document.querySelector('.ph-sendroot')) return;
    var conf = App.store.config, ms = K.milestones();
    function due(a) {
      var out = [], aw = a.streakAwards || {}, best = a.streakBest || {};
      D.members(conf).filter(function (m) { return m.role === 'kid'; }).forEach(function (m) {
        var n = D.streak(conf, a, m.id), had = +aw[m.id] || 0;
        // streaks just turned on: a run already going counts from here, without back-paying old milestones
        if (aw[m.id] === undefined) { out.push({ m: m, n: n, base: true, hit: [] }); return; }
        var reset = n < had;
        var hit = ms.filter(function (x) { return x.days > (reset ? 0 : had) && x.days <= n; });
        if (reset || hit.length || n > (+best[m.id] || 0)) out.push({ m: m, n: n, reset: reset, hit: hit });
      });
      return out;
    }
    if (!due(App.store.activity).length) return;
    var given = [];
    ctx.store.edit('activity', function (a) {
      given = [];
      a.streakAwards = a.streakAwards || {}; a.streakBest = a.streakBest || {};
      due(a).forEach(function (x) {
        if (x.n > (+a.streakBest[x.m.id] || 0)) a.streakBest[x.m.id] = x.n;
        if (x.base) { a.streakAwards[x.m.id] = ms.filter(function (h) { return h.days <= x.n; }).reduce(function (p, h) { return Math.max(p, +h.days); }, 0); return; }
        if (x.reset) a.streakAwards[x.m.id] = 0;
        x.hit.forEach(function (h) {
          if (+h.bonus) D.addPoints(a, x.m.id, +h.bonus, '🔥 ' + h.days + '-day streak!');
          a.streakAwards[x.m.id] = h.days;
          given.push({ m: x.m, days: h.days, bonus: +h.bonus || 0 });
          D.addLog(a, { who: x.m.name, what: 'reached a ' + h.days + '-day streak' + (+h.bonus ? ' +' + h.bonus : '') });
        });
      });
    }).then(function () {
      given.forEach(function (g, i) {
        ctx.fire('professorhome_streak', { member: g.m.name, days: g.days, bonus: g.bonus });
        if (cfg().celebrate !== false && PH.celebrate) setTimeout(function () {
          PH.celebrate((g.m.nick || g.m.name) + ': ' + g.days + ' days in a row!', g.bonus ? '+' + g.bonus + ' ' + PH.App.pointIcon() + ' streak bonus' : 'What a streak!', '🔥');
        }, 800 + i * 4000);
      });
    }, function () {});
  };

  // ── how often a reward can be had ──
  K.claimsThisWeek = function (act, memberId, rewardId) {
    var since = Date.now() - 7 * 86400000;
    return ((act && act.claims) || []).filter(function (c) { return c.member === memberId && c.reward === rewardId && c.at > since; }).length;
  };
  // how many more times this week (Infinity = no limit)
  K.left = function (act, memberId, reward) {
    var lim = +reward.perWeek || 0;
    return lim ? Math.max(0, lim - K.claimsThisWeek(act, memberId, reward.id)) : Infinity;
  };
  K.claim = function (a, memberId, rewardId) {
    var since = Date.now() - 14 * 86400000;
    a.claims = (a.claims || []).filter(function (c) { return c.at > since; });
    a.claims.push({ member: memberId, reward: rewardId, at: Date.now() });
  };

  var last = '';
  setInterval(function () {
    var a = PH.App.store && PH.App.store.activity;
    if (!a) return;
    // only when something changed (or once a minute for a new day)
    var sig = (a.log && a.log[0] ? a.log[0].at : 0) + ':' + D.dayKey() + ':' + Math.floor(Date.now() / 60000);
    if (sig === last) return;
    last = sig;
    try { K.check(); } catch (e) { console.error(e); }
  }, 4000);
})();

/* Quiet times for kids, and asking a grown-up to unlock.
 *
 * settings.quiet = [{ id, name, icon, kind, days: [0..6], from: 'HH:MM', to: 'HH:MM', kids: [ids] (empty = every kid),
 *                     earn: '' | 'homework' | 'reading' | 'both', readMin }]
 *   kind 'lock'     the kid's profile is locked on every screen (school, bedtime)
 *   kind 'homework' the Game zone is locked
 *   earn            finishing that day's homework tasks (task.homework) and/or reading readMin minutes lifts it early
 * activity.quietOff  { memberId: until }   a grown-up let them off this quiet time
 * activity.unlockAsks [{ id, member, why, at }]   a kid asked to be unlocked (shows in Approvals; the server pings phones) */
(function () {
  'use strict';
  var PH = window.PH, D = PH.data;

  function hm(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; }
  // is `now` inside the window? gives the Date it ends, or null
  function inWindow(r, now) {
    var a = hm(r.from), b = hm(r.to);
    if (a == null || b == null || a === b) return null;
    var days = r.days && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
    var t = now.getHours() * 60 + now.getMinutes(), end = new Date(now);
    if (a < b) {
      if (t < a || t >= b || days.indexOf(now.getDay()) < 0) return null;
    } else if (t >= a) {                        // overnight, evening part: started today
      if (days.indexOf(now.getDay()) < 0) return null;
      end.setDate(end.getDate() + 1);
    } else if (t < b) {                         // overnight, morning part: started yesterday
      if (days.indexOf((now.getDay() + 6) % 7) < 0) return null;
    } else return null;
    end.setHours(Math.floor(b / 60), b % 60, 0, 0);
    return end;
  }

  var Q = PH.quiet = {
    inWindow: inWindow,
    KINDS: [['lock', '🔒 Profile locked (school, bedtime)'], ['homework', '🎮 Game zone locked']],
    EARN: [['', 'Only a grown-up'], ['homework', 'Homework done'], ['reading', 'Reading done'], ['both', 'Homework and reading done']],
    rules: function (cfg) { return ((cfg || PH.App.store.config).settings || {}).quiet || []; },

    // what today still needs before a rule lets go: [] = earned
    needs: function (m, r, day) {
      var st = PH.App.store, cfg = st.config, act = st.activity || {}, out = [];
      day = day || D.dayKey();
      if (r.earn === 'homework' || r.earn === 'both') {
        var hw = D.tasksFor(cfg, act, m.id, day).filter(function (t) { return t.homework; });
        var left = hw.filter(function (t) { var s = D.status(act, day, t.id, m.id); return !s || (s.state !== 'done' && s.state !== 'pending'); });
        if (left.length) out.push('homework: ' + left.map(function (t) { return t.title; }).join(', '));
      }
      if (r.earn === 'reading' || r.earn === 'both') {
        var want = +r.readMin || 20, read = (act.reading || []).filter(function (e) { return e.member === m.id && e.day === day && e.kind !== 'homework'; })
          .reduce(function (s, e) { return s + (+e.minutes || 0); }, 0);
        if (read < want) out.push('reading: ' + read + ' of ' + want + ' minutes');
      }
      return out;
    },

    // the quiet time this kid is in now (or null): { rule, until, needs }
    now: function (m, kind) {
      if (!m || m.role !== 'kid' || !PH.App.store) return null;
      var act = PH.App.store.activity || {}, now = new Date();
      var off = act.quietOff && act.quietOff[m.id];
      var rules = Q.rules();
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (kind && (r.kind || 'lock') !== kind) continue;
        if (r.kids && r.kids.length && r.kids.indexOf(m.id) < 0) continue;
        var until = inWindow(r, now);
        if (!until || (off && off >= until.getTime())) continue;
        var needs = r.earn ? Q.needs(m, r) : null;
        if (needs && !needs.length) continue;          // earned it
        return { rule: r, until: until.getTime(), needs: needs || [] };
      }
      return null;
    },
    locked: function (m) { return Q.now(m, 'lock'); },
    gamesLocked: function (m) { return Q.now(m, 'homework') || Q.now(m, 'lock'); },
    text: function (q) {
      return (q.rule.icon || '🌙') + ' ' + (q.rule.name || 'Quiet time') + ' until ' + PH.App.untilText(q.until) +
        (q.needs.length ? '. Unlock it early: ' + q.needs.join('; ') + '.' : '.');
    },

    // a grown-up lets a kid off: the screen-time lock and the quiet time now going on
    letOff: function (a, m) {
      if (a.locks) delete a.locks[m.id];
      var q = Q.now(m);
      if (q) { a.quietOff = a.quietOff || {}; a.quietOff[m.id] = q.until; }
      Object.keys(a.quietOff || {}).forEach(function (id) { if (a.quietOff[id] < Date.now()) delete a.quietOff[id]; });
      a.unlockAsks = (a.unlockAsks || []).filter(function (x) { return x.member !== m.id; });
    },

    ask: function (ctx, m, why) {
      return ctx.store.edit('activity', function (a) {
        a.unlockAsks = (a.unlockAsks || []).filter(function (x) { return x.member !== m.id; });
        a.unlockAsks.push({ id: D.id(), member: m.id, why: why || '', at: Date.now() });
      }, { who: m.name, what: 'asked a grown-up to unlock their screen time' }).then(function () {
        ctx.toast('Asked a grown-up. They’ll see it in Approvals' + (Q.pings() ? ' and on their phone.' : '.'));
      });
    },
    pings: function () { var n = (PH.App.store.config.settings || {}).notify; return !!(n && n.on && (n.targets || []).length); },

    // a locked kid tried their profile: ask a grown-up, or a grown-up unlocks right here
    blocked: function (ctx, m, why) {
      return ctx.ask('🔒 ' + (m.nick || m.name) + ' is locked', why, [
        { label: '🙋 Ask a grown-up', value: 'ask' }, { label: 'Grown-up: unlock now', value: 'now', cls: 'ghost' }]).then(function (v) {
        if (v === 'ask') return Q.ask(ctx, m, why).then(function () { return false; });
        if (v !== 'now') return false;
        return PH.family.grownUp(ctx, 'Unlock ' + m.name + ' now?', true).then(function (g) {
          return g ? PH.App.unlockKid(m, g).then(function () { return true; }) : false;
        });
      });
    }
  };

  // the demo has no server watching: show what would go to the parents' phones
  Q.preview = function (before, after) {
    var n = (PH.App.store.config.settings || {}).notify || {};
    if (!n.on) return;
    var msgs = PH.notifyDiff(before || {}, after || {}, PH.App.store.config, n);
    msgs.forEach(function (x) { PH.toast('📱 To phones: ' + x.title + ' – ' + x.message); });
  };
  // the same rules the server uses (server/notify.js): what's new that a grown-up should see
  PH.notifyDiff = function (before, after, cfg, n) {
    var out = [], name = function (id) { var m = (cfg.members || []).filter(function (x) { return x.id === id; })[0]; return m ? m.name : 'Someone'; };
    if (n.approvals !== false) {
      var had = {};
      (before.requests || []).forEach(function (r) { had[r.id] = 1; });
      (after.requests || []).forEach(function (r) { if (!had[r.id]) out.push({ title: '🎁 ' + name(r.member) + ' wants a reward', message: r.name + ' (' + r.cost + ' points)' }); });
      Object.keys(after.done || {}).forEach(function (day) {
        Object.keys(after.done[day]).forEach(function (tid) {
          Object.keys(after.done[day][tid]).forEach(function (mid) {
            var s = after.done[day][tid][mid], o = before.done && before.done[day] && before.done[day][tid] && before.done[day][tid][mid];
            if (s.state === 'pending' && !(o && o.state === 'pending')) {
              var t = (cfg.tasks || []).filter(function (x) { return x.id === tid; })[0] || { title: 'a task' };
              out.push({ title: '✅ ' + name(mid) + ' finished a task', message: '“' + t.title + '” needs your OK' });
            }
          });
        });
      });
    }
    if (n.unlocks !== false) {
      var asked = {};
      (before.unlockAsks || []).forEach(function (r) { asked[r.id] = 1; });
      (after.unlockAsks || []).forEach(function (r) { if (!asked[r.id]) out.push({ title: '🙋 ' + name(r.member) + ' asks to be unlocked', message: r.why || 'Screen time is used up' }); });
    }
    return out;
  };
})();

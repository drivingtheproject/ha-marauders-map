/* Shared app data, kept inside Home Assistant so every screen sees the same thing.
 *   config:   people, tasks, rewards, pages, floors, settings   (changed from the admin dashboard)
 *   activity: points, task completions, points history          (changed all day by tapping)
 * Stored with HA's frontend storage (.storage/frontend.system_data, shared by all HA users,
 * writing needs an HA admin login). Falls back to per-user storage for a non-admin login
 * or an HA too old for system data. */
(function () {
  'use strict';
  var KEYS = { config: 'marauder_app_config', activity: 'marauder_app_activity' };

  function Store(conn) {
    this.conn = conn;
    this.config = null;
    this.activity = null;
    this.mode = null;
    this._listeners = [];
  }
  MM.Store = Store;

  Store.prototype = {
    on: function (fn) { this._listeners.push(fn); },
    _emit: function (kind) { this._listeners.forEach(function (fn) { try { fn(kind); } catch (e) { console.error(e); } }); },

    // resolves once both keys have arrived (null if never saved)
    load: function () {
      var self = this, conn = self.conn;
      return conn.send({ type: 'auth/current_user' }).catch(function () { return {}; }).then(function (u) {
        self.user = u || {};
        self.mode = u && u.is_admin ? 'system' : 'user';
        return self._subscribeAll().catch(function (e) {
          if (self.mode !== 'system') throw e;
          console.warn('system data not available, using user data', e);
          self.mode = 'user';
          return self._subscribeAll();
        });
      });
    },

    _subscribeAll: function () {
      var self = this;
      return Promise.all(Object.keys(KEYS).map(function (k) {
        return new Promise(function (resolve, reject) {
          var first = true;
          self.conn.subscribe({ type: 'frontend/subscribe_' + self.mode + '_data', key: KEYS[k] }, function (ev) {
            var v = ev.value == null ? null : ev.value;
            if (!first && JSON.stringify(v) === JSON.stringify(self[k])) return;
            self[k] = v;
            if (first) { first = false; resolve(); } else self._emit(k);
          }, reject);
        });
      }));
    },

    save: function (kind) {
      var self = this;
      return self.conn.send({ type: 'frontend/set_' + self.mode + '_data', key: KEYS[kind], value: self[kind] })
        .catch(function (e) { MM.toast('Could not save: ' + e.message); throw e; });
    },

    // change the data, save, and tell the app. log: { who: name, what: text } goes in the audit log.
    edit: function (kind, fn, log) {
      var copy = JSON.parse(JSON.stringify(this[kind]));
      fn(copy);
      if (log && kind === 'activity') MM.data.addLog(copy, log);
      this[kind] = copy;
      this._emit(kind);
      var p = this.save(kind);
      if (log && kind !== 'activity') this.edit('activity', function () {}, log);
      return p;
    },
    log: function (who, what) { return this.edit('activity', function () {}, { who: who, what: what }); }
  };

  // ── helpers on the data ──────────────────────────────────────────────────
  var D = MM.data = {
    id: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
    dayKey: function (d) {
      d = d || new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    // PINs keep little hands out of the admin pages. They are not a security boundary:
    // the HA login is. (crypto.subtle is unavailable on plain http, so this is a simple hash.)
    hashPin: function (pin) {
      var h = 2166136261, s = 'marauder:' + pin;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16);
    },
    emptyActivity: function () { return { points: {}, done: {}, ledger: [], requests: [], log: [] }; },
    addLog: function (act, e) {
      act.log = act.log || [];
      act.log.unshift({ at: Date.now(), who: e.who || 'Someone', what: e.what });
      if (act.log.length > 500) act.log.length = 500;
    },

    member: function (cfg, id) { return (cfg.members || []).filter(function (m) { return m.id === id; })[0]; },
    canManage: function (m) { return !!m && (m.role === 'admin' || m.role === 'parent'); },

    // is the task due for this member on this day?
    dueOn: function (t, memberId, day, act) {
      if (t.paused || (t.assignees || []).indexOf(memberId) < 0) return false;
      var r = t.repeat || { type: 'daily' };
      var d = new Date(day + 'T12:00');
      if (r.type === 'daily') return true;
      if (r.type === 'weekly') return (r.days || []).indexOf(d.getDay()) >= 0;
      if (r.type === 'once') {
        if ((r.date || '') > day) return false;
        if (r.date === day) return true;
        // overdue one-off tasks stay until they are done
        var st = D.statusAny(act, t.id, memberId);
        return !st || st.day === day;
      }
      return false;
    },
    // completion record for (task, member) on a day: {state: 'done'|'pending', at, points}
    status: function (act, day, taskId, memberId) {
      var d = act && act.done && act.done[day];
      return d && d[taskId] && d[taskId][memberId] || null;
    },
    statusAny: function (act, taskId, memberId) {
      var days = Object.keys((act && act.done) || {});
      for (var i = 0; i < days.length; i++) {
        var s = D.status(act, days[i], taskId, memberId);
        if (s && s.state === 'done') return { day: days[i], rec: s };
      }
      return null;
    },
    tasksFor: function (cfg, act, memberId, day) {
      return (cfg.tasks || []).filter(function (t) { return D.dueOn(t, memberId, day, act); });
    },
    points: function (act, memberId) { return (act && act.points && act.points[memberId]) || 0; },

    // mutations on an activity copy (used inside store.edit('activity', ...))
    addPoints: function (act, memberId, delta, reason) {
      act.points[memberId] = Math.max(0, (act.points[memberId] || 0) + delta);
      act.ledger.unshift({ at: Date.now(), member: memberId, delta: delta, reason: reason });
      if (act.ledger.length > 400) act.ledger.length = 400;
    },
    setStatus: function (act, day, taskId, memberId, rec) {
      act.done[day] = act.done[day] || {};
      act.done[day][taskId] = act.done[day][taskId] || {};
      if (rec) act.done[day][taskId][memberId] = rec; else delete act.done[day][taskId][memberId];
    },
    PARTS: [['morning', 'Morning', 5, 12], ['afternoon', 'Afternoon', 12, 17], ['evening', 'Evening', 17, 24], ['any', 'Any time', 0, 24]],
    partNow: function () {
      var h = new Date().getHours();
      return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    },
    // days in a row (ending today or yesterday) where every task due was done
    streak: function (cfg, act, memberId) {
      var n = 0, d = new Date();
      for (var i = 0; i < 60; i++) {
        var day = D.dayKey(d);
        var due = D.tasksFor(cfg, act, memberId, day);
        if (due.length) {
          var all = due.every(function (t) { var s = D.status(act, day, t.id, memberId); return s && s.state === 'done'; });
          if (all) n++;
          else if (i > 0) break;          // today may still be in progress
        }
        d.setDate(d.getDate() - 1);
      }
      return n;
    },
    progress: function (cfg, act, memberId, day) {
      var due = D.tasksFor(cfg, act, memberId, day || D.dayKey());
      var done = due.filter(function (t) { var s = D.status(act, day || D.dayKey(), t.id, memberId); return s && s.state === 'done'; }).length;
      return { done: done, total: due.length };
    },
    // keep 60 days of history
    prune: function (act) {
      var cut = new Date(); cut.setDate(cut.getDate() - 60);
      var k = D.dayKey(cut);
      Object.keys(act.done).forEach(function (d) { if (d < k) delete act.done[d]; });
    }
  };
})();

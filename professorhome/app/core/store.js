/* Shared app data, kept by the app's own server (professorhome/server) so every screen and phone
 * sees the same thing, live. Home Assistant is not involved.
 *   config:   people, tasks, rewards, pages, floors, calendars, settings   (admin pages)
 *   activity: points, task completions, points history, audit log         (tapping, all day)
 *   lists:    to-do and shopping lists
 *   events:   events on the frame's own calendar
 * Each save sends the revision it changed; if another screen saved first, the change is
 * re-applied on top of theirs, so two taps at once never undo each other. */
(function () {
  'use strict';
  var KINDS = ['config', 'activity', 'lists', 'events'];

  function Store(server) {
    this.server = server;
    this.revs = {};
    this._queue = {};
    this._listeners = [];
    this._pending = {};
    this._latest = {};
    var self = this;
    KINDS.forEach(function (k) { self[k] = null; self.revs[k] = 0; self._queue[k] = Promise.resolve(); });
  }
  PH.Store = Store;

  Store.prototype = {
    on: function (fn) { this._listeners.push(fn); },
    _emit: function (kind) { this._listeners.forEach(function (fn) { try { fn(kind); } catch (e) { console.error(e); } }); },

    // a document from the server (first load, or another screen saved)
    _take: function (key, doc) {
      if (KINDS.indexOf(key) < 0 || !doc || doc.rev <= this.revs[key]) return false;
      if (doc.by && doc.by === PH.clientId) return false;          // our own save coming back
      this._latest[key] = doc.value;
      this.revs[key] = doc.rev;
      var v = this._rebase(key, doc.value);
      var same = JSON.stringify(v) === JSON.stringify(this[key]);
      this[key] = v;
      return !same;
    },
    // our changes that are not saved yet, on top of the server's copy
    _rebase: function (key, base) {
      var pend = this._pending[key] || [];
      if (!pend.length || base == null) return base;
      var copy = JSON.parse(JSON.stringify(base));
      pend.forEach(function (c) { c(copy); });
      return copy;
    },

    load: function () {
      var self = this;
      return self.server.docs().then(function (docs) {
        KINDS.forEach(function (k) { if (docs[k]) self._take(k, docs[k]); });
        self.server.stream({
          doc: function (d) { if (self._take(d.key, d)) self._emit(d.key); },
          photos: function () { self._emit('photos'); },
          hello: function (d) { if (PH.App && PH.App.serverVersion) PH.App.serverVersion(d.version); },
          updating: function () { if (PH.toast) PH.toast('ProfessorHome is updating. The screen comes back by itself in a minute or two.'); },
          resync: function () {
            self.server.docs().then(function (all) { KINDS.forEach(function (k) { if (all[k] && self._take(k, all[k])) self._emit(k); }); });
          }
        });
      });
    },

    // change the data, save, and tell the app. log: { who: name, what: text } goes in the audit log.
    edit: function (kind, fn, log) {
      var self = this;
      var change = function (copy) {
        fn(copy);
        if (log && kind === 'activity') PH.data.addLog(copy, log);
      };
      var pending = self._pending[kind] = self._pending[kind] || [];
      pending.push(change);
      var copy = JSON.parse(JSON.stringify(self[kind]));
      change(copy);
      self[kind] = copy;
      self._emit(kind);
      var p = self._queue[kind] = self._queue[kind].catch(function () {}).then(function () {
        var tries = 0;
        function attempt() {
          var value = self[kind];
          var base = self.revs[kind];
          return self.server.put(kind, value, base, PH.clientId).then(function (r) {
            pending.splice(pending.indexOf(change), 1);
            if (r.rev >= self.revs[kind]) { self.revs[kind] = r.rev; self._latest[kind] = value; }
            else {
              // a newer save from another screen arrived meanwhile; it already holds this change
              self[kind] = self._rebase(kind, self._latest[kind]);
              self._emit(kind);
            }
          }, function (e) {
            if (e.status !== 409 || ++tries > 5) {
              pending.splice(pending.indexOf(change), 1);
              PH.toast('Could not save: ' + e.message); throw e;
            }
            // another screen saved first: redo the changes on top of theirs
            self.revs[kind] = e.body.rev;
            self._latest[kind] = e.body.value;
            self[kind] = self._rebase(kind, e.body.value);
            self._emit(kind);
            return attempt();
          });
        }
        return attempt();
      });
      if (log && kind !== 'activity') self.edit('activity', function () {}, log);
      return p;
    },
    log: function (who, what) { return this.edit('activity', function () {}, { who: who, what: what }); }
  };

  // ── helpers on the data ──────────────────────────────────────────────────
  var D = PH.data = {
    id: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
    dayKey: function (d) {
      d = d || new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    // PINs keep little hands out of the admin pages. They are not a security boundary:
    // anyone on the home network can reach the app. (crypto.subtle is unavailable on plain http, so this is a simple hash.)
    hashPin: function (pin) {
      var h = 2166136261, s = 'marauder:' + pin;   // salt kept from the first version so existing PINs still work
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16);
    },
    emptyLists: function () {
      return { lists: [
        { id: 'todo', name: 'To-do', icon: '\u2712', items: [] },
        { id: 'shopping', name: 'Shopping', icon: '\uD83D\uDED2', items: [] }
      ] };
    },
    list: function (lists, id) { return ((lists && lists.lists) || []).filter(function (l) { return l.id === id; })[0]; },
    emptyActivity: function () { return { points: {}, done: {}, ledger: [], requests: [], log: [] }; },
    addLog: function (act, e) {
      act.log = act.log || [];
      act.log.unshift({ at: Date.now(), who: e.who || 'Someone', what: e.what });
      if (act.log.length > 500) act.log.length = 500;
    },

    member: function (cfg, id) { return (cfg.members || []).filter(function (m) { return m.id === id; })[0]; },
    // parents run the house: every grown-up page, settings included ('admin' is the old name for a parent)
    canManage: function (m) { return !!m && (m.role === 'admin' || m.role === 'parent'); },
    // the built-in "Admin" (PIN 1234) a new house starts with: it steps aside once a parent has their own PIN
    starterAdmin: function (m) { return !!m && m.id === 'admin' && m.name === 'Admin' && !m.person; },
    hideStarter: function (cfg) {
      var D = this, ms = (cfg && cfg.members) || [];
      return ms.some(function (m) { return D.canManage(m) && m.pin && !D.starterAdmin(m); });
    },
    members: function (cfg) {
      var D = this, ms = (cfg && cfg.members) || [];
      return D.hideStarter(cfg) ? ms.filter(function (m) { return !D.starterAdmin(m); }) : ms;
    },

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
      act.points[memberId] = (act.points[memberId] || 0) + delta;     // can go below 0 (points taken for a task not done)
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

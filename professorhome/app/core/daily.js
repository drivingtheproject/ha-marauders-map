/* Daily-life helpers shared by modules and the map: bin days and who is home (with ETA).
 * Neither needs Home Assistant: bins work from the family's own schedule, presence simply shows
 * nothing without HA. */
(function () {
  'use strict';
  var D = PH.data;
  function midnight(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function parseDay(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }

  PH.bins = {
    // the next collection day of one bin (Date at midnight), from today on
    next: function (bin, ctx) {
      var today = midnight(new Date());
      // from Home Assistant (a waste collection sensor): a date, or a number of days
      if (bin.entity && ctx) {
        var st = ctx.state(bin.entity);
        if (st) {
          var v = st.state, a = st.attributes || {};
          var d = parseDay(v) || parseDay(a.next_date) || parseDay(a.date);
          if (d) return d;
          if (/^\d+$/.test(v)) { var n = new Date(today); n.setDate(n.getDate() + +v); return n; }
          if (a.days != null && /^\d+$/.test(String(a.days))) { var k = new Date(today); k.setDate(k.getDate() + +a.days); return k; }
        }
      }
      var start = parseDay(bin.start);
      var every = Math.max(1, +bin.every || 1) * 7;
      if (!start) {
        if (bin.weekday == null || bin.weekday === '') return null;
        var w = new Date(today); w.setDate(w.getDate() + ((+bin.weekday - w.getDay() + 7) % 7));
        return w;
      }
      var diff = Math.round((today - start) / 86400000);
      var add = diff <= 0 ? -diff : (every - diff % every) % every;
      var r = new Date(today); r.setDate(r.getDate() + add);
      return r;
    },
    // [{bin, date, days}] soonest first
    upcoming: function (ctx) {
      var list = ((ctx.store.config.settings || {}).bins) || [], today = midnight(new Date());
      return list.map(function (b) {
        var d = PH.bins.next(b, ctx);
        return d ? { bin: b, date: d, days: Math.round((midnight(d) - today) / 86400000) } : null;
      }).filter(Boolean).sort(function (a, b) { return a.date - b.date; });
    },
    // the bins to put out now: the evening before (from 4 pm), or the morning of (until 10 am)
    due: function (ctx) {
      var h = new Date().getHours();
      return PH.bins.upcoming(ctx).filter(function (u) { return (u.days === 1 && h >= 16) || (u.days === 0 && h < 10); });
    }
  };

  PH.presence = {
    // everyone linked to a Home Assistant person: home or not, the zone, and how long until home
    people: function (ctx) {
      return PH.family.members(ctx).filter(function (m) { return m.person; }).map(function (m) {
        var st = ctx.state(m.person), home = st && st.state === 'home';
        var where = !st ? '' : home ? 'Home' : st.state === 'not_home' ? 'Away' : st.state;
        var eta = null;
        if (!home && m.eta) {
          var e = ctx.state(m.eta);
          var n = e && parseFloat(e.state);
          if (e && isFinite(n)) {
            var u = String((e.attributes || {}).unit_of_measurement || 'min');
            eta = /^s/.test(u) ? Math.round(n / 60) : /^h/.test(u) ? Math.round(n * 60) : Math.round(n);
          }
        }
        return { member: m, known: !!st, home: home, where: where, eta: eta };
      });
    }
  };
})();

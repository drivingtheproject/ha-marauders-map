/* Daily-life helpers shared by modules and the map: bin days and who is home (with ETA).
 * Neither needs Home Assistant: bins work from the family's own schedule, presence simply shows
 * nothing without HA. */
(function () {
  'use strict';
  var D = PH.data;
  function midnight(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function parseDay(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }

  // ── the bin calendar: settings.binCal = { from: 'ics' | 'link' | 'google' | 'outlook', events (uploaded .ics, parsed),
  //    file, url (a council's .ics link, fetched by the app server), gid (Google / Outlook calendar id), name }.
  //    Each bin with from: 'cal' takes its days from the events whose title has one of its words (bin.match, or its name).
  var cal = { key: '', list: [], at: 0, loading: false, err: '', subs: [] };
  var HOURS = 3 * 3600000;
  function calCfg(ctx) { var c = ((ctx.store.config.settings || {}).binCal) || {}; return c.from ? c : null; }
  function calKey(c) { return c.from + '|' + (c.from === 'ics' ? (c.at || '') + ':' + (c.events || []).length : c.from === 'link' ? c.url : c.gid); }
  function calDone(list, err) {
    cal.loading = false; cal.at = Date.now(); cal.err = err || '';
    if (list) cal.list = list;
    cal.subs.slice().forEach(function (f) { try { f(); } catch (e) { /* a card that went away */ } });
  }
  function window2() { var from = midnight(new Date()); from.setDate(from.getDate() - 1); var to = new Date(from); to.setDate(to.getDate() + 400); return [from, to]; }
  // every collection in a bin calendar setting (saved or not yet): Promise -> [{ day: 'YYYY-MM-DD', title }]
  function calFetch(ctx, c, fresh) {
    var w = window2();
    if (c.from === 'ics') return Promise.resolve(PH.ics.expand(c.events || [], w[0], w[1]));
    if (c.from === 'link') {
      if (!c.url) return Promise.reject(new Error('Paste the calendar link first'));
      return ctx.server.api('GET', '/api/bins/ics' + (fresh ? '?fresh=1' : '')).then(function (r) { return PH.ics.expand(PH.ics.parse(r.text), w[0], w[1]); });
    }
    if (c.from === 'google' || c.from === 'outlook') {
      if (!c.gid) return Promise.reject(new Error('Pick the calendar first'));
      var to = new Date(w[0]); to.setDate(to.getDate() + 120);
      return ctx.server[c.from]('events', c.gid, w[0], to).then(function (evs) {
        return (evs || []).map(function (e) {
          var s = e.start || '', d = /^\d{4}-\d\d-\d\d$/.test(s) ? s : s ? D.dayKey(new Date(s)) : '';
          return { day: d, title: e.summary || '' };
        }).filter(function (e) { return e.day; }).sort(function (x, y) { return x.day < y.day ? -1 : x.day > y.day ? 1 : 0; });
      });
    }
    return Promise.resolve([]);
  }
  // fetch (or re-read) the calendar when it changed or is more than 3 hours old; cards redraw when it arrives
  function calLoad(ctx, force) {
    var c = calCfg(ctx);
    if (!c) { cal.key = ''; cal.list = []; return; }
    var k = calKey(c);
    if (!force && cal.key === k && (cal.loading || Date.now() - cal.at < HOURS)) return;
    if (cal.key !== k) cal.list = [];
    cal.key = k; cal.loading = true;
    calFetch(ctx, c, force).then(function (list) { if (cal.key === k) calDone(list); },
      function (e) { if (cal.key === k) calDone(null, (e && e.message) || 'Could not read the calendar'); });
  }
  function words(bin) {
    return String(bin.match || bin.name || '').split(',').map(function (w) { return w.trim().toLowerCase(); }).filter(Boolean);
  }
  function matches(bin, title) {
    var t = String(title || '').toLowerCase();
    return words(bin).some(function (w) { return t.indexOf(w) >= 0; });
  }

  // a short bin name, icon and colour from a calendar title, e.g. "Restmüll 2-/4-Radbehälter 14-täglich" -> Restmüll ⚫
  var KINDS = [
    [/rest|black|general|refuse|residual|landfill|grey|gray/i, '⚫', '#3a3a3a'],
    [/bio|food|brown|organic|compost/i, '🍂', '#7a4b26'],
    [/grünschnitt|garden|green ?waste|yard/i, '🌿', '#3f8f2f'],
    [/glas/i, '🍾', '#2a7f8f'],
    [/gelb|yellow|plastic|packag|verpack/i, '🟡', '#d9b400'],
    [/grüne tonne|papier|paper|card|blue|blau|recycl/i, '♻️', '#2f6bb0'],
    [/sperr|bulky|holz|wood/i, '🛋', '#8a6d3b'],
    [/textil|cloth|schuh|shoe/i, '👕', '#9b59b6'],
    [/schadstoff|hazard|elektro|electr/i, '⚠️', '#c0392b']
  ];
  function suggest(title) {
    var name = String(title || '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+\d.*$/, '').replace(/\s+(plus|und|and|\+|&)$/i, '').trim() || String(title || '').trim();
    var k = KINDS.filter(function (x) { return x[0].test(title); })[0];
    return { name: name, match: name, icon: k ? k[1] : '🗑', color: k ? k[2] : '#2f6b2a', from: 'cal' };
  }

  PH.bins = {
    suggest: suggest,
    // the bin calendar right now: { list [{day, title}], loading, err, at } (loads it if needed)
    calendar: function (ctx) { calLoad(ctx); return cal; },
    reload: function (ctx) { calLoad(ctx, true); },
    fetchCalendar: calFetch,
    onCalendar: function (f) { cal.subs.push(f); return function () { var i = cal.subs.indexOf(f); if (i >= 0) cal.subs.splice(i, 1); }; },
    matches: matches,
    // the next collection day of one bin (Date at midnight), from today on
    next: function (bin, ctx) {
      var today = midnight(new Date());
      if (bin.from === 'cal') {
        if (!ctx) return null;
        calLoad(ctx);
        var tk = D.dayKey(today), hit = cal.list.filter(function (e) { return e.day >= tk && matches(bin, e.title); })[0];
        return hit ? parseDay(hit.day) : null;
      }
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

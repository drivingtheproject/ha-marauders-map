/* Calendar: upcoming events from HA calendar entities.
 * Config: { title: 'Calendar', entities: ['calendar.family'] (default: every calendar.*),
 *           days: 7, max: 10, colors: { 'calendar.family': '#7a1f1f' } } */
(function () {
  'use strict';
  var U = MM.util;
  var PALETTE = ['#7a1f1f', '#1f4a7a', '#2f6b2a', '#7a5a1f', '#5a1f7a'];

  function toDate(x) {
    if (!x) return null;
    if (x.dateTime) return new Date(x.dateTime);
    var p = (x.date || x).split('-');            // all-day: local midnight
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  MM.register('calendar', {
    create: function (el, cfg, ctx) {
      var days = cfg.days || 7, max = cfg.max || 10;
      el.appendChild(U.el('h2', 'mm-title', cfg.title || 'Calendar'));
      var list = U.el('div', 'mm-cal-list mm-scroll');
      el.appendChild(list);
      var timer = null, loading = false;

      function entities() {
        if (cfg.entities && cfg.entities.length) return cfg.entities;
        return Object.keys(ctx.states).filter(function (id) { return id.indexOf('calendar.') === 0; }).sort();
      }
      function color(id, i) { return (cfg.colors && cfg.colors[id]) || PALETTE[i % PALETTE.length]; }

      function load() {
        if (loading) return;
        var ids = entities();
        if (!ids.length) { list.innerHTML = '<p class="mm-muted">No calendars in Home Assistant yet.</p>'; return; }
        loading = true;
        var start = new Date(); start.setHours(0, 0, 0, 0);
        var end = new Date(start); end.setDate(end.getDate() + days);
        var q = '?start=' + encodeURIComponent(start.toISOString()) + '&end=' + encodeURIComponent(end.toISOString());
        Promise.all(ids.map(function (id, i) {
          return ctx.conn.fetchJSON('/api/calendars/' + id + q).then(function (evs) {
            return evs.map(function (e) {
              return { cal: id, color: color(id, i), title: e.summary, start: toDate(e.start), end: toDate(e.end),
                       allDay: !(e.start && e.start.dateTime), where: e.location };
            });
          }).catch(function (e) { console.warn(id, e); return []; });
        })).then(function (lists) {
          loading = false;
          var now = new Date();
          var evs = [].concat.apply([], lists).filter(function (e) { return e.end > now; })
            .sort(function (a, b) { return a.start - b.start || (b.allDay - a.allDay); }).slice(0, max);
          render(evs);
        });
      }

      function render(evs) {
        list.textContent = '';
        if (!evs.length) { list.appendChild(U.el('p', 'mm-muted', 'Nothing planned. Mischief managed.')); return; }
        var lastDay = null, today = new Date();
        evs.forEach(function (e) {
          var day = e.start < today ? today : e.start;
          var key = day.toDateString();
          if (key !== lastDay) { list.appendChild(U.el('div', 'mm-cal-day', U.dayLabel(day, ctx.locale))); lastDay = key; }
          var row = U.el('div', 'mm-cal-ev');
          row.style.borderLeftColor = e.color;
          row.appendChild(U.el('span', 'mm-cal-time', e.allDay ? 'All day' : U.time(e.start, ctx.locale, ctx.hour12)));
          var body = U.el('span', 'mm-cal-what', e.title || '(no title)');
          if (e.where) body.appendChild(U.el('small', null, e.where));
          row.appendChild(body);
          list.appendChild(row);
        });
      }

      // refresh every 15 min, after midnight, and when a calendar entity flips
      timer = setInterval(load, 15 * 60000);
      var lastDate = new Date().getDate();
      setInterval(function () { if (new Date().getDate() !== lastDate) { lastDate = new Date().getDate(); load(); } }, 60000);
      var started = false;
      return {
        update: function (ch) {
          if (!started && Object.keys(ctx.states).length) { started = true; load(); return; }
          if (ch.some(function (id) { return id.indexOf('calendar.') === 0; })) load();
        }
      };
    }
  });
})();

/* Bin day: the next collections, soonest first. The evening before (from 4 pm) and that morning, the bins
 * to put out light up here and on the Marauder's Map. Bins are set in 🔑 → Bins: a weekday and every how
 * many weeks, a bin calendar (an uploaded .ics, a council's .ics link, or a Google / Outlook calendar), or a
 * Home Assistant waste-collection sensor. Options: title, max (how many to show, 4). */
(function () {
  'use strict';
  var U = PH.util;
  function when(u, ctx) {
    if (u.days === 0) return 'Today';
    if (u.days === 1) return 'Tomorrow';
    if (u.days < 7) return u.date.toLocaleDateString(ctx.locale, { weekday: 'long' });
    return u.date.toLocaleDateString(ctx.locale, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  PH.binWhen = when;
  PH.register('bins', {
    label: 'Bin day',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'max', label: 'How many to show', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-bins');
      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || '🗑 Bin day'));
        var due = PH.bins.due(ctx), up = PH.bins.upcoming(ctx).slice(0, +cfg.max || 4);
        if (due.length) {
          var b = U.el('div', 'bn-due');
          b.appendChild(U.el('span', 'bn-due-icon', due.map(function (u) { return u.bin.icon || '🗑'; }).join('')));
          b.appendChild(U.el('b', null, due.map(function (u) { return u.bin.name; }).join(' + ') + (due[0].days === 1 ? ' out tonight!' : ' today!')));
          // someone put them out: say who, so nobody goes out again
          var out = ((ctx.store.activity || {}).binsOut) || {};
          if (out.day === PH.data.dayKey(due[0].date)) { b.classList.add('done'); b.appendChild(U.el('small', 'bn-out', '✅ Out' + (out.by ? ' · ' + out.by : ''))); }
          else if (PH.popups) {
            var go = U.el('button', 'ph-btn small', '✅ They’re out');
            go.onclick = function () { var me = ctx.me; PH.popups.binsOut(ctx, due, me ? (me.nick || me.name) : 'Someone'); };
            b.appendChild(go);
          }
          el.appendChild(b);
        }
        var bc = PH.bins.calendar(ctx);
        if (!up.length && bc.loading) { el.appendChild(U.el('p', 'ph-muted', 'Reading the bin calendar…')); return; }
        if (!up.length) {
          var p = U.el('p', 'ph-muted', bc.err ? 'Bin calendar: ' + bc.err + '. ' : 'No bins yet. ');
          var a = U.el('button', 'ph-link', 'Add them in 🔑 → Bins');
          a.onclick = function () { PH.App.openAdmin('bins'); };
          p.appendChild(a); el.appendChild(p); return;
        }
        var list = U.el('div', 'bn-list');
        up.forEach(function (u) {
          var r = U.el('div', 'bn-row' + (u.days <= 1 ? ' soon' : ''));
          var dot = U.el('span', 'bn-icon', u.bin.icon || '🗑');
          if (u.bin.color) dot.style.background = u.bin.color;
          r.appendChild(dot);
          r.appendChild(U.el('span', 'bn-name', u.bin.name));
          r.appendChild(U.el('span', 'bn-when', when(u, ctx)));
          list.appendChild(r);
        });
        el.appendChild(list);
      }
      draw();
      ctx.every(draw, 5 * 60000);
      var off = ctx.onData(function (k) { if (k === 'config' || k === 'activity') draw(); });
      var offCal = PH.bins.onCalendar(draw);                    // the bin calendar arrived or changed
      return { destroy: function () { off(); offCal(); }, update: function () { draw(); } };
    }
  });
})();

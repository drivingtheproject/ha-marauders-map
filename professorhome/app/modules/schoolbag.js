/* School bag: what each kid packs for the school day (PE kit on Tuesday, library book on Friday …).
 * In the afternoon and evening it shows tomorrow's bag, so it can be packed the night before.
 * settings.bag { memberId: { every: [items], '1': [items], ... '5': [items] } }   (🔑 → 🎒 School bag; keys are weekdays, 0 = Sunday)
 * activity.bag { dayKey: { memberId: [packed items] } }
 * Options: title, after (hour from which tomorrow shows, 15), points (for a fully packed bag, 0). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;

  function itemsFor(st, id, d) {
    var b = ((st.bag || {})[id]) || {};
    if (d.getDay() === 0 || d.getDay() === 6) { if (!(b[d.getDay()] || []).length) return []; }
    return (b.every || []).concat(b[d.getDay()] || []);
  }
  PH.bagItems = itemsFor;

  PH.register('schoolbag', {
    label: 'School bag',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'after', label: 'Show tomorrow’s bag from (hour, 0-23)', type: 'number' },
      { key: 'points', label: 'Points for a packed bag (0 = none)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-schoolbag');
      function draw() {
        el.textContent = '';
        var now = new Date(), after = cfg.after == null || cfg.after === '' ? 15 : +cfg.after;
        var d = new Date(now); if (now.getHours() >= after) d.setDate(d.getDate() + 1);
        // skip the weekend when nothing is packed for it
        var st = ctx.store.config.settings || {}, kids = F.members(ctx, 'kids');
        for (var i = 0; i < 3 && !kids.some(function (m) { return itemsFor(st, m.id, d).length; }); i++) d.setDate(d.getDate() + 1);
        var dk = D.dayKey(d);
        el.appendChild(U.el('h2', 'ph-title', (cfg.title || '🎒 School bag') + ' · ' + U.dayLabel(d, ctx.locale)));
        var box = U.el('div', 'sb-kids ph-scroll'), any = false;
        kids.forEach(function (m) {
          var items = itemsFor(st, m.id, d);
          if (!items.length) return;
          any = true;
          var packed = ((ctx.store.activity.bag || {})[dk] || {})[m.id] || [];
          var all = items.every(function (x) { return packed.indexOf(x) >= 0; });
          var card = U.el('div', 'sb-kid' + (all ? ' packed' : ''));
          var head = U.el('div', 'sb-head');
          head.appendChild(F.avatar(ctx, m, 30)); head.appendChild(U.el('b', null, m.nick || m.name));
          head.appendChild(U.el('span', 'sb-count', all ? '✅ Packed!' : packed.filter(function (x) { return items.indexOf(x) >= 0; }).length + ' / ' + items.length));
          card.appendChild(head);
          items.forEach(function (it) {
            var on = packed.indexOf(it) >= 0;
            var b = U.el('button', 'sb-item' + (on ? ' on' : ''));
            b.appendChild(U.el('span', 'sb-box', on ? '✓' : ''));
            b.appendChild(U.el('span', null, it));
            b.onclick = function () { toggle(m, dk, it, items); };
            card.appendChild(b);
          });
          box.appendChild(card);
        });
        if (!any) box.appendChild(U.el('p', 'ph-muted', kids.length ? 'Nothing to pack. Add each kid’s bag in 🔑 → 🎒 School bag.' : 'Add kids in 🔑 → People.'));
        el.appendChild(box);
      }
      function toggle(m, dk, it, items) {
        var me = ctx.me;
        if (me && me.role === 'kid' && me.id !== m.id) { ctx.toast('That’s ' + (m.nick || m.name) + '’s bag'); return; }
        var pts = +cfg.points || 0, full = false;
        ctx.store.edit('activity', function (a) {
          var bag = a.bag = a.bag || {};
          Object.keys(bag).sort().slice(0, -7).forEach(function (k) { delete bag[k]; });
          bag[dk] = bag[dk] || {};
          var p = bag[dk][m.id] = bag[dk][m.id] || [];
          var was = items.every(function (x) { return p.indexOf(x) >= 0; });
          var i = p.indexOf(it);
          if (i >= 0) p.splice(i, 1); else p.push(it);
          var now = items.every(function (x) { return p.indexOf(x) >= 0; });
          if (pts && now && !was) { D.addPoints(a, m.id, pts, '🎒 Bag packed'); full = true; }
          if (pts && was && !now) D.addPoints(a, m.id, -pts, 'Undo: 🎒 Bag packed');
          if (now && !was) full = true;
        }, { who: (me || m).name, what: 'packed ' + m.name + '’s bag: ' + it }).then(function () { if (full) { F.burst(el); ctx.toast('🎒 ' + (m.nick || m.name) + '’s bag is packed!'); } });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      ctx.every(draw, 10 * 60000);
      return { destroy: off };
    }
  });
})();

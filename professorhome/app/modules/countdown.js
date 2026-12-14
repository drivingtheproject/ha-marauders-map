/* Birthdays and countdowns: "12 days to holiday ✈", "Riri turns 9 in 3 days 🎂". Birthdays come from
 * People (🔑 → People → Birthday); other countdowns are added right here and kept in the lists document
 * (lists.countdowns). Options: title, max (how many, 6), days (only within this many days, 365). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  function midnight(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function parse(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function nextOf(date, yearly) {
    var today = midnight(new Date());
    if (!yearly) return date;
    var n = new Date(today.getFullYear(), date.getMonth(), date.getDate());
    if (n < today) n.setFullYear(n.getFullYear() + 1);
    return n;
  }
  PH.countdowns = function (ctx) {
    var today = midnight(new Date()), out = [];
    F.members(ctx).forEach(function (m) {
      var b = parse(m.birthday);
      if (!b) return;
      var n = nextOf(b, true);
      out.push({ id: 'bday:' + m.id, icon: '🎂', name: (m.nick || m.name) + (n.getFullYear() - b.getFullYear() > 0 ? ' turns ' + (n.getFullYear() - b.getFullYear()) : '’s birthday'), date: n, member: m });
    });
    (((ctx.store.lists || {}).countdowns) || []).forEach(function (c) {
      var d = parse(c.date);
      if (!d) return;
      var n = nextOf(d, c.yearly);
      if (n < today) return;
      out.push({ id: c.id, icon: c.icon || '⏳', name: c.name, date: n, own: c });
    });
    out.forEach(function (x) { x.days = Math.round((midnight(x.date) - today) / 86400000); });
    return out.sort(function (a, b) { return a.days - b.days; });
  };

  PH.register('countdown', {
    label: 'Birthdays & countdowns',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'max', label: 'How many to show', type: 'number' },
      { key: 'days', label: 'Only the next … days', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-countdown');
      function draw() {
        el.textContent = '';
        var head = U.el('div', 'cd-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || '⏳ Coming soon'));
        var add = U.el('button', 'ph-btn small ghost', '＋');
        add.title = 'Add a countdown';
        add.onclick = function () { form(); };
        head.appendChild(add);
        el.appendChild(head);
        var list = PH.countdowns(ctx).filter(function (x) { return x.days <= (+cfg.days || 365); }).slice(0, +cfg.max || 6);
        if (!list.length) { el.appendChild(U.el('p', 'ph-muted', 'Add birthdays in 🔑 → People, or a countdown with ＋.')); return; }
        var box = U.el('div', 'cd-list ph-scroll');
        list.forEach(function (x, i) {
          var r = U.el('div', 'cd-row' + (x.days === 0 ? ' today' : '') + (i === 0 ? ' first' : ''));
          r.appendChild(x.member ? F.avatar(ctx, x.member, 40) : U.el('span', 'cd-icon', x.icon));
          var t = U.el('div', 'cd-text');
          t.appendChild(U.el('b', null, x.name + (x.member ? ' ' + x.icon : '')));
          t.appendChild(U.el('small', null, x.date.toLocaleDateString(ctx.locale, { weekday: 'short', day: 'numeric', month: 'short' })));
          r.appendChild(t);
          var n = U.el('div', 'cd-days');
          if (x.days === 0) n.appendChild(U.el('b', null, '🎉 Today!'));
          else { n.appendChild(U.el('b', null, x.days)); n.appendChild(U.el('small', null, x.days === 1 ? 'sleep' : 'sleeps')); }
          r.appendChild(n);
          if (x.own) r.onclick = function () {
            ctx.ask(x.icon + ' ' + x.name, '', [{ label: '✕ Remove it', value: 'rm' }, { label: 'Keep', value: null, cls: 'ghost' }]).then(function (v) {
              if (v) ctx.store.edit('lists', function (l) { l.countdowns = (l.countdowns || []).filter(function (c) { return c.id !== x.own.id; }); });
            });
          };
          box.appendChild(r);
        });
        el.appendChild(box);
      }
      function form() {
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment rm-form');
        box.appendChild(U.el('h2', null, 'Count down to…'));
        function fld(label, el2) { var l = U.el('label', 'rm-field'); l.appendChild(U.el('span', null, label)); l.appendChild(el2); box.appendChild(l); return el2; }
        var name = fld('What', U.el('input')); name.placeholder = 'e.g. Holiday in Spain';
        var icon = fld('Picture (an emoji)', U.el('input')); icon.value = '✈️';
        var date = fld('Day', U.el('input')); date.type = 'date';
        var yl = U.el('label', 'rm-field'), yearly = U.el('input'); yearly.type = 'checkbox';
        yl.appendChild(yearly); yl.appendChild(U.el('span', null, ' Every year (an anniversary)')); box.appendChild(yl);
        var r = U.el('div', 'ph-modal-buttons'), go = U.el('button', 'ph-btn', 'Add'), no = U.el('button', 'ph-btn ghost', 'Cancel');
        r.appendChild(go); r.appendChild(no); box.appendChild(r);
        back.appendChild(box); document.body.appendChild(back);
        no.onclick = function () { back.remove(); };
        go.onclick = function () {
          if (!name.value.trim() || !date.value) { ctx.toast('What, and which day?'); return; }
          var c = { id: D.id(), name: name.value.trim(), icon: icon.value.trim() || '⏳', date: date.value, yearly: yearly.checked || undefined };
          ctx.store.edit('lists', function (l) { l.countdowns = (l.countdowns || []).concat([c]); }, { who: ctx.me ? ctx.me.name : 'Someone', what: 'added a countdown: ' + c.name });
          back.remove();
        };
        setTimeout(function () { name.focus(); }, 50);
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'lists' || k === 'config') draw(); });
      ctx.every(draw, 30 * 60000);
      return { destroy: off };
    }
  });
})();

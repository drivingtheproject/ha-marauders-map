/* Savings goals: each kid picks something to save for and watches a jar fill up, from their pocket money
 * (activity.money, the Pocket money card) or their points. When the jar is full a grown-up hands it over:
 * the price comes off, and it goes on the shelf of things they saved for.
 * activity.goals { memberId: { name, icon, cost, kind: 'money' | 'points', at } }, activity.goalsDone [{ member, name, icon, cost, kind, at }]
 * Options: title, currency (empty = the home’s, settings.currency), kind (what new goals save: 'money' | 'points' | 'ask'). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;

  // a glass jar, filled to `p` (0..1)
  function jar(p, icon) {
    var h = 92, top = 18, fill = Math.max(0, Math.min(1, p)), y = top + (h - top) * (1 - fill);
    var w = U.el('div', 'gl-jar' + (fill >= 1 ? ' full' : ''));
    w.innerHTML = '<svg viewBox="0 0 80 100" aria-hidden="true">' +
      '<defs><clipPath id="gj' + (jar.n = (jar.n || 0) + 1) + '"><path d="M14 22 Q10 26 10 34 V88 Q10 96 18 96 H62 Q70 96 70 88 V34 Q70 26 66 22 Z"/></clipPath></defs>' +
      '<rect x="0" y="' + y + '" width="80" height="100" class="gl-fill" clip-path="url(#gj' + jar.n + ')"/>' +
      '<path d="M14 22 Q10 26 10 34 V88 Q10 96 18 96 H62 Q70 96 70 88 V34 Q70 26 66 22 Z" class="gl-glass"/>' +
      '<rect x="16" y="8" width="48" height="14" rx="4" class="gl-lid"/></svg>';
    w.appendChild(U.el('span', 'gl-icon', icon || '🎯'));
    return w;
  }
  PH.goalJar = jar;

  PH.register('goals', {
    label: 'Savings goals',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'currency', label: 'Money sign (empty = the home’s money, set in 🔑 → Home)', type: 'text' },
      { key: 'kind', label: 'Kids save', type: 'select', choices: [['ask', 'Money or points (they choose)'], ['money', 'Pocket money'], ['points', 'Points']] }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-goals');
      var cur = (cfg.currency || '').trim();
      function money(n) { return PH.App.money(n, cur); }
      function have(m, g) { return g.kind === 'points' ? Math.max(0, D.points(ctx.store.activity, m.id)) : ((ctx.store.activity.money || {})[m.id] || 0); }
      function amount(g, n) { return g.kind === 'points' ? PH.App.pointIcon() + ' ' + n : money(n); }
      function mayEdit(m) { var me = ctx.me; return !me || me.id === m.id || D.canManage(me); }

      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || '🫙 Saving up for'));
        var kids = F.members(ctx, 'kids');
        var box = U.el('div', 'gl-kids ph-scroll');
        if (!kids.length) box.appendChild(U.el('p', 'ph-muted', 'Add kids in 🔑 → People.'));
        var goals = ctx.store.activity.goals || {};
        kids.forEach(function (m) {
          var g = goals[m.id], card = U.el('div', 'gl-kid');
          var head = U.el('div', 'gl-head');
          head.appendChild(F.avatar(ctx, m, 34)); head.appendChild(U.el('b', null, m.nick || m.name));
          card.appendChild(head);
          if (!g) {
            card.appendChild(jar(0, '❔'));
            var set = U.el('button', 'ph-btn small', '＋ Pick a goal');
            set.onclick = function () { pick(m); };
            card.appendChild(set);
          } else {
            var h = have(m, g), p = g.cost ? h / g.cost : 0;
            card.appendChild(jar(p, g.icon));
            card.appendChild(U.el('div', 'gl-name', g.name));
            card.appendChild(U.el('div', 'gl-amt', amount(g, Math.min(h, g.cost)) + ' of ' + amount(g, g.cost)));
            var bar = U.el('div', 'gl-bar'), fill = U.el('i'); fill.style.width = Math.min(100, Math.round(p * 100)) + '%'; bar.appendChild(fill);
            card.appendChild(bar);
            card.appendChild(U.el('small', 'ph-muted', p >= 1 ? '🎉 Full! A grown-up can hand it over.' : amount(g, Math.round((g.cost - h) * 100) / 100) + ' to go'));
            var bs = U.el('div', 'gl-btns');
            if (p >= 1) { var got = U.el('button', 'ph-btn small', '🎁 Got it!'); got.onclick = function () { reach(m, g); }; bs.appendChild(got); }
            var ch = U.el('button', 'ph-btn small ghost', 'Change'); ch.onclick = function () { pick(m, g); }; bs.appendChild(ch);
            card.appendChild(bs);
          }
          box.appendChild(card);
        });
        var done = (ctx.store.activity.goalsDone || []).slice(0, 6);
        if (done.length) {
          var shelf = U.el('div', 'gl-shelf');
          shelf.appendChild(U.el('small', 'ph-muted', 'Saved for: '));
          done.forEach(function (d) { var m = D.member(ctx.store.config, d.member) || { name: '?' }; shelf.appendChild(U.el('span', 'gl-won', (d.icon || '🎯') + ' ' + d.name + ' · ' + (m.nick || m.name))); });
          box.appendChild(shelf);
        }
        el.appendChild(box);
      }

      function pick(m, old) {
        if (!mayEdit(m)) { ctx.toast('Only ' + (m.nick || m.name) + ' or a grown-up can change this goal'); return; }
        var form = U.el('div', 'rm-form');
        var name = U.el('input'); name.placeholder = 'What are you saving for?'; name.value = old ? old.name : '';
        var icon = U.el('input'); icon.placeholder = 'Emoji, e.g. 🛹'; icon.value = old ? old.icon || '' : ''; icon.className = 'gl-iconin';
        var cost = U.el('input'); cost.type = 'number'; cost.min = '1'; cost.step = 'any'; cost.placeholder = 'How much?'; cost.value = old ? old.cost : '';
        var kind = U.el('select');
        [['money', 'Pocket money (' + money(1).replace(/[\d.,\s]/g, '') + ')'], ['points', 'Points (' + PH.App.pointIcon() + ')']].forEach(function (c) { var o = U.el('option', null, c[1]); o.value = c[0]; kind.appendChild(o); });
        kind.value = old ? old.kind : cfg.kind === 'points' ? 'points' : 'money';
        if (cfg.kind === 'money' || cfg.kind === 'points') kind.disabled = true;
        [name, icon, cost, kind].forEach(function (x) { form.appendChild(x); });
        var btns = [{ label: 'Save', value: 'save' }];
        if (old) btns.push({ label: 'Remove goal', value: 'del', cls: 'ghost danger' });
        ctx.ask((m.nick || m.name) + ' is saving for…', form, btns).then(function (v) {
          if (v === 'del') return ctx.store.edit('activity', function (a) { if (a.goals) delete a.goals[m.id]; }, { who: (ctx.me || m).name, what: 'removed ' + m.name + '’s savings goal' });
          if (v !== 'save') return;
          var n = name.value.trim(), c = Math.round((+cost.value || 0) * 100) / 100;
          if (!n || !(c > 0)) { ctx.toast('A name and how much, please'); return; }
          var g = { name: n, icon: Array.from(icon.value.trim()).slice(0, 3).join('') || '🎯', cost: c, kind: kind.value, at: Date.now() };
          return ctx.store.edit('activity', function (a) { a.goals = a.goals || {}; a.goals[m.id] = g; },
            { who: (ctx.me || m).name, what: m.name + ' is saving for ' + g.icon + ' ' + n + ' (' + amount(g, c) + ')' });
        });
      }

      function reach(m, g) {
        F.grownUp(ctx, 'Hand over ' + (m.nick || m.name) + '’s ' + g.name + '?').then(function (by) {
          if (!by) return;
          return ctx.store.edit('activity', function (a) {
            if (g.kind === 'points') D.addPoints(a, m.id, -g.cost, '🫙 Saved up for ' + g.name);
            else {
              a.money = a.money || {}; a.moneyLog = a.moneyLog || [];
              a.money[m.id] = Math.round(((a.money[m.id] || 0) - g.cost) * 100) / 100;
              a.moneyLog.unshift({ member: m.id, delta: -g.cost, why: 'saved up for ' + g.name, by: by.name, at: Date.now() });
            }
            a.goalsDone = [{ member: m.id, name: g.name, icon: g.icon, cost: g.cost, kind: g.kind, at: Date.now() }].concat(a.goalsDone || []).slice(0, 50);
            if (a.goals) delete a.goals[m.id];
          }, { who: by.name, what: 'gave ' + m.name + ' ' + g.icon + ' ' + g.name + ' (saved up ' + amount(g, g.cost) + ')' }).then(function () {
            F.burst && F.burst(el); ctx.toast('🎉 ' + (m.nick || m.name) + ' saved up for ' + g.name + '!');
          });
        });
      }

      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      return { destroy: off };
    }
  });
})();

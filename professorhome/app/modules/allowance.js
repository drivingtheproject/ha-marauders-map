/* Pocket money: points turn into money. A grown-up swaps a kid's points for money at the family's rate
 * (e.g. 10 points = 1), then pays out cash when they hand it over. Each kid shows points, money saved, and
 * a short history. Kept in the activity document (activity.money, activity.moneyLog).
 * Options: title, rate (points for one unit of money, 10), currency (empty = the home’s, settings.currency), step (smallest swap in points, 10). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;

  PH.register('allowance', {
    label: 'Pocket money',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'rate', label: 'Points for 1 unit of money', type: 'number' },
      { key: 'currency', label: 'Money sign (empty = the home’s money, set in 🔑 → Home)', type: 'text' },
      { key: 'step', label: 'Swap points in steps of', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-allowance');
      var rate = +cfg.rate > 0 ? +cfg.rate : 10, cur = (cfg.currency || '').trim(), step = +cfg.step > 0 ? +cfg.step : rate;
      function money(n) { return PH.App.money(n, cur); }
      function balance(id) { return ((ctx.store.activity.money || {})[id]) || 0; }
      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || '💰 Pocket money'));
        el.appendChild(U.el('p', 'ph-muted al-rate', rate + ' ' + PH.App.pointIcon() + ' = ' + money(1)));
        var kids = F.members(ctx, 'kids');
        if (!kids.length) kids = F.members(ctx);
        var box = U.el('div', 'al-kids ph-scroll');
        kids.forEach(function (m) {
          var r = U.el('div', 'al-kid');
          r.appendChild(F.avatar(ctx, m, 44));
          var t = U.el('div', 'al-text');
          t.appendChild(U.el('b', null, m.nick || m.name));
          t.appendChild(U.el('div', 'al-bal', money(balance(m.id))));
          var canSwap = Math.floor(Math.max(0, m.points) / step) * step;
          t.appendChild(U.el('small', 'ph-muted', PH.App.pointIcon() + ' ' + m.points + (canSwap ? ' · can swap ' + canSwap + ' for ' + money(canSwap / rate) : '')));
          r.appendChild(t);
          var bs = U.el('div', 'al-btns');
          var sw = U.el('button', 'ph-btn small', '⇄ Swap');
          sw.disabled = !canSwap;
          sw.onclick = function () { swap(m, canSwap); };
          var pay = U.el('button', 'ph-btn small ghost', '💵 Pay out');
          pay.disabled = !(balance(m.id) > 0);
          pay.onclick = function () { payOut(m); };
          bs.appendChild(sw); bs.appendChild(pay);
          r.appendChild(bs);
          box.appendChild(r);
        });
        var log = (ctx.store.activity.moneyLog || []).slice(0, 5);
        if (log.length) {
          var h = U.el('div', 'al-log');
          log.forEach(function (l) {
            var m = D.member(ctx.store.config, l.member) || { name: '?' };
            h.appendChild(U.el('div', null, m.name + ': ' + (l.delta > 0 ? '+' : '−') + money(Math.abs(l.delta)) + ' · ' + l.why));
          });
          box.appendChild(h);
        }
        el.appendChild(box);
      }
      function edit(m, delta, pts, why, g) {
        return ctx.store.edit('activity', function (a) {
          a.money = a.money || {}; a.moneyLog = a.moneyLog || [];
          a.money[m.id] = Math.round(((a.money[m.id] || 0) + delta) * 100) / 100;
          if (pts) D.addPoints(a, m.id, -pts, '💰 Swapped for ' + money(delta));
          a.moneyLog.unshift({ member: m.id, delta: delta, why: why, by: g.name, at: Date.now() });
          a.moneyLog = a.moneyLog.slice(0, 100);
        }, { who: g.name, what: why + ' for ' + m.name + ' (' + (delta > 0 ? '+' : '−') + money(Math.abs(delta)) + ')' });
      }
      function swap(m, max) {
        F.grownUp(ctx, 'Swap ' + (m.nick || m.name) + '’s points for money').then(function (g) {
          if (!g) return;
          var opts = [];
          for (var p = step; p <= max && opts.length < 6; p += step) opts.push(p);
          if (opts[opts.length - 1] !== max) opts.push(max);
          ctx.ask('How many points?', (m.nick || m.name) + ' has ' + m.points + '.', opts.map(function (p) { return { label: p + ' → ' + money(p / rate), value: p }; })).then(function (p) {
            if (p) edit(m, p / rate, p, 'swapped ' + p + ' points', g);
          });
        });
      }
      function payOut(m) {
        F.grownUp(ctx, 'Pay out ' + (m.nick || m.name) + '’s money').then(function (g) {
          if (!g) return;
          var b = balance(m.id);
          ctx.ask('Pay out', (m.nick || m.name) + ' has ' + money(b) + ' saved.', [{ label: 'All of it (' + money(b) + ')', value: b }, { label: 'Half (' + money(b / 2) + ')', value: b / 2 }, { label: 'Cancel', value: null, cls: 'ghost' }]).then(function (v) {
            if (v) edit(m, -v, 0, 'paid out', g);
          });
        });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'config') draw(); });
      return { destroy: off };
    }
  });
})();

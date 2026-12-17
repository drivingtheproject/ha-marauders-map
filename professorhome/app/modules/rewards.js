/* Rewards shop: spend points. A kid picks a reward, then a grown-up OKs it with their PIN,
 * now or later from the requests at the top. Rewards are edited in the admin pages.
 * Each one fires a "professorhome_reward" event in HA. Options: title. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  PH.register('rewards', {
    label: 'Rewards shop',
    options: [{ key: 'title', label: 'Title', type: 'text' }],
    create: function (el, cfg, ctx) {
      function draw() {
        el.textContent = '';
        el.appendChild(U.el('h2', 'ph-title', cfg.title || 'Rewards'));
        var act = ctx.store.activity, conf = ctx.store.config;
        var ms = F.members(ctx);
        var byId = {}; ms.forEach(function (m) { byId[m.id] = m; });
        var reqs = (act.requests || []).filter(function (r) { return byId[r.member]; });
        if (reqs.length) {
          var q = U.el('div', 'ph-requests');
          reqs.forEach(function (r) {
            var m = byId[r.member];
            var row = U.el('button', 'ph-request');
            row.appendChild(F.avatar(ctx, m, 36));
            row.appendChild(U.el('span', null, m.name + ' wants ' + r.name));
            row.appendChild(U.el('span', 'ph-reward-cost', PH.App.pointIcon() + ' ' + r.cost));
            row.onclick = function () { decide(m, r); };
            q.appendChild(row);
          });
          el.appendChild(q);
        }
        var list = U.el('div', 'ph-rewards ph-scroll');
        var best = Math.max.apply(null, ms.map(function (m) { return m.points; }).concat(0));
        (conf.rewards || []).forEach(function (r) {
          var row = U.el('button', 'ph-reward' + (r.cost > best ? ' locked' : ''));
          row.appendChild(U.el('span', 'ph-reward-icon', U.icon(r.icon, '🎁')));
          row.appendChild(U.el('span', 'ph-reward-name', r.name));
          row.appendChild(U.el('span', 'ph-reward-cost', PH.App.pointIcon() + ' ' + r.cost));
          row.onclick = function () { pick(r); };
          list.appendChild(row);
        });
        if (!(conf.rewards || []).length) list.appendChild(U.el('p', 'ph-muted', 'No rewards yet. Add some in the admin pages.'));
        el.appendChild(list);
      }

      function decide(m, r) {
        F.grownUp(ctx, 'OK ' + r.name + ' for ' + m.name + '?').then(function (g) {
          if (!g) return;
          ctx.ask(r.name + ' for ' + m.name, 'Costs ' + r.cost + ' points. ' + m.name + ' has ' + m.points + '.',
            [{ label: 'Yes, enjoy!', value: 'yes' }, { label: 'Not now', value: 'no', cls: 'ghost' }]).then(function (v) {
            var reward = (ctx.store.config.rewards || []).filter(function (x) { return x.id === r.reward; })[0] || { id: r.reward, name: r.name, cost: r.cost };
            if (v === 'yes') F.redeem(ctx, m, reward, g);
            if (v === 'no') ctx.store.edit('activity', function (a) { a.requests = a.requests.filter(function (x) { return x.id !== r.id; }); });
          });
        });
      }

      function pick(r) {
        var who = F.members(ctx, 'kids');
        if (!who.length) who = F.members(ctx);
        var can = who.filter(function (m) { return m.points >= r.cost; });
        if (!can.length) { ctx.toast('Nobody has ' + r.cost + ' points yet. Keep going!'); return; }
        ctx.ask((r.icon || '') + ' ' + r.name, 'Costs ' + r.cost + ' points. Who is it for?',
          can.map(function (m) { return { label: m.name + ' (' + PH.App.pointIcon() + ' ' + m.points + ')', value: m }; })).then(function (m) {
          if (!m) return;
          ctx.ask(r.name + ' for ' + m.name, 'A grown-up needs to say yes.', [
            { label: 'A grown-up is here', value: 'now' }, { label: 'Ask later', value: 'later', cls: 'ghost' }
          ]).then(function (v) {
            if (v === 'later') F.request(ctx, m, r);
            if (v === 'now') F.grownUp(ctx, 'OK ' + r.name + '?').then(function (g) { if (g) F.redeem(ctx, m, r, g); });
          });
        });
      }

      draw();
      ctx.onData(draw);
      return {};
    }
  });
})();

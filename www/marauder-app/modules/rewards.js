/* Rewards: spend points on treats. Points are taken from the member's input_number,
 * and HA gets a "marauder_reward" event you can use in automations (e.g. a phone alert).
 * Config: { title: 'Rewards', rewards: [{ name: 'Ice cream', cost: 20, icon: '🍦' }, ...] } */
(function () {
  'use strict';
  var U = MM.util;
  var DEFAULTS = [
    { name: '30 minutes of screen time', cost: 10, icon: '🎮' },
    { name: 'Pick the dessert', cost: 15, icon: '🍨' },
    { name: 'Stay up 30 minutes later', cost: 25, icon: '🌙' },
    { name: 'Choose the family film', cost: 30, icon: '🎬' },
    { name: 'A new book', cost: 60, icon: '📚' },
    { name: 'Day out of your choice', cost: 150, icon: '🎡' }
  ];

  MM.register('rewards', {
    create: function (el, cfg, ctx) {
      el.appendChild(U.el('h2', 'mm-title', cfg.title || 'Rewards'));
      var list = U.el('div', 'mm-rewards mm-scroll');
      el.appendChild(list);
      var rewards = cfg.rewards || DEFAULTS;
      var watched = {};

      function render() {
        list.textContent = '';
        var ms = ctx.members();
        watched = {};
        ms.forEach(function (m) { watched[m.points] = 1; });
        var best = Math.max.apply(null, ms.map(function (m) { return MM.points.get(ctx, m) || 0; }).concat(0));
        rewards.forEach(function (r) {
          var row = U.el('div', 'mm-reward' + (r.cost > best ? ' locked' : ''));
          row.appendChild(U.el('span', 'mm-reward-icon', r.icon || '✨'));
          row.appendChild(U.el('span', 'mm-reward-name', r.name));
          row.appendChild(U.el('span', 'mm-reward-cost', '⭐ ' + r.cost));
          row.onclick = function () { redeem(r); };
          list.appendChild(row);
        });
      }

      function redeem(r) {
        var ms = ctx.members().filter(function (m) { return (MM.points.get(ctx, m) || 0) >= r.cost; });
        if (!ms.length) { ctx.toast('Nobody has ' + r.cost + ' points yet. Keep going!'); return; }
        ctx.ask(r.icon + ' ' + r.name, 'Costs ' + r.cost + ' points. Who is spending them?',
          ms.map(function (m) { return { label: m.name + ' (⭐ ' + MM.points.get(ctx, m) + ')', value: m }; })
        ).then(function (m) {
          if (!m) return;
          MM.points.add(ctx, m, -r.cost).then(function () {
            ctx.toast(m.name + ' redeemed: ' + r.name + '!');
            ctx.conn.send({ type: 'fire_event', event_type: 'marauder_reward', event_data: { member: m.name, reward: r.name, cost: r.cost } }).catch(function () {});
          });
        });
      }

      render();
      return { update: function (ch) { if (ch.some(function (id) { return watched[id] || id.indexOf('person.') === 0; })) render(); } };
    }
  });
})();

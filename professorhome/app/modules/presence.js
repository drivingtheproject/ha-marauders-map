/* Who's home: everyone's face, home or where they are (from their Home Assistant person), and how long
 * until they're home when they have a travel-time sensor (set in 🔑 → People). Without Home Assistant it
 * says so and stays out of the way. Options: title, compact (one row of faces). */
(function () {
  'use strict';
  var U = PH.util, F = PH.family;
  PH.register('presence', {
    label: 'Who’s home',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'compact', label: 'One small row of faces', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-presence');
      if (cfg.compact) el.classList.add('compact');
      function draw() {
        el.textContent = '';
        if (!cfg.compact) el.appendChild(U.el('h2', 'ph-title', cfg.title || '🏠 Who’s home'));
        var ps = PH.presence.people(ctx);
        if (!ps.length) { el.appendChild(U.el('p', 'ph-muted', 'Link people to Home Assistant in 🔑 → People to see who is home.')); return; }
        var row = U.el('div', 'pr-row');
        ps.forEach(function (p) {
          var c = U.el('div', 'pr-person' + (p.home ? ' home' : ' away'));
          c.appendChild(F.avatar(ctx, p.member, cfg.compact ? 48 : 64));
          c.appendChild(U.el('b', null, p.member.nick || p.member.name));
          c.appendChild(U.el('span', 'pr-where', p.known ? (p.home ? '🏠 Home' : '📍 ' + p.where) : '…'));
          if (p.eta != null) c.appendChild(U.el('span', 'pr-eta', p.eta <= 1 ? 'Nearly home!' : 'Home in ' + p.eta + ' min'));
          row.appendChild(c);
        });
        el.appendChild(row);
      }
      draw();
      return {
        update: function (changed) {
          var ids = [];
          F.members(ctx).forEach(function (m) { if (m.person) ids.push(m.person); if (m.eta) ids.push(m.eta); });
          if (!changed || changed.some(function (id) { return ids.indexOf(id) >= 0; })) draw();
        }
      };
    }
  });
})();

/* Clock: time, date, and the next sunrise or sunset from sun.sun.
 * Config: { seconds: false } */
(function () {
  'use strict';
  var U = MM.util;
  MM.register('clock', {
    label: 'Clock',
    options: [{ key: 'seconds', label: 'Show seconds', type: 'bool' }],
    create: function (el, cfg, ctx) {
      var t = U.el('div', 'mm-clock-time'), d = U.el('div', 'mm-clock-date'), s = U.el('div', 'mm-clock-sun mm-muted');
      el.appendChild(t); el.appendChild(d); el.appendChild(s);
      function tick() {
        var now = new Date();
        t.textContent = now.toLocaleTimeString(ctx.locale, { hour: 'numeric', minute: '2-digit', second: cfg.seconds ? '2-digit' : undefined, hour12: ctx.hour12 });
        d.textContent = now.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' });
        sun();
      }
      function sun() {
        var st = ctx.state('sun.sun');
        if (!st) { s.textContent = ''; return; }
        var up = st.state === 'above_horizon';
        var next = new Date(up ? st.attributes.next_setting : st.attributes.next_rising);
        s.textContent = isNaN(next) ? '' : (up ? '☼ Sunset ' : '☾ Sunrise ') + U.time(next, ctx.locale, ctx.hour12);
      }
      tick();
      ctx.every(tick, cfg.seconds ? 1000 : 10000);
      return { update: function (ch) { if (ch.indexOf('sun.sun') >= 0) sun(); } };
    }
  });
})();

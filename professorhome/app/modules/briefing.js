/* Morning briefing card: today's weather, calendar, kids' tasks, bins and messages in one place, with a button
 * to read it out loud and one to open it full screen. The automatic morning pop-up is core/briefing.js
 * (🔑 → ✨ Wall features). Options: title. */
(function () {
  'use strict';
  var U = PH.util;
  PH.register('briefing', {
    label: 'Morning briefing',
    options: [{ key: 'title', label: 'Title (empty = Good morning…)', type: 'text' }],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-briefcard');
      var bar = U.el('div', 'bf-bar');
      var read = U.el('button', 'ph-btn small', '🔊 Read it to me'), big = U.el('button', 'ph-btn small ghost', '⛶ Full screen');
      bar.appendChild(read); bar.appendChild(big);
      var body = U.el('div', 'bf-body ph-scroll');
      if (cfg.title) el.appendChild(U.el('h2', 'ph-title', cfg.title));
      el.appendChild(body); el.appendChild(bar);
      var data = null, busy = false;
      function load() {
        if (busy) return;
        busy = true;
        PH.briefing.gather(ctx).then(function (g) { busy = false; data = g; PH.briefing.render(ctx, body, g, false); }, function () { busy = false; });
      }
      read.onclick = function () { if (data && PH.assistant) PH.assistant.read(PH.briefing.speech(ctx, data)); };
      big.onclick = function () { PH.briefing.open({ speak: false }); };
      load();
      ctx.every(load, 10 * 60000);
      var off = ctx.onData(function (k) { if (k === 'activity' || k === 'lists' || k === 'events') { clearTimeout(off.t); off.t = setTimeout(load, 1500); } });
      return { destroy: function () { off(); if (PH.assistant && PH.assistant.hush) PH.assistant.hush(); }, onShow: function (entered) { if (entered) load(); } };
    }
  });
})();

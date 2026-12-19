/* Hello card: the smallest module package. Copy the folder, change the id in module.json, and build from here.
 * PH.register(type, { label, options, create(el, cfg, ctx) }) — see docs/modules.md → Writing a module package. */
(function () {
  'use strict';
  PH.register('hello-card', {
    label: 'Hello card',
    options: [{ key: 'greeting', label: 'Greeting', type: 'text' }],
    create: function (el, cfg, ctx) {
      var h = ctx.util.el('div', 'hello-card');
      function draw() {
        var me = ctx.me;
        h.textContent = (cfg.greeting || 'Hello') + ', ' + (me ? me.name : 'everyone') + '! 👋';
      }
      el.appendChild(h);
      draw();
      ctx.every(draw, 30000);
      return { update: function () {} };      // called with the Home Assistant entities that changed
    }
  });
})();

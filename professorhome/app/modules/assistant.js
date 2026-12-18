/* Assistant card: a big talk button for the voice assistant (core/assistant.js), what it is doing, and its last answer.
 * The assistant itself also has a small button in the corner of every screen; this card is for a page of its own.
 * Options: title, noTips (hide the example questions). */
(function () {
  'use strict';
  var U = PH.util;
  var TIPS = ['“Turn on the kitchen light”', '“Is the front door open?”', '“What’s the temperature in the living room?”',
    '“Add milk to the shopping list”', '“Show the calendar”', '“How far away is the moon?”'];
  PH.register('assistant', {
    label: 'Voice assistant',
    options: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'noTips', label: 'Hide the example questions', type: 'bool' }],
    create: function (el, cfg) {
      var A = PH.assistant;
      el.classList.add('ast-card');
      var title = U.el('h2', 'ph-title');
      var big = U.el('button', 'ast-big', '🎙');
      var state = U.el('div', 'ast-state');
      var last = U.el('p', 'ast-last');
      el.appendChild(title); el.appendChild(big); el.appendChild(state); el.appendChild(last);
      if (!cfg.noTips) el.appendChild(U.el('p', 'ast-tips', 'Try: ' + TIPS.join(' · ')));
      var WORDS = { idle: 'Tap to talk', ready: 'Listening for the wake word, or tap to talk', hearing: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…', off: '' };
      function show() {
        var on = A && A.enabled();
        title.textContent = cfg.title || '🎙 ' + (A ? A.name() : 'Assistant');
        big.disabled = !on;
        big.className = 'ast-big ' + (A ? A.state : '');
        state.textContent = !on ? 'The assistant is off. A grown-up can turn it on in 🔑 → 🎙 Assistant.'
          : !A.allowed() ? 'Not for this profile.'
          : (A.state === 'ready' && A.wakeWord ? 'Say “' + A.wakeWord + '”, or tap to talk' : WORDS[A.state] || '');
        last.textContent = A && A.last && A.last.kind !== 'me' ? A.last.text : '';
      }
      big.onclick = function () { if (A && A.allowed()) A.tap(); };
      var off = A ? A.on(show) : function () {};
      show();
      var t = setInterval(show, 3000);
      return { destroy: function () { off(); clearInterval(t); } };
    }
  });
})();

/* A big celebration over the whole screen: confetti (Bluey) or golden sparks (Marauder), a big title and a little
 * fanfare. PH.celebrate('You win!', 'Noughts & crosses', '🏆'). Tap to close; it goes by itself after a few seconds.
 * Light on the frame's small processor: one canvas at half resolution, ~210 pieces, stops when it closes. */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var open = null;

  function fanfare() {
    var a = PH.sound && PH.sound.ac();
    if (!a) return;
    var now = a.currentTime, out = PH.sound.out();
    [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.38], [784, 0.56], [1047, 0.68]].forEach(function (n, i) {
      var o = a.createOscillator(), g = a.createGain(), len = i === 5 ? 0.7 : 0.22;
      o.type = 'triangle'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, now + n[1]); g.gain.linearRampToValueAtTime(0.28, now + n[1] + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + n[1] + len);
      o.connect(g); g.connect(out); o.start(now + n[1]); o.stop(now + n[1] + len + 0.05);
    });
  }

  PH.celebrate = function (title, sub, icon) {
    if (open) open.close();
    var bluey = document.documentElement.dataset.theme === 'bluey';
    var back = U.el('div', 'ph-party' + (bluey ? ' bluey' : ''));
    var cv = U.el('canvas', 'ph-party-cv');
    var card = U.el('div', 'ph-party-card');
    card.appendChild(U.el('div', 'ph-party-icon', icon || (bluey ? '🎉' : '🏆')));
    card.appendChild(U.el('div', 'ph-party-title', title || 'You did it!'));
    if (sub) card.appendChild(U.el('div', 'ph-party-sub', sub));
    back.appendChild(cv); back.appendChild(card);
    document.body.appendChild(back);

    var R = 0.5, W = cv.width = Math.round(innerWidth * R), H = cv.height = Math.round(innerHeight * R), g = cv.getContext('2d');
    var cols = bluey ? ['#41a7de', '#f6c344', '#f07c52', '#8bd36a', '#e66fb2', '#ffffff'] : ['#f2c94c', '#ffe9a8', '#d4a017', '#b8862b', '#fff6d5', '#8b1e1e'];
    var bits = [], k = R * 2;
    function burst(x, y, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 6) * k;
        bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4 * k, r: (2 + Math.random() * 4) * k,
          c: cols[i % cols.length], s: Math.random() * 6, spin: (Math.random() - 0.5) * 0.4, life: 1 });
      }
    }
    open = { back: back, close: close };
    burst(W * 0.5, H * 0.45, 70);
    var t0 = Date.now(), raf = 0, more = [[350, 0.2, 0.35], [700, 0.8, 0.35], [1100, 0.35, 0.25], [1500, 0.65, 0.25]];
    (function frame() {
      var t = Date.now() - t0;
      while (more.length && t > more[0][0]) { var m = more.shift(); burst(W * m[1], H * m[2], 35); }
      g.clearRect(0, 0, W, H);
      for (var i = bits.length - 1; i >= 0; i--) {
        var b = bits[i];
        b.vy += 0.12 * k; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.s += b.spin;
        if (t > 2600) b.life -= 0.02;
        if (b.y > H + 20 || b.life <= 0) { bits.splice(i, 1); continue; }
        g.globalAlpha = Math.max(0, b.life);
        g.fillStyle = b.c;
        if (bluey) { g.save(); g.translate(b.x, b.y); g.rotate(b.s); g.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); g.restore(); }
        else { g.beginPath(); g.arc(b.x, b.y, b.r * (0.6 + 0.4 * Math.abs(Math.sin(b.s))), 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
      if (open && open.back === back && (bits.length || more.length)) raf = requestAnimationFrame(frame);
    })();
    try { fanfare(); } catch (e) { /* no sound, still a party */ }
    var timer = setTimeout(close, 4500);
    function close() {
      clearTimeout(timer); cancelAnimationFrame(raf);
      back.classList.add('out');
      setTimeout(function () { back.remove(); }, 350);
      if (open && open.back === back) open = null;
    }
    back.addEventListener('click', close);
    return open;
  };
})();

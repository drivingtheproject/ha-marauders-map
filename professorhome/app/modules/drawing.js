/* Drawing pad: draw with a finger, pick an ink, undo, and keep a drawing in the photo album
 * (it then turns up in the slideshow too). Works without Home Assistant.
 * Options: title, background ('parchment' | 'white' | 'chalk'). */
(function () {
  'use strict';
  var U = PH.util;
  var INKS = ['#2a1709', '#8d2a24', '#d0582a', '#e0b23a', '#2f6b2a', '#1f6b6b', '#1f4a7a', '#5a2a7a', '#c2557f', '#ffffff'];
  var SIZES = [4, 9, 18, 34];
  var BACKS = { parchment: '#f3e6c4', white: '#ffffff', chalk: '#24322b' };

  PH.register('drawing', {
    label: 'Drawing pad',
    options: [
      { key: 'title', label: 'Title (empty = none)', type: 'text' },
      { key: 'background', label: 'Paper', type: 'select', choices: [['parchment', 'Parchment'], ['white', 'White'], ['chalk', 'Chalkboard']] }
    ],
    create: function (el, cfg, ctx) {
      var back = BACKS[cfg.background] || BACKS.parchment;
      var ink = cfg.background === 'chalk' ? '#ffffff' : INKS[0], size = SIZES[1], erase = false;
      var strokes = [], cur = null, saved = true;
      if (cfg.title) el.appendChild(U.el('h2', 'ph-title', cfg.title));

      var bar = U.el('div', 'draw-bar');
      var wrap = U.el('div', 'draw-wrap');
      wrap.style.background = back;
      var cv = U.el('canvas', 'draw-canvas');
      wrap.appendChild(cv);
      el.appendChild(bar); el.appendChild(wrap);
      var g = cv.getContext('2d');

      // ── toolbar ──
      var inkBtns = [], sizeBtns = [];
      INKS.forEach(function (c) {
        var b = U.el('button', 'draw-ink'); b.style.background = c; b.title = c;
        b.onclick = function () { ink = c; erase = false; paintBar(); };
        inkBtns.push([b, c]); bar.appendChild(b);
      });
      bar.appendChild(U.el('span', 'draw-gap'));
      SIZES.forEach(function (s) {
        var b = U.el('button', 'draw-size'); var dot = U.el('i'); dot.style.width = dot.style.height = Math.min(26, s) + 'px';
        b.appendChild(dot);
        b.onclick = function () { size = s; paintBar(); };
        sizeBtns.push([b, s]); bar.appendChild(b);
      });
      var rub = U.el('button', 'draw-tool', '🧽'); rub.title = 'Rubber';
      rub.onclick = function () { erase = !erase; paintBar(); };
      bar.appendChild(rub);
      bar.appendChild(U.el('span', 'draw-gap'));
      var undo = U.el('button', 'draw-tool', '↶'); undo.title = 'Undo';
      undo.onclick = function () { strokes.pop(); redraw(); };
      var clear = U.el('button', 'draw-tool', '🗑'); clear.title = 'Start again';
      clear.onclick = function () {
        if (!strokes.length) return;
        (saved ? Promise.resolve(true) : ctx.ask('Start again?', 'This drawing is not kept yet.', [{ label: 'Start again', value: true, cls: 'danger' }]))
          .then(function (ok) { if (ok) { strokes = []; saved = true; redraw(); } });
      };
      var keep = U.el('button', 'ph-btn small draw-keep', 'Keep it');
      keep.onclick = save;
      bar.appendChild(undo); bar.appendChild(clear); bar.appendChild(keep);
      function paintBar() {
        inkBtns.forEach(function (x) { x[0].classList.toggle('on', !erase && x[1] === ink); });
        sizeBtns.forEach(function (x) { x[0].classList.toggle('on', x[1] === size); });
        rub.classList.toggle('on', erase);
        wrap.classList.toggle('erasing', erase);
      }
      paintBar();

      // ── canvas: strokes are kept as points from 0 to 1, so a resize redraws them sharply ──
      var W = 0, H = 0, R = 1;
      function fit() {
        var r = wrap.getBoundingClientRect();
        if (!r.width || !r.height) return;
        R = window.devicePixelRatio || 1;
        W = r.width; H = r.height;
        cv.width = Math.round(W * R); cv.height = Math.round(H * R);
        cv.style.width = W + 'px'; cv.style.height = H + 'px';
        redraw();
      }
      function line(s, from) {
        var p = s.pts, k = Math.min(W, H) / 700;            // brush grows with the pad
        g.save();
        g.scale(R, R);
        g.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
        g.strokeStyle = s.color; g.fillStyle = s.color;
        g.lineWidth = s.size * k; g.lineCap = g.lineJoin = 'round';
        if (p.length === 1) { g.beginPath(); g.arc(p[0][0] * W, p[0][1] * H, s.size * k / 2, 0, 7); g.fill(); g.restore(); return; }
        g.beginPath();
        var i = Math.max(1, from || 1);
        g.moveTo(p[i - 1][0] * W, p[i - 1][1] * H);
        for (; i < p.length; i++) {
          var mx = (p[i - 1][0] + p[i][0]) / 2 * W, my = (p[i - 1][1] + p[i][1]) / 2 * H;
          g.quadraticCurveTo(p[i - 1][0] * W, p[i - 1][1] * H, mx, my);
        }
        g.lineTo(p[p.length - 1][0] * W, p[p.length - 1][1] * H);
        g.stroke();
        g.restore();
      }
      function redraw() {
        g.clearRect(0, 0, cv.width, cv.height);
        strokes.forEach(function (s) { line(s); });
        undo.disabled = clear.disabled = !strokes.length;
        keep.disabled = !strokes.length || saved;
      }
      function at(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }

      cv.addEventListener('pointerdown', function (e) {
        if (cur) return;
        cv.setPointerCapture(e.pointerId);
        cur = { color: ink, size: size * (erase ? 2.5 : 1), erase: erase, pts: [at(e)], id: e.pointerId };
        strokes.push(cur); saved = false;
        line(cur);
        e.preventDefault();
      });
      cv.addEventListener('pointermove', function (e) {
        if (!cur || e.pointerId !== cur.id) return;
        var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        var n = cur.pts.length;
        evs.forEach(function (x) { cur.pts.push(at(x)); });
        line(cur, Math.max(1, n - 1));
      });
      function end(e) {
        if (!cur || e.pointerId !== cur.id) return;
        cur = null;
        if (strokes.length > 400) strokes.shift();
        redraw();
      }
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);

      // ── keep it: a PNG in the photo album, under the artist's name ──
      function save() {
        var people = PH.family.members(ctx);
        var choices = people.map(function (m) { return { label: (m.emoji ? m.emoji + ' ' : '') + m.name, value: m }; });
        choices.push({ label: 'Just keep it', value: 'anon', cls: 'ghost' });
        var me = ctx.me;
        (me && me.role === 'kid' ? Promise.resolve(me) : ctx.ask('Who drew it?', null, choices)).then(function (who) {
          if (!who) return;
          var out = document.createElement('canvas');
          out.width = cv.width; out.height = cv.height;
          var o = out.getContext('2d');
          o.fillStyle = back; o.fillRect(0, 0, out.width, out.height);
          o.drawImage(cv, 0, 0);
          var name = who === 'anon' ? 'Drawing' : who.name;
          out.toBlob(function (blob) {
            keep.disabled = true;
            ctx.server.uploadPhoto(blob, 'Drawing by ' + name + ' ' + PH.data.dayKey() + '.png').then(function () {
              saved = true; redraw();
              ctx.toast('Kept in the photo album');
              ctx.store.log(name, 'drew a picture');
            }, function (err) { keep.disabled = false; ctx.toast('Could not keep it: ' + err.message); });
          }, 'image/png');
        });
      }

      var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(wrap); else window.addEventListener('resize', fit);
      setTimeout(fit, 0);
      return {
        onShow: fit,
        destroy: function () { if (ro) ro.disconnect(); else window.removeEventListener('resize', fit); }
      };
    }
  });
})();

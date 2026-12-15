/* Drawing pad: draw with a finger, pick an ink, undo, and keep a drawing in the photo album
 * (it then turns up in the slideshow too). Works without Home Assistant.
 * Small on the page it is a post-it note showing the drawing: tap it to open the big pad with every tool.
 * Big on the page (its own page, a wide area) it is the full pad straight away.
 * The drawing stays on this screen (localStorage) until someone starts again, so the post-it keeps showing it.
 * Options: title, background ('postit' | 'parchment' | 'white' | 'chalk'), mode ('auto' | 'postit' | 'pad'). */
(function () {
  'use strict';
  var U = PH.util;
  var INKS = ['#2a1709', '#8d2a24', '#d0582a', '#e0b23a', '#2f6b2a', '#1f6b6b', '#1f4a7a', '#5a2a7a', '#c2557f', '#ffffff'];
  var SIZES = [4, 9, 18, 34];
  var BACKS = { postit: '#fff1a1', parchment: '#f3e6c4', white: '#ffffff', chalk: '#24322b' };
  var ASPECT = 4 / 3;                      // every view of the drawing has the same shape, so nothing stretches
  var KEY = 'ph.draw';
  var BIG = [620, 420];                    // at least this big: the full pad, smaller: the post-it

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { strokes: [], saved: true }; } catch (e) { return { strokes: [], saved: true }; } }
  function store(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* full: keep it in memory */ }
    window.dispatchEvent(new CustomEvent('ph-draw'));
  }

  function artist(ctx, id) {
    var m = id && PH.family.members(ctx).filter(function (x) { return x.id === id; })[0];
    return m ? (m.nick || m.name) : '';
  }

  // one stroke onto a canvas: points run from 0 to 1, the brush grows with the pad
  function stroke(g, s, W, H, R, from) {
    var p = s.pts, k = W / 900;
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
  // size a canvas to the biggest 4:3 box that fits its holder (never spills out)
  function fitCanvas(holder, cv) {
    var r = holder.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    var w = Math.min(r.width, r.height * ASPECT), h = w / ASPECT;
    var R = window.devicePixelRatio || 1;
    cv.width = Math.round(w * R); cv.height = Math.round(h * R);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    return { W: w, H: h, R: R };
  }

  // the full pad, with every tool, inside host; onDone shows a Done button (the big pop-up)
  function pad(host, ctx, back, onDone) {
    var d = load(), ink = back === BACKS.chalk ? '#ffffff' : INKS[0], size = SIZES[1], erase = false, cur = null, dim = null;
    var bar = U.el('div', 'draw-bar');
    var wrap = U.el('div', 'draw-wrap');
    var paper = U.el('div', 'draw-paper'); paper.style.background = back;
    var cv = U.el('canvas', 'draw-canvas');
    paper.appendChild(cv); wrap.appendChild(paper);
    host.appendChild(bar); host.appendChild(wrap);
    // low-latency canvas: the pen draws straight to the screen without waiting for the page (Chrome 75+, ignored elsewhere)
    var g = cv.getContext('2d', { desynchronized: true }) || cv.getContext('2d');

    var inkBtns = [], sizeBtns = [];
    var inks = U.el('div', 'draw-group');
    INKS.forEach(function (c) {
      var b = U.el('button', 'draw-ink'); b.style.background = c; b.title = c; b.type = 'button';
      b.onclick = function () { ink = c; erase = false; paintBar(); };
      inkBtns.push([b, c]); inks.appendChild(b);
    });
    var sizes = U.el('div', 'draw-group');
    SIZES.forEach(function (s) {
      var b = U.el('button', 'draw-size'); b.type = 'button';
      var dot = U.el('i'); dot.style.width = dot.style.height = Math.min(26, s) + 'px';
      b.appendChild(dot);
      b.onclick = function () { size = s; paintBar(); };
      sizeBtns.push([b, s]); sizes.appendChild(b);
    });
    var rub = U.el('button', 'draw-tool', '🧽'); rub.title = 'Rubber'; rub.type = 'button';
    rub.onclick = function () { erase = !erase; paintBar(); };
    sizes.appendChild(rub);
    // who is drawing: the person using this screen, unless someone picks another name
    var who = U.el('select', 'draw-artist'); who.title = 'Who is drawing';
    function fillWho() {
      who.textContent = '';
      var o0 = U.el('option', null, '✏️ Who is drawing?'); o0.value = ''; who.appendChild(o0);
      PH.family.members(ctx).forEach(function (m) {
        var o = U.el('option', null, '✏️ by ' + (m.emoji ? m.emoji + ' ' : '') + (m.nick || m.name)); o.value = m.id; who.appendChild(o);
      });
      if (!d.by && ctx.me) d.by = ctx.me.id;
      who.value = d.by || '';
    }
    who.onchange = function () { d.by = who.value || null; d.saved = d.saved && !d.strokes.length; store(d); };
    fillWho();
    var tools = U.el('div', 'draw-group draw-end');
    tools.appendChild(who);
    var undo = U.el('button', 'draw-tool', '↶'); undo.title = 'Undo'; undo.type = 'button';
    undo.onclick = function () { d.strokes.pop(); d.saved = false; changed(); };
    var clear = U.el('button', 'draw-tool', '🗑'); clear.title = 'Start again'; clear.type = 'button';
    clear.onclick = function () {
      if (!d.strokes.length) return;
      (d.saved ? Promise.resolve(true) : ctx.ask('Start again?', 'This drawing is not kept yet.', [{ label: 'Start again', value: true, cls: 'danger' }]))
        .then(function (ok) { if (ok) { d.strokes = []; d.saved = true; d.by = ctx.me ? ctx.me.id : null; fillWho(); changed(); } });
    };
    var keep = U.el('button', 'ph-btn small draw-keep', 'Keep it');
    keep.onclick = save;
    tools.appendChild(undo); tools.appendChild(clear); tools.appendChild(keep);
    if (onDone) { var done = U.el('button', 'ph-btn small ghost draw-done', 'Done'); done.onclick = onDone; tools.appendChild(done); }
    bar.appendChild(inks); bar.appendChild(sizes); bar.appendChild(tools);

    function paintBar() {
      inkBtns.forEach(function (x) { x[0].classList.toggle('on', !erase && x[1] === ink); });
      sizeBtns.forEach(function (x) { x[0].classList.toggle('on', x[1] === size); });
      rub.classList.toggle('on', erase);
      wrap.classList.toggle('erasing', erase);
    }
    paintBar();

    function fit() {
      // the paper is the biggest 4:3 box inside the space left under the toolbar
      var r = wrap.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var w = Math.min(r.width, r.height * ASPECT), h = w / ASPECT;
      paper.style.width = w + 'px'; paper.style.height = h + 'px';
      dim = fitCanvas(paper, cv);
      redraw();
    }
    function redraw() {
      if (!dim) return;
      g.clearRect(0, 0, cv.width, cv.height);
      d.strokes.forEach(function (s) { stroke(g, s, dim.W, dim.H, dim.R); });
      undo.disabled = clear.disabled = !d.strokes.length;
      keep.disabled = !d.strokes.length || d.saved;
    }
    function changed() { store(d); redraw(); }
    var box = null, raf = 0, drawnTo = 1;   // the paper's place while a stroke is drawn, the frame that paints it
    function at(e) { var r = box || cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1e4) / 1e4, Math.round((e.clientY - r.top) / r.height * 1e4) / 1e4]; }
    // paint what the pen added since the last screen frame: once a frame, however many touch events came in
    function flush() {
      raf = 0;
      if (!cur || !dim || cur.pts.length <= drawnTo) return;
      stroke(g, cur, dim.W, dim.H, dim.R, Math.max(1, drawnTo - 1));
      drawnTo = cur.pts.length;
    }
    function inking(on) { document.documentElement.classList.toggle('ph-inking', on); }

    cv.addEventListener('pointerdown', function (e) {
      if (cur || !dim) return;
      cv.setPointerCapture(e.pointerId);
      box = cv.getBoundingClientRect();
      inking(true);
      if (!d.strokes.length && !d.by && ctx.me) { d.by = ctx.me.id; who.value = d.by; }
      cur = { color: ink, size: size * (erase ? 2.5 : 1), erase: erase, pts: [at(e)], id: e.pointerId };
      d.strokes.push(cur); d.saved = false;
      stroke(g, cur, dim.W, dim.H, dim.R);
      drawnTo = 1;
      e.preventDefault();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!cur || e.pointerId !== cur.id) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      evs.forEach(function (x) { cur.pts.push(at(x)); });
      if (!raf) raf = requestAnimationFrame(flush);
    });
    function end(e) {
      if (!cur || e.pointerId !== cur.id) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      flush();
      box = null; inking(false);
      delete cur.id;
      cur = null;
      if (d.strokes.length > 400) d.strokes.shift();
      changed();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    // keep it: a PNG in the photo album, under the artist's name
    function save() {
      var people = PH.family.members(ctx);
      var choices = people.map(function (m) { return { label: (m.emoji ? m.emoji + ' ' : '') + m.name, value: m }; });
      choices.push({ label: 'Just keep it', value: 'anon', cls: 'ghost' });
      var picked = d.by && people.filter(function (m) { return m.id === d.by; })[0];
      (picked ? Promise.resolve(picked) : ctx.ask('Who drew it?', null, choices)).then(function (who) {
        if (!who) return;
        if (who !== 'anon' && who.id !== d.by) { d.by = who.id; store(d); }
        var out = document.createElement('canvas');
        out.width = 1600; out.height = 1200;
        var o = out.getContext('2d');
        o.fillStyle = back; o.fillRect(0, 0, out.width, out.height);
        var layer = document.createElement('canvas'); layer.width = out.width; layer.height = out.height;
        var lg = layer.getContext('2d');
        d.strokes.forEach(function (s) { stroke(lg, s, 1600, 1200, 1); });
        o.drawImage(layer, 0, 0);
        var name = who === 'anon' ? 'Drawing' : (who.nick || who.name);
        out.toBlob(function (blob) {
          keep.disabled = true;
          ctx.server.uploadPhoto(blob, 'Drawing by ' + name + ' ' + PH.data.dayKey() + '.png').then(function () {
            d.saved = true; changed();
            ctx.toast('Kept in the photo album');
            ctx.store.log(name, 'drew a picture');
          }, function (err) { keep.disabled = false; ctx.toast('Could not keep it: ' + err.message); });
        }, 'image/png');
      });
    }

    // another pad on this screen (the post-it's pop-up, the Draw page) changed the drawing
    function fresh() { if (!cur) { d = load(); who.value = d.by || ''; redraw(); } }
    window.addEventListener('ph-draw', fresh);
    var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(wrap); else window.addEventListener('resize', fit);
    setTimeout(fit, 0);
    return {
      fit: fit,
      destroy: function () {
        if (raf) cancelAnimationFrame(raf);
        inking(false);
        window.removeEventListener('ph-draw', fresh);
        if (ro) ro.disconnect(); else window.removeEventListener('resize', fit);
        host.textContent = '';
      }
    };
  }

  PH.register('drawing', {
    label: 'Drawing pad',
    options: [
      { key: 'title', label: 'Title (empty = none)', type: 'text' },
      { key: 'background', label: 'Paper', type: 'select', choices: [['postit', 'Post-it yellow'], ['parchment', 'Parchment'], ['white', 'White'], ['chalk', 'Chalkboard']] },
      { key: 'mode', label: 'Show as', type: 'select', choices: [['auto', 'By size: small = post-it, big = full pad'], ['postit', 'Always a post-it (tap to draw)'], ['pad', 'Always the full pad']] }
    ],
    create: function (el, cfg, ctx) {
      var back = BACKS[cfg.background] || BACKS.postit;
      if (cfg.title) el.appendChild(U.el('h2', 'ph-title', cfg.title));
      var body = U.el('div', 'draw-body');
      el.appendChild(body);
      var mode = null, inline = null, note = null, pop = null;

      // ── the post-it: the drawing, small, no tools; tap to open the big pad ──
      function postit() {
        var n = U.el('button', 'draw-postit'); n.type = 'button'; n.title = 'Tap to draw';
        n.style.background = back;
        n.appendChild(U.el('i', 'draw-tape'));
        var cv = U.el('canvas', 'draw-note-canvas');
        n.appendChild(cv);
        var hint = U.el('span', 'draw-hint');
        n.appendChild(hint);
        var by = U.el('span', 'draw-by');
        n.appendChild(by);
        n.onclick = open;
        body.appendChild(n);
        function paint() {
          var dim = fitCanvas(n, cv), d = load();
          if (dim) {
            // low-latency canvas: the pen draws straight to the screen without waiting for the page (Chrome 75+, ignored elsewhere)
    var g = cv.getContext('2d', { desynchronized: true }) || cv.getContext('2d');
            g.clearRect(0, 0, cv.width, cv.height);
            d.strokes.forEach(function (s) { stroke(g, s, dim.W, dim.H, dim.R); });
          }
          n.classList.toggle('empty', !d.strokes.length);
          hint.textContent = d.strokes.length ? '✏️' : '✏️ Tap to draw';
          var a = d.strokes.length ? artist(ctx, d.by) : '';
          by.textContent = a ? 'by ' + a : '';
          by.style.display = a ? '' : 'none';
        }
        setTimeout(paint, 0);
        return { paint: paint, destroy: function () { n.remove(); } };
      }

      // ── the big pad, over the whole screen ──
      function open() {
        if (pop) return;
        var ov = U.el('div', 'draw-overlay');
        var sheet = U.el('div', 'draw-sheet');
        ov.appendChild(sheet);
        document.body.appendChild(ov);
        var p = pad(sheet, ctx, back, close);
        pop = { ov: ov, p: p };
        ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
      }
      function close() {
        if (!pop) return;
        pop.p.destroy(); pop.ov.remove(); pop = null;
        if (note) note.paint();
      }

      function layout() {
        var r = body.getBoundingClientRect();
        if (!r.width) return;                     // not on screen yet
        var want = cfg.mode === 'pad' ? 'pad' : cfg.mode === 'postit' ? 'postit' : (r.width >= BIG[0] && r.height >= BIG[1] ? 'pad' : 'postit');
        if (want === mode) { if (note) note.paint(); return; }
        mode = want;
        if (inline) { inline.destroy(); inline = null; }
        if (note) { note.destroy(); note = null; }
        el.classList.toggle('as-postit', mode === 'postit');
        if (mode === 'pad') inline = pad(body, ctx, back); else note = postit();
      }
      function onDraw() { if (note) note.paint(); }
      window.addEventListener('ph-draw', onDraw);
      var ro = window.ResizeObserver ? new ResizeObserver(layout) : null;
      if (ro) ro.observe(body); else window.addEventListener('resize', layout);
      setTimeout(layout, 0);
      return {
        onShow: function () { layout(); if (inline) inline.fit(); },
        destroy: function () {
          close();
          window.removeEventListener('ph-draw', onDraw);
          if (ro) ro.disconnect(); else window.removeEventListener('resize', layout);
          if (inline) inline.destroy();
        }
      };
    }
  });
})();

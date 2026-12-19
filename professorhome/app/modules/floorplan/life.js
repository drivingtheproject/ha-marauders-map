/* Characters and plants for another map (the House Map uses it): the same animals, sun, moon and growing
 * plants as the Floor map builder, laid over any element, placed in % of it.
 *   var life = PH.FloorLife.mount(mapEl, data, ctx, opts)
 *     data: { actors: [], plants: [] }   (changed in place while editing)
 *     opts: { night: fn() -> bool, editing: bool, panel: fn(title) -> element, closePanel: fn(), onChange: fn() }
 *   life.refresh()  day/night or an entity changed      life.addCharacter() / life.addPlant()   (editing)
 *   life.destroy() */
(function () {
  'use strict';
  var U = PH.util, FP = PH.FLOORPLAN;

  function r1(v) { return Math.round(v * 10) / 10; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid() { return Math.random().toString(36).slice(2, 9); }

  PH.FloorLife = {
    mount: function (host, data, ctx, opts) {
      opts = opts || {};
      data.actors = data.actors || []; data.plants = data.plants || [];
      var layer = U.el('div', 'fp-life' + (opts.editing ? ' fp-editing' : ''));
      host.appendChild(layer);
      var plantsL = U.el('div', 'fp-layer fp-plants'), actorsL = U.el('div', 'fp-layer fp-actors'), editL = U.el('div', 'fp-layer fp-edit');
      layer.appendChild(plantsL); layer.appendChild(actorsL); layer.appendChild(editL);
      var live = { actors: [], plants: [] }, S = { w: 0, h: 0 }, drawing = null, sel = null, ro = null;
      var SVGNS = 'http://www.w3.org/2000/svg';

      function sizeNow() { S.w = layer.clientWidth; S.h = layer.clientHeight; }
      function build() {
        live.actors.forEach(function (o) { if (o.anim) o.anim.cancel(); });
        live = { actors: [], plants: [] };
        plantsL.textContent = ''; actorsL.textContent = '';
        sizeNow();
        data.plants.forEach(renderPlant);
        data.actors.forEach(addActor);
        animate();
        refresh();
        drawPaths();
      }
      function renderPlant(p) {
        var def = FP.PLANTS[p.plant] || {};
        var d = U.el('div', 'fp-plant grow-' + (p.grow || 'once') + (p.sway === false ? '' : ' sway'));
        d.style.left = p.x + '%'; d.style.top = p.y + '%';
        d.style.width = (p.size || def.size || 5) + '%';
        d.style.setProperty('--d', (+p.seconds || (p.grow === 'loop' ? 40 : 14)) + 's');
        d.appendChild(FP.plantEl(p));
        plantsL.appendChild(d);
        var o = { def: p, el: d, kind: 'plant' };
        live.plants.push(o);
        if (opts.editing) draggable(o);
      }
      function addActor(a) {
        var sp = FP.SPRITES[a.sprite] || {};
        var d = U.el('div', 'fp-actor');
        d.style.width = (a.size || sp.size || 6) + '%';
        var c = U.el('div', 'fp-center'), b = U.el('div', 'fp-bob m-' + (a.motion || sp.motion || 'none'));
        b.appendChild(FP.spriteEl(a)); c.appendChild(b); d.appendChild(c);
        actorsL.appendChild(d);
        var o = { def: a, sp: sp, el: d, kind: 'actor' };
        live.actors.push(o);
        if (opts.editing) draggable(o);
      }
      function pts(a) { return (a.path || []).map(function (p) { return [p[0] / 100 * S.w, p[1] / 100 * S.h]; }); }
      function at(o, p) { o.el.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)'; }
      function animate() {
        if (!S.w) return;
        live.actors.forEach(function (o) {
          if (o.anim) { o.anim.cancel(); o.anim = null; }
          var a = o.def, P = pts(a);
          if (!P.length) return at(o, [S.w / 2, S.h / 2]);
          if (opts.editing || P.length < 2 || (a.follow || o.sp.follow) === 'sun' || !o.el.animate) return at(o, P[0]);
          var k = FP.keyframes(P, a, o.sp);
          o.anim = o.el.animate(k.frames, { duration: k.ms, iterations: Infinity, easing: 'linear', delay: -Math.random() * k.ms * 0.6 });
        });
      }
      function refresh() {
        var sk = FP.sky(ctx);
        var night = opts.night ? !!opts.night() : sk.night;
        live.actors.forEach(function (o) {
          var a = o.def, w = a.when || o.sp.when || 'always', on = true;
          if (w === 'day') on = !night;
          else if (w === 'night') on = night;
          else if (w === 'entity') { var st = ctx.state(a.entity); on = !!st && (a.state ? st.state === a.state : !!FP.ON[st.state]); }
          if (opts.editing) on = true;
          o.el.classList.toggle('off', !on);
          if (o.anim) { if (on && o.anim.playState === 'paused') o.anim.play(); else if (!on && o.anim.playState === 'running') o.anim.pause(); }
          if ((a.follow || o.sp.follow) === 'sun' && !opts.editing && a.path && a.path.length && S.w) {
            var p = FP.pointAt(a.path, sk.frac);
            at(o, [p.x / 100 * S.w, p.y / 100 * S.h]);
          }
        });
        live.plants.forEach(function (o) {
          if ((o.def.grow || 'once') !== 'day') return;
          o.el.style.setProperty('--dl', (-(night ? 1 : sk.frac) * (+o.def.seconds || 14) * 0.999) + 's');
        });
      }

      // ── editing ──
      function pct(e) {
        var r = layer.getBoundingClientRect();
        return [r1((e.clientX - r.left) / r.width * 100), r1((e.clientY - r.top) / r.height * 100)];
      }
      function changed() { if (opts.onChange) opts.onChange(); }
      function draggable(o) {
        o.el.addEventListener('pointerdown', function (e) {
          if (e.button) return;
          e.preventDefault(); e.stopPropagation();
          var ev0 = e, start = pct(e), moved = false, d = o.def;
          var orig = o.kind === 'actor' ? JSON.parse(JSON.stringify(d.path || [])) : [d.x, d.y];
          function move(ev) {
            var q = pct(ev), dx = q[0] - start[0], dy = q[1] - start[1];
            if (!moved && Math.abs(dx) + Math.abs(dy) < 0.8) return;
            moved = true;
            if (o.kind === 'actor') {
              d.path = orig.map(function (p) { return [r1(p[0] + dx), r1(p[1] + dy)]; });
              if (d.path.length) at(o, [d.path[0][0] / 100 * S.w, d.path[0][1] / 100 * S.h]);
              drawPaths();
            } else {
              d.x = r1(clamp(orig[0] + dx, -5, 105)); d.y = r1(clamp(orig[1] + dy, -5, 105));
              o.el.style.left = d.x + '%'; o.el.style.top = d.y + '%';
            }
          }
          function up() {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
            if (moved) { if (o.kind === 'actor') build(); changed(); }
            else if (drawing) { drawing.path.push(pct(ev0)); build(); drawBar(); }
            else (o.kind === 'actor' ? actorPanel : plantPanel)(o);
          }
          window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        });
      }
      function drawPaths() {
        editL.textContent = '';
        if (!opts.editing) return;
        var svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
        editL.appendChild(svg);
        data.actors.forEach(function (a) {
          if (!a.path || !a.path.length) return;
          var on = drawing === a || (sel && sel.def === a);
          var P = a.path.slice();
          if ((a.mode || (FP.SPRITES[a.sprite] || {}).mode) === 'circle' && P.length > 2) P = P.concat([P[0]]);
          var pl = document.createElementNS(SVGNS, 'polyline');
          pl.setAttribute('points', P.map(function (p) { return p.join(','); }).join(' '));
          pl.setAttribute('class', 'fp-path' + (on ? ' on' : ''));
          svg.appendChild(pl);
          if (!on) return;
          a.path.forEach(function (p, i) {
            var h = U.el('i', 'fp-handle' + (i === 0 ? ' first' : ''));
            h.style.left = p[0] + '%'; h.style.top = p[1] + '%';
            h.addEventListener('pointerdown', function (e) {
              if (e.button) return;
              e.preventDefault(); e.stopPropagation();
              function mv(ev) { var q = pct(ev); a.path[i] = q; h.style.left = q[0] + '%'; h.style.top = q[1] + '%'; pl.setAttribute('points', a.path.map(function (pp) { return pp.join(','); }).join(' ')); }
              function upH() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upH); build(); changed(); }
              window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upH);
            });
            h.addEventListener('dblclick', function (e) { e.stopPropagation(); if (a.path.length > 1) { a.path.splice(i, 1); build(); changed(); } });
            editL.appendChild(h);
          });
        });
      }
      // drawing a path: a click (left button or a tap, without dragging) on the map adds a point.
      // Characters, plants and path dots still drag while drawing, so moving them never adds points.
      function capture(e) {
        if (!drawing) return;
        if (e.target.closest && e.target.closest('.mmap-editpanel, .fp-drawbar, .fp-actor, .fp-plant, .fp-handle')) return;
        e.stopPropagation();
        if (e.button) return;
        e.preventDefault();
        var sx = e.clientX, sy = e.clientY, at0 = pct(e), far = false;
        function mv(ev) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 8) far = true; }
        function up() {
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
          if (far || !drawing) return;
          drawing.path.push(at0);
          build(); drawBar();
        }
        function cancel() { far = true; up(); }
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
      }
      host.addEventListener('pointerdown', capture, true);
      var drawBarEl = null;
      function drawBar() {
        if (drawBarEl) drawBarEl.remove();
        drawBarEl = null;
        if (!drawing) return;
        drawBarEl = U.el('div', 'fp-drawbar');
        drawBarEl.appendChild(U.el('span', null, '✏️ Click the map where it goes, point by point. Drag to move things (' + drawing.path.length + ')'));
        var undo = U.el('button', 'ph-btn small ghost', '↶ Undo'); undo.type = 'button';
        undo.onclick = function () { if (drawing.path.length) drawing.path.pop(); build(); drawBar(); changed(); };
        var done = U.el('button', 'ph-btn small', '✓ Done'); done.type = 'button';
        done.onclick = function () {
          var a = drawing; drawing = null; drawBar();
          if (!a.path.length) a.path.push([50, 50]);
          build(); changed();
          var o = live.actors.filter(function (n) { return n.def === a; })[0];
          if (o) actorPanel(o);
        };
        drawBarEl.appendChild(undo); drawBarEl.appendChild(done);
        layer.appendChild(drawBarEl);
      }
      function upload(file) {
        return ctx.server.uploadFile ? ctx.server.uploadFile(file) : PH.Admin.upload(ctx, file);
      }
      function grid(p, items, pick) {
        var g = U.el('div', 'fp-grid');
        items.forEach(function (it) {
          var b = U.el('button', 'fp-gpick'); b.type = 'button';
          if (it.img) { var im = U.el('img'); im.src = it.img; im.alt = ''; b.appendChild(im); }
          else if (it.svg) { var s = U.el('div', 'fp-gsvg'); s.innerHTML = it.svg; b.appendChild(s); }
          else b.appendChild(U.el('span', 'fp-gic', '📁'));
          b.appendChild(U.el('small', null, it.label));
          if (it.file) { b.classList.add('fp-file'); var i = U.el('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = function () { if (i.files[0]) pick(it, i.files[0]); }; b.appendChild(i); }
          else b.onclick = function () { pick(it); };
          g.appendChild(b);
        });
        p.appendChild(g);
      }
      function panel(title) { return opts.panel(title); }
      function close() { if (opts.closePanel) opts.closePanel(); if (sel) { sel.el.classList.remove('sel'); sel = null; } drawPaths(); }

      function addCharacter() {
        var p = panel('＋ Character');
        var items = Object.keys(FP.SPRITES).map(function (k) { return { key: k, label: FP.SPRITES[k].label, img: FP.BASE + 'sprites/' + k + '.svg?v=' + PH.VERSION }; });
        items.push({ key: 'own', label: 'Your own (GIF, WebP, PNG, SVG)', file: true });
        grid(p, items, function (it, file) {
          if (it.key !== 'own') return start({ id: uid(), sprite: it.key, path: [] });
          PH.toast('Uploading…');
          upload(file).then(function (res) {
            var img = new Image();
            img.onload = function () { start({ id: uid(), sprite: 'own', name: file.name.replace(/\.\w+$/, ''), src: res.url, aspect: img.naturalHeight / img.naturalWidth || 1, motion: 'walk', when: 'always', seconds: 20, mode: 'bounce', path: [] }); };
            img.onerror = function () { start({ id: uid(), sprite: 'own', src: res.url, path: [] }); };
            img.src = res.url;
          }, function (e) { PH.toast(e.message); });
        });
        p.appendChild(U.el('p', 'ep-hint', 'Pick one, then click (or tap) the map point by point where it goes. Dragging moves things and never adds points. The sun and moon move along their path with the time of day.'));
        function start(a) {
          data.actors.push(a);
          close(); drawing = a; build(); drawBar(); changed();
        }
      }
      function addPlant() {
        var p = panel('＋ Plant');
        var items = Object.keys(FP.PLANTS).map(function (k) { return { key: k, label: FP.PLANTS[k].label, svg: '<svg viewBox="0 0 60 100">' + FP.PLANTS[k].svg() + '</svg>' }; });
        items.push({ key: 'own', label: 'Your own picture', file: true });
        grid(p, items, function (it, file) {
          if (it.key !== 'own') return add({ id: uid(), plant: it.key, x: 50, y: 60 });
          upload(file).then(function (res) { add({ id: uid(), plant: 'own', src: res.url, x: 50, y: 60, size: 6 }); }, function (e) { PH.toast(e.message); });
        });
        p.appendChild(U.el('p', 'ep-hint', 'It appears in the middle: drag it to where it grows (its foot is the bottom of the plant).'));
        function add(pl) {
          data.plants.push(pl); build(); changed();
          plantPanel(live.plants.filter(function (n) { return n.def === pl; })[0]);
        }
      }
      function row(p, label, input) { var f = U.el('label', 'ep-field'); f.appendChild(U.el('span', null, label)); f.appendChild(input); p.appendChild(f); return input; }
      function sel2(choices, v) { return PH.Admin.ui.select(choices, v); }
      function range(min, max, step, v) { var r = U.el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = v; return r; }
      function buttons(p, list) {
        var r = U.el('div', 'ep-btns');
        list.forEach(function (b) { var e = U.el('button', 'ph-btn ' + (b[2] || ''), b[0]); e.type = 'button'; e.onclick = b[1]; r.appendChild(e); });
        p.appendChild(r);
      }
      function pick(o) { if (sel) sel.el.classList.remove('sel'); sel = o; o.el.classList.add('sel'); drawPaths(); }

      function actorPanel(o) {
        var a = o.def, sp = o.sp, p = panel(a.name || sp.label || 'Character');
        pick(o);
        function v(k, d) { return a[k] != null ? a[k] : sp[k] != null ? sp[k] : d; }
        function set(k, val, again) { if (val === '' || val == null) delete a[k]; else a[k] = val; changed(); if (again) { build(); actorPanel(live.actors.filter(function (n) { return n.def === a; })[0]); } }
        var size = row(p, 'Size', range(1, 30, 0.5, v('size', 6)));
        size.oninput = function () { a.size = +size.value; o.el.style.width = a.size + '%'; changed(); };
        var when = row(p, 'When it is on the map', sel2(FP.WHENS, v('when', 'always')));
        when.onchange = function () { set('when', when.value, true); };
        if (v('when') === 'entity') {
          var ent = row(p, 'Entity (e.g. garden motion)', PH.Admin.entityPicker(ctx, ['binary_sensor', 'input_boolean', 'switch', 'light', 'person', 'media_player', 'sensor'], a.entity || ''));
          ent.addEventListener('change', function () { set('entity', ent.value); });
        }
        var follow = row(p, 'How it moves', sel2([['path', 'Walks or flies its path'], ['sun', 'With the time of day (like the sun)']], v('follow', 'path')));
        follow.onchange = function () { set('follow', follow.value, true); };
        if (v('follow', 'path') !== 'sun') {
          var secs = row(p, 'Seconds for the path', PH.Admin.ui.num(v('seconds', 20), 1));
          secs.onchange = function () { set('seconds', +secs.value || 20, true); };
          var pause = row(p, 'Rest at the end (seconds)', PH.Admin.ui.num(v('pause', 0), 0));
          pause.onchange = function () { set('pause', +pause.value || 0, true); };
          var away = row(p, 'Hidden between runs (minutes, 0 = always there)', PH.Admin.ui.num(v('away', 0), 0));
          away.step = 'any';
          away.onchange = function () { set('away', +away.value > 0 ? +away.value : null, true); };
          var mode = row(p, 'At the end', sel2(FP.MODES, v('mode', 'loop')));
          mode.onchange = function () { set('mode', mode.value, true); };
          var mo = row(p, 'Movement', sel2(FP.MOTIONS, v('motion', 'none')));
          mo.onchange = function () { set('motion', mo.value, true); };
        }
        if (a.src) {
          var fr = row(p, 'Sprite sheet: frames side by side (1 = animated GIF/WebP/SVG)', PH.Admin.ui.num(a.frames || 1, 1));
          fr.onchange = function () {
            set('frames', +fr.value > 1 ? +fr.value : null);
            var img = new Image();
            img.onload = function () { a.aspect = img.naturalHeight / (img.naturalWidth / (+a.frames || 1)); set('aspect', a.aspect, true); };
            img.src = a.src;
          };
          var fps = row(p, 'Frames a second', PH.Admin.ui.num(a.fps || 8, 1));
          fps.onchange = function () { set('fps', +fps.value || 8, true); };
        }
        p.appendChild(U.el('p', 'ep-hint', 'Drag the dots to change the path (double-tap one to take it out), or drag the character to move all of it.'));
        buttons(p, [
          ['✏️ Draw again', function () { a.path = []; close(); drawing = a; build(); drawBar(); }, 'ghost'],
          ['＋ Point at the end', function () { close(); drawing = a; build(); drawBar(); }, 'ghost'],
          ['Delete', function () { data.actors.splice(data.actors.indexOf(a), 1); close(); build(); changed(); }, 'ghost danger']
        ]);
      }
      function plantPanel(o) {
        var x = o.def, p = panel((FP.PLANTS[x.plant] || {}).label || 'Plant');
        pick(o);
        function again() { build(); changed(); plantPanel(live.plants.filter(function (n) { return n.def === x; })[0]); }
        var size = row(p, 'Size', range(1, 30, 0.5, x.size || (FP.PLANTS[x.plant] || {}).size || 5));
        size.oninput = function () { x.size = +size.value; o.el.style.width = x.size + '%'; changed(); };
        var g = row(p, 'Growing', sel2(FP.GROWS, x.grow || 'once'));
        g.onchange = function () { x.grow = g.value; again(); };
        var secs = row(p, 'Seconds to grow', PH.Admin.ui.num(x.seconds || (x.grow === 'loop' ? 40 : 14), 2));
        secs.onchange = function () { x.seconds = +secs.value || undefined; again(); };
        buttons(p, [
          ['▶ Grow again', again, 'ghost'],
          ['Delete', function () { data.plants.splice(data.plants.indexOf(x), 1); close(); build(); changed(); }, 'ghost danger']
        ]);
      }

      build();
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { var w = S.w, h = S.h; sizeNow(); if (Math.abs(w - S.w) > 1 || Math.abs(h - S.h) > 1) { animate(); refresh(); } });
        ro.observe(layer);
      }
      return {
        refresh: refresh, addCharacter: addCharacter, addPlant: addPlant,
        destroy: function () {
          if (ro) ro.disconnect();
          host.removeEventListener('pointerdown', capture, true);
          live.actors.forEach(function (o) { if (o.anim) o.anim.cancel(); });
          layer.remove();
        }
      };
    }
  };
})();

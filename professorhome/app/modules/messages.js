/* Message board: short notes on the wall, like "Back at 6, dinner in the fridge". Typed, or spoken as a
 * voice note from any screen with a microphone (a phone, a tablet, or the frame with a USB microphone; needs https, port 8443; others only play
 * them). Notes are kept in the lists document (lists.notes) and voice files on the app server.
 * Options: title, days (notes older than this are hidden, 7). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;
  var COLORS = ['#fff3a8', '#ffd6e0', '#c9f2d0', '#cfe6ff', '#ffe0b8'];

  function notes(ctx) { return ((ctx.store.lists || {}).notes) || []; }
  function who(ctx) { return ctx.me ? (ctx.me.nick || ctx.me.name) : 'Someone'; }
  function canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
  }

  PH.register('messages', {
    label: 'Message board',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'days', label: 'Hide notes older than (days)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-messages');
      var playing = null;
      function draw() {
        el.textContent = '';
        var head = U.el('div', 'ms-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || '📌 Messages'));
        var write = U.el('button', 'ph-btn small', '✏️ Note');
        write.onclick = function () { typeNote(); };
        head.appendChild(write);
        var talk = U.el('button', 'ph-btn small ghost', '🎙 Voice');
        talk.onclick = function () { canRecord() ? record() : noMic(); };
        head.appendChild(talk);
        el.appendChild(head);
        var keep = (+cfg.days || 7) * 86400000;
        var list = notes(ctx).filter(function (n) { return Date.now() - n.at < keep; }).sort(function (a, b) { return b.at - a.at; });
        var board = U.el('div', 'ms-board ph-scroll');
        if (!list.length) board.appendChild(U.el('p', 'ph-muted', 'No messages. Leave one for the family!'));
        list.forEach(function (n, i) {
          var c = U.el('div', 'ms-note');
          c.style.background = n.color || COLORS[i % COLORS.length];
          c.style.setProperty('--tilt', ((i % 3) - 1) * 1.2 + 'deg');
          if (n.text) c.appendChild(U.el('p', 'ms-text', n.text));
          if (n.audio) {
            var b = U.el('button', 'ph-btn small ms-play', '▶ Play' + (n.secs ? ' (' + n.secs + ' s)' : ''));
            b.onclick = function () { play(n, b); };
            c.appendChild(b);
          }
          var foot = U.el('div', 'ms-foot');
          foot.appendChild(U.el('span', null, '— ' + (n.by || '?') + ', ' + ago(n.at)));
          var x = U.el('button', 'ms-x', '✕');
          x.title = 'Take it down';
          x.onclick = function () { ctx.store.edit('lists', function (l) { l.notes = (l.notes || []).filter(function (y) { return y.id !== n.id; }); }, { who: who(ctx), what: 'took down a message' }); };
          foot.appendChild(x);
          c.appendChild(foot);
          board.appendChild(c);
        });
        el.appendChild(board);
      }
      function save(note) {
        note.id = D.id(); note.by = who(ctx); note.at = Date.now();
        note.color = COLORS[Math.floor(Math.random() * COLORS.length)];
        return ctx.store.edit('lists', function (l) {
          l.notes = (l.notes || []).filter(function (n) { return Date.now() - n.at < 30 * 86400000; });
          l.notes.push(note);
        }, { who: note.by, what: note.audio ? 'left a voice note' : 'left a note: ' + note.text.slice(0, 40) });
      }
      function typeNote() {
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment rm-form');
        box.appendChild(U.el('h2', null, 'A note for the family'));
        var t = U.el('textarea', 'ms-input'); t.rows = 3; t.maxLength = 200; t.placeholder = 'e.g. Back at 6, dinner is in the fridge';
        box.appendChild(t);
        var quick = U.el('div', 'ms-quick');
        ['Back soon!', 'Dinner is in the fridge', 'Love you ❤️', 'Don’t forget your PE kit', 'Gone to the shops'].forEach(function (q) {
          var b = U.el('button', 'ph-btn small ghost', q); b.onclick = function () { t.value = q; }; quick.appendChild(b);
        });
        box.appendChild(quick);
        var r = U.el('div', 'ph-modal-buttons'), go = U.el('button', 'ph-btn', 'Pin it up'), no = U.el('button', 'ph-btn ghost', 'Cancel');
        r.appendChild(go); r.appendChild(no); box.appendChild(r);
        back.appendChild(box); document.body.appendChild(back);
        no.onclick = function () { back.remove(); };
        go.onclick = function () { var v = t.value.trim(); if (!v) return; save({ text: v }); back.remove(); };
        setTimeout(function () { t.focus(); }, 50);
      }
      function record() {
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment ms-rec');
        box.appendChild(U.el('h2', null, '🎙 Voice note'));
        var status = U.el('p', 'ms-recstatus', 'Getting the microphone…');
        box.appendChild(status);
        // a level bar: shows the microphone really hears something
        var meter = U.el('div', 'ms-meter'), bar = U.el('i');
        meter.appendChild(bar); box.appendChild(meter);
        // which microphone (kept on this screen): a frame may offer a built-in input that isn't there besides the USB one
        var pick = U.el('select', 'ms-mic');
        pick.style.display = 'none';
        box.appendChild(pick);
        var r = U.el('div', 'ph-modal-buttons'), stop = U.el('button', 'ph-btn', '■ Stop and pin it up'), no = U.el('button', 'ph-btn ghost', 'Cancel');
        stop.disabled = true;
        r.appendChild(stop); r.appendChild(no); box.appendChild(r);
        back.appendChild(box); document.body.appendChild(back);
        var rec = null, stream = null, chunks = [], started = 0, tick = null, cancelled = false, lev = null, loud = 0, metered = false;
        if (PH.assistant) PH.assistant.pause(true);      // the assistant lets go of the microphone meanwhile
        function end() {
          if (PH.assistant) PH.assistant.pause(false);
          clearInterval(tick);
          if (lev) { cancelAnimationFrame(lev.raf); try { lev.ac.close(); } catch (e) {} lev = null; }
          if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
          back.remove();
        }
        function listen(s) {
          var C = window.AudioContext || window.webkitAudioContext;
          if (!C) return;
          try {
            var ac = new C(), an = ac.createAnalyser(), buf = new Uint8Array(512);
            an.fftSize = 512; ac.createMediaStreamSource(s).connect(an);   // not to the speakers: no echo
            lev = { ac: ac, raf: 0 };
            if (ac.state === 'suspended') ac.resume();
            (function frame() {
              an.getByteTimeDomainData(buf);
              var peak = 0;
              for (var i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
              var v = Math.min(1, peak / 64);
              loud = Math.max(loud, v);
              if (ac.state === 'running') metered = true;
              bar.style.width = Math.round(v * 100) + '%';
              if (lev) lev.raf = requestAnimationFrame(frame);
            })();
          } catch (e) { /* no meter, still records */ }
        }
        no.onclick = function () { cancelled = true; if (rec && rec.state !== 'inactive') rec.stop(); end(); };
        function micId() { try { return localStorage.getItem('ph.micId') || ''; } catch (e) { return ''; } }
        function fillPick(s) {
          var cur = '';
          try { cur = s.getAudioTracks()[0].getSettings().deviceId || ''; } catch (e) {}
          navigator.mediaDevices.enumerateDevices().then(function (list) {
            var mics = list.filter(function (d) { return d.kind === 'audioinput'; });
            pick.textContent = '';
            mics.forEach(function (d, i) {
              var o = U.el('option', null, '🎙 ' + (d.label || 'Microphone ' + (i + 1)));
              o.value = d.deviceId; pick.appendChild(o);
            });
            pick.value = cur;
            pick.style.display = mics.length > 1 ? '' : 'none';
          }).catch(function () {});
        }
        // a different microphone: throw away what was recorded and start again with it
        pick.onchange = function () {
          try { localStorage.setItem('ph.micId', pick.value); } catch (e) {}
          cancelled = true;
          if (rec && rec.state !== 'inactive') rec.stop();
          clearInterval(tick);
          if (lev) { cancelAnimationFrame(lev.raf); try { lev.ac.close(); } catch (e) {} lev = null; }
          if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
          chunks = []; loud = 0; metered = false; cancelled = false; stop.disabled = true;
          status.textContent = 'Getting the microphone…';
          begin();
        };
        function begin() {
          var id = micId();
          navigator.mediaDevices.getUserMedia(id ? { audio: { deviceId: { exact: id } } } : { audio: true }).then(got, function (e) {
            if (id) { try { localStorage.removeItem('ph.micId'); } catch (x) {} begin(); return; }   // that microphone is gone: use the default
            failed(e);
          });
        }
        function got(s) {
          var mine = rec = null;
          stream = s; rec = new MediaRecorder(s);
          mine = rec;
          listen(s);
          fillPick(s);
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = function () {
            if (cancelled || mine !== rec) return;
            var secs = Math.round((Date.now() - started) / 1000), blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), heard = loud;
            end();
            if (!blob.size) { ctx.toast('Nothing was recorded. Try again.'); return; }
            // keep it anyway, but say so when the level bar never moved
            if (metered && heard < 0.02) ctx.toast('The microphone seemed to hear nothing: check it isn\'t muted and is the one chosen in the system or browser settings.');
            if (!(metered && heard < 0.02)) ctx.toast('Pinning it up…');
            ctx.server.uploadVoice(blob).then(function (r2) { save({ text: '', audio: r2.url, secs: secs }); }, function (e) { ctx.toast('Could not save the voice note: ' + e.message); });
          };
          rec.start(1000); started = Date.now(); stop.disabled = false;
          tick = setInterval(function () {
            var s2 = Math.round((Date.now() - started) / 1000);
            status.textContent = '● Recording… ' + s2 + ' s' + (metered && loud < 0.02 && s2 >= 3 ? ' (hearing nothing' + (pick.options.length > 1 ? ': try another microphone below' : '') + ')' : '');
            if (s2 >= 60) rec.stop();
          }, 250);
          stop.onclick = function () { if (rec.state !== 'inactive') rec.stop(); };
        }
        begin();
        function failed(e) {
          var n = e && e.name;
          status.textContent = n === 'NotFoundError' || n === 'DevicesNotFoundError' ? 'No microphone found. Plug one in (a USB microphone works on the frame) and try again.'
            : n === 'NotAllowedError' || n === 'PermissionDeniedError' || n === 'SecurityError' ? 'The microphone was not allowed. In Fully Kiosk turn on Web Content Settings → Enable Microphone Access, and allow Fully to use the microphone in Android (see the guide: Family → Voice notes).'
            : n === 'NotReadableError' ? 'The microphone is busy or not working. Unplug it, plug it back in and try again.'
            : 'Could not use the microphone' + (e && e.message ? ': ' + e.message : '.');
        }
      }
      // why this screen can't record: browsers only lend the microphone to https:// pages (or localhost)
      function noMic() {
        if (window.isSecureContext === false) {
          var https = 'https://' + location.hostname + ':8443' + location.pathname + location.search;
          ctx.ask('🎙 Voice notes need https',
            'Browsers only use the microphone on a secure address. Open the app at ' + https + ' on this screen instead ' +
            '(the certificate is self-signed: in Fully Kiosk turn on Advanced Web Settings → Ignore SSL Errors; in a browser tap Advanced → Proceed).',
            [{ label: 'OK', value: true }]);
          return;
        }
        ctx.toast('This screen has no microphone. Plug one in, or use a phone or tablet to leave a voice note.');
      }
      function play(n, b) {
        if (playing) { playing.pause(); playing = null; }
        var a = new Audio(n.audio);
        playing = a; b.textContent = '♪ Playing…';
        function reset() { b.textContent = '▶ Play' + (n.secs ? ' (' + n.secs + ' s)' : ''); }
        a.onended = reset;
        a.onerror = function () { reset(); ctx.toast('This screen can\'t play that voice note' + (/\.(m4a|ogg)$/.test(n.audio) ? ' (it was recorded on another kind of device)' : '') + '.'); };
        a.play().catch(function (e) { reset(); ctx.toast(e && e.name === 'NotAllowedError' ? 'Tap the screen once, then press Play again.' : 'Could not play it'); });
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'lists') draw(); });
      ctx.every(draw, 5 * 60000);
      return { destroy: function () { off(); if (playing) playing.pause(); } };
    }
  });
})();

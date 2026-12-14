/* Reminders & timers: anyone can start a timer (a tap on 1, 5, 10 … minutes) or add a reminder for a time.
 * They are shared by every screen (kept in the app server's "lists" document, under timers and reminders).
 * When one is due, every screen with this card rings: a full-screen "Time's up!" and a chime until someone taps Stop.
 * Options: title, presets ("1,3,5,10,15,30"), sound (true), ringMinutes (2). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;

  // ── sound: a little three-note chime, made on the spot (no sound files needed) ──
  var audio = null;
  function ac() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!audio) audio = new C();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  // browsers only allow sound after the screen has been touched once: wake the sound up on the first touch
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { ac(); }, { once: true, capture: true }); });
  function chime(soft) {
    var a = ac();
    if (!a) return;
    var now = a.currentTime;
    [[784, 0], [988, 0.18], [1319, 0.36]].forEach(function (n) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, now + n[1]);
      g.gain.linearRampToValueAtTime(soft ? 0.18 : 0.32, now + n[1] + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + n[1] + 0.9);
      o.connect(g); g.connect(a.destination);
      o.start(now + n[1]); o.stop(now + n[1] + 1);
    });
  }
  PH.chime = chime;

  // ── shared data ──
  function data(ctx) { var l = ctx.store.lists || {}; return { timers: l.timers || [], reminders: l.reminders || [] }; }
  function edit(ctx, fn, log) {
    return ctx.store.edit('lists', function (l) { l.timers = l.timers || []; l.reminders = l.reminders || []; fn(l); }, log);
  }
  function who(ctx) { var me = ctx.me; return me ? (me.nick || me.name) : null; }
  function left(t, now) { return t.paused != null ? t.paused : Math.max(0, t.ends - now); }
  function clock(ms) {
    var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }

  // one ringing screen at a time, however many cards are on the pages
  var ringing = {};
  function ring(ctx, key, title, text, cfg, onStop) {
    if (ringing[key]) return;
    var back = U.el('div', 'ph-alarm-back'), box = U.el('div', 'ph-alarm parchment');
    box.appendChild(U.el('div', 'ph-alarm-bell', '⏰'));
    box.appendChild(U.el('h2', null, title));
    if (text) box.appendChild(U.el('p', null, text));
    var stop = U.el('button', 'ph-btn ph-alarm-stop', 'Stop');
    box.appendChild(stop);
    back.appendChild(box);
    document.body.appendChild(back);
    var started = Date.now(), maxMs = (cfg.ringMinutes || 2) * 60000;
    if (cfg.sound !== false) chime();
    var beat = setInterval(function () {
      if (Date.now() - started > maxMs) { box.classList.add('quiet'); return; }
      if (cfg.sound !== false) chime();
    }, 2400);
    function close() { clearInterval(beat); back.remove(); delete ringing[key]; }
    ringing[key] = close;
    stop.onclick = function () { close(); onStop(); };
  }
  function hush(key) { if (ringing[key]) ringing[key](); }

  PH.register('reminders', {
    label: 'Reminders & timers',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'presets', label: 'Timer buttons (minutes, comma separated)', type: 'text' },
      { key: 'sound', label: 'Play a sound when time is up', type: 'bool', default: true },
      { key: 'ringMinutes', label: 'Keep ringing for (minutes)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-reminders');
      var head = U.el('h2', 'ph-title', cfg.title || '⏰ Reminders & timers');
      el.appendChild(head);

      // start a timer
      var presets = String(cfg.presets || '1,3,5,10,15,30').split(/[ ,]+/).map(Number).filter(function (n) { return n > 0 && n < 1440; });
      var bar = U.el('div', 'rm-presets');
      presets.forEach(function (n) {
        var b = U.el('button', 'ph-btn small rm-preset', n >= 60 && n % 60 === 0 ? (n / 60) + ' h' : n + ' min');
        b.onclick = function () { askLabel(n); };
        bar.appendChild(b);
      });
      var more = U.el('button', 'ph-btn small ghost', '＋ Other');
      more.onclick = function () { custom(); };
      bar.appendChild(more);
      el.appendChild(bar);

      var timersEl = U.el('div', 'rm-timers');
      var listEl = U.el('div', 'rm-list ph-scroll');
      el.appendChild(timersEl);
      el.appendChild(listEl);
      var add = U.el('button', 'ph-btn small ghost rm-add', '＋ Reminder');
      add.onclick = function () { newReminder(); };
      el.appendChild(add);

      var LABELS = ['Timer', 'Teeth', 'Screen time', 'Bath', 'Oven', 'Homework', 'Tidy up', 'Bedtime'];
      function askLabel(min) {
        ctx.ask(min + ' minute timer', 'What is it for?', LABELS.map(function (l) { return { label: l, value: l }; })).then(function (l) {
          if (l) start(min, l === 'Timer' ? '' : l);
        });
      }
      function start(min, label) {
        var ms = min * 60000, by = who(ctx);
        edit(ctx, function (l) { l.timers.push({ id: D.id(), label: label || '', dur: ms, ends: Date.now() + ms, by: by, at: Date.now() }); });
        ctx.store.edit('activity', function () {}, { who: by || 'Someone', what: 'started a ' + min + ' min timer' + (label ? ' for ' + label.toLowerCase() : '') });
        ac();
      }

      // a little form in a modal: minutes or a time, and a few words
      function form(title, fields, ok) {
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment rm-form');
        box.appendChild(U.el('h2', null, title));
        var inputs = fields.map(function (f) {
          var lab = U.el('label', 'rm-field'), i = U.el('input');
          lab.appendChild(U.el('span', null, f.label));
          i.type = f.type || 'text'; if (f.value != null) i.value = f.value; if (f.placeholder) i.placeholder = f.placeholder;
          if (f.type === 'number') { i.min = 1; i.inputMode = 'numeric'; }
          lab.appendChild(i); box.appendChild(lab);
          return i;
        });
        var r = U.el('div', 'ph-modal-buttons');
        var go = U.el('button', 'ph-btn', 'OK'), no = U.el('button', 'ph-btn ghost', 'Cancel');
        r.appendChild(go); r.appendChild(no); box.appendChild(r);
        back.appendChild(box); document.body.appendChild(back);
        go.onclick = function () { if (ok(inputs.map(function (i) { return i.value; })) !== false) back.remove(); };
        no.onclick = function () { back.remove(); };
        setTimeout(function () { inputs[0].focus(); }, 50);
      }
      function custom() {
        form('A timer', [{ label: 'Minutes', type: 'number', value: 20 }, { label: 'For (optional)', placeholder: 'e.g. Pasta' }], function (v) {
          var m = parseFloat(v[0]);
          if (!(m > 0)) { ctx.toast('How many minutes?'); return false; }
          start(m, v[1].trim());
        });
      }
      function pad(n) { return (n < 10 ? '0' : '') + n; }
      function newReminder() {
        var t = new Date(Date.now() + 3600000);
        form('A reminder', [
          { label: 'Remind us to…', placeholder: 'e.g. Take the bins out' },
          { label: 'Day', type: 'date', value: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()) },
          { label: 'Time', type: 'time', value: pad(t.getHours()) + ':' + pad(t.getMinutes() - t.getMinutes() % 5) }
        ], function (v) {
          var text = v[0].trim(), at = new Date(v[1] + 'T' + (v[2] || '09:00'));
          if (!text) { ctx.toast('What should we be reminded of?'); return false; }
          if (isNaN(at)) { ctx.toast('Pick a day and a time'); return false; }
          var by = who(ctx);
          edit(ctx, function (l) { l.reminders.push({ id: D.id(), text: text, at: +at, by: by }); });
          ctx.store.edit('activity', function () {}, { who: by || 'Someone', what: 'added a reminder: ' + text });
        });
      }

      // ── drawing ──
      var rows = {};
      function render() {
        var d = data(ctx), now = Date.now();
        timersEl.textContent = ''; rows = {};
        d.timers.slice().sort(function (a, b) { return left(a, now) - left(b, now); }).forEach(function (t) {
          var r = U.el('div', 'rm-timer' + (t.paused != null ? ' paused' : ''));
          var ringEl = U.el('div', 'rm-dial'), time = U.el('div', 'rm-time'), lab = U.el('div', 'rm-label', (t.label || 'Timer') + (t.by ? ' · ' + t.by : ''));
          var txt = U.el('div', 'rm-text'); txt.appendChild(time); txt.appendChild(lab);
          var btns = U.el('div', 'rm-btns');
          function b(label, fn, cls) { var x = U.el('button', 'ph-btn small ' + (cls || 'ghost'), label); x.onclick = fn; btns.appendChild(x); }
          b('+1', function () { edit(ctx, function (l) { l.timers.forEach(function (x) { if (x.id !== t.id) return; x.dur += 60000; if (x.paused != null) x.paused += 60000; else x.ends += 60000; }); }); });
          if (t.paused != null) b('▶', function () { edit(ctx, function (l) { l.timers.forEach(function (x) { if (x.id === t.id) { x.ends = Date.now() + x.paused; delete x.paused; } }); }); });
          else b('❚❚', function () { edit(ctx, function (l) { l.timers.forEach(function (x) { if (x.id === t.id) x.paused = Math.max(0, x.ends - Date.now()); }); }); });
          b('✕', function () { edit(ctx, function (l) { l.timers = l.timers.filter(function (x) { return x.id !== t.id; }); }); });
          r.appendChild(ringEl); r.appendChild(txt); r.appendChild(btns);
          timersEl.appendChild(r);
          rows[t.id] = { t: t, time: time, dial: ringEl, row: r };
        });
        listEl.textContent = '';
        var upcoming = d.reminders.slice().sort(function (a, b) { return a.at - b.at; });
        if (!upcoming.length && !d.timers.length) listEl.appendChild(U.el('p', 'ph-muted', 'No reminders. Tap a timer, or ＋ Reminder.'));
        upcoming.forEach(function (m) {
          var r = U.el('div', 'rm-item' + (m.at <= now ? ' due' : ''));
          var when = new Date(m.at), today = new Date().toDateString() === when.toDateString();
          r.appendChild(U.el('span', 'rm-when', (today ? '' : when.toLocaleDateString(ctx.locale, { weekday: 'short', day: 'numeric', month: 'short' }) + ' ') + U.time(when, ctx.locale, ctx.hour12)));
          r.appendChild(U.el('span', 'rm-what', m.text));
          var x = U.el('button', 'ph-link', '✕');
          x.onclick = function () { edit(ctx, function (l) { l.reminders = l.reminders.filter(function (y) { return y.id !== m.id; }); }); };
          r.appendChild(x);
          listEl.appendChild(r);
        });
        tick();
      }
      function tick() {
        var now = Date.now(), d = data(ctx);
        Object.keys(rows).forEach(function (id) {
          var o = rows[id], ms = left(o.t, now), frac = o.t.dur ? 1 - ms / o.t.dur : 1;
          o.time.textContent = ms > 0 ? clock(ms) : 'Time’s up!';
          o.dial.style.setProperty('--p', Math.max(0, Math.min(1, frac)).toFixed(3));
          o.row.classList.toggle('done', ms <= 0);
        });
        // due: ring (every screen), until someone stops it; that removes it for everybody
        d.timers.forEach(function (t) {
          if (t.paused == null && t.ends <= now && now - t.ends < 3600000) {
            ring(ctx, 't:' + t.id, (t.label ? t.label + ': ' : '') + 'Time’s up!', clock(t.dur) + ' timer' + (t.by ? ', started by ' + t.by : ''), cfg, function () {
              edit(ctx, function (l) { l.timers = l.timers.filter(function (x) { return x.id !== t.id; }); });
            });
          }
        });
        d.reminders.forEach(function (m) {
          if (m.at <= now && now - m.at < 6 * 3600000) {
            ring(ctx, 'r:' + m.id, 'Reminder', m.text + (m.by ? ' (from ' + m.by + ')' : ''), cfg, function () {
              edit(ctx, function (l) { l.reminders = l.reminders.filter(function (x) { return x.id !== m.id; }); });
            });
          }
        });
        // stopped on another screen: stop here too
        Object.keys(ringing).forEach(function (k) {
          var id = k.slice(2), still = k[0] === 't' ? d.timers.some(function (t) { return t.id === id; }) : d.reminders.some(function (m) { return m.id === id; });
          if (!still) hush(k);
        });
      }
      render();
      ctx.every(tick, 1000);
      var off = ctx.onData(function (kind) { if (kind === 'lists') render(); });
      return { destroy: function () { off(); } };
    }
  });
})();

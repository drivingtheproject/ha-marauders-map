/* Sound and volume for every screen.
 *
 * settings.sound = { volume: 0-100 (70), nightVolume: 0-100 or null (same as day), device: true }
 * All chimes (timers, reminders, alerts) go through one master volume here. On a frame with Fully Kiosk
 * (Advanced Web Settings → Enable JavaScript Interface) the device's own media volume is set too, so the
 * built-in speaker follows the slider; then the app's own level stays at full so the two don't stack.
 * Night volume uses the same hours as 🌙 Night & bedtime (22:00–06:30 by default). */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var S = PH.sound = { preview: null, applied: null };
  var audio = null, master = null;

  function cfg() { return ((PH.App && PH.App.store && PH.App.store.config && PH.App.store.config.settings) || {}).sound || {}; }
  function fullyOk() { return !!(window.fully && typeof window.fully.setAudioVolume === 'function' && cfg().device !== false); }
  S.hasDevice = function () { return !!(window.fully && typeof window.fully.setAudioVolume === 'function'); };

  S.isNight = function (now) {
    var n = ((PH.App && PH.App.store && PH.App.store.config.settings) || {}).night || {};
    return !!(PH.quiet && PH.quiet.inWindow({ from: n.from || '22:00', to: n.to || '06:30' }, now || new Date()));
  };
  // the level the screen should play at right now (0-100)
  S.level = function (now) {
    if (S.preview != null) return S.preview;
    var c = cfg(), day = c.volume == null ? 70 : +c.volume;
    return c.nightVolume != null && c.nightVolume !== '' && S.isNight(now) ? +c.nightVolume : day;
  };
  function gainFor(level) {
    if (fullyOk()) return level > 0 ? 1 : 0;           // the device volume does the work
    var v = Math.max(0, Math.min(100, level)) / 100;
    return v * v;                                     // ears hear loudness roughly squared
  }

  S.ac = function () {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!audio) { audio = new C(); master = audio.createGain(); master.connect(audio.destination); }
    if (audio.state === 'suspended') audio.resume();
    master.gain.value = gainFor(S.level());
    // a running audio engine keeps the frame's small processor busy even in silence: rest it when quiet
    clearTimeout(S._rest);
    S._rest = setTimeout(function () { if (audio && audio.state === 'running') audio.suspend(); }, 30000);
    return audio;
  };
  // where chimes connect (instead of audio.destination)
  S.out = function () { S.ac(); return master; };

  // browsers only allow sound after the screen has been touched once: wake it on the first touch
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { S.ac(); }, { once: true, capture: true }); });

  // set the frame's own speaker volume (Fully Kiosk), only when it changes
  S.apply = function (force) {
    var lv = Math.round(S.level());
    if (master) master.gain.value = gainFor(lv);
    if (!fullyOk() || (!force && S.applied === lv)) return;
    S.applied = lv;
    try { window.fully.setAudioVolume(lv, 3); } catch (e) {}   // 3 = the media / music stream
  };
  setInterval(function () { S.apply(); }, 30000);
  setTimeout(function () { S.apply(true); }, 1500);

  // a short "pip" at a level: the feedback while the slider moves (higher note = louder)
  S.beep = function (level) {
    var a = S.ac();
    if (!a) return;
    if (level != null) { S.preview = level; S.apply(true); }
    if (!(S.level() > 0)) return;
    var now = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = 520 + S.level() * 5;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.35, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g); g.connect(master); o.start(now); o.stop(now + 0.18);
  };

  // a volume slider with sound feedback: onDone(level) when let go
  S.slider = function (value, onDone, opts) {
    opts = opts || {};
    var box = U.el('div', 'ph-vol');
    var ic = U.el('button', 'ph-vol-ic');
    var r = U.el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5; r.value = value == null ? 70 : value;
    var out = U.el('b', 'ph-vol-n');
    var last = -1, t = 0, before = +r.value || 70;
    function show() {
      var v = +r.value;
      out.textContent = v ? v + '%' : 'Off';
      ic.textContent = v === 0 ? '🔇' : v < 35 ? '🔈' : v < 70 ? '🔉' : '🔊';
      box.style.setProperty('--v', v + '%');
    }
    function feel() {
      var v = +r.value, now = Date.now();
      show();
      if (v === last || now - t < 90) return;
      last = v; t = now; S.beep(v);
    }
    function done() { S.preview = null; if (onDone) onDone(+r.value); S.apply(true); }
    r.addEventListener('input', feel);
    r.addEventListener('change', function () { feel(); done(); });
    ic.onclick = function () {
      if (+r.value) { before = +r.value; r.value = 0; } else r.value = before || 70;
      show(); last = -1; feel(); done();
    };
    show();
    box.appendChild(ic); box.appendChild(r); box.appendChild(out);
    if (opts.label) box.insertBefore(U.el('span', 'ph-vol-l', opts.label), ic);
    box.value = function () { return +r.value; };
    return box;
  };

  // save to settings.sound (shared by every screen) and log it
  S.save = function (patch, who) {
    var App = PH.App;
    return App.store.edit('config', function (c) {
      c.settings = Object.assign({}, c.settings);
      c.settings.sound = Object.assign({}, c.settings.sound, patch);
    }, { who: who || 'Someone', what: 'set the volume' + (patch.volume != null ? ' to ' + (patch.volume ? patch.volume + '%' : 'off') : '') + (patch.nightVolume != null ? ' (night ' + patch.nightVolume + '%)' : '') })
      .then(function () { S.apply(true); });
  };
})();

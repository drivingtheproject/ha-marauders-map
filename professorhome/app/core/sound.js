/* Sound and volume for every screen.
 *
 * settings.sound = { volume: 0-100 (70), nightVolume: 0-100 or null (same as day), device: true }
 * All chimes (timers, reminders, alerts) go through one master volume here. On the frame running the
 * ProfessorHome kiosk app (window.ProfessorHomeKiosk) the device's own media volume is set too, so the
 * built-in speaker follows the slider; then the app's own level stays at full so the two don't stack.
 * Night volume uses the same hours as 🌙 Night & bedtime (22:00–06:30 by default). */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var S = PH.sound = { preview: null, applied: null };
  var audio = null, master = null;

  function cfg() { return ((PH.App && PH.App.store && PH.App.store.config && PH.App.store.config.settings) || {}).sound || {}; }
  // the ProfessorHome kiosk app's bridge, when this screen is the frame
  function kiosk() { var K = window.ProfessorHomeKiosk; return K && typeof K.setAudioVolume === 'function' ? K : null; }
  function deviceOk() { return !!(kiosk() && cfg().device !== false); }
  S.hasDevice = function () { return !!kiosk(); };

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
    if (deviceOk()) return level > 0 ? (level < 5 ? level / 5 : 1) : 0;   // the device volume does the work (never below 5 there)
    var v = Math.max(0, Math.min(100, level)) / 100;
    return v * v;                                     // ears hear loudness roughly squared
  }

  // How this screen makes sound (kept per screen, localStorage ph.soundEngine):
  //  'webaudio' (default) plays straight through Web Audio;
  //  'media' renders the same sound off-screen and plays it as a little WAV through an <audio> element, for
  //  screens whose Web Audio output stays silent (some Android tablets / frames).
  S.engine = function () { try { return localStorage.getItem('ph.soundEngine') === 'media' ? 'media' : 'webaudio'; } catch (e) { return 'webaudio'; } };
  S.setEngine = function (e) { try { localStorage.setItem('ph.soundEngine', e === 'media' ? 'media' : 'webaudio'); } catch (x) {} batch = null; };
  var batch = null, player = null;
  function wav(buf) {
    var d = buf.getChannelData(0), n = d.length, end = n;
    while (end > 0 && Math.abs(d[end - 1]) < 1e-4) end--;                 // trim the silent tail
    end = Math.min(n, end + 2400);
    var rate = buf.sampleRate, out = new DataView(new ArrayBuffer(44 + end * 2));
    function str(o, t) { for (var i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); out.setUint32(4, 36 + end * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true);
    out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true);
    out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, end * 2, true);
    for (var i = 0; i < end; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
    return new Blob([out], { type: 'audio/wav' });
  }
  function mediaBatch() {
    if (batch) return batch;
    var O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!O) return null;
    var oc = new O(1, 22050 * 4, 22050), g = oc.createGain();
    g.connect(oc.destination);
    batch = { ac: oc, out: g };
    setTimeout(function () {                                              // everything this tick goes in one sound
      var b = batch; batch = null;
      var lv = S.level(), vol = gainFor(lv);
      if (!(vol > 0)) return;
      var p = b.ac.startRendering(), go = function (buf) {
        if (player && player.src) { try { player.pause(); URL.revokeObjectURL(player.src); } catch (e) {} }
        player = new Audio(URL.createObjectURL(wav(buf)));
        player.volume = Math.min(1, vol);
        var q = player.play(); if (q && q.catch) q.catch(function () {});
      };
      if (p && p.then) p.then(go); else b.ac.oncomplete = function (e) { go(e.renderedBuffer); };
    }, 0);
    return batch;
  }

  S.ac = function () {
    if (S.engine() === 'media') { var mb = mediaBatch(); if (mb) return mb.ac; }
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
  S.out = function () { if (S.engine() === 'media' && mediaBatch()) return batch.out; S.ac(); return master; };
  // for the Sound tab: what this screen's sound is doing
  S.status = function () {
    return { engine: S.engine(), state: audio ? audio.state : 'not started', rate: audio ? audio.sampleRate : null,
      kiosk: S.hasDevice(), level: Math.round(S.level()), applied: S.applied, device: S.deviceVolume() };
  };

  // browsers only allow sound after the screen has been touched once: wake it on the first touch
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { if (S.engine() !== 'media') S.ac(); }, { once: true, capture: true }); });

  // set the frame's own speaker volume (kiosk app), only when it changes
  S.apply = function (force) {
    var lv = Math.round(S.level());
    if (master) master.gain.value = gainFor(lv);
    if (!deviceOk()) return;
    var dev = Math.max(lv, 5);            // never 0 on the device: Android then mutes the media stream for every app; the app's own gain mutes instead
    if (!force && S.applied === dev && S.deviceVolume() !== 0) return;
    S.applied = dev;
    try { kiosk().setAudioVolume(dev, 3); } catch (e) {}   // 3 = the media / music stream, level 0-100
  };
  // what the frame's media volume really is now (kiosk app), or null
  S.deviceVolume = function () {
    var K = kiosk();
    try { return K && typeof K.getAudioVolume === 'function' ? +K.getAudioVolume(3) : null; } catch (e) { return null; }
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
    o.connect(g); g.connect(S.out()); o.start(now); o.stop(now + 0.18);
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

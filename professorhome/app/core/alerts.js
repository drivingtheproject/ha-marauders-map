/* Full-screen alerts from Home Assistant: smoke, gas, a water leak, the doorbell. Every screen shows a big
 * warning (with a live camera picture when one is set) and sounds until someone taps OK.
 * Set in 🔑 → 🚨 Alerts: on by default for every smoke, gas, carbon monoxide and leak sensor; doorbells and
 * any other sensor can be added, each with a camera. Without Home Assistant nothing happens.
 * The doorbell (3.40, 🔑 → ✨ Wall features): settings.doorbell = { on, button (binary_sensor / event / sensor), camera,
 * live (MJPEG, true), lock (lock.x: an Unlock button), open (use lock.open, for door openers), pin (a grown-up's PIN
 * to unlock, true), name, stay (seconds, 90), say (read "Someone's at the door" out loud) }. */
(function () {
  'use strict';
  var U = PH.util;
  var KINDS = {
    smoke: ['🔥', 'Smoke', 'danger'], gas: ['⚠️', 'Gas', 'danger'], carbon_monoxide: ['☠️', 'Carbon monoxide', 'danger'],
    moisture: ['💧', 'Water leak', 'danger'], safety: ['🚨', 'Alarm', 'danger'], doorbell: ['🔔', 'Someone’s at the door', 'door'], other: ['🚨', 'Alert', 'danger']
  };
  var AUTO = ['smoke', 'gas', 'carbon_monoxide', 'moisture'];
  var showing = {}, beat = null, audio = null;

  function all() { return (PH.App.store && PH.App.store.config.settings) || {}; }
  function settings() { return all().alerts || {}; }
  function door() { var d = all().doorbell || {}; return d.on && d.button ? d : null; }
  function doorItem(d) {
    return { entity: d.button, kind: 'doorbell', camera: d.camera, live: d.live !== false, lock: d.lock, open: !!d.open, pin: d.pin !== false,
             name: d.name || 'Front door', stay: +d.stay || 90, say: !!d.say };
  }
  // every watched entity: {entity, kind, camera, name}
  function watched(states) {
    var a = settings(), out = [], seen = {};
    var d = door();
    if (d) { out.push(doorItem(d)); seen[d.button] = 1; }
    (a.items || []).forEach(function (x) { if (x.entity && !seen[x.entity]) { out.push(x); seen[x.entity] = 1; } });
    if (a.auto !== false) Object.keys(states).forEach(function (id) {
      var dc = ((states[id].attributes || {}).device_class) || '';
      if (/^binary_sensor\./.test(id) && AUTO.indexOf(dc) >= 0 && !seen[id]) out.push({ entity: id, kind: dc });
    });
    return out;
  }
  function firing(st, kind) {
    if (!st) return false;
    if (/^event\./.test(st.entity_id)) return false;     // events fire by their time changing (handled below)
    return kind === 'doorbell' ? st.state === 'on' : st.state === 'on' || st.state === 'detected' || st.state === 'wet';
  }
  function tone(danger) {
    audio = PH.sound.ac();
    if (!audio) return;
    var now = audio.currentTime;
    (danger ? [[880, 0], [660, 0.3], [880, 0.6], [660, 0.9]] : [[988, 0], [784, 0.35]]).forEach(function (n) {
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = danger ? 'square' : 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, now + n[1]); g.gain.linearRampToValueAtTime(danger ? 0.15 : 0.3, now + n[1] + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + n[1] + 0.28);
      o.connect(g); g.connect(PH.sound.out()); o.start(now + n[1]); o.stop(now + n[1] + 0.3);
    });
  }
  // live = an MJPEG stream (an <img> plays it), else one still picture
  function cameraUrl(cam, live) {
    var ctx = PH.App.ctx, st = ctx && ctx.state(cam);
    // the token kept on the app server: the picture comes through it (no sign-in here, and no mixed content on https)
    if (((all().hass || {}).shared) && !(PH.Auth && PH.Auth.data) && !PH.App.mock) return '/api/hass/camera/' + cam + (live ? '?stream=1' : '?_=' + Date.now());
    var pic = st && (st.attributes || {}).entity_picture;
    if (!pic) return null;
    if (/^(data:|https?:)/.test(pic)) return pic;
    if (live) return PH.App.hassUrl() + pic.replace('/api/camera_proxy/', '/api/camera_proxy_stream/');
    return PH.App.hassUrl() + pic + (pic.indexOf('?') >= 0 ? '&' : '?') + '_=' + Date.now();
  }
  PH.cameraUrl = cameraUrl;

  function show(w) {
    var key = w.entity;
    if (showing[key]) return;
    var ctx = PH.App.ctx, st = ctx.state(w.entity), k = KINDS[w.kind] || KINDS.other;
    var where = w.name || U.name(st, w.entity);
    if (PH.night) PH.night.wake(5);
    var back = U.el('div', 'al-back ' + k[2]), box = U.el('div', 'al-box');
    box.appendChild(U.el('div', 'al-icon', k[0]));
    box.appendChild(U.el('h1', null, w.kind === 'doorbell' ? k[1] : k[1] + '!'));
    box.appendChild(U.el('p', 'al-where', where));
    var img = null, camT = null;
    if (w.camera) {
      img = U.el('img', 'al-cam'); img.alt = '';
      var load = function () { var u = cameraUrl(w.camera); if (u) img.src = u; };
      var still = function () { img.onerror = null; load(); clearInterval(camT); camT = setInterval(load, 2000); };
      var live = w.live && cameraUrl(w.camera, true);
      if (live) { img.onerror = still; img.src = live; } else still();
      box.appendChild(img);
    }
    var btns = U.el('div', 'al-doorbtns');
    // the doorbell: let them in from here
    if (w.lock) {
      var lockSt = U.el('p', 'al-lock'), unl = U.el('button', 'ph-btn al-unlock', w.open ? '🚪 Open the door' : '🔓 Unlock the door');
      var lockText = function () {
        var l = ctx.state(w.lock);
        lockSt.textContent = !l ? '' : l.state === 'locked' ? '🔒 Locked' : l.state === 'unlocked' ? '🔓 Unlocked' : l.state === 'open' ? '🚪 Open' : l.state;
        unl.textContent = l && l.state === 'unlocked' && !w.open ? '🔒 Lock it again' : (w.open ? '🚪 Open the door' : '🔓 Unlock the door');
      };
      lockText();
      var lockT = setInterval(lockText, 1000);
      unl.onclick = function () {
        var l = ctx.state(w.lock), relock = l && l.state === 'unlocked' && !w.open;
        var who = relock || !w.pin ? Promise.resolve(ctx.me || { name: 'Someone' }) : PH.family.grownUp(ctx, (w.open ? 'Open ' : 'Unlock ') + where + '?');
        who.then(function (g) {
          if (!g) return;
          var svc = relock ? 'lock' : w.open ? 'open' : 'unlock';
          ctx.call('lock', svc, {}, { entity_id: w.lock }).then(function () {
            PH.toast(relock ? 'Locked' : w.open ? 'Opening the door' : 'Unlocked');
            ctx.store.log(g.name, (relock ? 'locked ' : w.open ? 'opened ' : 'unlocked ') + where + ' from the doorbell');
            ctx.fire('professorhome_door', { action: svc, door: w.lock, by: g.name });
          }, function () {});
        });
      };
      box.appendChild(lockSt);
      btns.appendChild(unl);
    }
    var ok = U.el('button', 'ph-btn al-ok' + (w.lock ? ' ghost' : ''), w.kind === 'doorbell' ? (w.lock ? 'Close' : 'OK') : 'I’ve seen it');
    btns.appendChild(ok);
    box.appendChild(btns);
    back.appendChild(box);
    document.body.appendChild(back);
    var danger = k[2] === 'danger', started = Date.now();
    if (settings().sound !== false) tone(danger);
    var t = setInterval(function () {
      if (!danger && Date.now() - started > 8000) return;
      if (settings().sound !== false) tone(danger);
    }, danger ? 1400 : 4000);
    if (w.say && PH.assistant && PH.assistant.read) setTimeout(function () { PH.assistant.read('Someone is at the ' + where.toLowerCase() + '.'); }, 1200);
    var auto = null;
    function close() {
      clearInterval(t); if (camT) clearInterval(camT); if (lockT) clearInterval(lockT); clearTimeout(auto);
      if (img) { img.onerror = null; img.src = ''; }       // ends the live stream
      back.remove(); delete showing[key];
    }
    showing[key] = close;
    ok.onclick = close;
    if (!danger) auto = setTimeout(close, (w.stay || 90) * 1000);   // the doorbell goes away by itself (a minute and a half)
    ctx.store.edit('activity', function () {}, { who: 'Home Assistant', what: k[1] + ' · ' + where });
  }

  var last = {};
  PH.alerts = {
    KINDS: KINDS,
    check: function (changed) {
      var ctx = PH.App.ctx;
      if (!ctx) return;
      var states = ctx.states;
      watched(states).forEach(function (w) {
        if (changed && changed.indexOf(w.entity) < 0) return;
        var st = states[w.entity];
        if (!st) return;
        // an event entity (a doorbell press): its state is the time of the last press
        if (/^event\./.test(w.entity)) {
          if (last[w.entity] && last[w.entity] !== st.state && Date.now() - Date.parse(st.state) < 60000) show(w);
          last[w.entity] = st.state;
          return;
        }
        var on = firing(st, w.kind);
        if (on && !last[w.entity]) show(w);
        if (!on && showing[w.entity] && w.kind !== 'doorbell') { /* cleared: keep it up until someone taps OK */ }
        last[w.entity] = on;
      });
    },
    // the first time states arrive: remember what is already on, so an old leak doesn't pop up on every reload
    prime: function () {
      var ctx = PH.App.ctx;
      if (!ctx) return;
      watched(ctx.states).forEach(function (w) {
        var st = ctx.states[w.entity];
        last[w.entity] = /^event\./.test(w.entity) ? (st && st.state) : firing(st, w.kind);
        if (last[w.entity] === true && w.kind !== 'doorbell') show(w);   // already smoking or leaking: say so
      });
    },
    test: function (kind) {
      var d = all().doorbell || {};
      if (kind === 'doorbell' && d.button) { var x = doorItem(d); x.entity = 'test.doorbell'; show(x); return; }
      show({ entity: 'test.' + kind, kind: kind, name: 'This is only a test' });
    }
  };
})();

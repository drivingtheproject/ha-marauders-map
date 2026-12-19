/* Night mode and screen sleep.
 *
 * settings.night = { on, from: '22:00', to: '06:30', look: 'clock' | 'black', idleMin (1), motion: [entity ids],
 *                    wakeMin (2), daySleepMin (0 = only at night), backlight (turn the screen off: ProfessorHome kiosk app or Fully Kiosk), dim (true) }
 * At night, after idleMin untouched, the frame goes to a dim clock (or black). A touch, or one of the motion sensors,
 * wakes it for wakeMin. With daySleepMin and motion sensors it also sleeps in the day when nobody is around. */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var N = PH.night = { lastTouch: Date.now(), lastMotion: 0, wakeUntil: 0, el: null, forced: false };

  function cfg() { return ((PH.App.store && PH.App.store.config.settings) || {}).night || {}; }
  N.isNight = function (now) { var c = cfg(); return !!(c.on && PH.quiet.inWindow({ from: c.from || '22:00', to: c.to || '06:30' }, now || new Date())); };

  // The screen itself: the ProfessorHome kiosk app (a dark screen that a tap wakes), else Fully Kiosk's JavaScript Interface.
  N.device = function () {
    var K = window.ProfessorHomeKiosk, f = window.fully, v = '';
    if (K && K.turnScreenOn) { try { v = K.getKioskVersion ? String(K.getKioskVersion()) : ''; } catch (e) {} return { kind: 'kiosk', version: v, api: K }; }
    if (f && f.turnScreenOff) return { kind: 'fully', api: f };
    return null;
  };
  function screen(on) {
    var d = N.device();
    if (!d) return false;
    try {
      if (on) d.api.turnScreenOn();
      else if (d.api.turnScreenDark) d.api.turnScreenDark();   // kiosk 1.6.0+: a tap wakes it, whatever its settings say
      else d.api.turnScreenOff(true);
      return true;
    } catch (e) { return false; }
  }
  function fully(on) { if (cfg().backlight) screen(on); }

  // The kiosk (or Fully) woke the screen itself, from a tap on the dark screen or its own motion sensor:
  // take the night screen away too, so the next tap reaches the page.
  N.deviceWoke = function () { if (N.el) N.wake(); };
  (function bindWake() {
    var d = N.device();
    if (d && d.api.bind) { try { d.api.bind('screenOn', 'window.PH && PH.night && PH.night.deviceWoke()'); } catch (e) {} }
  })();

  N.sleep = function () {
    if (N.el) return;
    var c = cfg();
    var s = N.el = U.el('div', 'ph-night ' + (c.look === 'black' ? 'black' : 'clock'));
    var clock = U.el('div', 'ph-night-clock');
    s.appendChild(clock);
    function tick() {
      var d = new Date(), ctx = PH.App.ctx || {};
      clock.innerHTML = '<b>' + U.time(d, ctx.locale, ctx.hour12) + '</b><span>' + d.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' }) + '</span>';
    }
    tick(); N._t = setInterval(tick, 15000);
    // the clock creeps around a little so nothing burns into the panel
    N._m = setInterval(function () { clock.style.transform = 'translate(' + (Math.random() * 16 - 8) + 'vw,' + (Math.random() * 16 - 8) + 'vh)'; }, 60000);
    s.addEventListener('click', function () { N.wake(); });
    if (PH.saver) PH.saver.stop();
    document.body.appendChild(s);
    fully(false);
  };
  N.wake = function (forMin) {
    N.lastTouch = Date.now();
    N.forced = false;
    if (forMin) N.wakeUntil = Date.now() + forMin * 60000;
    fully(true);
    if (!N.el) return;
    clearInterval(N._t); clearInterval(N._m);
    N.el.remove(); N.el = null;
  };
  N.test = function () { N.forced = true; N.sleep(); };
  // 💤 button: on the kiosk app (or Fully) turn the backlight off now; a tap wakes it.
  // In a plain browser, show the black night screen instead; a tap wakes it.
  N.sleepNow = function () {
    if (screen(false)) return;
    N.forced = true; N.sleep();
    if (N.el) { N.el.className = 'ph-night black'; }
  };

  // touches keep it awake
  ['touchstart', 'mousedown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (!N.el || !N.el.contains(e.target)) N.lastTouch = Date.now(); }, { passive: true, capture: true });
  });

  // motion from Home Assistant
  N.states = function (changed) {
    var c = cfg(), ids = c.motion || [];
    if (!ids.length || !PH.App.ctx) return;
    var on = ids.some(function (id) { var s = PH.App.ctx.state(id); return s && s.state === 'on' && (!changed || changed.indexOf(id) >= 0); });
    if (!on) return;
    N.lastMotion = Date.now();
    if (N.el) N.wake(+c.wakeMin || 2);
  };

  N.tick = function () {
    var c = cfg(), now = Date.now();
    document.documentElement.classList.toggle('ph-dim', !!(c.on && c.dim !== false && N.isNight()));
    if (N.forced) return;
    if (!c.on) { if (N.el) N.wake(); return; }
    if (document.querySelector('.al-back,.ph-admin,.ph-designing,.gm-back,.ph-pop,.ph-brief')) return;   // an alert, the grown-ups, a game, a message
    if (now < N.wakeUntil) return;
    var idle = (now - N.lastTouch) / 60000;
    var motion = (c.motion || []).length, still = motion ? (now - N.lastMotion) / 60000 : Infinity;
    var want = (N.isNight() && idle >= (+c.idleMin || 1) && still >= (+c.wakeMin || 2)) ||
      (+c.daySleepMin > 0 && motion && idle >= +c.daySleepMin && still >= +c.daySleepMin);
    if (want) N.sleep();
    else if (N.el) N.wake();
  };
  setInterval(N.tick, 15000);
})();

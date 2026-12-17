/* Parental lock for the whole app (core/lock.js).
 * settings.appLock = { on, after, entity }
 *   on     : every screen starts locked; a parent's PIN opens it (then it stays open on that screen)
 *   after  : minutes without a touch before an opened screen locks again (0 = stays open), only with `on`
 *   entity : a Home Assistant switch/input_boolean. Turning it ON locks every screen, OFF unlocks them all,
 *            so a parent can lock the frame from HA, the phone app or an automation. Locking or unlocking
 *            on a screen also flips it (input_boolean / switch), so HA stays in step.
 * A parent can also lock from the side menu (🔒) or the Grown-ups' Room. While locked the screen shows only a
 * lock card; safety alerts and the night clock still show over it. This screen's state: localStorage ph.lockState. */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var L = PH.lock = { el: null, lastTouch: Date.now(), asking: false };

  function cfg() { var App = PH.App; return ((App && App.store && App.store.config && App.store.config.settings) || {}).appLock || {}; }
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    catch (e) { L._m = L._m || {}; if (v === undefined) return L._m[k] || null; L._m[k] = v; }
    return null;
  }
  // in use at all: always-locked, or locked from Home Assistant
  L.on = function () { var c = cfg(); return !!(c.on || c.entity); };

  L.locked = function () {
    var c = cfg(), st = ls('ph.lockState');
    if (!L.on()) return false;
    if (st === 'locked') return true;
    if (st === 'open') return !!(c.on && +c.after > 0 && Date.now() - L.lastTouch > +c.after * 60000);
    return !!c.on;                                   // never opened on this screen yet
  };

  // tell Home Assistant (input_boolean / switch) so its entity matches; quiet when HA isn't there
  function syncHa(lockIt) {
    var c = cfg(), ctx = PH.App && PH.App.ctx, id = c.entity;
    if (!id || !ctx || !ctx.state || !ctx.call) return;
    var dom = id.split('.')[0], st = ctx.state(id);
    if (['input_boolean', 'switch'].indexOf(dom) < 0 || !st) return;
    if ((st.state === 'on') === lockIt) return;
    L.seen = lockIt ? 'on' : 'off'; ls('ph.lockSeen', L.seen);   // our own change: don't act on it again
    ctx.call(dom, lockIt ? 'turn_on' : 'turn_off', {}, { entity_id: id }, false, true).catch(function () {});
  }

  L.markOpen = function () { L.lastTouch = Date.now(); ls('ph.lockState', 'open'); L.check(); };
  L.open = function () { L.markOpen(); syncHa(false); };
  L.lockNow = function () { ls('ph.lockState', 'locked'); if (PH.family) PH.family.session = null; syncHa(true); L.check(); };

  L.unlock = function () {
    var App = PH.App, ctx = App && App.ctx;
    if (L.asking || !ctx) return;
    L.asking = true;
    PH.family.session = null;            // always ask: an earlier grown-up sign-in doesn't open the lock
    // any parent's PIN (or the starter PIN 1234 before there are parents)
    PH.family.grownUp(ctx, '🔒 Unlock', true).then(function (m) {
      L.asking = false;
      if (m) L.open();
    }, function () { L.asking = false; });
  };

  // Home Assistant's entity: act when it changes (also after a reload, against the last state this screen saw)
  function watchHa() {
    var c = cfg(), ctx = PH.App && PH.App.ctx;
    if (!c.entity || !ctx || !ctx.state) return;
    var st = ctx.state(c.entity), now = st && st.state;
    if (now !== 'on' && now !== 'off') return;      // not loaded yet, or unavailable: change nothing
    if (L.seen == null) L.seen = ls('ph.lockSeen');
    if (now === L.seen) return;
    L.seen = now; ls('ph.lockSeen', now);
    if (now === 'on') { ls('ph.lockState', 'locked'); if (PH.family) PH.family.session = null; }
    else { L.lastTouch = Date.now(); ls('ph.lockState', 'open'); }
  }

  function show() {
    if (L.el) return;
    var App = PH.App;
    // nothing else stays open behind the lock
    ['.gm-back', '.ph-admin', '.ph-party'].forEach(function (s) { var e = document.querySelector(s); if (e) e.remove(); });
    var el = L.el = U.el('div', 'ph-lock');
    var card = U.el('div', 'ph-lock-card');
    card.appendChild(U.el('div', 'ph-lock-house', (App && App.houseName && App.houseName()) || 'ProfessorHome'));
    var clock = U.el('div', 'ph-lock-clock');
    card.appendChild(clock);
    card.appendChild(U.el('div', 'ph-lock-icon', '🔒'));
    card.appendChild(U.el('p', 'ph-lock-text', 'Locked. A grown-up’s PIN opens it.'));
    card.appendChild(U.el('button', 'ph-btn ph-lock-btn', 'Unlock'));
    el.appendChild(card);
    el.addEventListener('click', function () { L.unlock(); });
    function tick() {
      var d = new Date(), ctx = (App && App.ctx) || {};
      clock.textContent = U.time ? U.time(d, ctx.locale, ctx.hour12) : d.toLocaleTimeString();
    }
    tick(); L._t = setInterval(tick, 15000);
    document.body.appendChild(el);
  }
  function hide() {
    if (!L.el) return;
    clearInterval(L._t);
    L.el.remove(); L.el = null;
  }
  L.check = function () {
    var App = PH.App;
    if (!App || !App.store || !App.store.config) return;
    watchHa();
    if (L.locked()) show(); else hide();
    document.documentElement.classList.toggle('ph-locked', !!L.el);
  };

  // touches on an open app keep it open
  ['pointerdown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (!L.el) L.lastTouch = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(L.check, 2000);
  setTimeout(L.check, 300);
})();

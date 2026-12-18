/* Pop-ups that come to the whole family: new messages (from a screen, a phone at ?send, or Home Assistant via
 * POST /api/message) and the bin-night reminder. Both chime, both wait for the screen to be awake.
 *
 * settings.messages = { popup (true), chime (true), stay (minutes, 10), nightQuiet (true: at night they wait
 *                       quietly until morning, unless marked urgent) }
 * settings.binsRemind = { on, at ('19:00'), speak (read it out), chime (true) }
 * activity.binsOut = { day: collection day, by, at }: someone tapped "They're out", so no screen asks again.
 * What this screen has already shown is kept on it (localStorage ph.msgSeen, ph.binRemind). */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util, D = PH.data;
  var P = PH.popups = {};

  function App() { return PH.App; }
  function settings() { var a = App(); return (a && a.store && a.store.config && a.store.config.settings) || {}; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function busy() {
    return !!(document.querySelector('.ph-admin,.al-back,.ph-designing,.ph-brief,.ph-party,.ph-sendroot,.gm-back,.ph-modal-back') || App().draft || (PH.lock && PH.lock.el));
  }
  function nightNow() { return !!(PH.night && PH.night.isNight && PH.night.isNight()); }

  // a soft "ding-dong-ding"
  P.chime = function () {
    var ac = PH.sound && PH.sound.ac && PH.sound.ac();
    if (!ac) return;
    var now = ac.currentTime, out = PH.sound.out();
    [[784, 0], [988, 0.22], [1175, 0.44]].forEach(function (n) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, now + n[1]); g.gain.linearRampToValueAtTime(0.28, now + n[1] + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + n[1] + 0.9);
      o.connect(g); g.connect(out); o.start(now + n[1]); o.stop(now + n[1] + 1);
    });
  };

  // one pop-up card at a time: { icon, title, body (node), buttons: [{label, cls, fn}], stay (minutes) }
  var open = null;
  function pop(o) {
    if (open) open.close();
    if (PH.saver) PH.saver.stop();
    var back = U.el('div', 'ph-pop'), card = U.el('div', 'pp-card parchment');
    card.appendChild(U.el('div', 'pp-icon', o.icon));
    card.appendChild(U.el('h2', null, o.title));
    if (o.body) card.appendChild(o.body);
    var row = U.el('div', 'pp-btns');
    var me = { close: close };
    (o.buttons || []).forEach(function (b) {
      var x = U.el('button', 'ph-btn ' + (b.cls || ''), b.label);
      x.onclick = function () { if (b.fn(me) !== false) close(); };
      row.appendChild(x);
    });
    card.appendChild(row);
    back.appendChild(card);
    document.body.appendChild(back);
    var t = setTimeout(function () { close(true); }, Math.max(1, o.stay || 10) * 60000);
    function close(timedOut) {
      clearTimeout(t);
      if (open !== me) return;
      open = null; back.remove();
      if (o.onClose) o.onClose(timedOut === true);
    }
    open = me;
    return me;
  }
  P.pop = pop;

  // ── messages ──
  function msgCfg() { var m = settings().messages || {}; return m; }
  var played = null;
  function showNotes(list) {
    var c = msgCfg(), ctx = App().ctx;
    var body = U.el('div', 'pp-notes');
    list.slice(-3).forEach(function (n) {
      var note = U.el('div', 'pp-note');
      note.style.background = n.color || '#fff3a8';
      if (n.text) note.appendChild(U.el('p', 'pp-text', n.text));
      if (n.audio) {
        var b = U.el('button', 'ph-btn small', '▶ Play the voice note' + (n.secs ? ' (' + n.secs + ' s)' : ''));
        b.onclick = function () {
          if (played) played.pause();
          played = new Audio(n.audio);
          var lv = PH.sound ? PH.sound.level() / 100 : 0.7;
          played.volume = Math.max(0.05, Math.min(1, lv * lv));
          played.play().catch(function () { PH.toast('Could not play it'); });
        };
        note.appendChild(b);
      }
      var m = n.to && D.member(App().store.config, n.to);
      note.appendChild(U.el('small', 'pp-by', '— ' + (n.by || 'Someone') + (m ? ' → for ' + (m.nick || m.name) : '')));
      body.appendChild(note);
    });
    if (list.length > 3) body.appendChild(U.el('p', 'ph-muted', '+' + (list.length - 3) + ' more on the message board'));
    var top = list[list.length - 1];
    var forM = top.to && D.member(App().store.config, top.to);
    var newest = Math.max.apply(null, list.map(function (n) { return n.at; }));
    pop({ icon: top.urgent ? '❗' : '💌', title: forM ? 'A message for ' + (forM.nick || forM.name) : list.length > 1 ? list.length + ' new messages' : 'New message',
      body: body, stay: +c.stay || 10,
      buttons: [{ label: 'Got it', fn: function () { ls('ph.msgSeen', String(newest)); } }],
      onClose: function () { if (played) { played.pause(); played = null; } ls('ph.msgSeen', String(newest)); } });
    if (c.chime !== false) P.chime();
    if (ctx && ctx.fire) ctx.fire('professorhome_message', { by: top.by, text: top.text || '(voice note)', to: forM ? forM.name : '' });
  }
  P.messages = function () {
    var a = App(), c = msgCfg();
    if (!a.store || !a.store.lists || c.popup === false) return;
    var notes = (a.store.lists.notes || []);
    var seen = +ls('ph.msgSeen') || 0;
    if (!seen) { ls('ph.msgSeen', String(Date.now())); return; }   // a new screen: start from now
    var fresh = notes.filter(function (n) { return n.at > seen && n.screen !== PH.clientId && Date.now() - n.at < 12 * 3600000; })
      .sort(function (x, y) { return x.at - y.at; });
    if (!fresh.length || open || busy()) return;
    var urgent = fresh.some(function (n) { return n.urgent; });
    if (!urgent && c.nightQuiet !== false && nightNow()) return;        // waits for the morning
    if (PH.night && PH.night.el) { if (!urgent && c.nightQuiet !== false) return; PH.night.wake(3); }
    showNotes(fresh);
  };

  // ── bin night ──
  function binCfg() { return settings().binsRemind || {}; }
  function hm(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : 19 * 60; }
  P.binsDue = function (ctx) {
    var now = new Date(), t = now.getHours() * 60 + now.getMinutes(), at = hm(binCfg().at || '19:00');
    var out = ((ctx.store.activity || {}).binsOut) || {};
    return PH.bins.upcoming(ctx).filter(function (u) {
      if (out.day === D.dayKey(u.date)) return false;                     // already out
      return (u.days === 1 && t >= at) || (u.days === 0 && t < 9 * 60);   // the evening before, or first thing that morning
    });
  };
  P.binsOut = function (ctx, due, who) {
    var day = D.dayKey(due[0].date);
    return ctx.store.edit('activity', function (a) { a.binsOut = { day: day, by: who, at: Date.now() }; },
      { who: who, what: 'put the bins out (' + due.map(function (u) { return u.bin.name; }).join(', ') + ')' });
  };
  P.bins = function () {
    var a = App(), c = binCfg(), ctx = a.ctx;
    // someone put them out (on any screen): this one stops asking
    if (open && open.kind === 'bins' && ctx && !P.binsDue(ctx).length) open.close();
    if (!c.on || !ctx || !PH.bins || open || busy()) return;
    if (PH.night && PH.night.el) return;                                  // asleep: ask when someone is about
    if ((+ls('ph.binSnooze') || 0) > Date.now()) return;
    var due = P.binsDue(ctx);
    if (!due.length) return;
    var key = D.dayKey() + ':' + D.dayKey(due[0].date);
    if (ls('ph.binRemind') === key && !(+ls('ph.binSnooze'))) return;
    ls('ph.binRemind', key); ls('ph.binSnooze', '0');
    var names = due.map(function (u) { return u.bin.name; }), tonight = due[0].days === 1;
    var body = U.el('div', 'pp-bins');
    due.forEach(function (u) {
      var r = U.el('div', 'pp-bin');
      var i = U.el('span', 'pp-binicon', u.bin.icon || '🗑'); if (u.bin.color) i.style.background = u.bin.color;
      r.appendChild(i); r.appendChild(U.el('b', null, u.bin.name));
      body.appendChild(r);
    });
    body.appendChild(U.el('p', 'ph-muted', tonight ? 'Collected tomorrow. Put them out tonight.' : 'Collected today!'));
    var bp = pop({ icon: '🗑', title: tonight ? 'Bin night!' : 'Bins go out this morning!', body: body, stay: 15,
      buttons: [
        { label: '✅ They’re out', fn: function () { var me = ctx.me; P.binsOut(ctx, due, me ? (me.nick || me.name) : 'Someone'); } },
        { label: 'Remind me in 30 min', cls: 'ghost', fn: function () { ls('ph.binSnooze', String(Date.now() + 30 * 60000)); } }
      ] });
    bp.kind = 'bins';
    if (c.chime !== false) P.chime();
    if (c.speak && PH.assistant && PH.assistant.read) setTimeout(function () { PH.assistant.read((tonight ? 'Bin night! ' : 'The bins go out this morning. ') + 'The ' + names.join(' and the ').toLowerCase() + (names.length > 1 ? ' bins.' : ' bin.')); }, 1500);
  };
  // the snoozed reminder comes back once its time is up
  function snoozed() { var s = +ls('ph.binSnooze') || 0; return s && s <= Date.now(); }

  P.tick = function () {
    try { P.messages(); } catch (e) { console.error(e); }
    try {
      if (snoozed()) { ls('ph.binRemind', ''); ls('ph.binSnooze', '0'); }
      P.bins();
    } catch (e) { console.error(e); }
  };
  setInterval(P.tick, 5000);
})();

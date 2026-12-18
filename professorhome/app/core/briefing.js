/* Morning briefing: the first time the frame wakes up in the morning (a touch, motion, or the night screen
 * ending), it shows the day at a glance: the weather, what is on the calendar, the kids' tasks, the bins and
 * new messages, and reads it out loud (Home Assistant's voice when it is connected, else the browser's).
 * Once a day on each screen. Works without Home Assistant (no voice from HA, nothing else missing).
 *
 * settings.briefing = { on, from ('06:00'), to ('10:00'), speak (true), stay (minutes, 3),
 *                       when: 'wake' (first sign of life in the window) | 'time' (at "from", awake or not),
 *                       show: { weather, calendar, tasks, bins, messages, birthdays } (all true) }
 * The 'briefing' card shows the same thing on a page, with a Read it button. */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util, D = PH.data;
  var B = PH.briefing = { el: null };

  function cfg() { return ((PH.App.store && PH.App.store.config.settings) || {}).briefing || {}; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function on(key) { var s = cfg().show || {}; return s[key] !== false; }
  function midnight(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  B.inWindow = function (now) { var c = cfg(); return !!PH.quiet.inWindow({ from: c.from || '06:00', to: c.to || '10:00' }, now || new Date()); };

  function greeting(d) { var h = d.getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function list(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  // everything for today: { weather, events, kids, bins, notes, birthdays }; each part may be missing
  B.gather = function (ctx) {
    var out = {}, now = new Date(), start = midnight(now), end = new Date(start.getTime() + 86400000);
    var jobs = [];
    if (on('weather') && ctx.server.weather) jobs.push(ctx.server.weather().then(function (w) { out.weather = w; }, function () {}));
    if (on('calendar') && PH.cal) {
      jobs.push(Promise.all(PH.cal.sources(ctx).map(function (s) { return PH.cal.fetch(ctx, s, start, end).catch(function () { return []; }); })).then(function (r) {
        out.events = [].concat.apply([], r).filter(function (e) { return e.start < end && e.end > start; })
          .sort(function (a, b) { return (b.allDay - a.allDay) || (a.start - b.start); });
      }));
    }
    if (on('tasks')) {
      var day = D.dayKey(), act = ctx.store.activity, conf = ctx.store.config;
      out.kids = PH.family.members(ctx, 'kids').map(function (m) {
        var due = D.tasksFor(conf, act, m.id, day);
        var left = due.filter(function (t) { var s = D.status(act, day, t.id, m.id); return !s || s.state !== 'done'; });
        return { member: m, total: due.length, left: left, streak: D.streak(conf, act, m.id) };
      }).filter(function (k) { return k.total; });
    }
    if (on('bins') && PH.bins) out.bins = PH.bins.upcoming(ctx).filter(function (u) { return u.days <= 1; });
    if (on('messages')) {
      out.notes = (((ctx.store.lists || {}).notes) || []).filter(function (n) { return Date.now() - n.at < 24 * 3600000; })
        .sort(function (a, b) { return b.at - a.at; });
    }
    if (on('birthdays')) {
      var md = ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
      out.birthdays = PH.family.members(ctx).filter(function (m) { return m.birthday && String(m.birthday).slice(5, 10) === md; });
    }
    return Promise.all(jobs).then(function () { return out; });
  };

  // what to read out loud
  B.speech = function (ctx, g) {
    var d = new Date(), parts = [];
    parts.push(greeting(d) + '! It’s ' + d.toLocaleDateString('en-GB', { weekday: 'long' }) + ' the ' + ordinal(d.getDate()) + ' of ' + d.toLocaleDateString('en-GB', { month: 'long' }) + '.');
    (g.birthdays || []).forEach(function (m) { parts.push('Happy birthday, ' + (m.nick || m.name) + '!'); });
    var w = g.weather;
    if (w && w.daily) {
      var cur = w.current || {}, dd = w.daily, sky = PH.weatherSky(cur.weather_code != null ? cur.weather_code : dd.weather_code[0]);
      var s = 'It’s ' + (cur.temperature_2m != null ? Math.round(cur.temperature_2m) + ' degrees and ' : '') + sky[1].toLowerCase() +
        ', going up to ' + Math.round(dd.temperature_2m_max[0]) + ' today.';
      if (dd.precipitation_probability_max && dd.precipitation_probability_max[0] >= 50) s += ' Rain is likely, so take an umbrella.';
      parts.push(s);
    }
    if (g.events) {
      if (!g.events.length) parts.push('Nothing on the calendar today.');
      else parts.push('On the calendar: ' + list(g.events.slice(0, 5).map(function (e) {
        return e.title + (e.allDay ? '' : ' at ' + U.time(e.start, 'en-GB', ctx.hour12 !== false));
      })) + '.');
    }
    if (g.kids && g.kids.length) {
      parts.push(list(g.kids.map(function (k) { var n = k.left.length; return (k.member.nick || k.member.name) + (n ? ' has ' + n + ' task' + (n > 1 ? 's' : '') : ' is all done'); })) + '.');
      g.kids.forEach(function (k) { if (k.streak >= 3) parts.push((k.member.nick || k.member.name) + ' is on a ' + k.streak + ' day streak!'); });
    }
    (g.bins || []).forEach(function (u) { parts.push('The ' + u.bin.name.toLowerCase() + (u.days === 0 ? ' bin goes out today.' : ' bin goes out tonight.')); });
    if (g.notes && g.notes.length) parts.push('There ' + (g.notes.length > 1 ? 'are ' + g.notes.length + ' new messages' : 'is a new message') + ' on the board.');
    parts.push('Have a lovely day!');
    return parts.join(' ');
  };

  // the briefing drawn into `box` (full = the big pop-up)
  B.render = function (ctx, box, g, full) {
    box.textContent = '';
    var d = new Date();
    var head = U.el('div', 'bf-head');
    var hello = U.el('div', 'bf-hello');
    hello.appendChild(U.el('h1', null, greeting(d) + (full ? ', ' + PH.App.houseName() : '') + (full ? '!' : '')));
    hello.appendChild(U.el('p', null, d.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' })));
    head.appendChild(hello);
    var w = g.weather;
    if (w && w.daily) {
      var cur = w.current || {}, dd = w.daily, sky = PH.weatherSky(cur.weather_code != null ? cur.weather_code : dd.weather_code[0]);
      var wx = U.el('div', 'bf-weather');
      wx.appendChild(U.el('span', 'bf-sky', sky[0]));
      var t = U.el('div');
      t.appendChild(U.el('b', null, (cur.temperature_2m != null ? Math.round(cur.temperature_2m) + '°' : '') + ' ' + sky[1]));
      t.appendChild(U.el('small', null, '↑ ' + Math.round(dd.temperature_2m_max[0]) + '°  ↓ ' + Math.round(dd.temperature_2m_min[0]) + '°' +
        (dd.precipitation_probability_max ? '  ☔ ' + dd.precipitation_probability_max[0] + '%' : '')));
      wx.appendChild(t);
      head.appendChild(wx);
    }
    box.appendChild(head);
    var grid = U.el('div', 'bf-grid');
    function sec(icon, title) { var s = U.el('section', 'bf-sec'); s.appendChild(U.el('h3', null, icon + ' ' + title)); grid.appendChild(s); return s; }
    if (g.birthdays && g.birthdays.length) {
      var bs = sec('🎂', 'Birthdays');
      g.birthdays.forEach(function (m) { bs.appendChild(U.el('p', 'bf-big', 'Happy birthday, ' + (m.nick || m.name) + '!')); });
    }
    if (g.events) {
      var cs = sec('📅', 'Today');
      if (!g.events.length) cs.appendChild(U.el('p', 'ph-muted', 'Nothing on the calendar.'));
      g.events.slice(0, full ? 7 : 4).forEach(function (e) {
        var r = U.el('div', 'bf-ev');
        r.appendChild(U.el('span', 'bf-time', e.allDay ? 'All day' : U.time(e.start, ctx.locale, ctx.hour12)));
        r.appendChild(U.el('span', null, e.title));
        if (e.src && e.src.color) r.style.borderColor = e.src.color;
        cs.appendChild(r);
      });
    }
    if (g.kids && g.kids.length) {
      var ks = sec('🧹', 'Kids’ tasks');
      g.kids.forEach(function (k) {
        var r = U.el('div', 'bf-kid');
        r.appendChild(PH.family.avatar(ctx, k.member, 34));
        var tx = U.el('div', 'bf-kidtext');
        tx.appendChild(U.el('b', null, (k.member.nick || k.member.name) + (k.streak >= 2 ? '  🔥' + k.streak : '')));
        tx.appendChild(U.el('small', null, k.left.length ? k.left.slice(0, 3).map(function (t) { return U.icon(t.icon, '•') + ' ' + t.title; }).join('   ') + (k.left.length > 3 ? '   +' + (k.left.length - 3) : '') : 'All done! 🎉'));
        r.appendChild(tx);
        r.appendChild(U.el('span', 'bf-count', (k.total - k.left.length) + '/' + k.total));
        ks.appendChild(r);
      });
    }
    if (g.bins && g.bins.length) {
      var bn = sec('🗑', 'Bins');
      g.bins.forEach(function (u) { bn.appendChild(U.el('p', 'bf-big', (u.bin.icon || '🗑') + ' ' + u.bin.name + (u.days === 0 ? ' today' : ' out tonight'))); });
    }
    if (g.notes && g.notes.length) {
      var ns = sec('💌', 'Messages');
      g.notes.slice(0, 3).forEach(function (n) { ns.appendChild(U.el('p', 'bf-note', (n.audio ? '🎙 Voice note' : '“' + n.text + '”') + ' — ' + (n.by || '?'))); });
    }
    if (!grid.children.length) grid.appendChild(U.el('p', 'ph-muted', 'Nothing else today. Have a lovely day!'));
    box.appendChild(grid);
  };

  B.open = function (opts) {
    opts = opts || {};
    var ctx = PH.App.ctx;
    if (!ctx || B.el) return;
    if (PH.saver) PH.saver.stop();
    if (PH.night && PH.night.el) PH.night.wake(+cfg().stay || 3);
    var back = B.el = U.el('div', 'ph-brief'), card = U.el('div', 'bf-card parchment'), body = U.el('div', 'bf-body');
    body.appendChild(U.el('p', 'ph-muted', 'Getting today ready…'));
    card.appendChild(body);
    var foot = U.el('div', 'bf-foot');
    var again = U.el('button', 'ph-btn ghost', '🔊 Read it out'), done = U.el('button', 'ph-btn', 'Let’s go!');
    foot.appendChild(again); foot.appendChild(done);
    card.appendChild(foot);
    back.appendChild(card);
    document.body.appendChild(back);
    var text = '', t = setTimeout(close, Math.max(1, +cfg().stay || 3) * 60000);
    function close() {
      clearTimeout(t);
      if (PH.assistant && PH.assistant.hush) PH.assistant.hush();
      back.remove(); B.el = null;
    }
    B.close = close;
    done.onclick = close;
    back.onclick = function (e) { if (e.target === back) close(); };
    function read() { if (text && PH.assistant && PH.assistant.read) PH.assistant.read(text); }
    again.onclick = read;
    B.gather(ctx).then(function (g) {
      if (B.el !== back) return;
      B.render(ctx, body, g, true);
      text = B.speech(ctx, g);
      if (opts.speak !== false && cfg().speak !== false) setTimeout(read, 600);
    });
  };

  // when to show it by itself: once a day per screen, the first sign of life inside the morning window
  B.tick = function () {
    var c = cfg(), App = PH.App;
    if (!c.on || !App.ctx || B.el || !B.inWindow()) return;
    var today = D.dayKey();
    if (ls('ph.briefDay') === today) return;
    if (document.querySelector('.ph-admin,.al-back,.ph-designing,.ph-modal-back,.gm-back,.ph-party') || App.draft) return;
    if (PH.lock && PH.lock.el) return;
    var N = PH.night || {}, now = Date.now();
    if (c.when !== 'time') {
      if (N.el) return;                                                    // still asleep: wait for it to wake
      var alive = ((N.lastTouch || 0) > booted + 2000 && now - N.lastTouch < 90000) || now - (N.lastMotion || 0) < 90000;
      if (!alive) return;
    }
    ls('ph.briefDay', today);
    B.open();
  };
  // a page load inside the window doesn't count as "someone is here"
  var booted = Date.now();
  setTimeout(function () { setInterval(B.tick, 15000); }, 5000);
})();

/* Which modules there are, which are turned on, and how to load them (🔑 → 📦 Modules).
 *
 * Two kinds:
 *   built-in single files   app/modules/<type>.js (clock, calendar, tasks, ...)
 *   module packages         a folder with module.json: shipped in app/modules/<id>/, or the family's own in
 *                           DATA_DIR/modules/<id>/ (copied in, from the marketplace, a link or a .zip). See server/modules.js.
 * settings.modules = { <type or package id>: true | false }. Built-in ones are on unless turned off;
 * the family's own packages are off until a grown-up turns them on (they run code on every screen). */
(function () {
  'use strict';

  // what each built-in module is, for the pickers: [type, label, icon, what it does]
  var BUILTIN = [
    ['marauders-map', 'House Map', '🗺', 'The house plan with footprints; day and night pictures per theme (needs Home Assistant)'],
    ['clock', 'Clock', '🕰', 'Time, date and weather'],
    ['calendar', 'Calendar', '📅', 'Family calendar: week, month, day or list'],
    ['family', 'Family board', '👪', 'Everyone’s faces, stars and where they are'],
    ['tasks', 'Tasks for today', '🧹', 'Today’s jobs to tick off'],
    ['rewards', 'Rewards shop', '🎁', 'Spend stars on treats'],
    ['todo', 'To-do / shopping list', '🛒', 'A to-do or shopping list'],
    ['photos', 'Photo album', '🖼', 'Photo album slideshow'],
    ['drawing', 'Drawing pad', '🎨', 'A drawing pad for the kids'],
    ['reminders', 'Reminders & timers', '⏰', 'Reminders and kitchen timers that ring when time is up'],
    ['reading', 'Reading & homework', '📚', 'Reading and homework minutes, with streaks'],
    ['allowance', 'Pocket money', '💰', 'Pocket money: swap points for money'],
    ['games', 'Game zone', '🎮', 'Game zone: noughts & crosses, four in a row, memory, sudoku, world map'],
    ['meals', 'Meal planner', '🍽', 'This week’s dinners; ingredients go to the shopping list'],
    ['routine', 'Morning & bedtime routine', '🌅', 'Morning and bedtime routine as big picture cards'],
    ['bins', 'Bin day', '🗑', 'Bin day: what goes out next, lit up the night before'],
    ['presence', 'Who’s home', '🏠', 'Who’s home, and how long until the others are'],
    ['riddle', 'Riddle of the day', '📦', 'A riddle a day (and more for the ones who solve it)'],
    ['leaving', 'Leaving home check', '👋', 'Leaving home: what’s still open or on, and All off'],
    ['energy', 'Energy today', '⚡', 'Power now, solar, today’s use, solar made and cost'],
    ['messages', 'Message board', '📌', 'Notes and voice messages for the family'],
    ['countdown', 'Birthdays & countdowns', '⏳', 'Birthdays and days until holidays'],
    ['outfit', 'Weather & what to wear', '🌤', 'Today’s weather and what to wear'],
    ['photoday', 'Photo of the day', '📅', 'Photo of the day, with “on this day” memories'],
    ['goals', 'Savings goals', '🫙', 'Savings goals: a jar that fills up from pocket money or points'],
    ['rota', 'Chore rota', '🔄', 'Chore rota: jobs that take turns, scoreboard and star of the week'],
    ['schoolbag', 'School bag', '🎒', 'School bag: what to pack for each school day'],
    ['guest', 'Guest card', '🛎', 'Guest card: Wi-Fi QR code, house rules, door code'],
    ['recap', 'Our week', '📊', 'Our week: chores, points, reading and photos, per kid'],
    ['assistant', 'Voice assistant', '🎙', 'Talk to the house: Home Assistant Assist on the wall'],
    ['briefing', 'Morning briefing', '☀️', 'Morning briefing: weather, calendar, kids’ tasks, bins, read out loud'],
    ['streaks', 'Chore streaks', '🔥', 'Chore streaks: days in a row and the next bonus']
  ];
  PH.KNOWN_MODULES = BUILTIN.map(function (b) { return [b[0], b[1]]; });
  PH.MODULE_INFO = {};
  BUILTIN.forEach(function (b) { PH.MODULE_INFO[b[0]] = [b[2], b[3]]; });

  var M = PH.Mods = {
    packages: {},       // package id -> module.json (cleaned by the server)
    typeOf: {},         // module type -> package id
    loaded: {},         // package id -> Promise
    folder: '', market: '',

    // ask the server which packages there are (quietly: an old server has none)
    refresh: function (server) {
      var get = server && server.modules ? server.modules('list') : Promise.resolve({ modules: [] });
      return get.catch(function () { return { modules: [] }; }).then(function (r) {
        var was = M.packages;
        M.packages = {}; M.typeOf = {};
        (r.modules || []).forEach(function (p) {
          // a package updated since this screen loaded it: load the new one next time
          if (was[p.id] && was[p.id].version !== p.version && M.loaded[p.id]) {
            delete M.loaded[p.id];
            (was[p.id].types || []).forEach(function (t) { delete PH.modules[t.type]; });
            [].forEach.call(document.querySelectorAll('link[data-module="' + p.id + '"]'), function (l) { l.remove(); });
          }
          M.packages[p.id] = p;
          (p.types || []).forEach(function (t) {
            M.typeOf[t.type] = p.id;
            PH.MODULE_INFO[t.type] = [t.icon || p.icon || '📦', t.description || p.description || ''];
          });
        });
        M.folder = r.folder || ''; M.market = r.market || '';
        return M.packages;
      });
    },

    settings: function () { return ((PH.App.store && PH.App.store.config && PH.App.store.config.settings) || {}).modules || {}; },
    // a module type or a package id
    enabled: function (id) {
      var pid = M.packages[id] ? id : M.typeOf[id];
      var s = M.settings();
      if (pid) return s[pid] != null ? !!s[pid] : M.packages[pid].where === 'builtin';
      return s[id] !== false;
    },

    // every module that can go on a page: [{ type, label, icon, desc, pkg }] (only the ones turned on)
    catalog: function (all) {
      var out = [];
      BUILTIN.forEach(function (b) { if (!M.typeOf[b[0]]) out.push({ type: b[0], label: b[1], icon: b[2], desc: b[3] }); });
      Object.keys(M.packages).forEach(function (id) {
        var p = M.packages[id];
        (p.types || []).forEach(function (t) { out.push({ type: t.type, label: t.label, icon: t.icon || p.icon, desc: t.description || p.description, pkg: id, grow: t.grow }); });
      });
      // a single file someone loaded by hand (config src) still shows
      Object.keys(PH.modules).forEach(function (t) {
        if (!out.some(function (o) { return o.type === t; })) out.push({ type: t, label: PH.modules[t].label || t, icon: '▦', desc: '' });
      });
      return all ? out : out.filter(function (o) { return M.enabled(o.type); });
    },
    grows: function (type) {
      var id = M.typeOf[type];
      if (!id) return false;
      var t = (M.packages[id].types || []).filter(function (x) { return x.type === type; })[0];
      return !t || t.grow !== false;
    },

    // load a module type (its package, with its styles, or the built-in file)
    load: function (type, src) {
      if (PH.modules[type]) return Promise.resolve();
      var id = M.typeOf[type];
      if (!id) return PH.loadScript(src && src !== 1 ? src : 'modules/' + type + '.js?v=' + PH.VERSION);
      return M.loadPackage(id);
    },
    loadPackage: function (id) {
      var p = M.packages[id];
      if (!p) return Promise.reject(new Error('No module ' + id));
      if (M.loaded[id]) return M.loaded[id];
      var v = '?v=' + encodeURIComponent(p.version + '-' + PH.VERSION);
      (p.styles || []).forEach(function (s) {
        var l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = p.base + s + v; l.dataset.module = id;
        document.head.appendChild(l);
      });
      // scripts in order: a package may split itself into several files
      return (M.loaded[id] = (p.scripts || []).reduce(function (chain, s) {
        return chain.then(function () { return PH.loadScript(p.base + s + v); });
      }, Promise.resolve()).catch(function (e) { delete M.loaded[id]; throw e; }));
    },
    // where a package's own files are (for its pictures)
    base: function (type) { var id = M.typeOf[type] || type; return M.packages[id] ? M.packages[id].base : 'modules/' + id + '/'; }
  };
})();

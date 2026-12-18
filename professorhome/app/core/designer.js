/* The page designer: grown-ups change pages right on the screen.
 * It works on a copy of the pages (PH.App.draft) that the app draws live, with
 * tools laid over each box and module. Nothing is kept until Save. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, A = PH.Admin, App = PH.App;
  var ui = A.ui;

  // what each built-in module is, for the "add a module" picker
  var INFO = {
    'marauders-map': ['🗺', 'The house plan with footprints (needs Home Assistant)'],
    clock: ['🕰', 'Time, date and weather'],
    calendar: ['📅', 'Family calendar: week, month, day or list'],
    family: ['👪', 'Everyone’s faces, stars and where they are'],
    tasks: ['🧹', 'Today’s jobs to tick off'],
    rewards: ['🎁', 'Spend stars on treats'],
    todo: ['🛒', 'A to-do or shopping list'],
    photos: ['🖼', 'Photo album slideshow'],
    drawing: ['🎨', 'A drawing pad for the kids'],
    reminders: ['⏰', 'Reminders and kitchen timers that ring when time is up'],
    reading: ['📚', 'Reading and homework minutes, with streaks'],
    allowance: ['💰', 'Pocket money: swap points for money'],
    games: ['🎮', 'Game zone: noughts & crosses, four in a row, memory, sudoku'],
    meals: ['🍽', 'This week’s dinners; ingredients go to the shopping list'],
    routine: ['🌅', 'Morning and bedtime routine as big picture cards'],
    bins: ['🗑', 'Bin day: what goes out next, lit up the night before'],
    presence: ['🏠', 'Who’s home, and how long until the others are'],
    riddle: ['🧩', 'A riddle a day (and more for the ones who solve it)'],
    leaving: ['👋', 'Leaving home: what’s still open or on, and All off'],
    energy: ['⚡', 'Power now, solar, today’s use, solar made and cost'],
    messages: ['📌', 'Notes and voice messages for the family'],
    countdown: ['⏳', 'Birthdays and days until holidays'],
    outfit: ['🌤', 'Today’s weather and what to wear'],
    photoday: ['📅', 'Photo of the day, with “on this day” memories'],
    goals: ['🫙', 'Savings goals: a jar that fills up from pocket money or points'],
    rota: ['🔄', 'Chore rota: jobs that take turns, scoreboard and star of the week'],
    schoolbag: ['🎒', 'School bag: what to pack for each school day'],
    guest: ['🛎', 'Guest card: Wi-Fi QR code, house rules, door code'],
    recap: ['📊', 'Our week: chores, points, reading and photos, per kid'],
    briefing: ['☀️', 'Morning briefing: weather, calendar, kids’ tasks, bins, read out loud'],
    streaks: ['🔥', 'Chore streaks: days in a row and the next bonus']
  };
  var ICONS = ['🏠', '⭐', '📅', '📜', '🗺', '🎨', '🍳', '🧹', '🎁', '🖼', '🎮', '📚', '🌙', '☀️', '🦄', '🦖', '⚽', '🎵', '🌱', '✨'];

  var S = PH.Designer = { me: null, dirty: false };

  S.start = function (me) {
    var cfg = App.store.config;
    S.me = me; S.dirty = false;
    App.draft = JSON.parse(JSON.stringify(cfg.pages && cfg.pages.length ? cfg.pages : PH.defaultPages()));
    App.draft.forEach(function (p) { if (!p.id) p.id = D.id(); });
    App.render();
    PH.toast('Designing. Tap ＋ to add, ⚙ to change. Save when done.');
  };

  function page() { return App.draft[App.current] || App.draft[0]; }
  function changed() { S.dirty = true; App.render(); }

  // a sheet over the screen; returns { box, close }
  function sheet(title) {
    var back = U.el('div', 'ph-modal-back');
    var box = U.el('div', 'ph-modal parchment ds-sheet');
    box.appendChild(U.el('h2', null, title));
    back.appendChild(box);
    function close() { back.remove(); }
    back.onclick = function (e) { if (e.target === back) close(); };
    document.body.appendChild(back);
    return { box: box, close: close };
  }

  // ── the bar across the top while designing ──
  S.toolbar = function (root) {
    var p = page();
    var bar = U.el('div', 'ds-bar');
    bar.appendChild(U.el('span', 'ds-bar-title', '✎ Designing ' + (p ? (p.icon || '') + ' ' + (p.title || '') : '')));
    if (p) bar.appendChild(U.el('span', 'ds-bar-who', '👁 ' + A.whoText(App.ctx, p)));
    var tools = U.el('span', 'ds-bar-tools');
    if (p) tools.appendChild(ui.btn('⚙ This page', 'small ghost', function () { S.pageSheet(p); }));
    tools.appendChild(ui.btn('＋ New page', 'small ghost', S.newPage));
    tools.appendChild(ui.btn('Cancel', 'small ghost', S.cancel));
    tools.appendChild(ui.btn('Save', 'small', S.save));
    bar.appendChild(tools);
    (root.querySelector('.ph-pages') || root).appendChild(bar);
  };

  // ── tools on each box and module ──
  S.decorate = function (pageEl, p, pi, slots, L) {
    L.names.forEach(function (area) {
      var slot = slots[area];
      [].slice.call(slot.children).forEach(function (box) {
        var m = box.mmCfg; if (!m) return;
        var mods = p.modules, mi = mods.indexOf(m);
        var def = PH.modules[m.type] || {};
        var t = U.el('div', 'ds-tools');
        t.appendChild(U.el('span', 'ds-name', ((INFO[m.type] || [])[0] || '▦') + ' ' + (m.title || def.label || m.type)));
        function tool(label, title, fn) {
          var b = U.el('button', 'ds-tool', label); b.type = 'button'; b.title = title;
          b.onclick = function (e) { e.stopPropagation(); fn(); };
          t.appendChild(b);
        }
        tool('⚙', 'Change', function () { S.moduleSheet(p, m, L); });
        // up/down within the page's order, staying in the same box
        tool('↑', 'Move up', function () { var j = prevIn(mods, mi, m.area, -1); if (j >= 0) { mods.splice(mi, 1); mods.splice(j, 0, m); changed(); } });
        tool('↓', 'Move down', function () { var j = prevIn(mods, mi, m.area, 1); if (j >= 0) { mods.splice(mi, 1); mods.splice(j, 0, m); changed(); } });
        if (L.names.length > 1) tool('⇄', 'Move to the next box', function () {
          var k = L.names.indexOf(m.area); m.area = L.names[(k + 1) % L.names.length]; changed();
        });
        tool('✕', 'Take it off', function () {
          PH.ask('Take ' + (def.label || m.type) + ' off this page?', null, [{ label: 'Take it off', value: true, cls: 'danger' }]).then(function (ok) {
            if (ok) { mods.splice(mods.indexOf(m), 1); changed(); }
          });
        });
        box.appendChild(t);
      });
      var add = U.el('button', 'ds-add', '＋ Add here');
      add.type = 'button';
      add.onclick = function () { S.addSheet(p, area); };
      slot.appendChild(add);
      if (L.names.length > 1) slot.appendChild(U.el('span', 'ds-area', area));
    });
  };
  // the next module in the same box, going up (-1) or down (+1)
  function prevIn(mods, i, area, dir) {
    for (var j = i + dir; j >= 0 && j < mods.length; j += dir) if ((mods[j].area || '') === (area || '')) return j;
    return -1;
  }

  // ── add a module ──
  S.addSheet = function (p, area) {
    var s = sheet('What goes here?');
    var grid = U.el('div', 'ds-picker');
    var types = {};
    PH.KNOWN_MODULES.forEach(function (k) { types[k[0]] = k[1]; });
    Object.keys(PH.modules).forEach(function (k) { types[k] = PH.modules[k].label || types[k] || k; });
    Object.keys(types).forEach(function (t) {
      var info = INFO[t] || ['▦', ''];
      var b = U.el('button', 'ds-pick');
      b.type = 'button';
      b.appendChild(U.el('span', 'ds-pick-icon', info[0]));
      b.appendChild(U.el('b', null, types[t]));
      if (info[1]) b.appendChild(U.el('small', null, info[1]));
      b.onclick = function () {
        s.close();
        (PH.modules[t] ? Promise.resolve() : PH.loadScript('modules/' + t + '.js?v=' + PH.VERSION)).then(function () {
          p.modules = p.modules || [];
          var m = { type: t, area: area };
          if (t === 'todo') m.list = 'todo';
          if (['calendar', 'todo', 'photos', 'drawing', 'tasks', 'rewards', 'reminders', 'marauders-map', 'reading', 'allowance', 'games', 'meals', 'routine', 'messages', 'photoday', 'goals', 'rota', 'schoolbag', 'recap', 'briefing', 'streaks'].indexOf(t) >= 0) m.grow = true;
          p.modules.push(m);
          changed();
        });
      };
      grid.appendChild(b);
    });
    s.box.appendChild(grid);
    s.box.appendChild(ui.row(ui.btn('Cancel', 'ghost', s.close)));
  };

  // ── change one module ──
  S.moduleSheet = function (p, m, L) {
    var def = PH.modules[m.type] || {};
    var s = sheet(def.label || m.type);
    var copy = JSON.parse(JSON.stringify(m));
    var opts = U.el('div', 'ad-opts ds-opts');
    (def.options || []).forEach(function (o) { opts.appendChild(A.option(App.ctx, copy, o)); });
    if (L.names.length > 1) {
      var where = ui.select(L.names.map(function (n) { return [n, n]; }), copy.area || L.names[0]);
      where.onchange = function () { copy.area = where.value; };
      opts.appendChild(ui.field('Box', where));
    }
    var grow = ui.check(copy.grow, 'Take the spare height');
    grow.input.onchange = function () { copy.grow = grow.input.checked; };
    opts.appendChild(grow);
    s.box.appendChild(opts);
    s.box.appendChild(ui.row(
      ui.btn('Done', '', function () {
        Object.keys(m).forEach(function (k) { delete m[k]; });
        Object.keys(copy).forEach(function (k) { if (copy[k] !== undefined) m[k] = copy[k]; });
        s.close(); changed();
      }),
      ui.btn('Cancel', 'ghost', s.close)));
  };

  // ── a page's name, icon, layout and who can see it ──
  function pageForm(box, p) {
    var name = ui.text(p.title, 'Page name');
    name.oninput = function () { p.title = name.value; };
    box.appendChild(ui.field('Name', name));
    var icons = U.el('div', 'ds-icons');
    ICONS.concat(ICONS.indexOf(p.icon) < 0 && p.icon ? [p.icon] : []).forEach(function (ic) {
      var b = U.el('button', 'ds-icon' + (p.icon === ic ? ' on' : ''), ic); b.type = 'button';
      b.onclick = function () { p.icon = ic; [].forEach.call(icons.children, function (x) { x.classList.toggle('on', x === b); }); };
      icons.appendChild(b);
    });
    box.appendChild(ui.field('Icon', icons));
    var lays = U.el('div', 'ds-layouts');
    Object.keys(PH.LAYOUTS).forEach(function (k) {
      var b = U.el('button', 'ds-layout' + (p.layout === k ? ' on' : '')); b.type = 'button';
      var L = PH.layoutOf({ layout: k });
      var g = U.el('span', 'ds-layout-grid');
      g.style.gridTemplateColumns = L.columns;
      if (L.rows) g.style.gridTemplateRows = L.rows;
      g.style.gridTemplateAreas = L.areas.map(function (a) { return '"' + a + '"'; }).join(' ');
      L.names.forEach(function (n) { var c = U.el('i'); c.style.gridArea = n; g.appendChild(c); });
      b.appendChild(g);
      b.appendChild(U.el('small', null, PH.LAYOUTS[k].label));
      b.onclick = function () {
        var names = L.names;
        // modules in a box that no longer exists move to the last box
        (p.modules || []).forEach(function (m) { if (names.indexOf(m.area) < 0) m.area = names[names.length - 1]; });
        p.layout = k; delete p.columns; delete p.rows; delete p.areas;
        [].forEach.call(lays.children, function (x) { x.classList.toggle('on', x === b); });
      };
      lays.appendChild(b);
    });
    box.appendChild(ui.field('Layout', lays));
    box.appendChild(ui.field('Who can see it (nothing ticked = everyone; parents see every page)', A.whoPicks(App.ctx, p)));
  }

  S.newPage = function () {
    var p = { id: D.id(), title: 'New page', icon: '✨', layout: 'two', modules: [] };
    var s = sheet('A new page');
    pageForm(s.box, p);
    s.box.appendChild(ui.row(
      ui.btn('Make the page', '', function () {
        if (!String(p.title || '').trim()) { PH.toast('Give the page a name'); return; }
        App.draft.push(p);
        App.currentId = p.id;
        s.close(); changed();
      }),
      ui.btn('Cancel', 'ghost', s.close)));
  };

  S.pageSheet = function (p) {
    var copy = JSON.parse(JSON.stringify(p));
    var s = sheet('This page');
    pageForm(s.box, copy);
    var i = App.draft.indexOf(p);
    function apply() { Object.keys(p).forEach(function (k) { delete p[k]; }); Object.assign(p, copy); }
    s.box.appendChild(ui.row(
      ui.btn('Done', '', function () { apply(); s.close(); changed(); }),
      ui.btn('↑ Earlier in the menu', 'ghost small', function () {
        if (i > 0) { apply(); App.draft.splice(i - 1, 0, App.draft.splice(i, 1)[0]); s.close(); changed(); }
      }),
      ui.btn('↓ Later', 'ghost small', function () {
        if (i < App.draft.length - 1) { apply(); App.draft.splice(i + 1, 0, App.draft.splice(i, 1)[0]); s.close(); changed(); }
      }),
      ui.btn('Delete page', 'ghost small danger', function () {
        if (App.draft.length < 2) { PH.toast('Keep at least one page'); return; }
        PH.ask('Delete ' + (p.title || 'this page') + '?', 'Its modules go too. Nothing is kept until you Save.', [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
          if (!ok) return;
          App.draft.splice(App.draft.indexOf(p), 1);
          App.currentId = null; App.current = Math.max(0, i - 1);
          s.close(); changed();
        });
      }),
      ui.btn('Cancel', 'ghost small', s.close)));
  };

  function leave() { App.draft = null; S.dirty = false; App.render(); }

  S.save = function () {
    var pages = App.draft;
    App.store.edit('config', function (c) { c.pages = pages; }, { who: S.me ? S.me.name : 'Someone', what: 'designed the pages' })
      .then(function () { PH.toast('Pages saved'); leave(); })
      .catch(function (e) { PH.toast('Could not save: ' + e.message); });
  };

  S.cancel = function () {
    if (!S.dirty) { leave(); return; }
    PH.ask('Forget the changes?', 'The pages go back to how they were.', [{ label: 'Forget them', value: true, cls: 'danger' }]).then(function (ok) { if (ok) leave(); });
  };
})();

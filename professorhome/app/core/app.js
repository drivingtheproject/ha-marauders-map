/* App shell: module registry, pages + navigation, the Home Assistant module's connection, toasts.
 * A module is a plain script that calls PH.register('type', { create(el, cfg, ctx) {...} }).
 * See README "Writing a module". */
(function () {
  'use strict';
  var PH = window.PH = window.PH || {};
  var VERSION = PH.VERSION = '3.48.0';
  var modules = PH.modules = {};

  PH.register = function (type, def) { modules[type] = def; };

  // ── small helpers shared by modules ──────────────────────────────────────
  var U = PH.util = {
    el: function (tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    },
    slug: function (s) {
      return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    },
    missing: function (st) { return !st || st.state === 'unavailable' || st.state === 'unknown'; },
    num: function (st) {
      if (U.missing(st)) return null;
      var n = parseFloat(st.state);
      return isNaN(n) ? null : n;
    },
    name: function (st, fallback) {
      return (st && st.attributes.friendly_name) || fallback ||
        (st ? st.entity_id.split('.')[1].replace(/_/g, ' ') : '');
    },
    fmtNum: function (st, decimals) {
      var n = U.num(st);
      if (n == null) return '—';
      var unit = st.attributes.unit_of_measurement || '';
      var d = decimals == null ? (Math.abs(n) < 100 && n % 1 ? 1 : 0) : decimals;
      return n.toFixed(d) + (unit ? (unit === '%' ? '%' : ' ' + unit) : '');
    },
    sameDay: function (a, b) {
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    },
    dayLabel: function (d, locale) {
      var today = new Date(), tom = new Date(); tom.setDate(today.getDate() + 1);
      if (U.sameDay(d, today)) return 'Today';
      if (U.sameDay(d, tom)) return 'Tomorrow';
      return d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' });
    },
    // 3.37.1: an icon must be an emoji/symbol, not a word ("study" overlapped the task title)
    icon: function (v, fb) {
      v = String(v || '').trim();
      return v && !/[A-Za-z0-9]/.test(v) && v.length <= 12 ? v : fb;
    },
    time: function (d, locale, h12) {
      return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hour12: h12 });
    }
  };

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve;
      s.onerror = function () { reject(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  PH.loadScript = loadScript;

  // ── toasts and confirm dialog ────────────────────────────────────────────
  PH.toast = function (msg) {
    var t = U.el('div', 'ph-toast', msg);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2600);
    setTimeout(function () { t.remove(); }, 3200);
  };

  // choices: [{label, value, cls}] ; resolves with the value, or null when dismissed
  PH.ask = function (title, text, choices) {
    return new Promise(function (resolve) {
      var back = U.el('div', 'ph-modal-back');
      var box = U.el('div', 'ph-modal parchment');
      box.appendChild(U.el('h2', null, title));
      if (text && text.nodeType) box.appendChild(text); else if (text) box.appendChild(U.el('p', null, text));
      var row = U.el('div', 'ph-modal-buttons');
      (choices || [{ label: 'OK', value: true }]).forEach(function (c) {
        var b = U.el('button', 'ph-btn ' + (c.cls || ''), c.label);
        b.onclick = function (e) { e.stopPropagation(); back.remove(); resolve(c.value); };
        row.appendChild(b);
      });
      var cancel = U.el('button', 'ph-btn ghost', 'Cancel');
      cancel.onclick = function () { back.remove(); resolve(null); };
      row.appendChild(cancel);
      box.appendChild(row);
      back.appendChild(box);
      back.onclick = function (e) { if (e.target === back) { back.remove(); resolve(null); } };
      document.body.appendChild(back);
    });
  };

  // ── page layouts (the admin pages pick one; config can also give raw columns/areas) ──
  PH.LAYOUTS = {
    'map-side':   { label: 'Big left + side column', columns: '3fr 1fr', areas: ['main side'] },
    'wide-side':  { label: 'Top + main + side column', columns: '2fr 1fr', rows: 'auto 1fr', areas: ['top side', 'main side'] },
    'single':     { label: 'One column', columns: '1fr', areas: ['main'] },
    'two':        { label: 'Two columns', columns: '1fr 1fr', areas: ['left right'] },
    'three':      { label: 'Three columns', columns: '1fr 1fr 1fr', areas: ['left middle right'] },
    'grid':       { label: 'Four boxes', columns: '1fr 1fr', rows: '1fr 1fr', areas: ['a b', 'c d'] }
  };
  PH.layoutOf = function (page) {
    var l = PH.LAYOUTS[page.layout] || {};
    var areas = page.areas || l.areas || ['main'];
    var names = [];
    areas.join(' ').split(/\s+/).forEach(function (a) { if (a && names.indexOf(a) < 0) names.push(a); });
    // a screen turned upright: the columns go one under the other (top strip first, side column last)
    if (PH.portrait() && names.length > 1) {
      var order = names.slice().sort(function (a, b) { return rank(a) - rank(b) || names.indexOf(a) - names.indexOf(b); });
      return { columns: 'minmax(0, 1fr)', rows: order.map(function () { return 'auto'; }).join(' '),
               areas: order, names: names, portrait: true };
    }
    return { columns: page.columns || l.columns || '1fr', rows: page.rows || l.rows, areas: areas, names: names };
    function rank(a) { return a === 'top' ? 0 : a === 'side' ? 2 : 1; }
  };
  // upright screens, phones and short screens: one column that scrolls
  PH.portrait = function () { return window.innerHeight > window.innerWidth * 1.1 || window.innerWidth < 700 || window.innerHeight < 500; };

  // ── what a new house starts with (until someone saves from the admin pages) ──
  PH.defaultPages = function () {
    return [
      { id: 'map', title: 'The Map', icon: '🗺', layout: 'map-side',
        modules: [
          { type: 'marauders-map', area: 'main' },
          { type: 'clock', area: 'side' },
          { type: 'family', area: 'side', compact: true },
          { type: 'calendar', area: 'side', compact: true, days: 7, max: 6, grow: true }
        ] },
      { id: 'family', title: 'Family', icon: '⭐', layout: 'wide-side',
        modules: [
          { type: 'family', area: 'top', who: 'kids' },
          { type: 'tasks', area: 'main', grow: true },
          { type: 'rewards', area: 'side', grow: true },
          { type: 'reminders', area: 'side', grow: true }
        ] },
      { id: 'today', title: 'Today', icon: '🌅', layout: 'three',
        modules: [{ type: 'routine', area: 'left', grow: true }, { type: 'meals', area: 'middle', grow: true },
          { type: 'presence', area: 'right' }, { type: 'bins', area: 'right' }, { type: 'riddle', area: 'right', grow: true }] },
      { id: 'kidsweek', title: 'Kids’ week', icon: '🧒', layout: 'three',
        modules: [{ type: 'rota', area: 'left', grow: true }, { type: 'schoolbag', area: 'middle', grow: true }, { type: 'goals', area: 'right', grow: true }] },
      { id: 'ourweek', title: 'Our week', icon: '📊', layout: 'single', modules: [{ type: 'recap', area: 'main', grow: true }] },
      { id: 'guests', title: 'Guests', icon: '🛎', layout: 'single', modules: [{ type: 'guest', area: 'main', grow: true }] },
      { id: 'together', title: 'Together', icon: '💌', layout: 'grid',
        modules: [{ type: 'messages', area: 'a', grow: true }, { type: 'outfit', area: 'b', grow: true },
          { type: 'countdown', area: 'c', grow: true }, { type: 'photoday', area: 'd', grow: true }] },
      { id: 'homecheck', title: 'Home check', icon: '🛡', layout: 'two',
        modules: [{ type: 'leaving', area: 'left', grow: true }, { type: 'energy', area: 'right', grow: true }] },
      { id: 'learn', title: 'Learn & earn', icon: '📚', layout: 'two',
        modules: [{ type: 'reading', area: 'left', grow: true }, { type: 'allowance', area: 'right', grow: true }] },
      { id: 'morning', title: 'Good morning', icon: '☀️', layout: 'map-side',
        modules: [{ type: 'briefing', area: 'main', grow: true }, { type: 'bins', area: 'side' }, { type: 'energy', area: 'side', grow: true }] },
      { id: 'stars', title: 'Streaks & rewards', icon: '🔥', layout: 'two',
        modules: [{ type: 'streaks', area: 'left', grow: true }, { type: 'rewards', area: 'right', grow: true }] },
      { id: 'games', title: 'Game zone', icon: '🎮', layout: 'single', modules: [{ type: 'games', area: 'main', grow: true }] },
      { id: 'calendar', title: 'Calendar', icon: '\uD83D\uDCC5', layout: 'single',
        modules: [{ type: 'calendar', area: 'main', view: 'month', grow: true }] },
      { id: 'lists', title: 'Lists', icon: '\uD83D\uDCDC', layout: 'three',
        modules: [
          { type: 'todo', area: 'left', list: 'todo', grow: true },
          { type: 'todo', area: 'middle', list: 'shopping', grow: true },
          { type: 'photos', area: 'right', title: 'Memories', grow: true },
          { type: 'drawing', area: 'right', mode: 'postit' }
        ] },
      { id: 'draw', title: 'Draw', icon: '\uD83C\uDFA8', layout: 'single',
        modules: [{ type: 'drawing', area: 'main', grow: true }] }
    ];
  };
  PH.defaultRewards = function () {
    var D = PH.data;
    return [
      ['30 minutes of screen time', 10, '🎮'], ['Pick the dessert', 15, '🍨'],
      ['Stay up 30 minutes later', 25, '🌙'], ['Choose the family film', 30, '🎬'],
      ['A new book', 60, '📚'], ['Day out of your choice', 150, '🎡']
    ].map(function (r, i) { return { id: D.id(), name: r[0], cost: r[1], icon: r[2], screen: i === 0 ? 30 : undefined }; });
  };
  // what a new house starts with, until the first admin saves from the Grown-ups' Room
  PH.seedConfig = function () {
    return {
      v: 2,
      house: { name: '' },   // empty = the theme's own name (Marauder: MARAUDEROS)
      // a starter admin, PIN 1234: it steps aside once a parent with their own PIN is added in 🔑 → People
      members: PH.data ? [{ id: 'admin', name: 'Admin', role: 'admin', color: '#8d2a24', pin: PH.data.hashPin('1234') }] : [],
      tasks: [], rewards: PH.defaultRewards(),
      // the map module may not be loaded yet: the built-in floors fill in their own entities when they are drawn
      floors: PH.seedFloors ? PH.seedFloors() : [{ id: 'ground', name: 'Ground Floor', builtin: 'ground-floor' }, { id: 'first', name: 'First Floor', builtin: 'first-floor' }],
      floorsV: 2,
      pages: PH.defaultPages(),
      calendars: [{ id: 'local', type: 'local', name: 'Family' }],
      settings: { idleReturnSeconds: 120, kidPins: false, thresholds: { hot: 25, cold: 18, humid: 65 },
                  shoppingList: 'shopping', familyCalendar: 'local', hass: { url: '' } }
    };
  };

  // ── the app ──────────────────────────────────────────────────────────────
  var App = PH.App = {
    boot: function () {
      var params = new URLSearchParams(location.search);
      App.mock = params.has('mock');
      App.debug = params.has('debug');
      App.wantAdmin = params.has('admin') || /\/admin$/.test(location.pathname);
      App.dataListeners = []; App.instances = [];
      var root = document.getElementById('app');
      root.innerHTML = '<div class="ph-loading">Opening the map…</div>';
      (App.mock ? loadScript('core/mock.js?v=' + VERSION) : Promise.resolve()).then(function () {
        var server = App.server = App.mock ? new PH.MockServer() : new PH.Server();
        App.renderStatus(server);
        var store = App.store = new PH.Store(server);
        return store.load().then(function () {
          if (!store.config) store.config = PH.seedConfig();
          App.migrate(store.config);
          if (!store.activity) store.activity = PH.data.emptyActivity();
          if (!store.lists) store.lists = PH.data.emptyLists();
          if (!store.events) store.events = { list: [] };
          return PH.Auth.handleRedirect().catch(function (e) { PH.toast('Home Assistant sign-in failed: ' + e.message); });
        }).then(function () {
          if (params.has('setup')) return App.setup();
          if (params.has('send')) return App.sendPage();
          store.on(function (kind) {
            if (kind === 'config') { App.migrate(store.config); App.startHass(); PH.Mods.refresh(server).then(App.loadModules).then(App.render); }
            else {
              // locked on another screen: this one lets go too
              var kid = kind === 'activity' && App.profile();
              if (kid && kid.role === 'kid' && App.lockedUntil(kid.id)) App.kidLocked(kid);
            }
            if (kind !== 'config') App.dataListeners.forEach(function (fn) { try { fn(kind); } catch (e) { console.error(e); } });
          });
          App.startHass();
          return PH.Mods.refresh(server).then(App.loadModules).then(function () {
            App.render();
            setInterval(App.screenTick, 20000);
            // turning the screen: lay the pages out again (columns side by side, or one under the other)
            App._portrait = PH.portrait();
            window.addEventListener('resize', function () {
              if (PH.portrait() === App._portrait) return;
              App._portrait = PH.portrait();
              if (!document.querySelector('.ph-admin,.ph-modal-back') && !App.draft) App.render();
            });
            if (App.wantAdmin) App.openAdmin(params.get('admin') || null);
          });
        });
      }).catch(App.fatal);
    },

    // one-off upgrades of a saved setup (kept in memory until the next save writes them)
    migrate: function (c) {
      App.addPages(c);
      if (!c || c.calV >= 1) return;
      // 3.16.2: calendars open in Month view (the old starter page said Week)
      (c.pages || []).forEach(function (p) { (p.modules || []).forEach(function (m) { if (m.type === 'calendar' && m.view === 'week') m.view = 'month'; }); });
      c.calV = 1;
    },
    // new built-in pages, added once to a house that already has its own pages
    NEW_PAGES: [[1, ['learn', 'games']], [2, ['today']], [3, ['homecheck']], [4, ['together']], [5, ['kidsweek']], [6, ['ourweek', 'guests']], [7, ['morning', 'stars']]],
    addPages: function (c) {
      if (!c || !c.pages || !c.pages.length) return;
      var v = c.pagesV || 0, defs = PH.defaultPages();
      App.NEW_PAGES.forEach(function (n) {
        if (v >= n[0]) return;
        n[1].forEach(function (id) {
          if (c.pages.some(function (p) { return p.id === id; })) return;
          var p = defs.filter(function (d) { return d.id === id; })[0];
          if (p) c.pages.push(JSON.parse(JSON.stringify(p)));
        });
        c.pagesV = n[0];
      });
    },

    // ── the Home Assistant module: connected only when an address is set and this screen is signed in ──
    hassUrl: function () {
      var h = ((App.store.config.settings || {}).hass) || {};
      return String(h.url || '').replace(/\/+$/, '');
    },
    // ?debug: a small box listing what Home Assistant just told this screen (for "the map didn't change")
    debugStates: function (changed) {
      var box = document.getElementById('ph-debug');
      if (!box) { box = document.createElement('pre'); box.id = 'ph-debug'; document.body.appendChild(box); App._dbg = []; }
      var t = new Date().toTimeString().slice(0, 8);
      if (changed.length > 20) App._dbg.unshift(t + '  all states (' + changed.length + ')');
      else changed.forEach(function (id) { var s = App.hass && App.hass.states[id]; App._dbg.unshift(t + '  ' + id + ' = ' + (s ? s.state : '(gone)')); });
      App._dbg = App._dbg.slice(0, 14);
      box.textContent = 'Home Assistant: ' + App.hassStatus + '  ·  ProfessorHome ' + PH.VERSION + '\n' + App._dbg.join('\n');
    },

    startHass: function () {
      var url = App.hassUrl();
      var signed = PH.Auth.load() && PH.Auth.hassUrl() === url;
      // this screen's own sign-in if it has one, otherwise the token kept on the app server
      var relay = !signed && !!(((App.store.config.settings || {}).hass) || {}).shared;
      var key = App.mock ? 'mock' : (url && (signed || relay) ? url + (relay ? '|relay' : '') : '');
      if (key === App._hassKey) return;
      App._hassKey = key;
      if (App.hass) App.hass.close();
      App.hass = null;
      App.hassStatus = !url && !App.mock ? 'off' : key ? 'connecting' : 'signed_out';
      if (!key) return;
      var conn = App.hass = App.mock ? new PH.MockConnection(App.store.config)
        : relay ? new PH.Connection(url, PH.RelayAuth, PH.relayUrl()) : new PH.Connection(url, PH.Auth);
      if (!conn.close) conn.close = function () {};
      conn.onStates(function (changed) {
        if (App.hass !== conn) return;
        if (App.debug) App.debugStates(changed);
        App.instances.forEach(function (i) { if (i.update) { try { i.update(changed); } catch (e) { console.error(e); } } });
        // smoke, leaks, the doorbell: full screen on every screen
        if (PH.night) { try { PH.night.states(changed); } catch (e) { console.error(e); } }
        if (PH.alerts) { try { if (!conn._primed) { conn._primed = true; PH.alerts.prime(); } else PH.alerts.check(changed); } catch (e) { console.error(e); } }
      });
      conn.onStatus(function (st, detail) {
        if (App.hass !== conn) return;
        var was = App.hassStatus;
        App.hassStatus = st;
        if (App.debug) App.debugStates([]);
        if (st === 'auth_invalid') PH.toast('Home Assistant refused the sign-in' + (detail ? ' (' + detail + ')' : '') + '. Check it in 🔑 → Connections.');
        if (was !== st) App.dataListeners.forEach(function (fn) { try { fn('hass'); } catch (e) { console.error(e); } });
      });
      conn.connect();
    },

    fatal: function (e) {
      console.error(e);
      document.body.appendChild(U.el('pre', 'ph-fatal', String(e && e.stack || e)));
    },

    loadModules: function () {
      var pages = (App.store && App.store.config && App.store.config.pages) || PH.defaultPages();
      var need = { 'marauders-map': 1 };
      pages.forEach(function (p) { (p.modules || []).forEach(function (m) { need[m.type] = m.src || 1; }); });
      // modules turned off in 🔑 → 📦 Modules are not loaded at all (a module package runs its own code)
      return Promise.all(Object.keys(need).filter(function (t) { return !modules[t] && PH.Mods.enabled(t); }).map(function (t) {
        return PH.Mods.load(t, need[t]).catch(function (e) { console.error(e); PH.toast(e.message); });
      }));
    },

    // (re)build every page from the stored config
    render: function () {
      var store = App.store, cfg = store.config;
      var settings = cfg.settings || {};
      App.applyTheme();
      (App.instances || []).forEach(function (i) { if (i.destroy) try { i.destroy(); } catch (e) { console.error(e); } });
      (App.timers || []).forEach(clearInterval);
      App.timers = []; App.dataListeners = []; App.instances = [];
      var instances = App.instances;
      var root = document.getElementById('app');
      root.textContent = '';
      root.classList.remove('has-nav');
      var pagesEl = U.el('div', 'ph-pages');
      root.appendChild(pagesEl);

      var NONE = {};
      var ctx = {
        store: store, server: App.server,
        get hass() { return App.hass && App.hassStatus === 'connected' ? App.hass : null; },
        get hassStatus() { return App.hassStatus; },
        get states() { return App.hass ? App.hass.states : NONE; },
        state: function (id) { return id && App.hass ? App.hass.states[id] : undefined; },
        // quiet: no toast when it fails (for background polling); returnResponse: actions that answer (like the robot's position)
        call: function (domain, service, data, target, returnResponse, quiet) {
          if (!ctx.hass) { if (!quiet) PH.toast('Home Assistant is not connected'); return Promise.reject(new Error('Home Assistant is not connected')); }
          return App.hass.callService(domain, service, data, target, returnResponse).catch(function (e) {
            if (!quiet) PH.toast('Home Assistant said no: ' + e.message); throw e;
          });
        },
        // tell Home Assistant something happened (for automations); quietly skipped without HA
        fire: function (type, data) { if (ctx.hass) ctx.hass.send({ type: 'fire_event', event_type: type, event_data: data }).catch(function () {}); },
        onData: function (fn) {
          App.dataListeners.push(fn);
          return function () { var i = App.dataListeners.indexOf(fn); if (i >= 0) App.dataListeners.splice(i, 1); };
        },
        every: function (fn, ms) { var t = setInterval(fn, ms); App.timers.push(t); return t; },
        // who is using this screen right now (null = nobody picked)
        get me() { return App.profile(); },
        toast: PH.toast, ask: PH.ask, util: U,
        locale: settings.locale || undefined, hour12: settings.hour12 == null ? undefined : settings.hour12
      };
      App.ctx = ctx;

      var all = App.draft || (cfg.pages && cfg.pages.length ? cfg.pages : PH.defaultPages());
      var me = App.profile();
      var pages = App.draft ? all : all.filter(function (p) { return App.canSee(p, me); });
      if (!pages.length) pages = [{ id: '_none', title: 'Nothing here', icon: '🔒', layout: 'single', modules: [], empty: true }];
      App.visible = pages;
      root.classList.toggle('ph-designing', !!App.draft);
      root.classList.toggle('ph-portrait', PH.portrait());
      App.pageDefs = pages;                 // the visible pages' settings (title, icon), same order as App.pages
      App.pages = pages.map(function (page, pi) {
        var L = PH.layoutOf(page);
        var pageEl = U.el('section', 'ph-page' + (L.portrait ? ' stacked' : ''));
        pageEl.style.gridTemplateColumns = L.columns;
        if (L.rows) pageEl.style.gridTemplateRows = L.rows;
        pageEl.style.gridTemplateAreas = L.areas.map(function (a) { return '"' + a + '"'; }).join(' ');
        var slots = {};
        L.names.forEach(function (a) {
          slots[a] = U.el('div', 'ph-slot');
          slots[a].style.gridArea = a;
          pageEl.appendChild(slots[a]);
        });
        (page.modules || []).forEach(function (mcfg) {
          var slot = slots[mcfg.area] || slots[L.names[0]];
          var def = modules[mcfg.type];
          var box = U.el('div', 'ph-module ph-' + mcfg.type + (def && def.card === false ? '' : ' ph-card parchment'));
          box.mmCfg = mcfg;
          if (mcfg.grow || (def && def.card === false)) box.classList.add('grow');
          slot.appendChild(box);
          if (!PH.Mods.enabled(mcfg.type)) { box.appendChild(U.el('p', 'ph-muted', '📦 ' + mcfg.type + ' is turned off (🔑 → 📦 Modules).')); return; }
          if (!def) { box.appendChild(U.el('p', 'ph-muted', 'Unknown module: ' + mcfg.type + (PH.Mods.typeOf[mcfg.type] ? '' : ' (is its module installed? 🔑 → 📦 Modules)'))); return; }
          var mctx = Object.create(ctx);
          mctx.cfg = mcfg;
          try {
            var inst = def.create(box, mcfg, mctx) || {};
            inst._page = pi;
            instances.push(inst);
          } catch (e) { console.error(e); box.appendChild(U.el('p', 'ph-muted', mcfg.type + ' failed: ' + e.message)); }
        });
        if (page.empty) pageEl.appendChild(U.el('p', 'ph-empty-page', 'No pages for ' + (me ? me.name : 'everyone') + ' yet. Tap your name in the side menu to switch, or ask a grown-up to share a page.'));
        if (App.draft && PH.Designer) PH.Designer.decorate(pageEl, page, pi, slots, L);
        pagesEl.appendChild(pageEl);
        return pageEl;
      });

      App.renderNav(root, pages);
      var at = -1;
      pages.forEach(function (p, i) { if (at < 0 && p.id && p.id === App.currentId) at = i; });
      App.show(at >= 0 ? at : Math.min(App.current || 0, App.pages.length - 1));
      if (App.draft && PH.Designer) PH.Designer.toolbar(root);
      if (App.mock && PH.mockPanel && App.hass) PH.mockPanel(root, App.hass);
      App.idle(settings.idleReturnSeconds, PH.saver ? PH.saver.minutes() : settings.screensaverMinutes, settings.kidTimeoutMinutes == null ? 10 : +settings.kidTimeoutMinutes);
      if (App.statusEl) root.appendChild(App.statusEl);
    },

    // each theme's own default name and motto, used until the family types their own in 🔑 → Home
    THEME_HOUSE: {
      marauder: { name: 'MARAUDEROS', motto: 'I solemnly swear that I am up to date.' },
      bluey: { name: 'ProfessorHome', motto: '' }
    },
    // names a new house was given before it had a theme default (so they still count as "not set")
    SEED_NAMES: ['', 'ProfessorHome', 'Kinstead'],
    themeHouse: function () {
      var t = ((App.store && App.store.config.settings) || {}).theme === 'bluey' ? 'bluey' : 'marauder';
      return App.THEME_HOUSE[t];
    },
    houseName: function () {
      var n = String(((App.store && App.store.config.house) || {}).name || '').trim();
      return App.SEED_NAMES.indexOf(n) >= 0 ? App.themeHouse().name : n;
    },
    houseMotto: function () {
      var h = (App.store && App.store.config.house) || {};
      if (h.motto) return h.motto;
      return App.SEED_NAMES.indexOf(String(h.name || '').trim()) >= 0 ? App.themeHouse().motto : '';
    },

    // the house theme (old saved names fall back to Marauder)
    THEMES: [['marauder', 'Marauder (parchment and ink)'], ['bluey', 'Bluey (sunny blue and orange)']],
    // what a point looks like: Marauder = house-point gem, Bluey = dog bone; and the bonus sparkle
    pointIcon: function () { return document.documentElement.dataset.theme === 'bluey' ? '🥣' : '💎'; },
    // the home's money (🔑 → Home → Money), an ISO code like GBP or INR. Pocket money and savings jars use it.
    CURRENCIES: [['GBP', '£ Pound'], ['EUR', '€ Euro'], ['USD', '$ US dollar'], ['INR', '₹ Rupee'], ['AUD', 'A$ Australian dollar'],
      ['CAD', 'C$ Canadian dollar'], ['NZD', 'NZ$ New Zealand dollar'], ['CHF', 'CHF Swiss franc'], ['SEK', 'kr Swedish krona'],
      ['NOK', 'kr Norwegian krone'], ['DKK', 'kr Danish krone'], ['PLN', 'zł Złoty'], ['AED', 'AED Dirham'], ['SGD', 'S$ Singapore dollar'],
      ['ZAR', 'R Rand'], ['JPY', '¥ Yen'], ['CNY', '¥ Yuan']],
    currency: function () { return ((App.store && App.store.config.settings) || {}).currency || 'GBP'; },
    // n as money: the card's own money sign if it has one (older cards), else the home's currency
    money: function (n, sign) {
      n = Math.round((+n || 0) * 100) / 100;
      var d = n % 1 ? 2 : 0;
      if (sign) return (n < 0 ? '−' : '') + sign + Math.abs(n).toFixed(d);
      var settings = (App.store && App.store.config.settings) || {};
      try {
        return new Intl.NumberFormat(settings.locale || undefined, { style: 'currency', currency: App.currency(), currencyDisplay: 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
      } catch (e) { return App.currency() + ' ' + n.toFixed(d); }
    },
    bonusIcon: function () { return document.documentElement.dataset.theme === 'bluey' ? '🎉' : '✨'; },
    applyTheme: function () {
      var t = ((App.store && App.store.config.settings) || {}).theme;
      t = t === 'bluey' ? 'bluey' : 'marauder';
      if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t;
    },

    show: function (i) {
      App.current = i;
      App.currentId = App.visible && App.visible[i] ? App.visible[i].id : null;
      App.pages.forEach(function (p, pi) { p.classList.toggle('active', pi === i); });
      document.querySelectorAll('.ph-drawer .ph-navpage').forEach(function (b, bi) {
        b.classList.toggle('active', bi === i);
        // the side menu (or the phone's bottom bar) scrolls so the page you are on is in sight
        if (bi === i && b.scrollIntoView) { try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
      });
      var entered = App._shownId !== App.currentId || App._shownAt !== i;
      App._shownId = App.currentId; App._shownAt = i;
      App.instances.forEach(function (inst) { if (inst._page === i && inst.onShow) inst.onShow(entered); });
    },

    // side drawer: a slim rail like a phone app's, each button an icon with its name underneath
    renderNav: function (root, pages) {
      root.classList.add('has-nav');
      var nav = U.el('nav', 'ph-drawer');
      var name = App.houseName();
      var house = U.el('div', 'ph-house');
      house.appendChild(U.el('span', 'ph-house-crest', (name.replace(/^the\s+/i, '').trim().charAt(0) || '✦').toUpperCase()));
      var nm = U.el('span', 'ph-house-name', name);
      var motto = App.houseMotto();
      if (motto) nm.appendChild(U.el('small', 'ph-house-motto', motto));
      house.appendChild(nm);
      nav.appendChild(house);
      function item(icon, label, cls) {
        var b = U.el('button', 'ph-dbtn' + (cls ? ' ' + cls : ''));
        b.appendChild(typeof icon === 'string' ? U.el('span', 'ph-dicon', icon) : icon);
        b.appendChild(U.el('span', 'ph-dlabel', label));
        b.title = label;
        return b;
      }
      // who is using the frame: tap to switch (with their PIN if they have one)
      var me = App.profile();
      var people = PH.family ? PH.family.members(App.ctx) : [];
      if (people.length && !App.draft) {
        var face = me ? PH.family.avatar(App.ctx, me, 34) : U.el('span', 'ph-dicon', '👤');
        face.classList.add('ph-dface');
        var who = item(face, '', 'ph-profile' + (me && me.role === 'kid' ? ' kid' : ''));
        var lab = who.querySelector('.ph-dlabel');
        lab.appendChild(U.el('b', null, me ? (me.nick || me.name) : 'Who?'));
        lab.appendChild(U.el('small', null, me ? (App.ROLE_NAMES[me.role] || me.role) : 'Tap'));
        // a kid sees how much screen time is left, right under their name
        if (me && me.role === 'kid') { lab.appendChild(U.el('span', 'ph-timeleft')); setTimeout(App.showTimeLeft, 0); }
        who.title = me ? me.name + ' (tap to switch)' : 'Who’s here?';
        who.onclick = App.switchProfile;
        nav.appendChild(who);
      }
      var list = U.el('div', 'ph-drawer-pages');
      pages.forEach(function (p, i) {
        var b = item(p.icon || '✦', p.title || 'Page ' + (i + 1), 'ph-navpage' + (p.who && p.who.length ? ' limited' : ''));
        b.onclick = function () { App.show(i); };
        list.appendChild(b);
      });
      if (App.draft) {
        var np = item('＋', 'New page', 'ph-newpage');
        np.onclick = function () { PH.Designer.newPage(); };
        list.appendChild(np);
      }
      nav.appendChild(list);
      var foot = U.el('div', 'ph-drawer-foot');
      if (!App.draft && (!me || PH.data.canManage(me) || !people.length)) {
        var des = item('✎', 'Design', 'ph-design');
        des.title = 'Design this page'; des.onclick = function () { App.design(); };
        foot.appendChild(des);
      }
      // grown-ups: one tap swaps the look of every screen (Marauder ⇄ Bluey)
      if (!App.draft && me && PH.data.canManage(me)) {
        var bl = document.documentElement.dataset.theme === 'bluey';
        var th = item(bl ? '📜' : '🐶', bl ? 'Marauder' : 'Bluey', 'ph-themebtn');
        th.title = 'Switch the theme to ' + (bl ? 'Marauder' : 'Bluey');
        th.onclick = function () {
          var to = bl ? 'marauder' : 'bluey';
          document.documentElement.dataset.theme = to;
          App.store.edit('config', function (c) { c.settings = Object.assign({}, c.settings, { theme: to }); },
            { who: me.name, what: 'switched the theme to ' + (bl ? 'Marauder' : 'Bluey') }).catch(function (e) { PH.toast('Could not switch: ' + e.message); });
        };
        foot.appendChild(th);
        // grown-ups: quick volume for every screen
        var vol = item('🔊', 'Volume', 'ph-volbtn'); vol.title = 'Volume';
        vol.onclick = function () {
          var c = ((App.store.config.settings || {}).sound) || {}, night = c.nightVolume != null && c.nightVolume !== '' && PH.sound.isNight();
          var key = night ? 'nightVolume' : 'volume', cur = night ? c.nightVolume : c.volume == null ? 70 : c.volume;
          var box = U.el('div', 'ph-volpop');
          box.appendChild(PH.sound.slider(cur, function (v) { var p = {}; p[key] = v; PH.sound.save(p, me.name); }));
          box.appendChild(U.el('p', 'ph-hint', night ? 'Night volume (until ' + ((App.store.config.settings.night || {}).to || '06:30') + ')' : 'Every screen plays timers and alerts at this volume.'));
          PH.ask('🔊 Volume', box, [{ label: 'Done', value: true }]);
        };
        foot.appendChild(vol);
        // parental lock on: one tap locks this screen
        if (PH.lock && PH.lock.on()) {
          var lockb = item('🔒', 'Lock', 'ph-lockbtn'); lockb.title = 'Lock this screen';
          lockb.onclick = function () { PH.lock.lockNow(); };
          foot.appendChild(lockb);
        }
      }
      // anyone: put this screen to sleep now (a tap wakes it)
      if (!App.draft) {
        var zz = item('💤', 'Sleep', 'ph-sleepbtn'); zz.title = 'Sleep (tap to wake)';
        zz.onclick = function () { PH.night.sleepNow(); };
        foot.appendChild(zz);
      }
      var key = item('🔑', 'Grown-ups');
      var badge = U.el('span', 'ph-dbadge');
      key.appendChild(badge);
      function pending() {
        var n = App.pendingCount();
        badge.textContent = n; badge.style.display = n ? '' : 'none';
        key.classList.toggle('has-pending', !!n);
        return n;
      }
      key.onclick = function () { App.openAdmin(pending() ? 'approvals' : null); };
      pending();
      if (!App.draft) foot.appendChild(key);
      nav.appendChild(foot);
      root.appendChild(nav);
      App.dataListeners.push(pending);
      if (App._swipe) return;
      App._swipe = true;
      var x0 = null, y0 = 0;
      root.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1 || e.target.closest('input,textarea,.ph-scroll,.ph-modal-back,.ph-admin')) { x0 = null; return; }
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      }, { passive: true });
      root.addEventListener('touchend', function (e) {
        if (x0 == null) return;
        var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        x0 = null;
        if (Math.abs(dx) < 140 || Math.abs(dy) > 90 || App.pages.length < 2) return;
        var n = App.pages.length;
        App.show((App.current + (dx < 0 ? 1 : n - 1)) % n);
      }, { passive: true });
    },

    pendingCount: function () {
      var a = App.store.activity || {}, n = (a.requests || []).length + (a.unlockAsks || []).length;
      Object.keys(a.done || {}).forEach(function (d) {
        Object.keys(a.done[d]).forEach(function (t) {
          Object.keys(a.done[d][t]).forEach(function (m) { if (a.done[d][t][m].state === 'pending') n++; });
        });
      });
      return n;
    },

    // ── profiles: each screen remembers who is using it ──
    ROLE_NAMES: { admin: 'Parent', parent: 'Parent', kid: 'Kid' },
    profile: function () {
      var cfg = App.store && App.store.config;
      if (!cfg) return null;
      var ms = PH.data.members(cfg);
      function find(id) { return id ? ms.filter(function (m) { return m.id === id; })[0] || null : null; }
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('ph.profile') || 'null'); } catch (e) { saved = null; }
      return find(saved && saved.id) || App.homeProfile();
    },
    // the grown-up the frame rests on (after a kid's time runs out)
    homeProfile: function () {
      var ms = PH.data.members(App.store.config), id = (App.store.config.settings || {}).homeProfile;
      return ms.filter(function (m) { return m.id === id && m.role !== 'kid'; })[0] || null;
    },
    // which pages a person can see: page.who is roles and/or member ids; empty = everyone; parents see every page
    canSee: function (page, me) {
      var who = page.who, mine = me && (App.store.config.menu || {})[me.id];
      if (mine && page.id && mine.indexOf(page.id) < 0) return false;
      if (!who || !who.length) return true;
      if (!(App.store.config.members || []).length) return true;
      if (!me) return false;
      // 🔑 → 🧭 Sidebar menu: a person's own list of pages (missing = every page they're allowed)
      var mine = (App.store.config.menu || {})[me.id];
      if (mine && page.id && mine.indexOf(page.id) < 0) return false;
      if (PH.data.canManage(me)) return true;
      return who.indexOf(me.role) >= 0 || who.indexOf(me.id) >= 0;
    },
    setProfile: function (m, quiet) {
      var was = App.profile();
      localStorage.setItem('ph.profile', JSON.stringify(m ? { id: m.id, at: Date.now() } : null));
      if (!m) localStorage.removeItem('ph.profile');
      if (!quiet && m && (!was || was.id !== m.id)) PH.toast('Hello ' + m.name + '!');
      App.render();
    },
    switchProfile: function () {
      var who = PH.family.members(App.ctx);
      PH.family.pin(App.ctx, 'Who’s using the frame?', who).then(function (m) {
        if (!m) return;
        var till = m.role === 'kid' && App.lockedUntil(m.id), q = !till && PH.quiet.locked(m);
        if (till || q) {
          var why = till ? (m.nick || m.name) + '’s screen time is used up until ' + App.untilText(till) + '.' : PH.quiet.text(q);
          return PH.quiet.blocked(App.ctx, m, why).then(function (ok) { if (ok) App.setProfile(m); });
        }
        // a grown-up who just typed their PIN can open the Grown-ups' Room without typing it again
        if (PH.data.canManage(m) && m.pin) PH.family.session = { member: m, until: Date.now() + 5 * 60000 };
        App.setProfile(m);
      });
    },
    // ── screen time: a kid uses the frame for their limit (default 15 min) in one go, then their profile is
    // locked on every screen (default 2 hours) until the time is over or a parent unlocks it ──
    kidLimit: function (m) {
      var s = (App.store.config.settings || {});
      return { min: m.screenMinutes != null ? +m.screenMinutes : s.kidLimitMinutes != null ? +s.kidLimitMinutes : 15,
               hours: m.lockHours != null ? +m.lockHours : s.kidLockHours != null ? +s.kidLockHours : 2,
               day: m.dailyMinutes != null ? +m.dailyMinutes : s.kidDailyMinutes != null ? +s.kidDailyMinutes : 60,
               bonus: App.screenBonus(m.id) };
    },
    // extra minutes today from the rewards shop
    screenBonus: function (id) {
      var b = ((App.store && App.store.activity) || {}).screenBonus || {};
      return (b[PH.data.dayKey()] || {})[id] || 0;
    },
    // minutes a kid has used today, on all screens together
    usedToday: function (id) {
      var sc = ((App.store && App.store.activity) || {}).screen || {};
      return (sc[PH.data.dayKey()] || {})[id] || 0;
    },
    untilText: function (t) {
      var d = new Date(t), now = new Date();
      return d.toDateString() === now.toDateString() ? U.time(d) : (d.getHours() || d.getMinutes() ? 'tomorrow ' + U.time(d) : 'tomorrow');
    },
    lockedUntil: function (id) {
      var l = ((App.store && App.store.activity) || {}).locks; l = l && l[id];
      return l && l > Date.now() ? l : 0;
    },
    _usage: function (u) {
      if (u) { localStorage.setItem('ph.screen', JSON.stringify(u)); return u; }
      try { return JSON.parse(localStorage.getItem('ph.screen') || '{}') || {}; } catch (e) { return {}; }
    },
    // milliseconds of screen time a kid has left now: the shorter of this sitting and today's total (null = no limit)
    timeLeft: function (me) {
      var L = App.kidLimit(me), now = Date.now(), left = Infinity;
      var r = App._usage()[me.id] || { ms: 0, last: now, pend: 0 };
      var ms = now - r.last > Math.max(L.hours, 0.5) * 3600000 ? 0 : r.ms;
      if (L.min) left = Math.min(left, L.min * 60000 - ms);
      if (L.day) left = Math.min(left, (L.day + L.bonus - App.usedToday(me.id)) * 60000 - (r.pend || 0));
      return left === Infinity ? null : Math.max(0, left);
    },
    showTimeLeft: function () {
      var el = document.querySelector('.ph-timeleft'), me = App.profile();
      if (!el) return;
      var left = me && me.role === 'kid' ? App.timeLeft(me) : null;
      el.hidden = left == null;
      var role = el.parentNode.querySelector('small');
      if (role) role.hidden = left != null;            // the time left takes the place of "Kid"
      if (left == null) return;
      var min = Math.ceil(left / 60000);
      el.textContent = '⏳ ' + (min >= 60 ? Math.floor(min / 60) + 'h ' + (min % 60 ? (min % 60) + 'm' : '') : min + ' min') + ' left';
      el.classList.toggle('low', min <= 3);
      el.parentNode.parentNode.title = me.name + ': ' + min + ' minute' + (min === 1 ? '' : 's') + ' of screen time left (tap to switch)';
      if (min <= 2 && App._warned !== me.id) { App._warned = me.id; PH.toast((me.nick || me.name) + ', ' + (min <= 1 ? 'one minute' : 'two minutes') + ' of screen time left!'); }
      if (min > 2 && App._warned === me.id) App._warned = null;
    },
    screenTick: function () {
      var me = App.profile(), now = Date.now();
      if (!me || me.role !== 'kid' || App.draft) return;
      if (App.lockedUntil(me.id)) { App.kidLocked(me); return; }
      var q = PH.quiet.locked(me);
      if (q) { App.kidLocked(me, q.until, PH.quiet.text(q)); return; }
      var L = App.kidLimit(me);
      if (document.hidden) return;
      var u = App._usage(), r = u[me.id] || { ms: 0, last: now, pend: 0 };
      if (now - r.last > Math.max(L.hours, 0.5) * 3600000) r.ms = 0;     // a long break: a fresh start
      var step = Math.min(now - r.last, 60000);
      r.ms += step; r.pend = (r.pend || 0) + step; r.last = now;
      // the day's total is shared by every screen: a whole minute at a time
      var mins = Math.floor(r.pend / 60000), day = PH.data.dayKey();
      if (mins) {
        r.pend -= mins * 60000;
        App.store.edit('activity', function (a) {
          var sc = a.screen = a.screen || {};
          Object.keys(sc).sort().slice(0, -7).forEach(function (k) { delete sc[k]; });   // keep a week
          sc[day] = sc[day] || {}; sc[day][me.id] = (sc[day][me.id] || 0) + mins;
        });
      }
      u[me.id] = r; App._usage(u);
      App.showTimeLeft();
      if (L.day && App.usedToday(me.id) >= L.day + L.bonus) {
        var mid = new Date(); mid.setHours(24, 0, 0, 0);
        delete u[me.id]; App._usage(u);
        App.store.edit('activity', function (a) { a.locks = a.locks || {}; a.locks[me.id] = mid.getTime(); },
          { who: me.name, what: 'used up today’s ' + L.day + ' minutes of screen time (locked until tomorrow)' });
        App.kidLocked(me, mid.getTime());
        return;
      }
      if (!L.min || r.ms < L.min * 60000) return;
      var until = now + (L.hours || 0) * 3600000;
      delete u[me.id]; App._usage(u);
      if (!L.hours) { App.kidLocked(me, 0); return; }
      App.store.edit('activity', function (a) { a.locks = a.locks || {}; a.locks[me.id] = until; },
        { who: me.name, what: 'used up ' + L.min + ' minutes of screen time (locked until ' + U.time(new Date(until)) + ')' });
      App.kidLocked(me, until);
    },
    kidLocked: function (me, until, why) {
      var now = App.profile();
      if (!now || now.id !== me.id) return;          // already sent away (another screen locked them)
      until = until == null ? App.lockedUntil(me.id) : until;
      localStorage.removeItem('ph.profile');
      document.querySelectorAll('.ph-modal-back').forEach(function (b) { b.remove(); });
      PH.toast(why ? (me.nick || me.name) + ': ' + why : 'Screen time’s up, ' + (me.nick || me.name) + '! ' + (until ? 'Your profile is locked until ' + App.untilText(until) + '.' : 'Take a break.'));
      App.currentId = null; App.current = 0;
      App.render();
    },
    unlockKid: function (m, by) {
      var u = App._usage(); delete u[m.id]; App._usage(u);
      return App.store.edit('activity', function (a) { PH.quiet.letOff(a, m); },
        { who: by ? by.name : '?', what: 'unlocked ' + m.name + '’s screen time' });
    },
    kidTimeUp: function () {
      var me = App.profile();
      if (!me || me.role !== 'kid' || document.querySelector('.ph-admin,.ph-designing')) return;
      var home = App.homeProfile();
      localStorage.removeItem('ph.profile');
      PH.toast('Time’s up, ' + me.name + '. ' + (home ? 'Back to ' + home.name + '.' : 'See you soon!'));
      document.querySelectorAll('.ph-modal-back').forEach(function (b) { b.remove(); });
      App.currentId = null; App.current = 0;
      App.render();
    },

    // ── after an update the server is newer than this screen's files: load the new app (once per version) ──
    serverVersion: function (v) {
      if (!v || v === VERSION || App.mock) return;
      var key = 'ph.reloadedFor';
      try { if (sessionStorage.getItem(key) === v) return; } catch (e) {}
      clearTimeout(App._reloadT);
      (function later() {
        // not in the middle of something: the Grown-ups' Room, the designer, a dialog or a drawing
        if (document.querySelector('.ph-admin,.ph-designing,.ph-modal-back,.ph-inking')) { App._reloadT = setTimeout(later, 30000); return; }
        try { sessionStorage.setItem(key, v); } catch (e) {}
        location.reload();
      })();
    },

    // ── the page designer: works on a copy of the pages, shown live ──
    design: function () {
      var start = function (m) {
        if (!m) return;
        var go = function () { PH.Designer.start(m); };
        if (PH.Designer && PH.Admin) go();
        else (PH.Admin ? Promise.resolve() : loadScript('core/admin.js?v=' + VERSION))
          .then(function () { return PH.Designer ? null : loadScript('core/designer.js?v=' + VERSION); }).then(go);
      };
      PH.family.grownUp(App.ctx, 'Grown-ups design pages').then(start);
    },

    openAdmin: function (tab) {
      var go = function () {
        PH.family.grownUp(App.ctx, 'Grown-ups only').then(function (m) {
          if (m) PH.Admin.open(App.ctx, m, tab);
        });
      };
      if (PH.Admin) go();
      else loadScript('core/admin.js?v=' + VERSION).then(go);
    },

    // Timers by the wall clock, not setTimeout alone: when the frame's screen goes off, Android freezes the page's
    // timers, so a kid who walked away would still be on the frame hours later. A check every 15 s (and whenever the
    // page comes back) compares the time of the last touch with now.
    idle: function (secs, saverMin, kidMin) {
      App._idleCfg = { secs: secs || 0, saver: saverMin || 0, kid: kidMin || 0 };
      if (!App._idleBound) {
        App._idleBound = function () { App._lastTouch = Date.now(); App._saverFired = false; };
        ['touchstart', 'mousedown', 'keydown', 'pointerdown'].forEach(function (ev) { document.addEventListener(ev, App._idleBound, { passive: true, capture: true }); });
        document.addEventListener('visibilitychange', function () { if (!document.hidden) App.idleCheck(); });
        window.addEventListener('focus', App.idleCheck);
        setInterval(App.idleCheck, 15000);
        App._lastTouch = Date.now();
      }
      // a new person on the frame starts their own count
      var me = App.profile(), who = me ? me.id : '';
      if (App._idleWho !== who) { App._idleWho = who; App._lastTouch = Date.now(); }
    },
    idleCheck: function () {
      var c = App._idleCfg; if (!c || App.draft) return;
      var gone = Date.now() - (App._lastTouch || Date.now()), busy = document.querySelector('.ph-admin,.ph-designing');
      var me = App.profile();
      if (c.kid && me && me.role === 'kid' && gone >= c.kid * 60000 && !busy) { App.kidTimeUp(); return; }
      if (c.secs && App.pages && App.pages.length > 1 && App.current !== 0 && gone >= c.secs * 1000 && !busy && !document.querySelector('.ph-modal-back')) App.show(0);
      if (c.saver && gone >= c.saver * 60000 && !App._saverFired && App.screensaver) { App._saverFired = true; App.screensaver(); }
    },

    // full-screen photos when nobody has touched the frame for a while; a touch brings the map back
    // ?send: a small page for a phone, to send a message or voice note to the wall (modules/messages.js)
    sendPage: function () {
      var store = App.store, NONE = {};
      App.applyTheme();
      var ctx = App.ctx = { store: store, server: App.server, states: NONE, state: function () {}, me: null, toast: PH.toast, ask: PH.ask, util: U,
        onData: function () { return function () {}; }, every: function (fn, ms) { return setInterval(fn, ms); }, fire: function () {} };
      return loadScript('modules/messages.js?v=' + VERSION).then(function () {
        var root = document.getElementById('app');
        root.classList.add('ph-sendroot');
        PH.msg.page(root, ctx);
      });
    },

    // the photo screensaver (core/saver.js)
    screensaver: function () { if (PH.saver) PH.saver.start(); },

    renderStatus: function (server) {
      var s = App.statusEl = U.el('div', 'ph-status');
      document.getElementById('app').appendChild(s);
      server.onStatus(function (st) {
        if (st === 'connected') { s.className = 'ph-status ok'; s.textContent = ''; return; }
        s.className = 'ph-status show';
        s.textContent = st === 'connecting' ? 'Opening the castle gates…' : 'Lost the app server. Trying again…';
      });
    },

    // ── Home Assistant sign-in for this screen (?setup) ──
    setup: function (message) {
      var root = document.getElementById('app');
      root.textContent = '';
      var url = App.hassUrl();
      var signed = PH.Auth.load() && PH.Auth.hassUrl() === url;
      var box = U.el('div', 'ph-setup parchment');
      box.innerHTML =
        '<h1>Home Assistant</h1>' +
        '<p class="oath">The map and the smart-home tiles need it. Everything else works without it.</p>' +
        '<p class="ph-error" style="display:none"></p>' +
        '<label>Home Assistant address<input id="ph-url" type="url" readonly></label>' +
        '<p class="ph-state"></p>' +
        '<button class="ph-btn" id="ph-login">Sign in with Home Assistant</button>' +
        '<p class="ph-or">or paste a long-lived access token (your HA profile → Security)</p>' +
        '<textarea id="ph-token" rows="3" placeholder="eyJ0eXAiOiJKV1Qi…"></textarea>' +
        '<button class="ph-btn" id="ph-save">Use this token</button>' +
        '<p class="ph-small">The sign-in stays in this browser only. Each screen signs in once.</p>' +
        '<div class="ph-setup-foot"><button class="ph-btn ghost" id="ph-back">Back to the app</button>' +
        (signed ? '<button class="ph-btn ghost" id="ph-out">Sign this screen out</button>' : '') + '</div>';
      root.appendChild(box);
      var err = box.querySelector('.ph-error');
      if (message) { err.textContent = message; err.style.display = ''; }
      box.querySelector('#ph-url').value = url || 'Not set yet: 🔑 → Connections';
      box.querySelector('.ph-state').textContent = !url ? '' : signed ? 'This screen is signed in.' : 'This screen is not signed in yet.';
      box.querySelector('#ph-login').disabled = !url;
      box.querySelector('#ph-save').disabled = !url;
      box.querySelector('#ph-login').onclick = function () { PH.Auth.startLogin(url); };
      box.querySelector('#ph-save').onclick = function () {
        var tok = box.querySelector('#ph-token').value.trim();
        if (!tok) { PH.toast('Paste the token first'); return; }
        PH.Auth.useToken(url, tok);
        location.href = location.pathname;
      };
      box.querySelector('#ph-back').onclick = function () { location.href = location.pathname + (App.mock ? '?mock' : ''); };
      var out = box.querySelector('#ph-out');
      if (out) out.onclick = function () { PH.Auth.clear(); location.href = location.pathname + '?setup'; };
    }
  };

  document.addEventListener('DOMContentLoaded', App.boot);
})();

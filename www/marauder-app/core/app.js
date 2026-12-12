/* App shell: config, module registry, pages + navigation, sign-in screen, toasts.
 * A module is a plain script that calls MM.register('type', { create(el, cfg, ctx) {...} }).
 * See README "Writing a module". */
(function () {
  'use strict';
  var MM = window.MM = window.MM || {};
  var VERSION = MM.VERSION = '2.0.0';
  var modules = MM.modules = {};

  MM.register = function (type, def) { modules[type] = def; };

  // ── small helpers shared by modules ──────────────────────────────────────
  var U = MM.util = {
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
  MM.loadScript = loadScript;

  // ── toasts and confirm dialog ────────────────────────────────────────────
  MM.toast = function (msg) {
    var t = U.el('div', 'mm-toast', msg);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2600);
    setTimeout(function () { t.remove(); }, 3200);
  };

  // choices: [{label, value, cls}] ; resolves with the value, or null when dismissed
  MM.ask = function (title, text, choices) {
    return new Promise(function (resolve) {
      var back = U.el('div', 'mm-modal-back');
      var box = U.el('div', 'mm-modal parchment');
      box.appendChild(U.el('h2', null, title));
      if (text) box.appendChild(U.el('p', null, text));
      var row = U.el('div', 'mm-modal-buttons');
      (choices || [{ label: 'OK', value: true }]).forEach(function (c) {
        var b = U.el('button', 'mm-btn ' + (c.cls || ''), c.label);
        b.onclick = function (e) { e.stopPropagation(); back.remove(); resolve(c.value); };
        row.appendChild(b);
      });
      var cancel = U.el('button', 'mm-btn ghost', 'Cancel');
      cancel.onclick = function () { back.remove(); resolve(null); };
      row.appendChild(cancel);
      box.appendChild(row);
      back.appendChild(box);
      back.onclick = function (e) { if (e.target === back) { back.remove(); resolve(null); } };
      document.body.appendChild(back);
    });
  };

  // ── page layouts (the admin pages pick one; config can also give raw columns/areas) ──
  MM.LAYOUTS = {
    'map-side':   { label: 'Big left + side column', columns: '3fr 1fr', areas: ['main side'] },
    'wide-side':  { label: 'Top + main + side column', columns: '2fr 1fr', rows: 'auto 1fr', areas: ['top side', 'main side'] },
    'single':     { label: 'One column', columns: '1fr', areas: ['main'] },
    'two':        { label: 'Two columns', columns: '1fr 1fr', areas: ['left right'] },
    'three':      { label: 'Three columns', columns: '1fr 1fr 1fr', areas: ['left middle right'] },
    'grid':       { label: 'Four boxes', columns: '1fr 1fr', rows: '1fr 1fr', areas: ['a b', 'c d'] }
  };
  MM.layoutOf = function (page) {
    var l = MM.LAYOUTS[page.layout] || {};
    var areas = page.areas || l.areas || ['main'];
    var names = [];
    areas.join(' ').split(/\s+/).forEach(function (a) { if (a && names.indexOf(a) < 0) names.push(a); });
    return { columns: page.columns || l.columns || '1fr', rows: page.rows || l.rows, areas: areas, names: names };
  };

  // ── what a new house starts with (until someone saves from the admin pages) ──
  MM.defaultPages = function () {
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
          { type: 'rewards', area: 'side', grow: true }
        ] },
      { id: 'calendar', title: 'Calendar', icon: '\uD83D\uDCC5', layout: 'single',
        modules: [{ type: 'calendar', area: 'main', view: 'week', grow: true }] },
      { id: 'lists', title: 'Lists', icon: '\uD83D\uDCDC', layout: 'three',
        modules: [
          { type: 'todo', area: 'left', title: 'To-do', icon: '\u2712', entity: 'todo.tasks', grow: true },
          { type: 'todo', area: 'middle', title: 'Shopping', icon: '\uD83D\uDED2', entity: 'todo.shopping_list', grow: true },
          { type: 'photos', area: 'right', title: 'Memories', grow: true }
        ] }
    ];
  };
  MM.defaultRewards = function () {
    var D = MM.data;
    return [
      ['30 minutes of screen time', 10, '🎮'], ['Pick the dessert', 15, '🍨'],
      ['Stay up 30 minutes later', 25, '🌙'], ['Choose the family film', 30, '🎬'],
      ['A new book', 60, '📚'], ['Day out of your choice', 150, '🎡']
    ].map(function (r) { return { id: D.id(), name: r[0], cost: r[1], icon: r[2] }; });
  };
  // config.js can still give pages and map rooms; they seed the first save
  MM.seedConfig = function (file) {
    var rooms;
    (file.pages || []).forEach(function (p) { (p.modules || []).forEach(function (m) { if (m.type === 'marauders-map' && m.rooms) rooms = m.rooms; }); });
    return {
      v: 1,
      house: { name: (file.house && file.house.name) || 'The Marauder’s Map' },
      members: [], tasks: [], rewards: MM.defaultRewards(),
      floors: [MM.builtinFloor ? MM.builtinFloor(rooms) : { id: 'first', name: 'First Floor', builtin: 'first-floor' }],
      pages: file.pages || MM.defaultPages(),
      settings: { idleReturnSeconds: file.idleReturnSeconds != null ? file.idleReturnSeconds : 120, kidPins: false,
                  thresholds: { hot: 25, cold: 18, humid: 65 }, locale: file.locale, hour12: file.hour12 }
    };
  };

  MM.defaultConfig = { hass: { url: '' } };

  // ── the app ──────────────────────────────────────────────────────────────
  var App = MM.App = {
    boot: function () {
      var params = new URLSearchParams(location.search);
      var config = App.config = Object.assign({}, MM.defaultConfig, window.MARAUDER_CONFIG || {});
      App.mock = params.has('mock') || !!config.mock;
      App.wantAdmin = params.has('admin');
      if (params.has('setup')) { MM.Auth.load(); return App.setup(); }

      MM.Auth.handleRedirect().catch(function (e) {
        MM.toast('Sign-in failed: ' + e.message);
      }).then(function () {
        if (!App.mock && !MM.Auth.load()) return App.setup();
        return (App.mock ? loadScript('core/mock.js?v=' + VERSION) : Promise.resolve())
          .then(function () { return App.loadModules(); })
          .then(function () {
            var conn = App.conn = App.mock ? new MM.MockConnection(config) : new MM.Connection(MM.Auth.hassUrl(), MM.Auth);
            var root = document.getElementById('app');
            root.innerHTML = '<div class="mm-loading">Opening the map…</div>';
            App.renderStatus(conn);
            var started = false;
            conn.onStatus(function (st) {
              if (st !== 'connected' || started) return;
              started = true;
              var store = App.store = new MM.Store(conn);
              store.load().then(function () {
                if (!store.config) store.config = MM.seedConfig(config);
                if (!store.activity) store.activity = MM.data.emptyActivity();
                store.on(function (kind) {
                  if (kind === 'config') App.render();
                  else App.dataListeners.forEach(function (fn) { try { fn(kind); } catch (e) { console.error(e); } });
                });
                conn.onStates(function (changed) {
                  App.instances.forEach(function (i) { if (i.update) { try { i.update(changed); } catch (e) { console.error(e); } } });
                });
                return App.loadModules().then(function () {
                  App.render();
                  if (App.wantAdmin) App.openAdmin();
                });
              }).catch(function (e) { App.fatal(e); });
            });
            conn.connect();
          });
      }).catch(App.fatal);
    },

    fatal: function (e) {
      console.error(e);
      document.body.appendChild(U.el('pre', 'mm-fatal', String(e && e.stack || e)));
    },

    loadModules: function () {
      var pages = (App.store && App.store.config && App.store.config.pages) || MM.defaultPages();
      var need = { 'marauders-map': 1 };
      pages.forEach(function (p) { (p.modules || []).forEach(function (m) { need[m.type] = m.src || 1; }); });
      return Promise.all(Object.keys(need).filter(function (t) { return !modules[t]; }).map(function (t) {
        var src = need[t] === 1 ? 'modules/' + t + '.js?v=' + VERSION : need[t];
        return loadScript(src).catch(function (e) { console.error(e); MM.toast(e.message); });
      }));
    },

    // (re)build every page from the stored config
    render: function () {
      var store = App.store, conn = App.conn, cfg = store.config;
      var settings = cfg.settings || {};
      (App.instances || []).forEach(function (i) { if (i.destroy) try { i.destroy(); } catch (e) { console.error(e); } });
      (App.timers || []).forEach(clearInterval);
      App.timers = []; App.dataListeners = []; App.instances = [];
      var instances = App.instances;
      var root = document.getElementById('app');
      root.textContent = '';
      root.classList.remove('has-nav');
      var pagesEl = U.el('div', 'mm-pages');
      root.appendChild(pagesEl);

      var ctx = {
        conn: conn, store: store, config: App.config,
        get states() { return conn.states; },
        state: function (id) { return id ? conn.states[id] : undefined; },
        call: function (domain, service, data, target) {
          return conn.callService(domain, service, data, target).catch(function (e) {
            MM.toast('Home Assistant said no: ' + e.message); throw e;
          });
        },
        onData: function (fn) {
          App.dataListeners.push(fn);
          return function () { var i = App.dataListeners.indexOf(fn); if (i >= 0) App.dataListeners.splice(i, 1); };
        },
        every: function (fn, ms) { var t = setInterval(fn, ms); App.timers.push(t); return t; },
        toast: MM.toast, ask: MM.ask, util: U,
        locale: settings.locale || undefined, hour12: settings.hour12 == null ? undefined : settings.hour12
      };
      App.ctx = ctx;

      var pages = cfg.pages && cfg.pages.length ? cfg.pages : MM.defaultPages();
      App.pages = pages.map(function (page, pi) {
        var L = MM.layoutOf(page);
        var pageEl = U.el('section', 'mm-page');
        pageEl.style.gridTemplateColumns = L.columns;
        if (L.rows) pageEl.style.gridTemplateRows = L.rows;
        pageEl.style.gridTemplateAreas = L.areas.map(function (a) { return '"' + a + '"'; }).join(' ');
        var slots = {};
        L.names.forEach(function (a) {
          slots[a] = U.el('div', 'mm-slot');
          slots[a].style.gridArea = a;
          pageEl.appendChild(slots[a]);
        });
        (page.modules || []).forEach(function (mcfg) {
          var slot = slots[mcfg.area] || slots[L.names[0]];
          var def = modules[mcfg.type];
          var box = U.el('div', 'mm-module mm-' + mcfg.type + (def && def.card === false ? '' : ' mm-card parchment'));
          if (mcfg.grow || (def && def.card === false)) box.classList.add('grow');
          slot.appendChild(box);
          if (!def) { box.appendChild(U.el('p', 'mm-muted', 'Unknown module: ' + mcfg.type)); return; }
          var mctx = Object.create(ctx);
          mctx.cfg = mcfg;
          try {
            var inst = def.create(box, mcfg, mctx) || {};
            inst._page = pi;
            instances.push(inst);
          } catch (e) { console.error(e); box.appendChild(U.el('p', 'mm-muted', mcfg.type + ' failed: ' + e.message)); }
        });
        pagesEl.appendChild(pageEl);
        return pageEl;
      });

      App.renderNav(root, pages);
      App.show(Math.min(App.current || 0, App.pages.length - 1));
      if (App.mock && MM.mockPanel) MM.mockPanel(root, conn);
      App.idle(settings.idleReturnSeconds, settings.screensaverMinutes);
      if (App.statusEl) root.appendChild(App.statusEl);
    },

    show: function (i) {
      App.current = i;
      App.pages.forEach(function (p, pi) { p.classList.toggle('active', pi === i); });
      document.querySelectorAll('.mm-nav .mm-navpage').forEach(function (b, bi) { b.classList.toggle('active', bi === i); });
      App.instances.forEach(function (inst) { if (inst._page === i && inst.onShow) inst.onShow(); });
    },

    renderNav: function (root, pages) {
      root.classList.add('has-nav');
      var nav = U.el('nav', 'mm-nav');
      var house = U.el('div', 'mm-house', (App.store.config.house || {}).name || '');
      nav.appendChild(house);
      var mid = U.el('div', 'mm-navpages');
      pages.forEach(function (p, i) {
        var b = U.el('button', 'mm-navpage', (p.icon ? p.icon + ' ' : '') + (p.title || 'Page ' + (i + 1)));
        b.onclick = function () { App.show(i); };
        mid.appendChild(b);
      });
      if (pages.length < 2) mid.style.visibility = 'hidden';
      nav.appendChild(mid);
      var right = U.el('div', 'mm-navright');
      var pend = App.pendingCount();
      var key = U.el('button', 'mm-navkey', '🔑' + (pend ? ' ' + pend : ''));
      key.title = 'Grown-ups';
      if (pend) key.classList.add('has-pending');
      key.onclick = function () { App.openAdmin(pend ? 'approvals' : null); };
      right.appendChild(key);
      nav.appendChild(right);
      root.appendChild(nav);
      App.dataListeners.push(function () {
        var n = App.pendingCount();
        key.textContent = '🔑' + (n ? ' ' + n : '');
        key.classList.toggle('has-pending', !!n);
      });
      if (App._swipe) return;
      App._swipe = true;
      var x0 = null, y0 = 0;
      root.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1 || e.target.closest('input,textarea,.mm-scroll,.mm-modal-back,.mm-admin')) { x0 = null; return; }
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
      var a = App.store.activity || {}, n = (a.requests || []).length;
      Object.keys(a.done || {}).forEach(function (d) {
        Object.keys(a.done[d]).forEach(function (t) {
          Object.keys(a.done[d][t]).forEach(function (m) { if (a.done[d][t][m].state === 'pending') n++; });
        });
      });
      return n;
    },

    openAdmin: function (tab) {
      var go = function () {
        MM.family.grownUp(App.ctx, 'Grown-ups only').then(function (m) {
          if (m) MM.Admin.open(App.ctx, m, tab);
        });
      };
      if (MM.Admin) go();
      else loadScript('core/admin.js?v=' + VERSION).then(go);
    },

    idle: function (secs, saverMin) {
      clearTimeout(App._idleT); clearTimeout(App._saverT);
      function reset() {
        clearTimeout(App._idleT); clearTimeout(App._saverT);
        if (secs && App.pages.length > 1) App._idleT = setTimeout(function () {
          if (App.current !== 0 && !document.querySelector('.mm-admin,.mm-modal-back')) App.show(0);
        }, secs * 1000);
        if (saverMin) App._saverT = setTimeout(App.screensaver, saverMin * 60000);
      }
      if (!App._idleBound) {
        ['touchstart', 'mousedown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { App._idleBound(); }, { passive: true }); });
      }
      App._idleBound = reset;
      reset();
    },

    // full-screen photos when nobody has touched the frame for a while; a touch brings the map back
    screensaver: function () {
      if (document.querySelector('.mm-saver,.mm-admin,.mm-modal-back')) return;
      (MM.slideshow ? Promise.resolve() : loadScript('modules/photos.js?v=' + VERSION)).then(function () {
        var s = U.el('div', 'mm-saver');
        var clock = U.el('div', 'mm-saver-clock');
        s.appendChild(clock);
        var show = MM.slideshow(s, App.ctx, { seconds: 15 });
        function tick() { var d = new Date(); clock.innerHTML = '<b>' + U.time(d, App.ctx.locale, App.ctx.hour12) + '</b>' + d.toLocaleDateString(App.ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' }); }
        tick();
        var t = setInterval(tick, 10000);
        function close(e) { if (e) { e.preventDefault(); e.stopPropagation(); } show.stop(); clearInterval(t); s.remove(); App._idleBound(); }
        s.addEventListener('touchstart', close);
        s.addEventListener('mousedown', close);
        document.body.appendChild(s);
      });
    },

    renderStatus: function (conn) {
      var s = App.statusEl = U.el('div', 'mm-status');
      document.getElementById('app').appendChild(s);
      conn.onStatus(function (st, detail) {
        if (st === 'connected') { s.className = 'mm-status ok'; s.textContent = ''; return; }
        if (st === 'auth_invalid') { App.setup('Home Assistant refused the login' + (detail ? ' (' + detail + ')' : '') + '. Sign in again.'); return; }
        s.className = 'mm-status show';
        s.textContent = st === 'connecting' ? 'Connecting to the castle…' : 'Lost the castle. Trying again…';
      });
    },

    // ── sign-in screen ─────────────────────────────────────────────────────
    setup: function (message) {
      var config = App.config || MM.defaultConfig;
      var root = document.getElementById('app');
      root.textContent = '';
      var onHa = location.pathname.indexOf('/local/') >= 0;
      var url = MM.Auth.hassUrl() || (onHa ? location.origin : (config.hass && config.hass.url) || '');
      var box = U.el('div', 'mm-setup parchment');
      box.innerHTML =
        '<h1>The Marauder’s Map</h1>' +
        '<p class="oath">“I solemnly swear that I am up to no good.”</p>' +
        (message ? '<p class="mm-error"></p>' : '') +
        '<label>Home Assistant address<input id="mm-url" type="url" placeholder="http://192.168.1.10:8123"></label>' +
        '<button class="mm-btn" id="mm-login">Sign in with Home Assistant</button>' +
        '<p class="mm-or">or paste a long-lived access token (your HA profile → Security)</p>' +
        '<textarea id="mm-token" rows="3" placeholder="eyJ0eXAiOiJKV1Qi…"></textarea>' +
        '<button class="mm-btn" id="mm-save">Use this token</button>' +
        '<p class="mm-small">The token stays in this browser only. Nothing is saved on the server.</p>' +
        '<div class="mm-setup-foot"><button class="mm-btn ghost" id="mm-demo">Preview with demo data</button>' +
        (MM.Auth.data ? '<button class="mm-btn ghost" id="mm-out">Sign out</button>' : '') + '</div>';
      root.appendChild(box);
      if (message) box.querySelector('.mm-error').textContent = message;
      var urlIn = box.querySelector('#mm-url');
      urlIn.value = url;
      var loginBtn = box.querySelector('#mm-login');
      function sameOrigin() { try { return new URL(urlIn.value).origin === location.origin; } catch (e) { return false; } }
      function refresh() { loginBtn.disabled = !sameOrigin(); loginBtn.title = sameOrigin() ? '' : 'Only when the app is opened from Home Assistant (/local/...)'; }
      urlIn.oninput = refresh; refresh();
      loginBtn.onclick = function () { MM.Auth.startLogin(urlIn.value); };
      box.querySelector('#mm-save').onclick = function () {
        var tok = box.querySelector('#mm-token').value.trim();
        if (!urlIn.value || !tok) { MM.toast('Fill in the address and the token'); return; }
        MM.Auth.useToken(urlIn.value, tok);
        location.href = location.pathname;
      };
      box.querySelector('#mm-demo').onclick = function () { location.href = location.pathname + '?mock'; };
      var out = box.querySelector('#mm-out');
      if (out) out.onclick = function () { MM.Auth.clear(); location.href = location.pathname + '?setup'; };
    }
  };

  document.addEventListener('DOMContentLoaded', App.boot);
})();

/* To-do lists: live items for a todo.* entity. Uses todo/item/subscribe (HA 2024.1+),
 * and falls back to todo/item/list when the entity's state changes. */
(function () {
  'use strict';
  MM.watchTodo = function (ctx, id, cb) {
    var fallback = false;
    function list() {
      ctx.conn.send({ type: 'todo/item/list', entity_id: id })
        .then(function (r) { cb(r.items || []); }, function (e) { cb(null, e); });
    }
    var sub = ctx.conn.subscribe({ type: 'todo/item/subscribe', entity_id: id },
      function (ev) { cb(ev.items || []); },
      function () { fallback = true; list(); });
    return {
      update: function (changed) { if (fallback && changed.indexOf(id) >= 0) list(); },
      refresh: list,
      close: function () { if (sub) sub.close(); }
    };
  };

})();

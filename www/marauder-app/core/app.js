/* App shell: config, module registry, pages + navigation, sign-in screen, toasts.
 * A module is a plain script that calls MM.register('type', { create(el, cfg, ctx) {...} }).
 * See README "Writing a module". */
(function () {
  'use strict';
  var MM = window.MM = window.MM || {};
  var VERSION = MM.VERSION = '1.0.0';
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

  // ── family members (shared by family, chores, rewards) ───────────────────
  function members(config, states) {
    var list = (config.family && config.family.members) || null;
    if (!list || !list.length) {
      list = Object.keys(states).filter(function (id) { return id.indexOf('person.') === 0; })
        .sort().map(function (id) { return { person: id }; });
    }
    var palette = ['#7a1f1f', '#1f4a7a', '#2f6b2a', '#7a5a1f', '#5a1f7a', '#1f6b6b'];
    return list.map(function (m, i) {
      var st = m.person && states[m.person];
      var name = m.name || (st && st.attributes.friendly_name) || (m.person ? m.person.split('.')[1] : 'Member ' + (i + 1));
      var s = U.slug(name);
      return {
        name: name, slug: s, person: m.person,
        points: m.points || 'input_number.' + s + '_points',
        chores: m.chores || 'todo.' + s + '_chores',
        color: m.color || palette[i % palette.length],
        picture: m.picture || (st && st.attributes.entity_picture) || null
      };
    });
  }

  // ── default config (config.js overrides it) ──────────────────────────────
  MM.defaultConfig = {
    hass: { url: '' },
    locale: undefined,          // e.g. 'en-GB'; undefined = the browser's
    hour12: undefined,
    idleReturnSeconds: 120,     // go back to the first page after this long without a touch
    family: { members: null },  // null = every person.* in HA (see config.example.js)
    pages: [
      { title: 'The Map', icon: '\uD83D\uDDFA', columns: '3fr 1fr', areas: ['map side'],
        modules: [
          { type: 'marauders-map', area: 'map' },
          { type: 'clock', area: 'side' },
          { type: 'family', area: 'side', compact: true },
          { type: 'calendar', area: 'side', days: 4, max: 6, grow: true }
        ] },
      { title: 'Family', icon: '\u2B50', columns: '2fr 1fr', rows: 'auto 1fr', areas: ['fam rewards', 'chores rewards'],
        modules: [
          { type: 'family', area: 'fam' },
          { type: 'chores', area: 'chores', grow: true },
          { type: 'rewards', area: 'rewards', grow: true }
        ] },
      { title: 'Lists', icon: '\uD83D\uDCDC', columns: '1fr 1fr 1fr', areas: ['tasks shop cal'],
        modules: [
          { type: 'todo', area: 'tasks', title: 'To-do', icon: '\u2712', entity: 'todo.tasks', grow: true },
          { type: 'todo', area: 'shop', title: 'Shopping', icon: '\uD83D\uDED2', entity: 'todo.shopping_list', grow: true },
          { type: 'calendar', area: 'cal', days: 14, max: 20, grow: true }
        ] }
    ]
  };

  // ── the app ──────────────────────────────────────────────────────────────
  var App = MM.App = {
    boot: function () {
      var params = new URLSearchParams(location.search);
      var config = App.config = Object.assign({}, MM.defaultConfig, window.MARAUDER_CONFIG || {});
      App.mock = params.has('mock') || !!config.mock;
      if (params.has('setup')) { MM.Auth.load(); return App.setup(); }

      MM.Auth.handleRedirect().catch(function (e) {
        MM.toast('Sign-in failed: ' + e.message);
      }).then(function () {
        if (!App.mock && !MM.Auth.load()) return App.setup();
        return (App.mock ? loadScript('core/mock.js?v=' + VERSION) : Promise.resolve())
          .then(function () { return App.loadModules(config); })
          .then(function () {
            var conn = App.conn = App.mock ? new MM.MockConnection(config) : new MM.Connection(MM.Auth.hassUrl(), MM.Auth);
            App.render(config, conn);
            conn.connect();
          });
      }).catch(function (e) {
        console.error(e);
        document.body.appendChild(U.el('pre', 'mm-fatal', String(e && e.stack || e)));
      });
    },

    loadModules: function (config) {
      var need = {};
      config.pages.forEach(function (p) {
        p.modules.forEach(function (m) {
          if (!modules[m.type]) need[m.type] = m.src || ('modules/' + m.type + '.js?v=' + VERSION);
        });
      });
      return Promise.all(Object.keys(need).map(function (t) {
        return loadScript(need[t]).catch(function (e) { console.error(e); MM.toast(e.message); });
      }));
    },

    render: function (config, conn) {
      var root = document.getElementById('app');
      root.textContent = '';
      var instances = App.instances = [];
      var pagesEl = U.el('div', 'mm-pages');
      root.appendChild(pagesEl);

      var ctx = {
        conn: conn,
        config: config,
        get states() { return conn.states; },
        state: function (id) { return id ? conn.states[id] : undefined; },
        call: function (domain, service, data, target) {
          return conn.callService(domain, service, data, target).catch(function (e) {
            MM.toast('Home Assistant said no: ' + e.message); throw e;
          });
        },
        members: function () { return members(config, conn.states); },
        toast: MM.toast, ask: MM.ask, util: U,
        locale: config.locale, hour12: config.hour12
      };

      App.pages = config.pages.map(function (page, pi) {
        var pageEl = U.el('section', 'mm-page');
        pageEl.style.gridTemplateColumns = page.columns || '1fr';
        if (page.rows) pageEl.style.gridTemplateRows = page.rows;
        var areas = page.areas || ['main'];
        pageEl.style.gridTemplateAreas = areas.map(function (a) { return '"' + a + '"'; }).join(' ');
        var slots = {};
        page.modules.forEach(function (mcfg) {
          var area = mcfg.area || areas[0].split(/\s+/)[0];
          if (!slots[area]) {
            slots[area] = U.el('div', 'mm-slot');
            slots[area].style.gridArea = area;
            pageEl.appendChild(slots[area]);
          }
          var def = modules[mcfg.type];
          var box = U.el('div', 'mm-module mm-' + mcfg.type + (def && def.card === false ? '' : ' mm-card parchment'));
          if (mcfg.grow) box.classList.add('grow');
          slots[area].appendChild(box);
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

      conn.onStates(function (changed) {
        instances.forEach(function (i) { if (i.update) { try { i.update(changed); } catch (e) { console.error(e); } } });
      });

      if (App.pages.length > 1) App.renderNav(root, config);
      App.show(0);
      App.renderStatus(root, conn);
      if (App.mock && MM.mockPanel) MM.mockPanel(root, conn);
      App.idle(config);
    },

    show: function (i) {
      App.current = i;
      App.pages.forEach(function (p, pi) { p.classList.toggle('active', pi === i); });
      document.querySelectorAll('.mm-nav button').forEach(function (b, bi) { b.classList.toggle('active', bi === i); });
      App.instances.forEach(function (inst) { if (inst._page === i && inst.onShow) inst.onShow(); });
    },

    renderNav: function (root, config) {
      root.classList.add('has-nav');
      var nav = U.el('nav', 'mm-nav');
      config.pages.forEach(function (p, i) {
        var b = U.el('button', null, (p.icon ? p.icon + ' ' : '') + (p.title || 'Page ' + (i + 1)));
        b.onclick = function () { App.show(i); };
        nav.appendChild(b);
      });
      root.appendChild(nav);
      // swipe left / right between pages
      var x0 = null, y0 = 0;
      root.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1 || e.target.closest('input,textarea,.mm-scroll')) { x0 = null; return; }
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      }, { passive: true });
      root.addEventListener('touchend', function (e) {
        if (x0 == null) return;
        var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        x0 = null;
        if (Math.abs(dx) < 140 || Math.abs(dy) > 90) return;
        var n = App.pages.length;
        App.show((App.current + (dx < 0 ? 1 : n - 1)) % n);
      }, { passive: true });
    },

    idle: function (config) {
      var secs = config.idleReturnSeconds;
      if (!secs || App.pages.length < 2) return;
      var t;
      function reset() { clearTimeout(t); t = setTimeout(function () { if (App.current !== 0) App.show(0); }, secs * 1000); }
      ['touchstart', 'mousedown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, reset, { passive: true }); });
      reset();
    },

    renderStatus: function (root, conn) {
      var s = U.el('div', 'mm-status');
      root.appendChild(s);
      var shownAt = 0;
      conn.onStatus(function (st, detail) {
        if (st === 'connected') { s.className = 'mm-status ok'; s.textContent = ''; return; }
        if (st === 'auth_invalid') { App.setup('Home Assistant refused the login' + (detail ? ' (' + detail + ')' : '') + '. Sign in again.'); return; }
        s.className = 'mm-status show';
        s.textContent = st === 'connecting' ? 'Connecting to the castle…' : 'Lost the castle. Trying again…';
        shownAt = Date.now();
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
    ctx.conn.subscribe({ type: 'todo/item/subscribe', entity_id: id },
      function (ev) { cb(ev.items || []); },
      function () { fallback = true; list(); });
    return {
      update: function (changed) { if (fallback && changed.indexOf(id) >= 0) list(); },
      refresh: list
    };
  };

  // Points live in an input_number helper per person, so they survive restarts and
  // show up in HA too. add() never goes below 0.
  MM.points = {
    get: function (ctx, m) { var n = MM.util.num(ctx.state(m.points)); return n == null ? null : n; },
    add: function (ctx, m, delta) {
      var cur = MM.points.get(ctx, m);
      if (cur == null) { ctx.toast(m.points + ' does not exist yet. Open the Family page to set up points.'); return Promise.reject(new Error('no points helper')); }
      var st = ctx.state(m.points), max = st.attributes.max != null ? st.attributes.max : 1e9;
      var v = Math.max(0, Math.min(max, cur + delta));
      return ctx.call('input_number', 'set_value', { value: v }, { entity_id: m.points });
    },
    create: function (ctx, m) {
      return ctx.conn.send({ type: 'input_number/create', name: m.name + ' points', min: 0, max: 100000, step: 1, mode: 'box', icon: 'mdi:star' })
        .then(function (r) {
          if (r && r.id && 'input_number.' + r.id !== m.points) ctx.toast('Created input_number.' + r.id + '. Put it in config.js as points for ' + m.name + '.');
          else ctx.toast('Points ready for ' + m.name);
        }, function (e) { ctx.toast('Could not create the helper: ' + e.message + ' (needs an admin user)'); });
    }
  };
})();

/* The grown-ups' pages: approvals, people, tasks, rewards, the log, and (admins only)
 * pages and modules, floors and rooms, and settings. Opens over the app after a PIN.
 * Every save goes to HA's storage and lands in the audit log. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data, F = PH.family;
  var A = PH.Admin = {};

  // ── form helpers ─────────────────────────────────────────────────────────
  function el(tag, cls, text) { return U.el(tag, cls, text); }
  function field(label, input, hint) {
    var f = el('label', 'ad-field');
    f.appendChild(el('span', 'ad-label', label));
    f.appendChild(input);
    if (hint) f.appendChild(el('small', 'ad-hint', hint));
    return f;
  }
  function text(value, ph) { var i = el('input'); i.type = 'text'; i.value = value == null ? '' : value; if (ph) i.placeholder = ph; return i; }
  // pick an emoji from a grid (grouped), or type/paste any other one
  var AVATARS = ['pup-blue', 'pup-orange', 'pup-cream', 'pup-brown', 'pup-grey', 'pup-red', 'pup-navy', 'pup-mint', 'bone', 'ball', 'kite', 'sun', 'paw', 'icecream'];
  var EMOJI = [
    ['Pups & play', '🐶 🐕 🐩 🦮 🐾 🦴 🎾 ⚽ 🪁 🛝 🏖️ 🌈 ☀️ 🌻 🍦 🧁 🎈 🎉 🧸 🪀 🎨 🛼 🏊 🚲'],
    ['Animals', '🦄 🦖 🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦉 🦋 🐝 🐞 🐢 🐍 🦕 🐙 🦈 🐬 🐳 🦀 🐠 🦒 🦘 🦔 🐲'],
    ['Faces', '😀 😃 😄 😁 😆 😊 😇 🙂 😉 😍 🥰 😎 🤓 🥳 🤩 😜 🤪 🤠 😺 👻 🤖 👽 🎃 🧙 🧚 🧜 🦸 🦹 👸 🤴 🥷 🧑‍🚀'],
    ['Things', '⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ 🌙 ❄️ 🌸 🌻 🍀 🌵 🍄 🎈 🎨 🎸 🎹 🥁 ⚽ 🏀 🏈 🎾 🏓 🛹 🚲 🚀 ✈️ 🚂 🏎️ 🧸 🪁 🎮 📚 🔭 🧪 👑 💎'],
    ['Food', '🍎 🍓 🍒 🍉 🍌 🍍 🥑 🥕 🌽 🍕 🍔 🍟 🌮 🍩 🍪 🧁 🍰 🍦 🍫 🍿 🥨 🧃']
  ];
  function emojiPicker(value, icon) {
    var o = { value: value || '', icon: icon || '', onchange: null };
    var box = o.box = el('div', 'ad-emoji');
    var cur = el('button', 'ad-emoji-cur'); cur.type = 'button';
    var grid = el('div', 'ad-emoji-grid');
    var other = text('', 'or paste any emoji');
    other.className = 'ad-emoji-other';
    function set(v, ic) {
      o.value = ic ? '' : (v || ''); o.icon = ic || '';
      cur.textContent = o.value || (o.icon ? '' : '— none —');
      if (o.icon) { var im = el('img'); im.src = o.icon; im.alt = ''; cur.appendChild(im); }
      [].forEach.call(grid.querySelectorAll('.ad-emoji-pick'), function (b) { b.classList.toggle('on', b.dataset.icon ? b.dataset.icon === o.icon : b.textContent === o.value); });
      if (o.onchange) o.onchange(o.value);
    }
    // cartoon pups and playthings (our own drawings), first in the Bluey theme
    function avatars() {
      grid.appendChild(el('div', 'ad-emoji-group', 'Cartoon pups & things'));
      AVATARS.forEach(function (n) {
        var b = el('button', 'ad-emoji-pick ad-avatar-pick'); b.type = 'button'; b.dataset.icon = 'avatars/' + n + '.svg';
        var im = el('img'); im.src = b.dataset.icon; im.alt = n; b.appendChild(im);
        b.onclick = function () { set('', b.dataset.icon); box.classList.remove('open'); };
        grid.appendChild(b);
      });
    }
    var bluey = document.documentElement.dataset.theme === 'bluey';
    if (bluey) avatars();
    cur.onclick = function () { box.classList.toggle('open'); };
    EMOJI.forEach(function (g) {
      grid.appendChild(el('div', 'ad-emoji-group', g[0]));
      g[1].split(' ').forEach(function (e) {
        var b = el('button', 'ad-emoji-pick', e); b.type = 'button';
        b.onclick = function () { set(e); box.classList.remove('open'); };
        grid.appendChild(b);
      });
    });
    if (!bluey) avatars();
    var none = el('button', 'ph-btn ghost small', 'No emoji'); none.type = 'button';
    none.onclick = function () { set(''); box.classList.remove('open'); };
    other.oninput = function () { var v = other.value.trim(); if (v) set(Array.from(v).slice(0, 3).join('')); };
    var foot = el('div', 'ad-emoji-foot'); foot.appendChild(other); foot.appendChild(none);
    grid.appendChild(foot);
    // inside a <label>: a click on the grid's gaps must not 'click' the first button again
    grid.addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'INPUT') e.preventDefault(); });
    box.appendChild(cur); box.appendChild(grid);
    set(o.value, o.icon);
    return o;
  }
  function num(value, min) { var i = el('input'); i.type = 'number'; i.inputMode = 'numeric'; i.value = value == null ? '' : value; if (min != null) i.min = min; return i; }
  function check(value, label) {
    var w = el('label', 'ad-check');
    var i = el('input'); i.type = 'checkbox'; i.checked = !!value;
    w.appendChild(i); w.appendChild(el('span', null, label));
    w.input = i;
    return w;
  }
  function select(choices, value) {
    var s = el('select');
    choices.forEach(function (c) {
      var o = el('option', null, c[1]); o.value = c[0];
      if (String(c[0]) === String(value == null ? '' : value)) o.selected = true;
      s.appendChild(o);
    });
    return s;
  }
  function btn(label, cls, fn) { var b = el('button', 'ph-btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; return b; }
  function row() { var r = el('div', 'ad-row'); for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]); return r; }

  function entities(ctx, domains) {
    return Object.keys(ctx.states).filter(function (id) { return domains.indexOf(id.split('.')[0]) >= 0; })
      .map(function (id) { return [id, U.name(ctx.states[id], id) + '  ·  ' + id]; })
      .sort(function (a, b) { return a[1].localeCompare(b[1]); });
  }
  // an entity box you can type in: it searches names and ids as you type, with a filter per kind
  // (light, switch, …) and the area. Still a plain <input> to the code around it (.value, input/change events).
  function entitySelect(ctx, domains, value) {
    var t = text(value, 'Search ' + domains.join(', ') + '…');
    t.classList.add('ad-entity');
    t.autocomplete = 'off'; t.spellcheck = false;
    var pop = null, kind = '', hi = 0, shown = [];
    function all() {
      return Object.keys(ctx.states).filter(function (id) { return domains.indexOf(id.split('.')[0]) >= 0; })
        .map(function (id) { var st = ctx.states[id]; return { id: id, name: U.name(st, id), state: st.state, dc: (st.attributes || {}).device_class || '' }; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    function close() { if (pop) { pop.remove(); pop = null; } window.removeEventListener('resize', close); }
    function choose(id) {
      t.value = id; close();
      t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function place() {
      var r = t.getBoundingClientRect(), below = window.innerHeight - r.bottom;
      pop.style.left = Math.max(6, Math.min(r.left, window.innerWidth - pop.offsetWidth - 6)) + 'px';
      pop.style.width = Math.max(r.width, 340) + 'px';
      if (below < 260 && r.top > below) { pop.style.top = ''; pop.style.bottom = (window.innerHeight - r.top + 4) + 'px'; pop.style.maxHeight = Math.min(380, r.top - 10) + 'px'; }
      else { pop.style.bottom = ''; pop.style.top = (r.bottom + 4) + 'px'; pop.style.maxHeight = Math.min(380, below - 10) + 'px'; }
    }
    function paint() {
      if (!pop) return;
      var list = pop.querySelector('.ep-list'), chips = pop.querySelector('.ep-chips');
      var items = all(), q = t.value.trim().toLowerCase();
      var kinds = {};
      items.forEach(function (e) { var k = e.dc || e.id.split('.')[0]; kinds[k] = (kinds[k] || 0) + 1; });
      chips.textContent = '';
      var keys = Object.keys(kinds).sort();
      if (keys.length > 1) [''].concat(keys).forEach(function (k) {
        var c = el('button', 'ep-chip' + (k === kind ? ' on' : ''), k ? k.replace(/_/g, ' ') + ' ' + kinds[k] : 'All ' + items.length);
        c.type = 'button';
        c.onmousedown = function (e) { e.preventDefault(); kind = k; hi = 0; paint(); };
        chips.appendChild(c);
      });
      // what is typed searches name and id, word by word; the exact current id does not filter
      var words = items.some(function (e) { return e.id === t.value.trim(); }) ? [] : q.split(/\s+/).filter(Boolean);
      shown = items.filter(function (e) {
        if (kind && (e.dc || e.id.split('.')[0]) !== kind) return false;
        var hay = (e.name + ' ' + e.id).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      }).slice(0, 200);
      list.textContent = '';
      var none = el('div', 'ep-item ep-none', '— none —');
      none.onmousedown = function (e) { e.preventDefault(); choose(''); };
      list.appendChild(none);
      if (!items.length) list.appendChild(el('div', 'ep-empty', Object.keys(ctx.states).length ? 'No ' + domains.join('/') + ' entities in Home Assistant' : 'Home Assistant is not connected: type the entity id'));
      else if (!shown.length) list.appendChild(el('div', 'ep-empty', 'Nothing matches “' + t.value + '”'));
      shown.forEach(function (e, i) {
        var it = el('div', 'ep-item' + (e.id === t.value.trim() ? ' cur' : '') + (i === hi ? ' hi' : ''));
        it.appendChild(el('b', null, e.name));
        it.appendChild(el('small', null, e.id + '  ·  ' + e.state));
        it.onmousedown = function (ev) { ev.preventDefault(); choose(e.id); };
        list.appendChild(it);
      });
      place();
    }
    function open() {
      if (pop) return;
      pop = el('div', 'ph-entpick');
      pop.appendChild(el('div', 'ep-chips')); pop.appendChild(el('div', 'ep-list'));
      document.body.appendChild(pop);
      window.addEventListener('resize', close);
      hi = -1; paint();
    }
    t.addEventListener('focus', function () { t.select(); open(); });
    t.addEventListener('click', open);
    t.addEventListener('input', function (e) { if (e.isTrusted !== false && pop) { hi = 0; paint(); } });
    t.addEventListener('blur', function () { setTimeout(close, 120); });
    t.addEventListener('keydown', function (e) {
      if (!pop) { if (e.key === 'ArrowDown') open(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, Math.min(shown.length - 1, hi + (e.key === 'ArrowDown' ? 1 : -1))); paint(); }
      else if (e.key === 'Enter' && shown[hi]) { e.preventDefault(); choose(shown[hi].id); }
      else if (e.key === 'Escape') close();
    });
    if (value && Object.keys(ctx.states).length && !ctx.states[value]) t.classList.add('ad-missing');
    t.title = value || '';
    return t;
  }
  A.entityPicker = entitySelect;
  // several entities: one select per line, plus "add"
  function multiEntity(ctx, domains, values) {
    var w = el('div', 'ad-multi');
    function add(v) {
      var line = el('div', 'ad-row');
      var s = entitySelect(ctx, domains, v);
      line.appendChild(s);
      line.appendChild(btn('✕', 'ghost small', function () { line.remove(); }));
      w.insertBefore(line, more);
    }
    var more = btn('+ add', 'ghost small', function () { add(''); });
    w.appendChild(more);
    (values || []).forEach(add);
    w.value = function () { return [].slice.call(w.querySelectorAll('select,input')).map(function (s) { return s.value.trim(); }).filter(Boolean); };
    return w;
  }
  // pick a map icon from a grid of pictures (PH.MAP_ICONS[kind]); idFn gives the entity, for the 'auto' look
  function iconChoice(kind, value, idFn, hint) {
    var w = el('div', 'ad-iconpick'), grid = el('div', 'ad-icongrid');
    var cur = el('button', 'ad-iconcur'); cur.type = 'button'; cur.title = 'Map icon';
    w.value = value || 'auto';
    function file(v) {
      var id = idFn ? idFn() : '';
      if (kind === 'light') return 'map/' + PH.mapIconFile('light', PH.lightShape(v, id, hint), 'on');
      if (kind === 'motion') return null;          // shown as an emoji
      return 'map/' + PH.mapIconFile(kind, PH.mapIconShape(kind, v), kind === 'smoke' ? 'ok' : null);
    }
    function pic(v) {
      var f = file(v), b = el('span', 'ad-iconimg');
      if (kind === 'motion') b.textContent = { none: '🚫', paws: '🐾', footprints: '👣' }[PH.mapIconShape('motion', v)] || '👣';
      else if (f) { var i = el('img'); i.src = f; i.alt = ''; b.appendChild(i); }
      return b;
    }
    function label(v) { var o = PH.MAP_ICONS[kind].filter(function (c) { return c[0] === v; })[0]; return o ? o[1] : v; }
    function paint() {
      cur.textContent = ''; cur.appendChild(pic(w.value)); cur.appendChild(el('span', 'ad-iconname', label(w.value)));
      cur.appendChild(el('span', 'ad-iconcaret', '▾'));
    }
    cur.onclick = function () {
      if (!grid.hidden && grid.childNodes.length) { grid.hidden = true; return; }
      grid.textContent = '';
      PH.MAP_ICONS[kind].forEach(function (c) {
        var b = el('button', 'ad-iconopt' + (c[0] === w.value ? ' on' : '')); b.type = 'button'; b.dataset.v = c[0];
        b.appendChild(pic(c[0])); b.appendChild(el('span', null, c[1]));
        b.onclick = function () { w.value = c[0]; grid.hidden = true; paint(); w.dispatchEvent(new Event('change')); };
        grid.appendChild(b);
      });
      grid.hidden = false;
      // keep the grid inside its box (lights sit at the right edge)
      grid.style.left = '0px';
      var box = (w.closest('details') || document.body).getBoundingClientRect(), g = grid.getBoundingClientRect();
      if (g.right > box.right - 8) grid.style.left = Math.min(0, box.right - 8 - g.right) + 'px';
      setTimeout(function () {
        document.addEventListener('click', function off(e) {
          if (!w.contains(e.target)) grid.hidden = true;
          if (grid.hidden) document.removeEventListener('click', off, true);
        }, true);
      }, 0);
    };
    grid.hidden = true;
    w.refresh = paint;
    paint();
    w.appendChild(cur); w.appendChild(grid);
    return w;
  }
  A.iconChoice = iconChoice;
  // lights, each with its own map icon
  function lightList(ctx, values, icons, hints) {
    var w = el('div', 'ad-multi');
    function add(v, ic, hint) {
      var line = el('div', 'ad-row ad-lightline');
      var s = entitySelect(ctx, ['light', 'switch'], v);
      var pick = iconChoice('light', ic, function () { return s.value; }, hint);
      s.addEventListener('change', pick.refresh); s.addEventListener('input', pick.refresh);
      line.appendChild(s); line.appendChild(pick);
      line.appendChild(btn('✕', 'ghost small', function () { line.remove(); }));
      line._get = function () { return { id: s.value.trim(), icon: pick.value }; };
      w.insertBefore(line, more);
    }
    var more = btn('+ add a light', 'ghost small', function () { add('', 'auto'); });
    w.appendChild(more);
    (values || []).forEach(function (v, i) { add(v, (icons || [])[i], (hints || {})[i]); });
    w.value = function () {
      var out = { lights: [], icons: [] };
      [].slice.call(w.querySelectorAll('.ad-lightline')).forEach(function (l) {
        var g = l._get(); if (!g.id) return; out.lights.push(g.id); out.icons.push(g.icon || 'auto');
      });
      return out;
    };
    return w;
  }
  // tick several of [[value, label]]
  function picks(choices, values) {
    var w = el('div', 'ad-picks');
    choices.forEach(function (c) {
      var b = el('button', 'ad-pick' + ((values || []).indexOf(c[0]) >= 0 ? ' on' : ''), c[1]); b.type = 'button';
      b.dataset.v = c[0];
      b.onclick = function () { b.classList.toggle('on'); w.dispatchEvent(new Event('change')); };
      w.appendChild(b);
    });
    w.value = function () { return [].slice.call(w.querySelectorAll('.ad-pick.on')).map(function (b) { return b.dataset.v; }); };
    return w;
  }
  function calChoices(ctx, writableOnly) {
    return PH.cal.sources(ctx).filter(function (c) { return !writableOnly || c.writable; }).map(function (c) { return [c.id, c.name]; });
  }
  function listChoices(ctx) { return PH.lists.all(ctx).map(function (l) { return [l.id, (l.icon ? l.icon + ' ' : '') + l.name]; }); }

  function when(ts) {
    var d = new Date(ts);
    return U.sameDay(d, new Date()) ? U.time(d) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + U.time(d);
  }

  A.option = function (ctx, m, o) {
    var v = m[o.key] != null ? m[o.key] : o.default;
    var input, get;
    if (o.type === 'bool') { var c = check(v, o.label); c.input.onchange = function () { m[o.key] = c.input.checked; }; return c; }
    if (o.type === 'number') { input = num(v); get = function () { return input.value === '' ? undefined : +input.value; }; }
    else if (o.type === 'select') { input = select(typeof o.choices === 'function' ? o.choices(ctx) : o.choices, v); get = function () { return input.value; }; }
    else if (o.type === 'entity') { input = entitySelect(ctx, o.domains || [o.domain], v); get = function () { return input.value || undefined; }; }
    else if (o.type === 'list') { input = select(listChoices(ctx), v || 'todo'); get = function () { return input.value; }; }
    else if (o.type === 'calendar') { input = select([['', 'The house default']].concat(calChoices(ctx, true)), v || ''); get = function () { return input.value || undefined; }; }
    else if (o.type === 'calendars') {
      input = picks(calChoices(ctx), v);
      input.addEventListener('change', function () { var x = input.value(); m[o.key] = x.length ? x : undefined; });
      return field(o.label, input);
    }
    else if (o.type === 'entities') {
      input = multiEntity(ctx, [o.domain], v);
      input.addEventListener('change', function () { var x = input.value(); m[o.key] = x.length ? x : undefined; });
      input.addEventListener('click', function () { setTimeout(function () { var x = input.value(); m[o.key] = x.length ? x : undefined; }, 0); });
      return field(o.label, input);
    } else if (o.type === 'thresholds') {
      var t = Object.assign({ hot: 25, cold: 18, humid: 65 }, v);
      var h = num(t.hot), c2 = num(t.cold), hu = num(t.humid);
      [h, c2, hu].forEach(function (i) { i.className = 'ad-small'; i.oninput = function () { m[o.key] = { hot: +h.value, cold: +c2.value, humid: +hu.value }; }; });
      return field(o.label, row(h, c2, hu));
    } else { input = text(v); get = function () { return input.value || undefined; }; }
    input.addEventListener('change', function () { m[o.key] = get(); });
    input.addEventListener('input', function () { m[o.key] = get(); });
    return field(o.label, input);
  };

  // who can see a page: roles and/or people; nothing ticked = everyone
  A.whoChoices = function (ctx) {
    return [['parent', 'Parents'], ['kid', 'Kids']].concat(
      F.members(ctx).map(function (m) { return [m.id, (m.emoji ? m.emoji + ' ' : '') + m.name]; }));
  };
  A.whoPicks = function (ctx, page) {
    var w = picks(A.whoChoices(ctx), page.who || []);
    w.addEventListener('change', function () { var x = w.value(); if (x.length) page.who = x; else delete page.who; });
    return w;
  };
  A.whoText = function (ctx, page) {
    if (!page.who || !page.who.length) return 'Everyone';
    var names = {}; A.whoChoices(ctx).forEach(function (c) { names[c[0]] = c[1]; });
    return page.who.map(function (w) { return names[w] || '?'; }).join(', ') + ' (and parents)';
  };
  // the small form pieces, for the page designer
  A.ui = { field: field, text: text, num: num, check: check, select: select, btn: btn, row: row, picks: picks };

  // ── the shell ────────────────────────────────────────────────────────────
  A.open = function (ctx, me, tab) {
    var old = document.querySelector('.ph-admin'); if (old) old.remove();
    var isAdmin = D.canManage(me);   // every parent gets every page, settings included
    var tabs = [
      ['approvals', '✅ Approvals'], ['people', '👪 People'], ['tasks', '🧹 Tasks'],
      ['rewards', '🎁 Rewards'], ['rota', '🔄 Chore rota'], ['bag', '🎒 School bag'], ['lists', '🛒 Lists'], ['bins', '🗑 Bins'], ['features', '✨ Wall features'], ['alerts', '🚨 Alerts'], ['sound', '🔊 Sound'], ['night', '🌙 Night & bedtime'], ['phones', '📱 Phone pings'], ['photos', '🖼 Photos'], ['log', '📜 Log']
    ];
    tabs = tabs.concat([['me', '🔐 PIN & theme']]);
    if (isAdmin) tabs = [['home', '🏡 Home'], ['connections', '🔌 Connections']].concat(tabs).concat([['menu', '🧭 Sidebar menu'], ['pages', '🗂 Pages'], ['modules', '📦 Modules'], ['calendars', '📅 Calendars'], ['floors', '🏠 Floors'], ['spells', '🪄 Spells'], ['assistant', '🎙 Assistant'], ['guests', '🛎 Guests'], ['backup', '💾 Backup'], ['updates', '🔄 Updates'], ['settings', '⚙️ Settings']]);
    // the House Map turned off (🔑 → 📦 Modules): its Floors and Spells pages go too
    if (PH.Mods && !PH.Mods.enabled('marauders-map')) tabs = tabs.filter(function (t) { return t[0] !== 'floors' && t[0] !== 'spells'; });
    if (tab === 'hass') tab = 'connections';      // the old Home Assistant tab
    if (me.setup) tab = 'people';
    var root = el('div', 'ph-admin');
    var side = el('nav', 'ad-tabs');
    var main = el('div', 'ad-main');
    var top = el('div', 'ad-top');
    top.appendChild(el('h1', null, 'The Grown-ups’ Room'));
    top.appendChild(el('span', 'ad-me', me.setup ? 'First-time setup' : 'Signed in: ' + me.name));
    // the HTML guide (docs/, built by tools/build-guide.js), served at /guide
    var guide = el('a', 'ph-btn ghost small ad-guide', '📖 Guide');
    guide.href = 'guide/'; guide.title = 'How everything works and how to set it up';
    top.appendChild(guide);
    // handing over to the other parent: sign in again as someone else
    if (!me.setup) top.appendChild(btn('Switch person', 'ghost small', function () {
      close();
      F.grownUp(ctx, 'Who is it?').then(function (m) { if (m) A.open(ctx, m, tab); });
    }));
    top.appendChild(btn('Done', 'small', close));
    root.appendChild(top);
    var body = el('div', 'ad-body');
    body.appendChild(side); body.appendChild(main);
    root.appendChild(body);
    document.body.appendChild(root);

    var current = tab || (PH.App.pendingCount() ? 'approvals' : 'tasks');
    tabs.forEach(function (t) {
      var b = el('button', 'ad-tab', t[1]);
      b.onclick = function () { current = t[0]; draw(); };
      b.dataset.tab = t[0];
      side.appendChild(b);
    });
    var off = ctx.onData(function () { if (current === 'approvals' || current === 'log') draw(); });
    function close() {
      if (off) off(); root.remove(); PH.family.session = null; PH.App.applyTheme();
      // opened from /admin: back to the app itself
      if (/\/admin$/.test(location.pathname)) history.replaceState(null, '', location.pathname.replace(/admin$/, '') + location.search);
    }
    A.close = close;

    var S = { ctx: ctx, me: me, isAdmin: isAdmin, redraw: draw,
      save: function (what, fn) {
        return ctx.store.edit('config', fn, { who: me.name, what: what }).then(function () { PH.toast('Saved'); draw(); });
      } };
    function draw() {
      [].forEach.call(side.children, function (b) { b.classList.toggle('on', b.dataset.tab === current); });
      main.textContent = '';
      main.scrollTop = 0;
      if (me.setup && !(ctx.store.config.members || []).some(function (m) { return D.canManage(m) && m.pin; })) {
        main.appendChild(el('p', 'ad-banner', 'Welcome! Start by adding yourself as a parent with a PIN. Until then anyone can open these pages.'));
      }
      (A.tabs[current] || A.tabs.tasks)(main, S);
    }
    draw();
  };

  A.tabs = {};

  // ── approvals ────────────────────────────────────────────────────────────
  A.tabs.approvals = function (main, S) {
    var ctx = S.ctx, act = ctx.store.activity, cfg = ctx.store.config;
    // kids whose screen time ran out
    var locked = F.members(ctx).filter(function (m) { return m.role === 'kid' && PH.App.lockedUntil(m.id); });
    if (locked.length) {
      main.appendChild(el('h2', null, '🔒 Screen time used up'));
      locked.forEach(function (m) {
        main.appendChild(row(el('span', 'ad-grow', m.name + ' is locked until ' + PH.App.untilText(PH.App.lockedUntil(m.id))),
          btn('Unlock', 'small', function () { PH.App.unlockKid(m, S.me).then(function () { main.textContent = ''; A.tabs.approvals(main, S); }); })));
      });
    }
    // kids who asked to be unlocked
    if ((act.unlockAsks || []).length) main.appendChild(el('h2', null, '🙋 Asking to be unlocked'));
    (act.unlockAsks || []).forEach(function (r) {
      var m = D.member(cfg, r.member); if (!m) return;
      main.appendChild(row(el('span', 'ad-grow', '🙋 ' + m.name + ' asks to be unlocked' + (r.why ? ' · ' + r.why : '')),
        btn('Unlock', 'small', function () { PH.App.unlockKid(m, S.me).then(function () { main.textContent = ''; A.tabs.approvals(main, S); }); }),
        btn('Not now', 'ghost small', function () {
          ctx.store.edit('activity', function (a) { a.unlockAsks = (a.unlockAsks || []).filter(function (x) { return x.id !== r.id; }); },
            { who: S.me.name, what: 'said not now to unlocking ' + m.name });
        })));
    });
    // quiet times going on now (school, bedtime, homework first)
    var quiet = F.members(ctx).filter(function (m) { return m.role === 'kid' && PH.quiet.now(m); });
    if (quiet.length) {
      main.appendChild(el('h2', null, '🌙 Quiet time now'));
      quiet.forEach(function (m) {
        main.appendChild(row(el('span', 'ad-grow', m.name + ': ' + PH.quiet.text(PH.quiet.now(m))),
          btn('Let them off', 'ghost small', function () { PH.App.unlockKid(m, S.me).then(function () { main.textContent = ''; A.tabs.approvals(main, S); }); })));
      });
    }
    // how long each kid has used the frame today (all screens)
    var kids = F.members(ctx).filter(function (m) { return m.role === 'kid'; });
    if (kids.length) {
      main.appendChild(el('h2', null, '📱 Screen time today'));
      kids.forEach(function (m) {
        var L = PH.App.kidLimit(m), used = PH.App.usedToday(m.id);
        main.appendChild(row(el('span', 'ad-grow', m.name), el('span', null, used + ' min' + (L.day ? ' of ' + (L.day + L.bonus) + (L.bonus ? ' (+' + L.bonus + ' reward)' : '') : '')),
          el('small', 'ad-hint', L.min ? L.min + ' min in one go' : 'no limit in one go')));
      });
    }
    main.appendChild(el('h2', null, 'Waiting for a grown-up'));
    var any = false;
    Object.keys(act.done || {}).sort().reverse().forEach(function (day) {
      Object.keys(act.done[day]).forEach(function (tid) {
        Object.keys(act.done[day][tid]).forEach(function (mid) {
          if (act.done[day][tid][mid].state !== 'pending') return;
          any = true;
          var m = D.member(cfg, mid) || { name: '?' };
          var t = (cfg.tasks || []).filter(function (x) { return x.id === tid; })[0] || { title: '(deleted task)' };
          // OK with a bonus on top, or Not done with points taken away (0 = just send it back)
          var bonus = num(0, 0), take = num(0, 0);
          bonus.className = take.className = 'ad-small ad-pts';
          bonus.title = 'Bonus points on top'; take.title = 'Points to take away';
          main.appendChild(row(
            el('span', 'ad-grow', (t.icon || '') + ' ' + m.name + ' finished “' + t.title + '”' + (day !== D.dayKey() ? ' (' + day + ')' : '') + (t.points ? ' · +' + t.points : '')),
            el('span', 'ad-ptslabel', PH.App.bonusIcon() + ' bonus +'), bonus,
            btn('OK', 'small', function () { F.approveTask(ctx, day, tid, mid, true, S.me, +bonus.value); }),
            el('span', 'ad-ptslabel', 'take −'), take,
            btn('Not done', 'ghost small', function () { F.approveTask(ctx, day, tid, mid, false, S.me, +take.value); })
          ));
        });
      });
    });
    (act.requests || []).forEach(function (r) {
      var m = D.member(cfg, r.member); if (!m) return;
      any = true;
      var have = D.points(act, m.id);
      main.appendChild(row(
        el('span', 'ad-grow', '🎁 ' + m.name + ' wants “' + r.name + '” · ' + PH.App.pointIcon() + ' ' + r.cost + ' (has ' + have + ')'),
        btn('Give it', 'small', function () {
          var rw = (cfg.rewards || []).filter(function (x) { return x.id === r.reward; })[0] || { id: r.reward, name: r.name, cost: r.cost };
          F.redeem(ctx, Object.assign({}, m), rw, S.me);
        }),
        btn('Not now', 'ghost small', function () {
          ctx.store.edit('activity', function (a) { a.requests = a.requests.filter(function (x) { return x.id !== r.id; }); },
            { who: S.me.name, what: 'said not now to ' + m.name + '’s “' + r.name + '”' });
        })
      ));
    });
    if (!any) main.appendChild(el('p', 'ph-muted', 'Nothing waiting. Tasks that need an OK and reward requests show up here.'));

    // kids' tasks from today and yesterday that nobody ticked: points can be taken for them
    var kids = D.members(cfg).filter(function (m) { return m.role === 'kid'; });
    var days = [D.dayKey(), D.dayKey(new Date(Date.now() - 864e5))];
    var missed = [];
    days.forEach(function (day) {
      kids.forEach(function (m) {
        D.tasksFor(cfg, act, m.id, day).forEach(function (t) { if (!D.status(act, day, t.id, m.id)) missed.push({ day: day, t: t, m: m }); });
      });
    });
    main.appendChild(el('h2', null, 'Not done (yet)'));
    if (!missed.length) main.appendChild(el('p', 'ph-muted', 'Every kid’s task for today and yesterday is ticked off.'));
    else main.appendChild(el('p', 'ad-hint', 'Take points for a task that wasn’t done. Points can go below zero: the kid’s card then shows it in red.'));
    missed.forEach(function (x) {
      var n = num(+x.t.points || 1, 0); n.className = 'ad-small ad-pts';
      main.appendChild(row(
        el('span', 'ad-grow', (x.t.icon || '') + ' ' + x.m.name + ': “' + x.t.title + '”' + (x.day === days[0] ? ' (today)' : ' (yesterday)')),
        el('span', 'ad-ptslabel', 'take −'), n,
        btn('Not done', 'ghost small', function () { F.penalty(ctx, x.day, x.t.id, x.m.id, +n.value, S.me); })
      ));
    });
  };

  // ── bins: what goes out on which day: a weekday rule, a bin calendar (.ics file or link, Google, Outlook),
  //    or a Home Assistant waste-collection sensor ──
  A.tabs.bins = function (main, S) {
    var ctx = S.ctx, st = ctx.store.config.settings || {};
    var bc = Object.assign({}, st.binCal || {});
    main.appendChild(el('h2', null, '🗑 Bins'));
    main.appendChild(el('p', 'ad-hint', 'Each bin takes its days from one of three places: a weekday every so many weeks, the bin calendar below (the council’s .ics file or link, or a Google or Outlook calendar), or a Home Assistant sensor. The evening before, it lights up on the Bin day card and the map.'));

    // the bin calendar
    var cb = el('div', 'ad-box');
    main.appendChild(cb);
    cb.appendChild(el('h3', null, '📅 Bin calendar'));
    cb.appendChild(el('p', 'ad-hint', 'Every collection with its bin in the title, e.g. “Black bin” or “Recycling and food waste”. A bin set to “From the bin calendar” goes on the days whose title has its name (or the words you give it).'));
    var FROM = [['', 'None'], ['ics', 'An .ics file (upload it)'], ['link', 'An .ics link (e.g. the council’s website)'], ['google', 'A Google calendar'], ['outlook', 'An Outlook calendar']];
    var from = select(FROM, bc.from || '');
    cb.appendChild(field('Where the bin days are', from));
    var opts = el('div'), found = el('div', 'ad-bincal-found');
    cb.appendChild(opts);
    function current() {
      var c = { from: from.value || undefined };
      if (c.from === 'ics') { c.events = bc.events; c.file = bc.file; c.at = bc.at; }
      if (c.from === 'link') c.url = (bc.url || '').trim();
      if (c.from === 'google' || c.from === 'outlook') { c.gid = bc.gid; c.name = bc.name; }
      return c;
    }
    function drawOpts() {
      opts.textContent = ''; found.textContent = '';
      var f = from.value;
      if (f === 'ics') {
        var file = el('input'); file.type = 'file'; file.accept = '.ics,.ical,.ifb,.icalendar,text/calendar';
        var have = el('p', 'ph-muted', bc.events && bc.events.length && bc.file ? '📄 ' + bc.file + ' (' + bc.events.length + ' events)' : 'No file yet.');
        file.onchange = function () {
          var fl = file.files && file.files[0]; if (!fl) return;
          var r = new FileReader();
          r.onload = function () {
            var evs = PH.ics.parse(r.result), today = D.dayKey();
            // keep what can still happen: repeating events, and single days from a month ago on
            var m = new Date(); m.setDate(m.getDate() - 31); var cut = D.dayKey(m);
            evs = evs.filter(function (e) { return e.r || e.d >= cut; }).slice(0, 3000);
            if (!evs.length) { PH.toast(/BEGIN:VCALENDAR/i.test(r.result) ? 'No collections from ' + today + ' on in that file' : 'That is not an .ics calendar file'); return; }
            bc.events = evs; bc.file = fl.name; bc.at = Date.now();
            have.textContent = '📄 ' + fl.name + ' (' + evs.length + ' events) · not saved yet';
            check2();
          };
          r.readAsText(fl);
        };
        opts.appendChild(have);
        opts.appendChild(field('Upload the .ics file', file, 'Most councils have a “Download calendar” or “Add to calendar” button on the bin collections page. Upload a new file when the council sends next year’s.'));
      } else if (f === 'link') {
        var url = text(bc.url || '', 'https://… or webcal://…/collections.ics');
        url.oninput = function () { bc.url = url.value; };
        opts.appendChild(field('The calendar link', url, 'The address of the council’s calendar (often called “subscribe” or “webcal”). The app server fetches it every 3 hours, so new dates come in by themselves.'));
      } else if (f === 'google' || f === 'outlook') {
        var pick = el('div', 'ph-muted', 'Loading calendars…');
        opts.appendChild(pick);
        ctx.server[f]('calendars').then(function (cs) {
          pick.textContent = ''; pick.className = '';
          if (!cs || !cs.length) { pick.appendChild(el('p', 'ph-muted', 'No calendars found.')); return; }
          var ch = [['', '— pick one —']].concat(cs.map(function (c) { return [c.id, c.name + (c.primary ? ' (main)' : '')]; }));
          var s2 = select(ch, bc.gid || '');
          s2.onchange = function () {
            bc.gid = s2.value || undefined;
            bc.name = (cs.filter(function (c) { return c.id === s2.value; })[0] || {}).name;
            check2();
          };
          pick.appendChild(field('The calendar with the bin days', s2, 'It does not need to show on the family calendar.'));
        }, function () {
          pick.textContent = '';
          var p2 = el('p', 'ph-muted', (f === 'google' ? 'Google' : 'Outlook') + ' is not signed in. ');
          var go = el('button', 'ph-link', 'Sign in in 🔌 Connections');
          go.onclick = function () { S.go ? S.go('connections') : PH.App.openAdmin('connections'); };
          p2.appendChild(go); pick.appendChild(p2);
        });
      }
      if (f) opts.appendChild(row(btn('🔎 Check the calendar', 'ghost small', function () { check2(true); })));
      opts.appendChild(found);
    }
    // what is in the calendar: each title, how often, and the bin it counts for (or a button to add one)
    function check2(fresh) {
      var c = current();
      if (!c.from) return;
      found.textContent = 'Reading…';
      PH.bins.fetchCalendar(ctx, c, fresh).then(function (list) {
        found.textContent = '';
        if (!list.length) { found.appendChild(el('p', 'ph-muted', 'No collections in the next months.')); return; }
        var titles = {};
        function nice(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(ctx.locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
        list.forEach(function (e) { var t = e.title || '(no title)'; (titles[t] = titles[t] || []).push(e.day); });
        found.appendChild(el('p', null, list.length + ' collections coming up, the first on ' + nice(list[0].day) + ':'));
        var missing = [];
        Object.keys(titles).forEach(function (t) {
          var bins = rows.filter(function (i) { return i.from.value === 'cal' && i.name.value.trim() && PH.bins.matches({ name: i.name.value, match: i.match.value }, t); });
          var r = el('div', 'ad-row ad-bincal-title');
          r.appendChild(el('span', 'ad-grow', '“' + t + '” · ' + titles[t].length + '× · next ' + nice(titles[t][0])));
          if (bins.length) r.appendChild(el('span', 'ph-muted', '→ ' + bins.map(function (i) { return (i.icon.value || '🗑') + ' ' + i.name.value; }).join(', ')));
          else { missing.push(t); r.appendChild(btn('+ Add as a bin', 'ghost small', function () { add(PH.bins.suggest(t)); check2(); })); }
          found.appendChild(r);
        });
        if (missing.length > 1) found.appendChild(row(btn('+ Add all ' + missing.length + ' as bins', 'small', function () {
          missing.forEach(function (t) { add(PH.bins.suggest(t)); }); check2();
        })));
        if (missing.length) found.appendChild(el('p', 'ad-hint', 'Remove the ones you never put out, then Save bins.'));
      }, function (e) { found.textContent = ''; found.appendChild(el('p', 'ph-muted', '⚠️ ' + ((e && e.message) || 'Could not read the calendar'))); });
    }
    from.onchange = drawOpts;
    drawOpts();

    var DAYS = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']];
    var SRC = [['rule', 'A day every … weeks'], ['cal', 'From the bin calendar'], ['ha', 'A Home Assistant sensor']];
    var rows = [], list = el('div');
    main.appendChild(el('h3', null, 'The bins'));
    main.appendChild(list);
    function add(b) {
      var src = b.from || (b.entity ? 'ha' : 'rule');
      var it = { id: b.id || D.id(), icon: text(b.icon || '🗑', ''), name: text(b.name || '', 'e.g. Recycling'), color: text(b.color || '', '#2f6b2a'),
        from: select(SRC, src), match: text(b.match || '', 'e.g. black, general waste'),
        weekday: select(DAYS, String(b.weekday == null ? 1 : b.weekday)), every: num(b.every || 1, 1), start: text(b.start || '', ''), entity: entitySelect(ctx, ['sensor', 'calendar'], b.entity || '') };
      it.icon.className = 'ad-small'; it.color.className = 'ad-small'; it.color.type = 'color'; it.color.value = b.color || '#2f6b2a';
      it.start.type = 'date'; it.every.className = 'ad-small ad-pts';
      var box = el('div', 'ad-box');
      box.appendChild(row(it.icon, it.name, it.color, btn('✕', 'ghost small', function () { box.remove(); rows.splice(rows.indexOf(it), 1); })));
      box.appendChild(field('Its days come from', it.from));
      var pRule = row(field('Day', it.weekday), field('Every … weeks', it.every), field('A collection date', it.start));
      var pCal = field('Words in the calendar title (comma between)', it.match, 'Empty = its name. A collection whose title has any of these words counts for this bin.');
      var pHa = field('Home Assistant sensor', it.entity, 'A waste-collection sensor (a date or days to go) or a calendar entity.');
      box.appendChild(pRule); box.appendChild(pCal); box.appendChild(pHa);
      function show() { var v = it.from.value; pRule.style.display = v === 'rule' ? '' : 'none'; pCal.style.display = v === 'cal' ? '' : 'none'; pHa.style.display = v === 'ha' ? '' : 'none'; }
      it.from.addEventListener('change', show); show();
      it.el = box; rows.push(it); list.appendChild(box);
      return it;
    }
    (st.bins || []).forEach(add);
    main.appendChild(row(
      btn('+ Add a bin', 'ghost small', function () { add({ from: from.value ? 'cal' : 'rule' }); }),
      btn('Save bins', '', function () {
        var c = current();
        if (c.from === 'ics' && !(c.events && c.events.length)) { PH.toast('Upload the .ics file first'); return; }
        if (c.from === 'link' && !/^(https?|webcals?):\/\//i.test(c.url || '')) { PH.toast('That link should start with https:// or webcal://'); return; }
        S.save('changed the bins', function (cfg) {
          cfg.settings = Object.assign({}, cfg.settings, {
            binCal: c.from ? c : undefined,
            bins: rows.filter(function (i) { return i.name.value.trim(); }).map(function (i) {
              var f = i.from.value;
              return { id: i.id, icon: i.icon.value.trim() || '🗑', name: i.name.value.trim(), color: i.color.value, from: f,
                weekday: +i.weekday.value, every: Math.max(1, +i.every.value || 1), start: f === 'rule' ? i.start.value || undefined : undefined,
                match: f === 'cal' ? i.match.value.trim() || undefined : undefined, entity: f === 'ha' ? i.entity.value.trim() || undefined : undefined };
            })
          });
        });
      })));
    if (bc.from) check2();
  };

  // ── ✨ wall features: the photo screensaver, the doorbell, the morning briefing, message pop-ups, chore streaks,
  //    energy and bin night. Each one on or off for the whole house, with its own settings. ──
  A.tabs.features = function (main, S) {
    var ctx = S.ctx, st = ctx.store.config.settings || {};
    function time(v) { var i = text(v, ''); i.type = 'time'; i.className = 'ad-small ad-time'; return i; }
    function section(icon, title, hint, isOn) {
      var box = el('div', 'ad-box ad-feature');
      var head = el('div', 'ad-feature-head');
      var sw = check(isOn, '');
      sw.classList.add('ad-switch');
      head.appendChild(el('h2', 'ad-grow', icon + ' ' + title));
      head.appendChild(sw);
      box.appendChild(head);
      if (hint) box.appendChild(el('p', 'ad-hint', hint));
      var inner = el('div', 'ad-feature-body');
      box.appendChild(inner);
      function show() { box.classList.toggle('off', !sw.input.checked); }
      sw.input.addEventListener('change', show); show();
      main.appendChild(box);
      return { on: sw.input, body: inner };
    }
    main.appendChild(el('p', 'ad-hint', 'Turn each one on or off for every screen. They all work without Home Assistant except the doorbell and energy (the voice is Home Assistant’s when it is connected, otherwise the screen’s own).'));
    var hasHA = !!ctx.hass || PH.App.mock;

    // photo screensaver
    var sv = PH.saver.cfg();
    var fs = section('🖼', 'Photo screensaver', 'When nobody touches the frame for a while it shows photos with the time and the weather. At night it goes dark instead.', sv.on);
    var svMin = num(sv.minutes || 5, 1), svSec = num(sv.seconds || 15, 5);
    var svSrc = select([['all', 'Immich albums and uploaded photos'], ['immich', 'Only Immich albums'], ['uploads', 'Only photos uploaded here'], ['onthisday', 'On this day in earlier years (Immich)']], sv.source || 'all');
    var svDark = select([['night', 'Dark at night (the 🌙 night screen’s hours)'], ['own', 'Dark between these hours'], ['never', 'Never dark']], sv.dark || 'night');
    var svFrom = time(sv.darkFrom || '22:00'), svTo = time(sv.darkTo || '06:30');
    var svPan = check(sv.pan !== false, 'Slow zoom on each photo'), svClock = check(sv.clock !== false, 'Show the time'), svWx = check(sv.weather !== false, 'Show the weather (needs the home’s place in 🏡 Home)');
    fs.body.appendChild(row(field('Start after (minutes untouched)', svMin), field('Seconds per photo', svSec), field('Photos', svSrc)));
    var albBox = el('div', 'ph-muted', 'Looking for Immich albums…'), albPick = null;
    fs.body.appendChild(field('Immich albums (none picked = the ones in 🔌 Connections)', albBox));
    ctx.server.immich('albums').then(function (as) {
      albBox.textContent = '';
      if (!as.length) { albBox.textContent = 'No albums in Immich yet.'; return; }
      albPick = picks(as.map(function (a) { return [a.id, a.name + ' (' + a.count + ')']; }), sv.albums || []);
      albBox.appendChild(albPick);
    }, function () { albBox.textContent = 'Immich is not connected (🔌 Connections). Uploaded photos still work.'; });
    var darkRow = row(field('From', svFrom), field('Until', svTo));
    fs.body.appendChild(row(field('At night', svDark)));
    fs.body.appendChild(darkRow);
    function showDark() { darkRow.style.display = svDark.value === 'own' ? '' : 'none'; }
    svDark.onchange = showDark; showDark();
    fs.body.appendChild(svPan); fs.body.appendChild(svClock); fs.body.appendChild(svWx);
    fs.body.appendChild(row(btn('🖼 Try it now', 'ghost small', function () { A.close(); setTimeout(function () { PH.saver.start({ test: true }); }, 300); })));

    // doorbell
    var db = st.doorbell || {};
    var fd = section('🔔', 'Doorbell and front door', 'When the doorbell rings, every screen shows the door camera live, with a button to unlock the door. Needs Home Assistant.', db.on);
    var dbBtn = entitySelect(ctx, ['binary_sensor', 'event', 'sensor', 'input_boolean'], db.button || ''), dbCam = entitySelect(ctx, ['camera'], db.camera || ''), dbLock = entitySelect(ctx, ['lock'], db.lock || '');
    var dbName = text(db.name || '', 'Front door'), dbStay = num(db.stay || 90, 10);
    var dbLive = check(db.live !== false, 'Live video (falls back to a new picture every 2 seconds)'), dbPin = check(db.pin !== false, 'Unlocking needs a grown-up’s PIN'), dbOpen = check(db.open, 'Open the door instead of unlocking it (door openers / buzzers)'), dbSay = check(db.say, 'Say “Someone is at the front door” out loud');
    fd.body.appendChild(row(field('Doorbell button', dbBtn), field('Camera', dbCam)));
    fd.body.appendChild(row(field('Door lock (optional)', dbLock), field('Name', dbName), field('Close by itself after (seconds)', dbStay)));
    [dbLive, dbPin, dbOpen, dbSay].forEach(function (c) { fd.body.appendChild(c); });
    if (!hasHA) fd.body.appendChild(el('p', 'ad-hint', 'Home Assistant is not connected on this screen, so the lists of sensors are empty: connect it in 🔌 Connections.'));
    fd.body.appendChild(row(btn('🔔 Try it', 'ghost small', function () { A.close(); setTimeout(function () { PH.alerts.test('doorbell'); }, 300); })));

    // morning briefing
    var bf = st.briefing || {}, show = bf.show || {};
    var fb = section('☀️', 'Morning briefing', 'The first time the frame wakes up in the morning (a touch, motion, or the night screen ending) it shows the day: weather, calendar, kids’ tasks, bins and messages, and reads it out. Once a day on each screen.', bf.on);
    var bfFrom = time(bf.from || '06:00'), bfTo = time(bf.to || '10:00'), bfStay = num(bf.stay || 3, 1);
    var bfWhen = select([['wake', 'When someone is about (touch or motion)'], ['time', 'At the start time, even if nobody is about']], bf.when || 'wake');
    var bfSpeak = check(bf.speak !== false, 'Read it out loud');
    var SHOW = [['weather', '🌤 Weather'], ['calendar', '📅 Calendar'], ['tasks', '🧹 Kids’ tasks'], ['bins', '🗑 Bins'], ['messages', '💌 Messages'], ['birthdays', '🎂 Birthdays']];
    var bfShow = picks(SHOW, SHOW.map(function (x) { return x[0]; }).filter(function (k) { return show[k] !== false; }));
    fb.body.appendChild(row(field('From', bfFrom), field('Until', bfTo), field('Shows', bfWhen), field('Stays for (minutes)', bfStay)));
    fb.body.appendChild(field('What it tells', bfShow));
    fb.body.appendChild(bfSpeak);
    fb.body.appendChild(row(btn('☀️ Try it now', 'ghost small', function () { A.close(); setTimeout(function () { PH.briefing.open(); }, 300); })));

    // messages
    var mg = st.messages || {};
    var fm = section('💌', 'Message pop-ups', 'A new message or voice note pops up on every screen with a chime. Send one from any screen’s message board, from a phone, or from Home Assistant.', mg.popup !== false);
    var mgChime = check(mg.chime !== false, 'Chime'), mgQuiet = check(mg.nightQuiet !== false, 'At night, wait quietly until the morning (urgent ones from Home Assistant still come)');
    var mgStay = num(mg.stay || 10, 1);
    fm.body.appendChild(row(field('Stays up for (minutes)', mgStay)));
    fm.body.appendChild(mgChime); fm.body.appendChild(mgQuiet);
    var sendUrl = location.origin + location.pathname.replace(/admin$/, '') + '?send';
    var phone = el('div', 'ad-sendlink');
    var link = el('a', null, sendUrl); link.href = sendUrl; link.target = '_blank';
    var qrBox = el('div', 'ad-sendqr');
    phone.appendChild(qrBox);
    var ptext = el('div');
    ptext.appendChild(el('b', null, '📱 From a phone'));
    ptext.appendChild(el('p', 'ad-hint', 'Scan this, or open the link, and add it to the home screen. Voice notes from a phone need the https address (port 8443).'));
    ptext.appendChild(link);
    phone.appendChild(ptext);
    fm.body.appendChild(phone);
    (window.qrcode ? Promise.resolve() : PH.loadScript('vendor/qrcode.js?v=' + PH.VERSION)).then(function () {
      var q = window.qrcode(0, 'M'); q.addData(sendUrl); q.make();
      qrBox.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    }).catch(function () {});
    fm.body.appendChild(el('p', 'ad-hint', 'From Home Assistant: a rest_command that POSTs {"text": "…", "by": "Mum", "to": "Riya", "urgent": false} as JSON to ' + location.origin + '/api/message (see the guide: Family → Messages).'));

    // chore streaks
    var sk = st.streaks || {};
    var fk = section('🔥', 'Chore streaks', 'A day counts when all of a kid’s tasks are done. Days in a row earn a bonus once per streak. The Rewards shop (🎁 Rewards) still needs a grown-up’s OK for every reward.', sk.on);
    var skMs = text((sk.milestones && sk.milestones.length ? sk.milestones : PH.streaks.DEFAULT).map(function (m) { return m.days + ':' + m.bonus; }).join(', '), '3:5, 7:15, 14:30, 30:75');
    var skParty = check(sk.celebrate !== false, 'Celebrate on the screen (confetti)');
    fk.body.appendChild(field('Bonuses (days:points, comma between)', skMs, 'e.g. 3:5, 7:15 = 5 points for 3 days in a row, 15 more at 7 days'));
    fk.body.appendChild(skParty);

    // energy + bin night
    var en = st.energy || {}, br = st.binsRemind || {};
    var fe = section('⚡', 'Energy', 'The house’s sensors for the ⚡ Energy card (a card can still pick its own). Needs Home Assistant.', true);
    fe.on.parentNode.style.display = 'none';
    var E = {};
    [['power', 'Power used now (W or kW)'], ['solar', 'Solar power now'], ['today', 'Energy used today (kWh)'], ['solarToday', 'Solar made today (kWh)'], ['cost', 'Cost today'], ['battery', 'Home battery %']].forEach(function (x, i, all) {
      E[x[0]] = entitySelect(ctx, ['sensor'], en[x[0]] || '');
      E[x[0]].label = x[1];
    });
    fe.body.appendChild(row(field(E.power.label, E.power), field(E.solar.label, E.solar)));
    fe.body.appendChild(row(field(E.today.label, E.today), field(E.solarToday.label, E.solarToday)));
    fe.body.appendChild(row(field(E.cost.label, E.cost), field(E.battery.label, E.battery)));
    var enHigh = num(en.high || 3000, 100);
    fe.body.appendChild(field('Watts that count as a lot', enHigh));
    var fr = section('🗑', 'Bin night reminder', 'The evening before collection, every screen asks for the bins to go out, until someone taps “They’re out”. Bins and their days are in 🗑 Bins.', br.on);
    var brAt = time(br.at || '19:00'), brSpeak = check(br.speak, 'Say it out loud too'), brChime = check(br.chime !== false, 'Chime');
    fr.body.appendChild(row(field('At', brAt)));
    fr.body.appendChild(brChime); fr.body.appendChild(brSpeak);

    main.appendChild(row(btn('Save wall features', '', function () {
      var ms = skMs.value.split(/[,;\s]+/).map(function (p) { var m = /^(\d+):(\d+)$/.exec(p.trim()); return m ? { days: +m[1], bonus: +m[2] } : null; }).filter(Boolean);
      S.save('changed the wall features', function (c) {
        c.settings = Object.assign({}, c.settings, {
          saver: { on: fs.on.checked, minutes: Math.max(1, +svMin.value || 5), seconds: Math.max(5, +svSec.value || 15), source: svSrc.value,
                   albums: albPick ? albPick.value() : (sv.albums || []), pan: svPan.input.checked, clock: svClock.input.checked, weather: svWx.input.checked,
                   dark: svDark.value, darkFrom: svFrom.value || undefined, darkTo: svTo.value || undefined },
          doorbell: { on: fd.on.checked, button: dbBtn.value.trim() || undefined, camera: dbCam.value.trim() || undefined, lock: dbLock.value.trim() || undefined,
                      name: dbName.value.trim() || undefined, stay: Math.max(10, +dbStay.value || 90), live: dbLive.input.checked, pin: dbPin.input.checked,
                      open: dbOpen.input.checked || undefined, say: dbSay.input.checked || undefined },
          briefing: { on: fb.on.checked, from: bfFrom.value || '06:00', to: bfTo.value || '10:00', when: bfWhen.value, stay: Math.max(1, +bfStay.value || 3), speak: bfSpeak.input.checked,
                      show: SHOW.reduce(function (o, x) { o[x[0]] = bfShow.value().indexOf(x[0]) >= 0; return o; }, {}) },
          messages: { popup: fm.on.checked, chime: mgChime.input.checked, nightQuiet: mgQuiet.input.checked, stay: Math.max(1, +mgStay.value || 10) },
          streaks: { on: fk.on.checked, milestones: ms.length ? ms : PH.streaks.DEFAULT, celebrate: skParty.input.checked },
          energy: Object.keys(E).reduce(function (o, k) { var v = E[k].value.trim(); if (v) o[k] = v; return o; }, { high: Math.max(100, +enHigh.value || 3000) }),
          binsRemind: { on: fr.on.checked, at: brAt.value || '19:00', speak: brSpeak.input.checked || undefined, chime: brChime.input.checked }
        });
      });
    })));
  };

  // ── alerts: smoke, leaks, the doorbell, full screen on every screen ──
  A.tabs.alerts = function (main, S) {
    var ctx = S.ctx, al = (ctx.store.config.settings || {}).alerts || {};
    main.appendChild(el('h2', null, '🚨 Alerts'));
    main.appendChild(el('p', 'ad-hint', 'When one of these goes off, every screen shows a big warning and sounds until someone taps OK. Needs Home Assistant.'));
    var auto = check(al.auto !== false, 'Every smoke, gas, carbon monoxide and water-leak sensor in Home Assistant');
    var sound = check(al.sound !== false, 'Sound');
    main.appendChild(auto); main.appendChild(sound);
    main.appendChild(el('h2', null, 'Doorbells and other sensors'));
    var KIND = Object.keys(PH.alerts.KINDS).map(function (k) { return [k, PH.alerts.KINDS[k][0] + ' ' + PH.alerts.KINDS[k][1]]; });
    var rows = [], list = el('div');
    main.appendChild(list);
    function add(x) {
      var it = { entity: entitySelect(ctx, ['binary_sensor', 'event', 'sensor', 'input_boolean'], x.entity || ''), kind: select(KIND, x.kind || 'doorbell'),
        camera: entitySelect(ctx, ['camera'], x.camera || ''), name: text(x.name || '', 'Shown on the warning, e.g. Front door') };
      var box = el('div', 'ad-box');
      box.appendChild(row(field('Sensor', it.entity), field('Kind', it.kind), btn('✕', 'ghost small', function () { box.remove(); rows.splice(rows.indexOf(it), 1); })));
      box.appendChild(row(field('Camera to show (optional)', it.camera), field('Name', it.name)));
      list.appendChild(box); rows.push(it);
    }
    (al.items || []).forEach(add);
    main.appendChild(row(
      btn('+ Add a doorbell or sensor', 'ghost small', function () { add({}); }),
      btn('🔔 Try the doorbell', 'ghost small', function () { PH.alerts.test('doorbell'); }),
      btn('Save alerts', '', function () {
        S.save('changed the alerts', function (c) {
          c.settings = Object.assign({}, c.settings, { alerts: { auto: auto.input.checked, sound: sound.input.checked,
            items: rows.filter(function (i) { return i.entity.value.trim(); }).map(function (i) {
              return { entity: i.entity.value.trim(), kind: i.kind.value, camera: i.camera.value.trim() || undefined, name: i.name.value.trim() || undefined };
            }) } });
        });
      })));
  };

  // ── sound: one volume for every screen, with a quieter night volume (core/sound.js) ──
  A.tabs.sound = function (main, S) {
    var ctx = S.ctx, c = (ctx.store.config.settings || {}).sound || {}, me = ctx.me;
    var who = me ? me.name : 'Someone';
    main.appendChild(el('h2', null, '🔊 Sound'));
    main.appendChild(el('p', 'ad-hint', 'Timers, reminders and alerts play at this volume on every screen. Drag the slider: each step plays a little pip at that level.'));
    main.appendChild(field('Volume', PH.sound.slider(c.volume == null ? 70 : c.volume, function (v) { PH.sound.save({ volume: v }, who); })));
    var nightOn = check(c.nightVolume != null && c.nightVolume !== '', 'Quieter at night');
    var nightBox = el('div');
    nightBox.appendChild(PH.sound.slider(c.nightVolume == null || c.nightVolume === '' ? 30 : c.nightVolume, function (v) { PH.sound.save({ nightVolume: v }, who); }));
    function showNight() { nightBox.style.display = nightOn.input.checked ? '' : 'none'; }
    nightOn.input.addEventListener('change', function () {
      showNight();
      PH.sound.save({ nightVolume: nightOn.input.checked ? nightBox.firstChild.value() : null }, who);
    });
    showNight();
    var n = (ctx.store.config.settings || {}).night || {};
    var nWrap = el('div'); nWrap.appendChild(nightOn); nWrap.appendChild(nightBox);
    main.appendChild(field('Night', nWrap, 'Night is ' + (n.from || '22:00') + ' to ' + (n.to || '06:30') + ' (set in 🌙 Night & bedtime).'));
    var dev = check(c.device !== false, 'Also set the frame\'s own speaker volume (Fully Kiosk)');
    dev.input.addEventListener('change', function () { PH.sound.save({ device: dev.input.checked }, who); });
    main.appendChild(dev);
    main.appendChild(el('p', 'ad-hint', PH.sound.hasDevice()
      ? '✅ This screen is Fully Kiosk: the slider sets its speaker volume.'
      : 'This screen is not Fully Kiosk (or its JavaScript Interface is off), so only the app\'s own sounds get louder or softer. In Fully: Advanced Web Settings → Enable JavaScript Interface.'));
    main.appendChild(row(btn('🔔 Test sound', '', function () { PH.sound.ac(); if (PH.chime) PH.chime(); else PH.sound.beep(); setTimeout(showStatus, 600); })));
    // this screen only: some tablets stay silent with Web Audio but play ordinary audio fine
    var eng = el('select');
    [['webaudio', 'Web Audio (normal)'], ['media', 'Media player (try this if the frame stays silent)']].forEach(function (o) {
      var op = el('option', null, o[1]); op.value = o[0]; eng.appendChild(op);
    });
    eng.value = PH.sound.engine();
    eng.addEventListener('change', function () { PH.sound.setEngine(eng.value); PH.sound.ac(); if (PH.chime) PH.chime(); setTimeout(showStatus, 600); });
    main.appendChild(field('This screen plays sounds with', eng, 'Kept on this screen only. If 🔔 Test sound is silent here but works on a laptop, switch to Media player and test again.'));
    var stat = el('p', 'ad-hint');
    function showStatus() {
      var st = PH.sound.status();
      stat.textContent = 'This screen: ' + (st.engine === 'media' ? 'media player' : 'Web Audio ' + st.state + (st.rate ? ' at ' + st.rate + ' Hz' : '')) +
        ' · level ' + st.level + '%' + (st.fully ? ' · frame media volume ' + (st.device == null ? '?' : st.device + '%') + (st.applied == null ? '' : ' (app asked ' + st.applied + '%)') : ' · not Fully Kiosk');
    }
    showStatus();
    main.appendChild(stat);
    if (PH.sound.hasDevice()) main.appendChild(row(btn('🔁 Set the frame\'s volume again', 'ghost', function () { PH.sound.apply(true); PH.sound.ac(); if (PH.chime) PH.chime(); setTimeout(showStatus, 600); })));
  };

  // ── the voice assistant (core/assistant.js): on/off for the whole family, which HA voice assistant, listening mode ──
  A.tabs.assistant = function (main, S) {
    var ctx = S.ctx, st = ctx.store.config.settings || {}, a = st.assistant || {}, AS = PH.assistant;
    main.appendChild(el('h2', null, '🎙 Voice assistant'));
    main.appendChild(el('p', 'ad-hint', 'Like Alexa: ask a question, switch lights and devices, or ask how things are (“is the garage door open?”). ' +
      'Home Assistant’s Assist does the listening, understanding and talking, so it needs Home Assistant (🔌 Connections). ' +
      'A 🎙 button shows in the corner of every screen; hold it to type instead. Kids’ requests aren’t PIN-checked, so leave kids off if devices shouldn’t be theirs.'));
    var on = check(a.on, 'Assistant on (every screen)');
    var name = text(a.name || '', 'Assistant');
    var pipe = select([['', 'Home Assistant’s preferred voice assistant']], a.pipeline || '');
    var listen = check(a.listen, 'Listening mode: screens with a microphone listen for the wake word all the time');
    var nightOff = check(a.nightOff, 'Stop listening at night (🌙 Night & bedtime hours)');
    var speak = check(a.speak !== false, 'Say the answers out loud');
    var speakTyped = check(a.speakTyped, 'Also say typed answers out loud');
    var follow = check(a.followUp !== false, 'Listen again when it asks something back');
    var kids = check(a.kids !== false, 'Kids can use it too');
    main.appendChild(on);
    main.appendChild(row(field('Name on screen', name), field('Which voice assistant answers', pipe)));
    var pinfo = el('p', 'ad-hint', 'Looking up Home Assistant’s voice assistants…');
    main.appendChild(pinfo);
    main.appendChild(listen); main.appendChild(nightOff); main.appendChild(speak); main.appendChild(speakTyped); main.appendChild(follow); main.appendChild(kids);
    var list = [];
    function info() {
      var p = list.filter(function (x) { return x.id === (pipe.value || PH.assistant._preferred); })[0];
      if (!p) { pinfo.textContent = list.length ? '' : pinfo.textContent; return; }
      var bits = ['Language ' + (p.language || '?'), 'speech to text: ' + (p.stt_engine || 'none ⚠️'), 'answers: ' + (p.conversation_engine || '?'),
        'voice: ' + (p.tts_engine || 'none'), 'wake word: ' + (p.wake_word_entity ? (p.wake_word_id || 'yes') : 'none')];
      pinfo.textContent = '“' + p.name + '”: ' + bits.join(' · ') + '.' +
        (!p.stt_engine ? ' Pick a speech-to-text engine in Home Assistant so talking works.' : '') +
        (listen.input.checked && !p.wake_word_entity ? ' Listening mode needs a wake word engine (openWakeWord) on this voice assistant.' : '') +
        (/^conversation\.home_assistant$|^homeassistant$/.test(p.conversation_engine || '') ? ' This one only knows devices and timers; add an AI agent (Claude, ChatGPT, Gemini or a local one) in Home Assistant for any question.' : '');
    }
    if (AS && ctx.hass) AS.pipelines().then(function (r) {
      list = (r && r.pipelines) || []; AS._preferred = r && r.preferred_pipeline;
      list.forEach(function (p) { var o = el('option', null, p.name + (p.id === AS._preferred ? ' (preferred)' : '')); o.value = p.id; pipe.appendChild(o); });
      pipe.value = a.pipeline || '';
      info();
    }, function (e) { pinfo.textContent = 'Could not list Home Assistant’s voice assistants: ' + e.message; });
    else pinfo.textContent = 'Home Assistant is not connected on this screen, so its voice assistants can’t be listed.';
    pipe.addEventListener('change', info); listen.input.addEventListener('change', info);

    main.appendChild(el('h2', null, 'This screen'));
    var hear = AS && AS.canHear();
    main.appendChild(el('p', 'ad-hint', hear ? '✅ This screen can use a microphone.'
      : window.isSecureContext === false ? '⚠️ The microphone needs this screen on https: open https://' + location.hostname + ':8443/ (typing works anyway).'
      : '⚠️ This browser has no microphone access; typing works.'));
    var mine = check(AS ? AS.screenListen() : true, 'This screen joins listening mode (turn off on laptops and phones)');
    mine.input.addEventListener('change', function () { if (AS) AS.screenListen(mine.input.checked); });
    main.appendChild(mine);
    if (AS && AS.listenProblem) main.appendChild(el('p', 'ad-hint', '⚠️ ' + AS.listenProblem));
    main.appendChild(row(
      btn('Save', '', function () {
        S.save('changed the voice assistant', function (c) {
          c.settings = Object.assign({}, c.settings, { assistant: { on: on.input.checked, name: name.value.trim() || undefined, pipeline: pipe.value || undefined,
            listen: listen.input.checked, nightOff: nightOff.input.checked || undefined, speak: speak.input.checked, speakTyped: speakTyped.input.checked || undefined,
            followUp: follow.input.checked, kids: kids.input.checked } });
        });
      }),
      btn('🎙 Try it', 'ghost', function () { if (!AS || !AS.enabled()) { PH.toast('Turn it on and Save first'); return; } A.close(); setTimeout(AS.talk, 200); }),
      btn('📖 How to set up Home Assistant', 'ghost', function () { window.open('/guide/assistant.html', '_blank'); })));
  };

  // ── night: the frame sleeps, and kids' quiet times (school, bedtime, homework first) ──
  A.tabs.night = function (main, S) {
    var ctx = S.ctx, st = ctx.store.config.settings || {}, n = st.night || {};
    function time(v) { var i = text(v, ''); i.type = 'time'; i.className = 'ad-small ad-time'; return i; }
    main.appendChild(el('h2', null, '🌙 Night screen'));
    main.appendChild(el('p', 'ad-hint', 'At night the frame goes to a dim clock once nobody touches it. A touch wakes it, and so does a motion sensor from Home Assistant.'));
    var on = check(n.on, 'Night screen on');
    var from = time(n.from || '22:00'), to = time(n.to || '06:30');
    var look = select([['clock', 'A dim clock'], ['black', 'Black']], n.look || 'clock');
    var idle = num(n.idleMin == null ? 1 : n.idleMin, 1), wake = num(n.wakeMin == null ? 2 : n.wakeMin, 1), day = num(n.daySleepMin || 0, 0);
    var dim = check(n.dim !== false, 'Dim the pages at night when awake');
    var back = check(n.backlight, 'Turn the screen off too (on the frame’s kiosk app)');
    var dev = PH.night.device ? PH.night.device() : null;
    var backHint = el('p', 'ad-hint', dev && dev.kind === 'kiosk'
      ? '✅ This screen is the ProfessorHome kiosk' + (dev.version ? ' v' + dev.version : '') + ': the backlight goes off, and a tap or motion turns it back on.'
      : dev ? '✅ This screen is Fully Kiosk: the backlight goes off, and motion turns it back on.'
        : 'Works on the frame running the ProfessorHome kiosk app (or Fully Kiosk). This screen is a plain browser, so here it only shows the night screen. The setting still reaches the frame.');
    main.appendChild(on);
    main.appendChild(row(field('From', from), field('Until', to), field('Looks like', look)));
    main.appendChild(row(field('Sleep after (minutes untouched)', idle), field('Motion keeps it awake for (minutes)', wake)));
    var ms = el('div'), mrows = [];
    function addM(v) {
      var s = entitySelect(ctx, ['binary_sensor'], v || ''), r = row(s, btn('✕', 'ghost small', function () { r.remove(); mrows.splice(mrows.indexOf(s), 1); }));
      mrows.push(s); ms.appendChild(r);
    }
    (n.motion || []).forEach(addM);
    main.appendChild(field('Motion sensors that wake it', ms, 'Needs Home Assistant.'));
    main.appendChild(btn('+ Add a motion sensor', 'ghost small', function () { addM(''); }));
    main.appendChild(field('Sleep in the day too, after this many minutes with no motion (0 = only at night)', day));
    main.appendChild(dim); main.appendChild(back); main.appendChild(backHint);
    main.appendChild(row(btn('😴 Try it now', 'ghost small', function () { A.close(); setTimeout(PH.night.test, 200); })));

    main.appendChild(el('h2', null, '🛏 Quiet times for kids'));
    main.appendChild(el('p', 'ad-hint', 'A locked profile can’t be opened on any screen (school, bedtime). “Game zone locked” keeps the games shut, for homework first. Both can end early once that day’s homework tasks are ticked (tick “This is homework” on a task) or reading is logged. A kid can ask to be unlocked: it shows in Approvals and pings your phone.'));
    var kids = F.members(ctx).filter(function (m) { return m.role === 'kid'; }).map(function (m) { return [m.id, m.name]; });
    var rows = [], list = el('div');
    main.appendChild(list);
    function add(r) {
      var it = { id: r.id || D.id(), icon: text(r.icon || '🌙', ''), name: text(r.name || '', 'e.g. Bedtime'), kind: select(PH.quiet.KINDS, r.kind || 'lock'),
        from: time(r.from || '19:30'), to: time(r.to || '07:00'), days: picks(DAYS.map(function (d, i) { return [String(i), d]; }), (r.days && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6]).map(String)),
        kids: picks(kids, r.kids || []), earn: select(PH.quiet.EARN, r.earn || ''), readMin: num(r.readMin || 20, 1) };
      it.icon.className = 'ad-small'; it.readMin.className = 'ad-small ad-pts';
      var box = el('div', 'ad-box');
      box.appendChild(row(it.icon, it.name, it.kind, btn('✕', 'ghost small', function () { box.remove(); rows.splice(rows.indexOf(it), 1); })));
      box.appendChild(row(field('From', it.from), field('Until', it.to), field('Ends early when', it.earn), field('Reading minutes', it.readMin)));
      box.appendChild(field('Days', it.days));
      box.appendChild(field('Kids (none picked = every kid)', it.kids));
      rows.push(it); list.appendChild(box);
    }
    (st.quiet || []).forEach(add);
    main.appendChild(row(
      btn('+ Bedtime', 'ghost small', function () { add({ name: 'Bedtime', icon: '🌙', from: '19:30', to: '07:00' }); }),
      btn('+ School', 'ghost small', function () { add({ name: 'School', icon: '🏫', from: '08:30', to: '15:00', days: [1, 2, 3, 4, 5] }); }),
      btn('+ Homework first', 'ghost small', function () { add({ name: 'Homework first', icon: '📚', kind: 'homework', from: '15:00', to: '19:30', days: [1, 2, 3, 4, 5], earn: 'both' }); })));
    main.appendChild(row(btn('Save', '', function () {
      S.save('changed the night screen and quiet times', function (c) {
        c.settings = Object.assign({}, c.settings, {
          night: { on: on.input.checked, from: from.value || '22:00', to: to.value || '06:30', look: look.value, idleMin: Math.max(1, +idle.value || 1), wakeMin: Math.max(1, +wake.value || 2),
            daySleepMin: Math.max(0, +day.value || 0), dim: dim.input.checked, backlight: back.input.checked || undefined,
            motion: mrows.map(function (s) { return s.value.trim(); }).filter(Boolean) },
          quiet: rows.filter(function (i) { return i.from.value && i.to.value; }).map(function (i) {
            var d = i.days.value().map(Number);
            return { id: i.id, icon: i.icon.value.trim() || '🌙', name: i.name.value.trim() || 'Quiet time', kind: i.kind.value, from: i.from.value, to: i.to.value,
              days: d.length === 7 ? [] : d, kids: i.kids.value(), earn: i.earn.value || undefined, readMin: i.earn.value ? Math.max(1, +i.readMin.value || 20) : undefined };
          })
        });
      });
    })));
  };

  // ── pings to the grown-ups' phones (Home Assistant companion app) ──
  A.tabs.phones = function (main, S) {
    var ctx = S.ctx, n = (ctx.store.config.settings || {}).notify || {};
    main.appendChild(el('h2', null, '📱 Phone pings'));
    main.appendChild(el('p', 'ad-hint', 'When a kid finishes a task that needs your OK, asks for a reward, or asks to be unlocked, your phone gets a ping from the Home Assistant app. Tapping it opens Approvals. The app server sends it, so Home Assistant must be connected in 🔌 Connections (the shared token).'));
    var on = check(n.on, 'Send pings');
    var appr = check(n.approvals !== false, 'Tasks that need an OK, and reward requests');
    var unl = check(n.unlocks !== false, 'Kids asking to be unlocked');
    main.appendChild(on); main.appendChild(appr); main.appendChild(unl);
    var box = el('div', 'ph-muted', 'Looking for phones…'), targets = null;
    main.appendChild(field('Send to', box));
    ctx.server.notifyServices().then(function (list) {
      box.textContent = '';
      var have = (n.targets || []).filter(function (t) { return list.indexOf(t) < 0; });
      targets = picks(list.concat(have).map(function (s) { return [s, s.replace(/^mobile_app_/, '📱 ').replace(/_/g, ' ')]; }), n.targets || []);
      box.appendChild(targets);
      if (!list.length) box.appendChild(el('p', 'ad-hint', 'Home Assistant has no phones yet. Install the Home Assistant app on a phone and sign in, then come back.'));
    }).catch(function (e) { box.textContent = 'Could not ask Home Assistant: ' + e.message; });
    main.appendChild(row(
      btn('Send a test ping', 'ghost small', function () {
        var t = targets ? targets.value() : n.targets;
        ctx.server.notifyTest(t).then(function () { PH.toast('Sent. Check your phone.'); }, function (e) { PH.toast(e.message); });
      }),
      btn('Save', '', function () {
        S.save('changed phone pings', function (c) {
          c.settings = Object.assign({}, c.settings, { notify: { on: on.input.checked, approvals: appr.input.checked, unlocks: unl.input.checked,
            targets: targets ? targets.value() : (n.targets || []), link: location.origin + location.pathname.replace(/admin\/?$/, '') } });
        });
      })));
  };

  // ── chore rota: jobs that take turns ──
  A.tabs.rota = function (main, S) {
    var ctx = S.ctx, st = ctx.store.config.settings || {};
    main.appendChild(el('h2', null, '🔄 Chore rota'));
    main.appendChild(el('p', 'ad-hint', 'Jobs that take turns between the kids you pick, every day or every week. The Chore rota card shows whose turn it is, and the kid ticks it off for the points.'));
    var kids = F.members(ctx).filter(function (m) { return m.role === 'kid'; }).map(function (m) { return [m.id, m.name]; });
    var rows = [], list = el('div');
    main.appendChild(list);
    function add(c) {
      var it = { id: c.id || D.id(), icon: text(c.icon || '🧽', ''), name: text(c.name || '', 'e.g. Empty the dishwasher'), points: num(c.points == null ? 3 : c.points, 0),
        every: select([['day', 'Every day'], ['week', 'Every week']], c.every || 'day'), kids: picks(kids, c.kids || kids.map(function (k) { return k[0]; })) };
      it.icon.className = 'ad-small'; it.points.className = 'ad-small ad-pts';
      var box = el('div', 'ad-box');
      box.appendChild(row(it.icon, it.name, field('Points', it.points), field('Turns', it.every), btn('✕', 'ghost small', function () { box.remove(); rows.splice(rows.indexOf(it), 1); })));
      box.appendChild(field('Takes turns between', it.kids));
      rows.push(it); list.appendChild(box);
    }
    (st.rota || []).forEach(add);
    main.appendChild(row(
      btn('+ Add a job', 'ghost small', function () { add({}); }),
      btn('Save rota', '', function () {
        S.save('changed the chore rota', function (c) {
          c.settings = Object.assign({}, c.settings, { rota: rows.filter(function (i) { return i.name.value.trim() && i.kids.value().length; }).map(function (i) {
            return { id: i.id, icon: i.icon.value.trim() || '🧽', name: i.name.value.trim(), points: Math.max(0, +i.points.value || 0), every: i.every.value, kids: i.kids.value() };
          }) });
        });
      })));
  };

  // ── school bag: what each kid packs, by weekday ──
  A.tabs.bag = function (main, S) {
    var ctx = S.ctx, bag = (ctx.store.config.settings || {}).bag || {};
    main.appendChild(el('h2', null, '🎒 School bag'));
    main.appendChild(el('p', 'ad-hint', 'One thing per line. “Every school day” is packed Monday to Friday; add extras on the days they’re needed. From the afternoon the School bag card shows tomorrow’s bag.'));
    var kids = F.members(ctx).filter(function (m) { return m.role === 'kid'; });
    if (!kids.length) main.appendChild(el('p', 'ph-muted', 'Add kids in People first.'));
    var DAYS5 = [['every', 'Every school day'], ['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']];
    var areas = {};
    kids.forEach(function (m) {
      var b = bag[m.id] || {}, box = el('div', 'ad-box');
      box.appendChild(el('h3', null, m.name));
      var grid = el('div', 'ad-baggrid');
      areas[m.id] = {};
      DAYS5.forEach(function (d) {
        var t = el('textarea', 'ad-bag'); t.rows = d[0] === 'every' ? 3 : 2; t.value = (b[d[0]] || []).join('\n');
        t.placeholder = d[0] === 'every' ? 'Lunch box\nWater bottle\nReading book' : d[0] === '6' || d[0] === '0' ? '' : 'e.g. PE kit';
        areas[m.id][d[0]] = t;
        grid.appendChild(field(d[1], t));
      });
      box.appendChild(grid);
      main.appendChild(box);
    });
    main.appendChild(row(btn('Save bags', '', function () {
      S.save('changed the school bags', function (c) {
        var out = {};
        Object.keys(areas).forEach(function (id) {
          var o = {};
          Object.keys(areas[id]).forEach(function (k) { var l = areas[id][k].value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); if (l.length) o[k] = l; });
          if (Object.keys(o).length) out[id] = o;
        });
        c.settings = Object.assign({}, c.settings, { bag: out });
      });
    })));
  };

  // ── backup and restore ──
  // ── 🔄 updates over the air: the app (through Watchtower on the NAS) and this frame's kiosk app ──
  A.tabs.updates = function (main, S) {
    var ctx = S.ctx, srv = ctx.server;
    main.appendChild(el('h2', null, '🔄 Updates'));
    if (!srv.update) { main.appendChild(el('p', 'ad-hint', 'Updates work with the ProfessorHome server, not in the demo.')); return; }
    main.appendChild(el('p', 'ad-hint', 'New versions come from GitHub. Updating the app reloads every screen by itself; nothing you made is touched (it lives in the data folder).'));

    // the app on the NAS
    var app = el('div', 'ad-feature');
    app.appendChild(el('h3', null, '🏠 The app (on your NAS)'));
    var appLine = el('p', 'ad-upline', 'Checking…'), appMsg = el('p', 'ad-hint', '');
    app.appendChild(appLine);
    var upBtn = btn('⬆️ Update the app now', '', function () { updateApp(); });
    var chkBtn = btn('Check again', 'ghost small', function () { load(true); });
    app.appendChild(row(upBtn, chkBtn));
    app.appendChild(appMsg);
    main.appendChild(app);

    // Watchtower: the helper that swaps the container
    var wt = el('div', 'ad-feature');
    wt.appendChild(el('h3', null, '🐳 Watchtower (updates the app’s container)'));
    var wtLine = el('p', 'ad-hint', '');
    wt.appendChild(wtLine);
    var wUrl = text('', 'http://watchtower:8080'), wTok = text('', 'The token from docker-compose.yml');
    wTok.type = 'password';
    var wForm = el('div');
    wForm.appendChild(row(field('Watchtower address', wUrl), field('Token', wTok)));
    wForm.appendChild(row(btn('Save', 'small', function () {
      srv.update('setup', { url: wUrl.value.trim(), token: wTok.value.trim() }).then(function () { PH.toast('Saved'); wTok.value = ''; load(); }, function (e) { PH.toast(e.message); });
    })));
    wt.appendChild(wForm);
    var how = el('a', null, '📖 How to add Watchtower on the Synology'); how.href = 'guide/setup.html#updates'; how.target = '_blank';
    wt.appendChild(el('p', 'ad-hint')).appendChild(how);
    main.appendChild(wt);

    // this screen's kiosk app (only on the frame running the ProfessorHome kiosk)
    var kb = window.ProfessorHomeKiosk || null, kv = '';
    try { kv = kb && kb.getKioskVersion ? String(kb.getKioskVersion()) : ''; } catch (e) { kv = ''; }
    var ki = el('div', 'ad-feature');
    ki.appendChild(el('h3', null, '🖼 This frame’s kiosk app'));
    var kLine = el('p', 'ad-upline', kv ? 'Installed: v' + kv : 'This screen is not the ProfessorHome kiosk.');
    ki.appendChild(kLine);
    var kMsg = el('p', 'ad-hint', 'The kiosk also updates itself: it checks every 6 hours and installs when nobody has touched the frame for 10 minutes.');
    if (kv) {
      var kPin = text('', 'Kiosk PIN (1234 unless you changed it)'); kPin.type = 'password'; kPin.inputMode = 'numeric';
      var kPort = text(localStorage.getItem('ph.kioskPort') || '7979'); kPort.inputMode = 'numeric'; kPort.style.maxWidth = '110px';
      ki.appendChild(row(field('Kiosk PIN', kPin), field('Remote port', kPort, 'Kiosk settings → remote commands')));
      ki.appendChild(row(btn('⬆️ Update the kiosk now', '', function () {
        var port = (kPort.value || '7979').replace(/\D/g, '') || '7979';
        localStorage.setItem('ph.kioskPort', port);
        kMsg.textContent = 'Asking the kiosk…';
        fetch('http://127.0.0.1:' + port + '/?cmd=update&install=1&password=' + encodeURIComponent(kPin.value || ''), { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (j) { kMsg.textContent = j.statustext || j.status || (j.newer === false ? 'Already the newest version.' : JSON.stringify(j)); },
            function () { kMsg.textContent = 'The kiosk did not answer. Turn on remote commands in the kiosk settings (tap the top-left corner 5 times), or wait: it updates itself.'; });
      })));
    }
    ki.appendChild(kMsg);
    main.appendChild(ki);

    var st = null;
    function load(fresh) {
      srv.update('status', fresh).then(function (j) {
        st = j;
        var L = j.latest || {};
        appLine.textContent = 'Installed: v' + j.version + (L.app ? '  ·  Newest: v' + L.app : '') +
          (j.appNewer ? '  ·  ✨ an update is ready' : L.app ? '  ·  ✅ up to date' : '');
        appMsg.textContent = j.error || (j.last && j.last.status ? 'Last update: ' + j.last.status + ' (' + U.time(new Date(j.last.at)) + ')' : '');
        upBtn.disabled = !j.watchtower.configured;
        upBtn.textContent = j.appNewer ? '⬆️ Update to v' + L.app : '⬆️ Update the app now';
        wtLine.textContent = j.watchtower.configured ? '✅ Set up' + (j.watchtower.fromEnv ? ' in docker-compose.yml' : '') + ' (' + j.watchtower.url + ').' :
          'Not set up yet: the Update button needs Watchtower running next to the app.';
        wForm.style.display = j.watchtower.fromEnv ? 'none' : '';
        if (!wUrl.value) wUrl.value = j.watchtower.fromEnv ? '' : j.watchtower.url || '';
        if (kv && L.kiosk) kLine.textContent = 'Installed: v' + kv + '  ·  Newest: v' + L.kiosk + (L.kiosk === kv ? '  ·  ✅ up to date' : '  ·  ✨ an update is ready');
      }, function (e) { appLine.textContent = 'Could not check: ' + e.message; });
    }
    function updateApp() {
      var from = st ? st.version : PH.VERSION;
      upBtn.disabled = true;
      appMsg.textContent = 'Asking Watchtower…';
      srv.update('app').then(function () {
        var t0 = Date.now(), sawDown = false;
        appMsg.textContent = 'Updating: Watchtower is getting the new version. The app stops for a moment and comes back by itself.';
        (function poll() {
          srv.ping().then(function (p) {
            if (p.version && p.version !== from) {
              appMsg.textContent = '✅ Updated to v' + p.version + '. Reloading…';
              setTimeout(function () { location.reload(); }, 1500);
              return;
            }
            if (Date.now() - t0 > 4 * 60000) {
              appMsg.textContent = sawDown ? 'The app restarted but is still v' + p.version + '.' : 'Still v' + p.version + ': Watchtower found no newer image. GitHub builds it a few minutes after a change, so try again later.';
              upBtn.disabled = false; load(true);
              return;
            }
            setTimeout(poll, 4000);
          }, function () { sawDown = true; appMsg.textContent = 'Restarting with the new version…'; setTimeout(poll, 4000); });
        })();
      }, function (e) { appMsg.textContent = e.message; upBtn.disabled = false; });
    }
    load();
  };

  A.tabs.backup = function (main, S) {
    var ctx = S.ctx;
    main.appendChild(el('h2', null, '💾 Backup'));
    var where = el('p', 'ad-hint', 'Saved on the server…');
    main.appendChild(where);
    fetch('api/storage', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (st) {
      where.textContent = (st.engine === 'sqlite' ? '🗄 Saved in a SQLite database on the server (' + st.file + ', ' : '🗄 Saved in a JSON file on the server (' + st.file + ', ') +
        Math.max(1, Math.round(st.size / 1024)) + ' KB).';
    }).catch(function () { where.textContent = ''; });
    main.appendChild(el('h3', null, 'Export as JSON'));
    main.appendChild(el('p', 'ad-hint', 'One JSON file with everything the family made: people, tasks, points, pages, floors, lists, the calendar, notes and every setting. Not in it: passwords and tokens for Home Assistant, Google, Outlook, Immich and MQTT (set those again), and the photo files themselves.'));
    var a = el('a', 'ph-btn', '⬇️ Export everything (JSON)');
    a.href = ctx.server.backupUrl(); a.download = 'professorhome-backup-' + D.dayKey() + '.json';
    main.appendChild(row(a));
    main.appendChild(el('h3', null, 'Import JSON'));
    main.appendChild(el('p', 'ad-hint', 'Importing replaces everything on every screen. The server keeps a copy of what was there just before, in the list below.'));
    var file = el('input'); file.type = 'file'; file.accept = '.json,application/json';
    file.onchange = function () {
      var f = file.files && file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var data; try { data = JSON.parse(r.result); } catch (e) { PH.toast('That is not a backup'); return; }
        var docs = data && data.docs ? data.docs : data && data.config ? data : null;   // the old copy-as-text backups too
        if (!docs || !docs.config) { PH.toast('That is not a ProfessorHome backup'); return; }
        confirmRestore({ docs: docs }, f.name + (data.at ? ' (' + new Date(data.at).toLocaleString(ctx.locale) + ')' : ''));
      };
      r.readAsText(f);
    };
    main.appendChild(field('Import an exported JSON file', file));
    main.appendChild(el('h3', null, 'Daily copies on the server (14 days)'));
    var list = el('div', 'ph-muted', 'Loading…');
    main.appendChild(list);
    ctx.server.backups().then(function (bs) {
      list.textContent = ''; list.className = '';
      if (!bs.length) list.appendChild(el('p', 'ph-muted', 'None yet. The server makes one every day.'));
      bs.forEach(function (b) {
        var name = b.name.replace(/^store-|\.json$/g, '').replace(/-before-restore$/, ' (before a restore)');
        list.appendChild(row(el('span', 'ad-grow', '🗂 ' + name), el('small', 'ad-hint', Math.round(b.size / 1024) + ' KB'),
          btn('Restore', 'ghost small', function () { confirmRestore({ from: b.name }, name); })));
      });
    }).catch(function (e) { list.textContent = 'Could not list them: ' + e.message; });
    function confirmRestore(what, label) {
      PH.ask('Restore ' + label + '?', 'Everything now is replaced with this backup, on every screen.', [{ label: 'Restore', value: true, cls: 'danger' }]).then(function (ok) {
        if (!ok) return;
        ctx.server.restore(what).then(function (r) {
          if (r && r.ok === false) return;
          ctx.store.edit('activity', function () {}, { who: S.me.name, what: 'restored a backup (' + label + ')' }).catch(function () {});
          PH.toast('Restored. Every screen is loading it.');
        }, function (e) { PH.toast(e.message); });
      });
    }
  };

  // ── guests: Wi-Fi, house rules, door code ──
  A.tabs.guests = function (main, S) {
    var ctx = S.ctx, g = (ctx.store.config.settings || {}).guest || {};
    main.appendChild(el('h2', null, '🛎 Guests'));
    main.appendChild(el('p', 'ad-hint', 'Shown on the Guest card, with the Wi-Fi as a QR code that a phone camera joins in one tap. Tip: use your guest network.'));
    var ssid = text(g.ssid, 'Wi-Fi name'), pass = text(g.password, 'Wi-Fi password');
    var sec = select([['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP (old)'], ['nopass', 'No password']], g.security || 'WPA');
    var hidden = check(g.hidden, 'The network is hidden');
    var rules = el('textarea', 'ad-json'); rules.rows = 4; rules.value = g.rules || ''; rules.placeholder = 'Shoes off at the door\nThe cat is not allowed out\nQuiet after 21:00';
    var note = text(g.note, 'e.g. Spare towels are in the hall cupboard');
    var code = text(g.doorCode, 'e.g. 4821'), codePin = check(g.codePin !== false, 'Ask for a grown-up PIN before showing the door code');
    var preview = el('div', 'ad-qrprev');
    main.appendChild(row(field('Wi-Fi name', ssid), field('Password', pass), field('Security', sec)));
    main.appendChild(hidden);
    main.appendChild(field('House rules (one per line)', rules));
    main.appendChild(field('A note for guests', note));
    main.appendChild(row(field('Door code (optional)', code)));
    main.appendChild(codePin);
    main.appendChild(preview);
    function prev() { preview.textContent = ''; if (ssid.value.trim() && PH.wifiQr) PH.wifiQr({ ssid: ssid.value.trim(), password: pass.value, security: sec.value, hidden: hidden.input.checked }).then(function (q) { preview.appendChild(q); }); }
    (PH.modules.guest ? Promise.resolve() : PH.loadScript('modules/guest.js?v=' + PH.VERSION)).then(prev);
    ssid.oninput = pass.oninput = sec.onchange = prev;
    main.appendChild(row(btn('Save', '', function () {
      S.save('changed the guest card', function (c) {
        c.settings = Object.assign({}, c.settings, { guest: { ssid: ssid.value.trim() || undefined, password: pass.value || undefined, security: sec.value, hidden: hidden.input.checked || undefined,
          rules: rules.value.trim() || undefined, note: note.value.trim() || undefined, doorCode: code.value.trim() || undefined, codePin: codePin.input.checked } });
      });
    })));
  };

  // ── people ───────────────────────────────────────────────────────────────
  A.tabs.people = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config;
    var ms = F.members(ctx);
    main.appendChild(row(el('h2', 'ad-grow', 'People'), btn('+ Add a person', 'small', function () { edit(null); })));
    main.appendChild(el('p', 'ad-hint', 'Parents run everything here: people, tasks, rewards, pages and settings. Kids tick their own tasks.' +
      (D.hideStarter(cfg) ? '' : ' Add yourself as a parent with your own PIN and the starter “Admin” (PIN 1234) goes away.')));
    var grid = el('div', 'ad-people');
    ms.forEach(function (m) {
      var c = el('button', 'ad-person');
      c.appendChild(F.avatar(ctx, m, 64));
      var t = el('div');
      t.appendChild(el('b', null, m.name));
      t.appendChild(el('div', 'ad-hint', (PH.App.ROLE_NAMES[m.role] || m.role) + ' · ' + PH.App.pointIcon() + ' ' + m.points + (m.pin ? ' · PIN' : '') + (m.person ? ' · ' + m.person : '')));
      c.appendChild(t);
      c.onclick = function () { edit(m); };
      grid.appendChild(c);
    });
    main.appendChild(grid);

    function edit(m) {
      var canEdit = S.isAdmin || !m || m.role === 'kid';
      if (!canEdit) { PH.toast('Only a parent can change ' + m.name); return; }
      main.textContent = '';
      var isNew = !m;
      m = m || { id: D.id(), name: '', role: S.me.setup ? 'parent' : 'kid', color: F.COLORS[ms.length % F.COLORS.length] };
      main.appendChild(el('h2', null, isNew ? 'Add a person' : m.name));
      var name = text(m.name, 'Name');
      var role = select([['kid', 'Kid'], ['parent', 'Parent']], m.role === 'kid' ? 'kid' : 'parent');
      var nick = text(m.nick || '', 'What the family calls them (optional)');
      var emoji = emojiPicker(m.emoji || '', m.icon || '');
      var photo = m.picture || '', face = el('div', 'ad-mepic');
      function paintFace() {
        face.textContent = '';
        face.appendChild(F.avatar(ctx, { name: name.value || m.name || '?', color: color, emoji: emoji.value, icon: emoji.icon, picture: photo }, 72));
      }
      var up = el('input'); up.type = 'file'; up.accept = 'image/*'; up.style.display = 'none';
      up.onchange = function () {
        if (!up.files[0]) return;
        PH.toast('Uploading…');
        A.upload(ctx, up.files[0], { max: 480, square: true }).then(function (r) { photo = r.url; paintFace(); PH.toast('Picture ready'); },
          function (e) { PH.toast('Upload failed: ' + e.message); });
      };
      var photoRow = row(face, up, btn('📷 Upload a picture', 'ghost small', function () { up.click(); }),
        btn('Remove picture', 'ghost small', function () { photo = ''; paintFace(); }));
      var person = select([['', '— not linked —']].concat(entities(ctx, ['person'])), m.person || '');
      var eta = entitySelect(ctx, ['sensor'], m.eta || '');
      var bday = text(m.birthday || '', ''); bday.type = 'date';
      var cals = picks(calChoices(ctx), m.calendars || []);
      var colors = el('div', 'ad-swatches'), color = m.color;
      F.COLORS.forEach(function (c) {
        var s = el('button', 'ad-swatch' + (c === color ? ' on' : '')); s.type = 'button'; s.style.background = c;
        s.onclick = function () { color = c; paintFace(); [].forEach.call(colors.children, function (x) { x.classList.toggle('on', x === s); }); };
        colors.appendChild(s);
      });
      var pin = text('', m.pin ? 'PIN is set · type a new one to change' : '4 to 8 digits');
      pin.inputMode = 'numeric';
      var clearPin = check(false, 'Remove the PIN');
      main.appendChild(field('Name', name));
      main.appendChild(field('Nickname', nick, 'Shown on their face on the wall, instead of their name.'));
      main.appendChild(field('Role', role));
      main.appendChild(field('Picture', photoRow, 'A photo of them. Without one: their emoji, or their initials.'));
      main.appendChild(field('Colour', colors));
      main.appendChild(field('Emoji or cartoon instead of initials', emoji.box));
      emoji.onchange = paintFace;
      paintFace();
      main.appendChild(field('Home Assistant person (optional)', person, 'With the Home Assistant module: shows home or away, and their HA picture.'));
      main.appendChild(field('Birthday (optional)', bday, 'For the Birthdays & countdowns card: “Riri turns 9 in 3 sleeps”.'));
      main.appendChild(field('Travel time home (optional)', eta, 'A Home Assistant sensor with minutes to home, like Waze travel time or Google travel time. Shows “Home in 12 min” when they are away.'));
      main.appendChild(field('Their calendars', cals, 'Events in these show in their colour, and \u201C+ Event\u201D for them goes there. A kid sees every calendar but adds, changes and deletes events only in these.'));
      main.appendChild(field('PIN', pin, 'Grown-ups need a PIN to open these pages. A kid’s PIN is asked only if “kids use PINs” is on in Settings.'));
      if (m.pin) main.appendChild(clearPin);
      // screen time (kids): how long in one go, then their profile is locked on every screen
      var st0 = ctx.store.config.settings || {};
      var lim = num(m.screenMinutes == null ? '' : m.screenMinutes, 0), lockH = num(m.lockHours == null ? '' : m.lockHours, 0);
      var dayLim = num(m.dailyMinutes == null ? '' : m.dailyMinutes, 0);
      dayLim.placeholder = String(st0.kidDailyMinutes == null ? 60 : st0.kidDailyMinutes);
      lim.placeholder = String(st0.kidLimitMinutes == null ? 15 : st0.kidLimitMinutes); lockH.placeholder = String(st0.kidLockHours == null ? 2 : st0.kidLockHours);
      var timeBox = el('div');
      timeBox.appendChild(row(field('Screen time in one go (minutes, 0 = no limit)', lim), field('Then locked for (hours)', lockH)));
      timeBox.appendChild(field('Screen time a day, in all (minutes, 0 = no limit)' + (isNew ? '' : ' · used today: ' + PH.App.usedToday(m.id) + ' min'), dayLim,
        'When it’s used up, their profile is locked until tomorrow.'));
      var lockedTill = PH.App.lockedUntil(m.id);
      if (!isNew && lockedTill) timeBox.appendChild(row(el('span', 'ad-grow', '🔒 Locked until ' + PH.App.untilText(lockedTill)),
        btn('Unlock now', 'small', function () { PH.App.unlockKid(m, S.me).then(function () { edit(m); }); })));
      timeBox.appendChild(el('p', 'ad-hint', 'Empty = the house default from Settings.'));
      main.appendChild(timeBox);
      function showTime() { timeBox.style.display = role.value === 'kid' ? '' : 'none'; }
      role.addEventListener('change', showTime); showTime();
      if (!isNew) {
        var have = D.points(ctx.store.activity, m.id);
        var amt = num(5);
        main.appendChild(field('Points: ' + have, row(amt,
          btn('Give', 'small', function () { points(+amt.value); }),
          btn('Take', 'ghost small', function () { points(-amt.value); }))));
        var led = (ctx.store.activity.ledger || []).filter(function (l) { return l.member === m.id; }).slice(0, 12);
        if (led.length) {
          var ul = el('div', 'ad-ledger');
          led.forEach(function (l) { ul.appendChild(row(el('span', 'ad-grow', l.reason), el('span', l.delta < 0 ? 'neg' : 'pos', (l.delta > 0 ? '+' : '') + l.delta), el('small', 'ad-hint', when(l.at)))); });
          main.appendChild(field('Recent points', ul));
        }
      }
      function points(n) {
        if (!n) return;
        ctx.store.edit('activity', function (a) { D.addPoints(a, m.id, n, (n > 0 ? 'Bonus from ' : 'Taken by ') + S.me.name); },
          { who: S.me.name, what: (n > 0 ? 'gave ' : 'took ') + Math.abs(n) + ' points ' + (n > 0 ? 'to ' : 'from ') + m.name }).then(function () { edit(m); });
      }
      main.appendChild(row(
        btn(isNew ? 'Add' : 'Save', '', function () {
          var nm = name.value.trim();
          if (!nm) { PH.toast('A name, please'); return; }
          var p = pin.value.trim();
          if (p && !/^\d{4,8}$/.test(p)) { PH.toast('A PIN is 4 to 8 digits'); return; }
          if ((role.value !== 'kid') && !p && !m.pin) { PH.toast('Grown-ups need a PIN'); return; }
          S.save((isNew ? 'added ' : 'changed ') + nm + ' (' + role.value + ')', function (c) {
            c.members = c.members || [];
            var rec = { id: m.id, name: nm, nick: nick.value.trim() || undefined, role: role.value, color: color, emoji: emoji.value || undefined, icon: emoji.icon || undefined,
              picture: photo || undefined, person: person.value || undefined, eta: eta.value.trim() || undefined, birthday: bday.value || undefined,
              calendars: cals.value().length ? cals.value() : undefined,
              screenMinutes: lim.value === '' ? undefined : +lim.value, lockHours: lockH.value === '' ? undefined : +lockH.value,
              dailyMinutes: dayLim.value === '' ? undefined : +dayLim.value,
              pin: clearPin.input.checked ? undefined : (p ? D.hashPin(p) : m.pin) };
            var i = c.members.map(function (x) { return x.id; }).indexOf(m.id);
            if (i >= 0) c.members[i] = rec; else c.members.push(rec);
            // a real parent with a PIN now: the starter Admin goes
            if (D.hideStarter(c)) c.members = c.members.filter(function (x) { return !D.starterAdmin(x); });
          }).then(function () {
            if ((S.me.setup || D.starterAdmin(S.me)) && role.value !== 'kid' && p) { PH.Admin.close(); PH.toast('Now sign in with your PIN'); }
          });
        }),
        btn('Back', 'ghost', S.redraw),
        isNew ? null : btn('Delete', 'ghost danger', function () {
          PH.ask('Delete ' + m.name + '?', 'Their tasks stay, without them. Their points history is kept in the log.', [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
            if (!ok) return;
            S.save('removed ' + m.name, function (c) {
              c.members = c.members.filter(function (x) { return x.id !== m.id; });
              (c.tasks || []).forEach(function (t) { t.assignees = (t.assignees || []).filter(function (a) { return a !== m.id; }); });
            });
          });
        })
      ));
    }
  };

  // ── tasks ────────────────────────────────────────────────────────────────
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function repeatText(r) {
    r = r || { type: 'daily' };
    if (r.type === 'daily') return 'Every day';
    if (r.type === 'weekly') return (r.days || []).length === 7 ? 'Every day' : (r.days || []).map(function (d) { return DAYS[d]; }).join(' ');
    return 'Once, ' + (r.date || 'today');
  }
  A.tabs.tasks = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config;
    var ms = F.members(ctx);
    main.appendChild(row(el('h2', 'ad-grow', 'Tasks'), btn('+ New task', 'small', function () { edit(null); })));
    if (!ms.length) main.appendChild(el('p', 'ph-muted', 'Add people first, then give them tasks.'));
    var tasks = (cfg.tasks || []).slice();
    if (!tasks.length) main.appendChild(el('p', 'ph-muted', 'No tasks yet.'));
    tasks.forEach(function (t) {
      var who = (t.assignees || []).map(function (id) { var m = D.member(cfg, id); return m ? m.name : null; }).filter(Boolean).join(', ') || 'nobody';
      var r = el('button', 'ad-item' + (t.paused ? ' paused' : ''));
      r.appendChild(el('span', 'ad-icon', PH.util.icon(t.icon, '✨')));
      var b = el('span', 'ad-grow');
      b.appendChild(el('b', null, t.title));
      b.appendChild(el('div', 'ad-hint', who + ' · ' + repeatText(t.repeat) + ' · ' + (t.part || 'any') + (t.approval ? ' · needs OK' : '') + (t.paused ? ' · paused' : '')));
      r.appendChild(b);
      r.appendChild(el('span', 'ph-coin', '+' + (t.points || 0)));
      r.onclick = function () { edit(t); };
      main.appendChild(r);
    });

    function edit(t) {
      main.textContent = '';
      var isNew = !t;
      t = t || { id: D.id(), title: '', icon: '', points: 5, assignees: [], repeat: { type: 'daily' }, part: 'any' };
      main.appendChild(el('h2', null, isNew ? 'New task' : t.title));
      var title = text(t.title, 'Make your bed');
      var icon = text(t.icon, '🛏 emoji only'); icon.maxLength = 12;
      var pts = num(t.points, 0);
      var picks = el('div', 'ad-faces'), chosen = (t.assignees || []).slice();
      ms.forEach(function (m) {
        var f = el('button', 'ad-face' + (chosen.indexOf(m.id) >= 0 ? ' on' : '')); f.type = 'button';
        f.appendChild(F.avatar(ctx, m, 44)); f.appendChild(el('span', null, m.name));
        f.onclick = function () {
          var i = chosen.indexOf(m.id);
          if (i >= 0) chosen.splice(i, 1); else chosen.push(m.id);
          f.classList.toggle('on', i < 0);
        };
        picks.appendChild(f);
      });
      var rep = t.repeat || { type: 'daily' };
      var type = select([['daily', 'Every day'], ['weekly', 'On some days'], ['once', 'Once']], rep.type);
      var days = el('div', 'ad-days'), dayset = (rep.days || [1, 2, 3, 4, 5]).slice();
      DAYS.forEach(function (d, i) {
        var b = el('button', 'ad-day' + (dayset.indexOf(i) >= 0 ? ' on' : ''), d); b.type = 'button';
        b.onclick = function () { var k = dayset.indexOf(i); if (k >= 0) dayset.splice(k, 1); else dayset.push(i); b.classList.toggle('on', k < 0); };
        days.appendChild(b);
      });
      var date = el('input'); date.type = 'date'; date.value = rep.date || D.dayKey();
      var part = select(D.PARTS.map(function (p) { return [p[0], p[1]]; }), t.part || 'any');
      var approval = check(t.approval, 'A grown-up must OK it before the points count');
      var paused = check(t.paused, 'Paused (hidden until you switch it back on)');
      var homework = check(t.homework, 'This is homework (finishing it can end a “homework first” quiet time)');
      main.appendChild(row(field('Task', title), field('Icon', icon), field('Points', pts)));
      main.appendChild(field('For', picks));
      var daysF = field('Days', days), dateF = field('Date', date);
      main.appendChild(row(field('Repeats', type), field('When', part)));
      main.appendChild(daysF); main.appendChild(dateF);
      function vis() { daysF.style.display = type.value === 'weekly' ? '' : 'none'; dateF.style.display = type.value === 'once' ? '' : 'none'; }
      type.onchange = vis; vis();
      main.appendChild(approval); main.appendChild(homework); main.appendChild(paused);
      main.appendChild(row(
        btn(isNew ? 'Add task' : 'Save', '', function () {
          var tt = title.value.trim();
          if (!tt) { PH.toast('Give the task a name'); return; }
          if (!chosen.length) { PH.toast('Pick who does it'); return; }
          var r = { type: type.value };
          if (r.type === 'weekly') r.days = dayset.sort();
          if (r.type === 'once') r.date = date.value || D.dayKey();
          S.save((isNew ? 'added task ' : 'changed task ') + '“' + tt + '”', function (c) {
            c.tasks = c.tasks || [];
            var rec = { id: t.id, title: tt, icon: PH.util.icon(icon.value, undefined), points: Math.max(0, +pts.value || 0), assignees: chosen,
              repeat: r, part: part.value, approval: approval.input.checked || undefined, homework: homework.input.checked || undefined, paused: paused.input.checked || undefined };
            var i = c.tasks.map(function (x) { return x.id; }).indexOf(t.id);
            if (i >= 0) c.tasks[i] = rec; else c.tasks.push(rec);
          });
        }),
        btn('Back', 'ghost', S.redraw),
        isNew ? null : btn('Delete', 'ghost danger', function () {
          S.save('deleted task “' + t.title + '”', function (c) { c.tasks = c.tasks.filter(function (x) { return x.id !== t.id; }); });
        })
      ));
    }
  };

  // ── rewards ──────────────────────────────────────────────────────────────
  A.tabs.rewards = function (main, S) {
    var cfg = S.ctx.store.config;
    main.appendChild(el('h2', null, 'Rewards'));
    main.appendChild(el('p', 'ad-hint', 'Kids spend points on these. Each needs a grown-up’s OK. “× a week” limits how often each kid can have one. Streak bonuses are in ✨ Wall features.'));
    var rows = [];
    (cfg.rewards || []).forEach(function (r) { add(r); });
    var list = el('div');
    rows.forEach(function (r) { list.appendChild(r.el); });
    main.appendChild(list);
    function add(r) {
      var item = { id: r.id || D.id(), icon: text(r.icon, '🍨'), name: text(r.name, 'Ice cream'), cost: num(r.cost, 0), screen: num(r.screen || '', 0), week: num(r.perWeek || '', 0) };
      item.icon.className = 'ad-small'; item.screen.className = 'ad-small ad-pts'; item.screen.placeholder = '0';
      item.week.className = 'ad-small ad-pts'; item.week.placeholder = '∞'; item.week.title = 'How many times a week each kid can have it (empty = no limit)';
      item.screen.title = 'Extra screen-time minutes this gives today (0 = none)';
      item.el = row(item.icon, item.name, item.cost, el('span', 'ad-ptslabel', '📱 +min'), item.screen, el('span', 'ad-ptslabel', '× a week'), item.week, btn('✕', 'ghost small', function () { item.el.remove(); rows.splice(rows.indexOf(item), 1); }));
      rows.push(item);
      return item;
    }
    main.appendChild(row(
      btn('+ Add a reward', 'ghost small', function () { list.appendChild(add({ cost: 10 }).el); }),
      btn('Save rewards', '', function () {
        S.save('changed the rewards', function (c) {
          c.rewards = rows.filter(function (i) { return i.name.value.trim(); }).map(function (i) {
            return { id: i.id, icon: PH.util.icon(i.icon.value, ''), name: i.name.value.trim(), cost: Math.max(0, +i.cost.value || 0), screen: +i.screen.value > 0 ? +i.screen.value : undefined,
              perWeek: +i.week.value > 0 ? Math.round(+i.week.value) : undefined };
          });
        });
      })
    ));
  };

  // ── log ──────────────────────────────────────────────────────────────────
  A.tabs.log = function (main, S) {
    var log = S.ctx.store.activity.log || [];
    main.appendChild(el('h2', null, 'What happened'));
    if (!log.length) main.appendChild(el('p', 'ph-muted', 'Nothing yet. Every change and every ticked task shows up here.'));
    var last = null;
    log.slice(0, 300).forEach(function (e) {
      var d = new Date(e.at), key = d.toDateString();
      if (key !== last) { main.appendChild(el('div', 'ph-part', U.dayLabel(d))); last = key; }
      main.appendChild(row(el('small', 'ad-time', U.time(d)), el('b', 'ad-who', e.who), el('span', 'ad-grow', e.what)));
    });
  };

  // ── pages and modules ────────────────────────────────────────────────────
  // ── sidebar menu: which pages each person sees in the side drawer (config.menu {memberId: [pageIds]}) ──
  A.tabs.menu = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config;
    var pages = JSON.parse(JSON.stringify(cfg.pages || PH.defaultPages()));
    pages.forEach(function (p) { if (!p.id) p.id = D.id(); });
    var people = F.members(ctx), menu = JSON.parse(JSON.stringify(cfg.menu || {}));
    main.appendChild(el('h2', null, '🧭 Sidebar menu'));
    main.appendChild(el('p', 'ad-hint', 'Tick the pages each person sees in the side menu. Kids then only see what is meant for them. The 🔑 Grown-ups button always stays for parents.'));
    if (!people.length) { main.appendChild(el('p', 'ad-hint', 'Add people first (👪 People).')); return; }
    function whoAllows(p, m) {
      if (!p.who || !p.who.length || D.canManage(m)) return true;
      return p.who.indexOf(m.role) >= 0 || p.who.indexOf(m.id) >= 0;
    }
    function sees(p, m) { var l = menu[m.id]; return (!l || l.indexOf(p.id) >= 0) && whoAllows(p, m); }
    function set(p, m, on) {
      var l = menu[m.id] || pages.filter(function (q) { return sees(q, m); }).map(function (q) { return q.id; });
      l = l.filter(function (id) { return id !== p.id; });
      if (on) {
        l.push(p.id);
        if (!whoAllows(p, m)) { p.who = (p.who || []).concat([m.id]); }
      }
      menu[m.id] = l;
    }
    var table = el('table', 'ad-menu');
    main.appendChild(el('div', 'ad-menuwrap')).appendChild(table);
    function draw() {
      table.textContent = '';
      var head = el('tr');
      head.appendChild(el('th', null, 'Page'));
      people.forEach(function (m) {
        var th = el('th');
        th.appendChild(el('div', 'ad-menu-face', m.emoji || (m.name || '?').charAt(0)));
        th.appendChild(el('div', 'ad-menu-name', (m.nick || m.name)));
        th.appendChild(el('div', 'ad-menu-role', D.canManage(m) ? 'Parent' : 'Kid'));
        var all = btn('All', 'ghost small', function () { delete menu[m.id]; pages.forEach(function (p) { if (!whoAllows(p, m)) p.who = (p.who || []).concat([m.id]); }); draw(); });
        th.appendChild(all);
        head.appendChild(th);
      });
      table.appendChild(head);
      pages.forEach(function (p) {
        var tr = el('tr');
        tr.appendChild(el('td', 'ad-menu-page', (p.icon || '✦') + ' ' + (p.title || 'Page')));
        people.forEach(function (m) {
          var td = el('td'), c = el('input'); c.type = 'checkbox'; c.checked = sees(p, m);
          c.setAttribute('aria-label', (p.title || 'Page') + ' for ' + m.name);
          c.onchange = function () { set(p, m, c.checked); draw(); };
          td.appendChild(c); tr.appendChild(td);
        });
        table.appendChild(tr);
      });
      var foot = el('tr');
      foot.appendChild(el('td', 'ad-menu-page', 'Pages shown'));
      people.forEach(function (m) {
        var n = pages.filter(function (p) { return sees(p, m); }).length;
        foot.appendChild(el('td', n ? 'ad-menu-n' : 'ad-menu-n none', n ? String(n) : '0 ⚠️'));
      });
      table.appendChild(foot);
    }
    draw();
    main.appendChild(row(btn('Save menus', '', function () {
      var empty = people.filter(function (m) { return !pages.some(function (p) { return sees(p, m); }); });
      if (empty.length) return PH.toast(empty.map(function (m) { return m.name; }).join(', ') + ' would see no pages. Tick at least one.');
      S.save('changed the sidebar menus', function (c) { c.pages = pages; c.menu = menu; });
    })));
  };

  A.tabs.pages = function (main, S) {
    var ctx = S.ctx;
    var pages = JSON.parse(JSON.stringify(ctx.store.config.pages || PH.defaultPages()));
    main.appendChild(el('h2', null, 'Pages'));
    main.appendChild(el('p', 'ad-hint', 'Each page is a layout of boxes. Put as many modules as you like in a box; they stack top to bottom. Easier: tap ✎ Design pages in the side menu to change pages right on the screen.'));
    var wrap = el('div');
    main.appendChild(wrap);
    function draw() {
      wrap.textContent = '';
      pages.forEach(function (p, pi) {
        var card = el('div', 'ad-page');
        var title = text(p.title, 'Page name'); title.oninput = function () { p.title = title.value; };
        var icon = text(p.icon || '', '⭐'); icon.className = 'ad-small'; icon.oninput = function () { p.icon = icon.value; };
        var lay = select(Object.keys(PH.LAYOUTS).map(function (k) { return [k, PH.LAYOUTS[k].label]; }).concat(p.layout ? [] : [['', 'Custom (from config.js)']]), p.layout || '');
        lay.onchange = function () { p.layout = lay.value; delete p.columns; delete p.areas; delete p.rows; draw(); };
        card.appendChild(row(icon, title, lay,
          btn('↑', 'ghost small', function () { if (pi) { pages.splice(pi - 1, 0, pages.splice(pi, 1)[0]); draw(); } }),
          btn('✕', 'ghost small danger', function () { pages.splice(pi, 1); draw(); })));
        card.appendChild(field('Who can see it (nothing ticked = everyone; parents see every page). Per person: 🧭 Sidebar menu', A.whoPicks(ctx, p)));
        var L = PH.layoutOf(p);
        card.appendChild(preview(L));
        (p.modules || []).forEach(function (m, mi) {
          var def = PH.modules[m.type] || {};
          var line = el('div', 'ad-module');
          var head = row(el('b', 'ad-grow', def.label || m.type),
            select(L.names.map(function (n) { return [n, 'in: ' + n]; }), m.area),
            btn('↑', 'ghost small', function () { if (mi) { p.modules.splice(mi - 1, 0, p.modules.splice(mi, 1)[0]); draw(); } }),
            btn('✕', 'ghost small danger', function () { p.modules.splice(mi, 1); draw(); }));
          head.querySelector('select').onchange = function (e) { m.area = e.target.value; };
          line.appendChild(head);
          var opts = el('div', 'ad-opts');
          (def.options || []).forEach(function (o) { opts.appendChild(A.option(ctx, m, o)); });
          var grow = check(m.grow, 'Take the spare height'); grow.input.onchange = function () { m.grow = grow.input.checked; };
          opts.appendChild(grow);
          line.appendChild(opts);
          card.appendChild(line);
        });
        var types = PH.Mods.catalog().map(function (k) { return [k.type, (PH.modules[k.type] && PH.modules[k.type].label) || k.label]; });
        var add = select([['', '+ Add a module…']].concat(types), '');
        add.onchange = function () {
          if (!add.value) return;
          var t = add.value;
          PH.Mods.load(t).then(function () {
            p.modules = p.modules || [];
            p.modules.push({ type: t, area: L.names[L.names.length - 1] });
            draw();
          });
        };
        card.appendChild(add);
        wrap.appendChild(card);
      });
    }
    function preview(L) {
      var g = el('div', 'ad-layout');
      g.style.gridTemplateColumns = L.columns;
      if (L.rows) g.style.gridTemplateRows = L.rows;
      g.style.gridTemplateAreas = L.areas.map(function (a) { return '"' + a + '"'; }).join(' ');
      L.names.forEach(function (n) { var c = el('div', null, n); c.style.gridArea = n; g.appendChild(c); });
      return g;
    }
    draw();
    main.appendChild(row(
      btn('+ Add a page', 'ghost small', function () { pages.push({ id: D.id(), title: 'New page', icon: '✨', layout: 'two', modules: [] }); draw(); }),
      btn('Save pages', '', function () { S.save('changed the pages', function (c) { c.pages = pages; }); }),
      btn('Undo changes', 'ghost', S.redraw)
    ));
  };
  // ── modules: turn modules on and off, add your own (marketplace, link, .zip, or a folder) ──
  A.tabs.modules = function (main, S) {
    var ctx = S.ctx, M = PH.Mods;
    main.appendChild(el('h2', null, 'Modules'));
    main.appendChild(el('p', 'ad-hint', 'Everything on the pages is a module. Turn off the ones your home doesn’t use, and add new ones: from the marketplace, from a link, from a .zip, or by copying a module folder into the modules folder on the server. A module turned off is not loaded on any screen.'));
    var wrap = el('div', 'ad-modules');
    main.appendChild(wrap);
    function setOn(id, on) {
      return S.save((on ? 'turned on' : 'turned off') + ' module ' + id, function (c) {
        c.settings = c.settings || {};
        c.settings.modules = Object.assign({}, c.settings.modules, (function () { var o = {}; o[id] = on; return o; })());
      });
    }
    function card(icon, name, sub, desc, on, actions, id) {
      var c = el('div', 'ad-modcard' + (on ? ' on' : ''));
      c.appendChild(el('span', 'ad-modicon', icon || '📦'));
      var t = el('div', 'ad-grow');
      t.appendChild(el('b', null, name));
      if (sub) t.appendChild(el('small', 'ad-modsub', sub));
      if (desc) t.appendChild(el('p', 'ad-hint', desc));
      c.appendChild(t);
      var r = el('div', 'ad-modacts');
      if (id) {
        var sw = check(on, on ? 'On' : 'Off');
        sw.classList.add('ad-switch');
        sw.input.onchange = function () { setOn(id, sw.input.checked); };
        r.appendChild(sw);
      }
      (actions || []).forEach(function (a) { r.appendChild(a); });
      c.appendChild(r);
      return c;
    }
    function draw() {
      wrap.textContent = '';
      wrap.appendChild(el('p', 'ad-hint', 'Looking for modules…'));
      M.refresh(ctx.server).then(function () {
        wrap.textContent = '';
        var pk = M.packages, ids = Object.keys(pk);
        // packages: the ones that ship with the app, then the family's own
        wrap.appendChild(el('h3', null, '📦 Module packages'));
        if (!ids.length) wrap.appendChild(el('p', 'ad-hint', 'None yet.'));
        ids.forEach(function (id) {
          var p = pk[id];
          var sub = 'v' + p.version + (p.author ? ' · ' + p.author : '') + ' · ' + (p.where === 'builtin' ? 'ships with the app' : 'added by you' + (p.replaces ? ' (replaces the built-in v' + p.replaces + ')' : '')) +
            ' · ' + (p.types || []).map(function (t) { return t.label; }).join(', ');
          var acts = [];
          if (p.homepage) { var a = el('a', 'ph-btn ghost small', 'Website'); a.href = p.homepage; a.target = '_blank'; a.rel = 'noopener'; acts.push(a); }
          if (p.where === 'own') acts.push(btn('Remove', 'ghost small danger', function () {
            PH.ask('Remove ' + p.name + '?', 'Its files are deleted from the server. Pages that use it show “Unknown module” until you take it off them.', [{ label: 'Remove', value: true, cls: 'danger' }]).then(function (ok) {
              if (ok) ctx.server.modules('remove', id).then(function () { PH.toast('Removed'); draw(); }, function (e) { PH.toast(e.message); });
            });
          }));
          wrap.appendChild(card(p.icon, p.name, sub, p.description, M.enabled(id), acts, id));
        });
        // built-in single-file modules
        wrap.appendChild(el('h3', null, '🔧 Built-in modules'));
        var grid = el('div', 'ad-modgrid');
        PH.Mods.catalog(true).filter(function (c) { return !c.pkg; }).forEach(function (c) {
          grid.appendChild(card(c.icon, c.label, null, c.desc, M.enabled(c.type), null, c.type));
        });
        wrap.appendChild(grid);
        add();
      });
    }
    // ── adding modules ──
    function add() {
      var box = el('div', 'ad-modadd');
      box.appendChild(el('h3', null, '🛍 Marketplace'));
      var mUrl = text((ctx.store.config.settings || {}).moduleMarket || '', M.market || 'marketplace link');
      var list = el('div', 'ad-modgrid');
      function browse() {
        list.textContent = '';
        list.appendChild(el('p', 'ad-hint', 'Opening the marketplace…'));
        ctx.server.modules('market', mUrl.value.trim()).then(function (r) {
          list.textContent = '';
          if (!r.modules.length) list.appendChild(el('p', 'ad-hint', 'The marketplace is empty.'));
          r.modules.forEach(function (x) {
            var have = M.packages[x.id];
            var label = !have ? 'Install' : have.where === 'own' && have.version !== x.version ? 'Update to v' + x.version : have.where === 'builtin' && have.version !== x.version ? 'Get v' + x.version : 'Installed ✓';
            var b = btn(label, 'small' + (have && label === 'Installed ✓' ? ' ghost' : ''), function () { install(x.url, b); });
            if (label === 'Installed ✓') b.disabled = true;
            list.appendChild(card(x.icon, x.name, 'v' + x.version + (x.author ? ' · ' + x.author : ''), x.description, false, [b]));
          });
        }, function (e) { list.textContent = ''; list.appendChild(el('p', 'ad-banner', 'Could not open the marketplace: ' + e.message)); });
      }
      box.appendChild(row(mUrl, btn('Browse', 'small', browse),
        btn('Use this marketplace', 'ghost small', function () { S.save('changed the module marketplace', function (c) { c.settings = c.settings || {}; c.settings.moduleMarket = mUrl.value.trim() || undefined; }); })));
      box.appendChild(el('small', 'ad-hint', 'Empty = the ProfessorHome marketplace. A marketplace is a JSON list anyone can host (docs: Modules → Writing a module package).'));
      box.appendChild(list);

      box.appendChild(el('h3', null, '🔗 From a link'));
      var link = text('', 'https://…/module.json or https://…/my-module.zip');
      var lb = btn('Install', 'small', function () { install(link.value.trim(), lb); });
      box.appendChild(row(link, lb));

      box.appendChild(el('h3', null, '🗜 From a .zip'));
      var up = el('input'); up.type = 'file'; up.accept = '.zip,application/zip';
      up.onchange = function () {
        if (!up.files[0]) return;
        warn().then(function (ok) {
          if (!ok) return;
          ctx.server.modules('upload', up.files[0]).then(done, function (e) { PH.toast(e.message); });
        });
      };
      box.appendChild(up);

      box.appendChild(el('h3', null, '📁 From a folder'));
      var f = el('p', 'ad-hint');
      f.appendChild(document.createTextNode('Copy the module’s folder (the one with module.json in it) into '));
      f.appendChild(el('code', null, M.folder || 'data/modules'));
      f.appendChild(document.createTextNode(' on the server (on a Synology: the data folder you gave the container, then modules/). Then tap Look again and turn it on.'));
      box.appendChild(f);
      box.appendChild(btn('Look again', 'ghost small', draw));
      wrap.appendChild(box);
    }
    function warn() {
      return PH.ask('Add a module?', 'A module runs its own code on every screen and can see the family’s data. Only add modules from people you trust.', [{ label: 'I trust it, add it', value: true }]);
    }
    function install(url, b) {
      if (!url) return PH.toast('Paste a link first');
      warn().then(function (ok) {
        if (!ok) return;
        if (b) { b.disabled = true; b.textContent = 'Installing…'; }
        ctx.server.modules('install', url).then(done, function (e) { PH.toast(e.message); if (b) { b.disabled = false; b.textContent = 'Try again'; } });
      });
    }
    function done(r) {
      var m = r.module;
      PH.toast('Installed ' + (m ? m.name : 'the module'));
      // a newer copy of a module this screen already loaded: the screens load it fresh
      if (m) setOn(m.id, true); else draw();
    }
    draw();
  };

  // ── floors ───────────────────────────────────────────────────────────────
  A.tabs.floors = function (main, S) {
    var ctx = S.ctx;
    var floors = JSON.parse(JSON.stringify(PH.mapFloors(ctx.store.config)));
    main.appendChild(el('h2', null, 'Floors'));
    main.appendChild(el('p', 'ad-hint', 'With two or more floors, the map shows tabs to switch, and dots where someone is moving.'));
    floors.forEach(function (f, fi) {
      var b = el('button', 'ad-item');
      b.appendChild(el('span', 'ad-icon', f.builtin ? '📜' : '🗺'));
      var t = el('span', 'ad-grow'); t.appendChild(el('b', null, f.name));
      t.appendChild(el('div', 'ad-hint', f.builtin ? 'Hand-drawn parchment art · ' + Object.keys((PH.MAP_ART[f.builtin] || PH.MAP_ART['first-floor']).geometry).length + ' rooms' : (f.rooms || []).length + ' rooms'));
      t.appendChild(el('div', 'ad-hint', '🎨 ' + (f.themes && f.themes.length ? f.themes.map(function (k) { return themeName(k); }).join(', ') : 'Every theme')));
      b.appendChild(t);
      b.onclick = function () { edit(fi); };
      main.appendChild(b);
    });
    var adds = row(btn('+ Add a floor', 'small', function () {
      floors.push({ id: D.id(), name: 'New floor', image: '', rooms: [] }); edit(floors.length - 1);
    }));
    Object.keys(PH.MAP_ART).forEach(function (b) {
      if (floors.some(function (f) { return f.builtin === b; })) return;
      adds.appendChild(btn('+ Bring back the ' + PH.MAP_ART[b].name, 'ghost small', function () {
        floors.push(PH.builtinFloor(null, b)); saveAll('added the ' + PH.MAP_ART[b].name);
      }));
    });
    main.appendChild(adds);
    main.appendChild(themeSection());
    main.appendChild(nightSection(((ctx.store.config.settings || {}).mapNight) || {}, false));

    function themeName(k) { var t = (PH.App.THEMES || []).filter(function (x) { return x[0] === k; })[0]; return t ? t[1].split(' (')[0] : k; }
    // each theme has its own set of floors: tick the floors it shows (a floor ticked nowhere shows in every theme)
    function themeSection() {
      var d = el('div', 'ad-card');
      d.appendChild(el('h3', null, '🎨 Floors for each theme'));
      d.appendChild(el('p', 'ad-hint', 'Tick the floors each theme shows, in the order of the list above. A floor not ticked in any theme shows in all of them. Pictures per theme and floor: open the floor → 🖼 Pictures for each theme.'));
      var pickers = (PH.App.THEMES || [['marauder', 'Marauder'], ['bluey', 'Bluey']]).map(function (t) {
        var on = floors.filter(function (f) { return f.themes && f.themes.indexOf(t[0]) >= 0; }).map(function (f) { return f.id; });
        var pk = picks(floors.map(function (f) { return [f.id, f.name]; }), on);
        d.appendChild(field(themeName(t[0]), pk));
        return [t[0], pk];
      });
      d.appendChild(row(btn('Save floors for each theme', 'small', function () {
        floors.forEach(function (f) {
          var th = pickers.filter(function (p) { return p[1].value().indexOf(f.id) >= 0; }).map(function (p) { return p[0]; });
          if (th.length) f.themes = th; else delete f.themes;
        });
        saveAll('chose the floors for each theme');
      })));
      return d;
    }

    // when the night picture shows: the sun (Home Assistant's sun.sun), any entity, or always day / night
    function nightSection(v, perFloor) {
      v = Object.assign({}, v);
      var d = el(perFloor ? 'details' : 'div', perFloor ? 'ad-details' : 'ad-card');
      if (perFloor) d.appendChild(el('summary', null, '🌗 Day and night for this floor' + (v.mode ? '' : ' (same as the house)')));
      else { d.appendChild(el('h3', null, '🌗 Day and night')); d.appendChild(el('p', 'ad-hint', 'Every floor shows its night picture (and stars, the owl, the moon) when this says it is night. Each floor can have its own rule too (open the floor).')); }
      var modes = [['', perFloor ? 'Same as the house' : 'The sun (Home Assistant’s sun.sun)'], ['entity', 'A sensor or switch of mine'], ['day', 'Always the day picture'], ['night', 'Always the night picture']];
      if (perFloor) modes.splice(1, 0, ['sun', 'The sun (sun.sun)']);
      var mode = select(modes, v.mode || '');
      var ent = entitySelect(ctx, ['binary_sensor', 'input_boolean', 'switch', 'light', 'sensor', 'input_select', 'sun', 'select', 'schedule', 'person', 'media_player'], v.entity || '');
      var st = text(v.state || '', 'empty = on (or true, home, open, night)');
      var inv = check(v.invert, 'The other way round (night while it is NOT like that)');
      var more = el('div');
      more.appendChild(field('Night when this entity…', ent));
      more.appendChild(field('…has this state', st, 'For example: on, Night, sleeping, below_horizon. Night picture while it matches.'));
      more.appendChild(inv);
      function show() { more.style.display = mode.value === 'entity' ? '' : 'none'; }
      mode.onchange = show; show();
      d.appendChild(field('Use the night picture when', mode));
      d.appendChild(more);
      function value() {
        if (!mode.value) return undefined;
        var o = { mode: mode.value };
        if (mode.value === 'entity') { o.entity = ent.value.trim() || undefined; o.state = st.value.trim() || undefined; if (inv.input.checked) o.invert = true; }
        return o;
      }
      if (perFloor) d.value = value;
      else d.appendChild(row(btn('Save day and night', 'small', function () {
        S.save('changed when the map turns to night', function (c) { c.settings = c.settings || {}; c.settings.mapNight = value(); });
      })));
      return d;
    }

    // the pictures a floor uses in each theme: pick from the ones that ship with the app, or upload your own
    function picturesSection(f) {
      var d = el('details', 'ad-details');
      d.appendChild(el('summary', null, '🖼 Pictures for each theme (day and night)'));
      d.appendChild(el('p', 'ad-hint', 'Choose which picture this floor shows in each theme, by day and by night. “Standard” is the one the floor comes with. Rooms, lights and sensors stay where they are, so pick a picture of the same floor.'));
      var art = JSON.parse(JSON.stringify(f.art || {}));
      var pics = (PH.MAP_PICTURES || []).slice();
      (PH.App.THEMES || [['marauder', 'Marauder'], ['bluey', 'Bluey']]).forEach(function (t) {
        var cur = art[t[0]] = art[t[0]] || {};
        var line = el('div', 'ad-row');
        line.appendChild(el('b', 'ad-label', t[1].split(' (')[0]));
        [['day', '☀️ Day'], ['night', '🌙 Night']].forEach(function (k) {
          var opts = [['', 'Standard']].concat(pics);
          if (cur[k[0]] && !pics.some(function (p) { return p[0] === cur[k[0]]; })) opts.push([cur[k[0]], 'My picture: ' + decodeURIComponent(cur[k[0]].split('/').pop())]);
          var s2 = select(opts, cur[k[0]] || '');
          s2.onchange = function () { cur[k[0]] = s2.value || undefined; };
          var up = el('input'); up.type = 'file'; up.accept = 'image/*'; up.title = 'Upload a picture';
          up.onchange = function () {
            if (!up.files[0]) return;
            PH.toast('Uploading…');
            A.upload(ctx, up.files[0]).then(function (r) {
              cur[k[0]] = r.url;
              var o = el('option', null, 'My picture: ' + up.files[0].name); o.value = r.url; s2.appendChild(o); s2.value = r.url;
              PH.toast('Picture ready');
            }, function (e) { PH.toast('Upload failed: ' + e.message); });
          };
          line.appendChild(field(k[1], row(s2, up)));
        });
        d.appendChild(line);
      });
      var nr = nightSection(f.nightWhen || {}, true);
      main.appendChild(d);
      main.appendChild(nr);
      collectors.push(function () {
        Object.keys(art).forEach(function (t) { if (!art[t].day && !art[t].night) delete art[t]; else { if (!art[t].day) delete art[t].day; if (!art[t].night) delete art[t].night; } });
        if (Object.keys(art).length) f.art = art; else delete f.art;
        var w = nr.value(); if (w) f.nightWhen = w; else delete f.nightWhen;
      });
    }

    function saveAll(what) { return S.save(what, function (c) { c.floors = floors; c.floorsV = 2; }); }

    function edit(fi) {
      var f = floors[fi];
      main.textContent = '';
      main.appendChild(el('h2', null, f.name));
      var name = text(f.name);
      main.appendChild(row(field('Name', name),
        btn('↑ Move up', 'ghost small', function () { if (fi) { floors.splice(fi - 1, 0, floors.splice(fi, 1)[0]); saveAll('moved floor ' + f.name); } })));
      if (f.builtin) builtinRooms(f);
      else customFloor(f);
      picturesSection(f);
      extrasSection(f);
      main.appendChild(row(
        btn('Save floor', '', function () { f.name = name.value.trim() || f.name; collect(); saveAll('changed floor ' + f.name); }),
        btn('Back', 'ghost', S.redraw),
        floors.length > 1 ? btn('Delete floor', 'ghost danger', function () { floors.splice(fi, 1); saveAll('deleted floor ' + f.name); }) : null
      ));
    }

    // things added on the map itself (✎ on the map → ＋ Add): change their entity or take them off here too
    function extrasSection(f) {
      var K = PH.MAP_XKINDS || {};
      var d = el('details', 'ad-details');
      d.appendChild(el('summary', null, '📍 Added on the map (' + (f.extras || []).length + ')'));
      d.appendChild(el('p', 'ad-hint', 'Add more, and drag anything to its place, with ✎ on the map itself (beside the floor buttons).'));
      var lines = [];
      (f.extras || []).forEach(function (x) {
        var k = K[x.kind] || K.sensor || { label: x.kind, domains: ['sensor'] };
        var s = entitySelect(ctx, k.domains, x.entity), nm = text(x.name || '', 'Name (empty = from Home Assistant)');
        var line = row(el('span', 'ad-label', k.label), s, nm);
        line.appendChild(btn('✕', 'ghost small', function () { line.remove(); lines = lines.filter(function (q) { return q.x !== x; }); }));
        lines.push({ x: x, s: s, nm: nm });
        d.appendChild(line);
      });
      main.appendChild(d);
      collectors.push(function () {
        f.extras = lines.map(function (q) { return Object.assign({}, q.x, { entity: q.s.value.trim() || undefined, name: q.nm.value.trim() || undefined }); });
      });
    }

    var collectors = [];
    function collect() { collectors.forEach(function (c) { c(); }); }

    function roomFields(r, g) {
      var ic = r.icons || {};
      var lights = lightList(ctx, r.lights, ic.lights, g && g.lampIcons);
      var motion = entitySelect(ctx, ['binary_sensor'], r.motion);
      var mIcon = iconChoice('motion', ic.motion);
      var temp = entitySelect(ctx, ['sensor'], r.temperature);
      var hum = entitySelect(ctx, ['sensor'], r.humidity);
      var smoke = entitySelect(ctx, ['binary_sensor'], r.smoke);
      var sIcon = iconChoice('smoke', ic.smoke);
      var box = el('div', 'ad-room');
      box.appendChild(field('Lights (tap one on the map to toggle) · pick each light’s map icon', lights));
      box.appendChild(row(field('Motion', row(motion, mIcon)), field('Smoke', row(smoke, sIcon))));
      box.appendChild(row(field('Temperature', temp), field('Humidity', hum)));
      collectors.push(function () {
        var l = lights.value();
        r.lights = l.lights; r.motion = motion.value || undefined; r.temperature = temp.value || undefined;
        r.humidity = hum.value || undefined; r.smoke = smoke.value || undefined;
        r.icons = { lights: l.icons, motion: mIcon.value, smoke: sIcon.value };
      });
      return box;
    }

    function builtinRooms(f) {
      collectors = [];
      var art = PH.MAP_ART[f.builtin] || PH.MAP_ART['first-floor'];
      f.rooms = f.rooms || {};
      main.appendChild(el('p', 'ad-hint', 'Anything named replace_me_… is a placeholder: pick the real entity once it is in Home Assistant.'));
      Object.keys(art.geometry).forEach(function (k) {
        f.rooms[k] = f.rooms[k] || JSON.parse(JSON.stringify(art.rooms[k] || {}));   // start from the built-in entities
        var d = el('details', 'ad-details');
        d.appendChild(el('summary', null, art.names[k] || k));
        d.appendChild(roomFields(f.rooms[k], art.geometry[k]));
        main.appendChild(d);
      });
      function things(title, hint, table, defaults, key, domains) {
        if (!table) return;
        f[key] = Object.assign({}, defaults, f[key]);
        var d = el('details', 'ad-details');
        d.appendChild(el('summary', null, title));
        d.appendChild(el('p', 'ad-hint', hint));
        Object.keys(table).forEach(function (k) {
          var s = entitySelect(ctx, domains(table[k]), f[key][k]);
          d.appendChild(field(table[k].name, s));
          collectors.push(function () { f[key][k] = s.value || ''; });
        });
        main.appendChild(d);
      }
      things('🚪 Doors', 'Door sensors: the door is drawn open while its sensor is on.', art.doors, art.doorSensors, 'doors',
        function () { return ['binary_sensor']; });
      things('🪟 Shutters', 'Sunlight comes in through a window when the sun faces it and its shutter is open. No shutter chosen: the window counts as open.', art.windows, art.shutters, 'shutters',
        function () { return ['cover']; });
      if (art.power) things('⚡ Washer & dryer power', 'Switches that turn them on and off: tap the washer or dryer on the map.',
        Object.keys(art.power).reduce(function (o, k) { o[k] = { name: (art.devices[k] ? art.devices[k].name : k) + ' power switch' }; return o; }, {}),
        art.power, 'power', function () { return ['switch', 'input_boolean']; });
      things('🔌 Appliances', 'They glow, shake or wander about the house while they are working.', art.devices, art.deviceEntities, 'devices',
        function (d) { return { tv: ['media_player', 'switch', 'binary_sensor'], vacuum: ['vacuum'], heater: ['climate', 'switch', 'binary_sensor', 'water_heater'] }[d.kind] || ['binary_sensor', 'sensor', 'switch']; });
      if (art.devices && art.devices.vacuum) {
        f.icons = f.icons || {};
        var vIcon = iconChoice('vacuum', f.icons.vacuum);
        var vd = el('details', 'ad-details');
        vd.appendChild(el('summary', null, '🎨 Robot vacuum icon'));
        vd.appendChild(field('How the robot looks on the map', vIcon));
        main.appendChild(vd);
        collectors.push(function () { f.icons.vacuum = vIcon.value; });
      }
      if (art.devices && art.devices.vacuum) { vacuumCalibration(f, art); dockParts(f, art); }
    }

    // the dock station's sensors: found by the robot's name, or picked here
    function dockParts(f, art) {
      var vac = (f.devices && f.devices.vacuum) || (art.deviceEntities || {}).vacuum;
      var found = PH.roborock ? PH.roborock.parts(ctx, vac, null) : {};
      var d = el('details', 'ad-details');
      d.appendChild(el('summary', null, '🏠 Dock station and robot sensors'));
      d.appendChild(el('p', 'ad-hint', 'The map draws the dock next to the robot, with its clean and dirty water tanks, mop drying and errors, and a tap shows everything. ' +
        'With the Roborock integration the sensors are found by the robot’s name (' + (vac || 'no robot picked') + '); pick one here only if it isn’t found.'));
      var picks = {}, list = el('div', 'ad-dockgrid');
      (PH.DOCK_PARTS || []).forEach(function (p) {
        var s = entitySelect(ctx, [p[1]], (f.dock || {})[p[0]] || '');
        if (s.placeholder !== undefined) s.placeholder = found[p[0]] ? 'Found: ' + found[p[0]] : 'Not found';
        var inp = s.querySelector ? (s.querySelector('input') || s) : s;
        if (inp && 'placeholder' in inp) inp.placeholder = found[p[0]] ? 'Found: ' + found[p[0]] : 'Not found';
        picks[p[0]] = s;
        list.appendChild(field(p[3], s));
      });
      d.appendChild(list);
      main.appendChild(d);
      collectors.push(function () {
        var o = {};
        Object.keys(picks).forEach(function (k) { var v = (picks[k].value || '').trim(); if (v) o[k] = v; });
        f.dock = Object.keys(o).length ? o : undefined;
      });
    }

    // the robot's live position: its own x/y (from Home Assistant) matched to spots on the floor picture
    function vacuumCalibration(f, art) {
      var c = f.vacuum = Object.assign({ points: [] }, f.vacuum);
      var d = el('details', 'ad-details');
      d.appendChild(el('summary', null, '🤖 Robot vacuum: live position'));
      d.appendChild(el('p', 'ad-hint', 'With the Roborock integration the map asks Home Assistant where the robot is (roborock.get_vacuum_current_position) every few seconds while it cleans, and draws it there. ' +
        'To line its coordinates up with this picture: park the robot somewhere easy to spot, press “📍 Robot is here”, then “🗺 Pick on map” and tap the same spot. ' +
        'Do this in 3 places far apart (say two corners and the dock). Two points work too when the robot’s map is not turned. ' +
        'Not a Roborock? Pick a map-extractor camera that has a vacuum_position attribute below. Without points the robot just wanders its drawn path.'));
      var src = entitySelect(ctx, ['vacuum', 'camera', 'image', 'sensor'], c.source);
      var every = num(c.every || 3, 1);
      d.appendChild(row(field('Position from (empty = the robot vacuum above)', src), field('Ask every (seconds)', every)));
      var rows = [];
      for (var i = 0; i < 3; i++) (function (i) {
        var q = c.points[i] || {};
        var rx = num(q.rx), ry = num(q.ry), mx = num(q.x), my = num(q.y);
        var here = btn('📍 Robot is here', 'ghost small', function () {
          var vac = (f.devices && f.devices.vacuum) || (art.deviceEntities || {}).vacuum;
          PH.toast('Asking where the robot is…');
          PH.vacuumPosition(ctx, vac, src.value || '').then(function (p) {
            rx.value = Math.round(p.x); ry.value = Math.round(p.y); PH.toast('Robot at ' + rx.value + ', ' + ry.value);
          }, function (e) { PH.toast('Could not get the position: ' + e.message); });
        });
        var pickBtn = btn('🗺 Pick on map', 'ghost small', function () {
          pickOnMap(art, mx.value !== '' ? [+mx.value, +my.value] : null).then(function (p) { if (p) { mx.value = p[0]; my.value = p[1]; } });
        });
        var r = el('div', 'ad-vacpt');
        r.appendChild(field('Point ' + (i + 1) + ': robot x', rx)); r.appendChild(field('robot y', ry)); r.appendChild(here);
        r.appendChild(field('map x (px)', mx)); r.appendChild(field('map y (px)', my)); r.appendChild(pickBtn);
        d.appendChild(r);
        rows.push([rx, ry, mx, my]);
      })(i);
      var check = el('p', 'ad-hint');
      d.appendChild(row(btn('Test: where is it now?', 'ghost small', function () {
        var pts = readPts(), xf = PH.mapVacuumTransform(pts);
        if (!xf) { check.textContent = 'Fill in at least 2 points (3 is better).'; return; }
        var vac = (f.devices && f.devices.vacuum) || (art.deviceEntities || {}).vacuum;
        PH.vacuumPosition(ctx, vac, src.value || '').then(function (p) {
          var m = xf(p.x, p.y);
          check.textContent = 'The robot is at ' + Math.round(p.x) + ', ' + Math.round(p.y) + ' → map ' + Math.round(m[0]) + ', ' + Math.round(m[1]) + ' px.';
          pickOnMap(art, [Math.round(m[0]), Math.round(m[1])], true);
        }, function (e) { check.textContent = 'Could not get the position: ' + e.message; });
      })));
      d.appendChild(check);
      function readPts() {
        return rows.map(function (r) {
          var v = r.map(function (i) { return i.value === '' ? NaN : +i.value; });
          return { rx: v[0], ry: v[1], x: v[2], y: v[3] };
        }).filter(function (q) { return [q.rx, q.ry, q.x, q.y].every(isFinite); });
      }
      collectors.push(function () {
        f.vacuum = { source: src.value || undefined, every: Math.max(1, +every.value || 3), points: readPts() };
      });
      main.appendChild(d);
    }
    // show the floor picture; a tap gives the pixel spot (look=true: just show where the pin is)
    function pickOnMap(art, at, look) {
      return new Promise(function (resolve) {
        var back = el('div', 'ph-modal-back'), box = el('div', 'ph-modal parchment');
        box.style.maxWidth = '90vw';
        box.appendChild(el('h2', null, look ? 'The robot is here' : 'Tap the robot’s spot'));
        var wrap = el('div', 'ad-pickmap'), pic = el('img'), pin = el('i', 'pin');
        pic.src = 'map/' + art.base; pic.draggable = false;
        wrap.appendChild(pic); wrap.appendChild(pin);
        function put(p) { pin.style.display = p ? '' : 'none'; if (p) { pin.style.left = p[0] / art.w * 100 + '%'; pin.style.top = p[1] / art.h * 100 + '%'; } }
        put(at);
        var chosen = at;
        if (!look) wrap.onclick = function (e) {
          var b = pic.getBoundingClientRect();
          chosen = [Math.round((e.clientX - b.left) / b.width * art.w), Math.round((e.clientY - b.top) / b.height * art.h)];
          put(chosen);
        };
        box.appendChild(wrap);
        var r = el('div', 'ph-modal-buttons');
        r.style.marginTop = '12px';
        function done(v) { back.remove(); resolve(v); }
        if (!look) r.appendChild(btn('Use this spot', '', function () { done(chosen); }));
        r.appendChild(btn(look ? 'Close' : 'Cancel', 'ghost', function () { done(null); }));
        box.appendChild(r);
        back.appendChild(box);
        document.body.appendChild(back);
      });
    }

    function customFloor(f) {
      collectors = [];
      var url = text(f.image, '/local/floors/ground.png or upload');
      var night = text(f.night, 'optional night picture');
      var up = el('input'); up.type = 'file'; up.accept = 'image/*';
      up.onchange = function () {
        if (!up.files[0]) return;
        PH.toast('Uploading…');
        A.upload(ctx, up.files[0]).then(function (r) { f.image = url.value = r.url; f.width = r.width; f.height = r.height; canvas(); PH.toast('Picture ready'); },
          function (e) { PH.toast('Upload failed: ' + e.message); });
      };
      url.onchange = function () { f.image = url.value.trim(); f.width = f.height = undefined; canvas(); };
      night.onchange = function () { f.night = night.value.trim() || undefined; };
      main.appendChild(field('Floor plan picture', row(url, up), 'A plain top-down plan works best. Uploads are kept by Home Assistant.'));
      main.appendChild(field('Night picture', night));
      main.appendChild(el('p', 'ad-hint', 'Drag on the plan to draw a room. Tap a room to change it.'));
      var stage = el('div', 'ad-floor');
      main.appendChild(stage);
      var detail = el('div');
      main.appendChild(detail);
      var sel = null, redraw = null;
      function canvas() {
        stage.textContent = '';
        if (!f.image) { stage.appendChild(el('p', 'ph-muted', 'Add a picture first.')); return; }
        var pic = el('img'); pic.src = f.image; pic.draggable = false;
        pic.onload = function () { if (!f.width) { f.width = pic.naturalWidth; f.height = pic.naturalHeight; } };
        stage.appendChild(pic);
        (f.rooms || []).forEach(function (r) {
          var z = el('div', 'ad-zone' + (r === sel ? ' on' : ''), r.name);
          z.style.left = r.rect[0] + '%'; z.style.top = r.rect[1] + '%'; z.style.width = r.rect[2] + '%'; z.style.height = r.rect[3] + '%';
          z.onpointerdown = function (e) { e.stopPropagation(); };
          z.onclick = function (e) { e.stopPropagation(); pickRoom(r); };
          stage.appendChild(z);
        });
      }
      redraw = canvas;
      var start = null, ghost = null;
      function pct(e) { var b = stage.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100]; }
      stage.onpointerdown = function (e) {
        if (!f.image) return;
        start = pct(e);
        ghost = el('div', 'ad-zone ghost'); stage.appendChild(ghost);
        stage.setPointerCapture(e.pointerId);
      };
      stage.onpointermove = function (e) {
        if (!start) return;
        var p = pct(e);
        var x = Math.min(p[0], start[0]), y = Math.min(p[1], start[1]);
        ghost.style.left = x + '%'; ghost.style.top = y + '%';
        ghost.style.width = Math.abs(p[0] - start[0]) + '%'; ghost.style.height = Math.abs(p[1] - start[1]) + '%';
      };
      stage.onpointerup = function (e) {
        if (!start) return;
        var p = pct(e), s0 = start; start = null;
        var clamp = function (v) { return Math.max(0, Math.min(100, v)); };
        var x = clamp(Math.min(p[0], s0[0])), y = clamp(Math.min(p[1], s0[1]));
        var w = Math.min(100 - x, Math.abs(p[0] - s0[0])), h = Math.min(100 - y, Math.abs(p[1] - s0[1]));
        if (w < 3 || h < 3) { canvas(); return; }
        var rect = [+x.toFixed(2), +y.toFixed(2), +w.toFixed(2), +h.toFixed(2)];
        if (sel && sel._redraw) { sel.rect = rect; delete sel._redraw; canvas(); pickRoom(sel); return; }
        var r = { id: D.id(), name: 'Room ' + ((f.rooms || []).length + 1), rect: rect, lights: [] };
        f.rooms = f.rooms || []; f.rooms.push(r);
        pickRoom(r);
      };
      function pickRoom(r) {
        collect(); collectors = [];
        sel = r;
        canvas();
        detail.textContent = '';
        var nm = text(r.name);
        collectors.push(function () { r.name = nm.value.trim() || r.name; });
        detail.appendChild(row(field('Room name', nm),
          btn('Redraw', 'ghost small', function () { r._redraw = true; PH.toast('Drag the new outline on the plan'); }),
          btn('Remove room', 'ghost small danger', function () { f.rooms.splice(f.rooms.indexOf(r), 1); sel = null; detail.textContent = ''; canvas(); })));
        detail.appendChild(roomFields(r));
      }
      canvas();
    }
  };

  // upload a picture to HA's image store (image_upload, part of default HA) and return its URL
  A.upload = function (ctx, file, opt) {
    return shrink(file, opt).then(function (blob) {
      if (PH.App.mock) return { url: blob.dataUrl, width: blob.w, height: blob.h };          // demo mode
      return ctx.server.api('POST', '/api/uploads?name=' + encodeURIComponent(file.name), undefined, { blob: blob.blob, type: 'image/jpeg' })
        .then(function (r) { return { url: r.url, width: blob.w, height: blob.h }; });
    });
  };
  // big phone photos are shrunk to 2400px so the frame stays quick
  // opt.square: cut the middle square out (for faces); opt.max: the longest side
  function shrink(file, opt) {
    opt = opt || {};
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (opt.square) { var side = Math.min(sw, sh); sx = (sw - side) / 2; sy = (sh - side) / 2; sw = sh = side; }
        var k = Math.min(1, (opt.max || 2400) / Math.max(sw, sh));
        var c = document.createElement('canvas');
        c.width = Math.round(sw * k); c.height = Math.round(sh * k);
        c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        var dataUrl = c.toDataURL('image/jpeg', 0.85);
        c.toBlob(function (b) { resolve({ blob: b, dataUrl: dataUrl, w: c.width, h: c.height }); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { reject(new Error('not a picture')); };
      img.src = URL.createObjectURL(file);
    });
  }

  // ── settings ─────────────────────────────────────────────────────────────
  A.tabs.settings = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config, st = Object.assign({}, cfg.settings);
    main.appendChild(el('h2', null, 'Settings'));
    var idle = num(st.idleReturnSeconds, 0);
    var kidPins = check(st.kidPins, 'Kids use their PIN to open their list');
    var shop = select(listChoices(ctx), st.shoppingList || 'shopping');
    var famCal = select(calChoices(ctx, true), st.familyCalendar || 'local');
    var theme = select(PH.App.THEMES, st.theme === 'bluey' ? 'bluey' : 'marauder');
    theme.onchange = function () { document.documentElement.dataset.theme = theme.value; };
    main.appendChild(field('Theme', theme, 'Changes straight away here; Save settings to use it on every screen.'));
    main.appendChild(field('Back to the first page after (seconds, 0 = never)', idle));
    var grown = F.members(ctx).filter(function (m) { return m.role !== 'kid'; });
    var home = select([['', 'Nobody (only pages for everyone)']].concat(grown.map(function (m) { return [m.id, m.name]; })), st.homeProfile || '');
    var kidT = num(st.kidTimeoutMinutes == null ? 10 : st.kidTimeoutMinutes, 0);
    main.appendChild(row(field('The frame rests on', home, 'Who the frame shows when a kid’s time is up.'),
      field('Kids switch back after (minutes untouched, 0 = never)', kidT)));
    var kidLim = num(st.kidLimitMinutes == null ? 15 : st.kidLimitMinutes, 0), kidLock = num(st.kidLockHours == null ? 2 : st.kidLockHours, 0);
    main.appendChild(row(field('Kids’ screen time in one go (minutes, 0 = no limit)', kidLim, 'Each kid can have their own in People.'),
      field('Then their profile is locked for (hours)', kidLock, 'On every screen. A parent can unlock it.')));
    var kidDay = num(st.kidDailyMinutes == null ? 60 : st.kidDailyMinutes, 0);
    main.appendChild(field('Kids’ screen time a day, in all (minutes, 0 = no limit)', kidDay, 'Used up: locked until tomorrow.'));
    main.appendChild(kidPins);
    main.appendChild(row(field('Shopping list for “add to the list”', shop), field('New events go in', famCal)));
    main.appendChild(el('p', 'ad-hint', 'The photo screensaver is in ✨ Wall features.'));
    main.appendChild(row(
      btn('Save settings', '', function () {
        S.save('changed settings', function (c) {
          c.settings = Object.assign({}, c.settings, {
            idleReturnSeconds: +idle.value || 0, kidPins: kidPins.input.checked, shoppingList: shop.value || undefined, familyCalendar: famCal.value || undefined,
            theme: theme.value,
            homeProfile: home.value || undefined, kidTimeoutMinutes: kidT.value === '' ? 10 : +kidT.value,
            kidLimitMinutes: kidLim.value === '' ? 15 : +kidLim.value, kidDailyMinutes: kidDay.value === '' ? 60 : +kidDay.value, kidLockHours: kidLock.value === '' ? 2 : +kidLock.value
          });
        });
      })));

    main.appendChild(el('p', 'ad-hint', 'Backups are in 💾 Backup.'));
  };

  // ── lists ────────────────────────────────────────────────────────────────
  A.tabs.lists = function (main, S) {
    var ctx = S.ctx;
    main.appendChild(row(el('h2', 'ad-grow', 'Lists'), btn('+ New list', 'small', function () {
      PH.ask('New list', null, [{ label: 'Groceries', value: 'Groceries' }, { label: 'Packing', value: 'Packing' }, { label: 'Ideas', value: 'Ideas' }, { label: 'Another name…', value: '?' }]).then(function (v) {
        if (!v) return;
        var name = v === '?' ? (prompt('Name of the list') || '').trim() : v;
        if (!name) return;
        ctx.store.edit('lists', function (ls) { ls.lists.push({ id: D.id(), name: name, icon: '📝', items: [] }); }, { who: S.me.name, what: 'made the list “' + name + '”' }).then(S.redraw);
      });
    })));
    main.appendChild(el('p', 'ad-hint', 'Kept on the app server. Put a list on a page from 🗂 Pages → Add a module → To-do / shopping list.'));
    PH.lists.all(ctx).forEach(function (l) {
      var name = text(l.name), icon = text(l.icon || '', '🛒'); icon.className = 'ad-small';
      var open = l.items.filter(function (i) { return !i.done; }).length;
      main.appendChild(row(icon, name, el('span', 'ad-hint', open + ' to do · ' + (l.items.length - open) + ' done'),
        btn('Save', 'small', function () {
          ctx.store.edit('lists', function (ls) { var x = D.list(ls, l.id); if (x) { x.name = name.value.trim() || x.name; x.icon = icon.value.trim(); } }, { who: S.me.name, what: 'renamed a list to “' + name.value.trim() + '”' }).then(function () { PH.toast('Saved'); });
        }),
        btn('Delete', 'ghost small danger', function () {
          PH.ask('Delete “' + l.name + '”?', 'Its items go too.', [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
            if (ok) ctx.store.edit('lists', function (ls) { ls.lists = ls.lists.filter(function (x) { return x.id !== l.id; }); }, { who: S.me.name, what: 'deleted the list “' + l.name + '”' }).then(S.redraw);
          });
        })));
    });
  };

  // ── photos ───────────────────────────────────────────────────────────────
  A.tabs.photos = function (main, S) {
    var ctx = S.ctx;
    main.appendChild(el('h2', null, 'Photos'));
    main.appendChild(el('p', 'ad-hint', 'For the photo album and the slideshow. Open this page on a phone to add photos straight from it.'));
    var up = el('input'); up.type = 'file'; up.accept = 'image/*'; up.multiple = true;
    var bar = el('div', 'ad-hint');
    up.onchange = function () {
      var files = [].slice.call(up.files), done = 0;
      if (!files.length) return;
      bar.textContent = 'Adding ' + files.length + ' photo' + (files.length > 1 ? 's' : '') + '…';
      files.reduce(function (p, f) {
        return p.then(function () {
          return PH.shrinkImage(f, 2400).then(function (b) { return ctx.server.uploadPhoto(b.blob, f.name.replace(/\.\w+$/, '') + '.jpg'); })
            .then(function () { done++; bar.textContent = done + ' of ' + files.length + ' added'; }, function (e) { PH.toast(f.name + ': ' + e.message); });
        });
      }, Promise.resolve()).then(function () {
        ctx.store.log(S.me.name, 'added ' + done + ' photo' + (done === 1 ? '' : 's'));
        up.value = ''; S.redraw();
      });
    };
    main.appendChild(row(field('Add photos', up), bar));
    main.appendChild(el('p', 'ad-hint', 'Photos from Immich: connect it in 🔌 Connections.'));
    var grid = el('div', 'ad-photos');
    main.appendChild(grid);

    ctx.server.photos().then(function (ps) {
      if (!ps.length) grid.appendChild(el('p', 'ad-hint', 'No photos yet.'));
      ps.forEach(function (p) {
        var c = el('div', 'ad-photo');
        var im = el('img'); im.src = p.url; im.loading = 'lazy';
        c.appendChild(im);
        c.appendChild(btn('✕', 'ghost small', function () {
          PH.ask('Delete this photo?', p.name, [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
            if (ok) ctx.server.deletePhoto(p.name).then(function () { ctx.store.log(S.me.name, 'deleted a photo'); c.remove(); });
          });
        }));
        grid.appendChild(c);
      });
    });
  };

  // ── calendars (Google, straight from the app server) ─────────────────────
  A.tabs.calendars = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config;
    var cals = JSON.parse(JSON.stringify(PH.cal.sources(ctx)));
    main.appendChild(el('h2', null, 'Calendars'));
    var list = el('div');
    main.appendChild(list);
    function drawList() {
      list.textContent = '';
      cals.forEach(function (c, i) {
        var name = text(c.name);
        name.oninput = function () { c.name = name.value; };
        var sw = el('div', 'ad-swatches');
        [''].concat(F.COLORS).forEach(function (col) {
          var b = el('button', 'ad-swatch' + ((c.color || '') === col ? ' on' : '')); b.type = 'button';
          b.style.background = col || 'transparent'; if (!col) { b.textContent = 'auto'; b.title = 'The person’s colour, or automatic'; }
          b.onclick = function () { c.color = col || undefined; drawList(); };
          sw.appendChild(b);
        });
        var kind = (c.type === 'local' ? 'On the frame' : c.type === 'outlook' ? 'Outlook' : 'Google') + (c.writable ? '' : ' · view only');
        list.appendChild(row(el('span', 'ad-tag', kind), name, sw,
          c.type === 'local' ? null : btn('Remove', 'ghost small', function () { cals.splice(i, 1); drawList(); })));
      });
    }
    drawList();
    main.appendChild(row(btn('Save calendars', '', function () { S.save('changed the calendars', function (c) { c.calendars = cals; }); })));

    main.appendChild(el('p', 'ad-hint', 'Google Calendar and Outlook are connected in 🔌 Connections; their calendars then show up here to name and colour.'));
  };

  // ── me: change my own PIN; admins also pick the theme ──
  A.tabs.me = function (main, S) {
    var ctx = S.ctx, me = S.me;
    main.appendChild(el('h2', null, '🔐 Your PIN'));
    if (me.setup || !me.id) {
      main.appendChild(el('p', 'ad-hint', 'You opened this with the starting PIN 1234. Add yourself in 👪 People with your own PIN, then sign in as you.'));
    } else {
      var p1 = text('', 'New PIN (4 to 8 digits)'), p2 = text('', 'The same again');
      [p1, p2].forEach(function (t) { t.type = 'password'; t.inputMode = 'numeric'; t.autocomplete = 'off'; });
      main.appendChild(el('p', 'ad-hint', 'Signed in as ' + me.name + '. The PIN opens the Grown-ups’ Room and switches this screen to you.'));
      main.appendChild(row(field('New PIN', p1), field('Repeat it', p2)));
      main.appendChild(row(btn('Change my PIN', '', function () {
        var v = p1.value.trim();
        if (!/^\d{4,8}$/.test(v)) { PH.toast('A PIN is 4 to 8 digits'); return; }
        if (v !== p2.value.trim()) { PH.toast('The two PINs are not the same'); return; }
        S.save('changed their PIN', function (c) {
          (c.members || []).forEach(function (m) { if (m.id === me.id) m.pin = D.hashPin(v); });
        });
      })));
    }
    if (!S.isAdmin) return;
    var st = ctx.store.config.settings || {};
    main.appendChild(el('h2', null, '🎨 Theme'));
    var theme = select(PH.App.THEMES, st.theme === 'bluey' ? 'bluey' : 'marauder');
    theme.onchange = function () { document.documentElement.dataset.theme = theme.value; };
    main.appendChild(field('Look of every screen', theme, 'Changes here straight away; Save to use it everywhere.'));
    main.appendChild(row(btn('Save theme', '', function () {
      S.save('changed the theme', function (c) { c.settings = Object.assign({}, c.settings, { theme: theme.value }); });
    })));

    // parental lock: nobody uses any screen until a grown-up's PIN opens it (core/lock.js)
    var lk = st.appLock || {};
    main.appendChild(el('h2', null, '🔒 Parental lock'));
    main.appendChild(el('p', 'ad-hint', 'A locked screen shows only a lock until a parent types their PIN. Once opened it stays open on that screen. Alerts and the night clock still show. Parents can lock any time with 🔒 in the side menu.'));
    var lkOn = check(!!lk.on, 'Always start locked (a parent’s PIN opens each screen)');
    var lkAfter = text(lk.after ? String(lk.after) : '0', '0'); lkAfter.type = 'number'; lkAfter.min = 0; lkAfter.style.width = '90px';
    var lkEnt = entitySelect(ctx, ['input_boolean', 'switch', 'binary_sensor'], lk.entity || '');
    main.appendChild(lkOn);
    main.appendChild(field('Lock again after', lkAfter, 'Minutes without a touch before an opened screen locks again (with “Always start locked”). 0 = stays open until someone locks it.'));
    main.appendChild(field('Lock from Home Assistant', lkEnt, 'Optional. When this turns ON every screen locks; OFF unlocks them all. An input_boolean (Helpers → Toggle, e.g. input_boolean.professorhome_lock) also follows locks and unlocks made here.'));
    main.appendChild(row(
      btn('Save lock', '', function () {
        var on = lkOn.input.checked, after = Math.max(0, Math.round(+lkAfter.value || 0)), ent = (lkEnt.value || '').trim();
        if (ent && !/^[a-z_]+\.[a-z0-9_]+$/.test(ent)) { PH.toast('That doesn’t look like an entity id'); return; }
        if ((on || ent) && PH.lock) PH.lock.markOpen();     // this screen stays open for the grown-up turning it on
        S.save(on || ent ? 'set up the parental lock' : 'turned off the parental lock', function (c) {
          c.settings = Object.assign({}, c.settings, { appLock: { on: on, after: after, entity: ent || undefined } });
        });
      }),
      btn('🔒 Lock this screen now', 'ghost', function () { if (PH.lock) { A.close(); PH.lock.lockNow(); } })
    ));
  };

  // ── connections: Home Assistant, Immich, Google and Outlook, all in one place ──
  A.tabs.connections = function (main, S) {
    var ctx = S.ctx;
    main.appendChild(el('h2', null, '🔌 Connections'));
    main.appendChild(el('p', 'ad-hint', 'Everything the frame talks to. Keys and tokens are kept on the ProfessorHome server (in its data folder), never in a browser or in the code.'));

    // Home Assistant: the address and one long-lived token, kept on the server for every screen
    main.appendChild(el('h2', null, '🏰 Home Assistant'));
    main.appendChild(el('p', 'ad-hint', 'For the House Map, the spells and home/away on the family board. Everything else works without it.'));
    var hb = el('div', 'ad-box');
    main.appendChild(hb);
    function hassBox() {
      hb.textContent = '';
      hb.appendChild(el('p', 'ad-hint', 'Checking…'));
      ctx.server.hass('status').then(function (st) {
        hb.textContent = '';
        var url = text(st.url || PH.App.hassUrl(), 'http://192.168.68.122:8123');
        var tok = text('', st.shared ? 'Token is saved · paste a new one to change it' : 'Long-lived access token');
        tok.type = 'password'; tok.autocomplete = 'off';
        hb.appendChild(field('Address', url));
        hb.appendChild(field('Long-lived access token', tok, 'In Home Assistant: your profile (bottom left) → Security → Long-lived access tokens → Create token. Copy it here; HA shows it only once.'));
        var line = st.shared ? (st.ok ? '✅ Connected to ' + (st.name || 'Home Assistant') + (st.version ? ' ' + st.version : '') + '. Every screen uses it.' : '⚠ ' + (st.error || 'Home Assistant did not answer'))
          : 'No token saved yet.';
        hb.appendChild(el('p', null, line));
        var now = { connected: 'connected', connecting: 'connecting…', disconnected: 'can’t reach it right now', auth_invalid: 'refused', signed_out: 'not connected', off: 'not set up' }[PH.App.hassStatus] || PH.App.hassStatus;
        hb.appendChild(el('p', 'ad-hint', 'This screen: ' + now + (PH.Auth.load() ? ' (it has its own sign-in, which it uses first)' : '')));
        hb.appendChild(row(
          btn(st.shared ? 'Save and test' : 'Connect', 'small', function () {
            var u = url.value.trim().replace(/\/+$/, '');
            if (!/^https?:\/\/[^/]+$/.test(u)) { PH.toast('Like http://192.168.68.122:8123'); return; }
            PH.toast('Asking Home Assistant…');
            ctx.server.hass('setup', { url: u, token: tok.value.trim() || undefined }).then(function (r) {
              PH.toast('Home Assistant is connected' + (r.version ? ' (' + r.version + ')' : ''));
              ctx.store.log(S.me.name, 'connected Home Assistant');
              S.save('set the Home Assistant address', function (c) { c.settings = Object.assign({}, c.settings, { hass: Object.assign({}, (c.settings || {}).hass, { url: u, shared: true }) }); })
                .then(function () { PH.App._hassKey = null; PH.App.startHass(); hassBox(); });
            }, function (e) { PH.toast(e.message); });
          }),
          st.shared ? btn('Remove the token', 'ghost small danger', function () {
            PH.ask('Remove the Home Assistant token?', 'Screens without their own sign-in stop showing Home Assistant.', [{ label: 'Remove', value: true, cls: 'danger' }]).then(function (ok) {
              if (!ok) return;
              ctx.server.hass('forget').then(function () {
                S.save('removed the Home Assistant token', function (c) { c.settings = Object.assign({}, c.settings, { hass: Object.assign({}, (c.settings || {}).hass, { shared: false }) }); })
                  .then(function () { PH.App._hassKey = null; PH.App.startHass(); hassBox(); });
              });
            });
          }) : null));
        var more = el('details', 'ad-details');
        more.appendChild(el('summary', null, 'Sign in just this screen instead'));
        more.appendChild(el('p', 'ad-hint', 'Optional: this screen signs in with HA’s own login page and keeps that in this browser only.'));
        more.appendChild(row(
          btn('Sign this screen in', 'ghost small', function () { location.href = location.pathname + '?setup' + (PH.App.mock ? '&mock' : ''); }),
          btn('Sign this screen out', 'ghost small', function () { PH.Auth.clear(); PH.App._hassKey = null; PH.App.startHass(); hassBox(); })));
        hb.appendChild(more);
      }, function (e) { hb.textContent = ''; hb.appendChild(el('p', 'ph-error', 'The app server did not answer: ' + e.message)); });
    }
    hassBox();

    // Immich: photos from the family's own photo server
    main.appendChild(el('h2', null, '🖼 Immich photos'));
    // Immich: albums from the family's own photo server
    var ib = el('div', 'ad-box');
    main.appendChild(ib);
    function immich() {
      ib.textContent = '';
      ctx.server.immich('status').then(function (st) {
        var url = text(st.url, 'http://192.168.68.10:2283');
        var key = text('', st.configured ? 'API key is saved · paste to change' : 'API key (Immich → Account settings → API keys)');
        ib.appendChild(row(field('Immich address', url), field('API key', key)));
        ib.appendChild(row(btn(st.configured ? 'Save' : 'Connect', 'small', function () {
          ctx.server.immich('setup', { url: url.value.trim(), apiKey: key.value.trim() || undefined }).then(function () { PH.toast('Immich is connected'); immich(); }, function (e) { PH.toast(e.message); });
        }), st.configured ? btn('Disconnect', 'ghost small', function () { ctx.server.immich('forget').then(immich); }) : null));
        if (!st.configured) return;
        var chosen = (((ctx.store.config.settings || {}).immich) || {}).albums || [];
        ib.appendChild(el('p', null, 'Albums to show:'));
        var pk = el('div', 'ad-picks');
        ib.appendChild(pk);
        ctx.server.immich('albums').then(function (as) {
          var old = pk;
          pk = picks(as.map(function (a) { return [a.id, a.name + ' (' + a.count + ')']; }), chosen);
          ib.replaceChild(pk, old);
          ib.appendChild(row(btn('Save albums', 'small', function () {
            var v = pk.value();
            S.save('chose Immich albums', function (c) { c.settings = Object.assign({}, c.settings, { immich: { albums: v } }); });
          })));
        }, function (e) { ib.appendChild(el('p', 'ph-error', e.message)); });
      });
    }
    immich();

    // Google Calendar and Outlook: sign in, then pick which calendars to show
    var cals = JSON.parse(JSON.stringify(PH.cal.sources(ctx)));
    function drawList() {}
    function saveCals() { return S.save('changed the calendars', function (c) { c.calendars = cals; }); }
    var g = el('div', 'ad-box');
    main.appendChild(el('h2', null, '📅 Google Calendar'));
    main.appendChild(g);
    function google() {
      g.textContent = '';
      g.appendChild(el('p', 'ad-hint', 'Checking…'));
      ctx.server.google('status').then(function (st) {
        g.textContent = '';
        if (st.signedIn) {
          g.appendChild(el('p', null, '✅ Signed in to Google. Pick the calendars to show:'));
          var picks2 = el('div', 'ad-picks');
          g.appendChild(picks2);
          ctx.server.google('calendars').then(function (gs) {
            gs.forEach(function (gc) {
              var id = 'g:' + gc.id;
              var has = cals.some(function (c) { return c.id === id; });
              var b = el('button', 'ad-pick' + (has ? ' on' : ''), gc.name + (gc.writable ? '' : ' (view only)')); b.type = 'button';
              b.onclick = function () {
                var i = cals.map(function (c) { return c.id; }).indexOf(id);
                if (i >= 0) cals.splice(i, 1);
                else cals.push({ id: id, type: 'google', gid: gc.id, name: gc.name, writable: gc.writable });
                b.classList.toggle('on', i < 0);
                drawList();
              };
              picks2.appendChild(b);
            });
            g.appendChild(row(btn('Save calendars', 'small', saveCals)));
            g.appendChild(el('p', 'ad-hint', 'Name and colour them in 📅 Calendars. Link a calendar to a person in 👪 People so it shows in their colour.'));
          }, function (e) { g.appendChild(el('p', 'ph-error', e.message)); });
          g.appendChild(row(btn('Sign out of Google', 'ghost small', function () { ctx.server.google('signout').then(google); })));
          return;
        }
        g.appendChild(el('p', 'ad-hint', 'The frame talks to Google itself, with your own free Google key. Make the key once on a computer (about 10 minutes, steps in the README: “Google Calendar”). Then do the rest from a phone or computer that can open Google.'));
        var id = text('', 'Client ID (….apps.googleusercontent.com)');
        var sec = text('', st.configured ? 'Client secret is saved · paste to change' : 'Client secret');
        g.appendChild(field('1. Client ID', id)); g.appendChild(field('Client secret', sec));
        var link = el('div');
        g.appendChild(row(btn('2. Get the Google sign-in', 'small', function () {
          ctx.server.google('start', { clientId: id.value.trim() || undefined, clientSecret: sec.value.trim() || undefined }).then(function (r) {
            link.textContent = '';
            var a = el('a', 'ph-btn small', 'Sign in with Google ↗'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
            link.appendChild(a);
            link.appendChild(el('p', 'ad-hint', 'Google says “hasn’t verified this app”: that is your own key, so tap Advanced → Go to (unsafe). Allow both. At the end the browser shows a page that can’t be reached, starting http://127.0.0.1:53682/. Copy that whole address and paste it below.'));
          }, function (e) { PH.toast(e.message); });
        })));
        g.appendChild(link);
        var back = text('', 'http://127.0.0.1:53682/?state=…&code=…');
        g.appendChild(field('3. The address from the browser bar', back));
        g.appendChild(row(btn('Finish sign-in', 'small', function () {
          ctx.server.google('finish', back.value).then(function (r) {
            PH.toast(r.partial ? 'Signed in, but editing was not allowed. Sign in again and tick both.' : 'Google is connected');
            ctx.store.log(S.me.name, 'connected Google Calendar');
            google();
          }, function (e) { PH.toast(e.message); });
        })));
      }, function (e) { g.textContent = ''; g.appendChild(el('p', 'ph-error', 'The app server did not answer: ' + e.message)); });
    }
    google();

    // Outlook / Microsoft 365: a code typed on any phone
    var o = el('div', 'ad-box');
    main.appendChild(el('h2', null, '📆 Outlook / Microsoft 365'));
    main.appendChild(o);
    var timer = null;
    function outlook() {
      clearTimeout(timer);
      if (!document.body.contains(o)) return;
      ctx.server.outlook('status').then(function (st) {
        o.textContent = '';
        if (st.signedIn) {
          o.appendChild(el('p', null, '✅ Signed in to Outlook. Pick the calendars to show:'));
          var pk = el('div', 'ad-picks');
          o.appendChild(pk);
          ctx.server.outlook('calendars').then(function (os) {
            os.forEach(function (oc) {
              var id = 'o:' + oc.id;
              var has = cals.some(function (c) { return c.id === id; });
              var b = el('button', 'ad-pick' + (has ? ' on' : ''), oc.name + (oc.writable ? '' : ' (view only)')); b.type = 'button';
              b.onclick = function () {
                var i = cals.map(function (c) { return c.id; }).indexOf(id);
                if (i >= 0) cals.splice(i, 1);
                else cals.push({ id: id, type: 'outlook', gid: oc.id, name: oc.name, writable: oc.writable });
                b.classList.toggle('on', i < 0);
                drawList();
              };
              pk.appendChild(b);
            });
            o.appendChild(row(btn('Save calendars', 'small', saveCals)));
          }, function (e) { o.appendChild(el('p', 'ph-error', e.message)); });
          o.appendChild(row(btn('Sign out of Outlook', 'ghost small', function () { ctx.server.outlook('signout').then(outlook); })));
          return;
        }
        if (st.pending) {
          o.appendChild(el('p', null, 'On any phone or computer, open ' + st.pending.uri + ' and type this code:'));
          o.appendChild(el('div', 'ad-code', st.pending.code));
          o.appendChild(el('p', 'ad-hint', 'This page carries on by itself once you have signed in.'));
          timer = setTimeout(outlook, 4000);
          return;
        }
        if (st.failed) o.appendChild(el('p', 'ph-error', 'Microsoft said: ' + st.failed));
        o.appendChild(el('p', 'ad-hint', 'Needs your own free Microsoft “app registration” (Client ID, about 5 minutes, steps in the README: “Outlook”).'));
        var cid = text('', st.configured ? 'Client ID is saved · paste to change' : 'Application (client) ID');
        o.appendChild(field('Application (client) ID', cid));
        o.appendChild(row(btn('Get a sign-in code', 'small', function () {
          ctx.server.outlook('start', { clientId: cid.value.trim() || undefined }).then(outlook, function (e) { PH.toast(e.message); });
        })));
      }, function (e) { o.textContent = ''; o.appendChild(el('p', 'ph-error', e.message)); });
    }
    outlook();
    mqttBox(main, S);
  };

  // MQTT: anyone can listen to what happens (Home Assistant automations, Node-RED, …)
  function mqttBox(main, S) {
    var ctx = S.ctx, mq = (ctx.store.config.settings || {}).mqtt || {};
    main.appendChild(el('h2', null, '📡 MQTT'));
    main.appendChild(el('p', 'ad-hint', 'ProfessorHome tells your MQTT what happens: every log line, tasks done, rewards asked for, kids asking to be unlocked, points, and each kid’s points, screen time and lock. Home Assistant can pick up sensors for each kid by itself (discovery).'));
    var box = el('div', 'ad-box');
    main.appendChild(box);
    function draw() {
      box.textContent = '';
      box.appendChild(el('p', 'ad-hint', 'Checking…'));
      ctx.server.mqtt('status').then(function (st) {
        box.textContent = '';
        var on = check(mq.on, 'Publish to MQTT');
        var via = select([['hass', 'Through Home Assistant (uses its MQTT; nothing else to set up)'], ['broker', 'Straight to an MQTT broker']], mq.via || 'hass');
        var base = text(mq.base || 'professorhome', 'professorhome');
        var disc = check(mq.discovery !== false, 'Make sensors in Home Assistant (MQTT discovery)');
        box.appendChild(on);
        box.appendChild(row(field('How', via), field('Topic starts with', base)));
        box.appendChild(disc);
        var b = st.broker || {};
        var host = text(b.host || '', 'e.g. 192.168.68.122 or core-mosquitto'), port = num(b.port || 1883, 1), user = text(b.user || '', 'MQTT user'), pass = text('', b.password ? 'Saved · type to change' : 'Password');
        pass.type = 'password'; pass.autocomplete = 'off';
        var tls = check(b.tls, 'TLS (port 8883)');
        var broker = el('div');
        broker.appendChild(row(field('Broker address', host), field('Port', port)));
        broker.appendChild(row(field('User', user), field('Password', pass)));
        broker.appendChild(tls);
        broker.appendChild(el('p', 'ad-hint', 'With Home Assistant’s Mosquitto add-on: the address of Home Assistant, port 1883, and a Home Assistant user (or one from the add-on’s logins). Kept on the server only.'));
        box.appendChild(broker);
        function vis() { broker.style.display = via.value === 'broker' ? '' : 'none'; }
        via.onchange = vis; vis();
        var state = !st.on ? 'Off.' : st.via === 'broker' ? (st.connected ? '✅ Connected to the broker' : '⚠ Not connected' + (st.error ? ': ' + st.error : '')) :
          (st.error ? '⚠ ' + st.error : '✅ Publishing through Home Assistant');
        box.appendChild(el('p', null, state + (st.sent ? ' · ' + st.sent + ' messages sent' : '')));
        box.appendChild(row(
          btn('Save', 'small', function () {
            var go = via.value === 'broker' && host.value.trim()
              ? ctx.server.mqtt('setup', { host: host.value.trim(), port: +port.value || 1883, user: user.value.trim(), password: pass.value, tls: tls.input.checked })
              : Promise.resolve();
            go.then(function () {
              return S.save('changed MQTT', function (c) {
                c.settings = Object.assign({}, c.settings, { mqtt: { on: on.input.checked, via: via.value, base: base.value.trim().replace(/[#+\s]/g, '') || 'professorhome', discovery: disc.input.checked } });
              });
            }).catch(function (e) { PH.toast(e.message); });
          }),
          btn('Send a test message', 'ghost small', function () {
            ctx.server.mqtt('test').then(function (r) { PH.toast('Sent to ' + r.topic); setTimeout(draw, 800); }, function (e) { PH.toast(e.message); });
          }),
          b.host ? btn('Forget the broker', 'ghost small danger', function () { ctx.server.mqtt('forget').then(draw); }) : null));
        var t = mq.base || 'professorhome';
        var help = el('details', 'ad-help');
        help.appendChild(el('summary', null, 'Topics'));
        [[t + '/status', 'online / offline'], [t + '/event', 'every log line: { who, what, at }'],
          [t + '/event/task_done, task_pending, reward_requested, unlock_asked, points', 'one per thing that happened, with member, name and details'],
          [t + '/kid/<id>', 'each kid now (kept): points, money, screen_today, locked, locked_until, tasks_done_today'],
          [t + '/approvals', 'how many things wait for a grown-up (kept)']].forEach(function (x) {
          var r = el('div', 'ad-topic'); r.appendChild(el('code', null, x[0])); r.appendChild(el('span', 'ad-hint', ' ' + x[1])); help.appendChild(r);
        });
        box.appendChild(help);
      }, function (e) { box.textContent = ''; box.appendChild(el('p', 'ph-error', e.message)); });
    }
    draw();
  }

  // ── spells: Home Assistant scenes and scripts as buttons beside the map ──
  A.tabs.spells = function (main, S) {
    var ctx = S.ctx;
    main.appendChild(el('h2', null, '🪄 Spells'));
    main.appendChild(el('p', 'ad-hint', 'Buttons beside the map that run a Home Assistant scene, script or automation. Casting one also tells HA (event “professorhome_spell”) and goes in the log. ' +
      'In the Bluey theme they get playful game names (Lumos is the Feather Wand, Nox the Magic Xylophone, Muffliato Asparagus…): type your own in the second box.'));
    var spells = JSON.parse(JSON.stringify((ctx.store.config.settings || {}).spells || []));
    var NAMES = [['Lumos', '💡', 'lights on'], ['Nox', '🌑', 'lights off'], ['Muffliato', '🤫', 'quiet the house'], ['Alohomora', '🔓', 'unlock'],
      ['Colloportus', '🔒', 'lock up'], ['Accio coffee', '☕', 'start the coffee'], ['Expecto Patronum', '🦌', 'security on'], ['Nox Maxima', '🛌', 'bedtime']];
    var dl = el('datalist'); dl.id = 'ad-spell-names';
    NAMES.forEach(function (n) { var o = el('option'); o.value = n[0]; o.label = n[1] + ' ' + n[2]; dl.appendChild(o); });
    main.appendChild(dl);
    var list = el('div');
    main.appendChild(list);
    var DOMAINS = ['scene', 'script', 'automation', 'button', 'input_button', 'input_boolean', 'switch', 'light'];
    function drawSpells() {
      list.textContent = '';
      if (!spells.length) list.appendChild(el('p', 'ad-hint', 'No spells yet.'));
      spells.forEach(function (sp, i) {
        var icon = text(sp.icon || '✨', '✨'); icon.className = 'ad-small';
        icon.oninput = function () { sp.icon = icon.value; };
        var name = text(sp.name, 'Lumos'); name.setAttribute('list', 'ad-spell-names');
        name.oninput = function () {
          sp.name = name.value;
          var hit = NAMES.filter(function (n) { return n[0].toLowerCase() === name.value.trim().toLowerCase(); })[0];
          if (hit && (!sp.icon || sp.icon === '✨')) { sp.icon = hit[1]; icon.value = hit[1]; }
        };
        var ent = entitySelect(ctx, DOMAINS, sp.entity);
        ent.onchange = ent.oninput = function () { sp.entity = ent.value.trim() || undefined; };
        var bd = (PH.BLUEY_SPELLS || {})[String(sp.name || '').trim().toLowerCase()];
        var bn = text(sp.blueyName || '', bd ? bd[0] + ' (Bluey)' : 'Name in the Bluey theme');
        bn.oninput = function () { sp.blueyName = bn.value.trim() || undefined; };
        list.appendChild(row(icon, name, bn, ent,
          btn('↑', 'ghost small', function () { if (i) { spells.splice(i - 1, 0, spells.splice(i, 1)[0]); drawSpells(); } }),
          btn('✕', 'ghost small danger', function () { spells.splice(i, 1); drawSpells(); })));
      });
    }
    drawSpells();
    main.appendChild(row(
      btn('+ Add a spell', 'ghost small', function () { spells.push({ id: D.id(), name: '', icon: '✨' }); drawSpells(); }),
      btn('Save spells', '', function () {
        var ok = spells.filter(function (sp) { return String(sp.name || '').trim() && sp.entity; });
        if (ok.length < spells.length) { PH.toast('Each spell needs a name and something to run'); return; }
        S.save('changed the spells', function (c) { c.settings = Object.assign({}, c.settings, { spells: ok }); });
      })));
  };

  // ── home: name, place, time zone, units, money, how dates look ──────────────────
  A.tabs.home = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config, hs = Object.assign({}, cfg.house), st = Object.assign({}, cfg.settings);
    var place = Object.assign({}, hs.place);
    main.appendChild(el('h2', null, 'Our home'));
    var dflt = PH.App.themeHouse();
    var name = text(PH.App.SEED_NAMES.indexOf(String(hs.name || '').trim()) >= 0 ? '' : hs.name, dflt.name);
    var motto = text(hs.motto, dflt.motto || 'e.g. Mischief managed, homework done');
    main.appendChild(row(field('Name of the home', name, 'Shown at the top of the side menu. Empty = the theme’s own name (' + dflt.name + ').'),
      field('Motto (optional)', motto, 'A line under the name.' + (dflt.motto ? ' Empty, with no name either = the theme’s own line.' : ''))));

    var where = text(place.name ? [place.name, place.region, place.country].filter(Boolean).join(', ') : '', 'Type a town or city');
    var found = el('div', 'ad-picks');
    var pos = el('p', 'ad-hint');
    function showPos() { pos.textContent = place.lat != null ? 'Location: ' + (+place.lat).toFixed(3) + ', ' + (+place.lon).toFixed(3) + (place.timezone ? ' · ' + place.timezone : '') : 'Not set. Used for weather and sunrise later.'; }
    showPos();
    var tzs = [];
    try { tzs = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []; } catch (e) {}
    var here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    var tz = select([['', 'Like this device (' + here + ')']].concat(tzs.map(function (z) { return [z, z.replace(/_/g, ' ')]; })), hs.timezone || '');
    if (hs.timezone && tzs.indexOf(hs.timezone) < 0) tz.appendChild(new Option(hs.timezone, hs.timezone, true, true));
    function search() {
      var q = where.value.trim();
      if (q.length < 2) return;
      found.textContent = '…';
      ctx.server.geocode(q).then(function (rs) {
        found.textContent = '';
        if (!rs.length) { found.appendChild(el('span', 'ad-hint', 'Nothing found. Try the nearest town.')); return; }
        rs.forEach(function (r) {
          var b = el('button', 'ad-pick', [r.name, r.region, r.country].filter(Boolean).join(', ')); b.type = 'button';
          b.onclick = function () {
            place = { name: r.name, region: r.region, country: r.country, countryCode: r.countryCode, lat: r.lat, lon: r.lon, timezone: r.timezone };
            where.value = b.textContent; found.textContent = '';
            if (r.timezone) { if (![].some.call(tz.options, function (o) { return o.value === r.timezone; })) tz.appendChild(new Option(r.timezone, r.timezone)); tz.value = r.timezone; }
            showPos();
          };
          found.appendChild(b);
        });
      }, function (e) { found.textContent = e.message; });
    }
    where.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } };
    main.appendChild(field('Where we live', row(where, btn('Find', 'small', search))));
    main.appendChild(found);
    main.appendChild(pos);

    var units = select([['metric', 'Metric (°C, km)'], ['imperial', 'Imperial (°F, miles)']], st.units || 'metric');
    var week = select([['1', 'Monday'], ['0', 'Sunday'], ['6', 'Saturday']], String(st.weekStart == null ? 1 : st.weekStart));
    var locale = select([['', 'Like this device'], ['en-GB', 'English (UK): 12 December'], ['en-IN', 'English (India): 12 December'], ['en-US', 'English (US): December 12'], ['hi-IN', 'हिन्दी'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español']], st.locale || '');
    var h12 = select([['', 'Like this device'], ['false', '24-hour (18:30)'], ['true', '12-hour (6:30 PM)']], st.hour12 == null ? '' : String(st.hour12));
    var cur = st.currency || 'GBP';
    var money = select(PH.App.CURRENCIES.concat(PH.App.CURRENCIES.some(function (c) { return c[0] === cur; }) ? [] : [[cur, cur]]), cur);
    main.appendChild(row(field('Time zone', tz), field('Units', units), field('Money (pocket money, jars, energy cost)', money)));
    main.appendChild(row(field('Week starts on', week), field('Dates in', locale), field('Clock', h12)));
    main.appendChild(row(btn('Save home', '', function () {
      var nm = name.value.trim();
      S.save('changed the home details', function (c) {
        c.house = Object.assign({}, c.house, { name: nm, motto: motto.value.trim() || undefined, place: place.lat != null ? place : undefined, timezone: tz.value || undefined });
        c.settings = Object.assign({}, c.settings, {
          units: units.value, currency: money.value, weekStart: +week.value, locale: locale.value || undefined,
          hour12: h12.value === '' ? undefined : h12.value === 'true'
        });
      });
    })));
  };
})();

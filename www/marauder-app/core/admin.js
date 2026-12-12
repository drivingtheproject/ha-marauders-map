/* The grown-ups' pages: approvals, people, tasks, rewards, the log, and (admins only)
 * pages and modules, floors and rooms, and settings. Opens over the app after a PIN.
 * Every save goes to HA's storage and lands in the audit log. */
(function () {
  'use strict';
  var U = MM.util, D = MM.data, F = MM.family;
  var A = MM.Admin = {};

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
  function btn(label, cls, fn) { var b = el('button', 'mm-btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; return b; }
  function row() { var r = el('div', 'ad-row'); for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]); return r; }

  function entities(ctx, domains) {
    return Object.keys(ctx.states).filter(function (id) { return domains.indexOf(id.split('.')[0]) >= 0; })
      .map(function (id) { return [id, U.name(ctx.states[id], id) + '  ·  ' + id]; })
      .sort(function (a, b) { return a[1].localeCompare(b[1]); });
  }
  function entitySelect(ctx, domains, value) {
    var list = [['', '— none —']].concat(entities(ctx, domains));
    if (value && !ctx.states[value]) list.push([value, value + '  (not in HA)']);
    return select(list, value || '');
  }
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
    w.value = function () { return [].slice.call(w.querySelectorAll('select')).map(function (s) { return s.value; }).filter(Boolean); };
    return w;
  }
  function when(ts) {
    var d = new Date(ts);
    return U.sameDay(d, new Date()) ? U.time(d) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + U.time(d);
  }

  // ── the shell ────────────────────────────────────────────────────────────
  A.open = function (ctx, me, tab) {
    var old = document.querySelector('.mm-admin'); if (old) old.remove();
    var isAdmin = me.role === 'admin';
    var tabs = [
      ['approvals', '✅ Approvals'], ['people', '👪 People'], ['tasks', '🧹 Tasks'],
      ['rewards', '🎁 Rewards'], ['log', '📜 Log']
    ];
    if (isAdmin) tabs = tabs.concat([['pages', '🗂 Pages'], ['floors', '🏠 Floors'], ['settings', '⚙️ Settings']]);
    if (me.setup) tab = 'people';
    var root = el('div', 'mm-admin');
    var side = el('nav', 'ad-tabs');
    var main = el('div', 'ad-main');
    var top = el('div', 'ad-top');
    top.appendChild(el('h1', null, 'The Grown-ups’ Room'));
    top.appendChild(el('span', 'ad-me', me.setup ? 'First-time setup' : 'Signed in: ' + me.name + ' (' + me.role + ')'));
    top.appendChild(btn('Done', 'small', close));
    root.appendChild(top);
    var body = el('div', 'ad-body');
    body.appendChild(side); body.appendChild(main);
    root.appendChild(body);
    document.body.appendChild(root);

    var current = tab || (MM.App.pendingCount() ? 'approvals' : 'tasks');
    tabs.forEach(function (t) {
      var b = el('button', 'ad-tab', t[1]);
      b.onclick = function () { current = t[0]; draw(); };
      b.dataset.tab = t[0];
      side.appendChild(b);
    });
    var off = ctx.onData(function () { if (current === 'approvals' || current === 'log') draw(); });
    function close() { if (off) off(); root.remove(); MM.family.session = null; }
    A.close = close;

    var S = { ctx: ctx, me: me, isAdmin: isAdmin, redraw: draw,
      save: function (what, fn) {
        return ctx.store.edit('config', fn, { who: me.name, what: what }).then(function () { MM.toast('Saved'); draw(); });
      } };
    function draw() {
      [].forEach.call(side.children, function (b) { b.classList.toggle('on', b.dataset.tab === current); });
      main.textContent = '';
      main.scrollTop = 0;
      if (me.setup && !(ctx.store.config.members || []).some(function (m) { return m.role === 'admin' && m.pin; })) {
        main.appendChild(el('p', 'ad-banner', 'Welcome! Start by adding yourself as an admin with a PIN. Until then anyone can open these pages.'));
      }
      (A.tabs[current] || A.tabs.tasks)(main, S);
    }
    draw();
  };

  A.tabs = {};

  // ── approvals ────────────────────────────────────────────────────────────
  A.tabs.approvals = function (main, S) {
    var ctx = S.ctx, act = ctx.store.activity, cfg = ctx.store.config;
    main.appendChild(el('h2', null, 'Waiting for a grown-up'));
    var any = false;
    Object.keys(act.done || {}).sort().reverse().forEach(function (day) {
      Object.keys(act.done[day]).forEach(function (tid) {
        Object.keys(act.done[day][tid]).forEach(function (mid) {
          if (act.done[day][tid][mid].state !== 'pending') return;
          any = true;
          var m = D.member(cfg, mid) || { name: '?' };
          var t = (cfg.tasks || []).filter(function (x) { return x.id === tid; })[0] || { title: '(deleted task)' };
          main.appendChild(row(
            el('span', 'ad-grow', (t.icon || '') + ' ' + m.name + ' finished “' + t.title + '”' + (day !== D.dayKey() ? ' (' + day + ')' : '') + (t.points ? ' · +' + t.points : '')),
            btn('OK', 'small', function () { F.approveTask(ctx, day, tid, mid, true, S.me); }),
            btn('Not done', 'ghost small', function () { F.approveTask(ctx, day, tid, mid, false, S.me); })
          ));
        });
      });
    });
    (act.requests || []).forEach(function (r) {
      var m = D.member(cfg, r.member); if (!m) return;
      any = true;
      var have = D.points(act, m.id);
      main.appendChild(row(
        el('span', 'ad-grow', '🎁 ' + m.name + ' wants “' + r.name + '” · ⭐ ' + r.cost + ' (has ' + have + ')'),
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
    if (!any) main.appendChild(el('p', 'mm-muted', 'Nothing waiting. Tasks that need an OK and reward requests show up here.'));
  };

  // ── people ───────────────────────────────────────────────────────────────
  A.tabs.people = function (main, S) {
    var ctx = S.ctx, cfg = ctx.store.config;
    var ms = F.members(ctx);
    main.appendChild(row(el('h2', 'ad-grow', 'People'), btn('+ Add a person', 'small', function () { edit(null); })));
    main.appendChild(el('p', 'ad-hint', S.isAdmin ? 'Admins change everything. Parents look after kids, tasks, rewards and approvals. Kids tick their own tasks.' :
      'You can add and change kids. An admin changes grown-ups.'));
    var grid = el('div', 'ad-people');
    ms.forEach(function (m) {
      var c = el('button', 'ad-person');
      c.appendChild(F.avatar(ctx, m, 64));
      var t = el('div');
      t.appendChild(el('b', null, m.name));
      t.appendChild(el('div', 'ad-hint', m.role + ' · ⭐ ' + m.points + (m.pin ? ' · PIN' : '') + (m.person ? ' · ' + m.person : '')));
      c.appendChild(t);
      c.onclick = function () { edit(m); };
      grid.appendChild(c);
    });
    main.appendChild(grid);

    function edit(m) {
      var canEdit = S.isAdmin || !m || m.role === 'kid';
      if (!canEdit) { MM.toast('Only an admin can change ' + m.name); return; }
      main.textContent = '';
      var isNew = !m;
      m = m || { id: D.id(), name: '', role: S.me.setup ? 'admin' : 'kid', color: F.COLORS[ms.length % F.COLORS.length] };
      main.appendChild(el('h2', null, isNew ? 'Add a person' : m.name));
      var name = text(m.name, 'Name');
      var roles = S.isAdmin ? [['kid', 'Kid'], ['parent', 'Parent'], ['admin', 'Admin']] : [['kid', 'Kid']];
      var role = select(roles, m.role);
      var emoji = text(m.emoji || '', 'e.g. 🦄 (optional)');
      var person = select([['', '— not linked —']].concat(entities(ctx, ['person'])), m.person || '');
      var cals = multiEntity(ctx, ['calendar'], m.calendars || []);
      var colors = el('div', 'ad-swatches'), color = m.color;
      F.COLORS.forEach(function (c) {
        var s = el('button', 'ad-swatch' + (c === color ? ' on' : '')); s.type = 'button'; s.style.background = c;
        s.onclick = function () { color = c; [].forEach.call(colors.children, function (x) { x.classList.toggle('on', x === s); }); };
        colors.appendChild(s);
      });
      var pin = text('', m.pin ? 'PIN is set · type a new one to change' : '4 to 8 digits');
      pin.inputMode = 'numeric';
      var clearPin = check(false, 'Remove the PIN');
      main.appendChild(field('Name', name));
      main.appendChild(field('Role', role));
      main.appendChild(field('Colour', colors));
      main.appendChild(field('Emoji instead of initials', emoji));
      main.appendChild(field('Home Assistant person', person, 'Shows home or away, and their HA picture.'));
      main.appendChild(field('Their calendars', cals, 'Events in these show in their colour, and \u201C+ Event\u201D for them goes there.'));
      main.appendChild(field('PIN', pin, 'Grown-ups need a PIN to open these pages. A kid’s PIN is asked only if “kids use PINs” is on in Settings.'));
      if (m.pin) main.appendChild(clearPin);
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
          if (!nm) { MM.toast('A name, please'); return; }
          var p = pin.value.trim();
          if (p && !/^\d{4,8}$/.test(p)) { MM.toast('A PIN is 4 to 8 digits'); return; }
          if ((role.value !== 'kid') && !p && !m.pin) { MM.toast('Grown-ups need a PIN'); return; }
          S.save((isNew ? 'added ' : 'changed ') + nm + ' (' + role.value + ')', function (c) {
            c.members = c.members || [];
            var rec = { id: m.id, name: nm, role: role.value, color: color, emoji: emoji.value.trim() || undefined, person: person.value || undefined,
              calendars: cals.value().length ? cals.value() : undefined,
              pin: clearPin.input.checked ? undefined : (p ? D.hashPin(p) : m.pin) };
            var i = c.members.map(function (x) { return x.id; }).indexOf(m.id);
            if (i >= 0) c.members[i] = rec; else c.members.push(rec);
          }).then(function () {
            if (S.me.setup && role.value === 'admin' && p) { MM.Admin.close(); MM.toast('Now sign in with your PIN'); }
          });
        }),
        btn('Back', 'ghost', S.redraw),
        isNew ? null : btn('Delete', 'ghost danger', function () {
          MM.ask('Delete ' + m.name + '?', 'Their tasks stay, without them. Their points history is kept in the log.', [{ label: 'Delete', value: true, cls: 'danger' }]).then(function (ok) {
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
    if (!ms.length) main.appendChild(el('p', 'mm-muted', 'Add people first, then give them tasks.'));
    var tasks = (cfg.tasks || []).slice();
    if (!tasks.length) main.appendChild(el('p', 'mm-muted', 'No tasks yet.'));
    tasks.forEach(function (t) {
      var who = (t.assignees || []).map(function (id) { var m = D.member(cfg, id); return m ? m.name : null; }).filter(Boolean).join(', ') || 'nobody';
      var r = el('button', 'ad-item' + (t.paused ? ' paused' : ''));
      r.appendChild(el('span', 'ad-icon', t.icon || '✨'));
      var b = el('span', 'ad-grow');
      b.appendChild(el('b', null, t.title));
      b.appendChild(el('div', 'ad-hint', who + ' · ' + repeatText(t.repeat) + ' · ' + (t.part || 'any') + (t.approval ? ' · needs OK' : '') + (t.paused ? ' · paused' : '')));
      r.appendChild(b);
      r.appendChild(el('span', 'mm-coin', '+' + (t.points || 0)));
      r.onclick = function () { edit(t); };
      main.appendChild(r);
    });

    function edit(t) {
      main.textContent = '';
      var isNew = !t;
      t = t || { id: D.id(), title: '', icon: '', points: 5, assignees: [], repeat: { type: 'daily' }, part: 'any' };
      main.appendChild(el('h2', null, isNew ? 'New task' : t.title));
      var title = text(t.title, 'Make your bed');
      var icon = text(t.icon, '🛏');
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
      main.appendChild(row(field('Task', title), field('Icon', icon), field('Points', pts)));
      main.appendChild(field('For', picks));
      var daysF = field('Days', days), dateF = field('Date', date);
      main.appendChild(row(field('Repeats', type), field('When', part)));
      main.appendChild(daysF); main.appendChild(dateF);
      function vis() { daysF.style.display = type.value === 'weekly' ? '' : 'none'; dateF.style.display = type.value === 'once' ? '' : 'none'; }
      type.onchange = vis; vis();
      main.appendChild(approval); main.appendChild(paused);
      main.appendChild(row(
        btn(isNew ? 'Add task' : 'Save', '', function () {
          var tt = title.value.trim();
          if (!tt) { MM.toast('Give the task a name'); return; }
          if (!chosen.length) { MM.toast('Pick who does it'); return; }
          var r = { type: type.value };
          if (r.type === 'weekly') r.days = dayset.sort();
          if (r.type === 'once') r.date = date.value || D.dayKey();
          S.save((isNew ? 'added task ' : 'changed task ') + '“' + tt + '”', function (c) {
            c.tasks = c.tasks || [];
            var rec = { id: t.id, title: tt, icon: icon.value.trim() || undefined, points: Math.max(0, +pts.value || 0), assignees: chosen,
              repeat: r, part: part.value, approval: approval.input.checked || undefined, paused: paused.input.checked || undefined };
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
    main.appendChild(el('p', 'ad-hint', 'Kids spend points on these. Each needs a grown-up’s OK.'));
    var rows = [];
    (cfg.rewards || []).forEach(function (r) { add(r); });
    var list = el('div');
    rows.forEach(function (r) { list.appendChild(r.el); });
    main.appendChild(list);
    function add(r) {
      var item = { id: r.id || D.id(), icon: text(r.icon, '🍨'), name: text(r.name, 'Ice cream'), cost: num(r.cost, 0) };
      item.icon.className = 'ad-small';
      item.el = row(item.icon, item.name, item.cost, btn('✕', 'ghost small', function () { item.el.remove(); rows.splice(rows.indexOf(item), 1); }));
      rows.push(item);
      return item;
    }
    main.appendChild(row(
      btn('+ Add a reward', 'ghost small', function () { list.appendChild(add({ cost: 10 }).el); }),
      btn('Save rewards', '', function () {
        S.save('changed the rewards', function (c) {
          c.rewards = rows.filter(function (i) { return i.name.value.trim(); }).map(function (i) {
            return { id: i.id, icon: i.icon.value.trim(), name: i.name.value.trim(), cost: Math.max(0, +i.cost.value || 0) };
          });
        });
      })
    ));
  };

  // ── log ──────────────────────────────────────────────────────────────────
  A.tabs.log = function (main, S) {
    var log = S.ctx.store.activity.log || [];
    main.appendChild(el('h2', null, 'What happened'));
    if (!log.length) main.appendChild(el('p', 'mm-muted', 'Nothing yet. Every change and every ticked task shows up here.'));
    var last = null;
    log.slice(0, 300).forEach(function (e) {
      var d = new Date(e.at), key = d.toDateString();
      if (key !== last) { main.appendChild(el('div', 'mm-part', U.dayLabel(d))); last = key; }
      main.appendChild(row(el('small', 'ad-time', U.time(d)), el('b', 'ad-who', e.who), el('span', 'ad-grow', e.what)));
    });
  };

  // ── pages and modules ────────────────────────────────────────────────────
  A.tabs.pages = function (main, S) {
    var ctx = S.ctx;
    var pages = JSON.parse(JSON.stringify(ctx.store.config.pages || MM.defaultPages()));
    main.appendChild(el('h2', null, 'Pages'));
    main.appendChild(el('p', 'ad-hint', 'Each page is a layout of boxes. Put as many modules as you like in a box; they stack top to bottom. Swipe or tap the bar at the bottom to change page.'));
    var wrap = el('div');
    main.appendChild(wrap);
    function draw() {
      wrap.textContent = '';
      pages.forEach(function (p, pi) {
        var card = el('div', 'ad-page');
        var title = text(p.title, 'Page name'); title.oninput = function () { p.title = title.value; };
        var icon = text(p.icon || '', '⭐'); icon.className = 'ad-small'; icon.oninput = function () { p.icon = icon.value; };
        var lay = select(Object.keys(MM.LAYOUTS).map(function (k) { return [k, MM.LAYOUTS[k].label]; }).concat(p.layout ? [] : [['', 'Custom (from config.js)']]), p.layout || '');
        lay.onchange = function () { p.layout = lay.value; delete p.columns; delete p.areas; delete p.rows; draw(); };
        card.appendChild(row(icon, title, lay,
          btn('↑', 'ghost small', function () { if (pi) { pages.splice(pi - 1, 0, pages.splice(pi, 1)[0]); draw(); } }),
          btn('✕', 'ghost small danger', function () { pages.splice(pi, 1); draw(); })));
        var L = MM.layoutOf(p);
        card.appendChild(preview(L));
        (p.modules || []).forEach(function (m, mi) {
          var def = MM.modules[m.type] || {};
          var line = el('div', 'ad-module');
          var head = row(el('b', 'ad-grow', def.label || m.type),
            select(L.names.map(function (n) { return [n, 'in: ' + n]; }), m.area),
            btn('↑', 'ghost small', function () { if (mi) { p.modules.splice(mi - 1, 0, p.modules.splice(mi, 1)[0]); draw(); } }),
            btn('✕', 'ghost small danger', function () { p.modules.splice(mi, 1); draw(); }));
          head.querySelector('select').onchange = function (e) { m.area = e.target.value; };
          line.appendChild(head);
          var opts = el('div', 'ad-opts');
          (def.options || []).forEach(function (o) { opts.appendChild(option(m, o)); });
          var grow = check(m.grow, 'Take the spare height'); grow.input.onchange = function () { m.grow = grow.input.checked; };
          opts.appendChild(grow);
          line.appendChild(opts);
          card.appendChild(line);
        });
        var types = Object.keys(MM.modules).map(function (k) { return [k, MM.modules[k].label || k]; });
        types = types.concat(MM.KNOWN_MODULES.filter(function (k) { return !MM.modules[k[0]]; }));
        var add = select([['', '+ Add a module…']].concat(types), '');
        add.onchange = function () {
          if (!add.value) return;
          var t = add.value;
          (MM.modules[t] ? Promise.resolve() : MM.loadScript('modules/' + t + '.js?v=' + MM.VERSION)).then(function () {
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
    function option(m, o) {
      var v = m[o.key] != null ? m[o.key] : o.default;
      var input, get;
      if (o.type === 'bool') { var c = check(v, o.label); c.input.onchange = function () { m[o.key] = c.input.checked; }; return c; }
      if (o.type === 'number') { input = num(v); get = function () { return input.value === '' ? undefined : +input.value; }; }
      else if (o.type === 'select') { input = select(o.choices, v); get = function () { return input.value; }; }
      else if (o.type === 'entity') { input = entitySelect(ctx, [o.domain], v); get = function () { return input.value || undefined; }; }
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
    }
    draw();
    main.appendChild(row(
      btn('+ Add a page', 'ghost small', function () { pages.push({ id: D.id(), title: 'New page', icon: '✨', layout: 'two', modules: [] }); draw(); }),
      btn('Save pages', '', function () { S.save('changed the pages', function (c) { c.pages = pages; }); }),
      btn('Undo changes', 'ghost', S.redraw)
    ));
  };
  // modules that ship with the app, so they can be added before they are loaded
  MM.KNOWN_MODULES = [['marauders-map', 'Marauder’s Map'], ['clock', 'Clock'], ['calendar', 'Calendar'], ['family', 'Family board'],
    ['tasks', 'Tasks for today'], ['rewards', 'Rewards shop'], ['todo', 'To-do / shopping list'], ['photos', 'Photo album']];

  // ── floors ───────────────────────────────────────────────────────────────
  A.tabs.floors = function (main, S) {
    var ctx = S.ctx;
    var floors = JSON.parse(JSON.stringify(ctx.store.config.floors && ctx.store.config.floors.length ? ctx.store.config.floors : [MM.builtinFloor()]));
    main.appendChild(el('h2', null, 'Floors'));
    main.appendChild(el('p', 'ad-hint', 'With two or more floors, the map shows tabs to switch, and dots where someone is moving.'));
    floors.forEach(function (f, fi) {
      var b = el('button', 'ad-item');
      b.appendChild(el('span', 'ad-icon', f.builtin ? '📜' : '🗺'));
      var t = el('span', 'ad-grow'); t.appendChild(el('b', null, f.name));
      t.appendChild(el('div', 'ad-hint', f.builtin ? 'Hand-drawn parchment art · ' + Object.keys(f.rooms || {}).length + ' rooms' : (f.rooms || []).length + ' rooms'));
      b.appendChild(t);
      b.onclick = function () { edit(fi); };
      main.appendChild(b);
    });
    main.appendChild(row(btn('+ Add a floor', 'small', function () {
      floors.push({ id: D.id(), name: 'Ground Floor', image: '', rooms: [] }); edit(floors.length - 1);
    })));

    function saveAll(what) { return S.save(what, function (c) { c.floors = floors; }); }

    function edit(fi) {
      var f = floors[fi];
      main.textContent = '';
      main.appendChild(el('h2', null, f.name));
      var name = text(f.name);
      main.appendChild(row(field('Name', name),
        btn('↑ Move up', 'ghost small', function () { if (fi) { floors.splice(fi - 1, 0, floors.splice(fi, 1)[0]); saveAll('moved floor ' + f.name); } })));
      if (f.builtin) builtinRooms(f);
      else customFloor(f);
      main.appendChild(row(
        btn('Save floor', '', function () { f.name = name.value.trim() || f.name; collect(); saveAll('changed floor ' + f.name); }),
        btn('Back', 'ghost', S.redraw),
        floors.length > 1 ? btn('Delete floor', 'ghost danger', function () { floors.splice(fi, 1); saveAll('deleted floor ' + f.name); }) : null
      ));
    }

    var collectors = [];
    function collect() { collectors.forEach(function (c) { c(); }); }

    function roomFields(r) {
      var lights = multiEntity(ctx, ['light', 'switch'], r.lights);
      var motion = entitySelect(ctx, ['binary_sensor'], r.motion);
      var temp = entitySelect(ctx, ['sensor'], r.temperature);
      var hum = entitySelect(ctx, ['sensor'], r.humidity);
      var smoke = entitySelect(ctx, ['binary_sensor'], r.smoke);
      var box = el('div', 'ad-room');
      box.appendChild(field('Lights (tap a lamp to toggle)', lights));
      box.appendChild(row(field('Motion (footprints)', motion), field('Smoke', smoke)));
      box.appendChild(row(field('Temperature', temp), field('Humidity', hum)));
      collectors.push(function () {
        r.lights = lights.value(); r.motion = motion.value || undefined; r.temperature = temp.value || undefined;
        r.humidity = hum.value || undefined; r.smoke = smoke.value || undefined;
      });
      return box;
    }

    function builtinRooms(f) {
      collectors = [];
      f.rooms = f.rooms || {};
      Object.keys(MM.MAP_GEOMETRY).forEach(function (k) {
        f.rooms[k] = f.rooms[k] || {};
        var d = el('details', 'ad-details');
        d.appendChild(el('summary', null, MM.MAP_NAMES[k] || k));
        d.appendChild(roomFields(f.rooms[k]));
        main.appendChild(d);
      });
    }

    function customFloor(f) {
      collectors = [];
      var url = text(f.image, '/local/floors/ground.png or upload');
      var night = text(f.night, 'optional night picture');
      var up = el('input'); up.type = 'file'; up.accept = 'image/*';
      up.onchange = function () {
        if (!up.files[0]) return;
        MM.toast('Uploading…');
        A.upload(ctx, up.files[0]).then(function (r) { f.image = url.value = r.url; f.width = r.width; f.height = r.height; canvas(); MM.toast('Picture ready'); },
          function (e) { MM.toast('Upload failed: ' + e.message); });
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
        if (!f.image) { stage.appendChild(el('p', 'mm-muted', 'Add a picture first.')); return; }
        var pic = el('img'); pic.src = /^\//.test(f.image) ? ctx.conn.resolveUrl(f.image) : f.image; pic.draggable = false;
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
          btn('Redraw', 'ghost small', function () { r._redraw = true; MM.toast('Drag the new outline on the plan'); }),
          btn('Remove room', 'ghost small danger', function () { f.rooms.splice(f.rooms.indexOf(r), 1); sel = null; detail.textContent = ''; canvas(); })));
        detail.appendChild(roomFields(r));
      }
      canvas();
    }
  };

  // upload a picture to HA's image store (image_upload, part of default HA) and return its URL
  A.upload = function (ctx, file) {
    return shrink(file).then(function (blob) {
      if (ctx.conn.upload) return ctx.conn.upload(blob.blob, file.name).then(function (url) { return { url: url, width: blob.w, height: blob.h }; });
      return { url: blob.dataUrl, width: blob.w, height: blob.h };          // demo mode
    });
  };
  // big phone photos are shrunk to 2400px so the frame stays quick
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, 2400 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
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
    var house = text((cfg.house || {}).name, 'The Marauder’s Map');
    var idle = num(st.idleReturnSeconds, 0);
    var kidPins = check(st.kidPins, 'Kids use their PIN to open their list');
    var shop = entitySelect(ctx, ['todo'], st.shoppingList || 'todo.shopping_list');
    var famCal = entitySelect(ctx, ['calendar'], st.familyCalendar);
    var saver = num(st.screensaverMinutes, 0);
    var photos = text(st.photoSource, 'media-source://media_source/local/photos');
    var h12 = select([['', 'Like this device'], ['false', '24-hour'], ['true', '12-hour (AM/PM)']], st.hour12 == null ? '' : String(st.hour12));
    main.appendChild(field('Name of the house', house, 'Shown at the bottom left.'));
    main.appendChild(row(field('Back to the first page after (seconds, 0 = never)', idle), field('Clock', h12)));
    main.appendChild(kidPins);
    main.appendChild(field('Shopping list for “add to the list”', shop));
    main.appendChild(row(field('Photo slideshow after (minutes untouched, 0 = off)', saver), field('Photo folder', photos, 'An HA media folder, e.g. media-source://media_source/local/photos, or an Immich album from its HA integration.')));
    main.appendChild(row(
      btn('Save settings', '', function () {
        S.save('changed settings', function (c) {
          c.house = Object.assign({}, c.house, { name: house.value.trim() });
          c.settings = Object.assign({}, c.settings, {
            idleReturnSeconds: +idle.value || 0, kidPins: kidPins.input.checked, shoppingList: shop.value || undefined, familyCalendar: famCal.value || undefined,
            screensaverMinutes: +saver.value || 0, photoSource: photos.value.trim() || undefined,
            hour12: h12.value === '' ? undefined : h12.value === 'true'
          });
        });
      })));

    main.appendChild(el('h2', null, 'Backup'));
    main.appendChild(el('p', 'ad-hint', 'Everything is kept in Home Assistant (and in its backups). You can also copy it here.'));
    var area = el('textarea', 'ad-json'); area.rows = 6;
    main.appendChild(area);
    main.appendChild(row(
      btn('Show my setup', 'ghost small', function () { area.value = JSON.stringify({ config: ctx.store.config, activity: ctx.store.activity }); area.select(); }),
      btn('Load from text', 'ghost small danger', function () {
        var data; try { data = JSON.parse(area.value); } catch (e) { MM.toast('That is not a backup'); return; }
        if (!data.config) { MM.toast('That is not a backup'); return; }
        MM.ask('Replace everything?', 'People, tasks, pages and floors are replaced with the backup.', [{ label: 'Replace', value: true, cls: 'danger' }]).then(function (ok) {
          if (!ok) return;
          ctx.store.edit('config', function (c) { Object.keys(c).forEach(function (k) { delete c[k]; }); Object.assign(c, data.config); }, { who: S.me.name, what: 'loaded a backup' });
          if (data.activity) ctx.store.edit('activity', function (a) { Object.keys(a).forEach(function (k) { delete a[k]; }); Object.assign(a, data.activity); });
        });
      })));
    main.appendChild(el('h2', null, 'This screen'));
    main.appendChild(el('p', 'ad-hint', 'Stored in Home Assistant as ' + ctx.store.mode + ' data. ' + (ctx.store.mode === 'user' ? 'Sign in on the frame with an HA admin account so phones see the same setup.' : 'Every screen signed in to this HA shares it.')));
    main.appendChild(row(btn('Sign this screen out of HA', 'ghost small', function () { MM.Auth.clear(); location.href = location.pathname + '?setup'; })));
  };
})();

/* Family helpers shared by modules and the admin pages: people, avatars, progress rings,
 * the PIN pad, ticking tasks, and reward requests. */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;
  var F = PH.family = {};

  F.COLORS = ['#8d2a24', '#1f4a7a', '#2f6b2a', '#8a5a12', '#5a2a7a', '#1f6b6b', '#7a2a5a', '#4a4a4a'];

  // people from the store, with presence and picture from their HA person (if linked)
  F.members = function (ctx, filter) {
    var cfg = ctx.store.config, act = ctx.store.activity;
    return D.members(cfg).filter(function (m) {
      if (!filter || filter === 'all') return true;
      if (filter === 'kids') return m.role === 'kid';
      if (filter === 'grown-ups') return m.role !== 'kid';
      return true;
    }).map(function (m, i) {
      var st = m.person && ctx.state(m.person);
      return Object.assign({}, m, {
        color: m.color || F.COLORS[i % F.COLORS.length],
        picture: m.picture || (st && st.attributes.entity_picture) || null,
        presence: st ? st.state : null,
        points: D.points(act, m.id)
      });
    });
  };

  F.initials = function (name) {
    return String(name || '?').split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
  };

  F.avatar = function (ctx, m, size) {
    var a = U.el('div', 'ph-avatar');
    a.style.background = m.color;
    a.style.borderColor = m.color;
    if (size) { a.style.width = a.style.height = size + 'px'; a.style.fontSize = Math.round(size * 0.38) + 'px'; }
    a.textContent = m.icon ? '' : (m.emoji || F.initials(m.name));
    if (m.icon && !m.picture) { var ic = U.el('img', 'ph-avatar-icon'); ic.alt = ''; ic.src = m.icon; a.appendChild(ic); }
    if (m.picture) {
      var im = U.el('img'); im.alt = '';
      im.onerror = function () { im.remove(); };
      im.src = m.picture;
      a.appendChild(im);
    }
    if (m.presence) a.classList.add(m.presence === 'home' ? 'is-home' : 'is-away');
    return a;
  };

  // avatar inside a progress ring
  F.ring = function (ctx, m, size, done, total) {
    var wrap = U.el('div', 'ph-ring');
    wrap.style.width = wrap.style.height = size + 'px';
    var r = size / 2 - 5, c = 2 * Math.PI * r, frac = total ? done / total : 0;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.innerHTML = '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="rgba(42,23,9,.14)" stroke-width="6"/>' +
      '<circle class="arc" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (frac >= 1 ? '#c99a2e' : m.color) +
      '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + c * (1 - frac) +
      '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>';
    wrap.appendChild(svg);
    wrap.appendChild(F.avatar(ctx, m, size - 20));
    if (total && done >= total) wrap.classList.add('complete');
    return wrap;
  };

  // ── PIN pad: resolves with the member whose PIN was entered, or null ──
  // who: list of members allowed. A member without a PIN is let in by tapping their face.
  F.pin = function (ctx, title, who) {
    return new Promise(function (resolve) {
      if (!who.length) { resolve(null); return; }
      var back = U.el('div', 'ph-modal-back');
      var box = U.el('div', 'ph-modal parchment ph-pin');
      box.appendChild(U.el('h2', null, title));
      var faces = U.el('div', 'ph-pin-faces');
      var chosen = who.length === 1 ? who[0] : null;
      var dots = U.el('div', 'ph-pin-dots');
      var entry = '';
      who.forEach(function (m) {
        var f = U.el('button', 'ph-pin-face' + (chosen === m ? ' on' : ''));
        f.appendChild(F.avatar(ctx, m, 56));
        f.appendChild(U.el('span', null, m.name));
        f.onclick = function () {
          chosen = m; entry = ''; paint();
          faces.querySelectorAll('.ph-pin-face').forEach(function (x) { x.classList.toggle('on', x === f); });
          if (!m.pin) done(m);
        };
        faces.appendChild(f);
      });
      box.appendChild(faces);
      box.appendChild(dots);
      var pad = U.el('div', 'ph-pin-pad');
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '✕', '0', '⌫'].forEach(function (k) {
        var b = U.el('button', 'ph-pin-key', k);
        b.onclick = function () {
          if (k === '✕') { close(null); return; }
          if (k === '⌫') entry = entry.slice(0, -1);
          else if (entry.length < 8) entry += k;
          paint();
          if (chosen && chosen.pin && entry.length >= 4 && D.hashPin(entry) === chosen.pin) done(chosen);
          else if (!chosen && entry.length >= 4) {
            var hit = who.filter(function (m) { return m.pin && D.hashPin(entry) === m.pin; })[0];
            if (hit) done(hit);
          }
        };
        pad.appendChild(b);
      });
      box.appendChild(pad);
      function paint() {
        dots.textContent = entry.replace(/./g, '●') || (chosen ? (chosen.pin ? chosen.name + '’s PIN' : 'Tap ' + chosen.name) : 'Enter a PIN');
      }
      function done(m) { box.classList.add('ok'); setTimeout(function () { close(m); }, 180); }
      function close(v) { back.remove(); resolve(v); }
      back.onclick = function (e) { if (e.target === back) close(null); };
      paint();
      back.appendChild(box);
      document.body.appendChild(back);
      if (chosen && !chosen.pin) done(chosen);
    });
  };

  // A grown-up signs in for a few minutes so a run of changes asks once.
  F.session = null;
  F.grownUp = function (ctx, title, needAdmin) {
    var s = F.session;
    if (s && s.until > Date.now() && (!needAdmin || D.canManage(s.member))) { s.until = Date.now() + 5 * 60000; return Promise.resolve(s.member); }
    var who = F.members(ctx).filter(function (m) { return D.canManage(m); });
    // nobody yet (a house set up before there was a first admin): the default admin PIN 1234 opens it
    if (!who.length) who = [{ id: null, name: 'Admin', role: 'parent', setup: true, pin: D.hashPin('1234') }];
    return F.pin(ctx, title || 'Grown-ups only', who).then(function (m) {
      if (m) F.session = { member: m, until: Date.now() + 5 * 60000 };
      return m;
    });
  };

  // ── tasks ──
  F.toggleTask = function (ctx, task, member, day) {
    day = day || D.dayKey();
    var st = D.status(ctx.store.activity, day, task.id, member.id);
    if (st && st.state === 'missed') { ctx.toast('A grown-up marked this one as not done (' + st.pts + ' points)'); return 'missed'; }
    var pts = +task.points || 0;
    var result = st ? 'undone' : task.approval ? 'pending' : 'done';
    ctx.store.edit('activity', function (a) {
      if (!st) {
        if (task.approval) D.setStatus(a, day, task.id, member.id, { state: 'pending', at: Date.now() });
        else { D.setStatus(a, day, task.id, member.id, { state: 'done', at: Date.now(), pts: pts }); if (pts) D.addPoints(a, member.id, pts, task.title); }
      } else {
        D.setStatus(a, day, task.id, member.id, null);
        if (st.state === 'done' && st.pts) D.addPoints(a, member.id, -st.pts, 'Undo: ' + task.title);
      }
      D.prune(a);
    }, { who: member.name, what: result === 'undone' ? 'unticked \u201C' + task.title + '\u201D' :
         result === 'pending' ? 'finished \u201C' + task.title + '\u201D (waiting for OK)' : 'finished \u201C' + task.title + '\u201D' + (pts ? ' +' + pts : '') });
    if (result === 'done') ctx.fire('professorhome_task_done', { member: member.name, task: task.title, points: pts });
    return result;
  };

  // extra: with yes, bonus points on top of the task's; with no, points taken away for not doing it
  F.approveTask = function (ctx, day, taskId, memberId, yes, by, extra) {
    var who = D.member(ctx.store.config, memberId) || { name: '?' };
    var task = (ctx.store.config.tasks || []).filter(function (t) { return t.id === taskId; })[0] || { title: 'Task', points: 0 };
    var x = Math.max(0, Math.round(+extra || 0)), grown = by ? by.name : 'A grown-up';
    return ctx.store.edit('activity', function (a) {
      if (yes) {
        D.setStatus(a, day, taskId, memberId, { state: 'done', at: Date.now(), pts: (+task.points || 0) + x });
        if (task.points) D.addPoints(a, memberId, +task.points, task.title);
        if (x) D.addPoints(a, memberId, x, PH.App.bonusIcon() + ' Bonus for ' + task.title + ' (' + grown + ')');
      } else {
        D.setStatus(a, day, taskId, memberId, null);
        if (x) D.addPoints(a, memberId, -x, '✗ Not done: ' + task.title + ' (' + grown + ')');
      }
    }, { who: grown, what: (yes ? 'OK\u2019d ' : 'sent back ') + who.name + '\u2019s \u201C' + task.title + '\u201D' +
      (x ? (yes ? ' +' + x + ' bonus' : ' \u2212' + x + ' points') : '') });
  };
  // a task that was not done at all (never ticked): take points for it
  F.penalty = function (ctx, day, taskId, memberId, n, by) {
    var who = D.member(ctx.store.config, memberId) || { name: '?' };
    var task = (ctx.store.config.tasks || []).filter(function (t) { return t.id === taskId; })[0] || { title: 'Task' };
    n = Math.max(0, Math.round(+n || 0));
    if (!n) return Promise.resolve();
    return ctx.store.edit('activity', function (a) {
      D.setStatus(a, day, taskId, memberId, { state: 'missed', at: Date.now(), pts: -n });
      D.addPoints(a, memberId, -n, '✗ Not done: ' + task.title + ' (' + (by ? by.name : 'a grown-up') + ')');
    }, { who: by ? by.name : 'A grown-up', what: 'took ' + n + ' points from ' + who.name + ' for not doing \u201C' + task.title + '\u201D' });
  };
  // the points pill: red with a minus when below zero
  F.coin = function (pts, cls, extra) {
    var c = U.el('div', 'ph-coin' + (cls ? ' ' + cls : '') + (pts < 0 ? ' neg' : ''), (pts < 0 ? '⚠️ ' : PH.App.pointIcon() + ' ') + (pts < 0 ? '\u2212' + Math.abs(pts) : pts) + (extra || ''));
    if (pts < 0) c.title = 'Below zero: points were taken for tasks not done';
    return c;
  };

  // ── rewards ──
  F.redeem = function (ctx, member, reward, approver) {
    if (D.points(ctx.store.activity, member.id) < reward.cost) { ctx.toast(member.name + ' needs ' + reward.cost + ' points.'); return; }
    if (PH.streaks && PH.streaks.left(ctx.store.activity, member.id, reward) <= 0) { ctx.toast(member.name + ' has had ' + reward.name + ' ' + reward.perWeek + '× this week already.'); return; }
    return ctx.store.edit('activity', function (a) {
      D.addPoints(a, member.id, -reward.cost, '🎁 ' + reward.name + (approver ? ' (OK’d by ' + approver.name + ')' : ''));
      if (PH.streaks) PH.streaks.claim(a, member.id, reward.id);
      a.requests = (a.requests || []).filter(function (r) { return !(r.member === member.id && r.reward === reward.id); });
      // a screen-time reward: more minutes today, and any screen-time lock is lifted
      if (reward.screen > 0) {
        var day = D.dayKey(), b = a.screenBonus = a.screenBonus || {};
        Object.keys(b).sort().slice(0, -7).forEach(function (k) { delete b[k]; });
        b[day] = b[day] || {}; b[day][member.id] = (b[day][member.id] || 0) + +reward.screen;
        if (a.locks) delete a.locks[member.id];
      }
    }, { who: approver ? approver.name : member.name, what: 'gave ' + member.name + ' \u201C' + reward.name + '\u201D \u2212' + reward.cost }).then(function () {
      ctx.toast(member.name + ' gets: ' + reward.name + '!');
      ctx.fire('professorhome_reward', { member: member.name, reward: reward.name, cost: reward.cost });
    });
  };
  F.request = function (ctx, member, reward) {
    return ctx.store.edit('activity', function (a) {
      a.requests = a.requests || [];
      if (a.requests.some(function (r) { return r.member === member.id && r.reward === reward.id; })) return;
      a.requests.push({ id: D.id(), member: member.id, reward: reward.id, name: reward.name, cost: reward.cost, at: Date.now() });
    }, { who: member.name, what: 'asked for \u201C' + reward.name + '\u201D' }).then(function () { ctx.toast('Asked a grown-up for ' + reward.name); });
  };

  // ── one person's list for today, as a sheet over the screen ──
  F.taskSheet = function (ctx, member) {
    var back = U.el('div', 'ph-modal-back');
    var box = U.el('div', 'ph-modal parchment ph-sheet');
    back.appendChild(box);
    back.onclick = function (e) { if (e.target === back) close(); };
    var off; function close() { back.remove(); if (off) off(); }
    function draw() {
      var m = F.members(ctx).filter(function (x) { return x.id === member.id; })[0] || member;
      box.textContent = '';
      var head = U.el('div', 'ph-sheet-head');
      var p = D.progress(ctx.store.config, ctx.store.activity, m.id);
      head.appendChild(F.ring(ctx, m, 96, p.done, p.total));
      var t = U.el('div');
      t.appendChild(U.el('h2', null, m.name + '’s day'));
      var streak = D.streak(ctx.store.config, ctx.store.activity, m.id);
      t.appendChild(U.el('div', 'ph-sheet-sub', p.done + ' of ' + p.total + ' done · ' + (m.points < 0 ? '⚠️ \u2212' + Math.abs(m.points) : PH.App.pointIcon() + ' ' + m.points) + (streak > 1 ? ' · 🔥 ' + streak + ' days' : '')));
      head.appendChild(t);
      var x = U.el('button', 'ph-btn ghost small ph-close', '✕');
      x.onclick = close;
      head.appendChild(x);
      box.appendChild(head);
      box.appendChild(F.taskList(ctx, m));
      var shop = (ctx.store.config.settings || {}).shoppingList || 'shopping';
      if (PH.data.list(ctx.store.lists, shop)) box.appendChild(F.quickAdd(ctx, m, shop));
    }
    off = ctx.onData(draw);
    draw();
    document.body.appendChild(back);
  };

  // today's tasks for one person, grouped by part of the day, current part first
  F.taskList = function (ctx, m, opts) {
    opts = opts || {};
    var cfg = ctx.store.config, act = ctx.store.activity, day = D.dayKey();
    var list = U.el('div', 'ph-tasklist ph-scroll');
    var tasks = D.tasksFor(cfg, act, m.id, day);
    if (!tasks.length) { list.appendChild(U.el('p', 'ph-muted', opts.empty || 'Nothing to do today. Mischief managed!')); return list; }
    var now = D.partNow(), order = ['morning', 'afternoon', 'evening', 'any'];
    var start = order.indexOf(now);
    order = order.slice(start, 3).concat(['any']).concat(order.slice(0, start));
    var labels = {}; D.PARTS.forEach(function (p) { labels[p[0]] = p[1]; });
    var openFirst = function (a, b) {
      var sa = D.status(act, day, a.id, m.id), sb = D.status(act, day, b.id, m.id);
      return (sa ? 1 : 0) - (sb ? 1 : 0);
    };
    order.forEach(function (part) {
      var ts = tasks.filter(function (t) { return (t.part || 'any') === part; }).sort(openFirst);
      if (!ts.length) return;
      var isPast = order.indexOf(part) > order.indexOf('any');
      list.appendChild(U.el('div', 'ph-part' + (part === now ? ' now' : '') + (isPast ? ' past' : ''), part === now ? 'Now · ' + labels[part] : labels[part]));
      ts.forEach(function (t) {
        var st = D.status(act, day, t.id, m.id);
        var row = U.el('div', 'ph-task' + (st ? ' ' + st.state : ''));
        row.appendChild(U.el('span', 'ph-task-icon', U.icon(t.icon, '✨')));
        var name = U.el('span', 'ph-task-name', t.title);
        if (st && st.state === 'pending') name.appendChild(U.el('small', null, 'waiting for a grown-up'));
        if (st && st.state === 'missed') name.appendChild(U.el('small', 'late', 'not done · \u2212' + Math.abs(st.pts || 0) + ' points'));
        if ((t.repeat || {}).type === 'once' && t.repeat.date < day && !st) name.appendChild(U.el('small', 'late', 'overdue'));
        row.appendChild(name);
        if (st && st.state === 'done' && st.pts > (+t.points || 0)) row.appendChild(U.el('span', 'ph-task-pts bonus', '+' + st.pts + ' ' + PH.App.bonusIcon()));
        else if (+t.points) row.appendChild(U.el('span', 'ph-task-pts', '+' + t.points));
        var box = U.el('span', 'ph-tick');
        row.appendChild(box);
        row.onclick = function () {
          var r = F.toggleTask(ctx, t, m, day);
          if (r === 'done') F.burst(row, '+' + (t.points || 0) + ' ' + PH.App.pointIcon());
          if (r === 'pending') ctx.toast('Sent to a grown-up to check');
        };
        list.appendChild(row);
      });
    });
    return list;
  };

  // add to the shopping list as this person (logged, and their name goes in the item's notes)
  F.quickAdd = function (ctx, m, listId) {
    var form = U.el('form', 'ph-todo-add ph-quickadd');
    form.appendChild(U.el('span', 'ph-quickadd-label', '\uD83D\uDED2'));
    var input = U.el('input'); input.placeholder = 'Add to the shopping list\u2026';
    var b = U.el('button', 'ph-btn small', 'Add'); b.type = 'submit';
    form.appendChild(input); form.appendChild(b);
    form.onsubmit = function (e) {
      e.preventDefault();
      var v = input.value.trim(); if (!v) return;
      input.value = '';
      PH.lists.add(ctx, listId, v, m.name);
      ctx.toast(v + ' is on the list');
    };
    return form;
  };

  F.burst = function (el, text) {
    var s = U.el('span', 'ph-burst', text);
    el.appendChild(s);
    setTimeout(function () { s.remove(); }, 1500);
  };
})();

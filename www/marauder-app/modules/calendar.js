/* Family calendar, made for a wall screen: day, week, month and list views, every person in
 * their own colour, and "+ Event" right on the frame.
 * It reads and writes Home Assistant calendar entities, so Google Calendar (through HA's
 * Google Calendar integration), Local Calendar, CalDAV and others stay in sync both ways.
 * Colours: a person's own calendar (set on their profile), else their name in the event title
 * ("Riya: dentist"), else the calendar's colour.
 * Options: view ('week' | 'month' | 'day' | 'agenda'), compact (sidebar list), entities,
 *          days (list view), max, addTo (calendar for new events). */
(function () {
  'use strict';
  var U = MM.util, F = MM.family;
  var PALETTE = ['#8d2a24', '#1f4a7a', '#2f6b2a', '#8a5a12', '#5a2a7a', '#1f6b6b'];
  var VIEWS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['agenda', 'List']];

  function toDate(x) {
    if (!x) return null;
    if (x.dateTime) return new Date(x.dateTime);
    var p = (x.date || x).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function startOfDay(d) { d = new Date(d); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { d = new Date(d); d.setDate(d.getDate() + n); return d; }
  function startOfWeek(d) { d = startOfDay(d); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }   // Monday
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  // #rrggbb + alpha, a light tint of a person's colour (color-mix needs Chrome 111; the frame has 106)
  function tint(el, c) { el.style.setProperty('--c', c); el.style.setProperty('--cb', /^#[0-9a-f]{6}$/i.test(c) ? c + '2e' : 'rgba(0,0,0,.06)'); }
  function hhmm(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  MM.register('calendar', {
    label: 'Calendar',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'view', label: 'Starts in', type: 'select', choices: [['week', 'Week'], ['month', 'Month'], ['day', 'Day'], ['agenda', 'List']] },
      { key: 'compact', label: 'Small list (for a side column)', type: 'bool' },
      { key: 'entities', label: 'Calendars (none = all)', type: 'entities', domain: 'calendar' },
      { key: 'addTo', label: 'New events go in', type: 'entity', domain: 'calendar' },
      { key: 'days', label: 'Days in the list', type: 'number' },
      { key: 'max', label: 'Most events in the list', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      var compact = !!cfg.compact;
      var view = compact ? 'agenda' : (cfg.view || 'week');
      var anchor = startOfDay(new Date());
      var hidden = {};              // member id or calendar id switched off with the chips
      var events = [], loadedKey = null, busy = false;
      el.classList.toggle('compact', compact);

      function calendars() {
        if (cfg.entities && cfg.entities.length) return cfg.entities;
        return Object.keys(ctx.states).filter(function (id) { return id.indexOf('calendar.') === 0; }).sort();
      }
      function members() { return ctx.store ? F.members(ctx) : []; }

      // who an event belongs to (for its colour)
      function owner(e) {
        var ms = members();
        var m = ms.filter(function (x) { return (x.calendars || []).indexOf(e.cal) >= 0; })[0];
        if (!m) {
          var t = (e.title || '').toLowerCase();
          m = ms.filter(function (x) { return x.name && new RegExp('(^|\\W)' + x.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\W|$)').test(t); })[0];
        }
        return m || null;
      }
      function colorOf(e) {
        var m = owner(e);
        if (m) return m.color;
        if (cfg.colors && cfg.colors[e.cal]) return cfg.colors[e.cal];
        return PALETTE[calendars().indexOf(e.cal) % PALETTE.length] || PALETTE[0];
      }
      function visible(e) {
        var m = owner(e);
        return !(m ? hidden[m.id] : hidden[e.cal]);
      }

      function range() {
        if (view === 'day') return [anchor, addDays(anchor, 1)];
        if (view === 'week') { var s = startOfWeek(anchor); return [s, addDays(s, 7)]; }
        if (view === 'month') {
          var f = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
          var s2 = startOfWeek(f);
          return [s2, addDays(s2, 42)];
        }
        var t = startOfDay(new Date());
        return [t, addDays(t, cfg.days || (compact ? 7 : 21))];
      }

      function load(force) {
        var r = range(), key = view + r[0].toISOString() + calendars().join();
        if (!force && key === loadedKey) { draw(); return; }
        if (busy) return;
        var ids = calendars();
        if (!ids.length) { events = []; loadedKey = key; draw(); return; }
        busy = true;
        var q = '?start=' + encodeURIComponent(r[0].toISOString()) + '&end=' + encodeURIComponent(r[1].toISOString());
        Promise.all(ids.map(function (id) {
          return ctx.conn.fetchJSON('/api/calendars/' + id + q).then(function (evs) {
            return evs.map(function (e) {
              return { cal: id, title: e.summary, start: toDate(e.start), end: toDate(e.end),
                       allDay: !(e.start && e.start.dateTime), where: e.location, about: e.description };
            });
          }).catch(function (err) { console.warn(id, err); return []; });
        })).then(function (lists) {
          busy = false;
          loadedKey = key;
          events = [].concat.apply([], lists).sort(function (a, b) { return a.start - b.start || (b.allDay - a.allDay); });
          draw();
        });
      }

      function on(day) {
        var d0 = startOfDay(day), d1 = addDays(d0, 1);
        return events.filter(function (e) { return visible(e) && e.start < d1 && e.end > d0; });
      }

      // ── drawing ──
      function draw() {
        el.textContent = '';
        if (compact) { drawHead(true); drawAgenda(); return; }
        drawHead(false);
        drawChips();
        ({ day: drawDay, week: drawWeek, month: drawMonth, agenda: drawAgenda })[view]();
      }

      function drawHead(small) {
        var h = U.el('div', 'cal-head');
        var title = U.el('h2', 'mm-title cal-title');
        if (small) title.textContent = cfg.title || 'Coming up';
        else if (view === 'day') title.textContent = anchor.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' });
        else if (view === 'week') { var s = startOfWeek(anchor), e = addDays(s, 6); title.textContent = s.toLocaleDateString(ctx.locale, { day: 'numeric', month: 'short' }) + ' – ' + e.toLocaleDateString(ctx.locale, { day: 'numeric', month: 'short', year: 'numeric' }); }
        else if (view === 'month') title.textContent = anchor.toLocaleDateString(ctx.locale, { month: 'long', year: 'numeric' });
        else title.textContent = cfg.title || 'Coming up';
        h.appendChild(title);
        if (!small) {
          var nav = U.el('div', 'cal-nav');
          if (view !== 'agenda') {
            nav.appendChild(b('‹', function () { step(-1); }));
            nav.appendChild(b('Today', function () { anchor = startOfDay(new Date()); load(); }, 'cal-today'));
            nav.appendChild(b('›', function () { step(1); }));
          }
          var vs = U.el('div', 'cal-views');
          VIEWS.forEach(function (v) { vs.appendChild(b(v[1], function () { view = v[0]; load(); }, view === v[0] ? 'on' : '')); });
          nav.appendChild(vs);
          nav.appendChild(b('+ Event', addEvent, 'cal-add'));
          h.appendChild(nav);
        }
        el.appendChild(h);
      }
      function b(text, fn, cls) { var x = U.el('button', 'cal-btn ' + (cls || ''), text); x.onclick = fn; return x; }
      function step(n) {
        if (view === 'day') anchor = addDays(anchor, n);
        else if (view === 'week') anchor = addDays(anchor, 7 * n);
        else anchor = new Date(anchor.getFullYear(), anchor.getMonth() + n, 1);
        load();
      }

      function drawChips() {
        var row = U.el('div', 'cal-chips');
        var ms = members();
        ms.forEach(function (m) {
          var c = U.el('button', 'cal-chip' + (hidden[m.id] ? ' off' : ''));
          tint(c, m.color);
          c.appendChild(F.avatar(ctx, m, 28));
          c.appendChild(U.el('span', null, m.name));
          c.onclick = function () { hidden[m.id] = !hidden[m.id]; draw(); };
          row.appendChild(c);
        });
        if (ms.length) el.appendChild(row);
      }

      function evChip(e, showTime) {
        var c = U.el('button', 'cal-ev' + (e.allDay ? ' allday' : ''));
        tint(c, colorOf(e));
        if (showTime && !e.allDay) c.appendChild(U.el('span', 'cal-ev-time', U.time(e.start, ctx.locale, ctx.hour12)));
        c.appendChild(U.el('span', 'cal-ev-title', e.title || '(no title)'));
        c.onclick = function (ev) { ev.stopPropagation(); details(e); };
        return c;
      }

      function drawWeek() {
        var s = startOfWeek(anchor), today = startOfDay(new Date());
        var grid = U.el('div', 'cal-week');
        for (var i = 0; i < 7; i++) {
          var d = addDays(s, i);
          var col = U.el('div', 'cal-col' + (+d === +today ? ' today' : '') + (d < today ? ' past' : ''));
          var hd = U.el('div', 'cal-colhead');
          hd.appendChild(U.el('span', 'cal-dow', d.toLocaleDateString(ctx.locale, { weekday: 'short' })));
          hd.appendChild(U.el('span', 'cal-dom', String(d.getDate())));
          col.appendChild(hd);
          var list = U.el('div', 'cal-collist mm-scroll');
          on(d).forEach(function (e) { list.appendChild(evChip(e, true)); });
          col.appendChild(list);
          (function (day) { col.onclick = function () { anchor = day; view = 'day'; load(); }; })(d);
          grid.appendChild(col);
        }
        el.appendChild(grid);
      }

      function drawMonth() {
        var r = range(), today = startOfDay(new Date()), month = anchor.getMonth();
        var grid = U.el('div', 'cal-month');
        for (var w = 0; w < 7; w++) grid.appendChild(U.el('div', 'cal-mdow', addDays(r[0], w).toLocaleDateString(ctx.locale, { weekday: 'short' })));
        for (var i = 0; i < 42; i++) {
          var d = addDays(r[0], i);
          var cell = U.el('div', 'cal-mday' + (d.getMonth() !== month ? ' other' : '') + (+d === +today ? ' today' : ''));
          cell.appendChild(U.el('span', 'cal-mnum', String(d.getDate())));
          var evs = on(d);
          evs.slice(0, 3).forEach(function (e) { cell.appendChild(evChip(e, false)); });
          if (evs.length > 3) cell.appendChild(U.el('span', 'cal-more', '+' + (evs.length - 3) + ' more'));
          (function (day) { cell.onclick = function () { anchor = day; view = 'day'; load(); }; })(d);
          grid.appendChild(cell);
        }
        el.appendChild(grid);
      }

      function drawDay() {
        var evs = on(anchor);
        var all = evs.filter(function (e) { return e.allDay; }), timed = evs.filter(function (e) { return !e.allDay; });
        if (all.length) {
          var a = U.el('div', 'cal-allday');
          all.forEach(function (e) { a.appendChild(evChip(e, false)); });
          el.appendChild(a);
        }
        var first = 7, last = 22;
        timed.forEach(function (e) { first = Math.min(first, e.start.getHours()); last = Math.max(last, Math.min(24, e.end.getHours() + 1)); });
        var wrap = U.el('div', 'cal-day mm-scroll');
        var body = U.el('div', 'cal-daybody');
        var hours = last - first;
        body.style.height = Math.max(hours * 64, 300) + 'px';
        for (var h = first; h < last; h++) {
          var line = U.el('div', 'cal-hour', new Date(2000, 0, 1, h).toLocaleTimeString(ctx.locale, { hour: 'numeric', hour12: ctx.hour12 }));
          line.style.top = ((h - first) / hours * 100) + '%';
          body.appendChild(line);
        }
        // side-by-side columns for overlapping events
        var cols = [];
        timed.forEach(function (e) {
          var c = 0;
          while (cols[c] && cols[c] > e.start) c++;
          cols[c] = e.end; e._col = c;
        });
        var n = Math.max(1, cols.length);
        var day0 = +anchor;
        timed.forEach(function (e) {
          var s = Math.max(0, (e.start - day0) / 3600000 - first), en = Math.min(hours, (e.end - day0) / 3600000 - first);
          var blk = evChip(e, true);
          blk.classList.add('cal-block');
          blk.style.top = (s / hours * 100) + '%';
          blk.style.height = Math.max(3, (en - s) / hours * 100) + '%';
          blk.style.left = 'calc(70px + (100% - 76px) * ' + (e._col / n) + ')';
          blk.style.width = 'calc((100% - 76px) / ' + n + ' - 4px)';
          if (e.where) blk.appendChild(U.el('small', null, e.where));
          body.appendChild(blk);
        });
        if (U.sameDay(anchor, new Date())) {
          var now = new Date(), pos = (now.getHours() + now.getMinutes() / 60 - first) / hours;
          if (pos > 0 && pos < 1) { var nl = U.el('div', 'cal-now'); nl.style.top = (pos * 100) + '%'; body.appendChild(nl); }
        }
        wrap.appendChild(body);
        el.appendChild(wrap);
        if (!evs.length) el.appendChild(U.el('p', 'mm-muted', 'Nothing planned.'));
      }

      function drawAgenda() {
        var list = U.el('div', 'mm-cal-list mm-scroll');
        var now = new Date(), max = cfg.max || (compact ? 6 : 60);
        var evs = events.filter(function (e) { return visible(e) && e.end > now; }).slice(0, max);
        if (!evs.length) list.appendChild(U.el('p', 'mm-muted', 'Nothing planned. Mischief managed.'));
        var lastDay = null;
        evs.forEach(function (e) {
          var day = e.start < now ? now : e.start, key = day.toDateString();
          if (key !== lastDay) { list.appendChild(U.el('div', 'mm-cal-day', U.dayLabel(day, ctx.locale))); lastDay = key; }
          var row = U.el('div', 'mm-cal-ev');
          row.style.borderLeftColor = colorOf(e);
          row.appendChild(U.el('span', 'mm-cal-time', e.allDay ? 'All day' : U.time(e.start, ctx.locale, ctx.hour12)));
          var body = U.el('span', 'mm-cal-what', e.title || '(no title)');
          var m = owner(e);
          if (m || e.where) body.appendChild(U.el('small', null, [m && m.name, e.where].filter(Boolean).join(' · ')));
          row.appendChild(body);
          row.onclick = function () { details(e); };
          list.appendChild(row);
        });
        el.appendChild(list);
      }

      function details(e) {
        var when = e.allDay ? U.dayLabel(e.start, ctx.locale) + ' · all day'
          : U.dayLabel(e.start, ctx.locale) + ' · ' + U.time(e.start, ctx.locale, ctx.hour12) + ' – ' + U.time(e.end, ctx.locale, ctx.hour12);
        var calName = U.name(ctx.state(e.cal), e.cal);
        ctx.ask(e.title || '(no title)', [when, e.where, calName, e.about].filter(Boolean).join('\n'), [{ label: 'Close', value: 1, cls: 'ghost' }]);
      }

      // ── + Event ──
      function addEvent() {
        var ids = calendars();
        if (!ids.length) { ctx.toast('Add a calendar in Home Assistant first (Google Calendar or Local Calendar).'); return; }
        var back = U.el('div', 'mm-modal-back');
        var box = U.el('form', 'mm-modal parchment cal-form');
        box.appendChild(U.el('h2', null, 'New event'));
        var title = U.el('input'); title.placeholder = 'What’s happening?';
        var date = U.el('input'); date.type = 'date'; date.value = iso(view === 'agenda' ? new Date() : anchor);
        var allDay = U.el('input'); allDay.type = 'checkbox';
        var start = U.el('input'); start.type = 'time'; start.value = '09:00';
        var end = U.el('input'); end.type = 'time'; end.value = '10:00';
        var where = U.el('input'); where.placeholder = 'Where (optional)';
        var who = [], faces = U.el('div', 'cal-chips');
        var cal = U.el('select');
        var def = cfg.addTo || (ctx.store && (ctx.store.config.settings || {}).familyCalendar) || ids[0];
        ids.forEach(function (id) { var o = U.el('option', null, U.name(ctx.state(id), id)); o.value = id; if (id === def) o.selected = true; cal.appendChild(o); });
        members().forEach(function (m) {
          var c = U.el('button', 'cal-chip off'); c.type = 'button';
          tint(c, m.color);
          c.appendChild(F.avatar(ctx, m, 28)); c.appendChild(U.el('span', null, m.name));
          c.onclick = function () {
            var i = who.indexOf(m); if (i >= 0) who.splice(i, 1); else who.push(m);
            c.classList.toggle('off', i >= 0);
            // one person with their own calendar: put it there
            if (who.length === 1 && (who[0].calendars || [])[0] && ids.indexOf(who[0].calendars[0]) >= 0) cal.value = who[0].calendars[0];
          };
          faces.appendChild(c);
        });
        function line(label, inp) { var l = U.el('label', 'cal-line'); l.appendChild(U.el('span', null, label)); l.appendChild(inp); return l; }
        box.appendChild(line('Title', title));
        box.appendChild(line('Who', faces));
        var times = U.el('div', 'cal-times');
        times.appendChild(line('Day', date));
        var ad = line('All day', allDay); ad.classList.add('cal-check');
        times.appendChild(ad);
        var st = line('From', start), en = line('To', end);
        times.appendChild(st); times.appendChild(en);
        box.appendChild(times);
        allDay.onchange = function () { st.style.display = en.style.display = allDay.checked ? 'none' : ''; };
        box.appendChild(line('Where', where));
        box.appendChild(line('Calendar', cal));
        var row = U.el('div', 'mm-modal-buttons');
        var save = U.el('button', 'mm-btn', 'Add event'); save.type = 'submit';
        var cancel = U.el('button', 'mm-btn ghost', 'Cancel'); cancel.type = 'button';
        cancel.onclick = function () { back.remove(); };
        row.appendChild(save); row.appendChild(cancel);
        box.appendChild(row);
        box.onsubmit = function (ev) {
          ev.preventDefault();
          var t = title.value.trim();
          if (!t) { title.focus(); return; }
          var summary = who.length === 1 && !(who[0].calendars || []).length ? who[0].name + ': ' + t : t;
          var data = { summary: summary };
          if (where.value.trim()) data.location = where.value.trim();
          if (who.length > 1) data.description = 'For ' + who.map(function (m) { return m.name; }).join(', ');
          if (allDay.checked) { data.start_date = date.value; data.end_date = iso(addDays(new Date(date.value + 'T12:00'), 1)); }
          else {
            if (end.value <= start.value) { ctx.toast('The end is before the start'); return; }
            data.start_date_time = date.value + ' ' + start.value + ':00'; data.end_date_time = date.value + ' ' + end.value + ':00';
          }
          save.disabled = true;
          ctx.call('calendar', 'create_event', data, { entity_id: cal.value }).then(function () {
            back.remove();
            ctx.toast('Added to ' + U.name(ctx.state(cal.value), cal.value));
            if (ctx.store) ctx.store.log('Frame', 'added event “' + summary + '” on ' + date.value);
            anchor = startOfDay(new Date(date.value + 'T12:00'));
            load(true);
          }, function () { save.disabled = false; });
        };
        back.appendChild(box);
        back.onclick = function (e) { if (e.target === back) back.remove(); };
        document.body.appendChild(back);
        title.focus();
      }

      // refresh: every 10 min, at midnight, and when a calendar entity changes (an event starts or ends)
      ctx.every(function () { load(true); }, 10 * 60000);
      var today = new Date().getDate();
      ctx.every(function () { if (new Date().getDate() !== today) { today = new Date().getDate(); anchor = startOfDay(new Date()); load(true); } }, 60000);
      if (ctx.onData) ctx.onData(function () { draw(); });
      if (Object.keys(ctx.states).length) load(true); else draw();
      var started = !!Object.keys(ctx.states).length;
      return {
        update: function (ch) {
          if (!started) { started = true; load(true); return; }
          if (ch.some(function (id) { return id.indexOf('calendar.') === 0; })) load(true);
        }
      };
    }
  });
})();

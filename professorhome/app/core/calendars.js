/* Calendar sources for the calendar module, all through the app server (no Home Assistant):
 *   local    events kept on the server (the "events" document)
 *   google   a Google calendar, signed in on the server with the family's own Google key
 *   outlook  an Outlook / Microsoft 365 calendar (Microsoft Graph, signed in on the server)
 * config.calendars = [{ id, type, name, color, gid (Google or Outlook calendar id), writable }]
 * Events come back as { id, cal, title, start: Date, end: Date, allDay, where, about, src }. */
(function () {
  'use strict';
  var D = PH.data;
  var TZ = (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return 'UTC'; } })();

  function parse(x) {
    if (!x) return null;
    if (/^\d{4}-\d\d-\d\d$/.test(x)) { var p = x.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return new Date(x);
  }
  function norm(e, src) {
    return { id: e.id, cal: src.id, title: e.summary || '', start: parse(e.start), end: parse(e.end), allDay: !!e.allDay,
             where: e.location || '', about: e.description || '', recurring: !!e.recurring, src: src };
  }

  var C = PH.cal = {
    sources: function (ctx) {
      var list = (ctx.store.config.calendars && ctx.store.config.calendars.length) ? ctx.store.config.calendars : [{ id: 'local', type: 'local', name: 'Family' }];
      return list.map(function (s) { return Object.assign({ writable: s.type === 'local' }, s); });
    },
    source: function (ctx, id) { return C.sources(ctx).filter(function (s) { return s.id === id; })[0]; },

    fetch: function (ctx, src, start, end) {
      if (src.type === 'local') {
        var evs = ((ctx.store.events && ctx.store.events.list) || []).map(function (e) { return norm(e, src); });
        return Promise.resolve(evs.filter(function (e) { return e.end > start && e.start < end; }));
      }
      if (src.type === 'google' || src.type === 'outlook') {
        return ctx.server[src.type]('events', src.gid, start, end).then(function (evs) { return evs.map(function (e) { return norm(e, src); }); });
      }
      return Promise.resolve([]);
    },

    // ev: { summary, start, end (ISO, or YYYY-PH-DD for all-day, end exclusive), allDay, location, description }
    create: function (ctx, srcId, ev, who) {
      var src = C.source(ctx, srcId);
      if (!src) return Promise.reject(new Error('No such calendar'));
      var log = { who: who || 'Frame', what: 'added “' + ev.summary + '” to ' + src.name };
      if (src.type === 'local') return ctx.store.edit('events', function (d) { d.list = d.list || []; d.list.push(Object.assign({ id: D.id() }, ev)); }, log);
      ev.timeZone = TZ;
      return ctx.server[src.type]('create', Object.assign({ cal: src.gid }, ev)).then(function (r) { ctx.store.log(log.who, log.what); return r; });
    },
    update: function (ctx, e, ev, who) {
      var src = e.src, log = { who: who || 'Frame', what: 'changed “' + ev.summary + '” in ' + src.name };
      if (src.type === 'local') return ctx.store.edit('events', function (d) { (d.list || []).forEach(function (x) { if (x.id === e.id) Object.assign(x, ev); }); }, log);
      ev.timeZone = TZ;
      return ctx.server[src.type]('update', src.gid, e.id, ev).then(function (r) { ctx.store.log(log.who, log.what); return r; });
    },
    remove: function (ctx, e, who) {
      var src = e.src, log = { who: who || 'Frame', what: 'deleted “' + e.title + '” from ' + src.name };
      if (src.type === 'local') return ctx.store.edit('events', function (d) { d.list = (d.list || []).filter(function (x) { return x.id !== e.id; }); }, log);
      return ctx.server[src.type]('remove', src.gid, e.id).then(function (r) { ctx.store.log(log.who, log.what); return r; });
    }
  };
})();

/* A small iCalendar (.ics) reader, enough for bin collection calendars from councils and calendar apps.
 * PH.ics.parse(text) -> [{ d: 'YYYY-MM-DD', t: title, r?: repeat rule, x?: ['YYYY-MM-DD' skipped days] }]
 * PH.ics.expand(events, from, to) -> [{ day: 'YYYY-MM-DD', title }] for every occurrence in [from, to]
 * Repeat rules: DAILY / WEEKLY (BYDAY) / MONTHLY (BYMONTHDAY, or BYDAY like 2TU, -1FR) / YEARLY, with
 * INTERVAL, COUNT and UNTIL; EXDATE and moved occurrences (RECURRENCE-ID) are respected.
 * Works in the browser (Chrome 106) and in Node (module.exports) for tests. */
(function (root) {
  'use strict';
  var WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }

  // "20261222", "20261222T070000", "20261222T070000Z" -> 'YYYY-MM-DD' (UTC times turned into the local day)
  function dayOf(v) {
    var m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec((v || '').trim());
    if (!m) return null;
    if (m[7]) return key(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))));
    return m[1] + '-' + m[2] + '-' + m[3];
  }
  function unescapeText(s) {
    return s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim();
  }

  function parse(text) {
    // unfold lines: a line starting with a space or tab carries on the one before
    var lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    var out = [], ev = null, moved = {}, depth = 0;
    lines.forEach(function (line) {
      if (/^BEGIN:VEVENT/i.test(line)) { ev = { x: [] }; depth = 0; return; }
      if (!ev) return;
      if (/^BEGIN:/i.test(line)) { depth++; return; }            // a VALARM inside the event
      if (/^END:VEVENT/i.test(line)) {
        if (ev.cancelled || !ev.d) { ev = null; return; }
        if (ev.rid) { (moved[ev.uid] = moved[ev.uid] || []).push(ev.rid); delete ev.r; }
        out.push(ev); ev = null; return;
      }
      if (/^END:/i.test(line)) { depth = Math.max(0, depth - 1); return; }
      if (depth) return;
      var i = line.indexOf(':');
      if (i < 0) return;
      var name = line.slice(0, i).split(';')[0].toUpperCase(), val = line.slice(i + 1);
      if (name === 'DTSTART') ev.d = dayOf(val);
      else if (name === 'SUMMARY') ev.t = unescapeText(val);
      else if (name === 'UID') ev.uid = val.trim();
      else if (name === 'RRULE') ev.r = rule(val);
      else if (name === 'EXDATE') val.split(',').forEach(function (v) { var d = dayOf(v); if (d) ev.x.push(d); });
      else if (name === 'RECURRENCE-ID') ev.rid = dayOf(val);
      else if (name === 'STATUS' && /CANCELLED/i.test(val)) ev.cancelled = true;
    });
    // a moved or changed occurrence replaces that day of the repeating event it belongs to
    return out.map(function (e) {
      var r = { d: e.d, t: e.t || '' };
      if (e.r) r.r = e.r;
      var x = e.x.concat(e.r && e.uid && moved[e.uid] ? moved[e.uid] : []);
      if (x.length) r.x = x;
      return r;
    });
  }

  function rule(v) {
    var r = {};
    v.split(';').forEach(function (p) {
      var kv = p.split('='), k = (kv[0] || '').toUpperCase(), val = kv[1] || '';
      if (k === 'FREQ') r.f = val.toUpperCase();
      else if (k === 'INTERVAL') r.i = Math.max(1, +val || 1);
      else if (k === 'COUNT') r.c = +val || undefined;
      else if (k === 'UNTIL') r.u = dayOf(val);
      else if (k === 'BYDAY') r.bd = val.toUpperCase().split(',');
      else if (k === 'BYMONTHDAY') r.bm = val.split(',').map(Number);
    });
    return /^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(r.f) ? r : undefined;
  }

  // the day in month (year y, month m) for "2TU" / "-1FR"; null if there is none (e.g. a 5th Monday)
  function nthWeekday(y, m, spec) {
    var mm = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(spec);
    if (!mm) return null;
    var n = mm[1] ? +mm[1] : 0, wd = WD[mm[2]], days = [];
    for (var d = new Date(y, m, 1); d.getMonth() === m; d = addDays(d, 1)) if (d.getDay() === wd) days.push(new Date(d));
    if (!n) return days;                                        // every such weekday that month
    var pick = n > 0 ? days[n - 1] : days[days.length + n];
    return pick ? [pick] : [];
  }

  // every day the event happens, in order (stops at `to`, the rule's end, or a safety cap)
  function occurrences(e, to) {
    var start = fromKey(e.d), r = e.r, list = [];
    if (!r) return [start];
    var until = r.u ? fromKey(r.u) : null, end = until && until < to ? until : to;
    var count = 0, step = r.i || 1, guard = 0;
    function take(d) {
      if (d < start) return true;
      if (d > end || (r.c && count >= r.c)) return false;
      count++; list.push(d); return true;
    }
    if (r.f === 'DAILY') {
      for (var d = start; guard++ < 20000; d = addDays(d, step)) if (!take(d)) break;
    } else if (r.f === 'WEEKLY') {
      var wds = (r.bd || []).map(function (s) { return WD[s.replace(/^[+-]?\d+/, '')]; }).filter(function (x) { return x != null; });
      if (!wds.length) wds = [start.getDay()];
      wds.sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); });  // Monday first (WKST=MO)
      var monday = addDays(start, -((start.getDay() + 6) % 7)), go = true;
      for (var w = monday; go && guard++ < 5000; w = addDays(w, 7 * step)) {
        for (var k = 0; k < wds.length; k++) { if (!take(addDays(w, (wds[k] + 6) % 7))) { go = false; break; } }
      }
    } else if (r.f === 'MONTHLY') {
      var go2 = true;
      for (var mi = 0; go2 && guard++ < 2000; mi += step) {
        var y = start.getFullYear(), m = start.getMonth() + mi, first = new Date(y, m, 1);
        if (first > end) break;
        var days = [];
        if (r.bd) r.bd.forEach(function (s) { days = days.concat(nthWeekday(first.getFullYear(), first.getMonth(), s) || []); });
        else (r.bm || [start.getDate()]).forEach(function (n) {
          var last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), dd = n < 0 ? last + n + 1 : n;
          if (dd >= 1 && dd <= last) days.push(new Date(first.getFullYear(), first.getMonth(), dd));
        });
        days.sort(function (a, b) { return a - b; });
        for (var j = 0; j < days.length; j++) if (!take(days[j])) { go2 = false; break; }
      }
    } else if (r.f === 'YEARLY') {
      for (var yi = 0; guard++ < 200; yi += step) {
        var yd = new Date(start.getFullYear() + yi, start.getMonth(), start.getDate());
        if (yd.getMonth() !== start.getMonth()) continue;          // 29 February
        if (!take(yd)) break;
      }
    }
    return list;
  }

  function expand(events, from, to) {
    var out = [], fk = key(from);
    (events || []).forEach(function (e) {
      if (!e || !e.d) return;
      var skip = e.x || [];
      occurrences(e, to).forEach(function (d) {
        var k = key(d);
        if (k >= fk && d <= to && skip.indexOf(k) < 0) out.push({ day: k, title: e.t || '' });
      });
    });
    return out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
  }

  var api = { parse: parse, expand: expand, dayOf: dayOf };
  if (root.PH) root.PH.ics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

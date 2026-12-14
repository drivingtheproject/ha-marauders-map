/* Leaving home: one look before everyone goes out. Lists what Home Assistant says is still open, on or
 * unlocked: doors and windows, lights, locks, the garage, the TV, the robot vacuum. "All off" turns off the
 * lights and the TV (and runs a script of yours, if set). Locks are only shown, never unlocked or locked by a tap
 * here unless you say so. Options: title, exclude (entity ids, comma separated), script (run by All off),
 * lockToo (All off also locks the locks). */
(function () {
  'use strict';
  var U = PH.util;
  var GROUPS = [
    ['open', '🚪', 'Open doors and windows'],
    ['light', '💡', 'Lights on'],
    ['lock', '🔓', 'Unlocked'],
    ['garage', '🚗', 'Garage open'],
    ['media', '📺', 'Still playing'],
    ['vacuum', '🤖', 'Robot vacuum'],
    ['climate', '🔥', 'Heating or cooling on']
  ];
  function classify(id, st) {
    var d = id.split('.')[0], a = st.attributes || {}, dc = a.device_class || '';
    if (d === 'binary_sensor' && /^(door|window|opening|garage_door)$/.test(dc) && st.state === 'on') return dc === 'garage_door' ? 'garage' : 'open';
    if (d === 'cover' && /^(garage|gate|door)$/.test(dc) && st.state !== 'closed') return 'garage';
    if (d === 'light' && st.state === 'on') return 'light';
    if (d === 'lock' && st.state === 'unlocked') return 'lock';
    if (d === 'media_player' && /^(playing|on)$/.test(st.state)) return 'media';
    if (d === 'vacuum' && /^(cleaning|returning)$/.test(st.state)) return 'vacuum';
    if (d === 'climate' && st.state !== 'off' && /heating|cooling/.test(a.hvac_action || '')) return 'climate';
    return null;
  }
  PH.leavingCheck = function (ctx, exclude) {
    var out = {};
    Object.keys(ctx.states).forEach(function (id) {
      if (exclude.indexOf(id) >= 0) return;
      var g = classify(id, ctx.states[id]);
      if (g) (out[g] = out[g] || []).push(id);
    });
    return out;
  };

  PH.register('leaving', {
    label: 'Leaving home check',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'exclude', label: 'Leave out (entity ids, comma separated)', type: 'text' },
      { key: 'script', label: 'All off also runs (a script or scene)', type: 'entity', domains: ['script', 'scene'] },
      { key: 'lockToo', label: 'All off also locks the locks', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-leaving');
      var exclude = String(cfg.exclude || '').split(/[\s,]+/).filter(Boolean);
      function draw() {
        el.textContent = '';
        var head = U.el('div', 'lv-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || '👋 Leaving home?'));
        el.appendChild(head);
        if (!ctx.hass) { el.appendChild(U.el('p', 'ph-muted', 'Needs Home Assistant (🔑 → Connections).')); return; }
        var res = PH.leavingCheck(ctx, exclude), any = false;
        var list = U.el('div', 'lv-list ph-scroll');
        GROUPS.forEach(function (g) {
          var ids = res[g[0]];
          if (!ids) return;
          any = true;
          var sec = U.el('div', 'lv-group');
          sec.appendChild(U.el('div', 'lv-gtitle', g[1] + ' ' + g[2] + ' · ' + ids.length));
          var chips = U.el('div', 'lv-chips');
          ids.forEach(function (id) {
            var c = U.el('button', 'lv-chip', U.name(ctx.states[id], id));
            c.onclick = function () { tap(id, g[0]); };
            chips.appendChild(c);
          });
          sec.appendChild(chips);
          list.appendChild(sec);
        });
        var ok = U.el('div', 'lv-ok' + (any ? '' : ' all'), any ? '' : '✅ All closed and off. Have a good day!');
        if (!any) { el.appendChild(ok); return; }
        el.appendChild(list);
        var off = U.el('button', 'ph-btn lv-off', '🌙 All off');
        off.onclick = function () { allOff(res); };
        el.appendChild(off);
      }
      function tap(id, g) {
        var d = id.split('.')[0];
        if (g === 'light' || g === 'media') return ctx.call('homeassistant', 'turn_off', {}, { entity_id: id });
        if (g === 'lock') return ctx.ask('Lock ' + U.name(ctx.states[id], id) + '?', '', [{ label: '🔒 Lock it', value: 'y' }, { label: 'Leave it', value: null, cls: 'ghost' }]).then(function (v) { if (v) ctx.call('lock', 'lock', {}, { entity_id: id }); });
        if (g === 'vacuum') return ctx.call('vacuum', 'return_to_base', {}, { entity_id: id });
        if (g === 'garage' && d === 'cover') return ctx.call('cover', 'close_cover', {}, { entity_id: id });
        ctx.toast('Close ' + U.name(ctx.states[id], id) + ' by hand');
      }
      function allOff(res) {
        var jobs = (res.light || []).concat(res.media || []).map(function (id) { return ctx.call('homeassistant', 'turn_off', {}, { entity_id: id }, false, true); });
        if (cfg.lockToo) (res.lock || []).forEach(function (id) { jobs.push(ctx.call('lock', 'lock', {}, { entity_id: id }, false, true)); });
        if (cfg.script) jobs.push(ctx.call(cfg.script.split('.')[0], 'turn_on', {}, { entity_id: cfg.script }, false, true));
        Promise.all(jobs.map(function (p) { return p.catch(function () {}); })).then(function () {
          ctx.toast('🌙 ' + jobs.length + ' things turned off' + ((res.open || []).length ? '. Still open: ' + res.open.map(function (id) { return U.name(ctx.states[id], id); }).join(', ') : ''));
          ctx.store.edit('activity', function () {}, { who: ctx.me ? ctx.me.name : 'Someone', what: 'turned everything off (leaving home)' });
        });
      }
      draw();
      var t = null;
      return { update: function () { clearTimeout(t); t = setTimeout(draw, 300); } };
    }
  });
})();

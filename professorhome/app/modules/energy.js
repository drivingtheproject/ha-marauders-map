/* Energy today: how much power the house is using right now, the solar panels' share, today's total and
 * cost, with a line of the last hours. Reads Home Assistant sensors you pick (W or kW, kWh, money).
 * The line is kept on this screen (it fills in while the screen is on). Optional glow on the Marauder's Map:
 * the map's bar shows ⚡ now when the map card has its "energy" sensor set.
 * Options: title, power (sensor, W/kW), solar (sensor, W/kW), today (sensor, kWh), cost (sensor, money today),
 * high (W that counts as "a lot", 3000), solarToday (sensor, kWh made today), battery (sensor, %).
 * 3.40: sensors left empty here come from the house's own in 🔑 → ✨ Wall features → Energy (settings.energy),
 * so the card can be dropped on any page without picking them again. */
(function () {
  'use strict';
  var U = PH.util;
  function watts(st) {
    if (!st) return null;
    var v = parseFloat(st.state);
    if (!isFinite(v)) return null;
    return /^kW/i.test(String((st.attributes || {}).unit_of_measurement || '')) ? v * 1000 : v;
  }
  function fmtW(w) { return w == null ? '–' : Math.abs(w) >= 1000 ? (w / 1000).toFixed(w >= 10000 ? 0 : 1) + ' kW' : Math.round(w) + ' W'; }
  PH.energyWatts = watts; PH.fmtWatts = fmtW;

  PH.register('energy', {
    label: 'Energy today',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'power', label: 'Power used now (W or kW)', type: 'entity', domain: 'sensor' },
      { key: 'solar', label: 'Solar power now (optional)', type: 'entity', domain: 'sensor' },
      { key: 'today', label: 'Energy used today, kWh (optional)', type: 'entity', domain: 'sensor' },
      { key: 'cost', label: 'Cost today (optional)', type: 'entity', domain: 'sensor' },
      { key: 'solarToday', label: 'Solar made today, kWh (optional)', type: 'entity', domain: 'sensor' },
      { key: 'battery', label: 'Home battery % (optional)', type: 'entity', domain: 'sensor' },
      { key: 'high', label: 'Watts that count as a lot', type: 'number' }
    ],
    create: function (el, own, ctx) {
      el.classList.add('ph-energy');
      // the card's own sensors win; the empty ones come from the house's (🔑 → ✨ Wall features)
      var cfg = Object.assign({}, ((ctx.store.config.settings || {}).energy) || {});
      Object.keys(own || {}).forEach(function (k) { if (own[k] !== '' && own[k] != null) cfg[k] = own[k]; });
      var KEY = 'ph.energy.' + (cfg.power || 'x'), high = +cfg.high || 3000;
      var hist = []; try { hist = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { hist = []; }
      // the demo: a made-up morning so the line has something to show
      if (PH.App.mock && hist.length < 3) for (var k = 72; k > 0; k--) hist.push([Date.now() - k * 300000, 400 + 900 * Math.abs(Math.sin(k / 9)) + (k % 17 === 0 ? 2600 : 0) + Math.random() * 150]);
      el.appendChild(U.el('h2', 'ph-title', cfg.title || '⚡ Energy today'));
      var body = U.el('div', 'en-body');
      el.appendChild(body);
      function sample() {
        var w = watts(ctx.state(cfg.power));
        if (w == null) return;
        var now = Date.now();
        if (hist.length && now - hist[hist.length - 1][0] < 25000) hist[hist.length - 1][1] = w; else hist.push([now, w]);
        hist = hist.filter(function (h) { return now - h[0] < 6 * 3600000; });
        try { localStorage.setItem(KEY, JSON.stringify(hist)); } catch (e) { /* full */ }
      }
      function spark() {
        var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 300 60'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'en-spark');
        if (hist.length < 2) return svg;
        var t0 = Date.now() - 6 * 3600000, max = Math.max(high, Math.max.apply(null, hist.map(function (h) { return h[1]; })));
        var pts = hist.map(function (h) { return ((h[0] - t0) / (6 * 3600000) * 300).toFixed(1) + ',' + (58 - h[1] / max * 54).toFixed(1); });
        var area = document.createElementNS(NS, 'path');
        area.setAttribute('d', 'M' + pts[0].split(',')[0] + ',60L' + pts.join('L') + 'L' + pts[pts.length - 1].split(',')[0] + ',60Z');
        area.setAttribute('class', 'en-area'); svg.appendChild(area);
        var line = document.createElementNS(NS, 'polyline'); line.setAttribute('points', pts.join(' ')); line.setAttribute('class', 'en-line');
        svg.appendChild(line);
        return svg;
      }
      function draw() {
        body.textContent = '';
        if (!cfg.power) { body.appendChild(U.el('p', 'ph-muted', 'Pick the power sensor in 🔑 → ✨ Wall features → Energy (or in this card’s settings, ✎ Design).')); return; }
        if (!ctx.hass) { body.appendChild(U.el('p', 'ph-muted', 'Needs Home Assistant (🔑 → Connections).')); return; }
        var w = watts(ctx.state(cfg.power)), sol = cfg.solar ? watts(ctx.state(cfg.solar)) : null;
        var big = U.el('div', 'en-now' + (w != null && w >= high ? ' high' : ''));
        big.appendChild(U.el('span', 'en-num', fmtW(w)));
        big.appendChild(U.el('small', null, 'now'));
        body.appendChild(big);
        // a bar: how much of it the sun is making
        if (sol != null) {
          var bar = U.el('div', 'en-solar'), fill = U.el('i');
          var share = w > 0 ? Math.min(1, sol / w) : sol > 0 ? 1 : 0;
          fill.style.width = (share * 100).toFixed(0) + '%';
          bar.appendChild(fill);
          body.appendChild(bar);
          body.appendChild(U.el('div', 'en-sub', '☀️ ' + fmtW(sol) + ' from the sun · ' + Math.round(share * 100) + '%' + (sol > w ? ' · sending ' + fmtW(sol - w) + ' back' : '')));
        }
        var facts = [];
        var td = cfg.today && ctx.state(cfg.today), cs = cfg.cost && ctx.state(cfg.cost);
        if (td && isFinite(parseFloat(td.state))) facts.push('Used today ' + parseFloat(td.state).toFixed(1) + ' kWh');
        var st = cfg.solarToday && ctx.state(cfg.solarToday), bt = cfg.battery && ctx.state(cfg.battery);
        if (st && isFinite(parseFloat(st.state))) facts.push('☀️ made ' + parseFloat(st.state).toFixed(1) + ' kWh');
        if (bt && isFinite(parseFloat(bt.state))) facts.push('🔋 ' + Math.round(parseFloat(bt.state)) + '%');
        if (cs && isFinite(parseFloat(cs.state))) {
          // the sensor's own unit when it is a money sign (£, €, ₹ …) or a different code; else the home's money (🔑 → Home)
          var cu = String((cs.attributes || {}).unit_of_measurement || '').trim(), cv = parseFloat(cs.state);
          facts.push(!cu || cu.toUpperCase() === PH.App.currency() ? PH.App.money(cv) : /^[A-Z]{3}$/i.test(cu) ? cu.toUpperCase() + ' ' + cv.toFixed(2) : cu + ' ' + cv.toFixed(2));
        }
        if (facts.length) body.appendChild(U.el('div', 'en-sub', facts.join(' · ')));
        body.appendChild(spark());
        body.appendChild(U.el('div', 'en-axis', 'last 6 hours'));
      }
      sample(); draw();
      ctx.every(function () { sample(); draw(); }, 30000);
      return { update: function (ch) { if ([cfg.power, cfg.solar, cfg.today, cfg.cost, cfg.solarToday, cfg.battery].some(function (id) { return id && ch.indexOf(id) >= 0; })) { sample(); draw(); } } };
    }
  });
})();

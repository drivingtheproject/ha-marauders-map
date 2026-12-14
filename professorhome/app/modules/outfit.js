/* Weather and what to wear: today's weather for the house (from the app server, which asks Open-Meteo for
 * the place set in 🔑 → Home, no key needed) and a plain hint for the kids, like "Rain at 3 PM, take a jacket".
 * Works without Home Assistant. Options: title, tomorrowAfter (hour from which it talks about tomorrow, 18). */
(function () {
  'use strict';
  var U = PH.util;
  // WMO weather codes → picture and words
  function sky(c) {
    if (c === 0) return ['☀️', 'Sunny'];
    if (c <= 2) return ['🌤', 'Partly cloudy'];
    if (c === 3) return ['☁️', 'Cloudy'];
    if (c <= 48) return ['🌫', 'Foggy'];
    if (c <= 57) return ['🌦', 'Drizzle'];
    if (c <= 67) return ['🌧', 'Rain'];
    if (c <= 77) return ['❄️', 'Snow'];
    if (c <= 82) return ['🌧', 'Showers'];
    if (c <= 86) return ['🌨', 'Snow showers'];
    return ['⛈', 'Thunder'];
  }
  PH.weatherSky = sky;
  // the hints, most important first
  function hints(w, day, ctx) {
    var out = [], d = w.daily || {}, hr = w.hourly || {};
    var max = d.temperature_2m_max[day], min = d.temperature_2m_min[day];
    var feel = day === 0 && w.current ? Math.min(w.current.apparent_temperature, max) : (max + min) / 2;
    if (feel < 0) out.push(['🧤', 'Freezing: hat, gloves and a warm coat']);
    else if (feel < 8) out.push(['🧥', 'Cold: wear a warm coat']);
    else if (feel < 14) out.push(['🧥', 'Chilly: take a jacket or a jumper']);
    else if (feel < 20) out.push(['👕', 'Mild: long sleeves are fine']);
    else out.push(['👕', 'Warm: T-shirt weather']);
    // the first wet hour from now (today) or from 7 am (tomorrow) until 8 pm
    var start = new Date(); if (day === 1) { start.setDate(start.getDate() + 1); start.setHours(7, 0, 0, 0); }
    var dayKey = PH.data.dayKey(start);
    for (var i = 0; i < (hr.time || []).length; i++) {
      var t = new Date(hr.time[i]);
      if (PH.data.dayKey(t) !== dayKey || t < start - 3600000 || t.getHours() > 20) continue;
      var code = hr.weather_code[i];
      if (hr.precipitation_probability[i] >= 50 || code >= 51) {
        var snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
        out.splice(1, 0, [snow ? '❄️' : '☔', (snow ? 'Snow' : 'Rain') + ' around ' + U.time(t, ctx.locale, ctx.hour12) + ': ' + (snow ? 'boots and warm socks' : 'take a raincoat or an umbrella')]);
        break;
      }
    }
    if (max >= 26) out.push(['🧢', 'Hot: sun hat and a water bottle']);
    if ((d.uv_index_max || [])[day] >= 6) out.push(['🧴', 'Strong sun: sun cream']);
    if (day === 0 && w.current && w.current.wind_speed_10m >= 40) out.push(['🌬', 'Very windy: hold on to your hat']);
    return out;
  }

  PH.register('outfit', {
    label: 'Weather & what to wear',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'tomorrowAfter', label: 'Talk about tomorrow from (hour, 18)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-outfit');
      var data = null, err = null;
      function load() {
        if (!ctx.server.weather) return;
        ctx.server.weather().then(function (w) { data = w; err = null; draw(); }, function (e) { err = e.message; draw(); });
      }
      function draw() {
        el.textContent = '';
        var tom = new Date().getHours() >= (+cfg.tomorrowAfter || 18) ? 1 : 0;
        el.appendChild(U.el('h2', 'ph-title', cfg.title || (tom ? '🌙 Tomorrow’s weather' : '🌤 Today’s weather')));
        if (err) { el.appendChild(U.el('p', 'ph-muted', err)); return; }
        if (!data || !data.daily) { el.appendChild(U.el('p', 'ph-muted', 'Looking at the sky…')); return; }
        var d = data.daily, s = sky(tom ? d.weather_code[1] : (data.current ? data.current.weather_code : d.weather_code[0]));
        var top = U.el('div', 'wx-top');
        top.appendChild(U.el('span', 'wx-icon', s[0]));
        var t = U.el('div', 'wx-temps');
        if (!tom && data.current) t.appendChild(U.el('b', 'wx-now', Math.round(data.current.temperature_2m) + '°'));
        t.appendChild(U.el('span', 'wx-range', '↑ ' + Math.round(d.temperature_2m_max[tom]) + '°  ↓ ' + Math.round(d.temperature_2m_min[tom]) + '°'));
        t.appendChild(U.el('span', 'wx-words', s[1] + (d.precipitation_probability_max[tom] >= 30 ? ' · ' + d.precipitation_probability_max[tom] + '% rain' : '')));
        top.appendChild(t);
        el.appendChild(top);
        var list = U.el('div', 'wx-hints');
        hints(data, tom, ctx).forEach(function (h) {
          var r = U.el('div', 'wx-hint');
          r.appendChild(U.el('span', 'wx-hicon', h[0]));
          r.appendChild(U.el('span', null, h[1]));
          list.appendChild(r);
        });
        el.appendChild(list);
      }
      draw(); load();
      ctx.every(load, 20 * 60000);
      ctx.every(draw, 10 * 60000);
      return {};
    }
  });
})();

/* Photo screensaver: when nobody has touched the frame for a while, it becomes a photo frame (Immich albums,
 * the family's own uploads, or "on this day"), with the time and the weather. At night it goes dark instead:
 * the night screen (🌙 Night & bedtime) when that is on, otherwise black between its own hours.
 *
 * settings.saver = { on, minutes (5), source: 'all' | 'immich' | 'uploads' | 'onthisday', albums: [Immich ids],
 *                    seconds (15), pan (slow zoom, true), clock (true), weather (true),
 *                    dark: 'night' (the night screen's hours) | 'own' (darkFrom-darkTo) | 'never', darkFrom, darkTo }
 * A house set up before 3.40 only had settings.screensaverMinutes: that still works (all photos, no dark). */
(function () {
  'use strict';
  var PH = window.PH, U = PH.util;
  var S = PH.saver = { el: null };

  function settings() { return (PH.App.store && PH.App.store.config.settings) || {}; }
  S.cfg = function () {
    var st = settings(), c = st.saver;
    if (!c) return { on: +st.screensaverMinutes > 0, minutes: +st.screensaverMinutes || 0, source: 'all', dark: 'never', clock: true, weather: false, pan: false };
    return c;
  };
  S.minutes = function () { var c = S.cfg(); return c.on ? Math.max(1, +c.minutes || 5) : 0; };
  // should it be dark now instead of showing photos?
  S.isDark = function (now) {
    var c = S.cfg(), n = settings().night || {};
    if (c.dark === 'never') return false;
    if (c.dark === 'own') return !!(c.darkFrom && c.darkTo && PH.quiet.inWindow({ from: c.darkFrom, to: c.darkTo }, now || new Date()));
    // 'night' (default): the night screen's hours, when it is on; otherwise 22:00 - 06:30
    return !!PH.quiet.inWindow({ from: n.from || '22:00', to: n.to || '06:30' }, now || new Date());
  };

  S.start = function (opts) {
    opts = opts || {};
    if (S.el || document.querySelector('.ph-saver,.ph-admin,.ph-modal-back,.ph-designing,.al-back,.ph-brief,.ph-pop')) return;
    if (PH.night && PH.night.el) return;
    var App = PH.App, ctx = App.ctx, c = S.cfg();
    // dark hours: hand over to the night screen when it is on, else a black screen
    if (!opts.test && S.isDark()) {
      var n = settings().night || {};
      if (n.on && PH.night) { PH.night.sleep(); return; }
    }
    (PH.slideshow ? Promise.resolve() : PH.loadScript('modules/photos.js?v=' + PH.VERSION)).then(function () {
      if (S.el) return;
      var s = S.el = U.el('div', 'ph-saver' + (c.clock === false ? ' noclock' : ''));
      var info = U.el('div', 'ph-saver-clock'), clock = U.el('div', 'sv-time'), wx = U.el('div', 'sv-weather');
      info.appendChild(clock); info.appendChild(wx);
      s.appendChild(info);
      var show = PH.slideshow(s, ctx, { seconds: +c.seconds || 15, source: c.source || 'all', albums: c.albums || [], pan: c.pan !== false, captions: false });
      function tick() {
        var d = new Date();
        clock.innerHTML = '<b>' + U.time(d, ctx.locale, ctx.hour12) + '</b>' + d.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'long' });
        var dark = !opts.test && S.isDark(d);
        if (dark) {
          var n = settings().night || {};
          if (n.on && PH.night) { close(); PH.night.sleep(); return; }
        }
        s.classList.toggle('dark', dark);
      }
      function weather() {
        if (c.weather === false || !ctx.server.weather) return;
        ctx.server.weather().then(function (w) {
          var cur = w.current || {}, d = w.daily || {};
          var sky = PH.weatherSky ? PH.weatherSky(cur.weather_code != null ? cur.weather_code : (d.weather_code || [])[0]) : ['', ''];
          wx.textContent = sky[0] + ' ' + (cur.temperature_2m != null ? Math.round(cur.temperature_2m) + '°' : '') +
            (d.temperature_2m_max ? '  ·  ' + Math.round(d.temperature_2m_max[0]) + '° / ' + Math.round(d.temperature_2m_min[0]) + '°' : '') +
            (d.precipitation_probability_max && d.precipitation_probability_max[0] >= 40 ? '  ·  ☔ ' + d.precipitation_probability_max[0] + '%' : '');
        }, function () { wx.textContent = ''; });
      }
      tick(); weather();
      var t = setInterval(tick, 10000), tw = setInterval(weather, 20 * 60000);
      function close(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (!S.el) return;
        show.stop(); clearInterval(t); clearInterval(tw); s.remove(); S.el = null;
        if (App._idleBound) App._idleBound();
      }
      S.close = close;
      s.addEventListener('touchstart', close);
      s.addEventListener('mousedown', close);
      document.body.appendChild(s);
    });
  };
  S.stop = function () { if (S.close) S.close(); };

  // the weather words, for when the weather card is not on any page
  if (!PH.weatherSky) PH.weatherSky = function (c) {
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
  };
})();

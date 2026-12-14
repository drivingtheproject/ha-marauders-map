/* Guest card: the Wi-Fi as a QR code (point a phone camera at it to join), the house rules, and the door code.
 * “Show a guest” fills the screen; it closes itself after a few minutes.
 * settings.guest = { ssid, password, security: 'WPA' | 'WEP' | 'nopass', hidden, rules (text, one per line), doorCode, codePin (a grown-up PIN to show it), note }
 * Set in 🔑 → 🛎 Guests. Options: title, big (show the QR on the card itself, true). */
(function () {
  'use strict';
  var U = PH.util;

  function wifiText(g) {
    var esc = function (s) { return String(s || '').replace(/([\\;,:"])/g, '\\$1'); };
    var sec = g.security === 'nopass' ? 'nopass' : g.security === 'WEP' ? 'WEP' : 'WPA';
    return 'WIFI:T:' + sec + ';S:' + esc(g.ssid) + ';' + (sec === 'nopass' ? '' : 'P:' + esc(g.password) + ';') + (g.hidden ? 'H:true;' : '') + ';';
  }
  function qr(text) {
    return (window.qrcode ? Promise.resolve() : PH.loadScript('vendor/qrcode.js?v=' + PH.VERSION)).then(function () {
      var q = window.qrcode(0, 'M'); q.addData(text); q.make();
      var box = U.el('div', 'gu-qr');
      box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      return box;
    });
  }
  PH.wifiQr = function (g) { return qr(wifiText(g)); };

  function guestOf(ctx) { return ((ctx.store.config.settings || {}).guest) || {}; }

  function fill(box, ctx, g, full) {
    box.textContent = '';
    if (!g.ssid) { box.appendChild(U.el('p', 'ph-muted', 'Add your Wi-Fi and house rules in 🔑 → 🛎 Guests.')); return; }
    var wifi = U.el('div', 'gu-wifi');
    var txt = U.el('div', 'gu-wtext');
    txt.appendChild(U.el('div', 'gu-label', '📶 Wi-Fi'));
    txt.appendChild(U.el('b', 'gu-ssid', g.ssid));
    if (g.security !== 'nopass') { txt.appendChild(U.el('div', 'gu-label', '🔑 Password')); txt.appendChild(U.el('b', 'gu-pass', g.password || '')); }
    txt.appendChild(U.el('small', 'ph-muted', 'Point your phone’s camera at the code to join.'));
    var holder = U.el('div', 'gu-qrwrap');
    wifi.appendChild(holder); wifi.appendChild(txt);
    box.appendChild(wifi);
    qr(wifiText(g)).then(function (q) { holder.appendChild(q); }).catch(function () { holder.appendChild(U.el('small', 'ph-muted', '(no QR code)')); });
    var rules = String(g.rules || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    if (rules.length) {
      box.appendChild(U.el('div', 'gu-label', '🏡 House rules'));
      var ul = U.el('ul', 'gu-rules');
      rules.forEach(function (r) { ul.appendChild(U.el('li', null, r)); });
      box.appendChild(ul);
    }
    if (g.note) box.appendChild(U.el('p', 'gu-note', g.note));
    if (g.doorCode) {
      var code = U.el('button', 'ph-btn small ghost gu-code', '🚪 Show the door code');
      code.onclick = function () {
        var show = function () { code.textContent = '🚪 Door code: ' + g.doorCode; code.classList.add('on'); setTimeout(function () { code.textContent = '🚪 Show the door code'; code.classList.remove('on'); }, 30000); };
        if (g.codePin) PH.family.grownUp(ctx, 'Show the door code').then(function (m) { if (m) show(); });
        else show();
      };
      box.appendChild(code);
    }
  }

  PH.guestScreen = function (ctx) {
    var back = U.el('div', 'ph-modal-back gu-back'), box = U.el('div', 'ph-modal parchment gu-full');
    var g = guestOf(ctx);
    box.appendChild(U.el('h2', null, '👋 Welcome' + (ctx.store.config.house && ctx.store.config.house.name ? ' to ' + ctx.store.config.house.name : '') + '!'));
    var body = U.el('div'); box.appendChild(body);
    fill(body, ctx, g, true);
    var close = U.el('button', 'ph-btn', 'Done'); close.onclick = function () { back.remove(); clearTimeout(t); };
    box.appendChild(close);
    back.appendChild(box);
    back.onclick = function (e) { if (e.target === back) { back.remove(); clearTimeout(t); } };
    var t = setTimeout(function () { back.remove(); }, 5 * 60000);
    document.body.appendChild(back);
  };

  PH.register('guest', {
    label: 'Guest card',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'small', label: 'Small card (just the button)', type: 'bool' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-guest');
      function draw() {
        el.textContent = '';
        var head = U.el('div', 'gu-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || '🛎 Guests'));
        var show = U.el('button', 'ph-btn small', '👋 Show a guest');
        show.onclick = function () { PH.guestScreen(ctx); };
        head.appendChild(show);
        el.appendChild(head);
        if (!cfg.small) { var b = U.el('div', 'gu-body ph-scroll'); el.appendChild(b); fill(b, ctx, guestOf(ctx)); }
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'config') draw(); });
      return { destroy: off };
    }
  });
})();

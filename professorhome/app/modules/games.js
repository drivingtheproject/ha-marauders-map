/* Game zone: little family games for the wall, made for fingers. Each opens full screen.
 *  - Noughts & crosses (two players, or against the frame)
 *  - Four in a row (two players, or against the frame)
 *  - Memory match (pairs of the theme's pictures)
 *  - Sudoku (4×4 for little ones, 9×9 easy or hard)
 *  - World Map (find countries, seas and cities with a pin; games/worldmap.js, loaded the first time)
 * Playing counts toward a kid's screen time like everything else on the frame.
 * Options: title, games (which to show, all by default), points (for a win against the frame, 0 = none),
 * mapPoints (for each place found in World Map, 1), mapMax (most World Map points a day per kid, 10). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;

  var GAMES = [
    ['ttt', '❌⭕', 'Noughts & crosses'],
    ['c4', '🔴🟡', 'Four in a row'],
    ['memory', '🃏', 'Memory match'],
    ['sudoku', '🔢', 'Sudoku'],
    ['worldmap', '🌍', 'World Map']
  ];
  function bluey() { return document.documentElement.dataset.theme === 'bluey'; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ── a full-screen table for one game ──
  function table(title, onNew) {
    var back = U.el('div', 'gm-back'), box = U.el('div', 'gm-box parchment');
    var head = U.el('div', 'gm-head');
    head.appendChild(U.el('h2', 'ph-title', title));
    var status = U.el('div', 'gm-status');
    head.appendChild(status);
    var again = U.el('button', 'ph-btn small', '↻ New game'), close = U.el('button', 'ph-btn small ghost', '✕ Close');
    head.appendChild(again); head.appendChild(close);
    var area = U.el('div', 'gm-area');
    box.appendChild(head); box.appendChild(area); back.appendChild(box);
    document.body.appendChild(back);
    var api = { area: area, again: again, say: function (t) { status.textContent = t; }, closed: false, onClose: null };
    api.close = close.onclick = function () { api.closed = true; back.remove(); if (api.onClose) api.onClose(); };
    again.onclick = function () { onNew(api); };
    return api;
  }
  function choose(ctx, title, opts) { return ctx.ask(title, '', opts.map(function (o) { return { label: o[1], value: o[0] }; })); }
  // the big celebration (core/celebrate.js), a moment after the last move shows
  function party(title, sub, icon) { if (PH.celebrate) setTimeout(function () { PH.celebrate(title, sub, icon); }, 350); }
  function cheer(ctx, cfg, won) {
    if (!won || !(+cfg.points > 0) || !ctx.me || ctx.me.role !== 'kid') return;
    var me = ctx.me;
    ctx.store.edit('activity', function (a) { D.addPoints(a, me.id, +cfg.points, '🎮 Beat the frame'); });
    ctx.toast('+' + cfg.points + ' ' + PH.App.pointIcon());
  }

  // ── noughts & crosses ──
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function tttWinner(b) {
    for (var i = 0; i < LINES.length; i++) { var l = LINES[i]; if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { p: b[l[0]], line: l }; }
    return b.every(Boolean) ? { p: 'draw' } : null;
  }
  function minimax(b, me, turn) {
    var w = tttWinner(b);
    if (w) return { s: w.p === 'draw' ? 0 : w.p === me ? 10 : -10 };
    var best = { s: turn === me ? -99 : 99, i: -1 };
    for (var i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = turn;
      var r = minimax(b, me, turn === 'X' ? 'O' : 'X');
      b[i] = null;
      var s = r.s - (r.s > 0 ? 1 : r.s < 0 ? -1 : 0);
      if (turn === me ? s > best.s : s < best.s) best = { s: s, i: i };
    }
    return best;
  }
  function ttt(ctx, cfg) {
    choose(ctx, 'Noughts & crosses', [['frame', '🤖 Play the frame'], ['easy', '🙂 Play the frame (easy)'], ['two', '👥 Two players']]).then(function (mode) {
      if (!mode) return;
      var t = table('❌⭕ Noughts & crosses', start);
      function start() {
        var b = Array(9).fill(null), turn = 'X', over = false;
        t.area.textContent = '';
        var grid = U.el('div', 'gm-ttt');
        var cells = b.map(function (_, i) {
          var c = U.el('button', 'gm-cell');
          c.onclick = function () { play(i); };
          grid.appendChild(c);
          return c;
        });
        t.area.appendChild(grid);
        function paint() { b.forEach(function (v, i) { cells[i].textContent = v === 'X' ? '❌' : v === 'O' ? '⭕' : ''; }); }
        function say() { t.say(mode === 'two' ? (turn === 'X' ? '❌' : '⭕') + '’s turn' : turn === 'X' ? 'Your turn ❌' : 'Thinking…'); }
        function end() {
          var w = tttWinner(b);
          if (!w) return false;
          over = true;
          if (w.line) w.line.forEach(function (i) { cells[i].classList.add('win'); });
          t.say(w.p === 'draw' ? 'A draw!' : mode === 'two' ? (w.p === 'X' ? '❌' : '⭕') + ' wins! 🎉' : w.p === 'X' ? 'You win! 🎉' : 'The frame wins this time');
          cheer(ctx, cfg, mode !== 'two' && w.p === 'X');
          if (w.p !== 'draw' && (mode === 'two' || w.p === 'X')) party(mode === 'two' ? (w.p === 'X' ? '❌' : '⭕') + ' wins!' : 'You win!', 'Noughts & crosses');
          return true;
        }
        function play(i) {
          if (over || b[i] || (mode !== 'two' && turn === 'O')) return;
          b[i] = turn; turn = turn === 'X' ? 'O' : 'X'; paint();
          if (end()) return;
          say();
          if (mode !== 'two') setTimeout(function () {
            var free = b.map(function (v, k) { return v ? -1 : k; }).filter(function (k) { return k >= 0; });
            var k = mode === 'easy' && Math.random() < 0.5 ? free[Math.floor(Math.random() * free.length)] : minimax(b, 'O', 'O').i;
            b[k] = 'O'; turn = 'X'; paint();
            if (!end()) say();
          }, 450);
        }
        paint(); say();
      }
      start();
    });
  }

  // ── four in a row ──
  function c4(ctx, cfg) {
    choose(ctx, 'Four in a row', [['frame', '🤖 Play the frame'], ['two', '👥 Two players']]).then(function (mode) {
      if (!mode) return;
      var t = table('🔴🟡 Four in a row', start);
      var W = 7, H = 6;
      function start() {
        var b = [], turn = 1, over = false;
        for (var i = 0; i < W * H; i++) b.push(0);
        t.area.textContent = '';
        var grid = U.el('div', 'gm-c4');
        var cells = b.map(function (_, i) {
          var c = U.el('button', 'gm-disc');
          c.onclick = function () { drop(i % W); };
          grid.appendChild(c);
          return c;
        });
        t.area.appendChild(grid);
        function rowFor(col, bb) { for (var r = H - 1; r >= 0; r--) if (!bb[r * W + col]) return r; return -1; }
        function win(bb, p) {
          var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
          for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) for (var d = 0; d < 4; d++) {
            var line = [];
            for (var k = 0; k < 4; k++) {
              var rr = r + dirs[d][1] * k, cc = c + dirs[d][0] * k;
              if (rr < 0 || rr >= H || cc < 0 || cc >= W || bb[rr * W + cc] !== p) break;
              line.push(rr * W + cc);
            }
            if (line.length === 4) return line;
          }
          return null;
        }
        function paint() { b.forEach(function (v, i) { cells[i].className = 'gm-disc' + (v === 1 ? ' red' : v === 2 ? ' yellow' : ''); }); }
        function say() { t.say(mode === 'two' ? (turn === 1 ? '🔴' : '🟡') + '’s turn' : turn === 1 ? 'Your turn 🔴' : 'Thinking…'); }
        function after(p) {
          var l = win(b, p);
          if (l) { over = true; l.forEach(function (i) { cells[i].classList.add('win'); }); t.say(mode === 'two' ? (p === 1 ? '🔴' : '🟡') + ' wins! 🎉' : p === 1 ? 'You win! 🎉' : 'The frame wins this time'); cheer(ctx, cfg, mode !== 'two' && p === 1); if (mode === 'two' || p === 1) party(mode === 'two' ? (p === 1 ? '🔴' : '🟡') + ' wins!' : 'You win!', 'Four in a row'); return true; }
          if (b.every(Boolean)) { over = true; t.say('A draw!'); return true; }
          return false;
        }
        function put(col, p) { var r = rowFor(col, b); if (r < 0) return false; b[r * W + col] = p; return true; }
        function ai() {
          var cols = [3, 2, 4, 1, 5, 0, 6].filter(function (c) { return rowFor(c, b) >= 0; });
          function tryWin(p) { for (var i = 0; i < cols.length; i++) { var c = cols[i], r = rowFor(c, b); b[r * W + c] = p; var w = win(b, p); b[r * W + c] = 0; if (w) return c; } return -1; }
          var c = tryWin(2); if (c < 0) c = tryWin(1);
          if (c < 0) {
            // don't give the other player a win on top
            var safe = cols.filter(function (cc) { var r = rowFor(cc, b); if (r <= 0) return true; b[r * W + cc] = 2; b[(r - 1) * W + cc] = 1; var bad = !!win(b, 1); b[r * W + cc] = 0; b[(r - 1) * W + cc] = 0; return !bad; });
            var pool = safe.length ? safe : cols;
            c = Math.random() < 0.7 ? pool[0] : pool[Math.floor(Math.random() * pool.length)];
          }
          return c;
        }
        function drop(col) {
          if (over || (mode !== 'two' && turn === 2)) return;
          if (!put(col, turn)) return;
          paint();
          if (after(turn)) return;
          turn = turn === 1 ? 2 : 1; say();
          if (mode !== 'two') setTimeout(function () { put(ai(), 2); paint(); if (!after(2)) { turn = 1; say(); } }, 500);
        }
        paint(); say();
      }
      start();
    });
  }

  // ── memory match ──
  // Only emoji the frame's Android 8.1 font can draw (Unicode 9 / Emoji 4 or older, no ZWJ).
  // Newer ones (🦴 🧁 🪁 🪄 🧹 🐈‍⬛) show as the same blank box, so pairs looked identical.
  var MEM_BLUEY = ['🐶', '🎾', '🏖️', '🎈', '🐾', '🍦', '🍉', '🍕', '🚗', '🌈', '☀️', '🎨', '🎁', '🍓', '🦋', '🐢', '🚲', '🌻', '⚽', '🎂', '🍪', '🛁'];
  var MEM_MARAUDER = ['🦉', '⚡', '🐈', '🗝️', '📜', '🕯️', '🐉', '🏰', '🔮', '🐍', '🦌', '🌙', '🍄', '🕷️', '🦇', '👑', '🗡️', '🎩', '⚗️', '📚', '💎', '🐸', '🦊', '🏆'];
  function memory(ctx, cfg) {
    choose(ctx, 'Memory match', [[6, '🙂 Easy (6 pairs)'], [8, '🤓 Medium (8 pairs)'], [10, '🧠 Hard (10 pairs)']]).then(function (n) {
      if (!n) return;
      var t = table('🃏 Memory match', start);
      function start() {
        // a fresh random set of n different pictures every game
        var pics = shuffle((bluey() ? MEM_BLUEY : MEM_MARAUDER).slice()).slice(0, n);
        var deck = shuffle(pics.concat(pics));
        var open = [], found = 0, tries = 0, busy = false;
        t.area.textContent = '';
        var grid = U.el('div', 'gm-mem cols-' + (n === 6 ? 4 : 5));
        deck.forEach(function (p, i) {
          var c = U.el('button', 'gm-card');
          c.appendChild(U.el('span', 'gm-front', p));
          c.appendChild(U.el('span', 'gm-backside', bluey() ? '🐾' : '✦'));
          c.onclick = function () {
            if (busy || c.classList.contains('up')) return;
            c.classList.add('up'); open.push({ c: c, p: p });
            if (open.length < 2) return;
            tries++;
            if (open[0].p === open[1].p) {
              open.forEach(function (o) { o.c.classList.add('done'); }); open = []; found++;
              if (found === n) { t.say('All found in ' + tries + ' goes! 🎉'); cheer(ctx, cfg, true); party('All pairs found!', 'In ' + tries + ' goes', '🃏'); } else t.say(found + ' of ' + n + ' pairs · ' + tries + ' goes');
            } else {
              busy = true;
              setTimeout(function () { open.forEach(function (o) { o.c.classList.remove('up'); }); open = []; busy = false; }, 900);
              t.say(found + ' of ' + n + ' pairs · ' + tries + ' goes');
            }
          };
          grid.appendChild(c);
        });
        t.area.appendChild(grid);
        t.say('Find the pairs');
      }
      start();
    });
  }

  // ── sudoku ──
  function solve(b, N, box, rnd) {
    for (var i = 0; i < N * N; i++) {
      if (b[i]) continue;
      var nums = []; for (var v = 1; v <= N; v++) nums.push(v);
      if (rnd) shuffle(nums);
      for (var k = 0; k < nums.length; k++) { if (ok(b, N, box, i, nums[k])) { b[i] = nums[k]; if (solve(b, N, box, rnd)) return true; b[i] = 0; } }
      return false;
    }
    return true;
  }
  function ok(b, N, box, i, v) {
    var r = Math.floor(i / N), c = i % N;
    for (var k = 0; k < N; k++) { if (b[r * N + k] === v && r * N + k !== i) return false; if (b[k * N + c] === v && k * N + c !== i) return false; }
    var br = r - r % box[0], bc = c - c % box[1];
    for (var y = 0; y < box[0]; y++) for (var x = 0; x < box[1]; x++) { var j = (br + y) * N + bc + x; if (j !== i && b[j] === v) return false; }
    return true;
  }
  function sudoku(ctx, cfg) {
    choose(ctx, 'Sudoku', [['4', '🙂 Little (4×4)'], ['9e', '🤓 Easy (9×9)'], ['9h', '🧠 Hard (9×9)']]).then(function (lvl) {
      if (!lvl) return;
      var t = table('🔢 Sudoku', start);
      function start() {
        var N = lvl === '4' ? 4 : 9, box = N === 4 ? [2, 2] : [3, 3];
        var sol = []; for (var i = 0; i < N * N; i++) sol.push(0);
        solve(sol, N, box, true);
        var holes = N === 4 ? 8 : lvl === '9e' ? 38 : 52;
        var puzzle = sol.slice(), idx = shuffle(sol.map(function (_, k) { return k; }));
        for (var h = 0; h < holes; h++) puzzle[idx[h]] = 0;
        var b = puzzle.slice(), sel = -1;
        t.area.textContent = '';
        var grid = U.el('div', 'gm-sudoku n' + N);
        var cells = b.map(function (v, k) {
          var r = Math.floor(k / N), c = k % N;
          var cl = 'gm-sq' + (puzzle[k] ? ' given' : '') + (c % box[1] === box[1] - 1 && c < N - 1 ? ' rb' : '') + (r % box[0] === box[0] - 1 && r < N - 1 ? ' bb' : '');
          var x = U.el('button', cl);
          x.onclick = function () { if (puzzle[k]) return; sel = k; paint(); };
          grid.appendChild(x);
          return x;
        });
        var pad = U.el('div', 'gm-pad');
        for (var v = 1; v <= N; v++) (function (v) { var p = U.el('button', 'ph-btn', String(v)); p.onclick = function () { put(v); }; pad.appendChild(p); })(v);
        var rub = U.el('button', 'ph-btn ghost', '⌫'); rub.onclick = function () { put(0); }; pad.appendChild(rub);
        var wrap = U.el('div', 'gm-sudoku-wrap'); wrap.appendChild(grid); wrap.appendChild(pad);
        t.area.appendChild(wrap);
        function put(v) {
          if (sel < 0 || puzzle[sel]) return;
          b[sel] = v; paint();
          if (b.every(Boolean) && b.every(function (x, k) { return ok(b, N, box, k, x); })) { t.say('Solved! 🎉'); cheer(ctx, cfg, true); party('Sudoku solved!', null, '🧠'); sel = -1; paint(); }
        }
        function paint() {
          cells.forEach(function (x, k) {
            x.textContent = b[k] || '';
            x.classList.toggle('sel', k === sel);
            x.classList.toggle('bad', !!b[k] && !puzzle[k] && !ok(b, N, box, k, b[k]));
            x.classList.toggle('same', sel >= 0 && !!b[sel] && b[k] === b[sel]);
          });
        }
        paint();
        t.say('Tap a square, then a number');
      }
      start();
    });
  }

  // ── world map (its own files: the map is only fetched when someone plays) ──
  PH.gameKit = { table: table, choose: choose, party: party, shuffle: shuffle };
  function worldmap(ctx, cfg) {
    (PH.worldMap ? Promise.resolve() : PH.loadScript('games/worldmap.js?v=' + PH.VERSION)).then(function () { PH.worldMap.play(ctx, cfg); },
      function () { ctx.toast('The World Map could not be opened. Try again.'); });
  }

  var PLAY = { ttt: ttt, c4: c4, memory: memory, sudoku: sudoku, worldmap: worldmap };
  PH.games = PLAY;

  PH.register('games', {
    label: 'Game zone',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'points', label: 'Points for a kid who wins (0 = none)', type: 'number' },
      { key: 'mapPoints', label: 'World Map: points for each place found (empty = 1, 0 = none)', type: 'number' },
      { key: 'mapMax', label: 'World Map: most points a day per kid (empty = 10)', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-games');
      el.appendChild(U.el('h2', 'ph-title', cfg.title || '🎮 Game zone'));
      var grid = U.el('div', 'gm-tiles');
      GAMES.forEach(function (g) {
        var b = U.el('button', 'gm-tile');
        b.appendChild(U.el('span', 'gm-ticon', g[1]));
        b.appendChild(U.el('span', 'gm-tname', g[2]));
        b.onclick = function () {
          var q = PH.quiet && PH.quiet.gamesLocked(ctx.me);
          if (q) { ctx.toast(PH.quiet.text(q)); return; }
          PLAY[g[0]](ctx, cfg);
        };
        grid.appendChild(b);
      });
      // homework first (🔑 → Night & bedtime): the games wait, and the card says what's left
      var lock = U.el('div', 'gm-lock');
      el.appendChild(lock);
      el.appendChild(grid);
      function check() {
        var q = PH.quiet && PH.quiet.gamesLocked(ctx.me);
        el.classList.toggle('locked', !!q);
        lock.textContent = q ? '🔒 ' + PH.quiet.text(q) : '';
      }
      check();
      ctx.onData(check);
      ctx.every(check, 60000);
      return { onShow: check };
    }
  });
})();

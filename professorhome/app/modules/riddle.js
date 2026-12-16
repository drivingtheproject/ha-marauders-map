/* Riddle of the day: one riddle a day for everyone, with four answers to choose from (no typing on the wall).
 * Get it right and you can ask for another one; two wrong tries and a "Show me" button appears.
 * Solved riddles count per kid for the day, with points if the family wants (activity.riddles).
 * Options: title, points (per riddle solved by a kid, 0 = none), max (extra riddles a day, 5). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;
  // [riddle, answer]: short, kind, for ages 5 to 12
  var RIDDLES = [
    ['What has hands but can’t clap?', 'A clock'],
    ['What has to be broken before you can use it?', 'An egg'],
    ['What gets wetter the more it dries?', 'A towel'],
    ['What has a neck but no head?', 'A bottle'],
    ['What has many keys but can’t open a single door?', 'A piano'],
    ['What goes up but never comes down?', 'Your age'],
    ['What can you catch but not throw?', 'A cold'],
    ['What has one eye but can’t see?', 'A needle'],
    ['What is full of holes but still holds water?', 'A sponge'],
    ['What has legs but doesn’t walk?', 'A table'],
    ['What has teeth but can’t bite?', 'A comb'],
    ['What can travel around the world while staying in a corner?', 'A stamp'],
    ['The more you take, the more you leave behind. What are they?', 'Footsteps'],
    ['What has a thumb and four fingers but isn’t alive?', 'A glove'],
    ['What building has the most stories?', 'A library'],
    ['What has words but never speaks?', 'A book'],
    ['What runs but never walks, and has a bed but never sleeps?', 'A river'],
    ['What month of the year has 28 days?', 'All of them'],
    ['What is always in front of you but can’t be seen?', 'The future'],
    ['What can fill a room but takes up no space?', 'Light'],
    ['What has a head and a tail but no body?', 'A coin'],
    ['What do you call a bear with no teeth?', 'A gummy bear'],
    ['What is black and white and read all over?', 'A newspaper'],
    ['What kind of band never plays music?', 'A rubber band'],
    ['What has four wheels and flies?', 'A rubbish truck'],
    ['What goes up and down but doesn’t move?', 'The stairs'],
    ['What has ears but cannot hear?', 'A cornfield'],
    ['What room has no doors or windows?', 'A mushroom'],
    ['What starts with T, ends with T, and has T in it?', 'A teapot'],
    ['What can you hold in your left hand but not in your right?', 'Your right elbow'],
    ['What is so fragile that saying its name breaks it?', 'Silence'],
    ['What has a bottom at the top?', 'Your legs'],
    ['I’m tall when I’m young and short when I’m old. What am I?', 'A candle'],
    ['What belongs to you, but other people use it more than you?', 'Your name'],
    ['What can run but never gets tired?', 'Water'],
    ['What has lots of eyes but can’t see?', 'A potato'],
    ['What do you call a sleeping dinosaur?', 'A dino-snore'],
    ['Why did the cow cross the road?', 'To get to the moo-vies'],
    ['What falls but never gets hurt?', 'Snow'],
    ['What has a ring but no finger?', 'A telephone'],
    ['What has stripes and goes round and round?', 'A zebra on a roundabout'],
    ['What flies without wings?', 'Time'],
    ['What can you break, even if you never touch it?', 'A promise'],
    ['What has a bark but no bite?', 'A tree'],
    ['What has a face but no eyes, mouth or nose?', 'A clock'],
    ['How many months have 30 days?', 'Eleven'],
    ['What is easy to get into but hard to get out of?', 'Trouble'],
    ['What has a spine but no bones?', 'A book'],
    ['What is orange and sounds like a parrot?', 'A carrot'],
    ['Where does a sheep get its hair cut?', 'At the baa-baa shop'],
    ['What gets bigger the more you take away?', 'A hole'],
    ['What do you call a fish with no eyes?', 'A fsh'],
    ['What is always coming but never arrives?', 'Tomorrow'],
    ['If you drop me I’m sure to crack, but smile at me and I’ll smile back. What am I?', 'A mirror'],
    ['What has keys, space and enter, but no rooms?', 'A keyboard'],
    ['What can you serve but never eat?', 'A tennis ball'],
    ['What do you call a pig that knows karate?', 'A pork chop'],
    ['What kind of tree fits in your hand?', 'A palm tree'],
    ['What has 88 keys but can’t open a door?', 'A piano'],
    ['What has a horn but doesn’t honk?', 'A rhino']
  ];
  function seedOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function pickOthers(answer, seed) {
    var pool = RIDDLES.map(function (r) { return r[1]; }).filter(function (a, i, all) { return a !== answer && all.indexOf(a) === i; });
    var out = [];
    for (var k = 0; out.length < 3; k++) { var a = pool[(seed + k * 7) % pool.length]; if (out.indexOf(a) < 0) out.push(a); }
    return out;
  }
  PH.RIDDLES = RIDDLES;

  PH.register('riddle', {
    label: 'Riddle of the day',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'points', label: 'Points for a kid who solves one (0 = none)', type: 'number' },
      { key: 'max', label: 'Extra riddles a day', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-riddle');
      var day = D.dayKey(), n = 0, wrong = 0, solved = false;
      function riddle() {
        var i = (seedOf(day) + n * 17) % RIDDLES.length;
        return { i: i, q: RIDDLES[i][0], a: RIDDLES[i][1] };
      }
      function draw() {
        el.textContent = '';
        var r = riddle(), seed = seedOf(day + n);
        el.appendChild(U.el('h2', 'ph-title', cfg.title || (n ? '🧩 Another riddle' : '🧩 Riddle of the day')));
        el.appendChild(U.el('p', 'rd-q', r.q));
        var opts = pickOthers(r.a, seed).concat([r.a]);
        opts.sort(function (x, y) { return seedOf(x + seed) - seedOf(y + seed); });
        var grid = U.el('div', 'rq-opts');
        opts.forEach(function (o) {
          var b = U.el('button', 'rq-opt', o);
          b.onclick = function () {
            if (solved) return;
            if (o === r.a) { b.classList.add('right'); win(); }
            else { b.classList.add('wrong'); b.disabled = true; wrong++; if (wrong >= 2) showBtn.style.display = ''; ctx.toast('Not quite… try again!'); }
          };
          grid.appendChild(b);
        });
        el.appendChild(grid);
        var foot = U.el('div', 'rq-foot');
        var showBtn = U.el('button', 'ph-btn small ghost', '🙈 Show me');
        showBtn.style.display = wrong >= 2 ? '' : 'none';
        showBtn.onclick = function () { solved = true; [].forEach.call(grid.children, function (b) { if (b.textContent === r.a) b.classList.add('right'); }); next(false); };
        foot.appendChild(showBtn);
        var more = U.el('button', 'ph-btn small', '➡ Another one');
        more.style.display = solved ? '' : 'none';
        more.onclick = function () {
          var max = cfg.max == null || cfg.max === '' ? 5 : +cfg.max;
          if (n >= max) { ctx.toast('That’s all the riddles for today. Come back tomorrow!'); return; }
          n++; wrong = 0; solved = false; draw();
        };
        foot.appendChild(more);
        var kidsCount = ((ctx.store.activity.riddles || {})[day]) || {};
        var stars = Object.keys(kidsCount).map(function (id) { var m = D.member(ctx.store.config, id); return m ? (m.nick || m.name) + ' ' + kidsCount[id] : null; }).filter(Boolean);
        if (stars.length) foot.appendChild(U.el('span', 'ph-muted rq-score', '🧠 Today: ' + stars.join(' · ')));
        el.appendChild(foot);
        function next() { more.style.display = ''; showBtn.style.display = 'none'; }
        el._next = next;
      }
      function win() {
        solved = true;
        if (el._next) el._next();
        if (PH.celebrate) PH.celebrate('Well done!', 'Riddle solved', '🧩'); else ctx.toast('🎉 Yes! Well done!');
        var me = ctx.me;
        if (!me || me.role !== 'kid') return;
        var pts = +cfg.points || 0;
        ctx.store.edit('activity', function (a) {
          var r = a.riddles = a.riddles || {};
          Object.keys(r).sort().slice(0, -7).forEach(function (k) { delete r[k]; });
          r[day] = r[day] || {}; r[day][me.id] = (r[day][me.id] || 0) + 1;
          if (pts) D.addPoints(a, me.id, pts, '🧩 Solved a riddle');
        });
      }
      draw();
      ctx.every(function () { if (D.dayKey() !== day) { day = D.dayKey(); n = 0; wrong = 0; solved = false; draw(); } }, 60000);
      return {};
    }
  });
})();

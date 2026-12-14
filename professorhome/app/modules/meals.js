/* Meal planner: this week's dinners on the wall. Tap a day to pick a saved meal (or type one);
 * 🛒 puts its ingredients on the shopping list, one day or the whole rest of the week at once.
 * Saved meals (name, picture, ingredients) are added right here. Kept in the lists document (lists.meals).
 * Options: title, meal ('Dinner'). */
(function () {
  'use strict';
  var U = PH.util, D = PH.data;

  function data(ctx) { var m = (ctx.store.lists || {}).meals || {}; return { days: m.days || {}, recipes: m.recipes || [] }; }
  function edit(ctx, fn, log) {
    return ctx.store.edit('lists', function (l) { l.meals = l.meals || {}; l.meals.days = l.meals.days || {}; l.meals.recipes = l.meals.recipes || []; fn(l.meals); }, log);
  }
  function weekStart() { var st = PH.App.store.config.settings || {}; return st.weekStart != null ? +st.weekStart : 1; }
  function shopId(ctx) { return (ctx.store.config.settings || {}).shoppingList || 'shopping'; }
  function who(ctx) { return ctx.me ? ctx.me.name : 'Someone'; }

  PH.register('meals', {
    label: 'Meal planner',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'meal', label: 'Which meal', type: 'text' }
    ],
    create: function (el, cfg, ctx) {
      el.classList.add('ph-meals');
      var offset = 0;   // weeks from this one
      function days() {
        var d = new Date(); d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - ((d.getDay() - weekStart() + 7) % 7) + offset * 7);
        var out = [];
        for (var i = 0; i < 7; i++) { var x = new Date(d); x.setDate(d.getDate() + i); out.push(x); }
        return out;
      }
      function draw() {
        el.textContent = '';
        var dd = data(ctx), today = D.dayKey();
        var head = U.el('div', 'ml-head');
        head.appendChild(U.el('h2', 'ph-title', cfg.title || '🍽 ' + (cfg.meal || 'Dinner') + ' this week'));
        var prev = U.el('button', 'ph-btn small ghost', '‹'), next = U.el('button', 'ph-btn small ghost', '›');
        prev.onclick = function () { offset--; draw(); }; next.onclick = function () { offset++; draw(); };
        var all = U.el('button', 'ph-btn small', '🛒 Shop for the week');
        all.onclick = function () { shopWeek(); };
        head.appendChild(prev); head.appendChild(next); head.appendChild(all);
        el.appendChild(head);
        var list = U.el('div', 'ml-days ph-scroll');
        days().forEach(function (d) {
          var k = D.dayKey(d), plan = dd.days[k], rec = plan && plan.recipe ? dd.recipes.filter(function (r) { return r.id === plan.recipe; })[0] : null;
          var row = U.el('div', 'ml-day' + (k === today ? ' today' : '') + (k < today ? ' past' : ''));
          var when = U.el('div', 'ml-when');
          when.appendChild(U.el('b', null, d.toLocaleDateString(ctx.locale, { weekday: 'short' })));
          when.appendChild(U.el('small', null, d.getDate()));
          row.appendChild(when);
          var what = U.el('button', 'ml-what');
          if (plan) {
            what.appendChild(U.el('span', 'ml-icon', (rec && rec.icon) || plan.icon || '🍲'));
            what.appendChild(U.el('span', 'ml-name', (rec && rec.name) || plan.name));
            if (plan.by) what.appendChild(U.el('small', 'ph-muted', plan.by));
          } else what.appendChild(U.el('span', 'ph-muted', 'Tap to plan'));
          what.onclick = function () { choose(k, d); };
          row.appendChild(what);
          if (rec && (rec.items || []).length) {
            var cart = U.el('button', 'ph-btn small ghost ml-cart', '🛒');
            cart.title = 'Ingredients to the shopping list';
            cart.onclick = function () { shop([rec]); };
            row.appendChild(cart);
          }
          list.appendChild(row);
        });
        el.appendChild(list);
      }
      function choose(k, d) {
        var dd = data(ctx);
        var opts = dd.recipes.map(function (r) { return { label: (r.icon || '🍲') + ' ' + r.name, value: r.id }; });
        opts.push({ label: '✏️ Type a meal…', value: '_type', cls: 'ghost' }, { label: '＋ Save a new meal…', value: '_new', cls: 'ghost' });
        if (dd.days[k]) opts.push({ label: '✕ Nothing planned', value: '_clear', cls: 'ghost' });
        ctx.ask(d.toLocaleDateString(ctx.locale, { weekday: 'long', day: 'numeric', month: 'short' }), 'What’s for ' + (cfg.meal || 'dinner').toLowerCase() + '?', opts).then(function (v) {
          if (!v) return;
          if (v === '_clear') return edit(ctx, function (m) { delete m.days[k]; });
          if (v === '_type') return form('A meal', [{ label: 'Meal', placeholder: 'e.g. Pizza night' }], function (x) {
            if (!x[0].trim()) return false;
            edit(ctx, function (m) { m.days[k] = { name: x[0].trim(), by: who(ctx) }; }, { who: who(ctx), what: 'planned ' + x[0].trim() });
          });
          if (v === '_new') return newRecipe(function (r) { edit(ctx, function (m) { m.days[k] = { recipe: r.id, by: who(ctx) }; }); });
          var r = dd.recipes.filter(function (x) { return x.id === v; })[0];
          edit(ctx, function (m) { m.days[k] = { recipe: v, by: who(ctx) }; }, { who: who(ctx), what: 'planned ' + (r ? r.name : 'a meal') + ' for ' + d.toLocaleDateString(ctx.locale, { weekday: 'long' }) });
        });
      }
      function newRecipe(then) {
        form('Save a meal', [
          { label: 'Name', placeholder: 'e.g. Spaghetti bolognese' },
          { label: 'Picture (an emoji)', value: '🍝' },
          { label: 'Ingredients (comma separated)', placeholder: 'Spaghetti, Mince, Tomatoes, Onion' }
        ], function (x) {
          var name = x[0].trim();
          if (!name) { ctx.toast('A name, please'); return false; }
          var r = { id: D.id(), name: name, icon: x[1].trim() || '🍲', items: x[2].split(',').map(function (s) { return s.trim(); }).filter(Boolean) };
          edit(ctx, function (m) { m.recipes.push(r); }, { who: who(ctx), what: 'saved the meal ' + name }).then(function () { if (then) then(r); });
        });
      }
      function shop(recs) {
        var items = [];
        recs.forEach(function (r) { (r.items || []).forEach(function (i) { if (items.map(function (x) { return x.toLowerCase(); }).indexOf(i.toLowerCase()) < 0) items.push(i); }); });
        var l = PH.lists.get(ctx, shopId(ctx));
        if (!l) { ctx.toast('No shopping list to add to'); return; }
        var have = l.items.filter(function (i) { return !i.done; }).map(function (i) { return i.text.toLowerCase(); });
        var add = items.filter(function (i) { return have.indexOf(i.toLowerCase()) < 0; });
        if (!add.length) { ctx.toast('Everything is on the list already'); return; }
        add.reduce(function (p, i) { return p.then(function () { return PH.lists.add(ctx, shopId(ctx), i, null); }); }, Promise.resolve()).then(function () {
          ctx.store.edit('activity', function () {}, { who: who(ctx), what: 'added ' + add.length + ' ingredients to ' + l.name });
          ctx.toast('🛒 Added ' + add.length + ': ' + add.slice(0, 4).join(', ') + (add.length > 4 ? '…' : ''));
        });
      }
      function shopWeek() {
        var dd = data(ctx), today = D.dayKey();
        var recs = days().map(function (d) { var p = dd.days[D.dayKey(d)]; return D.dayKey(d) >= today && p && p.recipe ? dd.recipes.filter(function (r) { return r.id === p.recipe; })[0] : null; }).filter(Boolean);
        if (!recs.length) { ctx.toast('Plan some saved meals first'); return; }
        shop(recs);
      }
      function form(title, fields, ok) {
        var back = U.el('div', 'ph-modal-back'), box = U.el('div', 'ph-modal parchment rm-form');
        box.appendChild(U.el('h2', null, title));
        var inputs = fields.map(function (f) {
          var lab = U.el('label', 'rm-field'), i = U.el('input');
          lab.appendChild(U.el('span', null, f.label));
          if (f.value != null) i.value = f.value; if (f.placeholder) i.placeholder = f.placeholder;
          lab.appendChild(i); box.appendChild(lab);
          return i;
        });
        var r = U.el('div', 'ph-modal-buttons');
        var go = U.el('button', 'ph-btn', 'OK'), no = U.el('button', 'ph-btn ghost', 'Cancel');
        r.appendChild(go); r.appendChild(no); box.appendChild(r);
        back.appendChild(box); document.body.appendChild(back);
        go.onclick = function () { if (ok(inputs.map(function (i) { return i.value; })) !== false) back.remove(); };
        no.onclick = function () { back.remove(); };
        setTimeout(function () { inputs[0].focus(); }, 50);
      }
      draw();
      var off = ctx.onData(function (k) { if (k === 'lists') draw(); });
      ctx.every(function () { draw(); }, 30 * 60000);
      return { destroy: off };
    }
  });
})();

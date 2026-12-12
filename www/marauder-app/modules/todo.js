/* To-do list: any HA todo.* entity (Local To-do, Shopping List, Google Tasks, ...).
 * Config: { entity: 'todo.shopping_list', title: 'Shopping', icon: '🛒',
 *           allowAdd: true, showCompleted: 5 (how many done items to show, 0 = none) } */
(function () {
  'use strict';
  var U = MM.util;
  MM.register('todo', {
    label: 'To-do / shopping list',
    options: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'icon', label: 'Icon (emoji)', type: 'text' },
      { key: 'entity', label: 'List', type: 'entity', domain: 'todo' },
      { key: 'allowAdd', label: 'Anyone can add items', type: 'bool', default: true },
      { key: 'chips', label: 'Show \u201Cadd again\u201D chips from ticked items', type: 'bool', default: true },
      { key: 'showCompleted', label: 'Ticked items to show', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      var id = cfg.entity;
      var head = U.el('h2', 'mm-title', (cfg.icon ? cfg.icon + ' ' : '') + (cfg.title || 'To-do'));
      var count = U.el('span', 'mm-count');
      head.appendChild(count);
      el.appendChild(head);
      var list = U.el('div', 'mm-todo-list mm-scroll');
      el.appendChild(list);
      var items = [];
      var chips = U.el('div', 'mm-chips');
      if (cfg.chips !== false) el.appendChild(chips);

      if (cfg.allowAdd !== false) {
        var form = U.el('form', 'mm-todo-add');
        var input = U.el('input'); input.placeholder = 'Add an item…'; input.enterKeyHint = 'done';
        var btn = U.el('button', 'mm-btn small', '+'); btn.type = 'submit';
        form.appendChild(input); form.appendChild(btn);
        form.onsubmit = function (e) {
          e.preventDefault();
          var v = input.value.trim(); if (!v) return;
          input.value = ''; input.blur();
          ctx.call('todo', 'add_item', { item: v }, { entity_id: id });
        };
        el.appendChild(form);
      }

      function render(err) {
        list.textContent = '';
        if (err) {
          list.appendChild(U.el('p', 'mm-muted', id + ' was not found. ' +
            (cfg.missingHint || 'Add a list in HA: Settings → Devices & services → Add integration → Local To-do.')));
          count.textContent = '';
          return;
        }
        var open = items.filter(function (i) { return i.status !== 'completed'; });
        var done = items.filter(function (i) { return i.status === 'completed'; });
        count.textContent = open.length ? String(open.length) : '';
        open.sort(function (a, b) { return (a.due || '~').localeCompare(b.due || '~'); });
        if (!open.length) list.appendChild(U.el('p', 'mm-muted', cfg.emptyText || 'All done.'));
        open.forEach(function (i) { list.appendChild(row(i)); });
        var show = cfg.showCompleted == null ? 5 : cfg.showCompleted;
        if (done.length && show) {
          var h = U.el('div', 'mm-todo-donehead', done.length + ' done');
          var clear = U.el('button', 'mm-link', 'clear');
          clear.onclick = function () { ctx.call('todo', 'remove_completed_items', {}, { entity_id: id }); };
          h.appendChild(clear);
          list.appendChild(h);
          done.slice(0, show).forEach(function (i) { list.appendChild(row(i)); });
        }
        // one tap puts a ticked item back on the list (milk again!)
        chips.textContent = '';
        var openNames = {}; open.forEach(function (i) { openNames[i.summary.toLowerCase()] = 1; });
        var seen = {};
        done.filter(function (i) { var k = i.summary.toLowerCase(); if (seen[k] || openNames[k]) return false; seen[k] = 1; return true; })
          .slice(0, cfg.maxChips || 10).forEach(function (i) {
            var c = U.el('button', 'mm-chip', '+ ' + i.summary);
            c.onclick = function () { c.disabled = true; ctx.call('todo', 'update_item', { item: i.uid || i.summary, status: 'needs_action' }, { entity_id: id }); };
            chips.appendChild(c);
          });
      }

      function row(i) {
        var r = U.el('div', 'mm-todo-item' + (i.status === 'completed' ? ' done' : ''));
        r.appendChild(U.el('span', 'mm-check'));
        var t = U.el('span', 'mm-todo-text', i.summary);
        if (i.due) {
          var d = new Date(i.due.length === 10 ? i.due + 'T00:00' : i.due);
          if (!isNaN(d)) t.appendChild(U.el('small', d < new Date() && i.status !== 'completed' ? 'late' : null, U.dayLabel(d, ctx.locale)));
        }
        r.appendChild(t);
        r.onclick = function () {
          r.classList.toggle('done');
          ctx.call('todo', 'update_item', { item: i.uid || i.summary, status: i.status === 'completed' ? 'needs_action' : 'completed' }, { entity_id: id });
        };
        return r;
      }

      var w = MM.watchTodo(ctx, id, function (its, err) { if (its) items = its; render(err); });
      return { update: w.update, destroy: w.close };
    }
  });
})();

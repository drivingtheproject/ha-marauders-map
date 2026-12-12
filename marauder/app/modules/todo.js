/* To-do / shopping list, kept on the app server (🔑 → Lists to add more lists).
 * Options: list (id), title, icon, allowAdd, chips ("buy again" from ticked items), showCompleted. */
(function () {
  'use strict';
  var U = MM.util;
  MM.register('todo', {
    label: 'To-do / shopping list',
    options: [
      { key: 'list', label: 'List', type: 'list' },
      { key: 'title', label: 'Title (empty = the list’s name)', type: 'text' },
      { key: 'icon', label: 'Icon (emoji)', type: 'text' },
      { key: 'allowAdd', label: 'Anyone can add items', type: 'bool', default: true },
      { key: 'chips', label: 'Show “add again” chips from ticked items', type: 'bool', default: true },
      { key: 'showCompleted', label: 'Ticked items to show', type: 'number' }
    ],
    create: function (el, cfg, ctx) {
      var id = cfg.list || (/shopping/.test(cfg.entity || '') ? 'shopping' : 'todo');
      var head = U.el('h2', 'mm-title');
      var count = U.el('span', 'mm-count');
      el.appendChild(head);
      var list = U.el('div', 'mm-todo-list mm-scroll');
      el.appendChild(list);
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
          MM.lists.add(ctx, id, v);
        };
        el.appendChild(form);
      }

      function render() {
        var l = MM.lists.get(ctx, id);
        head.textContent = (cfg.icon || (l && l.icon) ? (cfg.icon || l.icon) + ' ' : '') + (cfg.title || (l && l.name) || 'To-do');
        head.appendChild(count);
        list.textContent = ''; chips.textContent = '';
        if (!l) { list.appendChild(U.el('p', 'mm-muted', 'This list was removed. Pick another in 🔑 → Pages.')); count.textContent = ''; return; }
        var open = l.items.filter(function (i) { return !i.done; });
        var done = l.items.filter(function (i) { return i.done; }).sort(function (a, b) { return (b.doneAt || 0) - (a.doneAt || 0); });
        count.textContent = open.length ? String(open.length) : '';
        open.sort(function (a, b) { return (a.due || '~').localeCompare(b.due || '~'); });
        if (!open.length) list.appendChild(U.el('p', 'mm-muted', cfg.emptyText || 'All done.'));
        open.forEach(function (i) { list.appendChild(row(i)); });
        var show = cfg.showCompleted == null ? 5 : cfg.showCompleted;
        if (done.length && show) {
          var h = U.el('div', 'mm-todo-donehead', done.length + ' done');
          var clear = U.el('button', 'mm-link', 'clear');
          clear.onclick = function () { MM.lists.clearDone(ctx, id); };
          h.appendChild(clear);
          list.appendChild(h);
          done.slice(0, show).forEach(function (i) { list.appendChild(row(i)); });
        }
        // one tap puts a ticked item back on the list (milk again!)
        var openNames = {}; open.forEach(function (i) { openNames[i.text.toLowerCase()] = 1; });
        var seen = {};
        done.filter(function (i) { var k = i.text.toLowerCase(); if (seen[k] || openNames[k]) return false; seen[k] = 1; return true; })
          .slice(0, cfg.maxChips || 10).forEach(function (i) {
            var c = U.el('button', 'mm-chip', '+ ' + i.text);
            c.onclick = function () { c.disabled = true; MM.lists.toggle(ctx, id, i.id); };
            chips.appendChild(c);
          });
      }

      function row(i) {
        var r = U.el('div', 'mm-todo-item' + (i.done ? ' done' : ''));
        r.appendChild(U.el('span', 'mm-check'));
        var t = U.el('span', 'mm-todo-text', i.text);
        var small = [];
        if (i.due && !i.done) {
          var d = new Date(i.due + 'T00:00');
          if (!isNaN(d)) small.push(U.dayLabel(d, ctx.locale));
        }
        if (i.by && !i.done) small.push('from ' + i.by);
        if (small.length) t.appendChild(U.el('small', i.due && new Date(i.due + 'T23:59') < new Date() && !i.done ? 'late' : null, small.join(' · ')));
        r.appendChild(t);
        r.onclick = function () { r.classList.toggle('done'); MM.lists.toggle(ctx, id, i.id); };
        return r;
      }

      render();
      ctx.onData(function (kind) { if (kind === 'lists') render(); });
      return {};
    }
  });
})();

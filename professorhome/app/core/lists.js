/* Shared lists (to-do, shopping, ...) kept on the app server: PH.lists.add/toggle/clear. */
(function () {
  'use strict';
  var D = PH.data;
  function find(lists, id) { return D.list(lists, id); }
  PH.lists = {
    all: function (ctx) { return (ctx.store.lists && ctx.store.lists.lists) || []; },
    get: function (ctx, id) { return find(ctx.store.lists, id); },
    add: function (ctx, listId, text, by) {
      var l = find(ctx.store.lists, listId);
      return ctx.store.edit('lists', function (ls) {
        var x = find(ls, listId);
        if (!x) return;
        // the same thing ticked earlier comes back instead of a second copy
        var again = x.items.filter(function (i) { return i.done && i.text.toLowerCase() === text.toLowerCase(); })[0];
        if (again) { again.done = false; again.by = by || again.by; again.at = Date.now(); delete again.doneAt; }
        else x.items.unshift({ id: D.id(), text: text, done: false, by: by || null, at: Date.now() });
      }, by ? { who: by, what: 'added “' + text + '” to ' + (l ? l.name : 'a list') } : null);
    },
    toggle: function (ctx, listId, itemId) {
      return ctx.store.edit('lists', function (ls) {
        var x = find(ls, listId);
        (x ? x.items : []).forEach(function (i) {
          if (i.id !== itemId) return;
          i.done = !i.done;
          if (i.done) i.doneAt = Date.now(); else delete i.doneAt;
        });
      });
    },
    clearDone: function (ctx, listId) {
      return ctx.store.edit('lists', function (ls) {
        var x = find(ls, listId);
        if (x) x.items = x.items.filter(function (i) { return !i.done; });
      });
    },
    remove: function (ctx, listId, itemId) {
      return ctx.store.edit('lists', function (ls) {
        var x = find(ls, listId);
        if (x) x.items = x.items.filter(function (i) { return i.id !== itemId; });
      });
    }
  };
})();

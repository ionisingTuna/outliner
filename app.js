(function () {
  "use strict";

  var STORAGE_KEY = "outliner-data-v1";

  // ---------- data ----------
  function uid() {
    return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function makeNode(text) {
    return { id: uid(), text: text || "", children: [], collapsed: false, completed: false };
  }

  var seed = [
    { text: "Welcome to outliner", children: [
      { text: "Everything is a bullet. Press Enter for a new one." },
      { text: "Tab indents, Shift+Tab outdents.", children: [
        { text: "Nesting goes as deep as you like." }
      ]},
      { text: "Click a bullet to zoom into that branch." },
      { text: "Ctrl+Enter marks an item complete." },
      { text: "Your outline lives in this browser's local storage.", children: [
        { text: "Use Export to download a JSON backup.", children: [] }
      ]}
    ]}
  ];

  function fromSeed(items) {
    return items.map(function (it) {
      var n = makeNode(it.text);
      n.children = fromSeed(it.children || []);
      return n;
    });
  }

  var roots = null;
  var zoomPath = []; // array of node ids from root list down to the zoomed node

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ roots: roots }));
    } catch (e) {
      toast("Could not save (storage full or blocked)");
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && Array.isArray(data.roots)) { roots = data.roots; return; }
      }
    } catch (e) { /* fall through to seed */ }
    roots = fromSeed(seed);
    save();
  }

  // ---------- tree helpers ----------
  // A list is an array of nodes; its parent is a node or null for the root list.
  function findListContaining(id, list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return { list: list, index: i, node: list[i] };
      var found = findListContaining(id, list[i].children);
      if (found) return found;
    }
    return null;
  }

  function findNode(id) {
    var f = findListContaining(id, roots);
    return f ? f.node : null;
  }

  function parentOf(id) {
    var f = findListContaining(id, roots);
    if (!f) return null;
    if (f.list === roots) return null;
    // find node whose children array is f.list
    var stack = roots.slice();
    while (stack.length) {
      var n = stack.pop();
      if (n.children === f.list) return n;
      stack = stack.concat(n.children);
    }
    return null;
  }

  function currentList() {
    var list = roots;
    for (var i = 0; i < zoomPath.length; i++) {
      var n = null;
      for (var j = 0; j < list.length; j++) if (list[j].id === zoomPath[i]) { n = list[j]; break; }
      if (!n) { zoomPath = []; return roots; }
      list = n.children;
    }
    return list;
  }

  function visibleNodes() {
    // depth-first list of nodes currently rendered under the zoom
    var out = [];
    (function walk(list) {
      for (var i = 0; i < list.length; i++) {
        out.push(list[i]);
        if (!list[i].collapsed) walk(list[i].children);
      }
    })(currentList());
    return out;
  }

  // ---------- rendering ----------
  var app = document.getElementById("app");
  var searchEl = document.getElementById("search");
  var query = "";

  function render() {
    renderBreadcrumbs();
    app.innerHTML = "";
    var list = currentList();
    if (!list.length) {
      var hint = document.createElement("div");
      hint.className = "empty-hint";
      hint.textContent = "Empty. Click here to add your first item.";
      hint.addEventListener("click", function () {
        var n = makeNode("");
        list.push(n);
        save(); render(); focusText(n.id, 0);
      });
      app.appendChild(hint);
      return;
    }
    app.appendChild(renderList(list));
  }

  function renderBreadcrumbs() {
    var nav = document.getElementById("breadcrumbs");
    nav.innerHTML = "";
    var home = document.createElement("a");
    home.textContent = "Home";
    home.addEventListener("click", function () { zoomPath = []; render(); });
    nav.appendChild(home);
    var list = roots;
    for (var i = 0; i < zoomPath.length; i++) {
      var sep = document.createElement("span");
      sep.className = "sep";
      sep.textContent = "›";
      nav.appendChild(sep);
      var node = null;
      for (var j = 0; j < list.length; j++) if (list[j].id === zoomPath[i]) { node = list[j]; break; }
      if (!node) break;
      var a = document.createElement("a");
      a.textContent = node.text.trim() || "(empty)";
      (function (depth) {
        a.addEventListener("click", function () { zoomPath = zoomPath.slice(0, depth); render(); });
      })(i + 1);
      nav.appendChild(a);
      list = node.children;
    }
  }

  function highlightMatch(el, text) {
    if (!query) { el.textContent = text; return; }
    var lower = text.toLowerCase();
    var q = query.toLowerCase();
    var idx = lower.indexOf(q);
    if (idx === -1) { el.textContent = text; return; }
    el.appendChild(document.createTextNode(text.slice(0, idx)));
    var mark = document.createElement("mark");
    mark.textContent = text.slice(idx, idx + q.length);
    el.appendChild(mark);
    el.appendChild(document.createTextNode(text.slice(idx + q.length)));
  }

  function matches(node) {
    if (!query) return true;
    if (node.text.toLowerCase().indexOf(query.toLowerCase()) !== -1) return true;
    for (var i = 0; i < node.children.length; i++) if (matches(node.children[i])) return true;
    return false;
  }

  function renderList(list) {
    var ul = document.createElement("ul");
    ul.className = "tree";
    for (var i = 0; i < list.length; i++) {
      var node = list[i];
      if (query && !matches(node)) continue;
      ul.appendChild(renderNode(node));
    }
    return ul;
  }

  function renderNode(node) {
    var li = document.createElement("li");
    li.className = "node" + (node.completed ? " completed" : "") +
      (node.collapsed ? " collapsed" : "") + (node.children.length ? " has-children" : "");
    li.dataset.id = node.id;

    var row = document.createElement("div");
    row.className = "row";

    var bullet = document.createElement("button");
    bullet.className = "bullet";
    bullet.title = "Zoom in";
    bullet.setAttribute("aria-label", "Zoom into item");
    bullet.tabIndex = -1;
    bullet.addEventListener("click", function () {
      zoomPath.push(node.id);
      render();
    });

    var text = document.createElement("div");
    text.className = "text";
    text.contentEditable = "true";
    text.spellcheck = true;
    highlightMatch(text, node.text);
    text.addEventListener("paste", function (e) {
      e.preventDefault();
      var plain = (e.clipboardData || window.clipboardData).getData("text/plain");
      document.execCommand("insertText", false, plain);
    });
    text.addEventListener("input", function () {
      node.text = text.textContent;
      save();
    });
    text.addEventListener("keydown", function (e) { onKey(e, node, text); });
    text.addEventListener("blur", function () {
      if (node.text !== text.textContent) { node.text = text.textContent; save(); }
    });

    row.appendChild(bullet);
    row.appendChild(text);
    li.appendChild(row);

    if (node.children.length) {
      li.appendChild(renderList(node.children));
    }
    return li;
  }

  function focusText(id, offset) {
    var li = app.querySelector('li.node[data-id="' + id + '"]');
    if (!li) return;
    var el = li.querySelector(":scope > .row .text");
    el.focus();
    if (typeof offset === "number") {
      var range = document.createRange();
      var sel = window.getSelection();
      var textNode = el.firstChild;
      var pos = Math.min(offset, textNode ? textNode.textContent.length : 0);
      if (textNode) range.setStart(textNode, pos); else range.setStart(el, 0);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  // ---------- editing operations ----------
  function onKey(e, node, textEl) {
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      insertAfter(node);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) outdent(node); else indent(node);
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      node.completed = !node.completed;
      save(); render(); focusText(node.id);
    } else if (e.key === "." && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (node.children.length) {
        node.collapsed = !node.collapsed;
        save(); render(); focusText(node.id);
      }
    } else if (e.key === "Backspace" && e.shiftKey && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      removeNode(node);
    } else if (e.key === "Backspace" && !e.shiftKey && textEl.textContent === "") {
      // empty item + backspace deletes it, like Workflowy
      e.preventDefault();
      removeNode(node);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveFocus(node, 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(node, -1);
    }
  }

  function insertAfter(node) {
    var f = findListContaining(node.id, roots);
    if (!f) return;
    var fresh = makeNode("");
    var targetList, targetIndex;
    if (node.children.length && !node.collapsed) {
      targetList = node.children;
      targetIndex = 0;
    } else {
      targetList = f.list;
      targetIndex = f.index + 1;
    }
    targetList.splice(targetIndex, 0, fresh);
    save(); render(); focusText(fresh.id, 0);
  }

  function indent(node) {
    var f = findListContaining(node.id, roots);
    if (!f || f.index === 0) return;
    var prev = f.list[f.index - 1];
    f.list.splice(f.index, 1);
    prev.children.push(node);
    prev.collapsed = false;
    save(); render(); focusText(node.id, 0);
  }

  function outdent(node) {
    var parent = parentOf(node.id);
    if (!parent) return;
    var pf = findListContaining(parent.id, roots);
    var f = findListContaining(node.id, roots);
    f.list.splice(f.index, 1);
    pf.list.splice(pf.index + 1, 0, node);
    save(); render(); focusText(node.id, 0);
  }

  function removeNode(node) {
    var f = findListContaining(node.id, roots);
    if (!f) return;
    f.list.splice(f.index, 1);
    save(); render();
    var vis = visibleNodes();
    if (vis.length) {
      var next = vis[Math.min(f.index, vis.length - 1)];
      focusText(next.id, next.text.length);
    }
  }

  function moveFocus(node, dir) {
    var vis = visibleNodes();
    for (var i = 0; i < vis.length; i++) {
      if (vis[i].id === node.id) {
        var t = vis[i + dir];
        if (t) focusText(t.id, dir < 0 ? t.text.length : 0);
        return;
      }
    }
  }

  // ---------- export / import ----------
  function toast(msg) {
    var t = document.querySelector(".toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  document.getElementById("export-btn").addEventListener("click", function () {
    var payload = JSON.stringify({ app: "outliner", version: 1, exportedAt: new Date().toISOString(), roots: roots }, null, 2);
    var blob = new Blob([payload], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    var d = new Date();
    a.download = "outliner-backup-" + d.toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast("Backup downloaded");
  });

  var importFile = document.getElementById("import-file");
  document.getElementById("import-btn").addEventListener("click", function () { importFile.click(); });
  importFile.addEventListener("change", function () {
    var file = importFile.files[0];
    importFile.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var list = Array.isArray(data) ? data : data.roots;
        if (!Array.isArray(list)) throw new Error("no roots");
        (function check(items) {
          items.forEach(function (n) {
            if (typeof n.text !== "string") throw new Error("bad node");
            if (!Array.isArray(n.children)) n.children = [];
            check(n.children);
            n.collapsed = !!n.collapsed;
            n.completed = !!n.completed;
            if (!n.id) n.id = uid();
          });
        })(list);
        if (!window.confirm("Replace your current outline with this backup? This cannot be undone.")) return;
        roots = list;
        zoomPath = [];
        save(); render();
        toast("Backup imported");
      } catch (err) {
        toast("That file is not a valid outliner backup");
      }
    };
    reader.readAsText(file);
  });

  // ---------- search ----------
  var searchTimer = null;
  searchEl.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      query = searchEl.value.trim();
      render();
    }, 120);
  });
  searchEl.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { searchEl.value = ""; query = ""; render(); searchEl.blur(); }
  });

  // ---------- go ----------
  load();
  render();
})();

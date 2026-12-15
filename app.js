(function () {
  "use strict";

  var VERSION = "0.2.0";
  var STORAGE_KEY = "outliner-data-v1";
  var BACKUP_KEY = "outliner-backups-v1";
  var META_KEY = "outliner-meta-v1";

  // ---------- pure helpers (also unit tested in Node) ----------
  function uid() {
    return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function makeNode(text) {
    return { id: uid(), text: text || "", children: [], collapsed: false, completed: false };
  }
  function cloneNode(node) {
    var copy = makeNode(node.text);
    copy.collapsed = !!node.collapsed;
    copy.completed = !!node.completed;
    if (node.note) copy.note = node.note;
    copy.children = (node.children || []).map(cloneNode);
    return copy;
  }
  function dedupeIds(list, seen) {
    seen = seen || {};
    (list || []).forEach(function (n) {
      if (!n.id || seen[n.id]) n.id = uid();
      seen[n.id] = true;
      if (!Array.isArray(n.children)) n.children = [];
      n.collapsed = !!n.collapsed;
      n.completed = !!n.completed;
      dedupeIds(n.children, seen);
    });
    return list;
  }
  function countMatches(list, query) {
    if (!query) return 0;
    var q = query.toLowerCase(), total = 0;
    (function walk(items) {
      items.forEach(function (n) {
        var hay = (n.text || "").toLowerCase(), i = 0;
        while (true) { i = hay.indexOf(q, i); if (i === -1) break; total++; i += q.length; }
        walk(n.children || []);
      });
    })(list || []);
    return total;
  }
  // Parse pasted text into a forest. Indentation (tabs or 2+ spaces) nests,
  // leading -, *, + or "1." bullets are stripped.
  function parseOutlineText(text) {
    var lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    var roots = [], stack = [{ indent: -1, children: roots }];
    lines.forEach(function (line) {
      if (!line.trim()) return;
      var m = line.match(/^([ \t]*)(?:[-*+]\s+|\d+[.)]\s+)?(.*)$/);
      var indent = m[1].replace(/\t/g, "  ").length;
      var node = makeNode(m[2].trim());
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      stack[stack.length - 1].children.push(node);
      stack.push({ indent: indent, children: node.children });
    });
    return roots;
  }
  function lastNode(list) {
    if (!list.length) return null;
    var n = list[list.length - 1];
    return n.children.length && !n.collapsed ? lastNode(n.children) : n;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { VERSION: VERSION, makeNode: makeNode, cloneNode: cloneNode,
      dedupeIds: dedupeIds, countMatches: countMatches, parseOutlineText: parseOutlineText, lastNode: lastNode };
  }
  if (typeof document === "undefined") return;

  var seed = [
    { text: "Welcome to outliner", children: [
      { text: "Everything is a bullet. Press Enter for a new one." },
      { text: "Tab indents, Shift+Tab outdents.", children: [{ text: "Nesting goes as deep as you like." }] },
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
  var zoomPath = [];
  var query = "";
  var matchIndex = -1;
  var undoStack = [], redoStack = [];
  var typingSnapshotTaken = false;
  var changesSinceExport = 0;
  var lastLocalSave = 0;

  function snapshot() { return JSON.stringify({ roots: roots, zoomPath: zoomPath }); }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
  }
  function applySnapshot(s) {
    var data = JSON.parse(s);
    roots = dedupeIds(data.roots || []);
    zoomPath = data.zoomPath || [];
    save(false); render();
  }
  function undo() {
    if (!undoStack.length) { toast("Nothing to undo"); return; }
    redoStack.push(snapshot());
    applySnapshot(undoStack.pop());
    toast("Undone");
  }
  function redo() {
    if (!redoStack.length) { toast("Nothing to redo"); return; }
    undoStack.push(snapshot());
    applySnapshot(redoStack.pop());
    toast("Redone");
  }

  function save(countChange) {
    try {
      lastLocalSave = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ roots: roots, savedAt: lastLocalSave }));
      if (countChange !== false) {
        changesSinceExport++;
        if (changesSinceExport === 50) toast("50 changes since last export. Export a backup soon.");
        saveMeta();
      }
    } catch (e) { toast("Could not save (storage full or blocked)"); }
  }
  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify({ changesSinceExport: changesSinceExport })); } catch (e) {}
  }
  function loadMeta() {
    try {
      var m = JSON.parse(localStorage.getItem(META_KEY) || "null");
      if (m) changesSinceExport = m.changesSinceExport || 0;
    } catch (e) {}
  }
  function load() {
    loadMeta();
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (raw) {
      try {
        var data = JSON.parse(raw);
        if (data && Array.isArray(data.roots)) { roots = dedupeIds(data.roots); return; }
        throw new Error("bad shape");
      } catch (e) {
        // Preserve corrupt data for recovery instead of overwriting it with seed.
        try { localStorage.setItem("outliner-corrupt-" + Date.now(), raw); } catch (e2) {}
        roots = fromSeed(seed);
        save(false);
        setTimeout(function () { toast("Saved data was corrupt. Original preserved under a recovery key, starting fresh."); }, 300);
        return;
      }
    }
    roots = fromSeed(seed);
    save(false);
  }

  // Rotating local snapshots before destructive actions (import, delete, restore).
  function backupSnapshot(reason) {
    try {
      var list = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
      list.push({ at: new Date().toISOString(), reason: reason, roots: roots });
      while (list.length > 5) list.shift();
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list));
    } catch (e) {}
  }
  function restoreLatestBackup() {
    var list = [];
    try { list = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]"); } catch (e) {}
    if (!list.length) { toast("No local snapshots yet"); return; }
    var latest = list[list.length - 1];
    if (!window.confirm("Restore snapshot from " + latest.at + " (" + latest.reason + ")? Current outline is snapshotted first.")) return;
    backupSnapshot("before restore");
    pushUndo();
    roots = dedupeIds(JSON.parse(JSON.stringify(latest.roots)));
    zoomPath = [];
    save(); render();
    toast("Snapshot restored");
  }

  // ---------- tree helpers ----------
  function findListContaining(id, list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return { list: list, index: i, node: list[i] };
      var found = findListContaining(id, list[i].children);
      if (found) return found;
    }
    return null;
  }
  function parentOf(id) {
    var f = findListContaining(id, roots);
    if (!f || f.list === roots) return null;
    var stack = roots.slice();
    while (stack.length) {
      var n = stack.pop();
      if (n.children === f.list) return n;
      stack = stack.concat(n.children);
    }
    return null;
  }
  function zoomNode() {
    var list = roots, node = null;
    for (var i = 0; i < zoomPath.length; i++) {
      node = null;
      for (var j = 0; j < list.length; j++) if (list[j].id === zoomPath[i]) { node = list[j]; break; }
      if (!node) return null;
      list = node.children;
    }
    return node;
  }
  function currentList() {
    if (query) return roots; // search always covers the whole tree
    var node = zoomNode();
    if (zoomPath.length && !node) { zoomPath = []; return roots; }
    return node ? node.children : roots;
  }
  function visibleNodes() {
    var out = [];
    (function walk(list) {
      for (var i = 0; i < list.length; i++) {
        if (query && !matches(list[i])) continue;
        out.push(list[i]);
        if (query || !list[i].collapsed) walk(list[i].children);
      }
    })(currentList());
    return out;
  }
  function matches(node) {
    if (!query) return true;
    if (node.text.toLowerCase().indexOf(query.toLowerCase()) !== -1) return true;
    return node.children.some(matches);
  }
  function matchingNodes() {
    var out = [], q = query.toLowerCase();
    (function walk(list) {
      list.forEach(function (n) {
        if (n.text.toLowerCase().indexOf(q) !== -1) out.push(n);
        walk(n.children);
      });
    })(roots);
    return out;
  }

  // ---------- rendering ----------
  var app = document.getElementById("app");
  var searchEl = document.getElementById("search");
  var searchCountEl = document.getElementById("search-count");
  var zoomTitleEl = document.getElementById("zoom-title");

  function render() {
    renderBreadcrumbs();
    renderZoomTitle();
    if (searchCountEl) {
      searchCountEl.textContent = query
        ? countMatches(roots, query) + " matches, Enter jumps to next"
        : "";
    }
    app.innerHTML = "";
    var list = currentList();
    if (!list.length || (query && !visibleNodes().length)) {
      var hint = document.createElement("div");
      hint.className = "empty-hint";
      hint.textContent = query ? "No matches in the whole outline." : "Empty. Click here to add your first item.";
      if (!query) hint.addEventListener("click", function () {
        pushUndo();
        var n = makeNode("");
        list.push(n);
        save(); render(); focusText(n.id, 0);
      });
      app.appendChild(hint);
      return;
    }
    app.appendChild(renderList(list));
  }

  function renderZoomTitle() {
    if (!zoomTitleEl) return;
    var node = query ? null : zoomNode();
    zoomTitleEl.hidden = !node;
    if (node && document.activeElement !== zoomTitleEl) zoomTitleEl.textContent = node.text;
    if (node) {
      zoomTitleEl.oninput = function () { node.text = zoomTitleEl.textContent; save(); renderBreadcrumbs(); };
      zoomTitleEl.onkeydown = function (e) {
        if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); zoomTitleEl.blur(); }
      };
    }
  }

  function renderBreadcrumbs() {
    var nav = document.getElementById("breadcrumbs");
    nav.innerHTML = "";
    function crumb(label, depth) {
      var a = document.createElement("a");
      a.href = "#";
      a.textContent = label;
      a.addEventListener("click", function (e) {
        e.preventDefault();
        zoomPath = zoomPath.slice(0, depth);
        render();
      });
      return a;
    }
    nav.appendChild(crumb("Home", 0));
    var list = roots;
    for (var i = 0; i < zoomPath.length; i++) {
      var sep = document.createElement("span");
      sep.className = "sep"; sep.textContent = "›";
      nav.appendChild(sep);
      var node = null;
      for (var j = 0; j < list.length; j++) if (list[j].id === zoomPath[i]) { node = list[j]; break; }
      if (!node) break;
      nav.appendChild(crumb(node.text.trim() || "(empty)", i + 1));
      list = node.children;
    }
  }

  function highlightMatch(el, text) {
    if (!query) { el.textContent = text; return; }
    var lower = text.toLowerCase(), q = query.toLowerCase(), idx = 0, pos;
    while ((pos = lower.indexOf(q, idx)) !== -1) {
      el.appendChild(document.createTextNode(text.slice(idx, pos)));
      var mark = document.createElement("mark");
      mark.textContent = text.slice(pos, pos + q.length);
      el.appendChild(mark);
      idx = pos + q.length;
    }
    el.appendChild(document.createTextNode(text.slice(idx)));
  }

  function renderList(list) {
    var ul = document.createElement("ul");
    ul.className = "tree";
    list.forEach(function (node) {
      if (query && !matches(node)) return;
      ul.appendChild(renderNode(node));
    });
    return ul;
  }

  function renderNode(node) {
    var li = document.createElement("li");
    li.className = "node" + (node.completed ? " completed" : "") +
      (node.collapsed && !query ? " collapsed" : "") + (node.children.length ? " has-children" : "");
    li.dataset.id = node.id;
    var row = document.createElement("div");
    row.className = "row";
    var bullet = document.createElement("button");
    bullet.className = "bullet";
    bullet.title = "Zoom in";
    bullet.setAttribute("aria-label", "Zoom into item");
    bullet.tabIndex = -1;
    bullet.addEventListener("click", function () {
      // Build full path from roots so zoom works from search results too.
      var path = [], found = false;
      (function walk(list, trail) {
        for (var i = 0; i < list.length && !found; i++) {
          if (list[i].id === node.id) { path = trail.concat(node.id); found = true; return; }
          walk(list[i].children, trail.concat(list[i].id));
        }
      })(roots, []);
      zoomPath = path;
      query = ""; searchEl.value = "";
      render();
    });
    var text = document.createElement("div");
    text.className = "text";
    text.contentEditable = "true";
    text.spellcheck = true;
    highlightMatch(text, node.text);
    text.addEventListener("focus", function () { typingSnapshotTaken = false; });
    text.addEventListener("paste", function (e) { onPaste(e, node, text); });
    text.addEventListener("input", function () {
      if (!typingSnapshotTaken) { pushUndo(); typingSnapshotTaken = true; }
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
    if (node.children.length && (query || !node.collapsed)) li.appendChild(renderList(node.children));
    return li;
  }

  function caretOffset(el) {
    var sel = window.getSelection();
    if (!sel.rangeCount) return el.textContent.length;
    var range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(el);
    range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return range.toString().length;
  }
  function focusText(id, offset) {
    var li = app.querySelector('li.node[data-id="' + id + '"]');
    if (!li) return;
    var el = li.querySelector(":scope > .row .text");
    el.focus();
    if (typeof offset === "number") {
      // Walk text nodes (highlight marks split them) to place the caret.
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var remaining = offset, target = null, pos = 0, n;
      while ((n = walker.nextNode())) {
        if (remaining <= n.textContent.length) { target = n; pos = remaining; break; }
        remaining -= n.textContent.length;
        target = n; pos = n.textContent.length;
      }
      var range = document.createRange(), sel = window.getSelection();
      if (target) range.setStart(target, pos); else range.setStart(el, 0);
      range.collapse(true);
      sel.removeAllRanges(); sel.addRange(range);
    }
    el.scrollIntoView({ block: "nearest" });
  }
  function caretOnFirstOrLastLine(el, dir) {
    var sel = window.getSelection();
    if (!sel.rangeCount) return true;
    var rect = sel.getRangeAt(0).getBoundingClientRect();
    var box = el.getBoundingClientRect();
    var line = parseFloat(getComputedStyle(el).lineHeight) || 24;
    return dir < 0 ? rect.top - box.top < line * 0.6 : box.bottom - rect.bottom < line * 0.6;
  }

  // ---------- editing ----------
  function onPaste(e, node, textEl) {
    e.preventDefault();
    var plain = (e.clipboardData || window.clipboardData).getData("text/plain");
    if (plain.indexOf("\n") === -1) {
      document.execCommand("insertText", false, plain);
      return;
    }
    pushUndo();
    var forest = parseOutlineText(plain);
    if (!forest.length) return;
    var f = findListContaining(node.id, roots);
    if (node.text.trim() === "" && !node.children.length) {
      f.list.splice.apply(f.list, [f.index, 1].concat(forest));
    } else {
      f.list.splice.apply(f.list, [f.index + 1, 0].concat(forest));
    }
    save(); render();
    var last = lastNode(forest);
    if (last) focusText(last.id, last.text.length);
    toast("Pasted as outline");
  }

  function onKey(e, node, textEl) {
    var offset = caretOffset(textEl);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(node, offset); return; }
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault(); moveNode(node, e.key === "ArrowUp" ? -1 : 1, offset); return;
    }
    if (e.key === "Escape" && zoomPath.length) {
      e.preventDefault(); zoomPath.pop(); render(); return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); splitOrInsert(node, offset);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) outdent(node, offset); else indent(node, offset);
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); pushUndo();
      node.completed = !node.completed;
      save(); render(); focusText(node.id, offset);
    } else if (e.key === "." && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (node.children.length) {
        pushUndo();
        node.collapsed = !node.collapsed;
        save(); render(); focusText(node.id, offset);
      }
    } else if (e.key === "Backspace" && e.shiftKey && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); removeNode(node);
    } else if (e.key === "Backspace" && !e.shiftKey && offset === 0) {
      e.preventDefault(); mergeWithPrevious(node);
    } else if (e.key === "ArrowDown" && caretOnFirstOrLastLine(textEl, 1)) {
      e.preventDefault(); moveFocus(node, 1, offset);
    } else if (e.key === "ArrowUp" && caretOnFirstOrLastLine(textEl, -1)) {
      e.preventDefault(); moveFocus(node, -1, offset);
    }
  }

  function splitOrInsert(node, offset) {
    pushUndo();
    var before = node.text.slice(0, offset), after = node.text.slice(offset);
    var fresh = makeNode(after);
    if (after === "" && node.children.length && !node.collapsed) {
      node.children.unshift(fresh);
    } else {
      node.text = before;
      var f = findListContaining(node.id, roots);
      f.list.splice(f.index + 1, 0, fresh);
    }
    save(); render(); focusText(fresh.id, 0);
  }
  function mergeWithPrevious(node) {
    var vis = visibleNodes();
    var idx = vis.findIndex(function (n) { return n.id === node.id; });
    var prev = vis[idx - 1];
    if (!prev) return;
    pushUndo();
    var joinAt = prev.text.length;
    prev.text += node.text;
    prev.children = prev.children.concat(node.children);
    prev.collapsed = false;
    var f = findListContaining(node.id, roots);
    f.list.splice(f.index, 1);
    save(); render(); focusText(prev.id, joinAt);
  }
  function indent(node, offset) {
    var f = findListContaining(node.id, roots);
    if (!f || f.index === 0) return;
    pushUndo();
    var prev = f.list[f.index - 1];
    f.list.splice(f.index, 1);
    prev.children.push(node);
    prev.collapsed = false;
    save(); render(); focusText(node.id, offset);
  }
  function outdent(node, offset) {
    var parent = parentOf(node.id);
    if (!parent) return;
    pushUndo();
    var pf = findListContaining(parent.id, roots);
    var f = findListContaining(node.id, roots);
    f.list.splice(f.index, 1);
    pf.list.splice(pf.index + 1, 0, node);
    save(); render(); focusText(node.id, offset);
  }
  function moveNode(node, dir, offset) {
    var f = findListContaining(node.id, roots);
    var target = f.index + dir;
    if (!f || target < 0 || target >= f.list.length) return;
    pushUndo();
    f.list.splice(f.index, 1);
    f.list.splice(target, 0, node);
    save(); render(); focusText(node.id, offset);
  }
  function duplicate(node, offset) {
    pushUndo();
    var copy = cloneNode(node);
    var f = findListContaining(node.id, roots);
    f.list.splice(f.index + 1, 0, copy);
    save(); render(); focusText(copy.id, offset);
  }
  function removeNode(node) {
    var f = findListContaining(node.id, roots);
    if (!f) return;
    backupSnapshot("before delete");
    pushUndo();
    var vis = visibleNodes();
    var idx = vis.findIndex(function (n) { return n.id === node.id; });
    f.list.splice(f.index, 1);
    save(); render();
    var next = visibleNodes()[Math.max(0, idx - 1)] || visibleNodes()[0];
    if (next) focusText(next.id, next.text.length);
  }
  function moveFocus(node, dir, offset) {
    var vis = visibleNodes();
    for (var i = 0; i < vis.length; i++) {
      if (vis[i].id === node.id) {
        var t = vis[i + dir];
        if (t) focusText(t.id, Math.min(offset, t.text.length));
        return;
      }
    }
  }

  // ---------- export / import ----------
  function toast(msg) {
    var t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }
  document.getElementById("export-btn").addEventListener("click", function () {
    var payload = JSON.stringify({ app: "outliner", version: 1, exportedAt: new Date().toISOString(), roots: roots }, null, 2);
    var blob = new Blob([payload], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "outliner-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    changesSinceExport = 0; saveMeta();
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
          });
        })(list);
        if (!window.confirm("Replace your current outline with this backup? A local snapshot is kept first.")) return;
        backupSnapshot("before import");
        pushUndo();
        roots = dedupeIds(list);
        zoomPath = [];
        save(); render();
        toast("Backup imported");
      } catch (err) { toast("That file is not a valid outliner backup"); }
    };
    reader.readAsText(file);
  });
  var restoreBtn = document.getElementById("restore-btn");
  if (restoreBtn) restoreBtn.addEventListener("click", restoreLatestBackup);
  var undoBtn = document.getElementById("undo-btn");
  if (undoBtn) undoBtn.addEventListener("click", undo);
  var redoBtn = document.getElementById("redo-btn");
  if (redoBtn) redoBtn.addEventListener("click", redo);

  // ---------- search ----------
  var searchTimer = null;
  searchEl.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      query = searchEl.value.trim();
      matchIndex = -1;
      render();
    }, 120);
  });
  searchEl.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { searchEl.value = ""; query = ""; render(); searchEl.blur(); }
    if (e.key === "Enter" && query) {
      e.preventDefault();
      var found = matchingNodes();
      if (!found.length) return;
      matchIndex = (matchIndex + 1) % found.length;
      focusText(found[matchIndex].id, found[matchIndex].text.toLowerCase().indexOf(query.toLowerCase()));
    }
  });

  // ---------- multi-tab sync ----------
  window.addEventListener("storage", function (e) {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      var data = JSON.parse(e.newValue);
      if (!data || !Array.isArray(data.roots)) return;
      if (JSON.stringify(data.roots) === JSON.stringify(roots)) return;
      var conflict = Date.now() - lastLocalSave < 5000;
      pushUndo(); // local version stays recoverable with Ctrl+Z
      roots = dedupeIds(data.roots);
      render();
      toast(conflict
        ? "Another tab saved at the same time. Their version loaded, Ctrl+Z restores yours."
        : "Outline updated from another tab");
    } catch (err) {}
  });

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey &&
        !/INPUT|TEXTAREA/.test(document.activeElement.tagName) &&
        !document.activeElement.classList.contains("text")) {
      e.preventDefault(); undo();
    }
  });

  var versionEl = document.getElementById("version");
  if (versionEl) versionEl.textContent = "v" + VERSION;

  load();
  render();
})();

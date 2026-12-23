# outliner

A Workflowy-inspired outliner. One endless, nestable bullet list, stored entirely in your browser. No account, no server, no tracking.

## Screenshots

![Nested garden project checklist with two completed items in outliner](./sample-outline.png)

A sample outline with nested and completed items.

## Run it

Download the whole folder (Code → Download ZIP on GitHub, or `git clone`), then open `index.html` directly in your browser. No server, build step or install needed.

Optional: if you prefer serving it, bind to localhost only so it is not shared on your network:

```
python3 -m http.server 8000 --bind 127.0.0.1
```

then open http://127.0.0.1:8000

## Use it

Version 0.2.0. Tests: `node tests/run.js`.

- **Enter** - new item
- **Tab / Shift+Tab** - indent / outdent
- **Ctrl+Enter** - mark complete
- **Ctrl+.** - collapse / expand children
- **Ctrl+Shift+Backspace** - delete an item (Backspace on an empty item also deletes it)
- **Click a bullet** - zoom into that branch; breadcrumbs at the top take you back
- **Arrow keys** - move between items
- **Search box** - filters the tree and highlights matches

## Where your data lives

Everything is saved automatically to your browser's `localStorage` on the device you are using:

- It never leaves your device and works offline.
- Clearing browser site data deletes it.
- It does not sync between devices or browsers.
- **Nothing is encrypted.** Anyone with access to your browser profile on this device can read the outline, and exported backups are plain JSON files. Don't store secrets in it.

**Backups:** the Export button downloads the whole outline as a dated, unencrypted JSON file. Import restores from such a file (after a confirmation, since it replaces the current outline). Export regularly if the outline matters to you, and keep the files somewhere safe.

## Editing

- **Enter** splits an item at the cursor. **Backspace** at the start merges with the previous item.
- **Alt+Arrow** moves an item, **Ctrl+D** duplicates it, **Ctrl+Z / Ctrl+Y** undo and redo.
- Cursor position is kept when indenting, completing, collapsing, moving or duplicating.
- Pasting multiple lines creates nested bullets from indentation and bullet markers.
- Search covers the whole outline, expands collapsed matches, highlights every match, shows a count, and Enter in the search box jumps to the next match.
- Zoomed items show an editable title. **Esc** zooms out. Breadcrumbs are keyboard reachable links.
- Local snapshots (last 5) are kept before import, delete and restore. Use **Restore snapshot** to roll back.
- Open tabs stay in sync. If two tabs save at once, a toast explains and Ctrl+Z restores your version.
- Corrupt saved data is preserved under a recovery key instead of being overwritten.

## Architecture

```mermaid
flowchart TD
    A["index.html: editable bullet list"] --> B["app.js: edit and navigate the nested tree"]
    B <-->|"Tree and snapshots"| C["Browser localStorage"]
    B <-->|"Move data between browsers"| D["JSON import and export"]
    B --> E["Restore and render the active list"]
```

## Local setup

```mermaid
flowchart TD
    A["Download or clone the full folder"] --> B["Open index.html in a browser"]
    A --> C["Optional: serve on localhost with Python"]
    A --> D["Node.js: node tests/run.js"]
```

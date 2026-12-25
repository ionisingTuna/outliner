# outliner

> Promo video: [Watch the 8 second promo](promo/promo.mp4)

A Workflowy-inspired outliner. One endless, nestable bullet list, stored entirely in your browser. No account, no server, no tracking.

## See it in action

This 67-second tour shows how to turn a simple list into a weekend plan, focus on one branch, and find a detail again. The video includes captions and uses sample data.

https://github.com/user-attachments/assets/3d905d84-2071-4807-a9ce-0745cd639432

[Watch or download the promo video (MP4)](docs/outliner-promo.mp4)

### Screenshots

**Build a nested outline.** Keep the big picture and the details in one list.

![A weekend trip outline with nested travel, itinerary and packing lists](docs/outliner-outline.png)

**Zoom in.** Work on one branch without losing your place.

![The Saturday branch on its own, with breadcrumbs back to the full trip](docs/outliner-zoom.png)

**Search the whole outline.** Find a match inside a collapsed branch.

![Search for rain jacket, with the matching text highlighted and its parent bullets visible](docs/outliner-search.png)

## Run it

[Open Outliner in your browser](https://outliner.bman3210.workers.dev/) or run it from a local copy:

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

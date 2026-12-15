# outliner

A Workflowy-inspired outliner. One endless, nestable bullet list, stored entirely in your browser. No account, no server, no tracking.

## Run it

Any static file server works. From this directory:

```
python3 -m http.server 8000
```

then open http://localhost:8000

Or just open `index.html` directly in a browser.

## Use it

- **Enter** — new item
- **Tab / Shift+Tab** — indent / outdent
- **Ctrl+Enter** — mark complete
- **Ctrl+.** — collapse / expand children
- **Ctrl+Shift+Backspace** — delete an item (Backspace on an empty item also deletes it)
- **Click a bullet** — zoom into that branch; breadcrumbs at the top take you back
- **Arrow keys** — move between items
- **Search box** — filters the tree and highlights matches

## Where your data lives

Everything is saved automatically to your browser's `localStorage` on the device you are using:

- It never leaves your device and works offline.
- Clearing browser site data deletes it.
- It does not sync between devices or browsers.

**Backups:** the Export button downloads the whole outline as a dated JSON file. Import restores from such a file (after a confirmation, since it replaces the current outline). Export regularly if the outline matters to you.

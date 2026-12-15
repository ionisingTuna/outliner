# outliner

A Workflowy-inspired outliner. One endless, nestable bullet list, stored entirely in your browser. No account, no server, no tracking.

## Run it

Download the whole folder (Code → Download ZIP on GitHub, or `git clone`), then open `index.html` directly in your browser. No server, build step or install needed.

Optional: if you prefer serving it, bind to localhost only so it is not shared on your network:

```
python3 -m http.server 8000 --bind 127.0.0.1
```

then open http://127.0.0.1:8000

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
- **Nothing is encrypted.** Anyone with access to your browser profile on this device can read the outline, and exported backups are plain JSON files. Don't store secrets in it.

**Backups:** the Export button downloads the whole outline as a dated, unencrypted JSON file. Import restores from such a file (after a confirmation, since it replaces the current outline). Export regularly if the outline matters to you, and keep the files somewhere safe.

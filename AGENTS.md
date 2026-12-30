# AGENTS.md — Guide for AI Agents & Contributors

Welcome! **Sweepie** is an open-source animated desktop organizer built with **Electron + React + TypeScript + Vite**.

If you are an AI agent porting Sweepie to **macOS** (either extending this Electron app for macOS or creating a native Swift/AppKit version using the same assets and specs), read **[docs/MACOS_PORTING_GUIDE.md](./docs/MACOS_PORTING_GUIDE.md)** first.

---

## Architecture Overview

```
sweepie/
├── src/
│   ├── core/                # Pure Node.js/TS organizer engine (100% OS-independent & unit-tested)
│   │   ├── types.ts         # Shared domain types, settings, IPC contracts, Undo models
│   │   ├── config.ts        # Default rules/settings + ~/.sweepie persistence
│   │   ├── duplicates.ts    # Size pre-filter + streaming SHA-256 duplicate finder
│   │   ├── sorter.ts        # Category rules, shortcut protection, collision-safe paths
│   │   ├── trashAdvisor.ts  # Non-destructive stale clutter heuristics
│   │   ├── scanner.ts       # Directory scanner + nearest-neighbor icon route ordering
│   │   ├── executor.ts      # Path-contained safe executor + animation sync hooks
│   │   ├── reminders.ts     # When each reminder is due (clock times, so it survives sleep)
│   │   ├── undoJournal.ts   # Full 1-Click Undo (moved files, Trash restore, icon positions)
│   │   └── sandbox.ts       # Safe Mock Desktop Sandbox generator
│   ├── platform/            # OS-specific bridges (Windows Shell COM; add macOS equivalents here)
│   │   ├── windowsIcons.ts  # TS wrapper around platform scripts
│   │   ├── getDesktopIcons.ps1       # Read icon full paths + (x,y) + raw (rawX,rawY) via IFolderView
│   │   ├── setDesktopIcons.ps1       # Restore icon positions via IFolderView::SelectAndPositionItems
│   │   ├── trash.ts                 # Finds and restores trashed items by file identity, never by name
│   │   └── customCharacters.ts       # Loader for user PNG sprite packs in ~/.sweepie/characters/
│   ├── main/                # Electron main process (windows, tray, live fs.watch, IPC)
│   ├── preload/             # Typed contextBridge API (window.sweepie)
│   └── renderer/            # React UI (single SPA with #/overlay and #/panel hash routes)
│       ├── assets/characters/        # Ready-to-use transparent 96x96 horizontal PNG animation strips
│       │   ├── mochi/                # 32-bit pixel Kawaii Roomba (idle, walk, inspect, sweep, celebrate, sleep)
│       │   ├── neko/                 # 32-bit pixel Bipedal Chibi Cat + Feather Duster
│       │   └── dexter/               # 32-bit pixel Forensic Neat-Freak + Broom
│       ├── characters/               # Character registry, SpriteSheetRenderer, SVG Classic rigs
│       ├── overlay/                  # Transparent click-through desktop companion stage & idle engine
│       ├── welcome/                  # First launch: companion, petting, practice sweep, a new file arriving, macOS access, when to tidy
│       ├── panel/                    # Main window (Desktop, History, Reminders, Companion, Settings)
│       └── utils/sound.ts            # Zero-dependency Web Audio sound synthesizer
├── assets/
│   └── master-sheets/       # Original 1024x1024 4x4 chroma-keyed master sprite sheets (re-sliceable at any DPI)
├── tools/
│   └── slice-spritesheet.mjs # Auto chroma-key (green/magenta), despill, midpoint gap cut & foot-align slicer
├── tests/                   # Vitest automated unit & E2E tests
└── docs/
    └── MACOS_PORTING_GUIDE.md        # Complete macOS replication & porting guide
```

---

## Non-Negotiable Safety Invariants

1. **Never permanently delete user files** (`fs.unlink` / `fs.rm` on user desktop items). All deletions MUST route through the OS Trash / Recycle Bin (`electron.shell.trashItem()` or native `FileManager.trashItem`).
2. **Never bypass path containment** in `src/core/executor.ts` (`isStrictlyInsideDir`) or touch protected system files (`desktop.ini`, `.DS_Store`, `.localized`).
3. **Keep `src/core/` free of Electron and OS-specific imports** so all tests run headlessly via `npm test`.
4. **Always default to Sandbox Mode** on first launch so new users and demo recorders can test safely before touching their real Desktop. Only finishing the welcome, or choosing My Desktop, may switch to it, and automatic sorting stays off until someone turns it on.
5. **Zero-injection OS APIs only** — never read/write another system process's memory. Use documented Shell COM on Windows and documented AppleScript/JXA/AppKit/Foundation APIs on macOS.

---

## Interface Style

- **Look like the system.** Use the system font, the user's accent color, real file icons and native menus. Every color in `src/renderer/styles/` has a light and a dark value.
- **Each system gets its own manners.** The shared styles are the Mac look; `windows.css` restyles the same screens for Windows 11, including contrast themes. Wrap button and menu text in `buttonLabel()` or `nativeLabel()` ("Skip Setup" on a Mac, "Skip setup" on Windows), and put the answers to a question in `AnswerButtons`, which orders them.
- **The companion is the only decoration.** No emoji as icons, no sparkles, no colored card borders, no stat tiles.
- **Write plainly.** Say what happened in one short sentence in sentence case: "9 files put away". No emoji, trailing `~`, em dashes or implementation terms such as SHA-256. Personality belongs in the companions' `speechLines`.
- **Problems stay on screen** until dismissed. Good news can fade.
- **Respect Reduce Motion** with `prefersReducedMotion()` and the media query in `base.css`.

---

## Common Commands

```bash
npm install           # Install dependencies
npm run dev           # Launch Vite + Electron dev mode (starts in Sandbox Mode)
npm run typecheck     # Strict TS check for renderer + Electron main/preload
npm test              # Run Vitest unit & E2E tests
npm run test:app      # Drive the real app on a temporary Desktop (build first); pictures go to test-results/app
npm run build         # Production build (dist-electron/ + dist/)
npm run package:dir   # Unpacked Windows build in release/win-unpacked/
npm run package:win   # Windows NSIS installer + portable .exe in release/
```

## Re-slicing Character Sprites (e.g., for macOS Retina `@2x`)

All 3 flagship characters have both pre-sliced `96x96` strips in `src/renderer/assets/characters/` and full `1024x1024` master 4×4 sheets in `assets/master-sheets/`:

```bash
# Re-slice at 128x128 (or any size) — auto-detects green (#00FF00) or magenta (#FF00FF) chroma key
node tools/slice-spritesheet.mjs assets/master-sheets/mochi-sheet.png  src/renderer/assets/characters/mochi  --size 128
node tools/slice-spritesheet.mjs assets/master-sheets/neko-sheet.png   src/renderer/assets/characters/neko   --size 128
node tools/slice-spritesheet.mjs assets/master-sheets/dexter-sheet.png src/renderer/assets/characters/dexter --size 128
```

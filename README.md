# Sweepie ✨🧹

**Sweepie** is an open-source, cute animated desktop organizer for Windows (with a complete [macOS Porting Guide](./docs/MACOS_PORTING_GUIDE.md) for Mac contributors & agents). Pick your favorite 32-bit pixel-art companion — **Mochi** (Kawaii Roomba), **Neko** (Bipedal Chibi Cat with Feather Duster), or **Dexter** (Forensic Neat-Freak with Broom) — and watch them walk right across your desktop to visit messy icons, sweep files into tidy folders, clear exact duplicates, and flag stale clutter for your review.

## Features

- **Real Desktop Icon Tracking (Zero-Injection):** Uses Microsoft's official Windows Shell COM API (`IShellWindows` + `IFolderView`) to locate actual desktop icons so your companion walks directly to each file before sweeping it away (with graceful fallback when icons are hidden or in Sandbox mode).
- **Pluggable Character Companions:** Ships with 3 audited 32-bit pixel-art companions (**Mochi**, **Neko**, **Dexter**), 2 Classic Vector rigs, plus support for custom PNG sprite-sheet packs stored in `%USERPROFILE%\.sweepie\characters\`.
- **Lively Idle Companion Behaviors:** Short back-and-forth stroll anchored around your draggable home spot, Cozy Auto-Nap (`sleep` + `zZz`), Mini Pixel Dust-Bunny Hunt (plus on-cue **🐰 Bunny** button), Real-Time Desktop Clutter Watchdog (`fs.watch`), Curious Cursor Peek, 3-Pet Celebrate Combo, and **🌙 Quiet Mode**.
- **Smart & Safe Organizing + True Full 1-Click Undo:**
  - **Duplicate Detection:** Two-stage byte-size + streaming SHA-256 hashing keeps the cleanest original and flags redundant copies.
  - **Auto-Sorting:** Categorizes files into `Screenshots`, `Images`, `Documents`, `Installers`, `Archives`, `Media`, and `Code & Data` (keeping `.lnk`/`.url` shortcuts and existing folders untouched by default).
  - **Trash Suggestions:** Gently highlights old installers, stale screenshots, empty files/folders, `.tmp` leftovers, and huge untouched files for your approval.
  - **Full 1-Click Undo:** Never permanently deletes — always uses the **Windows Recycle Bin**, restores moved files & deletes empty created folders, auto-recovers trashed items from the Recycle Bin, and snaps real Desktop icons back to their exact original `(x, y)` coordinates!
  - **Mock Desktop Sandbox:** Built-in risk-free demo desktop on first launch.

## Porting to macOS 🍎

See **[AGENTS.md](./AGENTS.md)** and **[docs/MACOS_PORTING_GUIDE.md](./docs/MACOS_PORTING_GUIDE.md)** for full macOS porting instructions (Electron or native Swift/AppKit), JXA Finder icon-coordinate scripts, Trash restore strategy, and all master `1024×1024` sprite sheets in `assets/master-sheets/`.

## Quick Start (Development)

Requirements: **Node.js 20+** on Windows 10/11.

```bash
git clone https://github.com/your-username/sweepie.git
cd sweepie
npm install
npm run dev
```

Sweepie launches in **Mock Sandbox Mode** by default on first run so you can safely test animations, scanning, sweeping, character switching, and Undo before switching to your real Desktop.

## Build & Package Windows Installer

```bash
# Run automated unit tests
npm test

# Typecheck and build production bundles
npm run build

# Build NSIS installer (.exe) + portable (.exe) into release/
npm run package:win
```

## Creating a Custom Character Pack 🎨

You can add your own character without touching the app's source code!

1. Create a folder at `%USERPROFILE%\.sweepie\characters\<your-character-id>\`
2. Add a `manifest.json` and horizontal PNG sprite strips (`idle.png`, `walk.png`, `inspect.png`, `sweep.png`, `celebrate.png`, `sleep.png`):

```json
{
  "id": "boba-bot",
  "name": "Boba Bot",
  "tagline": "Sweeps clutter fueled by brown sugar milk tea",
  "author": "Your Name",
  "kind": "spritesheet",
  "width": 120,
  "height": 120,
  "accentColor": "#d97706",
  "speechLines": {
    "idle": ["Ready to tidy~", "Desktop looks cozy!"],
    "walk": ["On my way!", "Rolling over!"],
    "inspect": ["Hmm, what is this?", "Scanning..."],
    "sweep": ["Sweep sweep ✨", "All clean!"],
    "celebrate": ["Spotless desktop! 🎉"],
    "sleep": ["zZz..."]
  },
  "sheets": {
    "idle": { "file": "idle.png", "frames": 4, "fps": 6 },
    "walk": { "file": "walk.png", "frames": 6, "fps": 10 },
    "inspect": { "file": "inspect.png", "frames": 4, "fps": 6 },
    "sweep": { "file": "sweep.png", "frames": 6, "fps": 12 },
    "celebrate": { "file": "celebrate.png", "frames": 6, "fps": 10 },
    "sleep": { "file": "sleep.png", "frames": 2, "fps": 2 }
  }
}
```

3. Open **Sweepie -> Characters -> Reload Custom Packs** and select your character!

> **Tip:** Have a 4×4 chroma-keyed sprite sheet (idle, walk, sweep, celebrate/sleep on `#00FF00` green)? Run our built-in slicer to automatically remove the background, despill edges, and foot-align all 16 frames into Sweepie strips:
> ```bash
> node tools/slice-spritesheet.mjs path/to/sheet.png "%USERPROFILE%\.sweepie\characters\my-pet" --size 96
> ```

## License

MIT — see [LICENSE](./LICENSE).

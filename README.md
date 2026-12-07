# Sweepie ✨🧹

**Sweepie** is an open-source, cute animated desktop organizer for **Windows & macOS**. Pick your favorite 32-bit pixel-art companion — **Harry Potter** (Gryffindor Wizard flying a Nimbus 2000 & casting wand spells), **Mochi** (Kawaii Roomba), **Neko** (Bipedal Chibi Cat), **Dexter**, **Elliot**, **Byte**, or **Clippy** — and watch them move right across your desktop to visit messy icons, sweep files into tidy folders, auto-sort new downloads live, clear exact duplicates, and flag stale clutter for your review.

## Features

- **Real Desktop Icon Tracking (Zero-Injection — Windows & macOS):** Uses official **Windows Shell COM (`IShellWindows` + `IFolderView`)** on Windows and **Finder Scripting Bridge (JXA)** on macOS so your companion walks/flies directly to each actual desktop icon and lines up icons into neat columns (with graceful fallback when Stacks/Sort By are enabled or in Sandbox mode).
- **Pluggable Character Companions:** Ships with 7 audited 32-bit pixel-art companions (**Harry Potter**, **Mochi**, **Neko**, **Dexter**, **Elliot**, **Byte**, **Clippy**), 2 Classic Vector rigs, plus custom PNG sprite-sheet packs stored in `~/.sweepie/characters/`.
  - **Harry Potter Special Animations:** Idles with a fluttering Golden Snitch, *Lumos* glow, and levitating Hogwarts spellbook; rides his **Nimbus 2000** while sweeping & sorting; and shoots glowing **wand spark projectiles** (*Wingardium Leviosa*) to levitate individual folders into neat columns!
- **Lively Idle & Live Auto-Sort Behaviors:** Short back-and-forth stroll around your draggable home spot, Cozy Auto-Nap (`sleep` + `zZz`), Mini Pixel Dust-Bunny Hunt, **Live Auto-Sort for Newly Downloaded / Dropped Files** (waits for browser downloads `.crdownload`/`.download`/`.part` to finish, then animates your companion to sort them live!), Curious Cursor Peek, 3-Pet Celebrate Combo, and **🌙 Quiet Mode**.
- **Smart & Safe Organizing + True Full 1-Click Undo:**
  - **Duplicate Detection:** Two-stage byte-size + streaming SHA-256 hashing keeps the cleanest original and flags redundant copies.
  - **Auto-Sorting, Custom Rules & `"For Review"` Catch-All:** Categorizes files into `Screenshots`, `Images`, `Documents`, `Installers`, `Archives`, `Media`, and `Code & Data`, routes unsure/unknown file types into a customizable **`For Review`** folder, and lets you add/edit/delete custom sorting rules right in Settings (keeping `.app`/`.webloc`/`.alias`/`.lnk`/`.url` shortcuts and existing folders untouched by default).
  - **Trash Suggestions:** Gently highlights old installers (`.dmg`, `.pkg`, `.exe`, `.msi`), stale screenshots, empty files/folders, `.tmp` leftovers, and huge untouched files for your approval — and automatically sorts unchecked files into their matching folders so nothing is left loose on your Desktop.
  - **Full 1-Click Undo:** Never permanently deletes — always uses **macOS Trash** / **Windows Recycle Bin**, restores moved files & removes empty created folders, auto-recovers trashed items (tracking exact `~/.Trash` paths on macOS), and snaps real Desktop icons back to their original `(x, y)` coordinates!
  - **Mock Desktop Sandbox:** Built-in risk-free demo desktop on first launch.

## Quick Start (Development)

Requirements: **Node.js 20+** on **macOS** or **Windows 10/11**.

```bash
git clone https://github.com/vatsal28/sweepie.git
cd sweepie
npm install
npm run dev
```

Sweepie launches in **Mock Sandbox Mode** by default on first run so you can safely test animations, scanning, sweeping, character switching, and Undo before switching to your real Desktop.

## Build & Package (macOS & Windows)

```bash
# Run automated unit tests & strict typecheck
npm run typecheck
npm test

# Typecheck and build production bundles
npm run build

# macOS: build unpacked Sweepie.app (release/mac-arm64/Sweepie.app) or .dmg + .zip
npm run package:mac:dir
npm run package:mac

# Windows: build NSIS installer (.exe) + portable (.exe) into release/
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

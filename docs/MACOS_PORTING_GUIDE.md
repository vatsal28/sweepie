# macOS Porting & Replication Guide (For AI Agents & Developers) 🍎✨

This guide provides everything an AI agent or engineer needs to bring **Sweepie** to **macOS** with 100% feature parity — whether by **extending this Electron codebase to macOS (Recommended, fastest)** or building a **native Swift / SwiftUI / AppKit macOS app** using the exact same pixel-art assets and organizer rules.

---

## 1. What Already Works Out of the Box on macOS (Zero Rewriting Needed!)

If extending this Electron codebase:
- **Entire Core Engine (`src/core/`):** 100% pure Node.js/TypeScript. Works identically on macOS:
  - `duplicates.ts` (byte-size pre-filter + streaming SHA-256)
  - `sorter.ts` (categories, `.webloc`/`.app`/`.alias` ignore extensions — see §3.5)
  - `trashAdvisor.ts` (old `.dmg`/`.pkg` installers, old `Screenshot*` / `Screen Shot*` files, empty files/folders, `.tmp`/`.crdownload`)
  - `scanner.ts`, `executor.ts`, `undoJournal.ts`, `sandbox.ts`
- **Entire Renderer UI & Companion Engine (`src/renderer/`):**
  - All 3 audited 32-bit pixel-art companions (**Mochi**, **Neko**, **Dexter**) + 2 Classic Vector rigs + custom pack loader (`~/.sweepie/characters/`)
  - Transparent click-through overlay stage, 60fps movement, particles, speech bubbles, Web Audio sound effects
  - Short back-and-forth idle stroll around draggable home base, Cozy Auto-Nap (`sleep`), Mini Pixel Dust-Bunny Hunt, Live Clutter Watchdog reaction, Cursor Peek, 3-Pet Celebrate Combo, Quiet Mode
  - Dashboard UI (Tidy, Characters, Full Undo, Settings)
- **Safe Trash Deletion:** `electron.shell.trashItem(filePath)` natively moves files to **macOS Trash** (`~/.Trash`) with Finder sound/metadata support!
- **Desktop Path:** `app.getPath('desktop')` resolves to `~/Desktop` automatically.

---

## 2. Included Assets for macOS Replication

All artwork is already verified frame-by-frame for zero AI limb/edge artifacts and included in this repo:

| Character | Ready-to-Use Transparent Strips (`96×96` per frame) | Master `1024×1024` 4×4 Sheet | Chroma Key |
| :--- | :--- | :--- | :--- |
| **Mochi** (Kawaii Roomba) | `src/renderer/assets/characters/mochi/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/mochi-sheet.png` | Green (`#00FF00`) |
| **Neko** (Bipedal Chibi Cat + Duster) | `src/renderer/assets/characters/neko/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/neko-sheet.png` | Green (`#00FF00`) |
| **Dexter** (Forensic Neat-Freak + Broom) | `src/renderer/assets/characters/dexter/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/dexter-sheet.png` | Magenta (`#FF00FF`) |
| **Elliot** (*Mr. Robot* Hacker + Terminal) | `src/renderer/assets/characters/elliot/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/elliot-sheet.png` | Magenta (`#FF00FF`) |
| **Byte** (Astro-Bot / WALL-E Hover Droid) | `src/renderer/assets/characters/byte/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/byte-sheet.png` | Magenta (`#FF00FF`) |
| **Clippy** (Redeemed Paperclip + Duster) | `src/renderer/assets/characters/clippy/{idle,walk,inspect,sweep,celebrate,sleep}.png` | `assets/master-sheets/clippy-sheet.png` | Magenta (`#FF00FF`) |

**Frame layout per strip:**
- `idle.png` — 4 horizontal frames (`~3.0–3.5 fps`)
- `walk.png` — 4 horizontal frames (`~8.5–9.0 fps`)
- `inspect.png` — 2 horizontal frames (`~3.5–4.0 fps`)
- `sweep.png` — 4 horizontal frames (`~8.5–10.0 fps`)
- `celebrate.png` — 2 horizontal frames (`~5.0 fps`)
- `sleep.png` — 2 horizontal frames (`~1.6–1.8 fps`)

Need higher-res sprites for macOS Retina displays? Re-run `tools/slice-spritesheet.mjs` with `--size 128` or `--size 192` on `assets/master-sheets/*.png`.

---

## 3. Exact macOS Platform Implementations (`src/platform/macos*.ts`)

Only 4 small Windows-specific areas need macOS equivalents. Create `src/platform/macosIcons.ts` (and dispatch on `process.platform === 'darwin'` in a thin `src/platform/desktopBridge.ts` facade):

### 3.1 Reading Real macOS Desktop Icon Coordinates
Use **JXA (JavaScript for Automation)** via `osascript -l JavaScript` talking to Finder's official scripting bridge (zero injection, built into every macOS version):

```javascript
// src/platform/getDesktopIcons.jxa
const finder = Application('Finder');
const out = [];
try {
  const items = finder.desktop.items();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    try {
      const pos = item.desktopPosition(); // [x, y] in global logical screen points (already DIPs!)
      const posixPath = decodeURIComponent(item.url().replace(/^file:\/\//, ''));
      const cleanPath = posixPath.endsWith('/') ? posixPath.slice(0, -1) : posixPath;
      out.push({
        filePath: cleanPath,
        fileName: item.name(),
        x: Math.round(pos[0]),
        y: Math.round(pos[1]),
        rawX: Math.round(pos[0]),
        rawY: Math.round(pos[1])
      });
    } catch (_) {}
  }
} catch (_) {}
JSON.stringify(out);
```

**macOS-specific notes:**
- `desktopPosition()` already returns **logical macOS screen points (DIPs)** — subtract `screen.getPrimaryDisplay().workArea.x / y` (which accounts for the macOS menu bar height, ~25–38px!).
- Requires macOS **Automation permission** (macOS prompts the user once to allow Sweepie to control Finder). Add `NSAppleEventsUsageDescription` to `Info.plist` / `electron-builder.yml`.
- If **Use Stacks** or **Sort By** (anything other than *None*) is enabled in Finder Desktop View Options, `desktopPosition()` may throw or return uniform slots — catch gracefully and return `[]` so Sweepie falls back seamlessly to smooth screen waypoints!

### 3.2 Restoring Exact macOS Desktop Icon Positions (Full Undo)
```javascript
// src/platform/setDesktopIcons.jxa
// Pass JSON path via argv: osascript -l JavaScript setDesktopIcons.jxa /tmp/positions.json
ObjC.import('Foundation');
function run(argv) {
  const raw = $.NSString.stringWithContentsOfFileEncodingError(argv[0], $.NSUTF8StringEncoding, null);
  const targets = JSON.parse(ObjC.unwrap(raw));
  const wanted = new Map(targets.map((t) => [t.filePath, [t.rawX, t.rawY]]));
  const finder = Application('Finder');
  let positioned = 0;
  try {
    const items = finder.desktop.items();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        const p = decodeURIComponent(item.url().replace(/^file:\/\//, '')).replace(/\/$/, '');
        if (wanted.has(p)) {
          item.desktopPosition = wanted.get(p);
          positioned++;
          wanted.delete(p);
        }
      } catch (_) {}
    }
  } catch (_) {}
  return JSON.stringify({ positioned, missing: wanted.size, autoArrange: false });
}
```

### 3.3 Auto-Restoring Trashed Files from macOS Trash (Full Undo)
When `shell.trashItem(sourcePath)` moves `/Users/you/Desktop/foo.pdf` into `~/.Trash`, macOS places it at `~/.Trash/foo.pdf` (or `~/.Trash/foo 14.32.01.pdf` if a file with the same name was already in Trash).

**Recommended bulletproof strategy for macOS Full Undo:**
1. **Snapshot `~/.Trash` before `shell.trashItem(sourcePath)`** (or scan `~/.Trash` immediately after `shell.trashItem`) to record the exact resulting `trashedPath` inside `~/.Trash` on each `UndoRecord` (e.g. `trashedPath?: string`)!
2. On **Full Undo**, simply `fs.rename(record.trashedPath, record.sourcePath)` (if `record.trashedPath` still exists in `~/.Trash`)!
   - **Zero AppleScript fragility, zero localization issues, works instantaneously, handles duplicate filenames in Trash accurately!**
   - Fallback: if `trashedPath` was not captured, check `path.join(os.homedir(), '.Trash', path.basename(sourcePath))`.
3. Note: Reading/moving from `~/.Trash` on macOS Ventura/Sonoma/Sequoia may prompt for standard Desktop/Trash access (and in sandboxed Mac App Store builds requires a security-scoped bookmark; for direct `.dmg` open-source distribution, non-sandboxed Electron works smoothly).

### 3.4 Electron Overlay Window & Menu Bar Tray on macOS
Update `src/main/windows.ts` and `src/main/tray.ts` for `process.platform === 'darwin'`:
- **Overlay Window:**
  - `transparent: true`, `frame: false`, `hasShadow: false`, `skipTaskbar: true`, `type: 'panel'` (allows floating gently above spaces without stealing focus), `alwaysOnTop: true`.
  - Call `overlay.setAlwaysOnTop(true, 'floating')` and `overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`.
  - Keep `overlay.setIgnoreMouseEvents(true, { forward: true })` (works cleanly on macOS!).
  - Do NOT call `panel.setAlwaysOnTop(true/false)` focus hack if unnecessary — `app.focus({ steal: true })` + `panel.show()` brings the Dashboard cleanly to front on macOS.
- **Menu Bar Tray Icon (`src/main/tray.ts`):**
  - Electron `nativeImage.createFromBuffer` expects **BGRA on Windows** and **RGBA on macOS**! Swap `r`/`b` channel order when `process.platform === 'darwin'` (or use a `18x18` + `36x36@2x` PNG icon for Retina sharpness).
- **Open Trash Button (`src/main/ipc.ts`):**
  - On macOS: `shell.openPath(path.join(os.homedir(), '.Trash'))` (replaces `explorer.exe shell:RecycleBinFolder`).
- **Dock behavior:**
  - Keep `app.dock?.show()` while the Panel is open, or optionally hide Dock icon when minimized to Menu Bar (`app.dock?.hide()`).

### 3.5 macOS-Specific File & Shortcut Rules (`src/core/`)
Add these tiny macOS-friendly defaults in `src/core/sorter.ts`, `src/core/trashAdvisor.ts`, and `src/core/config.ts`:
- **Protected names (`PROTECTED_NAMES`):** Already includes `.ds_store`; also add `.localized`.
- **Shortcuts/App bundles (`isShortcutFile`):** Treat `.webloc`, `.alias`, and `.app` (macOS app bundles are directories!) as shortcuts/apps so they stay untouched on Desktop when `ignoreShortcuts: true`.
- **Installers (`trashAdvisor.ts`):** Add `.dmg` and `.pkg` alongside `.exe` and `.msi`.
- **macOS Screenshots (`sorter.ts` & `trashAdvisor.ts`):** Already handles `Screenshot` and `Screen Shot` prefixes (matching macOS default `"Screenshot 2026-12-01 at 10.15.00 AM.png"`).

### 3.6 `electron-builder.yml` Addition for macOS `.dmg` & `.zip`
```yaml
mac:
  category: public.app-category.utilities
  target:
    - target: dmg
      arch:
        - arm64
        - x64
    - target: zip
      arch:
        - arm64
        - x64
  extendInfo:
    NSDesktopFolderUsageDescription: "Sweepie needs access to your Desktop folder to scan, sort, and tidy files with your companion."
    NSAppleEventsUsageDescription: "Sweepie asks Finder for your Desktop icon positions so your companion can walk directly to each icon and restore positions on Undo."
extraResources:
  - from: src/platform
    to: platform
    filter:
      - "*.ps1"
      - "*.jxa"
```

---

## 4. Alternative: Native Swift / SwiftUI / AppKit Port Blueprint

If an agent is tasked with building a **100% native macOS Swift app** (lightweight `< 15 MB` binary, zero Electron memory overhead):
1. **Reuse all sprite strips directly** from `src/renderer/assets/characters/{mochi,neko,dexter}/*.png` (slice horizontally into `[NSImage]` / `[CGImage]` frames using the frame counts in §2, draw with `.interpolation(.none)` for crisp pixel art).
2. **Transparent Overlay:** Full-screen `NSPanel` with `styleMask = [.borderless, .nonactivatingPanel]`, `isOpaque = false`, `backgroundColor = .clear`, `level = .floating`, `collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]`, toggling `ignoresMouseEvents` via `NSEvent.addGlobalMonitorForEvents(matching: .mouseMoved)` hit-testing the companion's `CGRect`.
3. **Menu Bar & Dashboard:** `MenuBarExtra` (macOS 13+) + SwiftUI `Window` mirroring the 4 tabs (`Tidy`, `Characters`, `Undo`, `Settings`) and Sandbox Mode toggle.
4. **Core Engine:** Port the 6 small pure modules in `src/core/` (`duplicates`, `sorter`, `trashAdvisor`, `scanner`, `executor`, `undoJournal`) directly to Swift (`CryptoKit.SHA256`, `FileManager.default.trashItem(at:resultingItemURL:)` — note that Apple's `trashItem` literally returns `resultingItemURL` in `~/.Trash` directly for effortless Full Undo!).
5. **Desktop Icons & Live Watchdog:** Use `NSAppleScript` / `Process("/usr/bin/osascript")` with the JXA scripts in §3.1–3.2, and `DispatchSource.makeFileSystemObjectSource` on `~/Desktop` for the Live Clutter Watchdog.

---

## 5. Verification Checklist for the Mac Agent

Before declaring a macOS build complete, verify:
- [ ] `npm run typecheck` and `npm test` pass cleanly on macOS.
- [ ] **Sandbox Mode:** Companion floats transparently over macOS wallpaper (zero opaque background), clicks pass through everywhere except companion hitbox, mock icons sweep away cleanly, and **Full Undo** restores everything.
- [ ] **Characters:** Mochi, Neko, and Dexter render crisp pixel art on Retina displays with zero blur (`image-rendering: pixelated`) across `idle`, `walk`, `inspect`, `sweep`, `celebrate`, and `sleep`.
- [ ] **Idle Behaviors:** Short back-and-forth stroll around draggable home spot, Auto-Nap (`sleep`), Dust-Bunny Hunt (`🐰 Bunny`), Cursor Peek, 3-Pet Celebrate Combo, and Quiet Mode all work.
- [ ] **Real Desktop Mode:** Finder Automation permission prompt appears cleanly, real Desktop icon coordinates are detected when Finder *Sort By: None* & *Stacks: Off*, and graceful waypoint fallback works when Stacks/Sort By are enabled.
- [ ] **Full 1-Click Undo on Real Desktop:** Sorted files return from category folders, empty folders are removed, trashed files return from `~/.Trash`, and icon positions snap back.
- [ ] **Packaging:** `npm run package:mac` (or Xcode Archive for Swift) produces a runnable `.dmg` / `.app`.

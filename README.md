# Sweepie

Sweepie tidies your desktop. A small pixel-art companion walks over to each file and puts it in the right folder while you watch. It runs on macOS and Windows.

## What it does

- **Sorts files into folders** such as Documents, Screenshots and Archives. You can change the folders and what goes in them. Anything it doesn't recognize goes in one folder for you to look at.
- **Finds extra copies** by comparing file contents, keeps the original and moves the rest to the Trash.
- **Suggests old files for the Trash**, such as installers and screenshots you haven't touched in weeks. You choose which ones go.
- **Undoes any sweep.** Files, Trash items and icon positions go back where they were. Sweepie never deletes anything permanently.
- **Puts new files away as they arrive**, if you want it to. It waits for downloads to finish first.
- **Lines up the icons** that are left, unless Finder or Windows is already arranging them.
- **Starts with practice files.** The welcome has you sweep them and undo it before Sweepie goes near your own desktop.

There are seven companions, and you can [add your own](#creating-a-custom-character-pack). Drag one anywhere, point at it for controls, or right-click it for the menu. Quiet Mode puts it to sleep.

It can also remind you of things. Open **Reminders** to switch on the one for drinking water, or add your own, either every so often or at a set time each day.

## Quick Start (Development)

Requirements: **Node.js 20+** on **macOS** or **Windows 10/11**.

```bash
git clone https://github.com/vatsal28/sweepie.git
cd sweepie
npm install
npm run dev
```

The first run opens the welcome. To see it again, choose **Settings > See the welcome again**, or **Help > Welcome to Sweepie** on a Mac.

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

On Windows, turn on **Developer Mode** in Settings first. The packaging tool unpacks files that Windows otherwise only lets an administrator create.

Pushing a `release/…` branch builds the Windows installer on GitHub, installs it and tests the installed app. The files are on the run's page under **Artifacts**. Nothing is published.

## Creating a Custom Character Pack

You don't need to touch the source code.

1. Create a folder at `~/.sweepie/characters/<your-character-id>/` (on Windows, `%USERPROFILE%\.sweepie\characters\<your-character-id>\`)
2. Add a `manifest.json` and horizontal PNG sprite strips (`idle.png`, `walk.png`, `inspect.png`, `sweep.png`, `celebrate.png`, `sleep.png`):

```json
{
  "id": "boba-bot",
  "name": "Boba Bot",
  "tagline": "A robot that runs on milk tea.",
  "author": "Your Name",
  "kind": "spritesheet",
  "width": 120,
  "height": 120,
  "accentColor": "#d97706",
  "speechLines": {
    "idle": ["Ready when you are.", "Is it tea time?"],
    "walk": ["On my way.", "Rolling over."],
    "inspect": ["What is this?", "Let me see."],
    "sweep": ["Got it.", "In it goes."],
    "celebrate": ["All done."],
    "sleep": ["Zzz."]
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

3. In Sweepie, open **Companion**, choose **Reload** under "Your own companions", then pick your character.

> **Tip:** Have a 4×4 chroma-keyed sprite sheet (idle, walk, sweep, celebrate/sleep on `#00FF00` green)? Run our built-in slicer to automatically remove the background, despill edges, and foot-align all 16 frames into Sweepie strips:
> ```bash
> node tools/slice-spritesheet.mjs path/to/sheet.png "%USERPROFILE%\.sweepie\characters\my-pet" --size 96
> ```

## License

MIT. See [LICENSE](./LICENSE).

# Contributing to Sweepie ✨

Thank you for wanting to make **Sweepie** even cuter and more useful!

## Development Workflow

1. Fork and clone the repo.
2. Run `npm install`.
3. Run `npm test` to make sure all core organizer tests pass.
4. Run `npm run dev` to launch the live overlay and control panel in Sandbox Mode.

## Project Structure

- `src/core/` — Pure Node.js/TypeScript organizer engine (duplicate detection, sorting, trash advisor, safe executor, Undo journal, sandbox). Keep Electron imports out of `src/core/` so it stays 100% unit-testable.
- `src/platform/` — OS integrations (Windows Shell COM desktop icon position bridge).
- `src/main/` & `src/preload/` — Electron main process, windows, system tray, and typed IPC bridge.
- `src/renderer/` — React + TypeScript UI for the transparent desktop overlay, character rigs (`Mochi`, `Neko`, custom sprite sheets), particle engine, and Control Panel.
- `tests/` — Vitest unit and integration tests.

## Adding a Built-in Character Rig

1. Create a folder in `src/renderer/characters/<id>/`.
2. Implement a React component accepting `CharacterRigProps` (`state`, `facing`, `size`).
3. Register its manifest and component in `src/renderer/characters/registry.tsx`.

## Safety Guidelines

- Never add permanent deletion (`fs.rm`/`fs.unlink` on user files). User-facing deletions must always route through the Recycle Bin adapter (`trashFn` / `shell.trashItem`).
- Never bypass path containment checks in `src/core/executor.ts`.

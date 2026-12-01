import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getCustomCharactersDir } from '../core/config';
import type { CharacterManifest, CharacterState } from '../core/types';

const STATES: CharacterState[] = [
  'idle',
  'walk',
  'inspect',
  'sweep',
  'celebrate',
  'sleep'
];

export async function loadCustomCharacterPacks(
  dir = getCustomCharactersDir()
): Promise<CharacterManifest[]> {
  try {
    await fs.mkdir(dir, { recursive: true });
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const packs: CharacterManifest[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const packDir = path.join(dir, entry.name);
      const manifestPath = path.join(packDir, 'manifest.json');
      try {
        const raw = await fs.readFile(manifestPath, 'utf8');
        const parsed = JSON.parse(raw) as CharacterManifest;
        if (!parsed.id || !parsed.name || parsed.kind !== 'spritesheet') continue;

        const resolvedSheets: CharacterManifest['sheets'] = {};
        if (parsed.sheets) {
          for (const state of STATES) {
            const def = parsed.sheets[state];
            if (!def || !def.file) continue;
            const imgPath = path.join(packDir, def.file);
            try {
              const imgBuf = await fs.readFile(imgPath);
              const ext = path.extname(def.file).toLowerCase().replace('.', '') || 'png';
              const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
              resolvedSheets[state] = {
                ...def,
                url: `data:${mime};base64,${imgBuf.toString('base64')}`
              };
            } catch {
              // Fallback to file URL if unreadable
              resolvedSheets[state] = {
                ...def,
                url: pathToFileURL(imgPath).toString()
              };
            }
          }
        }

        packs.push({
          ...parsed,
          pixelated: parsed.pixelated ?? true,
          width: parsed.width || 110,
          height: parsed.height || 110,
          accentColor: parsed.accentColor || '#ff8fab',
          sheets: resolvedSheets
        });
      } catch {
        // Ignore invalid pack folders
      }
    }

    return packs;
  } catch {
    return [];
  }
}

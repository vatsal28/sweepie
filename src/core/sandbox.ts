import fs from 'node:fs/promises';
import path from 'node:path';
import { getSandboxDir } from './config';
import type { DesktopIconPoint } from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface SampleFileSpec {
  name: string;
  content?: string;
  isDirectory?: boolean;
  ageDays?: number;
}

const SAMPLE_CLUTTER: SampleFileSpec[] = [
  {
    name: 'Quarterly_Report.pdf',
    content: '%PDF-1.4\nQuarterly report, practice copy\n',
    ageDays: 4
  },
  {
    name: 'Quarterly_Report (1).pdf',
    content: '%PDF-1.4\nQuarterly report, practice copy\n',
    ageDays: 2
  },
  {
    name: 'Cat_Pic.png',
    content: 'PNG_MOCK_IMAGE_DATA_MOCHI_AND_NEKO_BEST_FRIENDS_2026',
    ageDays: 5
  },
  {
    name: 'Cat_Pic - Copy.png',
    content: 'PNG_MOCK_IMAGE_DATA_MOCHI_AND_NEKO_BEST_FRIENDS_2026',
    ageDays: 1
  },
  {
    name: 'Screenshot_2026_Design.png',
    content: 'PNG_FRESH_SCREENSHOT_TODAY_UI_MOCKUP',
    ageDays: 1
  },
  {
    name: 'Screenshot_Old_Receipt.png',
    content: 'PNG_OLD_SCREENSHOT_FROM_LAST_MONTH',
    ageDays: 45
  },
  {
    name: 'OldGameSetup.exe',
    content: 'MZ_MOCK_INSTALLER_PAYLOAD_OLD_BUILD_1_0_4',
    ageDays: 28
  },
  {
    name: 'Project_Backup.zip',
    content: 'PK_MOCK_ARCHIVE_ZIP_CONTENT_2026',
    ageDays: 3
  },
  {
    name: 'Meeting_Notes.md',
    content: '# Meeting Notes\n- Ship Sweepie v0.1\n- Add Mochi & Neko!\n',
    ageDays: 2
  },
  {
    name: 'Unfinished_Download.crdownload',
    content: 'PARTIAL_TEMP_DATA',
    ageDays: 6
  },
  {
    name: 'Empty_Draft.txt',
    content: '',
    ageDays: 10
  },
  {
    name: 'Empty Folder',
    isDirectory: true,
    ageDays: 12
  },
  {
    name: 'My Favorite App.lnk',
    content: 'MOCK_SHORTCUT_SHOULD_STAY_UNTOUCHED',
    ageDays: 30
  }
];

/** The same clutter under the names it would have on a Mac. */
const MAC_NAMES: Record<string, string> = {
  'Quarterly_Report.pdf': 'Quarterly Report.pdf',
  'Quarterly_Report (1).pdf': 'Quarterly Report copy.pdf',
  'Cat_Pic.png': 'Cat.png',
  'Cat_Pic - Copy.png': 'Cat copy.png',
  'Screenshot_2026_Design.png': 'Screenshot 2026-12-04 at 09.41.07.png',
  'Screenshot_Old_Receipt.png': 'Screenshot 2026-10-19 at 18.22.40.png',
  'OldGameSetup.exe': 'Old Game Installer.dmg',
  'Project_Backup.zip': 'Project Backup.zip',
  'Meeting_Notes.md': 'Meeting Notes.md',
  'Unfinished_Download.crdownload': 'Unfinished Download.crdownload',
  'Empty_Draft.txt': 'Empty Draft.txt',
  'Empty Folder': 'untitled folder',
  'My Favorite App.lnk': 'My Favorite Site.webloc'
};

/** Saves the made-up file the welcome uses to show a new file arriving, and returns its path. */
export async function addPracticeArrival(sandboxDir: string, platform: string): Promise<string> {
  // Sorts last, so the practice icons already on screen don't shuffle along to make room
  const name = platform === 'darwin' ? 'Vacation Plans.pdf' : 'Vacation_Plans.pdf';
  const target = path.join(sandboxDir, name);
  await fs.writeFile(target, '%PDF-1.4\nVacation plans, practice file\n', 'utf8');
  return target;
}

export async function resetSandboxDesktop(
  sandboxDir = getSandboxDir(),
  nowMs = Date.now(),
  platform = 'win32'
): Promise<string> {
  await fs.rm(sandboxDir, { recursive: true, force: true });
  await fs.mkdir(sandboxDir, { recursive: true });

  for (const item of SAMPLE_CLUTTER) {
    const name = platform === 'darwin' ? (MAC_NAMES[item.name] ?? item.name) : item.name;
    const target = path.join(sandboxDir, name);
    if (item.isDirectory) {
      await fs.mkdir(target, { recursive: true });
    } else {
      await fs.writeFile(target, item.content ?? '', 'utf8');
    }

    if (item.ageDays && item.ageDays > 0) {
      const targetTime = new Date(nowMs - item.ageDays * MS_PER_DAY);
      await fs.utimes(target, targetTime, targetTime);
    }
  }

  return sandboxDir;
}

export async function ensureSandboxDesktop(
  sandboxDir = getSandboxDir(),
  platform = 'win32'
): Promise<string> {
  try {
    const entries = await fs.readdir(sandboxDir);
    if (entries.length > 0) return sandboxDir;
  } catch {
    // Does not exist yet
  }
  return resetSandboxDesktop(sandboxDir, Date.now(), platform);
}

/**
 * Generates clean desktop-grid coordinates for files inside the sandbox folder
 * so the transparent overlay can display mock desktop icons and Mochi/Neko can
 * walk straight up to each one during Sandbox demos!
 */
export async function buildSandboxIconLayout(
  sandboxDir: string,
  bounds: { width: number; height: number }
): Promise<DesktopIconPoint[]> {
  let names: string[];
  try {
    names = (await fs.readdir(sandboxDir)).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }

  const startX = 48;
  const startY = 48;
  const cellW = 104;
  const cellH = 108;
  const maxRows = Math.max(3, Math.floor((bounds.height - 140) / cellH));

  return names.map((fileName, idx) => {
    const col = Math.floor(idx / maxRows);
    const row = idx % maxRows;
    return {
      filePath: path.join(sandboxDir, fileName),
      fileName,
      x: Math.min(bounds.width - 120, startX + col * cellW),
      y: startY + row * cellH,
      width: 76,
      height: 80
    };
  });
}

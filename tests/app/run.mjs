// Drives the real app through a first launch and a real sweep, saving a picture of every step.
// Run `npm run build` first, then `npm run test:app`. Pictures go to test-results/app.
// Set SWEEPIE_TEST_APP to an installed Sweepie to check that instead. It can't be given a temporary
// Desktop, so nothing real is swept.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const pictures = path.join(here, '../../test-results/app');
const isWindows = process.platform === 'win32';
const installedApp = process.env.SWEEPIE_TEST_APP;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the current check has found so far. GitHub shows ten notes per step, so each check gets one. */
let findings = [];
const report = (title, detail) => findings.push(`${title}: ${detail}`);

async function open(scheme, scale, savedSettings) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sweepie-home-'));
  const desktop = path.join(home, 'Desktop');
  fs.mkdirSync(desktop);
  if (savedSettings) {
    fs.mkdirSync(path.join(home, '.sweepie'));
    fs.writeFileSync(path.join(home, '.sweepie/settings.json'), JSON.stringify(savedSettings));
  }
  const app = await electron.launch({
    executablePath: installedApp ?? createRequire(import.meta.url)('electron'),
    args: [
      installedApp ? `--user-data-dir=${path.join(home, 'user-data')}` : path.join(here, 'launch.cjs'),
      `--force-device-scale-factor=${scale}`
    ],
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      SWEEPIE_TEST_DESKTOP: desktop,
      SWEEPIE_TEST_USER_DATA: path.join(home, 'user-data')
    }
  });
  while (app.windows().length < 2) await wait(100);
  const find = async (route) => {
    for (;;) {
      const page = app.windows().find((w) => w.url().includes(route));
      if (page) return page;
      await wait(100);
    }
  };
  const panel = await find('#/panel');
  const overlay = await find('#/overlay');
  // The window's own buttons follow this, not the page's color scheme
  await app.evaluate(({ nativeTheme }, source) => (nativeTheme.themeSource = source), scheme);
  const pageErrors = [];
  for (const page of [panel, overlay]) {
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.emulateMedia({ colorScheme: scheme });
  }
  let count = 0;
  const picture = async (name, page = panel) => {
    await wait(350);
    const file = `${scheme}-${scale}x-${String(++count).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(pictures, file) });
  };
  const settings = () => JSON.parse(fs.readFileSync(path.join(home, '.sweepie/settings.json'), 'utf8'));
  return { app, home, desktop, panel, overlay, picture, settings, pageErrors };
}

/** What only shows up once the app is packaged: its version, and scripts that live beside it. */
async function checkInstalled({ app, panel }) {
  const facts = await app.evaluate(({ app: electronApp }) => ({
    name: electronApp.getName(),
    version: electronApp.getVersion(),
    isPackaged: electronApp.isPackaged
  }));
  report('Installed app', JSON.stringify(facts));
  assert.ok(facts.isPackaged);
  if (!isWindows) return;
  const { usedRealIconCoords, totalEntries } = await panel.evaluate(() => window.sweepie.scanDesktop());
  report('Desktop icons', `${totalEntries} found, positions read: ${usedRealIconCoords}`);
  assert.ok(usedRealIconCoords, 'the script that reads icon positions was packaged');
}

/**
 * The whole screen, because the title bar's buttons aren't part of the page. Returns the color at
 * one point of it.
 */
function screenPicture(name, { x, y }) {
  const script =
    'Add-Type -AssemblyName System.Windows.Forms, System.Drawing; ' +
    '$b = [Windows.Forms.SystemInformation]::VirtualScreen; ' +
    '$i = New-Object Drawing.Bitmap $b.Width, $b.Height; ' +
    '[Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); ' +
    '$i.Save($env:TARGET); $i.GetPixel($env:X, $env:Y).Name';
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
    env: { ...process.env, TARGET: path.join(pictures, `${name}.png`), X: x, Y: y },
    encoding: 'utf8'
  }).trim();
}

/** Anything wider than its box, or cut off without an ellipsis. */
const findCutOff = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, h1, h2, p, small, span, label')]
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
      .filter((el) => getComputedStyle(el).textOverflow !== 'ellipsis' && getComputedStyle(el).display !== 'inline')
      .map((el) => `${el.className || el.tagName}: ${el.textContent.slice(0, 40)}`)
  );

async function welcome({ panel, overlay, picture, home, desktop, settings }) {
  const next = () => panel.click('.btn-default');
  const heading = (text) => panel.waitForSelector(`h1:has-text("${text}")`, { timeout: 60_000 });
  const practiceFiles = () => fs.readdirSync(path.join(home, '.sweepie/sandbox-desktop')).sort();

  await heading('Welcome to Sweepie');
  await picture('welcome');
  await panel.click('.companion-picker button:has-text("Neko")');
  await next();

  await heading('Say hello');
  await wait(3500);
  const pet = async () => {
    const box = await overlay.locator('.companion-hitbox').boundingBox();
    await overlay.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  for (let i = 0; i < 3; i++) await pet();
  await heading('ticklish');
  await picture('pet');
  await next();

  await heading('made-up files');
  await picture('practice');
  await picture('practice-desktop', overlay);
  const iconSizes = await overlay.evaluate(() =>
    [...document.querySelectorAll('.desktop-icon')].map(
      (el) => `${el.textContent.split('.').pop()} ${el.querySelector('img')?.naturalWidth}`
    )
  );
  report('Practice icon pixels', iconSizes.join(', '));
  if (isWindows) {
    const folder = overlay.locator('.desktop-icon', { hasText: 'Empty Folder' }).locator('img');
    assert.match(await folder.getAttribute('src'), /^data:image\/svg/, 'a folder looks like a folder');
  }
  const before = practiceFiles();
  await next();
  await heading('put away');
  await picture('swept');
  assert.notDeepEqual(practiceFiles(), before);
  await panel.click('.btn-default:has-text("Undo")');
  await heading('Back where it was');
  await picture('undone');
  assert.deepEqual(practiceFiles(), before, 'undo puts every practice file back');
  assert.equal(await panel.locator('[role=alert]').count(), 0, 'undo reports no problems');
  report('Practice sweep and undo', `${before.length} files back, including those from the ${isWindows ? 'Recycle Bin' : 'Trash'}`);
  await next();

  await heading('keep watch');
  await next();
  await panel.waitForSelector('.practice-files li');
  await picture('arrived', overlay);
  await heading('without a click');
  await picture('arrival');
  if (!isWindows) return; // The next step would ask macOS for real permissions
  await next();

  await heading('When should');
  await picture('when');
  await next();
  await panel.waitForSelector('.toolbar');
  const { onboardingDone, mode, autoSortNewFiles } = settings();
  assert.deepEqual({ onboardingDone, mode, autoSortNewFiles }, { onboardingDone: true, mode: 'real', autoSortNewFiles: false });
  assert.deepEqual(fs.readdirSync(desktop), [], 'nothing real was touched');
}

/** Opens a file so that Windows refuses to move it, as Word or Excel would. */
async function holdOpen(file) {
  const script = "$f = [IO.File]::Open($env:TARGET, 'Open', 'Read', 'None'); 'open'; Start-Sleep 600";
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', script], {
    env: { ...process.env, TARGET: file }
  });
  await new Promise((resolve) => child.stdout.once('data', resolve));
  return () => new Promise((resolve) => (child.once('exit', resolve), child.kill()));
}

async function realSweep({ panel, overlay, picture, desktop }) {
  const write = (name, text) => fs.writeFileSync(path.join(desktop, name), text);
  write('Café menu.pdf', 'menu');
  write('履歴書.docx', 'cv');
  write('Holiday.png', 'same picture');
  write('Holiday - Copy.png', 'same picture');
  write('Budget.xlsx', 'open in Excel');
  write('Notes.txt', 'notes');
  const before = fs.readdirSync(desktop).sort();
  await panel.click('[aria-label="Look again"]');
  await panel.waitForSelector('.action-row:has-text("Budget")');
  await picture('desktop');
  const release = await holdOpen(path.join(desktop, 'Budget.xlsx'));
  try {
    await panel.click('.sweep-bar .btn-default');
    await panel.waitForSelector('.notice-problem', { timeout: 90_000 });
    await panel.waitForSelector('.sweep-bar .btn-default', { timeout: 30_000 });
  } finally {
    await release();
  }
  const problem = await panel.textContent('.notice-problem p');
  assert.match(problem, /“Budget\.xlsx” couldn’t be moved\. If it’s open in another app/);
  report('A file open in another app', problem);
  await picture('left-behind');
  await panel.click('.notice-problem .btn');

  const lineUp = overlay.locator('.companion-prompt', { hasText: 'Line up' });
  assert.equal(await lineUp.count(), 1);
  await panel.click('.sidebar nav button:has-text("History")');
  await panel.click('.history-row .btn:has-text("Undo")');
  await panel.locator('.history-row').first().filter({ hasText: 'Undone' }).waitFor({ timeout: 60_000 });
  await picture('history');
  assert.deepEqual(fs.readdirSync(desktop).sort(), before, 'undo puts every real file back');
  assert.equal(await lineUp.count(), 0, 'nothing is left to line up');
  assert.equal(await panel.locator('.notice-problem').count(), 0);
  report('Real sweep and undo', `${before.join(', ')} all back where they were`);
}

async function lookAround({ app, panel, overlay, picture }, scheme) {
  const corner = await app.evaluate(({ BrowserWindow, screen }) => {
    const panelWindow = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#/panel'));
    const { x, y, width } = panelWindow.getBounds();
    const scale = screen.getPrimaryDisplay().scaleFactor;
    return { x: Math.round((x + width - 130) * scale), y: Math.round((y + 5) * scale) };
  });
  const behindButtons = screenPicture(`${scheme}-screen`, corner);
  report('Behind the window buttons', behindButtons);
  assert.equal(behindButtons, scheme === 'dark' ? 'ff202020' : 'fff3f3f3');
  const cutOff = {};
  for (const name of ['Desktop', 'History', 'Reminders', 'Companion', 'Settings']) {
    await panel.click(`.sidebar nav button:has-text("${name}")`);
    await picture(name.toLowerCase());
    cutOff[name] = await findCutOff(panel);
  }
  await panel.click('[aria-label="Add folder"]');
  await picture('add-folder');
  await panel.keyboard.press('Escape');
  await panel.emulateMedia({ forcedColors: 'active' });
  await picture('contrast-settings');
  await panel.emulateMedia({ forcedColors: 'none' });
  await overlay.hover('.companion-hitbox');
  await picture('companion', overlay);
  report('Text that does not fit', JSON.stringify(cutOff));
  const facts = await app.evaluate(async ({ BrowserWindow, app: electronApp, screen }) => {
    const panelWindow = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#/panel'));
    const icon = await electronApp.getFileIcon(process.execPath, { size: 'normal' });
    return {
      window: panelWindow.getBounds(),
      content: panelWindow.getContentBounds(),
      scale: screen.getPrimaryDisplay().scaleFactor,
      workArea: screen.getPrimaryDisplay().workArea,
      iconScales: icon.getScaleFactors(),
      iconPixels: icon.getScaleFactors().map((s) => icon.toBitmap({ scaleFactor: s }).length)
    };
  });
  report('Window', JSON.stringify(facts));
}

/** Settings with a reminder that comes every six seconds, so the test needn't wait an hour. */
const QUICK_REMINDER = {
  onboardingDone: true,
  mode: 'sandbox',
  startHiddenToCompanion: false,
  reminders: [
    { id: 'water', text: 'Drink some water', isOn: false, when: { kind: 'every', minutes: 0.1 } }
  ]
};

async function reminder({ panel, overlay, picture }) {
  await panel.click('.sidebar nav button:has-text("Reminders")');
  await panel.click('[role=switch]');
  await picture('reminders');
  const prompt = overlay.locator('.companion-prompt', { hasText: 'Drink some water' });
  const height = async () => (await overlay.locator('.companion-hitbox').boundingBox()).y;
  const home = await height();
  await prompt.waitFor({ timeout: 20_000 });
  await wait(4000); // Time to walk over
  assert.ok((await height()) < home - 100, 'the companion walks over');
  await picture('reminder', overlay);
  await prompt.locator('.btn-default').click();
  await prompt.waitFor({ state: 'detached', timeout: 3000 });
  await wait(4000);
  assert.ok(Math.abs((await height()) - home) < 5, 'and goes home again');
  await prompt.waitFor({ timeout: 20_000 });
  await prompt.locator('.btn:not(.btn-default)').click();
  await prompt.waitFor({ state: 'detached', timeout: 3000 });
  await wait(12_000);
  assert.equal(await prompt.count(), 0, 'putting it off lasts ten minutes');
  report('Reminder', 'came, was answered, came again and was put off');
}

fs.rmSync(pictures, { recursive: true, force: true });
fs.mkdirSync(pictures, { recursive: true });

/** Shows up on the GitHub checks page as well as in the log. */
function say(level, title) {
  const detail = findings.map((line) => line.replace(/\s*\n\s*/g, ' '));
  if (process.env.GITHUB_ACTIONS) console.log(`::${level} title=${title}::${detail.join('%0A')}`);
  else console.log([title, ...detail].join('\n  '));
}

async function check(name, scheme, scale, steps, savedSettings) {
  findings = [];
  const run = await open(scheme, scale, savedSettings);
  try {
    await steps(run);
    assert.deepEqual(run.pageErrors, []);
    say('notice', `${name} passed, ${scheme} at ${scale * 100}%`);
  } catch (err) {
    await run.picture('failed').catch(() => undefined);
    const heading = await run.panel.textContent('h1').catch(() => 'no window');
    const problem = await run.panel.locator('[role=alert]').allTextContents().catch(() => []);
    report('Stopped', `${err.message} | on “${heading}” | shown: ${problem.join(' ')} | page errors: ${run.pageErrors.join(' ')}`);
    say('error', `${name} failed, ${scheme} at ${scale * 100}%`);
    process.exitCode = 1;
  } finally {
    await run.app.evaluate(({ app }) => app.exit()).catch(() => undefined);
    await wait(500);
    try {
      fs.rmSync(run.home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch (err) {
      console.log(`Left ${run.home} behind: ${err.message}`);
    }
  }
}

for (const [scheme, scale] of [['light', 1], ['dark', 1.5]]) {
  await check('Whole run', scheme, scale, async (run) => {
    await welcome(run);
    if (installedApp) return checkInstalled(run);
    if (!isWindows) return;
    await realSweep(run);
    await lookAround(run, scheme);
  });
}
await check('Reminders', 'light', 1, reminder, QUICK_REMINDER);

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  CircleStop,
  Copy,
  Crosshair,
  FolderOpen,
  History,
  LayoutGrid,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings as SettingsIcon,
  Sparkles,
  Square,
  Trash2,
  Users,
  Wind,
  X
} from 'lucide-react';
import type {
  CharacterManifest,
  CharacterState,
  SortRule,
  SweepAction,
  SweepPlan,
  SweepProgressEvent,
  SweepSettings,
  UndoResult,
  UndoSession
} from '../../core/types';
import { getReclaimableBytes } from '../../core/planSummary';
import { NumberField } from './NumberField';
import {
  BUILTIN_CHARACTERS,
  CharacterAvatar,
  MOCHI_MANIFEST
} from '../characters/registry';

type TabId = 'tidy' | 'characters' | 'history' | 'settings';

const DEFAULT_RULES_PRESET: SortRule[] = [
  {
    category: 'Screenshots',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    namePrefixes: ['screenshot', 'capture', 'snip', 'screen shot', 'recording']
  },
  {
    category: 'Images',
    extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.ico', '.heic', '.avif']
  },
  {
    category: 'Documents',
    extensions: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.rtf', '.csv', '.odt']
  },
  {
    category: 'Installers',
    extensions: ['.exe', '.msi', '.msix', '.appx', '.dmg', '.pkg']
  },
  {
    category: 'Archives',
    extensions: ['.zip', '.7z', '.rar', '.tar', '.gz', '.bz2', '.xz']
  },
  {
    category: 'Media',
    extensions: ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.mp3', '.wav', '.flac', '.m4a', '.ogg']
  },
  {
    category: 'Code & Data',
    extensions: ['.json', '.yaml', '.yml', '.xml', '.sql', '.js', '.ts', '.tsx', '.jsx', '.py', '.html', '.css', '.ps1', '.sh']
  }
];

function parseExtensionsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .map((ext) => (ext.startsWith('.') ? ext : `.${ext}`))
    )
  );
}

function parsePrefixesInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return `${val < 10 && u > 0 ? val.toFixed(1) : Math.round(val)} ${units[u]}`;
}

export const PanelApp: React.FC = () => {
  const [tab, setTab] = useState<TabId>('tidy');
  const [settings, setSettings] = useState<SweepSettings | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [customChars, setCustomChars] = useState<CharacterManifest[]>([]);
  const [plan, setPlan] = useState<SweepPlan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [showArrangeBanner, setShowArrangeBanner] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [progress, setProgress] = useState<SweepProgressEvent | null>(null);
  const [history, setHistory] = useState<UndoSession[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<CharacterState>('idle');
  const [previewActivity, setPreviewActivity] = useState<'normal' | 'broom' | 'cast'>('normal');
  const [newRuleFolder, setNewRuleFolder] = useState('');
  const [newRuleExts, setNewRuleExts] = useState('');
  const [newRulePrefixes, setNewRulePrefixes] = useState('');

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const allCharacters = useMemo(
    () => [...BUILTIN_CHARACTERS, ...customChars],
    [customChars]
  );

  const activeManifest = useMemo(
    () =>
      allCharacters.find((c) => c.id === settings?.activeCharacterId) ??
      MOCHI_MANIFEST,
    [allCharacters, settings?.activeCharacterId]
  );

  const refreshHistory = useCallback(async () => {
    const sessions = await window.sweepie.listHistory();
    setHistory(sessions);
  }, []);

  const runScan = useCallback(async () => {
    setScanning(true);
    try {
      const nextPlan = await window.sweepie.scanDesktop();
      setPlan(nextPlan);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void Promise.all([
      window.sweepie.getSettings(),
      window.sweepie.listCustomCharacters(),
      window.sweepie.listHistory()
    ]).then(([s, custom, sessions]) => {
      setSettings(s);
      setCustomChars(custom);
      setHistory(sessions);
      void runScan();
    });

    const unsub = window.sweepie.onSweepProgress((ev) => {
      setProgress(ev);
      if (ev.phase === 'finished') {
        setSweeping(false);
        const okCount =
          ev.session?.records.filter((r) => r.status !== 'failed').length ?? 0;
        if (okCount > 0) {
          setShowArrangeBanner(true);
        }
        void refreshHistory();
        void runScan();
      } else if (ev.phase === 'cancelled') {
        setSweeping(false);
        void refreshHistory();
        void runScan();
      }
    });
    const unsubDesktop = window.sweepie.onDesktopChanged((event) => {
      if (event.reason === 'new-file') {
        notify(`Spotted new file "${event.fileName}"! ✨`);
      } else {
        void refreshHistory();
      }
      if (event.reason === 'auto-sort' && event.movedCount > 0) {
        notify(`Auto-sorted ${event.movedCount} new file${event.movedCount === 1 ? '' : 's'}.`);
      }
      void runScan();
    });
    const unsubSettings = window.sweepie.onSettingsChanged((nextSettings) => {
      setSettings(nextSettings);
    });
    return () => {
      unsub();
      unsubDesktop();
      unsubSettings();
    };
  }, [notify, refreshHistory, runScan]);

  const isMac = window.sweepie.platform === 'darwin';
  const trashName = isMac ? 'Trash' : 'Recycle Bin';
  const osDesktopLabel = isMac ? 'macOS Desktop' : 'Windows Desktop';

  const updateSettings = async (patch: Partial<SweepSettings>) => {
    if (!settingsRef.current) return;
    // Two changes can land before the first is saved or rendered (leaving a number field by
    // clicking a toggle), so build on the latest settings rather than the rendered ones.
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await window.sweepie.saveSettings(next);
    if (patch.mode !== undefined) {
      notify(
        patch.mode === 'sandbox'
          ? 'Switched to Practice Desktop'
          : `Switched to ${osDesktopLabel}`
      );
      void runScan();
    } else if (
      patch.customRules !== undefined ||
      patch.moveUnsureToReview !== undefined ||
      patch.reviewFolderName !== undefined
    ) {
      void runScan();
    }
  };

  const handleAddSortRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const category = newRuleFolder.trim();
    const extensions = parseExtensionsInput(newRuleExts);
    const namePrefixes = parsePrefixesInput(newRulePrefixes);

    if (!category) {
      notify('Enter a folder name for the rule.');
      return;
    }
    if (extensions.length === 0 && namePrefixes.length === 0) {
      notify('Add at least one extension or filename prefix.');
      return;
    }

    const nextRule: SortRule = {
      category,
      extensions,
      ...(namePrefixes.length > 0 ? { namePrefixes } : {})
    };

    const existingIdx = settings.customRules.findIndex(
      (r) => r.category.toLowerCase() === category.toLowerCase()
    );
    const nextRules =
      existingIdx >= 0
        ? settings.customRules.map((r, i) =>
            i === existingIdx
              ? {
                  ...r,
                  extensions: Array.from(new Set([...r.extensions, ...extensions])),
                  namePrefixes:
                    namePrefixes.length > 0 || (r.namePrefixes && r.namePrefixes.length > 0)
                      ? Array.from(new Set([...(r.namePrefixes ?? []), ...namePrefixes]))
                      : undefined
                }
              : r
          )
        : [nextRule, ...settings.customRules];

    await updateSettings({ customRules: nextRules });
    setNewRuleFolder('');
    setNewRuleExts('');
    setNewRulePrefixes('');
    notify(existingIdx >= 0 ? `Updated "${category}" rule` : `Added "${category}" rule`);
  };

  const handleDeleteSortRule = async (category: string) => {
    if (!settings) return;
    const nextRules = settings.customRules.filter((r) => r.category !== category);
    await updateSettings({ customRules: nextRules });
    notify(`Removed "${category}" rule`);
  };

  const handleResetDefaultRules = async () => {
    await updateSettings({
      customRules: DEFAULT_RULES_PRESET,
      moveUnsureToReview: true,
      reviewFolderName: 'For Review'
    });
    notify('Restored default sorting rules');
  };

  const toggleAction = (id: string) => {
    if (!plan) return;
    setPlan({
      ...plan,
      actions: plan.actions.map((a) =>
        a.id === id ? { ...a, selected: !a.selected } : a
      )
    });
  };

  const setGroupSelection = (kind: SweepAction['kind'], selected: boolean) => {
    if (!plan) return;
    setPlan({
      ...plan,
      actions: plan.actions.map((a) => (a.kind === kind ? { ...a, selected } : a))
    });
  };

  const handleArrangeIcons = async () => {
    setArranging(true);
    try {
      const res = await window.sweepie.arrangeDesktopIcons();
      setShowArrangeBanner(false);
      if (res.autoArrange) {
        notify(
          isMac
            ? 'Finder Sort By is already arranging desktop icons.'
            : 'Windows Auto-Arrange is already arranging desktop icons.'
        );
      } else if (res.arrangedCount > 0) {
        notify(`Arranged ${res.arrangedCount} desktop icon${res.arrangedCount === 1 ? '' : 's'}.`);
      } else {
        notify('Desktop icons are already aligned.');
      }
    } finally {
      setArranging(false);
    }
  };

  const handleStartSweep = async () => {
    if (!plan) return;
    if (selectedTotal === 0) {
      notify('Select at least one item to sweep.');
      return;
    }
    setShowArrangeBanner(false);
    setSweeping(true);
    try {
      const session = await window.sweepie.executeSweep(plan.actions);
      const ok = session.records.filter((r) => r.status !== 'failed').length;
      notify(`Swept ${ok} item${ok === 1 ? '' : 's'}.`);
    } catch (err) {
      notify(`Sweep paused: ${(err as Error).message}`);
      setSweeping(false);
    }
  };

  const handleResetSandbox = async () => {
    await window.sweepie.resetSandbox();
    notify('Practice Desktop reset.');
    await runScan();
  };

  const handleUndo = async (sessionId: string) => {
    setUndoingId(sessionId);
    try {
      const res: UndoResult = await window.sweepie.undoSession(sessionId);
      const parts: string[] = [];
      if (res.restoredCount > 0) parts.push(`${res.restoredCount} moved`);
      if (res.restoredTrashCount > 0)
        parts.push(`${res.restoredTrashCount} from ${trashName}`);
      if (res.restoredIconPosCount > 0)
        parts.push(`${res.restoredIconPosCount} icon positions`);
      if (res.trashedNoteCount > 0)
        parts.push(`${res.trashedNoteCount} missing from ${trashName}`);
      if (res.errors.length > 0) parts.push(`${res.errors.length} error(s)`);
      notify(parts.length > 0 ? `Restored ${parts.join(', ')}.` : 'Undo complete.');
      await refreshHistory();
      await runScan();
    } finally {
      setUndoingId(null);
    }
  };

  const reloadCustomPacks = async () => {
    const packs = await window.sweepie.listCustomCharacters();
    setCustomChars(packs);
    notify(
      packs.length > 0
        ? `Loaded ${packs.length} custom character${packs.length === 1 ? '' : 's'}.`
        : 'No custom characters found in ~/.sweepie/characters.'
    );
  };

  if (!settings) {
    return <div className="panel-loading">Loading Sweepie...</div>;
  }

  const duplicates = plan?.actions.filter((a) => a.kind === 'duplicate') ?? [];
  const sortItems = plan?.actions.filter((a) => a.kind === 'sort') ?? [];
  const trashSuggestions =
    plan?.actions.filter((a) => a.kind === 'trash-suggestion') ?? [];
  const selectedTotal = plan
    ? plan.actions.filter(
        (a) =>
          a.selected ||
          (settings.sortUncheckedTrashSuggestions &&
            a.kind === 'trash-suggestion' &&
            !a.isDirectory &&
            Boolean(a.targetPath))
      ).length
    : 0;

  return (
    <div
      className="panel-shell"
      style={{ '--accent': activeManifest.accentColor } as React.CSSProperties}
    >
      <header className="panel-header">
        <div className="brand-row">
          <div
            className="brand-avatar"
            onClick={() => window.sweepie.summonCompanion()}
            title="Summon companion"
          >
            <CharacterAvatar
              manifest={activeManifest}
              state={sweeping ? 'sweep' : 'idle'}
              size={44}
            />
          </div>
          <div className="brand-copy">
            <h1>Sweepie</h1>
            <p>{activeManifest.name}</p>
          </div>
          <div className="header-quick-btns">
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => window.sweepie.spawnDustBunny()}
              title="Spawn a dust bunny for your companion to chase"
            >
              <Wind size={13} />
              Dust Bunny
            </button>
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => window.sweepie.summonCompanion()}
              title="Bring companion to center of screen"
            >
              <Crosshair size={13} />
              Summon
            </button>
          </div>
        </div>

        <div className="mode-bar">
          <div className="mode-toggle" role="group" aria-label="Target Desktop Mode">
            <button
              type="button"
              className={settings.mode === 'sandbox' ? 'active' : ''}
              onClick={() => void updateSettings({ mode: 'sandbox' })}
              disabled={sweeping}
            >
              Practice
            </button>
            <button
              type="button"
              className={settings.mode === 'real' ? 'active' : ''}
              onClick={() => void updateSettings({ mode: 'real' })}
              disabled={sweeping}
            >
              Desktop
            </button>
          </div>
          <button
            type="button"
            className="ghost-link-btn"
            onClick={() => void window.sweepie.openRootFolder()}
            title={isMac ? 'Open folder in Finder' : 'Open folder in Explorer'}
          >
            <FolderOpen size={14} /> Open Folder
          </button>
        </div>
      </header>

      <nav className="panel-tabs">
        <button
          type="button"
          className={tab === 'tidy' ? 'active' : ''}
          onClick={() => setTab('tidy')}
        >
          <Sparkles size={14} /> Tidy
        </button>
        <button
          type="button"
          className={tab === 'characters' ? 'active' : ''}
          onClick={() => setTab('characters')}
        >
          <Users size={14} /> Companions
        </button>
        <button
          type="button"
          className={tab === 'history' ? 'active' : ''}
          onClick={() => {
            setTab('history');
            void refreshHistory();
          }}
        >
          <History size={14} /> Undo
        </button>
        <button
          type="button"
          className={tab === 'settings' ? 'active' : ''}
          onClick={() => setTab('settings')}
        >
          <SettingsIcon size={14} /> Settings
        </button>
      </nav>

      {toast && <div className="toast-banner">{toast}</div>}

      <main className="panel-content">
        {tab === 'tidy' && (
          <div className="tidy-view">
            {/* Flat Scan Summary Strip */}
            <div className="summary-strip">
              <div className="summary-metrics">
                <div className="metric">
                  <span className="metric-num">{duplicates.length}</span>
                  <span className="metric-label">Duplicates</span>
                </div>
                <div className="metric">
                  <span className="metric-num">{sortItems.length}</span>
                  <span className="metric-label">To Sort</span>
                </div>
                <div className="metric">
                  <span className="metric-num">{trashSuggestions.length}</span>
                  <span className="metric-label">Review</span>
                </div>
                <div className="metric">
                  <span className="metric-num">
                    {formatBytes(getReclaimableBytes(plan?.actions ?? []))}
                  </span>
                  <span className="metric-label">Reclaimable</span>
                </div>
              </div>

              <div className="summary-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void runScan()}
                  disabled={scanning || sweeping}
                >
                  <RefreshCw size={13} className={scanning ? 'spin' : ''} />
                  {scanning ? 'Scanning' : 'Rescan'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void handleArrangeIcons()}
                  disabled={sweeping || arranging}
                  title="Arrange desktop folders, shortcuts, and files into columns"
                >
                  <LayoutGrid size={13} />
                  {arranging ? 'Arranging' : 'Arrange Icons'}
                </button>
                {settings.mode === 'sandbox' && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void handleResetSandbox()}
                    disabled={sweeping}
                  >
                    <RotateCcw size={13} /> Reset Demo
                  </button>
                )}
              </div>

              {plan && !plan.isSandbox && !plan.usedRealIconCoords && (
                <div className="tracking-warning">
                  <AlertCircle size={14} />
                  <span>
                    {isMac
                      ? 'Finder icon coordinates unavailable. Enable Automation in System Settings to arrange real icons.'
                      : 'Desktop icon coordinates unavailable. Sorting still works normally.'}
                  </span>
                </div>
              )}
            </div>

            {showArrangeBanner && !sweeping && (
              <div className="arrange-banner-card">
                <div className="arrange-banner-copy">
                  <strong>Arrange remaining icons into columns?</strong>
                  <span>Groups folders, apps, and files neatly. Reversible with Undo.</span>
                </div>
                <div className="arrange-banner-btns">
                  <button
                    type="button"
                    className="primary-btn compact-btn"
                    disabled={arranging}
                    onClick={() => void handleArrangeIcons()}
                  >
                    {arranging ? 'Arranging...' : 'Arrange Icons'}
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={arranging}
                    onClick={() => {
                      setShowArrangeBanner(false);
                      window.sweepie.dismissArrangePrompt();
                    }}
                  >
                    Skip
                  </button>
                </div>
              </div>
            )}

            {sweeping && progress && (
              <div className="progress-card">
                <div className="progress-top">
                  <span>
                    {activeManifest.name} is{' '}
                    {progress.phase === 'sweeping' ? 'sweeping' : 'moving to'}{' '}
                    <strong>{progress.action?.fileName ?? '...'}</strong>
                  </span>
                  <span className="progress-count">
                    {Math.min(progress.currentIndex + 1, progress.total)} / {progress.total}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${progress.total > 0 ? Math.round((progress.currentIndex / progress.total) * 100) : 0}%`
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="stop-btn"
                  onClick={() => void window.sweepie.cancelSweep()}
                >
                  <CircleStop size={13} /> Stop
                </button>
              </div>
            )}

            {plan && plan.actions.length === 0 && (
              <div className="empty-state">
                <CheckCircle2 size={28} className="empty-icon" />
                <h3>Desktop is clean</h3>
                <p>No duplicates or unsorted files in <code>{plan.rootDir}</code>.</p>
                {settings.mode === 'sandbox' && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void handleResetSandbox()}
                  >
                    <RotateCcw size={13} /> Reset Demo Files
                  </button>
                )}
              </div>
            )}

            {duplicates.length > 0 && (
              <ActionSection
                title="Duplicates"
                badge={trashName}
                icon={<Copy size={14} />}
                actions={duplicates}
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('duplicate', v)}
              />
            )}

            {sortItems.length > 0 && (
              <ActionSection
                title="Sort into Folders"
                badge="Move"
                icon={<FolderOpen size={14} />}
                actions={sortItems}
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('sort', v)}
              />
            )}

            {trashSuggestions.length > 0 && (
              <ActionSection
                title="Trash Suggestions"
                badge={
                  settings.sortUncheckedTrashSuggestions
                    ? 'Unchecked sorts into folders'
                    : `Optional ${trashName}`
                }
                icon={<Trash2 size={14} />}
                actions={trashSuggestions}
                sortUncheckedFallback={settings.sortUncheckedTrashSuggestions}
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('trash-suggestion', v)}
              />
            )}
          </div>
        )}

        {tab === 'characters' && (
          <div className="characters-view">
            <div className="preview-state-bar">
              <span>Preview:</span>
              {(['idle', 'walk', 'sweep', 'celebrate', 'sleep'] as CharacterState[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    className={previewActivity === 'normal' && previewState === st ? 'active' : ''}
                    onClick={() => {
                      setPreviewActivity('normal');
                      setPreviewState(st);
                    }}
                  >
                    {st}
                  </button>
                )
              )}
              <button
                type="button"
                className={previewActivity === 'broom' ? 'active' : ''}
                onClick={() => {
                  setPreviewActivity('broom');
                  setPreviewState('walk');
                }}
                title="Preview Nimbus 2000 flight"
              >
                Nimbus
              </button>
              <button
                type="button"
                className={previewActivity === 'cast' ? 'active' : ''}
                onClick={() => {
                  setPreviewActivity('cast');
                  setPreviewState('sweep');
                }}
                title="Preview wand casting"
              >
                Spell
              </button>
            </div>

            <div className="character-grid">
              {allCharacters.map((char) => {
                const isActive = settings.activeCharacterId === char.id;
                return (
                  <div
                    key={char.id}
                    className={`character-card ${isActive ? 'selected' : ''}`}
                    style={
                      isActive
                        ? ({ '--card-accent': char.accentColor } as React.CSSProperties)
                        : undefined
                    }
                    onClick={() => void updateSettings({ activeCharacterId: char.id })}
                  >
                    <div className="character-stage">
                      <CharacterAvatar
                        manifest={char}
                        state={previewState}
                        activity={char.id === 'harry' ? previewActivity : 'normal'}
                        size={96}
                      />
                    </div>
                    <div className="character-meta">
                      <div className="character-title-row">
                        <h3>{char.name}</h3>
                        {isActive && <span className="active-dot" aria-label="Selected" />}
                      </div>
                      <p>{char.tagline}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="settings-section custom-packs-section">
              <h4>Custom Companions</h4>
              <p className="section-note">
                Add a folder containing <code>manifest.json</code> and PNG strips in{' '}
                <code>~/.sweepie/characters</code>.
              </p>
              <div className="custom-pack-btns">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void window.sweepie.openCharactersFolder()}
                >
                  <FolderOpen size={13} /> Open Folder
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void reloadCustomPacks()}
                >
                  <RefreshCw size={13} /> Reload
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="history-view">
            <div className="history-top-bar">
              <span>Restore moved files, {trashName} items, and icon positions.</span>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void window.sweepie.openRecycleBin()}
              >
                <Trash2 size={13} /> Open {trashName}
              </button>
            </div>

            {history.length === 0 ? (
              <div className="empty-state">
                <History size={26} className="empty-icon" />
                <h3>No sweep history</h3>
                <p>Completed sweeps appear here so you can undo them anytime.</p>
              </div>
            ) : (
              <div className="history-list">
                {history.map((s) => {
                  const moved = s.records.filter((r) => r.status === 'moved').length;
                  const trashed = s.records.filter((r) => r.status === 'trashed').length;
                  return (
                    <div key={s.sessionId} className="history-row">
                      <div className="history-meta">
                        <div className="history-title">
                          <span>{new Date(s.executedAt).toLocaleString()}</span>
                          {s.isSandbox && <span className="mode-tag">Practice</span>}
                        </div>
                        <div className="history-stats">
                          {moved} moved, {trashed} in {trashName}
                          {s.undoneAt ? ' — Undone' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="secondary-btn"
                        disabled={
                          Boolean(s.undoneAt) ||
                          (moved === 0 && trashed === 0) ||
                          undoingId !== null
                        }
                        onClick={() => void handleUndo(s.sessionId)}
                      >
                        <RotateCcw
                          size={13}
                          className={undoingId === s.sessionId ? 'spin' : ''}
                        />
                        {s.undoneAt
                          ? 'Undone'
                          : undoingId === s.sessionId
                            ? 'Restoring'
                            : 'Undo'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="settings-view">
            <section className="settings-section">
              <div className="settings-section-header">
                <h4>Sorting Rules</h4>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => void handleResetDefaultRules()}
                >
                  Reset defaults
                </button>
              </div>
              <label className="toggle-row">
                <span>Move unmatched files into a review folder</span>
                <input
                  type="checkbox"
                  checked={settings.moveUnsureToReview}
                  onChange={(e) =>
                    void updateSettings({ moveUnsureToReview: e.target.checked })
                  }
                />
              </label>
              {settings.moveUnsureToReview && (
                <label className="text-input-row">
                  <span>Review folder name</span>
                  <input
                    type="text"
                    value={settings.reviewFolderName}
                    placeholder="For Review"
                    onChange={(e) =>
                      void updateSettings({ reviewFolderName: e.target.value })
                    }
                  />
                </label>
              )}
              <label className="toggle-row">
                <span>Sort unchecked Trash Suggestions into folders</span>
                <input
                  type="checkbox"
                  checked={settings.sortUncheckedTrashSuggestions}
                  onChange={(e) =>
                    void updateSettings({ sortUncheckedTrashSuggestions: e.target.checked })
                  }
                />
              </label>

              <div className="rules-list">
                {settings.customRules.map((rule) => (
                  <div key={rule.category} className="rule-row">
                    <div className="rule-info">
                      <span className="rule-folder-chip">{rule.category}</span>
                      <span className="rule-meta">
                        {rule.extensions.length > 0
                          ? rule.extensions.join(', ')
                          : 'Any extension'}
                        {rule.namePrefixes && rule.namePrefixes.length > 0
                          ? ` — prefix: ${rule.namePrefixes.join(', ')}`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="rule-delete-btn"
                      onClick={() => void handleDeleteSortRule(rule.category)}
                      title={`Remove ${rule.category}`}
                      aria-label={`Remove ${rule.category}`}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>

              <form className="add-rule-form" onSubmit={(e) => void handleAddSortRule(e)}>
                <div className="add-rule-grid">
                  <input
                    type="text"
                    placeholder="Folder (e.g. RAW Photos)"
                    value={newRuleFolder}
                    onChange={(e) => setNewRuleFolder(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Extensions (e.g. .arw, .dng)"
                    value={newRuleExts}
                    onChange={(e) => setNewRuleExts(e.target.value)}
                  />
                </div>
                <div className="add-rule-bottom">
                  <input
                    type="text"
                    placeholder="Optional prefixes (e.g. invoice, receipt)"
                    value={newRulePrefixes}
                    onChange={(e) => setNewRulePrefixes(e.target.value)}
                  />
                  <button type="submit" className="secondary-btn add-rule-btn">
                    <Plus size={13} /> Add Rule
                  </button>
                </div>
              </form>
            </section>

            <section className="settings-section">
              <h4>Desktop Automation</h4>
              <label className="toggle-row">
                <span>Watch Desktop for new files</span>
                <input
                  type="checkbox"
                  checked={settings.clutterWatchdog}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ clutterWatchdog: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Auto-sort new downloads and dropped files</span>
                <input
                  type="checkbox"
                  checked={settings.autoSortNewFiles}
                  disabled={settings.quietMode || !settings.clutterWatchdog}
                  onChange={(e) =>
                    void updateSettings({ autoSortNewFiles: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Start with companion only</span>
                <input
                  type="checkbox"
                  checked={settings.startHiddenToCompanion}
                  onChange={(e) =>
                    void updateSettings({ startHiddenToCompanion: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Instant Quick Sweep (skip confirmation)</span>
                <input
                  type="checkbox"
                  checked={settings.instantQuickSweep}
                  onChange={(e) =>
                    void updateSettings({ instantQuickSweep: e.target.checked })
                  }
                />
              </label>
            </section>

            <section className="settings-section">
              <h4>Protection</h4>
              <label className="toggle-row">
                <span>
                  Keep shortcuts ({isMac ? '.app, .webloc, .alias' : '.lnk, .url'}) on Desktop
                </span>
                <input
                  type="checkbox"
                  checked={settings.ignoreShortcuts}
                  onChange={(e) =>
                    void updateSettings({ ignoreShortcuts: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Leave existing folders untouched</span>
                <input
                  type="checkbox"
                  checked={settings.ignoreExistingFolders}
                  onChange={(e) =>
                    void updateSettings({ ignoreExistingFolders: e.target.checked })
                  }
                />
              </label>
            </section>

            <section className="settings-section">
              <h4>Companion</h4>
              <label className="toggle-row">
                <span>Quiet mode</span>
                <input
                  type="checkbox"
                  checked={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ quietMode: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Idle stroll around home spot</span>
                <input
                  type="checkbox"
                  checked={settings.idlePatrol}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ idlePatrol: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Auto-nap after 45s idle</span>
                <input
                  type="checkbox"
                  checked={settings.autoNap}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ autoNap: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Dust-bunny hunt</span>
                <input
                  type="checkbox"
                  checked={settings.dustBunnyHunt}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ dustBunnyHunt: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Face nearby cursor</span>
                <input
                  type="checkbox"
                  checked={settings.cursorPeek}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ cursorPeek: e.target.checked })
                  }
                />
              </label>
              <label className="select-row">
                <span>Companion size</span>
                <select
                  value={settings.companionSize}
                  onChange={(e) =>
                    void updateSettings({
                      companionSize: e.target.value as SweepSettings['companionSize']
                    })
                  }
                >
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </label>
              <label className="select-row">
                <span>Animation speed</span>
                <select
                  value={settings.animationSpeed}
                  onChange={(e) =>
                    void updateSettings({
                      animationSpeed: e.target.value as SweepSettings['animationSpeed']
                    })
                  }
                >
                  <option value="cozy">Cozy</option>
                  <option value="normal">Normal</option>
                  <option value="zippy">Zippy</option>
                </select>
              </label>
              <label className="toggle-row">
                <span>Speech bubbles</span>
                <input
                  type="checkbox"
                  checked={settings.showSpeechBubbles}
                  onChange={(e) =>
                    void updateSettings({ showSpeechBubbles: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Sound effects</span>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) =>
                    void updateSettings({ soundEnabled: e.target.checked })
                  }
                />
              </label>
            </section>

            <section className="settings-section">
              <h4>Trash Suggestion Thresholds</h4>
              <NumberField
                label="Installers older than (days)"
                min={1}
                max={365}
                value={settings.installerAgeDays}
                onCommit={(installerAgeDays) => void updateSettings({ installerAgeDays })}
              />
              <NumberField
                label="Screenshots older than (days)"
                min={1}
                max={365}
                value={settings.screenshotAgeDays}
                onCommit={(screenshotAgeDays) => void updateSettings({ screenshotAgeDays })}
              />
              <NumberField
                label="Large untouched files over (MB)"
                min={10}
                max={10000}
                value={settings.largeFileMb}
                onCommit={(largeFileMb) => void updateSettings({ largeFileMb })}
              />
            </section>
          </div>
        )}
      </main>

      {tab === 'tidy' && plan && plan.actions.length > 0 && (
        <footer className="panel-footer">
          <div className="footer-info">
            <strong>{selectedTotal}</strong> of {plan.actions.length} item
            {plan.actions.length === 1 ? '' : 's'}
          </div>
          <button
            type="button"
            className="primary-btn sweep-cta"
            disabled={sweeping || selectedTotal === 0}
            onClick={() => void handleStartSweep()}
          >
            <Play size={14} />
            {sweeping ? 'Sweeping...' : 'Sweep Desktop'}
          </button>
        </footer>
      )}
    </div>
  );
};

interface ActionSectionProps {
  title: string;
  badge: string;
  icon: React.ReactNode;
  actions: SweepAction[];
  sortUncheckedFallback?: boolean;
  onToggle: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
}

const ActionSection: React.FC<ActionSectionProps> = ({
  title,
  badge,
  icon,
  actions,
  sortUncheckedFallback = false,
  onToggle,
  onSelectAll
}) => {
  const allSelected = actions.every((a) => a.selected);
  return (
    <section className="action-section">
      <div className="section-header">
        <div className="section-title">
          {icon}
          <h3>{title}</h3>
          <span className="section-badge">{badge}</span>
        </div>
        <button
          type="button"
          className="tiny-toggle-btn"
          onClick={() => onSelectAll(!allSelected)}
        >
          {allSelected ? 'None' : 'All'}
        </button>
      </div>
      <div className="action-list">
        {actions.map((item) => (
          // Not a <label>: that would re-fire row clicks on the checkbox and toggle twice.
          // The checkbox has no handler because its clicks bubble up to the row.
          <div
            key={item.id}
            className={`action-row ${item.selected ? 'checked' : ''}`}
            onClick={() => onToggle(item.id)}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={item.selected}
              className="checkbox-btn"
              aria-label={item.fileName}
            >
              {item.selected ? <CheckSquare size={16} /> : <Square size={16} />}
            </button>
            <div className="action-body">
              <div className="action-filename">{item.fileName}</div>
              <div className="action-reason">
                {item.reason}
                {sortUncheckedFallback && !item.selected && item.category
                  ? ` — if kept, moves to ${item.category}`
                  : ''}
              </div>
            </div>
            <div className="action-size">
              {item.isDirectory ? 'Folder' : formatBytes(item.sizeBytes)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

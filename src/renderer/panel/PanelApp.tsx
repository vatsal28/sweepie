import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  FolderOpen,
  History,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Square,
  CircleStop,
  Trash2,
  Wand2,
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
    const unsubDesktop = window.sweepie.onDesktopChanged((fileName) => {
      if (fileName === 'undo') {
        void refreshHistory();
        void runScan();
        return;
      }
      notify(`Spotted new file "${fileName}"! ✨`);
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
    if (!settings) return;
    const next = { ...settings, ...patch };
    const saved = await window.sweepie.saveSettings(next);
    setSettings(saved);
    if (patch.mode !== undefined) {
      notify(
        patch.mode === 'sandbox'
          ? 'Switched to Safe Mock Sandbox Mode ✨'
          : `Switched to Real ${osDesktopLabel} Mode`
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
      notify('Enter a folder name for the new rule!');
      return;
    }
    if (extensions.length === 0 && namePrefixes.length === 0) {
      notify('Add at least one extension (like .arw, .psd) or filename prefix!');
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
    notify(
      existingIdx >= 0
        ? `Updated "${category}" sorting rule! ✨`
        : `Added sorting rule for "${category}"! ✨`
    );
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
    notify('Restored default sorting rules & "For Review" folder ✨');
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
            ? 'Finder Sort By is already turned on and organizing icons! ✨'
            : 'Windows Auto-Arrange is already turned on and organizing icons! ✨'
        );
      } else if (res.arrangedCount > 0) {
        notify(`Arranged ${res.arrangedCount} desktop icon(s) into neat columns! ✨`);
      } else {
        notify('No desktop icons needed rearranging.');
      }
    } finally {
      setArranging(false);
    }
  };

  const handleStartSweep = async () => {
    if (!plan) return;
    if (selectedTotal === 0) {
      notify('Select at least one item to sweep!');
      return;
    }
    setShowArrangeBanner(false);
    setSweeping(true);
    try {
      const session = await window.sweepie.executeSweep(plan.actions);
      const ok = session.records.filter((r) => r.status !== 'failed').length;
      notify(`Tidy complete! Cleaned ${ok} item${ok === 1 ? '' : 's'} ✨`);
    } catch (err) {
      notify(`Sweep paused: ${(err as Error).message}`);
      setSweeping(false);
    }
  };

  const handleResetSandbox = async () => {
    await window.sweepie.resetSandbox();
    notify('Mock Desktop refilled with fresh sample clutter! ✨');
    await runScan();
  };

  const handleUndo = async (sessionId: string) => {
    setUndoingId(sessionId);
    try {
      const res: UndoResult = await window.sweepie.undoSession(sessionId);
      const parts: string[] = [];
      if (res.restoredCount > 0) parts.push(`Restored ${res.restoredCount} moved`);
      if (res.restoredTrashCount > 0)
        parts.push(`recovered ${res.restoredTrashCount} from ${trashName}`);
      if (res.restoredIconPosCount > 0)
        parts.push(`snapped ${res.restoredIconPosCount} icon spot(s) back`);
      if (res.trashedNoteCount > 0)
        parts.push(`${res.trashedNoteCount} item(s) no longer in ${trashName}`);
      if (res.errors.length > 0) parts.push(`(${res.errors.length} note(s))`);
      notify((parts.join(' • ') || 'Full Undo completed') + ' ✨');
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
        ? `Loaded ${packs.length} custom character pack(s)!`
        : 'No custom packs found yet in ~/.sweepie/characters'
    );
  };

  if (!settings) {
    return <div className="panel-loading">Waking up Sweepie... ✨</div>;
  }

  const duplicates = plan?.actions.filter((a) => a.kind === 'duplicate') ?? [];
  const sortItems = plan?.actions.filter((a) => a.kind === 'sort') ?? [];
  const trashSuggestions =
    plan?.actions.filter((a) => a.kind === 'trash-suggestion') ?? [];
  const selectedTotal = useMemo(() => {
    if (!plan || !settings) return 0;
    return plan.actions.filter(
      (a) =>
        a.selected ||
        (settings.sortUncheckedTrashSuggestions &&
          a.kind === 'trash-suggestion' &&
          !a.isDirectory &&
          Boolean(a.targetPath))
    ).length;
  }, [plan, settings]);

  return (
    <div className="panel-shell">
      {/* Cozy Header */}
      <header className="panel-header">
        <div className="brand-row">
          <div className="brand-avatar" onClick={() => window.sweepie.summonCompanion()}>
            <CharacterAvatar
              manifest={activeManifest}
              state={sweeping ? 'sweep' : 'idle'}
              size={52}
            />
          </div>
          <div className="brand-copy">
            <h1>Sweepie</h1>
            <p>
              With <strong>{activeManifest.name}</strong> • Safe {trashName} &amp; 1-Click Undo
            </p>
          </div>
          <div className="header-quick-btns">
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => window.sweepie.spawnDustBunny()}
              title="Spawn a pixel dust bunny for your companion to chase & sweep!"
            >
              🐰 Bunny
            </button>
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => window.sweepie.summonCompanion()}
              title="Call companion to center of screen"
            >
              <Wand2 size={14} />
              Summon
            </button>
          </div>
        </div>

        {/* Sandbox vs Real Desktop Mode Switch */}
        <div className="mode-bar">
          <div className="mode-toggle" role="group" aria-label="Target Desktop Mode">
            <button
              type="button"
              className={settings.mode === 'sandbox' ? 'active sandbox' : ''}
              onClick={() => void updateSettings({ mode: 'sandbox' })}
              disabled={sweeping}
            >
              🧪 Mock Sandbox
            </button>
            <button
              type="button"
              className={settings.mode === 'real' ? 'active real' : ''}
              onClick={() => void updateSettings({ mode: 'real' })}
              disabled={sweeping}
            >
              🖥️ Real Desktop
            </button>
          </div>
          <button
            type="button"
            className="ghost-link-btn"
            onClick={() => void window.sweepie.openRootFolder()}
            title="Open target folder in Explorer"
          >
            <FolderOpen size={14} /> Open Folder
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="panel-tabs">
        <button
          type="button"
          className={tab === 'tidy' ? 'active' : ''}
          onClick={() => setTab('tidy')}
        >
          <Sparkles size={15} /> Tidy
        </button>
        <button
          type="button"
          className={tab === 'characters' ? 'active' : ''}
          onClick={() => setTab('characters')}
        >
          🐾 Characters
        </button>
        <button
          type="button"
          className={tab === 'history' ? 'active' : ''}
          onClick={() => {
            setTab('history');
            void refreshHistory();
          }}
        >
          <History size={15} /> Undo
        </button>
        <button
          type="button"
          className={tab === 'settings' ? 'active' : ''}
          onClick={() => setTab('settings')}
        >
          <SettingsIcon size={15} /> Settings
        </button>
      </nav>

      {/* Toast Notification */}
      {toast && <div className="toast-banner">{toast}</div>}

      {/* Main Content */}
      <main className="panel-content">
        {tab === 'tidy' && (
          <div className="tidy-view">
            {/* Scan Summary Strip */}
            <div className="summary-card">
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
                  <span className="metric-label">Trash Ideas</span>
                </div>
                <div className="metric">
                  <span className="metric-num">
                    {formatBytes(plan?.reclaimableBytes ?? 0)}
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
                  <RefreshCw size={14} className={scanning ? 'spin' : ''} />
                  {scanning ? 'Scanning...' : 'Rescan'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void handleArrangeIcons()}
                  disabled={sweeping || arranging}
                  title="Arrange desktop folders, shortcuts & files into neat columns"
                >
                  📐 {arranging ? 'Arranging...' : 'Arrange Icons'}
                </button>
                {settings.mode === 'sandbox' && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void handleResetSandbox()}
                    disabled={sweeping}
                  >
                    🧪 Refill Clutter
                  </button>
                )}
              </div>

              {plan && (
                <div className="tracking-note">
                  <ShieldCheck size={14} />
                  {plan.isSandbox
                    ? 'Sandbox Mode: watch mock icons sweep right off your screen!'
                    : plan.usedRealIconCoords
                      ? `Real ${isMac ? 'macOS' : 'Windows'} icon positions detected — companion will walk directly to each icon!`
                      : `Real Desktop Mode: ${trashName} & Undo protected (using smooth roam waypoints).`}
                </div>
              )}
            </div>

            {/* Post-Sweep Yes/No Arrange Prompt Banner */}
            {showArrangeBanner && !sweeping && (
              <div className="arrange-banner-card">
                <div className="arrange-banner-copy">
                  <strong>✨ Want {activeManifest.name} to line up your icons neatly?</strong>
                  <span>
                    Groups your folders, shortcuts, and remaining files into clean columns (still
                    100% reversible via Full Undo!).
                  </span>
                </div>
                <div className="arrange-banner-btns">
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={arranging}
                    onClick={() => void handleArrangeIcons()}
                  >
                    {arranging ? 'Arranging...' : '✨ Yes, Arrange Icons'}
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
                    No thanks
                  </button>
                </div>
              </div>
            )}

            {/* Live Sweep Progress Bar */}
            {sweeping && progress && (
              <div className="progress-card">
                <div className="progress-top">
                  <span>
                    {activeManifest.name} is{' '}
                    {progress.phase === 'sweeping' ? 'sweeping' : 'walking to'}{' '}
                    <strong>{progress.action?.fileName ?? '...'}</strong>
                  </span>
                  <span>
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
                  <CircleStop size={14} /> Stop Sweeping
                </button>
              </div>
            )}

            {/* Empty / Spotless State */}
            {plan && plan.actions.length === 0 && (
              <div className="spotless-card">
                <div className="spotless-emoji">✨</div>
                <h3>Your desktop is already spotless!</h3>
                <p>
                  No duplicates, unsorted clutter, or stale trash candidates found in{' '}
                  <code>{plan.rootDir}</code>.
                </p>
                {settings.mode === 'sandbox' && (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => void handleResetSandbox()}
                  >
                    Refill Mock Clutter to Demo Again
                  </button>
                )}
              </div>
            )}

            {/* Action Groups */}
            {duplicates.length > 0 && (
              <ActionSection
                title="Exact Duplicates"
                badge={trashName}
                icon={<Copy size={15} />}
                actions={duplicates}
                accent="pink"
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('duplicate', v)}
              />
            )}

            {sortItems.length > 0 && (
              <ActionSection
                title="Smart Folder Sorting"
                badge="Tidy Move"
                icon={<FolderOpen size={15} />}
                actions={sortItems}
                accent="mint"
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('sort', v)}
              />
            )}

            {trashSuggestions.length > 0 && (
              <ActionSection
                title="Trash Suggestions (Review First)"
                badge={
                  settings.sortUncheckedTrashSuggestions
                    ? `Optional ${trashName} • Unchecked still sorts`
                    : `Optional • ${trashName}`
                }
                icon={<Trash2 size={15} />}
                actions={trashSuggestions}
                accent="amber"
                onToggle={toggleAction}
                onSelectAll={(v) => setGroupSelection('trash-suggestion', v)}
              />
            )}
          </div>
        )}

        {tab === 'characters' && (
          <div className="characters-view">
            <div className="preview-state-bar">
              <span>Preview animation:</span>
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
                title="Preview Harry Potter flying his Nimbus 2000"
              >
                🧹 nimbus
              </button>
              <button
                type="button"
                className={previewActivity === 'cast' ? 'active' : ''}
                onClick={() => {
                  setPreviewActivity('cast');
                  setPreviewState('sweep');
                }}
                title="Preview Harry Potter casting wand spells"
              >
                🪄 spell
              </button>
            </div>

            <div className="character-grid">
              {allCharacters.map((char) => {
                const isActive = settings.activeCharacterId === char.id;
                return (
                  <div
                    key={char.id}
                    className={`character-card ${isActive ? 'selected' : ''}`}
                    onClick={() => void updateSettings({ activeCharacterId: char.id })}
                  >
                    <div className="character-stage">
                      <CharacterAvatar
                        manifest={char}
                        state={previewState}
                        activity={char.id === 'harry' ? previewActivity : 'normal'}
                        size={104}
                      />
                    </div>
                    <div className="character-meta">
                      <div className="character-title-row">
                        <h3>{char.name}</h3>
                        {isActive && <span className="active-chip">Active</span>}
                      </div>
                      <p>{char.tagline}</p>
                      <span className="character-author">
                        {char.kind === 'svg-rig'
                          ? 'Built-in Vector Rig'
                          : char.pixelated
                            ? '32-Bit Pixel Sprite Pack'
                            : 'Custom Sprite Pack'}{' '}
                        • {char.author}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="custom-packs-box">
              <h4>🎨 Add Your Own Character Pack</h4>
              <p>
                Drop a folder with <code>manifest.json</code> and PNG sprite strips into your
                Sweepie characters directory to create your own open-source companion!
              </p>
              <div className="custom-pack-btns">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void window.sweepie.openCharactersFolder()}
                >
                  <FolderOpen size={14} /> Open Characters Folder
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void reloadCustomPacks()}
                >
                  <RefreshCw size={14} /> Reload Packs
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="history-view">
            <div className="history-top-bar">
              <p>
                Full 1-Click Undo restores moved files, recovers {trashName} items, and snaps
                real Desktop icons back to their original spots!
              </p>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void window.sweepie.openRecycleBin()}
              >
                <Trash2 size={14} /> Open {trashName}
              </button>
            </div>

            {history.length === 0 ? (
              <div className="spotless-card">
                <h3>No sweep history yet</h3>
                <p>Run your first sweep and your 1-click Undo journal will appear here.</p>
              </div>
            ) : (
              <div className="history-list">
                {history.map((s) => {
                  const moved = s.records.filter((r) => r.status === 'moved').length;
                  const trashed = s.records.filter((r) => r.status === 'trashed').length;
                  return (
                    <div key={s.sessionId} className="history-card">
                      <div>
                        <div className="history-title">
                          <span>{new Date(s.executedAt).toLocaleString()}</span>
                          <span className={`mode-pill ${s.isSandbox ? 'sandbox' : 'real'}`}>
                            {s.isSandbox ? 'Sandbox' : 'Real Desktop'}
                          </span>
                        </div>
                        <div className="history-stats">
                          {moved} moved • {trashed} sent to {trashName}
                          {s.undoneAt ? ' • Undone ✓' : ''}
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
                          size={14}
                          className={undoingId === s.sessionId ? 'spin' : ''}
                        />
                        {s.undoneAt
                          ? 'Undone'
                          : undoingId === s.sessionId
                            ? 'Restoring...'
                            : 'Full Undo'}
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
            <div className="settings-group">
              <h4>Companion-First Startup &amp; Quick Sweep</h4>
              <label className="toggle-row">
                <span>Launch directly to companion only (hide Dashboard until needed)</span>
                <input
                  type="checkbox"
                  checked={settings.startHiddenToCompanion}
                  onChange={(e) =>
                    void updateSettings({ startHiddenToCompanion: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Instant Quick Sweep (skip inline Go / Review bubble on click)</span>
                <input
                  type="checkbox"
                  checked={settings.instantQuickSweep}
                  onChange={(e) =>
                    void updateSettings({ instantQuickSweep: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="settings-group">
              <div className="settings-group-header">
                <h4>📁 Sorting Rules &amp; &ldquo;For Review&rdquo; Folder</h4>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => void handleResetDefaultRules()}
                >
                  Reset Defaults
                </button>
              </div>
              <label className="toggle-row">
                <span>Move unsure / unknown files into a review folder</span>
                <input
                  type="checkbox"
                  checked={settings.moveUnsureToReview}
                  onChange={(e) =>
                    void updateSettings({ moveUnsureToReview: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Sort unchecked Trash Suggestions (large videos, old installers) into folders</span>
                <input
                  type="checkbox"
                  checked={settings.sortUncheckedTrashSuggestions}
                  onChange={(e) =>
                    void updateSettings({ sortUncheckedTrashSuggestions: e.target.checked })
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

              <div className="rules-list">
                {settings.customRules.map((rule) => (
                  <div key={rule.category} className="rule-row">
                    <div className="rule-info">
                      <span className="rule-folder-chip">📁 {rule.category}</span>
                      <span className="rule-meta">
                        {rule.extensions.length > 0
                          ? rule.extensions.join(', ')
                          : 'Any extension'}
                        {rule.namePrefixes && rule.namePrefixes.length > 0
                          ? ` • starts with: ${rule.namePrefixes.join(', ')}`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="rule-delete-btn"
                      onClick={() => void handleDeleteSortRule(rule.category)}
                      title={`Remove ${rule.category} rule`}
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
                    placeholder="Optional name prefixes (e.g. invoice, receipt)"
                    value={newRulePrefixes}
                    onChange={(e) => setNewRulePrefixes(e.target.value)}
                  />
                  <button type="submit" className="secondary-btn add-rule-btn">
                    <Plus size={14} /> Add Rule
                  </button>
                </div>
              </form>
            </div>

            <div className="settings-group">
              <h4>Safety &amp; Protection</h4>
              <label className="toggle-row">
                <span>
                  Keep app shortcuts ({isMac ? '.app / .webloc / .alias' : '.lnk / .url'}) untouched
                  on Desktop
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
                <span>Leave existing user folders untouched</span>
                <input
                  type="checkbox"
                  checked={settings.ignoreExistingFolders}
                  onChange={(e) =>
                    void updateSettings({ ignoreExistingFolders: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="settings-group">
              <h4>Idle Companion Behaviors</h4>
              <label className="toggle-row">
                <span>🌙 Quiet / Nap Mode (stay curled up while you focus)</span>
                <input
                  type="checkbox"
                  checked={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ quietMode: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>🐾 Short Back-and-Forth Stroll (gentle stroll around home spot)</span>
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
                <span>💤 Cozy Auto-Nap (curl up to sleep after 45s of quiet)</span>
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
                <span>🐰 Mini Dust-Bunny Hunt (chase &amp; sweep stray dust bunnies)</span>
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
                <span>👀 Live Clutter Watchdog (watch Desktop for newly dropped files)</span>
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
                <span>
                  ⚡ Auto-Sort New Downloads &amp; Files (auto-detect rule &amp; animate sort live)
                </span>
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
                <span>✨ Curious Cursor Peek (face your mouse when nearby)</span>
                <input
                  type="checkbox"
                  checked={settings.cursorPeek}
                  disabled={settings.quietMode}
                  onChange={(e) =>
                    void updateSettings({ cursorPeek: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="settings-group">
              <h4>Companion Animation &amp; Sound</h4>
              <label className="select-row">
                <span>Sweeping speed</span>
                <select
                  value={settings.animationSpeed}
                  onChange={(e) =>
                    void updateSettings({
                      animationSpeed: e.target.value as SweepSettings['animationSpeed']
                    })
                  }
                >
                  <option value="cozy">Cozy (slow &amp; relaxing)</option>
                  <option value="normal">Normal</option>
                  <option value="zippy">Zippy (fast)</option>
                </select>
              </label>
              <label className="toggle-row">
                <span>Cute speech bubbles</span>
                <input
                  type="checkbox"
                  checked={settings.showSpeechBubbles}
                  onChange={(e) =>
                    void updateSettings({ showSpeechBubbles: e.target.checked })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>Gentle sound effects</span>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) =>
                    void updateSettings({ soundEnabled: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="settings-group">
              <h4>Trash Suggestion Thresholds</h4>
              <label className="number-row">
                <span>Flag installers older than (days)</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={settings.installerAgeDays}
                  onChange={(e) =>
                    void updateSettings({
                      installerAgeDays: Math.max(1, Number(e.target.value) || 14)
                    })
                  }
                />
              </label>
              <label className="number-row">
                <span>Flag screenshots older than (days)</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={settings.screenshotAgeDays}
                  onChange={(e) =>
                    void updateSettings({
                      screenshotAgeDays: Math.max(1, Number(e.target.value) || 30)
                    })
                  }
                />
              </label>
              <label className="number-row">
                <span>Flag large stale files over (MB)</span>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={settings.largeFileMb}
                  onChange={(e) =>
                    void updateSettings({
                      largeFileMb: Math.max(10, Number(e.target.value) || 100)
                    })
                  }
                />
              </label>
            </div>
          </div>
        )}
      </main>

      {/* Sticky Sweep Action Footer on Tidy Tab */}
      {tab === 'tidy' && plan && plan.actions.length > 0 && (
        <footer className="panel-footer">
          <div className="footer-info">
            <strong>{selectedTotal}</strong> of {plan.actions.length} item(s) selected
          </div>
          <button
            type="button"
            className="primary-btn sweep-cta"
            disabled={sweeping || selectedTotal === 0}
            onClick={() => void handleStartSweep()}
          >
            <Play size={15} />
            {sweeping ? `${activeManifest.name} is sweeping...` : 'Start Sweeping! ✨'}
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
  accent: 'pink' | 'mint' | 'amber';
  onToggle: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
}

const ActionSection: React.FC<ActionSectionProps> = ({
  title,
  badge,
  icon,
  actions,
  accent,
  onToggle,
  onSelectAll
}) => {
  const allSelected = actions.every((a) => a.selected);
  return (
    <section className={`action-section accent-${accent}`}>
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
          {allSelected ? 'Uncheck all' : 'Check all'}
        </button>
      </div>
      <div className="action-list">
        {actions.map((item) => (
          <label key={item.id} className={`action-row ${item.selected ? 'checked' : ''}`}>
            <button
              type="button"
              className="checkbox-btn"
              onClick={() => onToggle(item.id)}
              aria-label={`Toggle ${item.fileName}`}
            >
              {item.selected ? <CheckSquare size={17} /> : <Square size={17} />}
            </button>
            <div className="action-body" onClick={() => onToggle(item.id)}>
              <div className="action-filename">{item.fileName}</div>
              <div className="action-reason">{item.reason}</div>
            </div>
            <div className="action-size">
              {item.isDirectory ? 'Folder' : formatBytes(item.sizeBytes)}
            </div>
          </label>
        ))}
      </div>
    </section>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  FolderOpen,
  History,
  LayoutGrid,
  Monitor,
  PawPrint,
  RefreshCw,
  Settings as SettingsIcon,
  Trash2
} from 'lucide-react';
import type {
  CharacterManifest,
  SweepPlan,
  SweepProgressEvent,
  SweepSettings,
  UndoResult,
  UndoSession
} from '../../core/types';
import { BUILTIN_CHARACTERS, CharacterAvatar, MOCHI_MANIFEST } from '../characters/registry';
import { countOf, countSweepable, describeFailures, errorText } from '../format';
import { AnswerButtons, buttonLabel, isWindows } from '../platform';
import { Welcome } from '../welcome/Welcome';
import { CompanionView } from './CompanionView';
import { DesktopView, SweepBar } from './DesktopView';
import { HistoryView } from './HistoryView';
import { RemindersView } from './RemindersView';
import { SettingsView } from './SettingsView';

const VIEWS = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
  { id: 'history', label: 'History', Icon: History },
  { id: 'reminders', label: 'Reminders', Icon: Bell },
  { id: 'companion', label: 'Companion', Icon: PawPrint },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon }
] as const;

type ViewId = (typeof VIEWS)[number]['id'];

const RESCAN_SETTINGS: Array<keyof SweepSettings> = [
  'mode',
  'customRules',
  'moveUnsureToReview',
  'reviewFolderName',
  'ignoreShortcuts',
  'ignoreExistingFolders',
  'installerAgeDays',
  'screenshotAgeDays',
  'largeFileMb'
];

export const PanelApp: React.FC = () => {
  const [view, setView] = useState<ViewId>('desktop');
  const [replayingWelcome, setReplayingWelcome] = useState(false);
  const [settings, setSettings] = useState<SweepSettings | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [customChars, setCustomChars] = useState<CharacterManifest[]>([]);
  const [plan, setPlan] = useState<SweepPlan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [progress, setProgress] = useState<SweepProgressEvent | null>(null);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [offerLineUp, setOfferLineUp] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [history, setHistory] = useState<UndoSession[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // The welcome runs a practice sweep, which would stop a real one
  const isBusy = useRef(false);
  isBusy.current = sweeping || undoingId !== null;
  const replayWelcome = useCallback(() => {
    if (!isBusy.current) setReplayingWelcome(true);
  }, []);

  /** Good news shows under the title for a moment. Problems stay until you dismiss them. */
  const notify = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage((current) => (current === text ? null : current)), 5000);
  }, []);

  const allCharacters = useMemo(() => [...BUILTIN_CHARACTERS, ...customChars], [customChars]);
  const activeManifest =
    allCharacters.find((c) => c.id === settings?.activeCharacterId) ?? MOCHI_MANIFEST;

  const refreshHistory = useCallback(async () => {
    setHistory(await window.sweepie.listHistory());
  }, []);

  // Only the newest scan counts: an older one may be for the desktop you just switched away from
  const latestScan = useRef(0);
  const runScan = useCallback(async () => {
    const scan = ++latestScan.current;
    const isLatest = () => scan === latestScan.current;
    setScanning(true);
    try {
      const nextPlan = await window.sweepie.scanDesktop();
      if (isLatest()) setPlan(nextPlan);
    } catch (err) {
      if (isLatest()) setProblem(`Sweepie couldn’t look at your files. ${errorText(err)}`);
    } finally {
      if (isLatest()) setScanning(false);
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

    const unsubscribers = [
      window.sweepie.onSweepProgress((event) => {
        setProgress(event);
        if (event.phase !== 'finished' && event.phase !== 'cancelled') return;
        setSweeping(false);
        if (event.phase === 'finished') {
          setOfferLineUp(event.session?.records.some((r) => r.status !== 'failed') ?? false);
          const failures = event.session && describeFailures(event.session, isWindows());
          if (failures) setProblem(failures);
        }
        void refreshHistory();
        void runScan();
      }),
      window.sweepie.onDesktopChanged((event) => {
        if (event.reason === 'new-file') {
          notify(`New file: ${event.fileName}`);
        } else {
          void refreshHistory();
        }
        if (event.reason === 'auto-sort' && event.movedCount > 0) {
          notify(`${countOf(event.movedCount, 'new file')} put away`);
        }
        void runScan();
      }),
      window.sweepie.onSettingsChanged(setSettings),
      window.sweepie.onShowView((next) => {
        if (next === 'welcome') replayWelcome();
        else if (VIEWS.some(({ id }) => id === next)) setView(next as ViewId);
      })
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [notify, refreshHistory, replayWelcome, runScan]);

  const isMac = window.sweepie.platform === 'darwin';
  const trashName = isMac ? 'Trash' : 'Recycle Bin';

  const updateSettings = async (patch: Partial<SweepSettings>) => {
    if (!settingsRef.current) return;
    // Two changes can land before the first is saved or rendered (leaving a number field by
    // clicking a switch), so build on the latest settings rather than the rendered ones.
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    if (patch.mode !== undefined) {
      setPlan(null);
      setOfferLineUp(false);
    }
    await window.sweepie.saveSettings(next);
    if (RESCAN_SETTINGS.some((key) => key in patch)) void runScan();
  };

  const selectActions = (ids: string[], selected: boolean) => {
    setPlan(
      (current) =>
        current && {
          ...current,
          actions: current.actions.map((a) => (ids.includes(a.id) ? { ...a, selected } : a))
        }
    );
  };

  const lineUpIcons = async () => {
    setArranging(true);
    try {
      const { autoArrange, arrangedCount } = await window.sweepie.arrangeDesktopIcons();
      setOfferLineUp(false);
      if (autoArrange) {
        notify(`${isMac ? 'Finder' : 'Windows'} is already arranging your icons`);
      } else {
        notify(
          arrangedCount > 0
            ? `${countOf(arrangedCount, 'icon')} lined up`
            : 'Your icons are already lined up'
        );
      }
    } catch (err) {
      setProblem(errorText(err));
    } finally {
      setArranging(false);
    }
  };

  const startSweep = async () => {
    if (!plan) return;
    setOfferLineUp(false);
    setProblem(null);
    setProgress(null);
    setSweeping(true);
    try {
      const session = await window.sweepie.executeSweep(plan.actions);
      const failed = session.records.filter((r) => r.status === 'failed').length;
      notify(`${countOf(session.records.length - failed, 'file')} put away`);
      if (failed > 0) setProblem(`${countOf(failed, 'file')} couldn’t be moved.`);
    } catch (err) {
      setProblem(errorText(err));
      setSweeping(false);
    }
  };

  const undo = async (sessionId: string) => {
    setUndoingId(sessionId);
    setProblem(null);
    try {
      const res: UndoResult = await window.sweepie.undoSession(sessionId);
      const back = res.restoredCount + res.restoredTrashCount;
      notify(back > 0 ? `${countOf(back, 'file')} put back` : 'Undone');
      const left = [
        res.trashedNoteCount > 0 &&
          `${countOf(res.trashedNoteCount, 'file')} may still be in the ${trashName}.`,
        res.errors.length > 0 && `${countOf(res.errors.length, 'file')} couldn’t be put back.`
      ].filter(Boolean);
      if (left.length > 0) setProblem(left.join(' '));
      await refreshHistory();
      await runScan();
    } catch (err) {
      setProblem(errorText(err));
    } finally {
      setUndoingId(null);
    }
  };

  const resetPractice = async () => {
    await window.sweepie.resetSandbox();
    await runScan();
  };

  const reloadCustom = async () => {
    const packs = await window.sweepie.listCustomCharacters();
    setCustomChars(packs);
    notify(packs.length > 0 ? `${countOf(packs.length, 'companion')} loaded` : 'None found');
  };

  if (!settings) return null;

  if (replayingWelcome || !settings.onboardingDone) {
    return (
      <Welcome
        characters={allCharacters}
        active={activeManifest}
        settings={settings}
        isMac={isMac}
        trashName={trashName}
        onChange={updateSettings}
        onDone={() => {
          setReplayingWelcome(false);
          setOfferLineUp(false);
          setView('desktop');
          setMessage(null);
        }}
      />
    );
  }

  const isPractice = settings.mode === 'sandbox';
  const waiting = plan ? countSweepable(plan, settings) : 0;
  const subtitle =
    message ??
    (view === 'desktop' && plan
      ? waiting > 0
        ? `${countOf(waiting, 'file')} to put away`
        : 'Nothing to put away'
      : null);

  return (
    <div className="window">
      <aside className="sidebar">
        <nav>
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={view === id ? 'page' : undefined}
              onClick={() => {
                setView(id);
                if (id === 'history') void refreshHistory();
              }}
            >
              <Icon size={16} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="sidebar-companion"
          title={`Call ${activeManifest.name} over`}
          onClick={() => window.sweepie.summonCompanion()}
        >
          <CharacterAvatar
            manifest={activeManifest}
            state={sweeping ? 'sweep' : 'idle'}
            size={72}
          />
        </button>
      </aside>

      <div className="content">
        <header className="toolbar">
          <div className="toolbar-title">
            <h1>{VIEWS.find(({ id }) => id === view)?.label}</h1>
            <p role="status">{subtitle}</p>
          </div>
          {view === 'desktop' && (
            <>
              <div className="segmented" role="group" aria-label="Files to tidy">
                {(['real', 'sandbox'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={settings.mode === mode}
                    disabled={sweeping}
                    onClick={() => void updateSettings({ mode })}
                  >
                    {mode === 'real' ? 'My Desktop' : 'Practice'}
                  </button>
                ))}
              </div>
              <ToolbarButton
                label="Look again"
                disabled={scanning || sweeping}
                onClick={() => void runScan()}
              >
                <RefreshCw size={16} strokeWidth={1.75} />
              </ToolbarButton>
              <ToolbarButton
                label="Line up icons"
                disabled={arranging || sweeping}
                onClick={() => void lineUpIcons()}
              >
                <LayoutGrid size={16} strokeWidth={1.75} />
              </ToolbarButton>
              <ToolbarButton
                label={isMac ? 'Show in Finder' : 'Open in File Explorer'}
                onClick={() => void window.sweepie.openRootFolder()}
              >
                <FolderOpen size={16} strokeWidth={1.75} />
              </ToolbarButton>
            </>
          )}
          {view === 'history' && (
            <ToolbarButton
              label={`Open ${trashName}`}
              onClick={() => void window.sweepie.openRecycleBin()}
            >
              <Trash2 size={16} strokeWidth={1.75} />
            </ToolbarButton>
          )}
        </header>

        <main key={view} className={`view view-${view}`}>
          {problem && (
            <div className="notice notice-problem" role="alert">
              <p>{problem}</p>
              <button type="button" className="btn" onClick={() => setProblem(null)}>
                OK
              </button>
            </div>
          )}

          {view === 'desktop' && (
            <>
              {isPractice && (
                <div className="notice">
                  <p>These are made-up files. Sweeping them won’t touch your real Desktop.</p>
                  <button
                    type="button"
                    className="btn"
                    disabled={sweeping}
                    onClick={() => void resetPractice()}
                  >
                    Reset
                  </button>
                </div>
              )}
              {plan && !plan.isSandbox && !plan.usedRealIconCoords && (
                <div className="notice">
                  <p>
                    Sweepie can’t see where your icons are, but it can still sort them.
                    {isMac &&
                      ' To fix this, let it control Finder in System Settings > Privacy & Security > Automation.'}
                  </p>
                </div>
              )}
              {offerLineUp && !sweeping && (
                <div className="notice">
                  <p>Line up the icons that are left?</p>
                  <AnswerButtons>
                    <button
                      type="button"
                      className="btn"
                      disabled={arranging}
                      onClick={() => {
                        setOfferLineUp(false);
                        window.sweepie.dismissArrangePrompt();
                      }}
                    >
                      {buttonLabel('Not Now')}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={arranging}
                      onClick={() => void lineUpIcons()}
                    >
                      {buttonLabel('Line Up')}
                    </button>
                  </AnswerButtons>
                </div>
              )}
              {plan && plan.actions.length > 0 && (
                <DesktopView
                  plan={plan}
                  settings={settings}
                  trashName={trashName}
                  busy={sweeping}
                  onSelect={selectActions}
                />
              )}
              {plan && plan.actions.length === 0 && (
                <div className="empty-state">
                  <h2>All tidy</h2>
                  <p>New files will show up here.</p>
                </div>
              )}
            </>
          )}

          {view === 'history' && (
            <HistoryView
              history={history}
              trashName={trashName}
              undoingId={undoingId}
              onUndo={(id) => void undo(id)}
            />
          )}
          {view === 'reminders' && (
            <RemindersView
              settings={settings}
              companionName={activeManifest.name}
              onChange={(reminders) => void updateSettings({ reminders })}
            />
          )}
          {view === 'companion' && (
            <CompanionView
              characters={allCharacters}
              active={activeManifest}
              settings={settings}
              onChange={(patch) => void updateSettings(patch)}
              onReloadCustom={() => void reloadCustom()}
            />
          )}
          {view === 'settings' && (
            <SettingsView
              settings={settings}
              isMac={isMac}
              trashName={trashName}
              onChange={(patch) => void updateSettings(patch)}
              onShowWelcome={replayWelcome}
            />
          )}
        </main>

        {view === 'desktop' && plan && (plan.actions.length > 0 || sweeping) && (
          <SweepBar
            plan={plan}
            settings={settings}
            trashName={trashName}
            sweeping={sweeping}
            progress={progress}
            onSweep={() => void startSweep()}
          />
        )}
      </div>
    </div>
  );
};

const ToolbarButton: React.FC<{
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, disabled, onClick, children }) => (
  <button
    type="button"
    className="icon-btn"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </button>
);

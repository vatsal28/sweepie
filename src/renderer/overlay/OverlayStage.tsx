import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CharacterManifest,
  CharacterState,
  DesktopIconPoint,
  OverlayCommand,
  SweepAction,
  SweepPlan,
  SweepSettings
} from '../../core/types';
import {
  BUILTIN_CHARACTERS,
  CharacterAvatar,
  MOCHI_MANIFEST,
  pickSpeechLine
} from '../characters/registry';
import { playBoop, playCelebrateChime, playSweepPop } from '../utils/sound';
import { ParticlesLayer, type Particle } from './Particles';

interface DustBunny {
  id: number;
  x: number;
  y: number;
  vx: number;
  popping: boolean;
}

function getIconEmoji(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return '📄';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return '🖼️';
  if (lower.endsWith('.exe') || lower.endsWith('.msi')) return '💿';
  if (lower.endsWith('.zip') || lower.endsWith('.7z')) return '🗜️';
  if (lower.endsWith('.md') || lower.endsWith('.txt')) return '📝';
  if (lower.endsWith('.lnk')) return '🔗';
  if (lower.endsWith('.crdownload') || lower.endsWith('.tmp')) return '⏳';
  if (!lower.includes('.')) return '📁';
  return '📦';
}

function getSpeedPxPerSec(speed: SweepSettings['animationSpeed']): number {
  switch (speed) {
    case 'cozy':
      return 290;
    case 'zippy':
      return 760;
    default:
      return 480;
  }
}

const PixelDustBunny: React.FC<{ bunny: DustBunny }> = ({ bunny }) => (
  <div
    className={`dust-bunny-entity ${bunny.popping ? 'dust-bunny-popping' : ''}`}
    style={{
      transform: `translate3d(${Math.round(bunny.x)}px, ${Math.round(bunny.y)}px, 0)`
    }}
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 24 24"
      width={40}
      height={40}
      className="dust-bunny-svg"
      shapeRendering="crispEdges"
    >
      {/* Cute pixel fluff outline */}
      <rect x="7" y="4" width="10" height="2" fill="#5b4a6e" />
      <rect x="5" y="6" width="2" height="2" fill="#5b4a6e" />
      <rect x="17" y="6" width="2" height="2" fill="#5b4a6e" />
      <rect x="3" y="8" width="2" height="8" fill="#5b4a6e" />
      <rect x="19" y="8" width="2" height="8" fill="#5b4a6e" />
      <rect x="5" y="16" width="2" height="2" fill="#5b4a6e" />
      <rect x="17" y="16" width="2" height="2" fill="#5b4a6e" />
      <rect x="7" y="18" width="10" height="2" fill="#5b4a6e" />
      {/* Fluffy lavender-cream body */}
      <rect x="7" y="6" width="10" height="12" fill="#e9e1f5" />
      <rect x="5" y="8" width="14" height="8" fill="#e9e1f5" />
      {/* Soft top highlight & lower shadow */}
      <rect x="8" y="7" width="5" height="2" fill="#ffffff" />
      <rect x="7" y="15" width="10" height="3" fill="#cfc1e5" />
      {/* Tiny kawaii eyes & rosy cheeks */}
      <rect x="8" y="11" width="2" height="2" fill="#3b224f" />
      <rect x="14" y="11" width="2" height="2" fill="#3b224f" />
      <rect x="6" y="13" width="2" height="1" fill="#f9a8d4" />
      <rect x="16" y="13" width="2" height="1" fill="#f9a8d4" />
    </svg>
  </div>
);

export const OverlayStage: React.FC = () => {
  const [settings, setSettings] = useState<SweepSettings | null>(null);
  const [customChars, setCustomChars] = useState<CharacterManifest[]>([]);
  const [characterId, setCharacterId] = useState<string>('mochi');
  const [charState, setCharState] = useState<CharacterState>('idle');
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [speech, setSpeech] = useState<string | null>('Hi! Hover me anytime~ ✨');
  const [hovered, setHovered] = useState(false);
  const [showPillBar, setShowPillBar] = useState(false);
  const [showArrangePrompt, setShowArrangePrompt] = useState(false);
  const [arrangingIcons, setArrangingIcons] = useState(false);
  const [quickScanPlan, setQuickScanPlan] = useState<SweepPlan | null>(null);
  const [busyMode, setBusyMode] = useState<'none' | 'scanning' | 'sweeping' | 'undoing'>('none');
  const [carriedLabel, setCarriedLabel] = useState<string | null>(null);
  const [sandboxIcons, setSandboxIcons] = useState<DesktopIconPoint[]>([]);
  const [activeTargetPath, setActiveTargetPath] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [dustBunny, setDustBunny] = useState<DustBunny | null>(null);

  // Smooth position tracked via ref + render tick (center-bottom, clear of icons & right panel)
  const posRef = useRef({
    x: Math.max(160, Math.round(window.innerWidth * 0.42)),
    y: Math.max(120, window.innerHeight - 175)
  });
  const homePosRef = useRef({ ...posRef.current });
  const patrolDirRef = useRef<1 | -1>(1);
  const [renderPos, setRenderPos] = useState(posRef.current);

  const targetRef = useRef<{
    x: number;
    y: number;
    speedScale?: number;
    isIdlePatrol?: boolean;
    actionId?: string;
    onArrive?: () => void;
  } | null>(null);

  const dragRef = useRef<{
    dragging: boolean;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  }>({ dragging: false, offsetX: 0, offsetY: 0, moved: false });

  const particlesRef = useRef<Particle[]>([]);
  const nextParticleId = useRef(1);
  const speechTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const bunnyTimerRef = useRef<number | null>(null);
  const hoverShowTimerRef = useRef<number | null>(null);
  const hoverHideTimerRef = useRef<number | null>(null);
  const promptExpireTimerRef = useRef<number | null>(null);

  const settingsRef = useRef<SweepSettings | null>(null);
  settingsRef.current = settings;

  const charStateRef = useRef<CharacterState>('idle');
  charStateRef.current = charState;

  const hoveredRef = useRef(false);
  const hasOpenPromptRef = useRef(false);
  hasOpenPromptRef.current = Boolean(quickScanPlan || showArrangePrompt);

  const isSweepingRef = useRef(false);
  const dustBunnyRef = useRef<DustBunny | null>(null);
  const nextBunnyId = useRef(1);
  const lastActiveAtRef = useRef(performance.now());
  const nextPatrolAtRef = useRef(performance.now() + 9_000);
  const nextBunnyAtRef = useRef(performance.now() + 26_000);
  const petStreakRef = useRef({ count: 0, lastAt: 0 });

  const allCharacters = useMemo(
    () => [...BUILTIN_CHARACTERS, ...customChars],
    [customChars]
  );

  const activeManifest = useMemo(
    () => allCharacters.find((c) => c.id === characterId) ?? MOCHI_MANIFEST,
    [allCharacters, characterId]
  );
  const manifestRef = useRef(activeManifest);
  manifestRef.current = activeManifest;

  const pinDockBriefly = useCallback((ms = 3200) => {
    setShowPillBar(true);
    if (hoverHideTimerRef.current) window.clearTimeout(hoverHideTimerRef.current);
    hoverHideTimerRef.current = window.setTimeout(() => {
      if (!hoveredRef.current) setShowPillBar(false);
    }, ms);
  }, []);

  const showBubble = useCallback((text: string, durationMs = 3400) => {
    if (settingsRef.current && !settingsRef.current.showSpeechBubbles) return;
    setSpeech(text);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => {
      setSpeech(null);
    }, durationMs);
  }, []);

  const spawnBurst = useCallback(
    (
      cx: number,
      cy: number,
      count: number,
      kind: Particle['kind'],
      palette: string[]
    ) => {
      const created: Particle[] = [];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
        const speed =
          kind === 'confetti'
            ? 90 + Math.random() * 190
            : kind === 'dust'
              ? 20 + Math.random() * 45
              : 45 + Math.random() * 110;
        created.push({
          id: nextParticleId.current++,
          x: cx + (Math.random() - 0.5) * 18,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy:
            kind === 'confetti'
              ? -120 - Math.random() * 140
              : Math.sin(angle) * speed - 25,
          life: kind === 'confetti' ? 1.55 : kind === 'dust' ? 0.65 : 0.9,
          maxLife: kind === 'confetti' ? 1.55 : kind === 'dust' ? 0.65 : 0.9,
          size:
            kind === 'dust'
              ? 9 + Math.random() * 9
              : kind === 'confetti'
                ? 9 + Math.random() * 6
                : 13 + Math.random() * 9,
          color: palette[Math.floor(Math.random() * palette.length)],
          kind,
          rotation: Math.random() * 360
        });
      }
      particlesRef.current = [...particlesRef.current, ...created].slice(-120);
    },
    []
  );

  const clearIdleTimers = useCallback(() => {
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (bunnyTimerRef.current) {
      window.clearTimeout(bunnyTimerRef.current);
      bunnyTimerRef.current = null;
    }
  }, []);

  const clearDustBunny = useCallback(() => {
    dustBunnyRef.current = null;
    setDustBunny(null);
  }, []);

  const handleQuickSweepClick = useCallback(async () => {
    if (isSweepingRef.current || busyMode !== 'none') return;
    clearIdleTimers();
    clearDustBunny();
    setShowArrangePrompt(false);
    lastActiveAtRef.current = performance.now();
    setBusyMode('scanning');
    setCharState('inspect');
    showBubble('Scanning desktop... ✨', 3500);
    if (settingsRef.current?.soundEnabled) playBoop();

    try {
      const plan = await window.sweepie.scanDesktop();
      const defaultSelected = plan.actions.filter((a) => a.selected);
      const trashIdeas = plan.actions.filter((a) => a.kind === 'trash-suggestion');

      if (defaultSelected.length === 0) {
        setBusyMode('none');
        setCharState('idle');
        if (trashIdeas.length > 0) {
          showBubble(
            `Clean! (${trashIdeas.length} optional trash idea${trashIdeas.length === 1 ? '' : 's'} in ⚙️)`,
            4200
          );
          pinDockBriefly(5000);
        } else {
          showBubble('Already sparkling clean! ✨', 3000);
        }
        return;
      }

      if (settingsRef.current?.instantQuickSweep) {
        setBusyMode('sweeping');
        setQuickScanPlan(null);
        void window.sweepie.executeSweep(plan.actions);
      } else {
        setBusyMode('none');
        setCharState('idle');
        setQuickScanPlan(plan);
        const dupes = defaultSelected.filter((a) => a.kind === 'duplicate').length;
        const sorts = defaultSelected.filter((a) => a.kind === 'sort').length;
        const bits: string[] = [];
        if (sorts > 0) bits.push(`${sorts} to sort`);
        if (dupes > 0) bits.push(`${dupes} dupe${dupes === 1 ? '' : 's'}`);
        showBubble(`Found ${bits.join(' + ')}! ✨`, 8000);
      }
    } catch {
      setBusyMode('none');
      setCharState('idle');
      showBubble('Could not scan right now!', 2500);
    }
  }, [busyMode, clearDustBunny, clearIdleTimers, pinDockBriefly, showBubble]);

  const handleQuickUndoClick = useCallback(async () => {
    if (isSweepingRef.current || busyMode !== 'none') return;
    clearIdleTimers();
    clearDustBunny();
    setQuickScanPlan(null);
    setShowArrangePrompt(false);
    lastActiveAtRef.current = performance.now();
    setBusyMode('undoing');
    setCharState('inspect');
    showBubble('Restoring last sweep... ↩️', 5000);
    if (settingsRef.current?.soundEnabled) playBoop();

    try {
      await window.sweepie.undoLastSweep();
    } finally {
      setBusyMode('none');
    }
  }, [busyMode, clearDustBunny, clearIdleTimers, showBubble]);

  const triggerDustBunnyHunt = useCallback(
    (manual = false) => {
      if (isSweepingRef.current || dragRef.current.dragging) return;
      if (!manual && (hoveredRef.current || hasOpenPromptRef.current)) return;
      if (!manual && (settingsRef.current?.quietMode || !settingsRef.current?.dustBunnyHunt)) {
        return;
      }

      clearIdleTimers();
      lastActiveAtRef.current = performance.now();
      nextBunnyAtRef.current = performance.now() + 34_000 + Math.random() * 24_000;
      nextPatrolAtRef.current = performance.now() + 14_000;

      // Spawn bunny nearby home spot so the chase stays snappy & unobtrusive
      const anchor = homePosRef.current;
      const minX = 80;
      const maxX = Math.max(220, window.innerWidth - 180);
      const canGoRight = anchor.x + 150 <= maxX;
      const canGoLeft = anchor.x - 150 >= minX;
      const goRight = canGoRight && (!canGoLeft || patrolDirRef.current > 0);
      const delta = 105 + Math.random() * 60;
      const bx = Math.max(minX, Math.min(maxX, anchor.x + (goRight ? delta : -delta)));
      const by = Math.max(100, Math.min(window.innerHeight - 95, anchor.y + 62));

      const bunny: DustBunny = {
        id: nextBunnyId.current++,
        x: bx,
        y: by,
        vx: goRight ? 16 : -16,
        popping: false
      };
      dustBunnyRef.current = bunny;
      setDustBunny(bunny);

      setFacing(bx < posRef.current.x ? 'left' : 'right');
      setCharState('inspect');
      showBubble('Aha! A dust bunny! 🐰✨', 2200);
      if (settingsRef.current?.soundEnabled) playBoop();

      bunnyTimerRef.current = window.setTimeout(() => {
        if (isSweepingRef.current || !dustBunnyRef.current) return;
        const liveBunny = dustBunnyRef.current;
        setCharState('walk');
        targetRef.current = {
          x: Math.max(20, Math.min(window.innerWidth - 140, liveBunny.x - 36)),
          y: Math.max(40, Math.min(window.innerHeight - 145, liveBunny.y - 68)),
          speedScale: 1.05,
          onArrive: () => {
            if (isSweepingRef.current) return;
            setCharState('sweep');
            showBubble(pickSpeechLine(manifestRef.current, 'sweep'), 1600);
            spawnBurst(posRef.current.x + 56, posRef.current.y + 84, 9, 'dust', [
              '#ffffff',
              '#e9d5ff',
              '#fce7f3'
            ]);
            if (settingsRef.current?.soundEnabled) playSweepPop();

            bunnyTimerRef.current = window.setTimeout(() => {
              if (dustBunnyRef.current) {
                const popped = { ...dustBunnyRef.current, popping: true };
                dustBunnyRef.current = popped;
                setDustBunny(popped);
                spawnBurst(popped.x + 20, popped.y + 20, 14, 'sparkle', [
                  '#fbbf24',
                  '#f472b6',
                  '#34d399',
                  '#c084fc'
                ]);
              }
              bunnyTimerRef.current = window.setTimeout(() => {
                clearDustBunny();
                if (!isSweepingRef.current) {
                  setCharState('celebrate');
                  showBubble('Got it! Spotless~ ✨', 2000);
                  idleTimerRef.current = window.setTimeout(() => {
                    if (isSweepingRef.current || dragRef.current.dragging) return;
                    // Stroll gently back to home spot
                    const home = homePosRef.current;
                    if (Math.hypot(home.x - posRef.current.x, home.y - posRef.current.y) > 20) {
                      setCharState('walk');
                      targetRef.current = {
                        x: home.x,
                        y: home.y,
                        speedScale: 0.48,
                        onArrive: () => {
                          if (!isSweepingRef.current) setCharState('idle');
                        }
                      };
                    } else {
                      setCharState('idle');
                    }
                  }, 1400);
                }
              }, 240);
            }, 680);
          }
        };
      }, 620);
    },
    [clearDustBunny, clearIdleTimers, showBubble, spawnBurst]
  );

  // Set transparent overlay body class and load initial state
  useEffect(() => {
    document.body.classList.add('overlay-mode');
    window.sweepie.setOverlayIgnoreMouse(true);

    void Promise.all([
      window.sweepie.getSettings(),
      window.sweepie.listCustomCharacters(),
      window.sweepie.getSandboxIcons()
    ]).then(([s, custom, icons]) => {
      setSettings(s);
      setCharacterId(s.activeCharacterId);
      setCustomChars(custom);
      setSandboxIcons(icons);
      if (s.quietMode) {
        setCharState('sleep');
      }
    });

    const hideWelcome = window.setTimeout(() => setSpeech(null), 2400);
    return () => {
      document.body.classList.remove('overlay-mode');
      window.clearTimeout(hideWelcome);
      if (hoverShowTimerRef.current) window.clearTimeout(hoverShowTimerRef.current);
      if (hoverHideTimerRef.current) window.clearTimeout(hoverHideTimerRef.current);
      if (promptExpireTimerRef.current) window.clearTimeout(promptExpireTimerRef.current);
      clearIdleTimers();
    };
  }, [clearIdleTimers]);

  // Auto-dismiss unanswered inline prompts gently after 22s so no UI lingers forgotten on screen
  useEffect(() => {
    if (promptExpireTimerRef.current) {
      window.clearTimeout(promptExpireTimerRef.current);
      promptExpireTimerRef.current = null;
    }
    if (!quickScanPlan && !showArrangePrompt) return;
    promptExpireTimerRef.current = window.setTimeout(() => {
      if (hoveredRef.current) return;
      setQuickScanPlan(null);
      setShowArrangePrompt(false);
    }, 22_000);
    return () => {
      if (promptExpireTimerRef.current) {
        window.clearTimeout(promptExpireTimerRef.current);
      }
    };
  }, [quickScanPlan, showArrangePrompt]);

  // Listen to IPC commands from Main Process
  useEffect(() => {
    const unsub = window.sweepie.onOverlayCommand((cmd: OverlayCommand) => {
      if (cmd.type === 'set-settings' && cmd.settings) {
        setSettings(cmd.settings);
        if (cmd.settings.quietMode && !isSweepingRef.current) {
          clearIdleTimers();
          clearDustBunny();
          targetRef.current = null;
          setCharState('sleep');
          showBubble('Quiet nap mode~ zZz', 2200);
        } else if (!cmd.settings.quietMode && charStateRef.current === 'sleep') {
          lastActiveAtRef.current = performance.now();
          setCharState('idle');
          showBubble(pickSpeechLine(manifestRef.current, 'idle'), 2200);
        }
      }
      if (cmd.type === 'set-character' && cmd.characterId) {
        setCharacterId(cmd.characterId);
        void window.sweepie.listCustomCharacters().then(setCustomChars);
        lastActiveAtRef.current = performance.now();
        spawnBurst(posRef.current.x + 56, posRef.current.y + 56, 10, 'sparkle', [
          '#f472b6',
          '#fbbf24',
          '#6ee7b7',
          '#c084fc'
        ]);
      }
      if (cmd.type === 'set-sandbox-icons') {
        setSandboxIcons(cmd.sandboxIcons ?? []);
      }
      if (cmd.type === 'summon') {
        clearIdleTimers();
        clearDustBunny();
        lastActiveAtRef.current = performance.now();
        nextPatrolAtRef.current = performance.now() + 14_000;
        const destX = Math.max(80, Math.min(window.innerWidth - 220, window.innerWidth * 0.45));
        const destY = Math.max(80, Math.min(window.innerHeight - 200, window.innerHeight * 0.52));
        homePosRef.current = { x: destX, y: destY };
        setCharState('walk');
        showBubble(pickSpeechLine(manifestRef.current, 'walk'), 2400);
        if (settingsRef.current?.soundEnabled) playBoop();
        targetRef.current = {
          x: destX,
          y: destY,
          onArrive: () => {
            setCharState('idle');
            showBubble(pickSpeechLine(manifestRef.current, 'idle'), 3000);
            spawnBurst(destX + 58, destY + 58, 8, 'sparkle', ['#fbbf24', '#f472b6', '#6ee7b7']);
          }
        };
      }
      if (cmd.type === 'spawn-dust-bunny') {
        triggerDustBunnyHunt(true);
      }
      if (cmd.type === 'clutter-spotted' && cmd.spottedFile) {
        if (isSweepingRef.current || dragRef.current.dragging) return;
        clearIdleTimers();
        clearDustBunny();
        lastActiveAtRef.current = performance.now();
        nextPatrolAtRef.current = performance.now() + 16_000;

        const { fileName, iconPos } = cmd.spottedFile;
        const destX = iconPos
          ? Math.max(20, Math.min(window.innerWidth - 150, iconPos.x + 22))
          : Math.max(100, Math.min(window.innerWidth - 240, posRef.current.x));
        const destY = iconPos
          ? Math.max(30, Math.min(window.innerHeight - 150, iconPos.y - 10))
          : Math.max(120, window.innerHeight - 180);

        setCharState('walk');
        showBubble(`Ooh, new "${fileName}"!`, 2600);
        if (settingsRef.current?.soundEnabled) playBoop();
        targetRef.current = {
          x: destX,
          y: destY,
          onArrive: () => {
            setCharState('inspect');
            showBubble(`New file "${fileName}" — want me to tidy it? ✨`, 5200);
            spawnBurst(destX + 56, destY + 46, 8, 'sparkle', ['#fbbf24', '#f472b6', '#38bdf8']);
            pinDockBriefly(6000);
            idleTimerRef.current = window.setTimeout(() => {
              if (!isSweepingRef.current) setCharState('idle');
            }, 2600);
          }
        };
      }
      if (cmd.type === 'start-sweep-step' && cmd.action) {
        const action: SweepAction = cmd.action;
        isSweepingRef.current = true;
        setBusyMode('sweeping');
        setQuickScanPlan(null);
        setShowArrangePrompt(false);
        clearIdleTimers();
        clearDustBunny();
        lastActiveAtRef.current = performance.now();

        const fallbackX =
          140 + (((cmd.stepIndex ?? 0) * 173) % Math.max(240, window.innerWidth - 360));
        const fallbackY =
          120 + (((cmd.stepIndex ?? 0) * 131) % Math.max(200, window.innerHeight - 300));
        // Position companion right over/beside the actual desktop icon center
        const rawX = action.iconPos ? action.iconPos.x - 10 : fallbackX;
        const rawY = action.iconPos ? action.iconPos.y - 18 : fallbackY;
        const clampedX = Math.max(4, Math.min(window.innerWidth - 130, rawX));
        const clampedY = Math.max(4, Math.min(window.innerHeight - 130, rawY));

        setActiveTargetPath(action.sourcePath);
        setCharState('walk');

        const line =
          action.kind === 'duplicate'
            ? `Ooh, duplicate "${action.fileName}"!`
            : action.kind === 'sort'
              ? `Filing into ${action.category ?? 'folder'} ✨`
              : `Tidying ${action.fileName}~`;
        showBubble(line, 4000);

        targetRef.current = {
          x: clampedX,
          y: clampedY,
          actionId: action.id,
          onArrive: () => {
            setCharState('sweep');
            spawnBurst(clampedX + 58, clampedY + 86, 10, 'dust', [
              '#fde68a',
              '#fbcfe8',
              '#e9d5ff',
              '#ffffff'
            ]);
            spawnBurst(clampedX + 58, clampedY + 54, 7, 'sparkle', [
              '#fbbf24',
              '#34d399',
              '#f472b6'
            ]);
            if (settingsRef.current?.soundEnabled) playSweepPop();
            window.sweepie.notifyArrivedAtIcon(action.id);
          }
        };
      }
      if (cmd.type === 'action-completed' && cmd.action) {
        const cx = posRef.current.x + 58;
        const cy = posRef.current.y + 58;
        spawnBurst(cx, cy, 12, 'sparkle', ['#34d399', '#fbbf24', '#f472b6', '#c084fc']);
        setActiveTargetPath(null);
      }
      if (cmd.type === 'sweep-finished') {
        isSweepingRef.current = false;
        setBusyMode('none');
        targetRef.current = null;
        setActiveTargetPath(null);
        lastActiveAtRef.current = performance.now();
        nextPatrolAtRef.current = performance.now() + 14_000;
        nextBunnyAtRef.current = performance.now() + 30_000;

        setCharState('celebrate');
        showBubble(cmd.summaryText || pickSpeechLine(manifestRef.current, 'celebrate'), 4500);
        if (cmd.promptArrange) {
          setShowArrangePrompt(true);
        }
        if (settingsRef.current?.soundEnabled) playCelebrateChime();
        spawnBurst(posRef.current.x + 58, posRef.current.y + 42, 26, 'confetti', [
          '#f472b6',
          '#fbbf24',
          '#34d399',
          '#a78bfa',
          '#fb923c',
          '#38bdf8'
        ]);
        idleTimerRef.current = window.setTimeout(() => {
          if (!isSweepingRef.current) {
            setCharState(settingsRef.current?.quietMode ? 'sleep' : 'idle');
          }
        }, 3800);
      }
      if (cmd.type === 'dismiss-arrange-prompt') {
        setShowArrangePrompt(false);
        setArrangingIcons(false);
      }
      if (cmd.type === 'arrange-step' && cmd.arrangeStep) {
        const step = cmd.arrangeStep;
        isSweepingRef.current = true;
        setShowArrangePrompt(false);
        setArrangingIcons(true);
        clearIdleTimers();
        clearDustBunny();
        lastActiveAtRef.current = performance.now();

        const pickX = Math.max(16, Math.min(window.innerWidth - 140, step.fromPos.x - 16));
        const pickY = Math.max(24, Math.min(window.innerHeight - 140, step.fromPos.y - 14));
        const dropX = Math.max(16, Math.min(window.innerWidth - 140, step.toPos.x - 16));
        const dropY = Math.max(24, Math.min(window.innerHeight - 140, step.toPos.y - 14));

        setActiveTargetPath(step.filePath);
        setCarriedLabel(null);
        setCharState('walk');
        showBubble(`Moving "${step.fileName}"~ ✨`, 3600);

        // Leg 1: Walk briskly to icon's current spot and pick it up
        targetRef.current = {
          x: pickX,
          y: pickY,
          speedScale: 1.35,
          onArrive: () => {
            if (settingsRef.current?.soundEnabled) playBoop();
            spawnBurst(pickX + 56, pickY + 62, 6, 'sparkle', ['#fbbf24', '#f472b6', '#c084fc']);
            setCarriedLabel(step.fileName);

            // Leg 2: Carry icon briskly to its neat column slot and place it down
            targetRef.current = {
              x: dropX,
              y: dropY,
              speedScale: 1.35,
              onArrive: () => {
                setCarriedLabel(null);
                setActiveTargetPath(null);
                setCharState('sweep');
                spawnBurst(dropX + 58, dropY + 72, 10, 'sparkle', [
                  '#34d399',
                  '#fbbf24',
                  '#f472b6',
                  '#38bdf8'
                ]);
                if (settingsRef.current?.soundEnabled) playSweepPop();
                window.sweepie.notifyArrivedAtIcon(step.stepId);
              }
            };
          }
        };
      }
      if (cmd.type === 'arrange-completed') {
        isSweepingRef.current = false;
        setShowArrangePrompt(false);
        setArrangingIcons(false);
        setCarriedLabel(null);
        setActiveTargetPath(null);
        lastActiveAtRef.current = performance.now();
        setCharState('celebrate');
        showBubble(cmd.summaryText || 'All lined up nice & neat! ✨', 3800);
        if (settingsRef.current?.soundEnabled) playCelebrateChime();
        spawnBurst(posRef.current.x + 58, posRef.current.y + 44, 24, 'confetti', [
          '#34d399',
          '#fbbf24',
          '#f472b6',
          '#38bdf8',
          '#a78bfa'
        ]);
        idleTimerRef.current = window.setTimeout(() => {
          if (!isSweepingRef.current) {
            setCharState(settingsRef.current?.quietMode ? 'sleep' : 'idle');
          }
        }, 2600);
      }
      if (cmd.type === 'trigger-quick-sweep') {
        void handleQuickSweepClick();
      }
      if (cmd.type === 'undo-completed') {
        setBusyMode('none');
        setQuickScanPlan(null);
        setShowArrangePrompt(false);
        lastActiveAtRef.current = performance.now();
        setCharState('celebrate');
        showBubble(cmd.summaryText || 'Full Undo complete! ✨', 4200);
        if (settingsRef.current?.soundEnabled) playCelebrateChime();
        spawnBurst(posRef.current.x + 58, posRef.current.y + 44, 16, 'sparkle', [
          '#38bdf8',
          '#fbbf24',
          '#34d399',
          '#f472b6'
        ]);
        idleTimerRef.current = window.setTimeout(() => {
          if (!isSweepingRef.current) {
            setCharState(settingsRef.current?.quietMode ? 'sleep' : 'idle');
          }
        }, 2400);
      }
      if (cmd.type === 'reset-idle') {
        isSweepingRef.current = false;
        setBusyMode('none');
        setQuickScanPlan(null);
        targetRef.current = null;
        setActiveTargetPath(null);
        lastActiveAtRef.current = performance.now();
        setCharState(settingsRef.current?.quietMode ? 'sleep' : 'idle');
        showBubble('Paused! Taking a breather~', 2200);
      }
    });

    return () => unsub();
  }, [clearDustBunny, clearIdleTimers, handleQuickSweepClick, pinDockBriefly, showBubble, spawnBurst, triggerDustBunnyHunt]);

  // Idle Director Heartbeat: Taskbar Stroll Patrol, Dust-Bunny Hunt, & Cozy Auto-Nap
  useEffect(() => {
    const heartbeat = window.setInterval(() => {
      const s = settingsRef.current;
      if (!s) return;
      if (
        isSweepingRef.current ||
        dragRef.current.dragging ||
        hoveredRef.current ||
        hasOpenPromptRef.current ||
        targetRef.current !== null ||
        dustBunnyRef.current !== null
      ) {
        return;
      }

      const now = performance.now();

      if (s.quietMode) {
        if (charStateRef.current !== 'sleep') {
          setCharState('sleep');
        }
        return;
      }

      // Cozy Auto-Nap after 45s of quiet
      if (s.autoNap && charStateRef.current !== 'sleep' && now - lastActiveAtRef.current >= 45_000) {
        setCharState('sleep');
        showBubble(pickSpeechLine(manifestRef.current, 'sleep'), 3200);
        return;
      }

      if (charStateRef.current === 'sleep') return;

      // Mini Dust-Bunny Hunt
      if (s.dustBunnyHunt && now >= nextBunnyAtRef.current) {
        triggerDustBunnyHunt(false);
        return;
      }

      // Short, cozy back-and-forth stroll anchored around homePosRef
      if (s.idlePatrol && charStateRef.current === 'idle' && now >= nextPatrolAtRef.current) {
        nextPatrolAtRef.current = now + 10_000 + Math.random() * 8_000;
        const home = homePosRef.current;
        const minX = 24;
        const maxX = Math.max(160, window.innerWidth - 150);

        let dir = patrolDirRef.current;
        const strollDist = 85 + Math.random() * 40;
        if (dir > 0 && home.x + strollDist > maxX) dir = -1;
        if (dir < 0 && home.x - strollDist < minX) dir = 1;
        patrolDirRef.current = (dir * -1) as 1 | -1;

        const outX = Math.max(minX, Math.min(maxX, home.x + dir * strollDist));
        const outY = home.y;

        setCharState('walk');
        targetRef.current = {
          x: outX,
          y: outY,
          speedScale: 0.38,
          isIdlePatrol: true,
          onArrive: () => {
            if (
              isSweepingRef.current ||
              dragRef.current.dragging ||
              hoveredRef.current ||
              hasOpenPromptRef.current
            ) {
              setCharState('idle');
              return;
            }
            setCharState(Math.random() < 0.45 ? 'inspect' : 'idle');
            // Pause briefly, then stroll right back to the original home spot
            idleTimerRef.current = window.setTimeout(() => {
              if (
                isSweepingRef.current ||
                dragRef.current.dragging ||
                hoveredRef.current ||
                hasOpenPromptRef.current ||
                targetRef.current !== null ||
                dustBunnyRef.current !== null
              ) {
                return;
              }
              setCharState('walk');
              targetRef.current = {
                x: homePosRef.current.x,
                y: homePosRef.current.y,
                speedScale: 0.38,
                isIdlePatrol: true,
                onArrive: () => {
                  if (!isSweepingRef.current) setCharState('idle');
                }
              };
            }, 1700);
          }
        };
      }
    }, 1200);

    return () => window.clearInterval(heartbeat);
  }, [showBubble, triggerDustBunnyHunt]);

  // Curious Cursor Peek (gently faces nearby mouse cursor when idle)
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const s = settingsRef.current;
      if (!s || !s.cursorPeek || s.quietMode) return;
      if (
        isSweepingRef.current ||
        dragRef.current.dragging ||
        targetRef.current !== null ||
        charStateRef.current !== 'idle'
      ) {
        return;
      }
      const cx = posRef.current.x + 58;
      const cy = posRef.current.y + 58;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.hypot(dx, dy) < 280 && Math.abs(dx) > 22) {
        setFacing(dx < 0 ? 'left' : 'right');
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, []);

  // 60fps animation, movement, dust bunny drift, & particle loop
  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();
    let dustCooldown = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      let posChanged = false;
      const target = targetRef.current;

      // Gentle drift for active dust bunny while waiting to be caught
      if (dustBunnyRef.current && !dustBunnyRef.current.popping) {
        const b = dustBunnyRef.current;
        const nx = Math.max(80, Math.min(window.innerWidth - 140, b.x + b.vx * dt));
        const nextVx = nx <= 80 || nx >= window.innerWidth - 140 ? -b.vx : b.vx;
        const updated = { ...b, x: nx, vx: nextVx };
        dustBunnyRef.current = updated;
        setDustBunny(updated);
      }

      if (target && !dragRef.current.dragging) {
        const dx = target.x - posRef.current.x;
        const dy = target.y - posRef.current.y;
        const dist = Math.hypot(dx, dy);

        if (Math.abs(dx) > 4) {
          setFacing(dx < 0 ? 'left' : 'right');
        }

        const baseSpeed = getSpeedPxPerSec(settingsRef.current?.animationSpeed ?? 'normal');
        const speed = baseSpeed * (target.speedScale ?? 1);
        const step = speed * dt;

        if (dist <= Math.max(12, step)) {
          posRef.current = { x: target.x, y: target.y };
          posChanged = true;
          const arriveCb = target.onArrive;
          targetRef.current = null;
          arriveCb?.();
        } else {
          posRef.current = {
            x: posRef.current.x + (dx / dist) * step,
            y: posRef.current.y + (dy / dist) * step
          };
          posChanged = true;

          dustCooldown -= dt;
          if (dustCooldown <= 0 && (target.speedScale ?? 1) >= 0.7) {
            dustCooldown = 0.14;
            spawnBurst(posRef.current.x + 56, posRef.current.y + 98, 2, 'dust', [
              '#ffffff',
              '#fce7f3',
              '#fef3c7'
            ]);
          }
        }
      }

      if (posChanged) {
        setRenderPos({ ...posRef.current });
      }

      // Advance particles
      if (particlesRef.current.length > 0) {
        const next: Particle[] = [];
        for (const p of particlesRef.current) {
          const life = p.life - dt;
          if (life <= 0) continue;
          const gravity = p.kind === 'confetti' ? 320 : p.kind === 'dust' ? -18 : 25;
          next.push({
            ...p,
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vy: p.vy + gravity * dt,
            rotation: p.rotation + (p.kind === 'confetti' ? 180 * dt : 35 * dt),
            life
          });
        }
        particlesRef.current = next;
        setParticles(next);
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [spawnBurst]);

  // Companion hover / drag / pet handlers
  const handleMouseEnter = () => {
    hoveredRef.current = true;
    setHovered(true);
    lastActiveAtRef.current = performance.now();
    window.sweepie.setOverlayIgnoreMouse(false);

    // Freeze any in-progress idle stroll immediately so the companion never walks away from your cursor!
    if (targetRef.current?.isIdlePatrol && !isSweepingRef.current) {
      targetRef.current = null;
      clearIdleTimers();
      setCharState('idle');
    }

    if (hoverHideTimerRef.current) {
      window.clearTimeout(hoverHideTimerRef.current);
      hoverHideTimerRef.current = null;
    }
    if (!hoverShowTimerRef.current) {
      hoverShowTimerRef.current = window.setTimeout(() => {
        hoverShowTimerRef.current = null;
        if (hoveredRef.current) setShowPillBar(true);
      }, 150);
    }
  };

  const handleMouseLeave = () => {
    if (dragRef.current.dragging) return;
    hoveredRef.current = false;
    setHovered(false);
    // Keep companion politely still for a few seconds after cursor leaves
    nextPatrolAtRef.current = Math.max(nextPatrolAtRef.current, performance.now() + 7500);

    if (hoverShowTimerRef.current) {
      window.clearTimeout(hoverShowTimerRef.current);
      hoverShowTimerRef.current = null;
    }
    if (hoverHideTimerRef.current) window.clearTimeout(hoverHideTimerRef.current);
    hoverHideTimerRef.current = window.setTimeout(() => {
      hoverHideTimerRef.current = null;
      if (!hoveredRef.current && !dragRef.current.dragging) {
        setShowPillBar(false);
        window.sweepie.setOverlayIgnoreMouse(true);
      }
    }, 220);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    lastActiveAtRef.current = performance.now();
    dragRef.current = {
      dragging: true,
      offsetX: e.clientX - posRef.current.x,
      offsetY: e.clientY - posRef.current.y,
      moved: false
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.dragging) return;
    const nx = Math.max(8, Math.min(window.innerWidth - 130, e.clientX - dragRef.current.offsetX));
    const ny = Math.max(8, Math.min(window.innerHeight - 130, e.clientY - dragRef.current.offsetY));
    if (Math.hypot(nx - posRef.current.x, ny - posRef.current.y) > 4) {
      dragRef.current.moved = true;
      if (charStateRef.current === 'sleep') setCharState('idle');
    }
    posRef.current = { x: nx, y: ny };
    setRenderPos({ x: nx, y: ny });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current.dragging) return;
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    const wasDrag = dragRef.current.moved;
    dragRef.current.dragging = false;
    lastActiveAtRef.current = performance.now();

    if (wasDrag) {
      // Wherever you drop your companion becomes its new cozy home spot!
      homePosRef.current = { ...posRef.current };
      targetRef.current = null;
      return;
    }

    if (!wasDrag) {
      if (charStateRef.current === 'sleep') {
        setCharState('idle');
      }

      const now = performance.now();
      const streak =
        now - petStreakRef.current.lastAt < 2200 ? petStreakRef.current.count + 1 : 1;
      petStreakRef.current = { count: streak, lastAt: now };

      if (streak >= 3 && !isSweepingRef.current) {
        // 3 quick pets -> happy celebration hop & confetti!
        petStreakRef.current.count = 0;
        clearIdleTimers();
        targetRef.current = null;
        setCharState('celebrate');
        if (settingsRef.current?.soundEnabled) playCelebrateChime();
        spawnBurst(posRef.current.x + 58, posRef.current.y + 42, 16, 'confetti', [
          '#f472b6',
          '#fbbf24',
          '#34d399',
          '#a78bfa',
          '#fb923c'
        ]);
        showBubble('Hehe, that tickles! 💕✨', 2600);
        idleTimerRef.current = window.setTimeout(() => {
          if (!isSweepingRef.current) setCharState('idle');
        }, 2000);
      } else {
        if (settingsRef.current?.soundEnabled) playBoop();
        spawnBurst(posRef.current.x + 58, posRef.current.y + 38, 6, 'heart', [
          '#fb7185',
          '#f472b6',
          '#fbbf24'
        ]);
        showBubble(pickSpeechLine(activeManifest, 'idle'), 2200);
      }
    }
  };

  // Edge-aware layout flags so bubbles & mini prompts never clip off-screen
  const nearTop = renderPos.y < 84;
  const nearBottom = renderPos.y > window.innerHeight - 175;
  const edgeAlignClass =
    renderPos.x < 105
      ? 'edge-left'
      : renderPos.x > window.innerWidth - 220
        ? 'edge-right'
        : '';

  return (
    <div className="overlay-root">
      {/* Sandbox Mock Desktop Icons (only shown in Sandbox Mode) */}
      {sandboxIcons.length > 0 && (
        <div className="sandbox-icons-layer" aria-label="Mock Sandbox Desktop Icons">
          <button
            type="button"
            className="sandbox-banner-pill"
            onMouseEnter={() => window.sweepie.setOverlayIgnoreMouse(false)}
            onMouseLeave={() => window.sweepie.setOverlayIgnoreMouse(true)}
            onClick={() => window.sweepie.openPanel()}
            title="Click to open Sweepie Dashboard"
          >
            ✨ Sweepie Sandbox Preview — Click to Open Panel
          </button>
          {sandboxIcons.map((icon) => {
            const isTarget =
              activeTargetPath !== null &&
              activeTargetPath.toLowerCase() === icon.filePath.toLowerCase();
            return (
              <div
                key={icon.filePath}
                className={`mock-desktop-icon ${isTarget ? 'mock-icon-active' : ''}`}
                style={{
                  transform: `translate3d(${icon.x}px, ${icon.y}px, 0)`
                }}
              >
                <div className="mock-icon-glyph">{getIconEmoji(icon.fileName)}</div>
                <div className="mock-icon-label">{icon.fileName}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drifting Mini Pixel Dust Bunny */}
      {dustBunny && <PixelDustBunny bunny={dustBunny} />}

      {/* Particle FX */}
      <ParticlesLayer particles={particles} />

      {/* Interactive Companion Entity */}
      <div
        className={`companion-anchor ${nearTop ? 'near-top' : ''} ${nearBottom ? 'near-bottom' : ''} ${edgeAlignClass}`}
        style={{
          transform: `translate3d(${Math.round(renderPos.x)}px, ${Math.round(renderPos.y)}px, 0)`
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {carriedLabel ? (
          <div className="carried-badge" style={{ borderColor: activeManifest.accentColor }}>
            {getIconEmoji(carriedLabel)} {carriedLabel}
          </div>
        ) : (
          speech && (
            <div
              className="speech-bubble"
              style={{ borderColor: activeManifest.accentColor }}
            >
              {speech}
            </div>
          )
        )}

        <div
          className="companion-hitbox"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={() => window.sweepie.openPanel()}
          onContextMenu={(e) => {
            e.preventDefault();
            window.sweepie.openPanel();
          }}
          title="Hover for actions • Click to pet • Double/Right-click for Dashboard • Drag to move"
        >
          <CharacterAvatar
            manifest={activeManifest}
            state={charState}
            facing={facing}
            size={118}
            isHovered={hovered}
          />
        </div>

        {/* Immersive UI Slot: completely hidden while working unless you hover directly */}
        <div className="companion-dock-slot">
          {busyMode === 'sweeping' ? (
            hovered && (
              <div className="companion-hover-dock">
                <button
                  type="button"
                  className="mini-dock-btn danger"
                  onClick={() => void window.sweepie.cancelSweep()}
                >
                  ⏹ Stop
                </button>
              </div>
            )
          ) : arrangingIcons ? null : quickScanPlan ? (
            <div className="arrange-prompt-card">
              <div className="arrange-prompt-text">
                Sweep {quickScanPlan.actions.filter((a) => a.selected).length} item(s)? ✨
              </div>
              <div className="arrange-prompt-actions">
                <button
                  type="button"
                  className="arrange-yes-btn"
                  onClick={() => {
                    const planToRun = quickScanPlan;
                    setQuickScanPlan(null);
                    setBusyMode('sweeping');
                    void window.sweepie.executeSweep(planToRun.actions);
                  }}
                >
                  ✨ Go!
                </button>
                <button
                  type="button"
                  className="arrange-no-btn"
                  onClick={() => {
                    setQuickScanPlan(null);
                    window.sweepie.openPanel();
                  }}
                >
                  Review
                </button>
                <button
                  type="button"
                  className="arrange-no-btn"
                  onClick={() => setQuickScanPlan(null)}
                  title="Cancel"
                >
                  ✕
                </button>
              </div>
            </div>
          ) : showArrangePrompt ? (
            <div className="arrange-prompt-card">
              <div className="arrange-prompt-text">Line up icons neatly? ✨</div>
              <div className="arrange-prompt-actions">
                <button
                  type="button"
                  className="arrange-yes-btn"
                  disabled={arrangingIcons}
                  onClick={() => {
                    setArrangingIcons(true);
                    setCharState('sweep');
                    if (settingsRef.current?.soundEnabled) playSweepPop();
                    void window.sweepie.arrangeDesktopIcons();
                  }}
                >
                  ✨ Yes
                </button>
                <button
                  type="button"
                  className="arrange-no-btn"
                  disabled={arrangingIcons}
                  onClick={() => {
                    setShowArrangePrompt(false);
                    window.sweepie.dismissArrangePrompt();
                  }}
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            showPillBar && (
              <div className="companion-pill-bar">
                <button
                  type="button"
                  className="pill-action primary"
                  disabled={busyMode !== 'none'}
                  onClick={() => void handleQuickSweepClick()}
                  title="Quick scan & sweep your desktop"
                >
                  🧹 {busyMode === 'scanning' ? '...' : 'Sweep'}
                </button>
                <button
                  type="button"
                  className="pill-action"
                  disabled={busyMode !== 'none'}
                  onClick={() => void handleQuickUndoClick()}
                  title="1-Click Full Undo last sweep"
                >
                  ↩️ {busyMode === 'undoing' ? '...' : 'Undo'}
                </button>
                <button
                  type="button"
                  className="pill-action"
                  disabled={busyMode !== 'none'}
                  onClick={() => void window.sweepie.cycleCharacter()}
                  title="Switch companion (Mochi / Neko / Dexter)"
                >
                  🐾
                </button>
                <button
                  type="button"
                  className="pill-action"
                  onClick={() => window.sweepie.openPanel()}
                  title="Open full Sweepie Dashboard & Settings"
                >
                  ⚙️
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

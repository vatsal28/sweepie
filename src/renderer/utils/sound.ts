/* Tiny zero-dependency cute Web Audio sound synthesizer */

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playBoop(): void {
  playTone(520, 740, 0.12, 'sine', 0.07);
}

export function playSweepPop(): void {
  playTone(360, 620, 0.14, 'triangle', 0.06, 0);
  playTone(760, 1040, 0.12, 'sine', 0.05, 0.07);
}

export function playCelebrateChime(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, n * 1.02, 0.22, 'sine', 0.065, idx * 0.085);
  });
}

export function playMagicCast(): void {
  // Shimmering wand swish-and-flick arpeggio (celesta-like sparkle)
  const notes = [659.25, 783.99, 987.77, 1318.51];
  notes.forEach((n, idx) => {
    playTone(n, n * 1.04, 0.16, 'sine', 0.055, idx * 0.045);
  });
}

export function playBroomWhoosh(): void {
  // Quick ascending airy whoosh + sparkle pop
  playTone(260, 540, 0.16, 'triangle', 0.05, 0);
  playTone(880, 1180, 0.12, 'sine', 0.045, 0.06);
}

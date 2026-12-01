import React from 'react';
import type { CharacterManifest, CharacterState } from '../../core/types';
import { MochiRig } from './mochi/MochiRig';
import { NekoRig } from './neko/NekoRig';
import { SpriteSheetRenderer } from './SpriteSheetRenderer';

import mochiIdle from '../assets/characters/mochi/idle.png';
import mochiWalk from '../assets/characters/mochi/walk.png';
import mochiInspect from '../assets/characters/mochi/inspect.png';
import mochiSweep from '../assets/characters/mochi/sweep.png';
import mochiCelebrate from '../assets/characters/mochi/celebrate.png';
import mochiSleep from '../assets/characters/mochi/sleep.png';

import nekoIdle from '../assets/characters/neko/idle.png';
import nekoWalk from '../assets/characters/neko/walk.png';
import nekoInspect from '../assets/characters/neko/inspect.png';
import nekoSweep from '../assets/characters/neko/sweep.png';
import nekoCelebrate from '../assets/characters/neko/celebrate.png';
import nekoSleep from '../assets/characters/neko/sleep.png';

import dexterIdle from '../assets/characters/dexter/idle.png';
import dexterWalk from '../assets/characters/dexter/walk.png';
import dexterInspect from '../assets/characters/dexter/inspect.png';
import dexterSweep from '../assets/characters/dexter/sweep.png';
import dexterCelebrate from '../assets/characters/dexter/celebrate.png';
import dexterSleep from '../assets/characters/dexter/sleep.png';

export const MOCHI_MANIFEST: CharacterManifest = {
  id: 'mochi',
  name: 'Mochi',
  tagline: 'Crisp 32-bit pixel kawaii Roomba with sparkle sweeper brushes',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 112,
  height: 112,
  accentColor: '#f472b6',
  speechLines: {
    idle: ['Ready to tidy~ ✨', 'Beep boop! Need a sweep?', 'Your desktop looks cozy!'],
    walk: ['Rolling right over! 💨', 'Zoom zoom~', 'On my way!'],
    inspect: ['Scanning clutter...', 'Ooh, what do we have here?'],
    sweep: ['Whirrr~ ✨', 'Bye-bye mess!', 'Tucking this away!'],
    celebrate: ['All spotless! ✨🎉', 'Mission tidy complete!'],
    sleep: ['Charging... zZz', 'Power nap mode~']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.2, url: mochiIdle },
    walk: { file: 'walk.png', frames: 4, fps: 9, url: mochiWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 4, url: mochiInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 10, url: mochiSweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 5, url: mochiCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.8, url: mochiSleep }
  }
};

export const NEKO_MANIFEST: CharacterManifest = {
  id: 'neko',
  name: 'Neko',
  tagline: 'Crisp 32-bit pixel tabby cat armed with a fluffy pastel feather duster',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#fb923c',
  speechLines: {
    idle: ['Nyaa~ ready to dust! 🐾', 'Purr... let us tidy up!', 'Click me for a sweep~'],
    walk: ['Pitter-patter! 🐾', 'Trotting over!', 'Here comes Neko!'],
    inspect: ['Sniff sniff... clutter?', 'Ooh, shiny file!'],
    sweep: ['Swish swish~ ✨', 'Dusting it clean!', 'Neat as a whisker!'],
    celebrate: ['Purr-fectly clean! 🐾✨', 'Nyaa! All done! 🎉'],
    sleep: ['Purrr... zZz', 'Catnap time~']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.5, url: nekoIdle },
    walk: { file: 'walk.png', frames: 4, fps: 9, url: nekoWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 4, url: nekoInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 8.5, url: nekoSweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 5, url: nekoCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.8, url: nekoSleep }
  }
};

export const DEXTER_MANIFEST: CharacterManifest = {
  id: 'dexter',
  name: 'Dexter',
  tagline: 'Methodical Miami forensic neat-freak who leaves zero trace of desktop clutter',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#556b2f',
  speechLines: {
    idle: [
      "Tonight's the night... to tidy.",
      'Everything in its place.',
      'My Dark Passenger hates clutter.'
    ],
    walk: [
      'Following the code...',
      'Approaching the clutter.',
      'Inspecting the scene...'
    ],
    inspect: [
      'Analyzing file metadata...',
      'Evidence of a messy desktop.',
      'Curious... another stray file.'
    ],
    sweep: [
      'Clean sweep. Zero trace. ✨',
      'Bagging & tagging this mess.',
      'Filing into evidence...'
    ],
    celebrate: [
      'Not a single trace left. ✨',
      'Case closed. Spotless desktop.',
      'The code is satisfied. ✨'
    ],
    sleep: ['Off duty... zZz', 'Waiting for tonight... zZz']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.0, url: dexterIdle },
    walk: { file: 'walk.png', frames: 4, fps: 8.5, url: dexterWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 3.5, url: dexterInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 8.5, url: dexterSweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 5, url: dexterCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.6, url: dexterSleep }
  }
};

export const MOCHI_VECTOR_MANIFEST: CharacterManifest = {
  id: 'mochi-vector',
  name: 'Mochi Classic',
  tagline: 'Smooth vector SVG pastel Roomba with spinning side-brushes',
  author: 'Sweepie Vector',
  kind: 'svg-rig',
  width: 116,
  height: 116,
  accentColor: '#f472b6',
  speechLines: MOCHI_MANIFEST.speechLines
};

export const NEKO_VECTOR_MANIFEST: CharacterManifest = {
  id: 'neko-vector',
  name: 'Neko Classic',
  tagline: 'Smooth vector SVG chibi cat with feather duster',
  author: 'Sweepie Vector',
  kind: 'svg-rig',
  width: 120,
  height: 120,
  accentColor: '#fb923c',
  speechLines: NEKO_MANIFEST.speechLines
};

export const BUILTIN_CHARACTERS: CharacterManifest[] = [
  MOCHI_MANIFEST,
  NEKO_MANIFEST,
  DEXTER_MANIFEST,
  MOCHI_VECTOR_MANIFEST,
  NEKO_VECTOR_MANIFEST
];

export function pickSpeechLine(
  manifest: CharacterManifest,
  state: CharacterState
): string {
  const pool = manifest.speechLines?.[state];
  if (!pool || pool.length === 0) return 'Tidying up~ ✨';
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface CharacterAvatarProps {
  manifest: CharacterManifest;
  state: CharacterState;
  facing?: 'left' | 'right';
  size?: number;
  isHovered?: boolean;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  manifest,
  state,
  facing = 'right',
  size,
  isHovered = false
}) => {
  if (manifest.kind === 'spritesheet') {
    return (
      <SpriteSheetRenderer
        manifest={manifest}
        state={state}
        facing={facing}
        size={size}
      />
    );
  }
  if (manifest.id === 'neko-vector' || manifest.id === 'neko') {
    return <NekoRig state={state} facing={facing} size={size} isHovered={isHovered} />;
  }
  return <MochiRig state={state} facing={facing} size={size} isHovered={isHovered} />;
};

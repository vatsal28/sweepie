import React from 'react';
import type { CharacterManifest, CharacterState } from '../../core/types';
import { MochiRig } from './mochi/MochiRig';
import { NekoRig } from './neko/NekoRig';
import { SpriteSheetRenderer } from './SpriteSheetRenderer';
import type { CharacterActivity } from './types';

import harryIdle from '../assets/characters/harry/idle.png';
import harryWalk from '../assets/characters/harry/walk.png';
import harryInspect from '../assets/characters/harry/inspect.png';
import harryBroom from '../assets/characters/harry/broom.png';
import harrySweep from '../assets/characters/harry/sweep.png';
import harryCast from '../assets/characters/harry/cast.png';
import harryCelebrate from '../assets/characters/harry/celebrate.png';
import harrySleep from '../assets/characters/harry/sleep.png';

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

import elliotIdle from '../assets/characters/elliot/idle.png';
import elliotWalk from '../assets/characters/elliot/walk.png';
import elliotInspect from '../assets/characters/elliot/inspect.png';
import elliotSweep from '../assets/characters/elliot/sweep.png';
import elliotCelebrate from '../assets/characters/elliot/celebrate.png';
import elliotSleep from '../assets/characters/elliot/sleep.png';

import byteIdle from '../assets/characters/byte/idle.png';
import byteWalk from '../assets/characters/byte/walk.png';
import byteInspect from '../assets/characters/byte/inspect.png';
import byteSweep from '../assets/characters/byte/sweep.png';
import byteCelebrate from '../assets/characters/byte/celebrate.png';
import byteSleep from '../assets/characters/byte/sleep.png';

import clippyIdle from '../assets/characters/clippy/idle.png';
import clippyWalk from '../assets/characters/clippy/walk.png';
import clippyInspect from '../assets/characters/clippy/inspect.png';
import clippySweep from '../assets/characters/clippy/sweep.png';
import clippyCelebrate from '../assets/characters/clippy/celebrate.png';
import clippySleep from '../assets/characters/clippy/sleep.png';

export const MOCHI_MANIFEST: CharacterManifest = {
  id: 'mochi',
  name: 'Mochi',
  tagline: 'Kawaii pastel pixel companion always ready to roll and lend a hand',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 112,
  height: 112,
  accentColor: '#f472b6',
  speechLines: {
    idle: ['Beep boop! Hanging out~ ✨', 'What are we working on today?', 'Cozy vibes on your screen!'],
    walk: ['Rolling right over! 💨', 'Zoom zoom~', 'On my way!'],
    inspect: ['Ooh, what is this?', 'Taking a closer look...'],
    sweep: ['Whirrr~ ✨', 'Bye-bye mess!', 'Tucking this away!'],
    celebrate: ['Mission complete! ✨🎉', 'Yay!! High five! ✨'],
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
  tagline: 'Cozy 32-bit pixel tabby buddy who loves naps, pets, and helping out',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#fb923c',
  speechLines: {
    idle: ['Nyaa~ just vibing! 🐾', 'Purr... need a paw?', 'Pat me anytime~ ✨'],
    walk: ['Pitter-patter! 🐾', 'Trotting over!', 'Here comes Neko!'],
    inspect: ['Sniff sniff... what is that?', 'Ooh, shiny!'],
    sweep: ['Swish swish~ ✨', 'Dusting it clean!', 'Neat as a whisker!'],
    celebrate: ['Purr-fect!! 🐾✨', 'Nyaa! All done! 🎉'],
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
  tagline: 'Calm, methodical Miami forensic companion who appreciates precision',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#556b2f',
  speechLines: {
    idle: [
      "Tonight's the night...",
      'Everything in its place.',
      'Observing quietly.'
    ],
    walk: [
      'Following the code...',
      'On the move.',
      'Checking the perimeter...'
    ],
    inspect: [
      'Analyzing the evidence...',
      'Curious detail...',
      'Taking a closer look.'
    ],
    sweep: [
      'Clean sweep. Zero trace. ✨',
      'Bagging & tagging this mess.',
      'Filing into evidence...'
    ],
    celebrate: [
      'Not a single trace left. ✨',
      'Case closed.',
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

export const ELLIOT_MANIFEST: CharacterManifest = {
  id: 'elliot',
  name: 'Elliot',
  tagline: 'Hoodie-up hacker companion watching over your machine from the shadows',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#22c55e',
  speechLines: {
    idle: [
      'Hello, friend.',
      'Watching the system logs.',
      'Control is an illusion...'
    ],
    walk: [
      'Walking through ~/Desktop...',
      'Checking the nodes...',
      'Moving quietly.'
    ],
    inspect: [
      'Inspecting the hash...',
      'Analyzing metadata...',
      'Interesting...'
    ],
    sweep: [
      'Executing tidy.sh... ✨',
      'Routing clutter to /dev/recycle_bin.',
      'Patching the desktop...'
    ],
    celebrate: [
      'System patched. ✨',
      'Clean state restored.',
      'Nicely done, friend.'
    ],
    sleep: ['Kernel standby... zZz', 'Offline... zZz']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.0, url: elliotIdle },
    walk: { file: 'walk.png', frames: 4, fps: 8.0, url: elliotWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 3.5, url: elliotInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 8.5, url: elliotSweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 4.5, url: elliotCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.6, url: elliotSleep }
  }
};

export const BYTE_MANIFEST: CharacterManifest = {
  id: 'byte',
  name: 'Byte',
  tagline: 'Playful Astro-Bot & WALL-E style hover droid with expressive cyan LED eyes',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#38bdf8',
  speechLines: {
    idle: [
      'Beep-boop! Standing by~ 🤖✨',
      'Ready for your next quest!',
      'Sensors detect good vibes!'
    ],
    walk: [
      'Thrusters engaged! 🤖💨',
      'Hovering right over~',
      'Exploring sector!'
    ],
    inspect: [
      'Scanning object... *beep*',
      'Curious discovery!'
    ],
    sweep: [
      'Compacting clutter! ✨',
      'Energy sweep engaged! 🤖',
      'Filing neatly~ *boop*'
    ],
    celebrate: [
      '100% Optimal!! 🤖✨',
      'Ta-da!! Directive complete! 🎉'
    ],
    sleep: ['Low battery... zZz', 'Standby mode~ zZz']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.2, url: byteIdle },
    walk: { file: 'walk.png', frames: 4, fps: 8.5, url: byteWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 4.0, url: byteInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 9.0, url: byteSweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 5.0, url: byteCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.6, url: byteSleep }
  }
};

export const CLIPPY_MANIFEST: CharacterManifest = {
  id: 'clippy',
  name: 'Clippy',
  tagline: 'Redeemed retro paperclip assistant—actually helpful this time!',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#eab308',
  speechLines: {
    idle: [
      "It looks like you're getting things done! ✨",
      'Need a hand with anything?',
      "I'm actually helpful now, promise!"
    ],
    walk: [
      'Hopping right over! 📎',
      'On my way!',
      'Boing boing~'
    ],
    inspect: [
      'Ooh, what do we have here?',
      'Taking a quick peek!'
    ],
    sweep: [
      'Dusting it spotless! ✨',
      'Swish swish~ Redemption arc!',
      'Filing neatly for you!'
    ],
    celebrate: [
      'Redemption complete! 📎✨',
      'Nailed it! 🎉'
    ],
    sleep: ['Screensaver mode... zZz', 'Paperclip nap... zZz']
  },
  sheets: {
    idle: { file: 'idle.png', frames: 4, fps: 3.2, url: clippyIdle },
    walk: { file: 'walk.png', frames: 4, fps: 8.5, url: clippyWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 3.5, url: clippyInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 9.0, url: clippySweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 4.5, url: clippyCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.6, url: clippySleep }
  }
};

export const HARRY_MANIFEST: CharacterManifest = {
  id: 'harry',
  name: 'Harry Potter',
  tagline:
    '32-bit Gryffindor wizard who flies his Nimbus 2000 to sweep clutter & casts wand spells to line up folders',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#b91c1c',
  speechLines: {
    idle: [
      'Lumos~ practicing charms! ✨',
      'Catching the Golden Snitch! ⚡',
      'Mischief managed~ 🪄',
      'Studying Hogwarts spells...'
    ],
    walk: [
      'Off across the desktop! ⚡',
      'Following the Marauder’s Map~',
      'On my way!'
    ],
    inspect: [
      'Revelio! Let’s see what’s here... 🪄',
      'Lumos Maxima! Scanning desktop ✨'
    ],
    sweep: [
      'Nimbus 2000, full speed! 🧹⚡',
      'Scourgify! Sweeping it spotless ✨',
      'Swooping in to sort! ⚡'
    ],
    celebrate: [
      'Mischief managed! ⚡✨',
      '10 points to Gryffindor! 🦁🎉',
      'Spotless desktop! Expecto Tidy-num! ✨'
    ],
    sleep: [
      'Resting in Gryffindor Tower... zZz',
      'Nox... nap time~ zZz'
    ]
  },
  sheets: {
    idle: { file: 'idle.png', frames: 8, fps: 2.2, url: harryIdle },
    walk: { file: 'walk.png', frames: 4, fps: 8.5, url: harryWalk },
    inspect: { file: 'inspect.png', frames: 2, fps: 3.5, url: harryInspect },
    sweep: { file: 'sweep.png', frames: 4, fps: 9.0, url: harrySweep },
    celebrate: { file: 'celebrate.png', frames: 2, fps: 5.0, url: harryCelebrate },
    sleep: { file: 'sleep.png', frames: 2, fps: 1.6, url: harrySleep }
  },
  extraSheets: {
    broom: { file: 'broom.png', frames: 4, fps: 8.5, url: harryBroom },
    cast: { file: 'cast.png', frames: 4, fps: 7.5, url: harryCast }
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
  HARRY_MANIFEST,
  MOCHI_MANIFEST,
  NEKO_MANIFEST,
  DEXTER_MANIFEST,
  ELLIOT_MANIFEST,
  BYTE_MANIFEST,
  CLIPPY_MANIFEST,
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
  activity?: CharacterActivity;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  manifest,
  state,
  facing = 'right',
  size,
  isHovered = false,
  activity = 'normal'
}) => {
  if (manifest.kind === 'spritesheet') {
    return (
      <SpriteSheetRenderer
        manifest={manifest}
        state={state}
        facing={facing}
        size={size}
        activity={activity}
      />
    );
  }
  if (manifest.id === 'neko-vector' || manifest.id === 'neko') {
    return <NekoRig state={state} facing={facing} size={size} isHovered={isHovered} />;
  }
  return <MochiRig state={state} facing={facing} size={size} isHovered={isHovered} />;
};

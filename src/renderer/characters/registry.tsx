import React from 'react';
import type { CharacterManifest, CharacterState } from '../../core/types';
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
  tagline: 'A round little robot vacuum.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 112,
  height: 112,
  accentColor: '#f472b6',
  speechLines: {
    idle: ['Beep.', 'What are we working on?', 'Floor’s looking good.'],
    walk: ['Rolling over.', 'On my way.', 'Beep beep, coming through.'],
    inspect: ['What’s this?', 'Having a look.'],
    sweep: ['Whirr.', 'In it goes.', 'Got it.'],
    celebrate: ['All done. Beep.', 'That’s the lot.'],
    sleep: ['Charging.', 'Zzz.']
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
  tagline: 'A tabby with a feather duster.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#fb923c',
  speechLines: {
    idle: ['Mrrp.', 'Is that a warm laptop?', 'You may pet me.'],
    walk: ['Coming, coming.', 'Pad, pad, pad.', 'Excuse me.'],
    inspect: ['Sniff.', 'Can I sit on this?'],
    sweep: ['Swish.', 'Off the table it goes.', 'Dusted.'],
    celebrate: ['Done. Treats now.', 'I did that.'],
    sleep: ['Zzz.', 'Do not disturb the cat.']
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
  tagline: 'Quiet, tidy and very thorough.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#556b2f',
  speechLines: {
    idle: ['Tonight’s the night.', 'Everything in its place.', 'Just observing.'],
    walk: ['Following the code.', 'On the move.', 'Checking the scene.'],
    inspect: ['Let’s see the evidence.', 'Interesting pattern.', 'A closer look.'],
    sweep: ['Clean. No trace.', 'Bagged and tagged.', 'Filed as evidence.'],
    celebrate: ['Not a trace left.', 'Case closed.'],
    sleep: ['Off duty.', 'Waiting for tonight.']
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
  tagline: 'Hood up, watching the logs.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#22c55e',
  speechLines: {
    idle: ['Hello, friend.', 'Reading the logs.', 'Control is an illusion.'],
    walk: ['Moving quietly.', 'cd ~/Desktop', 'Don’t mind me.'],
    inspect: ['Who put this here?', 'Checking the metadata.'],
    sweep: ['Running tidy.sh', 'Patching the desktop.', 'Moved. No logs.'],
    celebrate: ['Exit code 0.', 'Patched.'],
    sleep: ['Going dark.', 'Offline.']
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
  tagline: 'A small robot that hovers.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#38bdf8',
  speechLines: {
    idle: ['Standing by.', 'Boop.', 'All systems normal.'],
    walk: ['Thrusters on.', 'Hovering over.', 'New heading set.'],
    inspect: ['Scanning.', 'Unknown object.'],
    sweep: ['Compacting.', 'Filed.', 'Cargo secured.'],
    celebrate: ['Directive complete.', 'Boop boop.'],
    sleep: ['Low power mode.', 'Zzz.']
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
  tagline: 'The paperclip, back for another try.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 116,
  height: 116,
  accentColor: '#eab308',
  speechLines: {
    idle: ['It looks like you’re working.', 'Need a hand?', 'I’ve changed, honestly.'],
    walk: ['Coming over.', 'Boing.', 'On my way.'],
    inspect: ['It looks like a file.', 'Would you like help with this?'],
    sweep: ['Clipped.', 'Filing that for you.', 'See? Useful.'],
    celebrate: ['It looks like we’re done.', 'Told you I could help.'],
    sleep: ['Screensaver on.', 'Zzz.']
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
  tagline: 'Sweeps by broom and lines up icons by wand.',
  author: 'Sweepie Pixel Pack',
  kind: 'spritesheet',
  pixelated: true,
  width: 118,
  height: 118,
  accentColor: '#b91c1c',
  speechLines: {
    idle: ['Lumos.', 'Seen a Snitch go past?', 'I should be revising.'],
    walk: ['Mounting up.', 'Checking the map.', 'On my way.'],
    inspect: ['Revelio.', 'What have we here?'],
    sweep: ['Scourgify!', 'Coming in to land.', 'Up!'],
    celebrate: ['Mischief managed.', 'Ten points to Gryffindor.'],
    sleep: ['Nox.', 'Back to the common room.']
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

export const BUILTIN_CHARACTERS: CharacterManifest[] = [
  HARRY_MANIFEST,
  MOCHI_MANIFEST,
  NEKO_MANIFEST,
  DEXTER_MANIFEST,
  ELLIOT_MANIFEST,
  BYTE_MANIFEST,
  CLIPPY_MANIFEST
];

export function pickSpeechLine(
  manifest: CharacterManifest,
  state: CharacterState
): string {
  const pool = manifest.speechLines?.[state];
  if (!pool || pool.length === 0) return 'Tidying up.';
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface CharacterAvatarProps {
  manifest: CharacterManifest;
  state: CharacterState;
  facing?: 'left' | 'right';
  size?: number;
  activity?: CharacterActivity;
  /** Set to false to hold the first frame. */
  playing?: boolean;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  manifest,
  state,
  facing = 'right',
  size,
  activity = 'normal',
  playing
}) => {
  return (
    <SpriteSheetRenderer
      manifest={manifest}
      state={state}
      facing={facing}
      size={size}
      activity={activity}
      playing={playing}
    />
  );
};

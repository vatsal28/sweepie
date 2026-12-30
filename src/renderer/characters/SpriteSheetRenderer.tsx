import React, { useEffect, useState } from 'react';
import type { CharacterManifest, CharacterState } from '../../core/types';
import { prefersReducedMotion } from '../systemLook';
import type { CharacterActivity } from './types';

interface SpriteSheetRendererProps {
  manifest: CharacterManifest;
  state: CharacterState;
  facing: 'left' | 'right';
  size?: number;
  activity?: CharacterActivity;
  playing?: boolean;
}

/**
 * Renders crisp pixel-art or illustrated horizontal PNG sprite-sheet packs
 * with subtle 60fps micro-motion and grounded drop shadow so sprites pop over any wallpaper.
 */
export const SpriteSheetRenderer: React.FC<SpriteSheetRendererProps> = ({
  manifest,
  state,
  facing,
  size,
  activity = 'normal',
  playing = true
}) => {
  const sheet =
    activity === 'cast'
      ? (manifest.extraSheets?.cast ?? manifest.sheets?.sweep ?? manifest.sheets?.idle)
      : activity === 'broom'
        ? state === 'sweep'
          ? (manifest.sheets?.sweep ?? manifest.extraSheets?.broom ?? manifest.sheets?.idle)
          : (manifest.extraSheets?.broom ?? manifest.sheets?.sweep ?? manifest.sheets?.idle)
        : (manifest.sheets?.[state] ?? manifest.sheets?.idle);
  const [frame, setFrame] = useState(0);

  const frames = Math.max(1, sheet?.frames ?? 1);
  const fps = Math.max(0.5, sheet?.fps ?? 6);
  const displayW = size ?? manifest.width ?? 116;
  const displayH = size ?? manifest.height ?? 116;

  useEffect(() => {
    setFrame(0);
    if (frames <= 1 || !playing || prefersReducedMotion()) return;
    const interval = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % frames);
    }, Math.round(1000 / fps));
    return () => window.clearInterval(interval);
  }, [frames, fps, state, activity, playing, manifest.id]);

  if (!sheet?.url) {
    return (
      <div
        className="custom-sprite-fallback"
        style={{ width: displayW, height: displayH }}
      >
        {manifest.name}
      </div>
    );
  }

  return (
    <div
      className={`sprite-wrapper sprite-state-${state} sprite-activity-${activity}`}
      style={{ width: displayW, height: displayH }}
      aria-label={manifest.name}
    >
      <div className="sprite-ground-shadow" />
      <div
        className="custom-sprite-box"
        style={{
          width: displayW,
          height: displayH,
          backgroundImage: `url("${sheet.url}")`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${displayW * frames}px ${displayH}px`,
          backgroundPosition: `-${frame * displayW}px 0px`,
          transform: facing === 'left' ? 'scaleX(-1)' : 'none',
          imageRendering: manifest.pixelated ? 'pixelated' : 'auto'
        }}
      />
    </div>
  );
};

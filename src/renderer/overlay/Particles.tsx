import React from 'react';

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dust' | 'sparkle' | 'heart' | 'confetti';
  rotation: number;
}

interface ParticlesProps {
  particles: Particle[];
}

export const ParticlesLayer: React.FC<ParticlesProps> = ({ particles }) => {
  return (
    <div className="particles-layer" aria-hidden="true">
      {particles.map((p) => {
        const progress = 1 - p.life / p.maxLife;
        const opacity = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
        const scale =
          p.kind === 'dust' ? 0.65 + progress * 0.85 : 1 - progress * 0.25;

        return (
          <span
            key={p.id}
            className={`particle particle-${p.kind}`}
            style={{
              transform: `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.rotation}deg) scale(${scale})`,
              opacity,
              color: p.color,
              fontSize: `${p.size}px`,
              width: p.kind === 'dust' || p.kind === 'confetti' ? `${p.size}px` : undefined,
              height: p.kind === 'dust' ? `${p.size}px` : p.kind === 'confetti' ? `${p.size * 0.55}px` : undefined,
              backgroundColor:
                p.kind === 'dust' || p.kind === 'confetti' ? p.color : undefined
            }}
          >
            {p.kind === 'sparkle' ? '✦' : p.kind === 'heart' ? '♥' : null}
          </span>
        );
      })}
    </div>
  );
};

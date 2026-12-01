import React from 'react';
import type { CharacterRigProps } from '../types';

/**
 * Mochi — Cute Kawaii Roomba SVG Rig.
 * Crisp at any Windows DPI with expressive face states, spinning brushes,
 * glowing pastel LED ring, and springy sprout antenna.
 */
export const MochiRig: React.FC<CharacterRigProps> = ({
  state,
  facing,
  size = 116,
  isHovered = false
}) => {
  const isMoving = state === 'walk';
  const isSweeping = state === 'sweep';
  const isCelebrating = state === 'celebrate';
  const isSleeping = state === 'sleep';
  const isInspecting = state === 'inspect';

  const ringColor = isSweeping
    ? '#34d399'
    : isCelebrating
      ? '#fbbf24'
      : isSleeping
        ? '#93c5fd'
        : isInspecting
          ? '#c084fc'
          : '#f472b6';

  const bodyClass = [
    'rig-root',
    `rig-state-${state}`,
    facing === 'left' ? 'rig-face-left' : 'rig-face-right',
    isHovered ? 'rig-hovered' : ''
  ].join(' ');

  return (
    <div className={bodyClass} style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 140 140"
        width={size}
        height={size}
        className="mochi-svg"
        aria-label="Mochi the Kawaii Roomba"
      >
        <defs>
          <radialGradient id="mochiShellGrad" cx="42%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#fff1f5" />
            <stop offset="100%" stopColor="#fbcfe8" />
          </radialGradient>
          <linearGradient id="mochiRimGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f9a8d4" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
          <filter id="mochiSoftShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#6b21a8" floodOpacity="0.16" />
          </filter>
        </defs>

        {/* Ground shadow */}
        <ellipse
          cx="70"
          cy="118"
          rx={isCelebrating ? 34 : 44}
          ry={isCelebrating ? 7 : 10}
          fill="#3b1d52"
          opacity={isCelebrating ? 0.14 : 0.22}
          className="rig-ground-shadow"
        />

        {/* Sweep suction vortex ring when sweeping */}
        {isSweeping && (
          <g className="mochi-vortex">
            <ellipse
              cx="70"
              cy="108"
              rx="54"
              ry="15"
              fill="none"
              stroke="#6ee7b7"
              strokeWidth="3"
              strokeDasharray="10 8"
              opacity="0.85"
            />
            <ellipse
              cx="70"
              cy="108"
              rx="38"
              ry="10"
              fill="none"
              stroke="#f9a8d4"
              strokeWidth="2.5"
              strokeDasharray="7 7"
              opacity="0.75"
            />
          </g>
        )}

        <g className="mochi-chassis" filter="url(#mochiSoftShadow)">
          {/* Spinning side sweeper brushes */}
          <g
            className={`mochi-brush ${isSweeping ? 'brush-fast' : isMoving ? 'brush-med' : 'brush-slow'}`}
            style={{ transformOrigin: '27px 96px' }}
          >
            <line x1="27" y1="96" x2="11" y2="90" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="27" y1="96" x2="17" y2="111" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="27" y1="96" x2="36" y2="110" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="27" cy="96" r="4" fill="#be185d" />
          </g>
          <g
            className={`mochi-brush ${isSweeping ? 'brush-fast' : isMoving ? 'brush-med' : 'brush-slow'}`}
            style={{ transformOrigin: '113px 96px' }}
          >
            <line x1="113" y1="96" x2="129" y2="90" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="113" y1="96" x2="123" y2="111" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="113" y1="96" x2="104" y2="110" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="113" cy="96" r="4" fill="#be185d" />
          </g>

          {/* Tiny springy sprout antenna on top */}
          <g className="mochi-antenna" style={{ transformOrigin: '70px 44px' }}>
            <path d="M70 46 Q68 30 74 22" fill="none" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="68" cy="22" rx="7" ry="4.5" transform="rotate(-24 68 22)" fill="#6ee7b7" stroke="#059669" strokeWidth="1.5" />
            <ellipse cx="78" cy="24" rx="6.5" ry="4" transform="rotate(24 78 24)" fill="#a7f3d0" stroke="#059669" strokeWidth="1.5" />
          </g>

          {/* Lower Roomba bumper skirt */}
          <path
            d="M22 86 C22 108, 118 108, 118 86 L118 76 C118 98, 22 98, 22 76 Z"
            fill="url(#mochiRimGrad)"
          />

          {/* Main dome body */}
          <ellipse
            cx="70"
            cy="74"
            rx="48"
            ry="32"
            fill="url(#mochiShellGrad)"
            stroke="#f472b6"
            strokeWidth="2.8"
          />

          {/* Glowing pastel LED status ring */}
          <ellipse
            cx="70"
            cy="68"
            rx="38"
            ry="22"
            fill="none"
            stroke={ringColor}
            strokeWidth="3.2"
            opacity="0.72"
            className="mochi-led-ring"
          />

          {/* Gloss highlight */}
          <ellipse
            cx="52"
            cy="55"
            rx="15"
            ry="6"
            transform="rotate(-14 52 55)"
            fill="#ffffff"
            opacity="0.85"
          />

          {/* Rosy cheeks */}
          <ellipse cx="44" cy="79" rx="7.5" ry="4.5" fill="#fda4af" opacity="0.75" />
          <ellipse cx="96" cy="79" rx="7.5" ry="4.5" fill="#fda4af" opacity="0.75" />

          {/* Expressive Kawaii Eyes */}
          {isSleeping ? (
            <g stroke="#4a2c5a" strokeWidth="3" strokeLinecap="round" fill="none">
              <path d="M47 72 Q53 77 59 72" />
              <path d="M81 72 Q87 77 93 72" />
            </g>
          ) : isCelebrating ? (
            <g stroke="#4a2c5a" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M46 73 Q53 64 60 73" />
              <path d="M80 73 Q87 64 94 73" />
            </g>
          ) : isSweeping ? (
            <g stroke="#4a2c5a" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M47 67 L57 72 L47 77" />
              <path d="M93 67 L83 72 L93 77" />
            </g>
          ) : (
            <g className="rig-eyes">
              <circle cx="53" cy="71" r="6" fill="#3f244f" />
              <circle cx="87" cy="71" r="6" fill="#3f244f" />
              <circle cx="51" cy="68.5" r="2.2" fill="#ffffff" />
              <circle cx="85" cy="68.5" r="2.2" fill="#ffffff" />
              <circle cx="55.5" cy="73.2" r="1.1" fill="#ffffff" />
              <circle cx="89.5" cy="73.2" r="1.1" fill="#ffffff" />
            </g>
          )}

          {/* Cute mouth */}
          {isSleeping ? (
            <circle cx="70" cy="79" r="2.5" fill="#f472b6" />
          ) : isInspecting ? (
            <circle cx="70" cy="79" r="3.4" fill="none" stroke="#4a2c5a" strokeWidth="2.4" />
          ) : isCelebrating ? (
            <path d="M62 77 Q70 88 78 77 Z" fill="#fb7185" stroke="#4a2c5a" strokeWidth="2" />
          ) : (
            <path
              d="M63 77 Q66.5 82 70 78 Q73.5 82 77 77"
              fill="none"
              stroke="#4a2c5a"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Cute top power button heart */}
          <circle cx="70" cy="52" r="4.5" fill={ringColor} opacity="0.9" />
          <circle cx="70" cy="52" r="1.8" fill="#ffffff" />
        </g>

        {/* Floating zZz when sleeping */}
        {isSleeping && (
          <g className="rig-zzz" fill="#6366f1" fontWeight="700" fontFamily="sans-serif">
            <text x="104" y="42" fontSize="13">z</text>
            <text x="114" y="30" fontSize="16">Z</text>
          </g>
        )}

        {/* Celebration stars */}
        {isCelebrating && (
          <g className="rig-stars" fill="#fbbf24">
            <text x="16" y="36" fontSize="16">✦</text>
            <text x="108" y="32" fontSize="18">✦</text>
            <text x="64" y="16" fontSize="14">✨</text>
          </g>
        )}
      </svg>
    </div>
  );
};

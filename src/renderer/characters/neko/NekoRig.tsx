import React from 'react';
import type { CharacterRigProps } from '../types';

/**
 * Neko — Cute Chibi Cat Sprite with a Fluffy Pastel Feather Duster.
 * Features twitching ears, wagging tail, bouncy paws, expressive eyes,
 * and an animated swishing feather duster while sweeping.
 */
export const NekoRig: React.FC<CharacterRigProps> = ({
  state,
  facing,
  size = 120,
  isHovered = false
}) => {
  const isSweeping = state === 'sweep';
  const isCelebrating = state === 'celebrate';
  const isSleeping = state === 'sleep';
  const isInspecting = state === 'inspect';

  const bodyClass = [
    'rig-root',
    `rig-state-${state}`,
    facing === 'left' ? 'rig-face-left' : 'rig-face-right',
    isHovered ? 'rig-hovered' : ''
  ].join(' ');

  return (
    <div className={bodyClass} style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 148 148"
        width={size}
        height={size}
        className="neko-svg"
        aria-label="Neko the Tidy Cat"
      >
        <defs>
          <radialGradient id="nekoFurGrad" cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#fffdf7" />
            <stop offset="68%" stopColor="#ffedd5" />
            <stop offset="100%" stopColor="#fed7aa" />
          </radialGradient>
          <filter id="nekoShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#7c2d12" floodOpacity="0.16" />
          </filter>
        </defs>

        {/* Ground shadow */}
        <ellipse
          cx="70"
          cy="128"
          rx={isCelebrating ? 28 : 38}
          ry={isCelebrating ? 6 : 9}
          fill="#431407"
          opacity={isCelebrating ? 0.14 : 0.2}
          className="rig-ground-shadow"
        />

        <g className="neko-body-group" filter="url(#nekoShadow)">
          {/* Wagging curved cat tail */}
          <path
            d="M35 104 C12 96, 10 68, 28 62 C36 59, 38 69, 30 74 C22 79, 25 91, 40 96"
            fill="#fdba74"
            stroke="#9a3412"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="neko-tail"
            style={{ transformOrigin: '38px 100px' }}
          />

          {/* Chibi cat body */}
          <ellipse
            cx="68"
            cy="99"
            rx="28"
            ry="24"
            fill="url(#nekoFurGrad)"
            stroke="#9a3412"
            strokeWidth="2.5"
          />

          {/* Soft cream belly patch */}
          <ellipse cx="70" cy="103" rx="16" ry="14" fill="#ffffff" opacity="0.85" />

          {/* Cute bouncy paws */}
          <ellipse
            cx="54"
            cy="120"
            rx="9"
            ry="6.5"
            fill="#fff7ed"
            stroke="#9a3412"
            strokeWidth="2.2"
            className="neko-paw-left"
          />
          <ellipse
            cx="82"
            cy="120"
            rx="9"
            ry="6.5"
            fill="#fff7ed"
            stroke="#9a3412"
            strokeWidth="2.2"
            className="neko-paw-right"
          />

          {/* Pastel ribbon collar & gold bell */}
          <path
            d="M46 84 Q68 93 90 84"
            fill="none"
            stroke="#fb7185"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx="68" cy="90" r="5" fill="#fbbf24" stroke="#92400e" strokeWidth="1.6" />
          <circle cx="68" cy="91" r="1.4" fill="#92400e" />

          {/* Cat head */}
          <g className="neko-head" style={{ transformOrigin: '68px 64px' }}>
            {/* Left Ear */}
            <g className="neko-ear-left" style={{ transformOrigin: '45px 42px' }}>
              <path
                d="M38 52 L34 22 L58 36 Z"
                fill="#fed7aa"
                stroke="#9a3412"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M40 46 L38 29 L52 38 Z" fill="#fda4af" />
            </g>

            {/* Right Ear */}
            <g className="neko-ear-right" style={{ transformOrigin: '91px 42px' }}>
              <path
                d="M98 52 L102 22 L78 36 Z"
                fill="#fed7aa"
                stroke="#9a3412"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M96 46 L98 29 L84 38 Z" fill="#fda4af" />
            </g>

            {/* Head oval */}
            <ellipse
              cx="68"
              cy="60"
              rx="34"
              ry="28"
              fill="url(#nekoFurGrad)"
              stroke="#9a3412"
              strokeWidth="2.5"
            />

            {/* Tabby forehead stripes */}
            <path d="M62 34 L63 42 M68 33 L68 43 M74 34 L73 42" stroke="#f97316" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />

            {/* Whiskers */}
            <g stroke="#9a3412" strokeWidth="1.6" strokeLinecap="round" opacity="0.65">
              <line x1="28" y1="60" x2="40" y2="62" />
              <line x1="27" y1="67" x2="39" y2="67" />
              <line x1="108" y1="60" x2="96" y2="62" />
              <line x1="109" y1="67" x2="97" y2="67" />
            </g>

            {/* Rosy cheeks */}
            <ellipse cx="46" cy="68" rx="6" ry="3.8" fill="#fda4af" opacity="0.75" />
            <ellipse cx="90" cy="68" rx="6" ry="3.8" fill="#fda4af" opacity="0.75" />

            {/* Eyes */}
            {isSleeping ? (
              <g stroke="#431407" strokeWidth="2.8" strokeLinecap="round" fill="none">
                <path d="M48 60 Q54 65 60 60" />
                <path d="M76 60 Q82 65 88 60" />
              </g>
            ) : isCelebrating ? (
              <g stroke="#431407" strokeWidth="3" strokeLinecap="round" fill="none">
                <path d="M48 61 Q54 53 60 61" />
                <path d="M76 61 Q82 53 88 61" />
              </g>
            ) : isSweeping ? (
              <g>
                <circle cx="54" cy="59" r="5.5" fill="#3b1d0e" />
                <circle cx="82" cy="59" r="5.5" fill="#3b1d0e" />
                <circle cx="52.5" cy="57" r="2" fill="#ffffff" />
                <circle cx="80.5" cy="57" r="2" fill="#ffffff" />
                {/* Cute determined eyebrows */}
                <line x1="47" y1="51" x2="58" y2="54" stroke="#9a3412" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="89" y1="51" x2="78" y2="54" stroke="#9a3412" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            ) : (
              <g className="rig-eyes">
                <circle cx="54" cy="59" r="5.8" fill="#3b1d0e" />
                <circle cx="82" cy="59" r="5.8" fill="#3b1d0e" />
                <circle cx="52" cy="56.5" r="2.2" fill="#ffffff" />
                <circle cx="80" cy="56.5" r="2.2" fill="#ffffff" />
                <circle cx="56" cy="61" r="1.1" fill="#ffffff" />
                <circle cx="84" cy="61" r="1.1" fill="#ffffff" />
              </g>
            )}

            {/* Tiny pink triangle nose & :3 cat mouth */}
            <polygon points="68,65 65,62 71,62" fill="#fb7185" />
            {isInspecting ? (
              <circle cx="68" cy="71" r="2.8" fill="none" stroke="#431407" strokeWidth="2.1" />
            ) : (
              <path
                d="M61 69 Q64.5 73 68 69.5 Q71.5 73 75 69"
                fill="none"
                stroke="#431407"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* Fluffy Pastel Feather Duster held in paw */}
          <g
            className={`neko-duster ${isSweeping ? 'duster-swish' : isCelebrating ? 'duster-wave' : 'duster-rest'}`}
            style={{ transformOrigin: '92px 96px' }}
          >
            {/* Wooden handle */}
            <line x1="89" y1="100" x2="117" y2="70" stroke="#b45309" strokeWidth="4.2" strokeLinecap="round" />
            {/* Paw gripping handle */}
            <circle cx="92" cy="96" r="6.5" fill="#fff7ed" stroke="#9a3412" strokeWidth="2.1" />
            {/* Fluffy pastel feathers */}
            <ellipse cx="122" cy="63" rx="14" ry="10" transform="rotate(-32 122 63)" fill="#f9a8d4" stroke="#be185d" strokeWidth="1.6" />
            <ellipse cx="128" cy="58" rx="11" ry="8" transform="rotate(14 128 58)" fill="#c4b5fd" stroke="#6d28d9" strokeWidth="1.5" />
            <ellipse cx="116" cy="54" rx="10" ry="7" transform="rotate(-55 116 54)" fill="#6ee7b7" stroke="#047857" strokeWidth="1.5" />
            <ellipse cx="123" cy="60" rx="7" ry="5" fill="#fde68a" opacity="0.9" />
            {isSweeping && (
              <g fill="#fbbf24" className="duster-sparkles">
                <text x="128" y="44" fontSize="14">✦</text>
                <text x="108" y="42" fontSize="11">✦</text>
              </g>
            )}
          </g>
        </g>

        {/* Sleeping zZz */}
        {isSleeping && (
          <g className="rig-zzz" fill="#8b5cf6" fontWeight="700" fontFamily="sans-serif">
            <text x="104" y="34" fontSize="13">z</text>
            <text x="115" y="23" fontSize="16">Z</text>
          </g>
        )}

        {/* Celebration sparkles */}
        {isCelebrating && (
          <g className="rig-stars" fill="#fbbf24">
            <text x="14" y="34" fontSize="16">✦</text>
            <text x="116" y="28" fontSize="18">✦</text>
            <text x="64" y="16" fontSize="15">✨</text>
          </g>
        )}
      </svg>
    </div>
  );
};

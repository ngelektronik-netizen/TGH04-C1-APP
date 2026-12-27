import React, { useState } from 'react';
import { TGHilgenLogo } from './TGHilgenLogo';

interface CrestLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showSubtitle?: boolean;
  className?: string;
  onClick?: () => void;
  interactive?: boolean;
  variant?: 'official' | 'dynamic' | 'hybrid';
}

export const CrestLogo: React.FC<CrestLogoProps> = ({
  size = 'md',
  showSubtitle = false,
  className = '',
  onClick,
  interactive = false,
  variant = 'hybrid',
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const sizeStyles = {
    sm: {
      box: 'w-12 h-9',
      text: 'text-sm font-bold',
      subtext: 'text-[10px]',
    },
    md: {
      box: 'w-16 h-12',
      text: 'text-base font-bold',
      subtext: 'text-xs',
    },
    lg: {
      box: 'w-24 h-18',
      text: 'text-2xl font-black',
      subtext: 'text-sm',
    },
    xl: {
      box: 'w-36 h-26',
      text: 'text-3xl font-black',
      subtext: 'text-base',
    },
  }[size];

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative inline-flex items-center gap-3 select-none ${
        interactive ? 'cursor-pointer group' : ''
      } ${className}`}
      title="TG Hilgen 04 - Offizielles Vereinslogo"
    >
      {/* Logo Container */}
      <div
        className={`relative ${sizeStyles.box} shrink-0 transition-transform duration-300 ease-out ${
          interactive && isHovered ? 'scale-105' : ''
        }`}
      >
        {/* Dynamic Glow Effect */}
        <div
          className={`absolute -inset-1 rounded-2xl bg-gradient-to-r from-red-600 via-rose-500 to-red-700 opacity-30 blur-md transition-opacity duration-300 ${
            isHovered ? 'opacity-80 blur-lg' : 'opacity-25'
          }`}
          aria-hidden="true"
        />

        {/* Dynamic Shield or Clean Emblem */}
        {variant === 'dynamic' ? (
          /* Dynamic Shield with Soccer Ball and TGH Emblem */
          <div className="relative w-full h-full rounded-2xl overflow-hidden shadow-xl border border-red-500/40 bg-slate-900 flex items-center justify-center p-1">
            <svg
              viewBox="0 0 120 140"
              className="w-full h-full drop-shadow-md"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#DC2626" />
                  <stop offset="50%" stopColor="#B91C1C" />
                  <stop offset="100%" stopColor="#991B1B" />
                </linearGradient>
              </defs>

              {/* Shield Base */}
              <path
                d="M10 15 C10 15 60 5 110 15 C110 65 105 105 60 135 C15 105 10 65 10 15 Z"
                fill="url(#shieldGrad)"
                stroke="#F87171"
                strokeWidth="3"
              />

              {/* White Red vertical split */}
              <path d="M48 18 L48 126 C54 130 58 132 60 133 L60 18 Z" fill="#FFFFFF" opacity="0.9" />

              {/* Inlaid Official TGH Mark */}
              <g transform="translate(24, 28) scale(0.45)">
                <rect width="160" height="100" rx="14" fill="#E30613" stroke="#FFFFFF" strokeWidth="6" />
                <path
                  d="M 12 18 C 12 14 15 12 20 12 H 86 C 88 12 89 13 89 15 V 36 C 89 38 88 39 86 39 H 53 V 86 C 53 90 50 93 45 93 H 30 C 25 93 23 90 23 86 V 39 H 14 C 13 39 12 38 12 36 Z"
                  fill="#FFFFFF"
                />
                <path
                  d="M 53 38 C 53 38 57 24 74 24 C 84 24 88 30 88 38 V 44 C 88 46 87 47 85 47 H 72 C 70 47 69 46 69 44 V 40 C 69 36 67 34 62 34 C 57 34 54 37 54 44 V 68 C 54 75 57 78 63 78 C 68 78 70 75 70 70 V 61 H 60 C 58 61 57 60 57 58 V 50 C 57 48 58 47 60 47 H 84 C 86 47 87 48 87 50 V 73 C 87 84 79 92 65 92 C 51 92 42 83 42 69 V 47 Z"
                  fill="#FFFFFF"
                />
                <rect x="98" y="12" width="16" height="76" rx="8" fill="#FFFFFF" />
                <rect x="132" y="12" width="16" height="76" rx="8" fill="#FFFFFF" />
                <rect x="108" y="44" width="30" height="15" fill="#FFFFFF" />
              </g>

              {/* 1904 Year Banner */}
              <rect x="36" y="78" width="48" height="15" rx="3" fill="#0F172A" />
              <text x="60" y="89" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="bold">
                1904
              </text>

              {/* Soccer Ball at bottom */}
              <g transform="translate(60, 110)">
                <circle cx="0" cy="0" r="12" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                <polygon points="0,-5 5,-2 3,4 -3,4 -5,-2" fill="#0F172A" />
              </g>
            </svg>
          </div>
        ) : (
          /* Official TG Hilgen 04 Red/White Logo from image.png */
          <div className="relative w-full h-full rounded-xl overflow-hidden shadow-lg border border-red-500/30 bg-red-600 flex items-center justify-center p-0.5">
            <TGHilgenLogo size={size === 'xl' ? 'lg' : size === 'lg' ? 'md' : 'sm'} />
            {/* Dynamic Light Sweep on Hover */}
            <div
              className={`absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none -translate-x-full transition-transform duration-700 ease-in-out ${
                isHovered ? 'translate-x-full' : ''
              }`}
            />
          </div>
        )}
      </div>

      {/* Optional Typographic Title Lockup */}
      {showSubtitle && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span className={`${sizeStyles.text} tracking-tight text-white flex items-center gap-1`}>
              TG Hilgen 04
              <span className="text-red-500">·</span>
              <span className="text-xs uppercase font-extrabold tracking-wider bg-red-600/30 text-red-400 px-1.5 py-0.5 rounded border border-red-500/30">
                C1
              </span>
            </span>
          </div>
          <span className={`${sizeStyles.subtext} text-slate-400 font-medium tracking-normal`}>
            Turngemeinde Hilgen 1904 e.V.
          </span>
        </div>
      )}
    </div>
  );
};

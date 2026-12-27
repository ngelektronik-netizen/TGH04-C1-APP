import React, { useState, useEffect } from 'react';
import tghLogoAsset from '../assets/tgh-logo.png';

interface TGHilgenLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  withBorder?: boolean;
  variant?: 'badge' | 'full';
  customLogoUrl?: string;
  clubShortName?: string;
}

export const TGHilgenLogo: React.FC<TGHilgenLogoProps> = ({
  className = '',
  size = 'md',
  withBorder = false,
  variant = 'badge',
  customLogoUrl,
  clubShortName,
}) => {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [customLogoUrl]);

  // Proportions matching the authentic emblem (~1.3:1 ratio)
  const sizeMap = {
    xs: 'h-8 w-auto',
    sm: 'h-10 w-auto',
    md: 'h-14 w-auto sm:h-16',
    lg: 'h-20 w-auto sm:h-24',
    xl: 'h-28 w-auto sm:h-32',
  };

  const trimmedCustom = (customLogoUrl || '').trim();
  const imageSrc =
    trimmedCustom || (variant === 'full' ? '/tgh-full-logo.png' : tghLogoAsset || '/tgh-logo.png');
  const displayName = clubShortName?.trim() || 'TG Hilgen 04';

  if (imageError) {
    return (
      <div
        className={`inline-flex items-center justify-center bg-red-600 text-white font-black rounded-xl px-2.5 py-1 select-none shadow-sm ${className}`}
        title={displayName}
      >
        <span className="tracking-tight text-xs font-mono font-black">
          {displayName.slice(0, 8)}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      title={`${displayName} - Vereinslogo`}
    >
      <img
        src={imageSrc}
        alt={displayName}
        onError={() => setImageError(true)}
        className={`${sizeMap[size]} max-w-[128px] object-contain select-none transition-transform rounded-2xl ${
          withBorder ? 'shadow-md ring-1 ring-slate-900/10' : 'shadow-xs'
        }`}
        loading="eager"
      />
    </div>
  );
};

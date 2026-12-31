import React, { useState } from 'react';
import { getSafeMediaUrl } from '../utils/validation';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

const DOT_CLASSES = {
  xs: 'w-2 h-2 right-0 bottom-0',
  sm: 'w-2.5 h-2.5 right-0 bottom-0',
  md: 'w-3 h-3 right-0 bottom-0',
  lg: 'w-3.5 h-3.5 right-0.5 bottom-0.5',
  xl: 'w-4 h-4 right-1 bottom-1',
};

const PALETTES = [
  'from-blue-800 to-violet-700',
  'from-indigo-800 to-blue-600',
  'from-violet-800 to-indigo-600',
  'from-slate-800 to-blue-700',
  'from-blue-900 to-purple-700',
];

function getInitials(name: string): string {
  const parts = (name || 'SC').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function getPaletteIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash += name.charCodeAt(i);
  return Math.abs(hash) % PALETTES.length;
}

export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 'md', online = false, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const safeUrl = getSafeMediaUrl(src);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {safeUrl && !failed ? (
        <img
          src={safeUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} rounded-full bg-gradient-to-br ${PALETTES[getPaletteIndex(name)]} text-white font-display font-semibold flex items-center justify-center shrink-0 select-none`}
        >
          {getInitials(name)}
        </div>
      )}
      {online && (
        <span
          aria-label="En ligne"
          className={`absolute ${DOT_CLASSES[size]} rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900`}
        />
      )}
    </div>
  );
};

import React, { useId } from 'react';

interface SowChatLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export const SowChatLogo: React.FC<SowChatLogoProps> = ({
  size = 36,
  showWordmark = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `sowchat-grad-${uid}`;
  const arcId = `sowchat-arc-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="52%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id={arcId} x1="12" y1="14" x2="36" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#E0E7FF" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${gradId})`} />
        <path
          d="M24 11C16.268 11 10 16.596 10 23.5C10 26.86 11.49 29.91 13.91 32.15L12.6 36.8C12.42 37.45 13.06 38.01 13.68 37.75L18.92 35.53C20.52 35.84 22.23 36 24 36C31.732 36 38 30.404 38 23.5C38 16.596 31.732 11 24 11Z"
          fill={`url(#${arcId})`}
        />
        <ellipse
          cx="24"
          cy="23.5"
          rx="5.2"
          ry="8.2"
          stroke="#1E3A8A"
          strokeWidth="1.9"
          strokeOpacity="0.88"
        />
        <line x1="15.8" y1="23.5" x2="32.2" y2="23.5" stroke="#6D28D9" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="24" cy="23.5" r="8.2" stroke="#1E3A8A" strokeWidth="1.9" strokeOpacity="0.88" />
      </svg>
      {showWordmark && (
        <span className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-xl leading-none whitespace-nowrap">
          Sow<span className="text-violet-700 dark:text-violet-400">Chat</span>
        </span>
      )}
    </span>
  );
};

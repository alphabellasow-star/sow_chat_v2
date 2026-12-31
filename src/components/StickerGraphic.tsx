import React from 'react';
import type { SowSticker } from '../data/emojisAndStickers';

interface StickerGraphicProps {
  sticker: SowSticker;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 64,
  md: 84,
  lg: 132,
};

export const StickerGraphic: React.FC<StickerGraphicProps> = ({
  sticker,
  size = 'lg',
  className = '',
}) => {
  const px = SIZE_MAP[size];
  const gradId = `stk-g-${sticker.id}-${size}`;

  const renderIllustration = () => {
    switch (sticker.motif) {
      case 'wave':
        return (
          <g transform="translate(60 54)">
            <circle r="24" fill="white" fillOpacity="0.18" />
            <path
              d="M-12 6 C-14 -4 -8 -16 -3 -16 C1 -16 0 -4 0 -4 C0 -18 6 -22 10 -20 C14 -18 9 -2 9 -2 C12 -14 18 -14 20 -10 C22 -6 14 10 10 16 C4 24 -9 22 -12 6 Z"
              fill={sticker.accentColor}
            />
            <path d="M-22 -10 Q-26 -18 -20 -24" stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M22 -16 Q28 -10 25 -2" stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" />
          </g>
        );
      case 'heart':
      case 'love':
        return (
          <g transform="translate(60 55)">
            <path
              d="M0 22 C-24 8 -30 -12 -16 -22 C-7 -28 0 -20 0 -14 C0 -20 7 -28 16 -22 C30 -12 24 8 0 22 Z"
              fill={sticker.motif === 'love' ? '#FB7185' : sticker.accentColor}
              stroke="white"
              strokeWidth="2.5"
            />
            <circle cx="-16" cy="-22" r="3" fill="white" />
            <circle cx="20" cy="-16" r="2.5" fill="white" />
          </g>
        );
      case 'thumb':
        return (
          <g transform="translate(60 55)">
            <circle r="24" fill="white" fillOpacity="0.18" />
            <path
              d="M-14 -2 H-6 V18 H-14 Z M-3 -2 L4 -18 C7 -21 12 -18 10 -12 L8 -4 H18 C22 -4 23 1 21 5 L18 15 C17 17 14 18 11 18 H-3 Z"
              fill={sticker.accentColor}
              stroke="white"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>
        );
      case 'clap':
        return (
          <g transform="translate(60 54)">
            <path d="M-18 12 L-8 -12 C-5 -16 0 -14 -2 -7 L-6 6 L6 -14 C9 -18 15 -14 11 -6 L4 14 C-2 22 -14 20 -18 12 Z" fill={sticker.accentColor} stroke="white" strokeWidth="2" />
            <path d="M-24 -16 L-18 -22 M20 -18 L24 -10 M0 -25 V-31" stroke="white" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'sun':
        return (
          <g transform="translate(60 52)">
            <circle r="15" fill={sticker.accentColor} stroke="white" strokeWidth="2.5" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="0"
                y1="-20"
                x2="0"
                y2="-27"
                stroke="white"
                strokeWidth="3.2"
                strokeLinecap="round"
                transform={`rotate(${deg})`}
              />
            ))}
          </g>
        );
      case 'moon':
        return (
          <g transform="translate(60 52)">
            <path
              d="M8 -22 A22 22 0 1 0 22 14 A17 17 0 1 1 8 -22 Z"
              fill={sticker.accentColor}
              stroke="white"
              strokeWidth="2"
            />
            <polygon points="18,-18 20,-13 25,-13 21,-10 22,-5 18,-8 14,-5 15,-10 11,-13 16,-13" fill="white" />
          </g>
        );
      case 'star':
        return (
          <g transform="translate(60 54)">
            <polygon
              points="0,-26 7,-9 26,-8 11,4 16,22 0,12 -16,22 -11,4 -26,-8 -7,-9"
              fill={sticker.accentColor}
              stroke="white"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </g>
        );
      case 'muscle':
        return (
          <g transform="translate(60 55)">
            <circle r="24" fill="white" fillOpacity="0.16" />
            <path
              d="M-16 14 C-20 4 -12 -14 -2 -16 C4 -17 8 -12 6 -6 C12 -8 20 -2 18 8 C16 16 6 20 -8 18 Z"
              fill={sticker.accentColor}
              stroke="white"
              strokeWidth="2.2"
            />
            <path d="M-24 -12 L-18 -18 M20 -16 L26 -10" stroke="white" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'laugh':
        return (
          <g transform="translate(60 52)">
            <circle r="22" fill={sticker.accentColor} stroke="white" strokeWidth="2.5" />
            <path d="M-11 -6 L-5 -2 L-11 2 M11 -6 L5 -2 L11 2" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <path d="M-11 5 H11 C11 14 6 18 0 18 C-6 18 -11 14 -11 5 Z" fill="#1E293B" />
            <path d="M-8 6 H8 V9 H-8 Z" fill="white" />
            <circle cx="-21" cy="3" r="4" fill="#38BDF8" />
            <circle cx="21" cy="3" r="4" fill="#38BDF8" />
          </g>
        );
      case 'wow':
        return (
          <g transform="translate(60 52)">
            <circle r="22" fill="#FEF08A" stroke="white" strokeWidth="2.5" />
            <circle cx="-7" cy="-5" r="3" fill="#1E293B" />
            <circle cx="7" cy="-5" r="3" fill="#1E293B" />
            <ellipse cx="0" cy="8" rx="5.5" ry="7.5" fill="#1E293B" />
            <path d="M-25 -20 L-18 -16 M25 -20 L18 -16" stroke={sticker.accentColor} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'fire':
        return (
          <g transform="translate(60 54)">
            <path
              d="M2 -25 C12 -14 22 -4 18 12 C15 21 7 25 0 25 C-11 25 -20 17 -19 5 C-18 -5 -10 -12 -6 -16 C-5 -10 -1 -8 1 -12 C2 -16 1 -21 2 -25 Z"
              fill="#FDE047"
              stroke="white"
              strokeWidth="2.2"
            />
            <path d="M0 0 C6 5 8 15 0 19 C-7 16 -6 6 0 0 Z" fill="#EA580C" />
          </g>
        );
      case 'kiss':
        return (
          <g transform="translate(60 54)">
            <path
              d="M-20 0 C-14 -12 -4 -12 0 -5 C4 -12 14 -12 20 0 C12 16 -12 16 -20 0 Z"
              fill="#FDA4AF"
              stroke="white"
              strokeWidth="2.5"
            />
            <path d="M-12 0 Q0 4 12 0" stroke="#9F1239" strokeWidth="2.5" fill="none" />
            <path d="M18 -18 C14 -23 20 -28 24 -22 C28 -28 34 -23 30 -18 C27 -14 24 -12 24 -12 C24 -12 21 -14 18 -18 Z" fill={sticker.accentColor} />
          </g>
        );
      case 'shh':
        return (
          <g transform="translate(60 52)">
            <circle r="21" fill="#FDE68A" stroke="white" strokeWidth="2.5" />
            <circle cx="-7" cy="-5" r="2.5" fill="#1E293B" />
            <circle cx="7" cy="-5" r="2.5" fill="#1E293B" />
            <circle cx="0" cy="4" r="3" fill="#1E293B" />
            <rect x="-3" y="4" width="6" height="19" rx="3" fill="#F59E0B" stroke="white" strokeWidth="1.5" />
          </g>
        );
      case 'think':
        return (
          <g transform="translate(60 52)">
            <circle r="21" fill={sticker.accentColor} stroke="white" strokeWidth="2.5" />
            <circle cx="-7" cy="-4" r="2.5" fill="#1E293B" />
            <circle cx="7" cy="-6" r="2.5" fill="#1E293B" />
            <path d="M-6 7 Q2 5 7 8" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <circle cx="22" cy="-18" r="4" fill="white" />
            <circle cx="15" cy="-12" r="2.5" fill="white" />
          </g>
        );
      case 'clock':
        return (
          <g transform="translate(60 52)">
            <circle r="22" fill="white" fillOpacity="0.95" stroke={sticker.accentColor} strokeWidth="3.5" />
            <path d="M0 -13 V0 L9 6" stroke={sticker.primaryColor} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle r="3" fill={sticker.primaryColor} />
          </g>
        );
      case 'party':
        return (
          <g transform="translate(60 54)">
            <polygon points="-18,18 -4,-16 16,4" fill={sticker.accentColor} stroke="white" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="12" cy="-18" r="4" fill="#34D399" />
            <circle cx="24" cy="-8" r="3.5" fill="#F472B6" />
            <circle cx="-12" cy="-18" r="3.5" fill="#67E8F9" />
            <path d="M4 -20 Q14 -24 22 -16" stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        );
      case 'rocket':
        return (
          <g transform="translate(60 52) rotate(-30)">
            <path d="M0 -24 C10 -12 10 8 6 16 H-6 C-10 8 -10 -12 0 -24 Z" fill="white" />
            <circle cx="0" cy="-4" r="5" fill={sticker.primaryColor} />
            <path d="M-7 8 L-15 18 H-6 Z M7 8 L15 18 H6 Z" fill={sticker.accentColor} />
            <path d="M-4 17 L0 28 L4 17 Z" fill="#F97316" />
          </g>
        );
      case 'cake':
        return (
          <g transform="translate(60 56)">
            <rect x="-20" y="-4" width="40" height="22" rx="6" fill={sticker.accentColor} stroke="white" strokeWidth="2" />
            <path d="M-20 4 Q-10 10 0 4 Q10 10 20 4" stroke={sticker.primaryColor} strokeWidth="3" fill="none" />
            <rect x="-3" y="-17" width="6" height="13" rx="2" fill="white" />
            <circle cx="0" cy="-21" r="4" fill="#F97316" />
          </g>
        );
      case 'trophy':
        return (
          <g transform="translate(60 53)">
            <path d="M-14 -18 H14 V-4 C14 6 8 12 0 12 C-8 12 -14 6 -14 -4 Z" fill={sticker.accentColor} stroke="white" strokeWidth="2" />
            <path d="M-14 -14 H-22 C-22 -4 -18 0 -13 0 M14 -14 H22 C22 -4 18 0 13 0" stroke="white" strokeWidth="2.5" fill="none" />
            <rect x="-4" y="12" width="8" height="8" fill="white" />
            <rect x="-12" y="19" width="24" height="5" rx="2.5" fill={sticker.accentColor} />
          </g>
        );
      case 'dove':
        return (
          <g transform="translate(60 53)">
            <path
              d="M-20 6 C-14 -6 -6 -8 0 -2 C2 -14 14 -20 22 -14 C14 -6 16 6 6 12 C-4 17 -14 14 -20 6 Z"
              fill="white"
            />
            <circle cx="14" cy="-12" r="1.8" fill={sticker.primaryColor} />
            <path d="M-16 12 L-24 18" stroke="#86EFAC" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'welcome':
      case 'meeting':
        return (
          <g transform="translate(60 54)">
            <circle cx="-10" cy="-8" r="8" fill={sticker.accentColor} />
            <circle cx="10" cy="-8" r="8" fill="white" />
            <path d="M-22 14 C-22 4 -14 0 -10 0 C-6 0 2 4 2 14 Z" fill={sticker.accentColor} />
            <path d="M-2 14 C-2 4 6 0 10 0 C14 0 22 4 22 14 Z" fill="white" />
          </g>
        );
      case 'coffee':
        return (
          <g transform="translate(60 55)">
            <path d="M-16 -6 H12 V10 C12 16 6 20 -2 20 C-10 20 -16 16 -16 10 Z" fill="white" />
            <path d="M12 -2 H18 C21 -2 21 8 18 8 H12" stroke="white" strokeWidth="3" fill="none" />
            <path d="M-8 -12 Q-10 -18 -5 -22 M2 -12 Q0 -18 5 -22" stroke={sticker.accentColor} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </g>
        );
    }
  };

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 120 120"
      role="img"
      aria-label={sticker.label}
      className={`select-none drop-shadow-md ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={sticker.primaryColor} />
          <stop offset="100%" stopColor={sticker.secondaryColor} />
        </linearGradient>
      </defs>
      {/* Sticker outer die-cut border */}
      <rect
        x="6"
        y="6"
        width="108"
        height="108"
        rx="30"
        fill="white"
        fillOpacity="0.96"
      />
      <rect
        x="10"
        y="10"
        width="100"
        height="100"
        rx="26"
        fill={`url(#${gradId})`}
      />
      {/* Subtle top gloss */}
      <path
        d="M22 14 H98 C102 14 106 18 106 24 C84 36 36 36 14 24 C14 18 18 14 22 14 Z"
        fill="white"
        fillOpacity="0.14"
      />
      {renderIllustration()}
      {/* Crisp bottom caption band */}
      <rect
        x="18"
        y="83"
        width="84"
        height="21"
        rx="10.5"
        fill="white"
      />
      <text
        x="60"
        y="97.5"
        textAnchor="middle"
        fill={sticker.primaryColor}
        fontSize={sticker.badgeText.length > 10 ? '9.5' : '11'}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
        letterSpacing="0.4"
      >
        {sticker.badgeText}
      </text>
    </svg>
  );
};

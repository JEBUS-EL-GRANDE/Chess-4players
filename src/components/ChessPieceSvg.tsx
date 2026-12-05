import React from 'react';
import type { PieceCode, PieceType, SeatColor } from '../lib/chess4p';
import { pieceColor, pieceType } from '../lib/chess4p';

interface Props {
  piece: PieceCode;
  eliminated?: boolean;
  className?: string;
}

const PALETTES: Record<SeatColor, { fill: string; shade: string; stroke: string }> = {
  red: { fill: '#D94343', shade: '#A62828', stroke: '#231414' },
  blue: { fill: '#4A8FE2', shade: '#2D67B2', stroke: '#131D2B' },
  yellow: { fill: '#C99E32', shade: '#987218', stroke: '#251E0D' },
  green: { fill: '#539E5B', shade: '#36743D', stroke: '#122215' },
};

const DEAD_PALETTE = {
  fill: '#6D7684',
  shade: '#505864',
  stroke: '#272C33',
};

function renderPiecePaths(type: PieceType, fill: string, shade: string, stroke: string) {
  switch (type) {
    case 'P':
      return (
        <g stroke={stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="13.5" r="5" fill={fill} />
          <path d="M16.5 23.5c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5c0 1.8-.9 3.4-2.2 4.3 2.7 2.2 4.2 5.4 4.2 9.2H14.5c0-3.8 1.5-7 4.2-9.2-1.3-.9-2.2-2.5-2.2-4.3z" fill={fill} />
          <rect x="12.5" y="36.5" width="20" height="4" rx="1.5" fill={shade} />
        </g>
      );
    case 'R':
      return (
        <g stroke={stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 10h4v3.5h4.5V10h4v3.5H29V10h4v7l-3 3v13l3 3.5v4H12v-4l3-3.5V20l-3-3z" fill={fill} />
          <path d="M15 20h15M15 33h15" stroke={stroke} strokeWidth="2" />
          <rect x="11" y="36.5" width="23" height="4" rx="1.5" fill={shade} />
        </g>
      );
    case 'N':
      return (
        <g stroke={stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 36.5c.8-6.5 3-10.2 5.5-13.2-2.5.4-5.2.8-7.8.2-1.2-.3-1.8-1.4-1.3-2.5 1.7-3.8 4.4-7.4 8-10l-.8-3.3 4.2 2c2-.4 4.2-.2 6.2.8 4.6 2.3 7.5 7.4 7.5 14 0 4.5-1.2 8.5-2.6 12H15z" fill={fill} />
          <circle cx="19.5" cy="15.5" r="1.3" fill={stroke} stroke="none" />
          <rect x="11.5" y="36.5" width="23" height="4" rx="1.5" fill={shade} />
        </g>
      );
    case 'B':
      return (
        <g stroke={stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.6" fill={fill} />
          <path d="M22.5 11.5c-5.2 3.2-7.8 8.3-6.4 14.3.7 2.8 2.2 5 3.4 6.7h6c1.2-1.7 2.7-3.9 3.4-6.7 1.4-6-1.2-11.1-6.4-14.3z" fill={fill} />
          <path d="M19.5 19l6 6M25.5 19l-6 6" stroke={stroke} strokeWidth="1.9" />
          <path d="M14.5 34.5c2.2-1.3 5-2 8-2s5.8.7 8 2l1.5 3.5H13l1.5-3.5z" fill={shade} />
        </g>
      );
    case 'Q':
      return (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="14" r="2.1" fill={fill} />
          <circle cx="15.5" cy="10.5" r="2.1" fill={fill} />
          <circle cx="22.5" cy="9" r="2.3" fill={fill} />
          <circle cx="29.5" cy="10.5" r="2.1" fill={fill} />
          <circle cx="35.5" cy="14" r="2.1" fill={fill} />
          <path d="M10.5 16.5l4 15.5h16l4-15.5-5.5 7-4-9.5-2.5 9-2.5-9-4 9.5z" fill={fill} />
          <path d="M13.5 32h18l1.2 4.5H12.3z" fill={shade} />
          <rect x="11.5" y="36.5" width="22" height="3.8" rx="1.5" fill={shade} />
        </g>
      );
    case 'K':
      return (
        <g stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 6.5v6.5M19.2 9.5h6.6" stroke={stroke} strokeWidth="2.6" />
          <path d="M22.5 14.5c-2.5-2-6.5-1.5-8.4 1.2-2.2 3.1-1.3 8.2 2.2 12.8h12.4c3.5-4.6 4.4-9.7 2.2-12.8-1.9-2.7-5.9-3.2-8.4-1.2z" fill={fill} />
          <path d="M22.5 14.5v14" stroke={stroke} strokeWidth="1.9" />
          <path d="M14.5 29.5c2.5-1.2 5.2-1.8 8-1.8s5.5.6 8 1.8l1.5 6.5H13l1.5-6.5z" fill={shade} />
          <rect x="12" y="36" width="21" height="4" rx="1.5" fill={shade} />
        </g>
      );
  }
}

export const ChessPieceSvg: React.FC<Props> = ({ piece, eliminated = false, className = 'w-full h-full' }) => {
  const color = pieceColor(piece);
  const type = pieceType(piece);
  const pal = eliminated ? DEAD_PALETTE : PALETTES[color];

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] ${eliminated ? 'opacity-65' : ''}`}
      aria-hidden="true"
    >
      {renderPiecePaths(type, pal.fill, pal.shade, pal.stroke)}
    </svg>
  );
};

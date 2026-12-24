import React from 'react';

interface BrandMarkProps {
  inverted?: boolean;
  compact?: boolean;
}

export function BrandMark({ inverted = false, compact = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="cq-emblem-grad" x1="0" y1="0" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor={inverted ? '#14B8A6' : '#0F355D'} />
            <stop offset="1" stopColor={inverted ? '#0D9488' : '#1E4E84'} />
          </linearGradient>
        </defs>
        <rect width="30" height="30" rx="9" fill="url(#cq-emblem-grad)" />
        <path
          d="M15 8.5V21.5M8.5 15H21.5"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <circle
          cx="21.5"
          cy="8.5"
          r="2.3"
          fill={inverted ? '#0F355D' : '#2DD4BF'}
        />
      </svg>
      {!compact && (
        <span
          className={`text-lg font-semibold tracking-tight ${
            inverted ? 'text-white' : 'text-[#0F355D]'
          }`}
        >
          CliniQueue
        </span>
      )}
    </span>
  );
}

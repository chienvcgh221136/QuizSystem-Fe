import React from 'react';

export interface RefreshCircleIconProps {
  size?: number;
  spinning?: boolean;
  className?: string;
}

export const RefreshCircleIcon: React.FC<RefreshCircleIconProps> = ({
  size = 18,
  spinning = false,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="11" fill="#059B4D" />
    <g
      className={spinning ? 'animate-spin' : undefined}
      style={spinning ? { transformOrigin: '12px 12px' } : undefined}
    >
      {/* Circular arc starting ~11 o'clock counterclockwise down and around to ~1:30 */}
      <path
        d="M9.4 7.3A5.3 5.3 0 1 0 17.3 12c0-1.6-.7-3.1-1.9-4.1l-1.4-1.1"
        stroke="#FFFFFF"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Top-right arrowhead matching reference */}
      <path
        d="M13.5 9.6V6.4h3.2"
        stroke="#FFFFFF"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  </svg>
);

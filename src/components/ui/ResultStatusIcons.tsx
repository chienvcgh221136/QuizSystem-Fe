import React from 'react';
import './ResultStatusIcons.css';

export interface ResultStatusIconProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

export const PassCircleIcon: React.FC<ResultStatusIconProps> = ({
  size = 22,
  className = '',
  animated = true,
}) => (
  <span
    className={`qc-status-icon qc-status-icon--pass ${animated ? 'is-animated' : ''} ${className}`}
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="qc-status-icon__svg"
    >
      <circle
        cx="16"
        cy="16"
        r="14.5"
        stroke="#00B300"
        strokeWidth="2"
        className="qc-status-icon__ring"
      />
      <circle
        cx="16"
        cy="16"
        r="15"
        fill="#00B300"
        className="qc-status-icon__circle"
      />
      <path
        d="M7.6 16.4L13.2 22L24.4 10.8"
        stroke="#FFFFFF"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="miter"
        pathLength={1}
        className="qc-status-icon__stroke qc-status-icon__check"
      />
    </svg>
  </span>
);

export const FailCircleIcon: React.FC<ResultStatusIconProps> = ({
  size = 22,
  className = '',
  animated = true,
}) => (
  <span
    className={`qc-status-icon qc-status-icon--fail ${animated ? 'is-animated' : ''} ${className}`}
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="qc-status-icon__svg"
    >
      <circle
        cx="16"
        cy="16"
        r="15"
        fill="#E31B1B"
        className="qc-status-icon__circle"
      />
      <path
        d="M9.8 9.8L22.2 22.2"
        stroke="#FFFFFF"
        strokeWidth="4"
        strokeLinecap="butt"
        pathLength={1}
        className="qc-status-icon__stroke qc-status-icon__x1"
      />
      <path
        d="M22.2 9.8L9.8 22.2"
        stroke="#FFFFFF"
        strokeWidth="4"
        strokeLinecap="butt"
        pathLength={1}
        className="qc-status-icon__stroke qc-status-icon__x2"
      />
    </svg>
  </span>
);

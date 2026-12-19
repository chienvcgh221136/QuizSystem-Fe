import React from 'react';

export interface OverviewIconProps {
  size?: number;
  className?: string;
}

export const ExamPaperIcon: React.FC<OverviewIconProps> = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Dark teal back sheet */}
    <rect x="4.5" y="7" width="14" height="19" rx="0.8" fill="#0B668E" />
    {/* Front light-blue paper sheet with folded corner */}
    <path d="M6.5 4.5H18.5L22.5 8.5V23.5H6.5V4.5Z" fill="#E6F1FC" />
    {/* Folded dog-ear corner */}
    <path d="M18.5 4.5L22.5 8.5H18.5V4.5Z" fill="#C4D7EA" />
    {/* Text lines */}
    <path
      d="M8.6 7.4h5.6M8.6 9.8h8.2M8.6 12.2h6.8M8.6 14.6h9.6"
      stroke="#A8B8C8"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    {/* Red EXAM ribbon */}
    <rect x="3" y="16.4" width="13.2" height="5.8" rx="0.9" fill="#DE3C45" />
    <text
      x="9.6"
      y="20.75"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="4.6"
      fontWeight="800"
      fontFamily="Inter, system-ui, sans-serif"
      letterSpacing="0.2"
    >
      EXAM
    </text>
    {/* Diagonal yellow-orange pencil on the right */}
    <g transform="translate(23.2 15.2) rotate(33)">
      {/* Red eraser */}
      <path d="M-2.2 -7.4a2.2 2.2 0 0 1 4.4 0v1.2h-4.4v-1.2Z" fill="#E6525A" />
      {/* Cream/silver ferrule */}
      <rect x="-2.2" y="-6.2" width="4.4" height="1.3" fill="#FDE68A" />
      {/* Orange/yellow body */}
      <rect x="-2.2" y="-4.9" width="2.2" height="9.2" fill="#F59E0B" />
      <rect x="0" y="-4.9" width="2.2" height="9.2" fill="#FBBF24" />
      {/* Wood cone + dark tip */}
      <path d="M-2.2 4.3h4.4L0 8.8l-2.2-4.5Z" fill="#F5CFA0" />
      <path d="M-1.05 6.7h2.1L0 8.8l-1.05-2.1Z" fill="#374151" />
    </g>
  </svg>
);

export const QuestionBankCylinderIcon: React.FC<OverviewIconProps> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Cylinder body (3 lime-green stacked tiers) */}
    <path
      d="M7 7.5v17c0 2.1 4 3.5 9 3.5s9-1.4 9-3.5v-17H7Z"
      fill="#7ECA42"
      stroke="#111827"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    {/* Top dark-green ellipse */}
    <ellipse
      cx="16"
      cy="7.5"
      rx="9"
      ry="3.1"
      fill="#388E3C"
      stroke="#111827"
      strokeWidth="1.9"
    />
    {/* Tier dividers */}
    <path
      d="M7 13.3c0 1.8 4 3.1 9 3.1s9-1.3 9-3.1M7 19c0 1.8 4 3.1 9 3.1s9-1.3 9-3.1"
      stroke="#111827"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Left status dashes on each tier */}
    <path
      d="M9.6 11.4l1.5.3M12.9 12l.7.1M9.6 17.1l1.5.3M12.9 17.7l.7.1M9.6 22.8l1.5.3M12.9 23.4l.7.1"
      stroke="#111827"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

export const StatsChartTrendIcon: React.FC<OverviewIconProps> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Yellow bar (short) */}
    <rect x="4.5" y="17" width="5.5" height="10.5" rx="1.4" fill="#F6D143" />
    <path d="M4.5 18.4c0-.8.6-1.4 1.4-1.4h.9v10.5h-.9a1.4 1.4 0 0 1-1.4-1.4v-7.7Z" fill="#E3B92A" />

    {/* Coral-red bar (medium) */}
    <rect x="12.7" y="13.2" width="5.5" height="14.3" rx="1.4" fill="#FE6168" />
    <path d="M12.7 14.6c0-.8.6-1.4 1.4-1.4h.9v14.3h-.9a1.4 1.4 0 0 1-1.4-1.4V14.6Z" fill="#E0464D" />

    {/* Cyan-blue bar (tall) */}
    <rect x="20.9" y="9.2" width="5.5" height="18.3" rx="1.4" fill="#46CCEC" />
    <path d="M20.9 10.6c0-.8.6-1.4 1.4-1.4h.9v18.3h-.9a1.4 1.4 0 0 1-1.4-1.4V10.6Z" fill="#2CB1D4" />

    {/* Green zig-zag upward trend arrow */}
    <path
      d="M4.8 13.6L9.4 9.9L11.7 11.7L18.2 6.6L20.4 8.3L25.4 4.4"
      stroke="#49AE7D"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M21.9 3.8l4.9-.5-.8 4.9-4.1-4.4Z"
      fill="#49AE7D"
    />
  </svg>
);

export const CalendarClockFlatIcon: React.FC<OverviewIconProps> = ({
  size = 18,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Calendar body */}
    <rect x="4" y="6" width="21" height="20" rx="2.8" fill="#EEF4FD" />
    {/* Subtle bottom/right edge shading */}
    <path
      d="M4 23.2h21v1a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 24.2v-1Z"
      fill="#D5E1F2"
    />
    {/* Coral-red calendar header */}
    <path d="M4 8.8A2.8 2.8 0 0 1 6.8 6h15.4A2.8 2.8 0 0 1 25 8.8v2.7H4V8.8Z" fill="#FA4252" />
    <rect x="4" y="10.4" width="21" height="1.2" fill="#DF1E3B" />
    {/* Ring slots */}
    <rect x="7.8" y="7.4" width="3.2" height="1.1" rx="0.55" fill="#C71432" />
    <rect x="18" y="7.4" width="3.2" height="1.1" rx="0.55" fill="#C71432" />
    {/* White binder rings */}
    <rect x="8.6" y="3.8" width="1.7" height="4.4" rx="0.85" fill="#E8F0FC" />
    <rect x="18.7" y="3.8" width="1.7" height="4.4" rx="0.85" fill="#E8F0FC" />

    {/* Date dots grid */}
    <rect x="6.5" y="13.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="10" y="13.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="13.5" y="13.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="17" y="13.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="20.5" y="13.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />

    <rect x="6.5" y="17" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="10" y="17" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="13.5" y="17" width="2.1" height="2.1" rx="0.55" fill="#314275" />

    <rect x="6.5" y="20.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="10" y="20.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />
    <rect x="13.5" y="20.5" width="2.1" height="2.1" rx="0.55" fill="#314275" />

    {/* Blue clock badge bottom-right */}
    <circle cx="22.3" cy="22.3" r="6.7" fill="#3B9BF4" />
    <circle cx="22.3" cy="22.3" r="4.6" fill="#F4F8FF" />
    {/* Clock hands */}
    <path
      d="M22.3 19.3v3h2.2"
      stroke="#2B427B"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Yellow center dot */}
    <circle cx="22.3" cy="22.3" r="1.1" fill="#FACC15" />
  </svg>
);

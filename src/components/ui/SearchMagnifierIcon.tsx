import React from 'react';

export interface SearchMagnifierIconProps {
  size?: number;
  className?: string;
}

export const SearchMagnifierIcon: React.FC<SearchMagnifierIconProps> = ({
  size = 18,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Connector neck */}
    <path
      d="M8.8 15.2L10.3 13.7"
      stroke="#7E8994"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    {/* Coral-red rounded handle */}
    <path
      d="M4.2 19.8L8.4 15.6"
      stroke="#FB5258"
      strokeWidth="3.6"
      strokeLinecap="round"
    />
    {/* Outer gray rim + pale blue lens */}
    <circle
      cx="14.2"
      cy="9.8"
      r="6.2"
      fill="#DCEEFF"
      stroke="#8D97A2"
      strokeWidth="2.2"
    />
    {/* Subtle lens inner highlight */}
    <path
      d="M11.2 7.2a4.3 4.3 0 0 1 4.9-1.1"
      stroke="#FFFFFF"
      strokeOpacity="0.85"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

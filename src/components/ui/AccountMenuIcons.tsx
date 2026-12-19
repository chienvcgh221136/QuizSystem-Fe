import React, { useId } from 'react';

export interface AccountMenuIconProps {
  size?: number;
  className?: string;
}

export const StudentViewCapIcon: React.FC<AccountMenuIconProps> = ({
  size = 20,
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
    {/* Yellow tassel hanging from left corner of mortarboard */}
    <rect x="4.6" y="8.8" width="2.1" height="11.8" rx="1.05" fill="#FBE481" />

    {/* Cylindrical cap crown */}
    <path
      d="M7.6 10.8H24.4V17.1C24.4 19.55 20.64 21.3 16 21.3C11.36 21.3 7.6 19.55 7.6 17.1V10.8Z"
      fill="#749C65"
    />

    {/* Mortarboard diamond top with softly rounded tips */}
    <path
      d="M15.1 2.25C15.66 1.97 16.34 1.97 16.9 2.25L29.65 8.18C30.45 8.55 30.45 9.65 29.65 10.02L16.9 15.95C16.34 16.23 15.66 16.23 15.1 15.95L2.35 10.02C1.55 9.65 1.55 8.55 2.35 8.18L15.1 2.25Z"
      fill="#8AB479"
    />

    {/* Rolled diploma scroll */}
    <rect x="1.6" y="22.8" width="28.8" height="7.4" rx="1.5" fill="#749C65" />

    {/* Yellow ribbon band around diploma */}
    <rect x="13.4" y="22.8" width="5.2" height="7.4" fill="#FBE481" />
  </svg>
);

export const PasswordKeyIcon: React.FC<AccountMenuIconProps> = ({
  size = 20,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const holeMaskId = `${uid}-key-hole`;
  const halfClipId = `${uid}-key-half`;

  const keySilhouette =
    'M11.01 15.19 A 9.8 9.8 0 1 1 16.81 20.99 L 15.2 22.6 H 13.4 V 24.3 A 0.8 0.8 0 0 1 12.6 25.1 H 10.9 V 26.8 A 0.8 0.8 0 0 1 10.1 27.6 H 8.4 V 29.3 A 0.9 0.9 0 0 1 7.5 30.2 H 2.9 A 1.1 1.1 0 0 1 1.8 29.1 V 25.05 A 1.3 1.3 0 0 1 2.18 24.13 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={holeMaskId}>
          <rect width="32" height="32" fill="#FFFFFF" />
          <circle cx="23.4" cy="8.6" r="2.8" fill="#000000" />
        </mask>
        <clipPath id={halfClipId}>
          <polygon points="0,0 32,0 0,32" />
        </clipPath>
      </defs>

      <g mask={`url(#${holeMaskId})`}>
        {/* Lower-right warm orange half */}
        <path d={keySilhouette} fill="#FF8A14" />
        {/* Upper-left golden yellow half */}
        <path d={keySilhouette} fill="#FFBE1A" clipPath={`url(#${halfClipId})`} />
      </g>
    </svg>
  );
};

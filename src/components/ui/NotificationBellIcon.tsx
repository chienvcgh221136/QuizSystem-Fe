import React, { useId } from 'react';

export interface NotificationBellIconProps {
  size?: number;
  className?: string;
}

/**
 * Icon chuông thông báo dạng vector phẳng dùng cho phân hệ Học viên (UserLayout).
 */
export const NotificationBellIcon: React.FC<NotificationBellIconProps> = ({
  size = 24,
  className = '',
}) => {
  const clipId = `qc-notif-bell-clip-${useId()}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sound wave arcs - left */}
      <path
        d="M17.8 11.5C14.1 12.2 11.5 14.5 9.8 17.5"
        stroke="#1A9BC8"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M19 16.4C16.7 16.9 15 18.4 13.9 20.4"
        stroke="#1A9BC8"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Sound wave arcs - right */}
      <path
        d="M46.2 11.5C49.9 12.2 52.5 14.5 54.2 17.5"
        stroke="#1A9BC8"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M45 16.4C47.3 16.9 49 18.4 50.1 20.4"
        stroke="#1A9BC8"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Bottom clapper */}
      <path
        d="M27.3 49C27.3 51.9 29.4 54.2 32 54.2C34.6 54.2 36.7 51.9 36.7 49H27.3Z"
        fill="#FF9100"
        stroke="#03236B"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Top ring / handle */}
      <path
        d="M27.5 16.8V14.7C27.5 11.9 29.5 9.8 32 9.8C34.5 9.8 36.5 11.9 36.5 14.7V16.8"
        fill="#6C63FF"
        stroke="#03236B"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Bell body (yellow base) */}
      <path
        d="M32 16C24.2 16 19.6 21.8 19.6 29.5C19.6 36.8 18.2 40.9 15.6 44.3C14.7 45.5 15.5 47.4 17.1 47.4H46.9C48.5 47.4 49.3 45.5 48.4 44.3C45.8 40.9 44.4 36.8 44.4 29.5C44.4 21.8 39.8 16 32 16Z"
        fill="#FFD147"
      />

      {/* Left curved orange shading inside bell body */}
      <clipPath id={clipId}>
        <path d="M32 16C24.2 16 19.6 21.8 19.6 29.5C19.6 36.8 18.2 40.9 15.6 44.3C14.7 45.5 15.5 47.4 17.1 47.4H46.9C48.5 47.4 49.3 45.5 48.4 44.3C45.8 40.9 44.4 36.8 44.4 29.5C44.4 21.8 39.8 16 32 16Z" />
      </clipPath>
      <path
        clipPath={`url(#${clipId})`}
        d="M12 14H33C27.2 21.5 26 28.5 28.5 36.2C30.4 42 35.8 45.8 42.5 47.8V50H12V14Z"
        fill="#FF9100"
      />

      {/* Bell body outline */}
      <path
        d="M32 16C24.2 16 19.6 21.8 19.6 29.5C19.6 36.8 18.2 40.9 15.6 44.3C14.7 45.5 15.5 47.4 17.1 47.4H46.9C48.5 47.4 49.3 45.5 48.4 44.3C45.8 40.9 44.4 36.8 44.4 29.5C44.4 21.8 39.8 16 32 16Z"
        stroke="#03236B"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Inner horizontal accent line */}
      <path
        d="M18.6 41.4H37.2"
        stroke="#03236B"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
    </svg>
  );
};

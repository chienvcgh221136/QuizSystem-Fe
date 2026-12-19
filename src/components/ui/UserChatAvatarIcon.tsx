import React from 'react';

export interface UserChatAvatarIconProps {
  size?: number;
  className?: string;
}

export const UserChatAvatarIcon: React.FC<UserChatAvatarIconProps> = ({
  size = 24,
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
    {/* Torso / green sweater */}
    <path
      d="M5.5 23.2c0-4.2 3.1-7.2 7.2-7.2 3.6 0 6.3 2.7 6.3 6.8v3.1c0 .9-.7 1.6-1.6 1.6-1.6.9-4.5 1.3-7.4 1.1-2.5-.2-4.5-1.1-4.5-2.6v-2.8Z"
      fill="#38DF4A"
    />
    {/* Bottom sweater hem shading */}
    <path
      d="M5.5 25.1c0 1.4 2 2.4 4.6 2.6 2.9.2 5.7-.2 7.3-1.1.9-.5 1.6-1.1 1.6-1.8v1.1c0 .9-.7 1.6-1.6 2-1.6.8-4.4 1.2-7.3 1-2.6-.2-4.6-1.1-4.6-2.5v-1.3Z"
      fill="#3B9E48"
    />
    {/* Neck */}
    <path d="M10.4 14.3h4.2v2.9c0 1-.9 1.7-2.1 1.7s-2.1-.7-2.1-1.7v-2.9Z" fill="#F5CBC8" />
    {/* Collar */}
    <path
      d="M9.6 16c.6 1.6 2.1 2.4 3.5 2.4 1.2 0 2.3-.7 2.8-1.9l-.9-.5c-.4.9-1.1 1.4-1.9 1.4-1 0-2-.6-2.5-1.7l-1 .3Z"
      fill="#3B9E48"
    />
    {/* Four-point sparkle on sweater */}
    <path
      d="M9.7 19.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55.55-1.45Z"
      fill="#FFFFFF"
    />

    {/* Head / face */}
    <path
      d="M8.8 10.6c0-2.6 1.9-4.5 4.4-4.5s4.3 1.8 4.3 4.4v1.6c0 2.2-1.8 3.9-4.1 3.9-2.2 0-4-1.4-4.4-3.4l-.2-2Z"
      fill="#FADBD8"
    />
    {/* Ear */}
    <circle cx="8.6" cy="12" r="1.25" fill="#F5CBC8" />
    {/* Hair */}
    <path
      d="M8 11c-.2-3 1.7-5.5 4.9-5.5 2.6 0 4.5 1.4 4.7 3.6-.7.3-1.4.4-2.3.3-1-.1-1.7-.7-2.7-.6-1.1.1-1.8 1.2-2.2 2.4-.7.2-1.4.2-2.4-.2Z"
      fill="#475569"
    />

    {/* Isometric blue speech bubble (3D bevel + tail) */}
    <path d="M21 15.2l-.3 3.1 2.7-2.2-2.4-.9Z" fill="#5070E2" />
    <path
      d="M17.6 8.3c0-.7.4-1.4 1.1-1.7l6.2-3c.9-.4 1.9.2 1.9 1.2v6.1c0 .7-.4 1.4-1.1 1.7l-6.2 3c-.9.4-1.9-.2-1.9-1.2V8.3Z"
      fill="#4766D8"
    />
    <path
      d="M18.6 8.4c0-.6.3-1.1.9-1.4l6.2-3c.8-.4 1.8.2 1.8 1.1v6c0 .6-.4 1.2-.9 1.4l-6.2 3c-.8.4-1.8-.2-1.8-1.1v-6Z"
      fill="#6384F7"
    />
    {/* Inner white screen */}
    <path
      d="M19.9 8.7c0-.4.2-.7.6-.9l5-2.4c.5-.2 1.1.1 1.1.7v4.6c0 .4-.2.7-.6.9l-5 2.4c-.5.2-1.1-.1-1.1-.7V8.7Z"
      fill="#FFFFFF"
    />
    {/* Green sprout inside bubble */}
    <path d="M23.3 9v3.2" stroke="#22C55E" strokeWidth="1.2" strokeLinecap="round" />
    <path
      d="M23.3 9.7c0-1.1-.9-1.9-2.2-1.8.1 1.1.9 1.8 2.2 1.8Z"
      fill="#4ADE80"
    />
    <path
      d="M23.3 9.5c0-1.2.9-2.2 2.3-2.1-.1 1.2-.9 2-2.3 2.1Z"
      fill="#22C55E"
    />
  </svg>
);


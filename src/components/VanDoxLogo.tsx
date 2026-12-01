import React from 'react';
import vandoxLogoImg from '../assets/images/vandox_logo_v2.png';

interface VanDoxLogoProps {
  tone?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export const VanDoxLogo: React.FC<VanDoxLogoProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <img
        src={vandoxLogoImg}
        alt="VanDox"
        className={`${
          compact ? 'h-7 sm:h-8' : 'h-8 sm:h-9 lg:h-10'
        } w-auto object-contain select-none brightness-105 contrast-105 drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)] drop-shadow-[0_2px_6px_rgba(14,149,148,0.28)]`}
      />
    </span>
  );
};

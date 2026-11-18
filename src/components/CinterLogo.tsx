import React from 'react';
import cinterLogoImg from '../assets/cinter-logo.png';

export const CinterLogo: React.FC<{ className?: string }> = ({ className = 'h-14' }) => {
  return (
    <div className={`flex items-center justify-center select-none p-1 ${className}`}>
      <img
        src={cinterLogoImg}
        alt="CINTER Logo"
        className="max-h-full max-w-full object-contain filter contrast-105"
      />
    </div>
  );
};

import React, { useState } from 'react';
import { cn } from '../../lib/format';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      {!imgFailed ? (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <img
            src="/legendaryone-logo.png"
            alt="Legendary One"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-800 text-xs font-extrabold tracking-tight text-white shadow-sm">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-extrabold tracking-tight text-white">
            LEO <span className="text-brand-300">AdSpace</span>
          </div>
          <div className="truncate text-[10px] font-medium text-slate-300/90">
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Bike, Car, Fuel, Zap } from 'lucide-react';
import {
  getVehicleImage,
  PropulsionType,
  VehiclePhotoMode,
  VehicleType,
} from '../types';

interface VehicleImageProps {
  type: VehicleType;
  propulsion: PropulsionType;
  alt: string;
  brand?: string;
  model?: string;
  mode?: VehiclePhotoMode;
  photoData?: string;
  className?: string;
}

export const VehicleImage: React.FC<VehicleImageProps> = ({
  type,
  propulsion,
  alt,
  brand,
  model,
  mode = 'icon',
  photoData = '',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [mode, photoData, type, propulsion]);

  const showCustom = mode === 'custom' && Boolean(photoData) && !failed;
  const showGeneric = mode === 'generic' && !failed;

  if (showCustom || showGeneric) {
    const src = showCustom ? photoData : getVehicleImage(type, propulsion);
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-teal-50/60 dark:from-slate-900 dark:via-slate-800/90 dark:to-teal-950/35 text-slate-500 dark:text-slate-400 px-4 text-center overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, currentColor 0.8px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      />
      <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-teal-700 dark:text-teal-400 shadow-xs">
        {type === 'motorcycle' ? (
          <Bike className="h-8 w-8" strokeWidth={1.6} />
        ) : (
          <Car className="h-8 w-8" strokeWidth={1.6} />
        )}
      </div>
      {(brand || model) && (
        <div className="relative z-10 mt-2.5 max-w-full">
          <p className="text-xs font-semibold tracking-tight text-slate-800 dark:text-slate-100 truncate">
            {[brand, model].filter(Boolean).join(' ')}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            {propulsion === 'electric' ? (
              <>
                <Zap className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                <span>Elétrico</span>
              </>
            ) : propulsion === 'cng' ? (
              <>
                <Fuel className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                <span>GNV</span>
              </>
            ) : (
              <>
                <Fuel className="h-3 w-3" />
                <span>Combustão</span>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
};

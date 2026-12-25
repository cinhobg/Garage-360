import React, { useState } from 'react';
import { Bike, Car, Zap } from 'lucide-react';
import { getVehicleImage, PropulsionType, VehicleType } from '../types';

interface VehicleImageProps {
  type: VehicleType;
  propulsion: PropulsionType;
  alt: string;
  className?: string;
}

export const VehicleImage: React.FC<VehicleImageProps> = ({
  type,
  propulsion,
  alt,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const src = getVehicleImage(type, propulsion);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 ${className}`}
      >
        {type === 'motorcycle' ? (
          <Bike className="h-10 w-10" strokeWidth={1.5} />
        ) : (
          <Car className="h-10 w-10" strokeWidth={1.5} />
        )}
        {propulsion === 'electric' && (
          <span className="mt-1 inline-flex items-center gap-1 text-xs text-teal-600 dark:text-teal-400">
            <Zap className="h-3 w-3" /> Elétrico
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};

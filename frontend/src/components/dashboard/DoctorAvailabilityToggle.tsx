import React from 'react';
import { Loader2 } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';

interface DoctorAvailabilityToggleProps {
  isAvailable: boolean;
  isUpdating: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export function DoctorAvailabilityToggle({
  isAvailable,
  isUpdating,
  disabled = false,
  onToggle,
}: DoctorAvailabilityToggleProps) {
  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-white/85 bg-white/75 px-3.5 py-2 backdrop-blur-md shadow-xs">
      <StatusBadge status={isAvailable ? 'available' : 'offline'} />

      <button
        type="button"
        role="switch"
        aria-checked={isAvailable}
        aria-label="Toggle physician consultation availability"
        disabled={disabled || isUpdating}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] disabled:cursor-not-allowed disabled:opacity-60 ${
          isAvailable ? 'bg-[#14B8A6]' : 'bg-slate-300'
        }`}
      >
        <span
          className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
            isAvailable ? 'translate-x-5' : 'translate-x-0'
          }`}
        >
          {isUpdating && (
            <Loader2 className="h-3 w-3 animate-spin text-slate-600" />
          )}
        </span>
      </button>
    </div>
  );
}

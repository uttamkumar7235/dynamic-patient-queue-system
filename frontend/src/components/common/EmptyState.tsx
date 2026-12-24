import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ComponentType<{ className?: string }>;
  actionLabel?: string;
  onAction?: () => void;
  secondaryNote?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
  secondaryNote,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sky-200/80 bg-white/55 px-6 py-12 text-center backdrop-blur-md">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF5FF] text-[#0F355D] shadow-xs">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">
        {description}
      </p>
      {secondaryNote && (
        <p className="mt-2 text-xs text-slate-500">{secondaryNote}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

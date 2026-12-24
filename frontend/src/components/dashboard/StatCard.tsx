import React from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'navy' | 'teal' | 'amber' | 'slate';
}

const ACCENT_ICON_STYLES: Record<NonNullable<StatCardProps['accent']>, string> = {
  navy: 'bg-[#E9F3FE] text-[#0F355D]',
  teal: 'bg-[#E8FBF6] text-[#0D9488]',
  amber: 'bg-amber-50/90 text-amber-700',
  slate: 'bg-sky-50/90 text-slate-700',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'navy',
}: StatCardProps) {
  return (
    <div className="glass-card rounded-2xl p-5 transition-shadow duration-200 hover:shadow-[0_18px_40px_-16px_rgba(15,53,93,0.14)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{title}</p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ACCENT_ICON_STYLES[accent]}`}
        >
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-[#0F355D] tabular-nums">
        {value}
      </div>
      {subtitle && (
        <p className="mt-1.5 text-xs text-slate-500">{subtitle}</p>
      )}
    </div>
  );
}

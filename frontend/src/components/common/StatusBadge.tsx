import React from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  MinusCircle,
  Stethoscope,
  UserX,
  XCircle,
} from 'lucide-react';
import type { StatusVariant } from '../../utils/theme';

interface StatusConfig {
  label: string;
  classes: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_MAP: Record<StatusVariant, StatusConfig> = {
  waiting: {
    label: 'Waiting',
    classes: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
    icon: Clock,
  },
  called: {
    label: 'Called to Room',
    classes: 'bg-sky-50/95 text-[#0F355D] border-sky-200/80',
    icon: BellRing,
  },
  in_consultation: {
    label: 'In Consultation',
    classes: 'bg-teal-50/95 text-[#0F766E] border-teal-200/80',
    icon: Stethoscope,
  },
  completed: {
    label: 'Completed',
    classes: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80',
    icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-slate-100/90 text-slate-600 border-slate-200/80',
    icon: XCircle,
  },
  no_show: {
    label: 'Did Not Attend',
    classes: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
    icon: UserX,
  },
  urgent: {
    label: 'Priority Care',
    classes: 'bg-rose-50/95 text-rose-700 border-rose-200/80',
    icon: AlertTriangle,
  },
  available: {
    label: 'Available',
    classes: 'bg-teal-50/95 text-[#0F766E] border-teal-200/80',
    icon: CheckCircle2,
  },
  busy: {
    label: 'With Patient',
    classes: 'bg-sky-50/95 text-[#0F355D] border-sky-200/80',
    icon: Clock,
  },
  offline: {
    label: 'Away',
    classes: 'bg-slate-100/90 text-slate-600 border-slate-200/80',
    icon: MinusCircle,
  },
};

interface StatusBadgeProps {
  status: StatusVariant;
  labelOverride?: string;
}

export function StatusBadge({ status, labelOverride }: StatusBadgeProps) {
  const config = STATUS_MAP[status] ?? STATUS_MAP.waiting;
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium backdrop-blur-xs whitespace-nowrap shrink-0 ${config.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{labelOverride || config.label}</span>
    </span>
  );
}

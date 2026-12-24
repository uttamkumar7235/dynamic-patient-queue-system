import React from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { SocketConnectionStatus } from '../../hooks/useSocket';

interface RealtimeStatusIndicatorProps {
  status: SocketConnectionStatus;
  error?: string | null;
}

export function RealtimeStatusIndicator({
  status,
  error,
}: RealtimeStatusIndicatorProps) {
  if (status === 'connected') {
    return (
      <span
        title="Automatic live queue updates are active"
        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200/80 bg-[#EFFCF9]/90 px-3 py-1.5 text-xs font-medium text-[#0F766E] backdrop-blur-sm whitespace-nowrap shrink-0"
      >
        <Wifi className="h-3.5 w-3.5 shrink-0" />
        <span>Live Updates Active</span>
      </span>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span
        title="Connecting for live queue updates"
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3 py-1.5 text-xs font-medium text-amber-800 backdrop-blur-sm whitespace-nowrap shrink-0"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span>
          {status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...'}
        </span>
      </span>
    );
  }

  return (
    <span
      title={error || 'Automatic live updates paused — use Refresh for latest queue'}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 backdrop-blur-sm whitespace-nowrap shrink-0"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      <span>{status === 'error' ? 'Updates Offline' : 'Standby'}</span>
    </span>
  );
}

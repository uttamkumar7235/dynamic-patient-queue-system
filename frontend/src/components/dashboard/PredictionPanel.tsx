import React from 'react';
import { AlertCircle, Clock, Loader2, RefreshCw } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { CareJourneyIllustration } from '../common/MedicalIllustration';
import {
  mapQueueStatusToBadgeVariant,
  type QueuePredictionRecord,
} from '../../services/queueService';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

interface PredictionPanelProps {
  tokenNumber: string;
  queueStatus: string;
  priority?: string;
  prediction: QueuePredictionRecord | null;
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
}

export function PredictionPanel({
  tokenNumber,
  queueStatus,
  priority,
  prediction,
  isLoading,
  error,
  onRetry,
}: PredictionPanelProps) {
  const hasNumericPrediction =
    prediction !== null &&
    prediction.predictedWaitMinutes !== null &&
    prediction.predictedWaitMinutes !== undefined &&
    !Number.isNaN(prediction.predictedWaitMinutes);

  const availabilityLabel = isLoading
    ? 'Updating your estimate...'
    : hasNumericPrediction
    ? 'Live Estimate Available'
    : 'Estimate Currently Unavailable';

  return (
    <div className="glass-panel rounded-3xl p-6">
      <div className="flex flex-col gap-3 border-b border-sky-100/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8FBF6] text-[#0D9488]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#0F355D]">
              Estimated Wait Time
            </h2>
            <p className="text-xs text-slate-500">
              Visit Token{' '}
              <span className="font-mono font-semibold text-[#0F355D]">
                {tokenNumber}
              </span>{' '}
              · {availabilityLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <StatusBadge
            status={mapQueueStatusToBadgeVariant(queueStatus, priority)}
          />
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isLoading}
              aria-label="Refresh wait time estimate"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-white disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#0D9488]' : ''}`}
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="flex items-center gap-2.5 py-3 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#0D9488]" />
            <span>Checking current clinic pace for your consultation...</span>
          </div>
        ) : hasNumericPrediction ? (
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <p className="text-xs font-medium text-slate-500">
                Expected Wait Until Consultation
              </p>
              <p className="mt-1 text-4xl font-semibold tracking-tight text-[#0F355D] tabular-nums">
                {formatWaitDuration(prediction.predictedWaitMinutes)}
              </p>
              {prediction.updatedAt && (
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  Updated at {formatTimeLabel(prediction.updatedAt)}
                </p>
              )}
            </div>
            <div className="hidden sm:block sm:col-span-5">
              <CareJourneyIllustration className="h-24 w-full" />
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Wait-Time Estimate Temporarily Unavailable</p>
              <p className="mt-0.5 leading-relaxed text-amber-800">
                {error ||
                  'Our clinic estimation service is currently unavailable. Your place in the queue remains active and up to date.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { StatusBadge } from '../common/StatusBadge';
import type { DoctorRecord } from '../../services/doctorService';
import {
  isCancellationPermitted,
  mapQueueStatusToBadgeVariant,
  type QueueEntryRecord,
  type QueuePredictionRecord,
} from '../../services/queueService';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

interface QueueProgressCardProps {
  queueEntry: QueueEntryRecord;
  assignedDoctor: DoctorRecord | null;
  queuePosition: number | null;
  patientsAhead: number | null;
  prediction: QueuePredictionRecord | null;
  isPredictionLoading?: boolean;
  predictionError: string | null;
  isMutating: boolean;
  onCancelQueue: () => Promise<void>;
}

const PROGRESS_STEPS = [
  { key: 'CHECKED_IN', label: 'Checked In' },
  { key: 'WAITING', label: 'Waiting Lounge' },
  { key: 'IN_CONSULTATION', label: 'With Doctor' },
  { key: 'COMPLETED', label: 'Visit Complete' },
] as const;

function getStepIndex(status: string): number {
  const upper = status.toUpperCase();
  if (upper === 'COMPLETED' || upper === 'DONE') return 3;
  if (upper === 'IN_CONSULTATION' || upper === 'IN_PROGRESS' || upper === 'SERVING') {
    return 2;
  }
  if (upper === 'WAITING' || upper === 'QUEUED' || upper === 'PENDING') {
    return 1;
  }
  return 0;
}

export function QueueProgressCard({
  queueEntry,
  assignedDoctor,
  queuePosition,
  patientsAhead,
  prediction,
  isPredictionLoading = false,
  predictionError,
  isMutating,
  onCancelQueue,
}: QueueProgressCardProps) {
  const [showCancelModal, setShowCancelModal] = useState(false);

  const upperStatus = queueEntry.status.toUpperCase();
  const isCancelled = upperStatus === 'CANCELLED' || upperStatus === 'CANCELED';
  const canCancel = isCancellationPermitted(queueEntry.status);
  const currentStep = getStepIndex(queueEntry.status);

  const doctorName =
    assignedDoctor?.name || queueEntry.doctorName || 'Assigned Physician';
  const doctorDept =
    assignedDoctor?.specialization ||
    assignedDoctor?.department ||
    queueEntry.department ||
    'Outpatient Care';

  const handleConfirmCancel = async () => {
    try {
      await onCancelQueue();
      setShowCancelModal(false);
    } catch {
      setShowCancelModal(false);
    }
  };

  return (
    <>
      <div className="glass-card rounded-3xl p-6">
        <div className="flex flex-col gap-3 border-b border-sky-100/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Your Outpatient Visit Progress
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="font-mono text-2xl font-semibold tracking-tight text-[#0F355D] tabular-nums">
                {queueEntry.tokenNumber}
              </span>
              <StatusBadge
                status={mapQueueStatusToBadgeVariant(
                  queueEntry.status,
                  queueEntry.priority
                )}
              />
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Checked In At</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatTimeLabel(queueEntry.createdAt)}
            </p>
          </div>
        </div>

        {/* Step Progress Track */}
        {isCancelled ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-sm text-slate-700">
            <XCircle className="h-5 w-5 shrink-0 text-slate-500" />
            <span>
              This visit was cancelled. You can check in for a new consultation
              whenever you are ready.
            </span>
          </div>
        ) : (
          <div className="mt-6">
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PROGRESS_STEPS.map((step, index) => {
                const isDone = index < currentStep;
                const isCurrent = index === currentStep;
                return (
                  <li
                    key={step.key}
                    className={`rounded-2xl border px-3.5 py-3 text-xs transition-colors ${
                      isCurrent
                        ? 'border-teal-300/90 bg-[#E9FBF7]/90 text-[#0F766E]'
                        : isDone
                        ? 'border-sky-200/80 bg-[#ECF5FE]/85 text-[#0F355D]'
                        : 'border-slate-200/70 bg-white/55 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold">
                        0{index + 1}
                      </span>
                      {isDone && <Check className="h-3.5 w-3.5 text-[#0F355D]" />}
                    </div>
                    <p className="mt-1.5 font-medium">{step.label}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Assigned Doctor + Prediction Summary */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-sky-100/80 pt-5 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
              <Stethoscope className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Assigned Doctor</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {doctorName}
              </p>
              <p className="text-xs text-slate-600">
                {doctorDept}
                {assignedDoctor?.roomNumber
                  ? ` · Suite ${assignedDoctor.roomNumber}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8FBF6] text-[#0D9488]">
              {isPredictionLoading ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <Clock className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500">Estimated Wait</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                {isPredictionLoading
                  ? 'Updating...'
                  : prediction && prediction.predictedWaitMinutes !== null
                  ? formatWaitDuration(prediction.predictedWaitMinutes)
                  : 'Currently unavailable'}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {queuePosition !== null
                  ? `Position #${queuePosition} · ${patientsAhead ?? 0} ahead`
                  : 'Syncing position with clinic desk'}
              </p>
            </div>
          </div>
        </div>

        {predictionError && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/85 px-3.5 py-2.5 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{predictionError}</span>
          </div>
        )}

        {/* Cancellation Action (when permitted) */}
        <div className="mt-6 flex flex-col gap-3 border-t border-sky-100/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {canCancel
              ? 'Need to reschedule? You may leave the queue any time before entering the consultation room.'
              : 'Cancellation closes once your consultation has started or finished.'}
          </p>

          {canCancel && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => setShowCancelModal(true)}
              className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-white/85 px-4 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              Leave Queue
            </button>
          )}
        </div>
      </div>

      <ConfirmationDialog
        isOpen={showCancelModal}
        title="Leave your current queue?"
        description={`Visit token ${queueEntry.tokenNumber} with ${doctorName} will be cancelled. You can check in again whenever you wish.`}
        confirmLabel="Cancel Visit"
        variant="danger"
        isConfirming={isMutating}
        onConfirm={handleConfirmCancel}
        onCancel={() => setShowCancelModal(false)}
      />
    </>
  );
}

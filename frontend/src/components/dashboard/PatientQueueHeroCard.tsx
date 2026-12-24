import React, { useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
  Clock,
  Loader2,
  RefreshCw,
  Stethoscope,
  Ticket,
  Users,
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

interface PatientQueueHeroCardProps {
  queueEntry: QueueEntryRecord;
  assignedDoctor: DoctorRecord | null;
  queuePosition: number | null;
  patientsAhead: number | null;
  currentlyServingToken: string | null;
  currentlyServingStatus: string | null;
  prediction: QueuePredictionRecord | null;
  isPredictionLoading: boolean;
  predictionError: string | null;
  isMutating: boolean;
  onRefreshPrediction: () => void;
  onCancelQueue: () => Promise<void>;
}

const PROGRESS_STEPS = [
  { key: 'CHECKED_IN', label: 'Checked In' },
  { key: 'WAITING', label: 'Waiting Lounge' },
  { key: 'YOUR_TURN', label: 'Your Turn' },
  { key: 'COMPLETED', label: 'Visit Complete' },
] as const;

function getStepIndex(status: string): number {
  const upper = status.toUpperCase();
  if (upper === 'COMPLETED' || upper === 'DONE') return 3;
  if (
    upper === 'CALLED' ||
    upper === 'CALLING' ||
    upper === 'IN_CONSULTATION' ||
    upper === 'IN_PROGRESS' ||
    upper === 'SERVING'
  ) {
    return 2;
  }
  if (upper === 'WAITING' || upper === 'QUEUED' || upper === 'PENDING') {
    return 1;
  }
  return 0;
}

export function PatientQueueHeroCard({
  queueEntry,
  assignedDoctor,
  queuePosition,
  patientsAhead,
  currentlyServingToken,
  currentlyServingStatus,
  prediction,
  isPredictionLoading,
  predictionError,
  isMutating,
  onRefreshPrediction,
  onCancelQueue,
}: PatientQueueHeroCardProps) {
  const [showCancelModal, setShowCancelModal] = useState(false);

  const upperStatus = queueEntry.status.toUpperCase();
  const isCalled = upperStatus === 'CALLED' || upperStatus === 'CALLING';
  const isInConsultation =
    upperStatus === 'IN_CONSULTATION' ||
    upperStatus === 'IN_PROGRESS' ||
    upperStatus === 'SERVING';
  const isCompleted = upperStatus === 'COMPLETED' || upperStatus === 'DONE';
  const isCancelled =
    upperStatus === 'CANCELLED' || upperStatus === 'CANCELED';

  const canCancel = isCancellationPermitted(queueEntry.status);
  const currentStep = getStepIndex(queueEntry.status);
  const progressPercent = isCancelled
    ? 0
    : Math.round(((currentStep + 1) / PROGRESS_STEPS.length) * 100);

  const resolvedWaitMinutes =
    prediction?.predictedWaitMinutes ?? queueEntry.predictedWaitMinutes ?? null;
  const hasNumericPrediction =
    resolvedWaitMinutes !== null &&
    resolvedWaitMinutes !== undefined &&
    !Number.isNaN(resolvedWaitMinutes);

  const doctorName =
    assignedDoctor?.name || queueEntry.doctorName || 'Assigned Physician';
  const doctorDept =
    assignedDoctor?.specialization ||
    assignedDoctor?.department ||
    queueEntry.department ||
    'Outpatient Care';

  const isYourTurnNow = isCalled || isInConsultation;
  const isSelfServing =
    Boolean(currentlyServingToken) &&
    currentlyServingToken === queueEntry.tokenNumber;

  const turnHeadline = isInConsultation
    ? 'Consultation in Progress'
    : isCalled
    ? 'It’s Your Turn Now'
    : isCompleted
    ? 'Visit Completed'
    : isCancelled
    ? 'Visit Cancelled'
    : patientsAhead === 0
    ? 'You Are Next in Line'
    : patientsAhead !== null && patientsAhead <= 2
    ? 'Your Turn Is Approaching'
    : 'Live Visit Status';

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
      <section
        aria-label="Your Live Queue and Estimated Waiting Time"
        className="glass-panel relative overflow-hidden rounded-[2rem] border border-white/95 p-6 sm:p-8"
      >
        {/* Subtle ambient hospital glow inside frosted card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-64 w-64 rounded-full bg-teal-200/30 blur-3xl"
        />

        <div className="relative z-10 space-y-7">
          {/* Top Status Row */}
          <div className="flex flex-col gap-3 border-b border-sky-100/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
                  isYourTurnNow
                    ? 'bg-[#0F355D] text-white'
                    : 'bg-[#E8FBF6] text-[#0D9488]'
                }`}
              >
                {isYourTurnNow ? (
                  <BellRing className="h-5 w-5" />
                ) : (
                  <Ticket className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-[#0F355D]">
                    {turnHeadline}
                  </h2>
                  <StatusBadge
                    status={mapQueueStatusToBadgeVariant(
                      queueEntry.status,
                      queueEntry.priority
                    )}
                  />
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  Checked in at {formatTimeLabel(queueEntry.createdAt)}
                  {queuePosition !== null
                    ? ` · Queue Position #${queuePosition}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onRefreshPrediction}
                disabled={isPredictionLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/90 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#0F355D] shadow-xs backdrop-blur-md transition-colors hover:bg-white disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isPredictionLoading ? 'animate-spin text-[#0D9488]' : ''
                  }`}
                />
                <span>
                  {isPredictionLoading ? 'Updating Wait...' : 'Update Wait Time'}
                </span>
              </button>
              {canCancel && (
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setShowCancelModal(true)}
                  className="inline-flex items-center justify-center rounded-xl border border-rose-200/90 bg-white/85 px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                >
                  Leave Queue
                </button>
              )}
            </div>
          </div>

          {/* Central Hero Metrics: Token + Estimated Waiting Time + People Ahead + Currently Serving */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Large Token Spotlight */}
            <div className="flex flex-col justify-between rounded-3xl border border-white/95 bg-gradient-to-br from-[#0F355D] via-[#134272] to-[#0D5D73] p-6 text-white shadow-[0_18px_40px_-18px_rgba(15,53,93,0.45)] lg:col-span-4">
              <div>
                <p className="text-xs font-medium text-sky-100/85">
                  Your Visit Token
                </p>
                <p className="mt-2 font-mono text-5xl font-bold tracking-tight text-white tabular-nums sm:text-6xl">
                  {queueEntry.tokenNumber}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2 border-t border-white/15 pt-4 text-xs text-sky-100/90">
                <span>
                  {isYourTurnNow
                    ? assignedDoctor?.roomNumber
                      ? `Please proceed to Suite ${assignedDoctor.roomNumber}`
                      : 'Please proceed to consultation'
                    : patientsAhead === 0
                    ? 'You are next to be called'
                    : 'Please stay near the waiting lounge'}
                </span>
              </div>
            </div>

            {/* Key Live Queue & Waiting Time Tiles */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-8">
              {/* AI-Predicted Waiting Time */}
              <div className="glass-subtle flex flex-col justify-between rounded-3xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    Estimated Waiting Time
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8FBF6] text-[#0D9488]">
                    {isPredictionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                  </div>
                </div>

                <div className="mt-3">
                  {isPredictionLoading && !hasNumericPrediction ? (
                    <p className="text-lg font-semibold text-slate-700">
                      Checking...
                    </p>
                  ) : isInConsultation ? (
                    <p className="text-2xl font-bold tracking-tight text-[#0D9488]">
                      Your Turn
                    </p>
                  ) : hasNumericPrediction ? (
                    <p className="text-3xl font-bold tracking-tight text-[#0F355D] tabular-nums sm:text-4xl">
                      {formatWaitDuration(resolvedWaitMinutes)}
                    </p>
                  ) : (
                    <p className="text-lg font-semibold text-amber-800">
                      Unavailable
                    </p>
                  )}
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  {isInConsultation
                    ? 'Consultation currently underway'
                    : hasNumericPrediction
                    ? prediction?.updatedAt
                      ? `Updated at ${formatTimeLabel(prediction.updatedAt)}`
                      : 'Live clinic prediction'
                    : 'Estimate service temporarily unavailable'}
                </p>
              </div>

              {/* People Ahead of You */}
              <div className="glass-subtle flex flex-col justify-between rounded-3xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    People Ahead of You
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
                    <Users className="h-4 w-4" />
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-3xl font-bold tracking-tight text-[#0F355D] tabular-nums sm:text-4xl">
                    {patientsAhead !== null ? patientsAhead : '—'}
                  </p>
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  {isYourTurnNow
                    ? 'Your turn now'
                    : patientsAhead === 0
                    ? 'You are next in line'
                    : patientsAhead === 1
                    ? '1 person waiting before you'
                    : patientsAhead !== null
                    ? `${patientsAhead} people waiting before you`
                    : 'Syncing live position'}
                </p>
              </div>

              {/* Currently Serving Token */}
              <div className="glass-subtle flex flex-col justify-between rounded-3xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    Currently Serving Token
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-[#0F355D] shadow-xs">
                    <Stethoscope className="h-4 w-4" />
                  </div>
                </div>

                <div className="mt-3">
                  <p className="font-mono text-3xl font-bold tracking-tight text-[#0F355D] tabular-nums sm:text-3xl">
                    {currentlyServingToken || '—'}
                  </p>
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  {isSelfServing
                    ? 'That is your token!'
                    : currentlyServingToken
                    ? currentlyServingStatus?.toUpperCase() === 'CALLED'
                      ? 'Called to consultation room'
                      : 'Currently with your doctor'
                    : 'Doctor preparing for next visit'}
                </p>
              </div>
            </div>
          </div>

          {/* Prediction Unavailable Notice (honest feedback, no fabricated numbers) */}
          {predictionError && !hasNumericPrediction && !isPredictionLoading && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/85 px-4 py-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Estimated Waiting Time Temporarily Unavailable
                </p>
                <p className="mt-0.5 text-amber-800">{predictionError}</p>
              </div>
            </div>
          )}

          {/* Queue Progress + Assigned Doctor Strip */}
          <div className="grid grid-cols-1 gap-6 border-t border-sky-100/80 pt-6 lg:grid-cols-12 lg:items-center">
            {/* Queue Status & Progress */}
            <div className="lg:col-span-7">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">
                  Visit Progress
                </span>
                {!isCancelled && (
                  <span className="font-semibold text-[#0F355D] tabular-nums">
                    Step {currentStep + 1} of {PROGRESS_STEPS.length}
                  </span>
                )}
              </div>

              {isCancelled ? (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/70 p-4 text-sm text-slate-700">
                  <XCircle className="h-5 w-5 shrink-0 text-slate-500" />
                  <span>
                    This visit was cancelled. You may check in for a new
                    consultation whenever needed.
                  </span>
                </div>
              ) : (
                <>
                  <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-sky-100/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0F355D] to-[#0D9488] transition-all duration-500 ease-in-out"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {PROGRESS_STEPS.map((step, index) => {
                      const isDone = index < currentStep;
                      const isCurrent = index === currentStep;
                      return (
                        <li
                          key={step.key}
                          className={`rounded-2xl border px-3 py-2.5 text-xs transition-colors ${
                            isCurrent
                              ? 'border-teal-300/90 bg-[#E9FBF7]/90 font-semibold text-[#0F766E]'
                              : isDone
                              ? 'border-sky-200/80 bg-[#ECF5FE]/85 text-[#0F355D]'
                              : 'border-slate-200/70 bg-white/60 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[10px] font-semibold">
                              0{index + 1}
                            </span>
                            {isDone && (
                              <Check className="h-3.5 w-3.5 text-[#0F355D]" />
                            )}
                          </div>
                          <p className="mt-1 truncate">{step.label}</p>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </div>

            {/* Assigned Doctor Card */}
            <div className="rounded-3xl border border-white/90 bg-white/70 p-5 shadow-xs lg:col-span-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EBF5FF] text-[#0F355D]">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Assigned Doctor
                    </p>
                    <p className="mt-0.5 text-base font-semibold text-[#0F355D]">
                      {doctorName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {doctorDept}
                      {assignedDoctor?.roomNumber
                        ? ` · Suite ${assignedDoctor.roomNumber}`
                        : ''}
                    </p>
                    {queueEntry.service && (
                      <p className="mt-1 text-xs font-medium text-[#0D9488]">
                        Service: {queueEntry.service}
                      </p>
                    )}
                  </div>
                </div>
                <StatusBadge
                  status={
                    assignedDoctor?.isAvailable === false ? 'busy' : 'available'
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </section>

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

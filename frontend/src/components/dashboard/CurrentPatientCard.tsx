import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Loader2,
  Play,
  Stethoscope,
  UserX,
} from 'lucide-react';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { EmptyState } from '../common/EmptyState';
import { StatusBadge } from '../common/StatusBadge';
import {
  getPermittedDoctorTransitions,
  mapQueueStatusToBadgeVariant,
  type BackendQueueStatus,
  type QueueEntryRecord,
} from '../../services/queueService';
import { formatTimeLabel } from '../../utils/formatters';

interface CurrentPatientCardProps {
  currentPatient: QueueEntryRecord | null;
  nextWaitingPatient: QueueEntryRecord | null;
  hasActiveConsultation: boolean;
  mutatingQueueId: string | null;
  onUpdateStatus: (queueId: string, status: BackendQueueStatus) => Promise<void>;
}

export function CurrentPatientCard({
  currentPatient,
  nextWaitingPatient,
  hasActiveConsultation,
  mutatingQueueId,
  onUpdateStatus,
}: CurrentPatientCardProps) {
  const [confirmNoShowEntry, setConfirmNoShowEntry] =
    useState<QueueEntryRecord | null>(null);

  if (!currentPatient) {
    return (
      <div className="glass-panel rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between border-b border-sky-100/80 pb-4">
          <h2 className="text-base font-semibold text-[#0F355D]">
            Current Consultation Room
          </h2>
          <span className="text-xs text-slate-500">Ready for Next Patient</span>
        </div>
        <EmptyState
          icon={Stethoscope}
          title="No patient currently in room"
          description={
            nextWaitingPatient
              ? `Next waiting: Token ${nextWaitingPatient.tokenNumber} (${
                  nextWaitingPatient.patientName || 'Outpatient'
                }).`
              : 'There are currently no waiting patients in your clinic queue.'
          }
          actionLabel={
            nextWaitingPatient
              ? `Call Token ${nextWaitingPatient.tokenNumber}`
              : undefined
          }
          onAction={
            nextWaitingPatient
              ? () => onUpdateStatus(nextWaitingPatient.id, 'CALLED')
              : undefined
          }
        />
      </div>
    );
  }

  const isMutating = mutatingQueueId === currentPatient.id;
  const permitted = getPermittedDoctorTransitions(currentPatient.status);
  const canStart = permitted.includes('IN_CONSULTATION') && !hasActiveConsultation;
  const canComplete = permitted.includes('COMPLETED');
  const canNoShow = permitted.includes('NO_SHOW');

  return (
    <>
      <div className="glass-panel rounded-3xl p-6">
        <div className="flex flex-col gap-3 border-b border-sky-100/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {currentPatient.status.toUpperCase() === 'IN_CONSULTATION'
                ? 'Active Consultation'
                : 'Called to Consultation Suite'}
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="font-mono text-2xl font-semibold tracking-tight text-[#0F355D] tabular-nums">
                {currentPatient.tokenNumber}
              </span>
              <StatusBadge
                status={mapQueueStatusToBadgeVariant(
                  currentPatient.status,
                  currentPatient.priority
                )}
              />
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Checked In</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">
              {formatTimeLabel(currentPatient.createdAt)}
            </p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Patient</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {currentPatient.patientName || 'Outpatient'}
            </dd>
            {currentPatient.patientId && (
              <dd className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                {currentPatient.patientId}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-slate-500">Care Priority</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-800">
              {currentPatient.priority || 'Standard'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Reason for Visit</dt>
            <dd className="mt-0.5 text-sm text-slate-700">
              {currentPatient.symptoms || 'General outpatient consultation'}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-sky-100/80 pt-5">
          {canStart && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() =>
                onUpdateStatus(currentPatient.id, 'IN_CONSULTATION')
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isMutating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>Begin Consultation</span>
            </button>
          )}

          {canComplete && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => onUpdateStatus(currentPatient.id, 'COMPLETED')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0F766E] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isMutating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Complete Visit</span>
            </button>
          )}

          {canNoShow && (
            <button
              type="button"
              disabled={isMutating}
              onClick={() => setConfirmNoShowEntry(currentPatient)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white/85 px-4 py-2.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <UserX className="h-4 w-4" />
              <span>Did Not Attend</span>
            </button>
          )}

          {currentPatient.status.toUpperCase() === 'WAITING' &&
            permitted.includes('CALLED') && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => onUpdateStatus(currentPatient.id, 'CALLED')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-white disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <BellRing className="h-4 w-4" />
                <span>Call Patient</span>
              </button>
            )}
        </div>
      </div>

      <ConfirmationDialog
        isOpen={Boolean(confirmNoShowEntry)}
        title="Mark patient as did not attend?"
        description={`Visit token ${
          confirmNoShowEntry?.tokenNumber || ''
        } will be closed and removed from the active consultation queue.`}
        confirmLabel="Confirm"
        variant="danger"
        isConfirming={mutatingQueueId === confirmNoShowEntry?.id}
        onConfirm={async () => {
          if (!confirmNoShowEntry) return;
          const targetId = confirmNoShowEntry.id;
          setConfirmNoShowEntry(null);
          await onUpdateStatus(targetId, 'NO_SHOW');
        }}
        onCancel={() => setConfirmNoShowEntry(null)}
      />
    </>
  );
}

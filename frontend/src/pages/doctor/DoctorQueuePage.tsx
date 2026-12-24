import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Play,
  RefreshCw,
  UserX,
} from 'lucide-react';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, type TableColumn } from '../../components/dashboard/DataTable';
import { DoctorAvailabilityToggle } from '../../components/dashboard/DoctorAvailabilityToggle';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDoctorPortal } from '../../hooks/useDoctorPortal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  getPermittedDoctorTransitions,
  mapQueueStatusToBadgeVariant,
  type QueueEntryRecord,
} from '../../services/queueService';
import { formatTimeLabel } from '../../utils/formatters';

type QueueFilterTab = 'active' | 'completed' | 'all';

export function DoctorQueuePage() {
  useDocumentTitle('Patient Queue');

  const {
    doctorProfile,
    queueEntries,
    summary,
    isLoading,
    isRefreshing,
    isTogglingAvailability,
    mutatingQueueId,
    error,
    actionError,
    connectionStatus,
    socketError,
    clearActionError,
    refresh,
    toggleAvailability,
    updatePatientQueueStatus,
  } = useDoctorPortal();

  const [filterTab, setFilterTab] = useState<QueueFilterTab>('active');
  const [noShowCandidate, setNoShowCandidate] =
    useState<QueueEntryRecord | null>(null);

  const filteredEntries = useMemo(() => {
    if (filterTab === 'active') {
      return queueEntries.filter((entry) => {
        const s = entry.status.toUpperCase();
        return (
          s === 'WAITING' || s === 'CALLED' || s === 'IN_CONSULTATION'
        );
      });
    }
    if (filterTab === 'completed') {
      return queueEntries.filter((entry) => {
        const s = entry.status.toUpperCase();
        return (
          s === 'COMPLETED' || s === 'CANCELLED' || s === 'NO_SHOW'
        );
      });
    }
    return queueEntries;
  }, [queueEntries, filterTab]);
  const nextWaitingPatient = useMemo(
    () =>
      queueEntries
        .filter((entry) => entry.status.toUpperCase() === 'WAITING')
        .sort(
          (left, right) =>
            (left.queuePosition ?? Number.MAX_SAFE_INTEGER) -
            (right.queuePosition ?? Number.MAX_SAFE_INTEGER)
        )[0],
    [queueEntries]
  );

  const columns: TableColumn<QueueEntryRecord>[] = [
    {
      key: 'tokenNumber',
      header: 'Token',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#0F355D]">
          {row.tokenNumber}
        </span>
      ),
    },
    {
      key: 'patientName',
      header: 'Patient',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">
            {row.patientName || 'Outpatient'}
          </p>
          {(row.patientAge !== undefined ||
            row.patientGender ||
            row.patientPhone) && (
            <p className="text-xs text-slate-500">
              {[
                row.patientAge !== undefined ? `${row.patientAge} years` : '',
                row.patientGender,
                row.patientPhone,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {row.symptoms && (
            <p className="text-xs text-slate-500">{row.symptoms}</p>
          )}
          {row.service && (
            <p className="text-xs font-medium text-[#0D9488]">{row.service}</p>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Checked In',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-600">
          {formatTimeLabel(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={mapQueueStatusToBadgeVariant(row.status, row.priority)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Consultation Actions',
      align: 'right',
      render: (row) => {
        const permitted = getPermittedDoctorTransitions(row.status);
        const isMutating = mutatingQueueId === row.id;

        if (permitted.length === 0) {
          return (
            <span className="text-xs text-slate-400">Closed</span>
          );
        }

        return (
          <div className="inline-flex flex-wrap items-center justify-end gap-2">
            {permitted.includes('CALLED') && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => updatePatientQueueStatus(row.id, 'CALLED')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
              >
                <BellRing className="h-3 w-3" />
                <span>Call</span>
              </button>
            )}
            {permitted.includes('IN_CONSULTATION') && (
              <button
                type="button"
                disabled={isMutating || summary.hasActiveConsultation}
                title={
                  summary.hasActiveConsultation
                    ? 'Complete the active consultation first'
                    : undefined
                }
                onClick={() =>
                  updatePatientQueueStatus(row.id, 'IN_CONSULTATION')
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F355D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0B2746] disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                <span>Begin</span>
              </button>
            )}
            {permitted.includes('COMPLETED') && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => updatePatientQueueStatus(row.id, 'COMPLETED')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0D9488] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Complete</span>
              </button>
            )}
            {permitted.includes('NO_SHOW') && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setNoShowCandidate(row)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                <UserX className="h-3 w-3" />
                <span>No-Show</span>
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consultation Queue"
        description={
          doctorProfile
            ? `${doctorProfile.name} · ${doctorProfile.specialization}`
            : 'Manage upcoming outpatient visits and consultation status.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (nextWaitingPatient) {
                void updatePatientQueueStatus(nextWaitingPatient.id, 'CALLED');
              }
            }}
            disabled={
              !nextWaitingPatient ||
              Boolean(mutatingQueueId) ||
              summary.hasActiveConsultation ||
              summary.calledCount > 0
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0B2746] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BellRing className="h-4 w-4" />
            Call Next Patient
          </button>
            <RealtimeStatusIndicator
              status={connectionStatus}
              error={socketError}
            />
            {doctorProfile && (
              <DoctorAvailabilityToggle
                isAvailable={doctorProfile.isAvailable}
                isUpdating={isTogglingAvailability}
                onToggle={toggleAvailability}
              />
            )}
            <button
              type="button"
              onClick={refresh}
              disabled={isLoading || isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/90 bg-white/85 px-3.5 py-2 text-sm font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  isRefreshing ? 'animate-spin text-[#0D9488]' : ''
                }`}
              />
              <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      {actionError && (
        <ErrorMessage
          title="Unable to update status"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      <DataTable
        title="Assigned Patient Queue"
        description="Patients checked in for your clinic session in arrival and priority order."
        columns={columns}
        data={filteredEntries}
        rowKey={(row) => row.id}
        isLoading={isLoading}
        error={error}
        onRetry={refresh}
        emptyTitle="No patients match this view"
        emptyDescription="Patient tokens for your clinic session will appear here as patients check in."
        headerActions={
          <div className="flex items-center gap-1 rounded-xl bg-sky-50/90 p-1">
            {(['active', 'completed', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                  filterTab === tab
                    ? 'bg-white text-[#0F355D] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        }
      />

      <ConfirmationDialog
        isOpen={Boolean(noShowCandidate)}
        title="Mark patient as did not attend?"
        description={`Visit token ${
          noShowCandidate?.tokenNumber || ''
        } will be closed from the active queue.`}
        confirmLabel="Confirm"
        variant="danger"
        isConfirming={mutatingQueueId === noShowCandidate?.id}
        onConfirm={async () => {
          if (!noShowCandidate) return;
          const targetId = noShowCandidate.id;
          setNoShowCandidate(null);
          await updatePatientQueueStatus(targetId, 'NO_SHOW');
        }}
        onCancel={() => setNoShowCandidate(null)}
      />
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  Clock,
  ListOrdered,
  Play,
  Radio,
  RefreshCw,
  Stethoscope,
  UserX,
} from 'lucide-react';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CurrentPatientCard } from '../../components/dashboard/CurrentPatientCard';
import { DataTable, type TableColumn } from '../../components/dashboard/DataTable';
import { DoctorAvailabilityToggle } from '../../components/dashboard/DoctorAvailabilityToggle';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { StatCard } from '../../components/dashboard/StatCard';
import { useDoctorPortal } from '../../hooks/useDoctorPortal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  getPermittedDoctorTransitions,
  mapQueueStatusToBadgeVariant,
  type QueueEntryRecord,
} from '../../services/queueService';
import { formatTimeLabel } from '../../utils/formatters';

type DashboardQueueFilter = 'active' | 'all';

export function DoctorDashboard() {
  useDocumentTitle('Consultation Desk');

  const {
    authUser,
    doctors,
    doctorProfile,
    queueEntries,
    summary,
    isLoading,
    isRefreshing,
    isTogglingAvailability,
    mutatingQueueId,
    error,
    actionError,
    lastSyncedAt,
    connectionStatus,
    socketError,
    lastRealtimeEvent,
    clearActionError,
    refresh,
    selectDoctorProfile,
    toggleAvailability,
    updatePatientQueueStatus,
  } = useDoctorPortal();

  const [queueFilter, setQueueFilter] = useState<DashboardQueueFilter>('active');
  const [noShowCandidate, setNoShowCandidate] =
    useState<QueueEntryRecord | null>(null);

  const nextWaiting =
    summary.upcomingPatients.find(
      (item) => item.status.toUpperCase() === 'WAITING'
    ) ?? null;

  const afterNextWaiting =
    summary.upcomingPatients.find(
      (item) =>
        item.status.toUpperCase() === 'WAITING' && item.id !== nextWaiting?.id
    ) ?? null;

  const consultationStatusLabel = !doctorProfile?.isAvailable
    ? 'Away / Unavailable'
    : summary.hasActiveConsultation
    ? 'In Consultation'
    : summary.currentFocusPatient
    ? 'Patient Called'
    : 'Ready for Next';

  const displayedQueue = useMemo(() => {
    if (queueFilter === 'active') {
      return queueEntries.filter((entry) => {
        const s = entry.status.toUpperCase();
        return s === 'WAITING' || s === 'CALLED' || s === 'IN_CONSULTATION';
      });
    }
    return queueEntries;
  }, [queueEntries, queueFilter]);

  const positionById = useMemo(() => {
    const map = new Map<string, number>();
    let pos = 1;
    for (const entry of queueEntries) {
      const s = entry.status.toUpperCase();
      if (s === 'WAITING' || s === 'CALLED' || s === 'IN_CONSULTATION') {
        map.set(entry.id, entry.queuePosition ?? pos);
        pos++;
      }
    }
    return map;
  }, [queueEntries]);

  const queueColumns: TableColumn<QueueEntryRecord>[] = [
    {
      key: 'position',
      header: 'Pos.',
      render: (row) => {
        const pos = positionById.get(row.id);
        return (
          <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
            {pos ? `#${pos}` : '—'}
          </span>
        );
      },
    },
    {
      key: 'tokenNumber',
      header: 'Token',
      render: (row) => (
        <span className="inline-flex items-center rounded-lg border border-sky-200/80 bg-[#EFF6FD] px-2.5 py-1 font-mono text-xs font-semibold text-[#0F355D]">
          {row.tokenNumber}
        </span>
      ),
    },
    {
      key: 'patientName',
      header: 'Patient',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">
            {row.patientName || 'Outpatient'}
          </p>
          <p className="truncate text-xs text-slate-500 tabular-nums">
            {formatTimeLabel(row.createdAt)}
            {row.symptoms ? ` · ${row.symptoms}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
            row.priority === 'URGENT' || row.priority === 'EMERGENCY'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-slate-200/80 bg-white/80 text-slate-600'
          }`}
        >
          {row.priority || 'Standard'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Consultation Status',
      render: (row) => (
        <StatusBadge
          status={mapQueueStatusToBadgeVariant(row.status, row.priority)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const permitted = getPermittedDoctorTransitions(row.status);
        const isMutating = mutatingQueueId === row.id;

        if (permitted.length === 0) {
          return <span className="text-xs text-slate-400">—</span>;
        }

        return (
          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                    ? 'Complete your active consultation first'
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
      <div className="glass-panel rounded-3xl p-6">
        <PageHeader
          title={
            doctorProfile
              ? `Dr. ${doctorProfile.name.replace(/^Dr\.\s*/i, '')}`
              : 'Physician Consultation Desk'
          }
          description={
            doctorProfile
              ? `${doctorProfile.specialization}${
                  doctorProfile.roomNumber
                    ? ` · Suite ${doctorProfile.roomNumber}`
                    : ''
                }${
                  lastSyncedAt
                    ? ` · Updated at ${formatTimeLabel(lastSyncedAt)}`
                    : ''
                }`
              : `${authUser?.name || 'Physician'} · Outpatient Care Workspace`
          }
          actions={
            <div className="flex flex-wrap items-center gap-3">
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
              <Link
                to="/doctor/queue"
                className="inline-flex items-center justify-center rounded-xl bg-[#0F355D] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap shrink-0"
              >
                Full Queue
              </Link>
            </div>
          }
        />
      </div>

      {error && (
        <ErrorMessage
          title="Unable to load consultation desk"
          message={error}
          onRetry={refresh}
        />
      )}

      {actionError && (
        <ErrorMessage
          title="Action not completed"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {isLoading ? (
        <div className="space-y-6">
          <LoadingSkeleton variant="stats" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <LoadingSkeleton variant="card" />
            </div>
            <div className="lg:col-span-5">
              <LoadingSkeleton variant="card" />
            </div>
          </div>
        </div>
      ) : !doctorProfile ? (
        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-base font-semibold text-[#0F355D]">
            Select Your Physician Profile
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Select your profile matching{' '}
            <span className="font-medium text-slate-900">
              {authUser?.email}
            </span>{' '}
            to open your outpatient consultation queue:
          </p>

          {doctors.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Stethoscope}
                title="No clinician profiles available"
                description="Please contact hospital administration if your physician profile has not been added yet."
                actionLabel="Retry Lookup"
                onAction={refresh}
              />
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {doctors.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => selectDoctorProfile(doc.id)}
                  className="flex flex-col justify-between rounded-2xl border border-sky-100 bg-white/75 p-4 text-left transition-all hover:border-[#0F355D] hover:bg-white"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {doc.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {doc.specialization}
                    </p>
                  </div>
                  <p className="mt-3 font-mono text-[11px] text-slate-500">
                    {doc.roomNumber ? `Suite ${doc.roomNumber}` : doc.department}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Consultation KPI Strip: Current, Next, Waiting Count & Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Consultation Status"
              value={consultationStatusLabel}
              subtitle={
                doctorProfile.roomNumber
                  ? `Suite ${doctorProfile.roomNumber}`
                  : doctorProfile.department
              }
              icon={Stethoscope}
              accent={summary.hasActiveConsultation ? 'teal' : 'navy'}
            />
            <StatCard
              title="Current Patient"
              value={summary.currentFocusPatient?.tokenNumber || '—'}
              subtitle={
                summary.currentFocusPatient
                  ? summary.currentFocusPatient.patientName || 'Outpatient'
                  : 'No patient in room'
              }
              icon={CheckCircle2}
              accent="teal"
            />
            <StatCard
              title="Next Patient"
              value={nextWaiting?.tokenNumber || '—'}
              subtitle={
                nextWaiting
                  ? nextWaiting.patientName || 'Waiting in lounge'
                  : 'Queue clear'
              }
              icon={BellRing}
              accent="navy"
            />
            <StatCard
              title="Patients Waiting"
              value={summary.waitingCount}
              subtitle={`${summary.calledCount} called · ${summary.completedCount} completed`}
              icon={Clock}
              accent="amber"
            />
          </div>

          {/* Primary Consultation Focus: Current Patient + Next Patient */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <CurrentPatientCard
                currentPatient={summary.currentFocusPatient}
                nextWaitingPatient={nextWaiting}
                hasActiveConsultation={summary.hasActiveConsultation}
                mutatingQueueId={mutatingQueueId}
                onUpdateStatus={updatePatientQueueStatus}
              />
            </div>

            {/* Dedicated Next Patient Spotlight */}
            <div className="glass-panel flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-3 border-b border-sky-100/80 pb-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Up Next in Queue
                    </p>
                    <h2 className="mt-0.5 text-base font-semibold text-[#0F355D]">
                      Next Patient
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3 py-1 text-xs font-semibold text-amber-800 tabular-nums">
                    <ListOrdered className="h-3.5 w-3.5" />
                    <span>{summary.waitingCount} waiting</span>
                  </span>
                </div>

                {nextWaiting ? (
                  <div className="mt-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="rounded-2xl bg-[#0F355D] px-3.5 py-2 font-mono text-xl font-bold text-white tabular-nums">
                          {nextWaiting.tokenNumber}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-slate-900">
                            {nextWaiting.patientName || 'Outpatient'}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Checked in {formatTimeLabel(nextWaiting.createdAt)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        status={mapQueueStatusToBadgeVariant(
                          nextWaiting.status,
                          nextWaiting.priority
                        )}
                      />
                    </div>

                    <div className="glass-subtle rounded-2xl p-3.5 text-xs text-slate-700">
                      <span className="font-medium text-[#0F355D]">
                        Visit Reason:{' '}
                      </span>
                      <span>
                        {nextWaiting.symptoms || 'General outpatient consultation'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={mutatingQueueId === nextWaiting.id}
                        onClick={() =>
                          updatePatientQueueStatus(nextWaiting.id, 'CALLED')
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F355D] px-4 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:opacity-60"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>Call Next Patient</span>
                      </button>
                      {!summary.hasActiveConsultation && (
                        <button
                          type="button"
                          disabled={mutatingQueueId === nextWaiting.id}
                          onClick={() =>
                            updatePatientQueueStatus(
                              nextWaiting.id,
                              'IN_CONSULTATION'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-[#EFFCF9] px-4 py-2.5 text-xs font-medium text-[#0F766E] transition-colors hover:bg-white disabled:opacity-60"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Begin Consultation</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      No patients waiting right now
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      New front-desk check-ins will appear here automatically.
                    </p>
                  </div>
                )}
              </div>

              {afterNextWaiting && (
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-sky-100/80 pt-3.5 text-xs text-slate-500">
                  <span>Following after:</span>
                  <span className="font-medium text-[#0F355D]">
                    <span className="font-mono font-semibold">
                      {afterNextWaiting.tokenNumber}
                    </span>{' '}
                    · {afterNextWaiting.patientName || 'Outpatient'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Queue & Secondary Clinic Details */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <DataTable
                title="Upcoming Queue"
                description="Live patient order, priority, and consultation status controls."
                columns={queueColumns}
                data={displayedQueue}
                rowKey={(row) => row.id}
                emptyTitle={
                  queueFilter === 'active'
                    ? 'No active patients waiting'
                    : 'No patient visits recorded'
                }
                emptyDescription="Patients checked in for your clinic session will appear here in priority order."
                headerActions={
                  <div className="flex items-center gap-1 rounded-xl bg-sky-50/90 p-1">
                    <button
                      type="button"
                      onClick={() => setQueueFilter('active')}
                      className={`rounded-lg px-3 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                        queueFilter === 'active'
                          ? 'bg-white text-[#0F355D] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueueFilter('all')}
                      className={`rounded-lg px-3 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                        queueFilter === 'all'
                          ? 'bg-white text-[#0F355D] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All
                    </button>
                  </div>
                }
              />
            </div>

            {/* Right Column: Physician Details + Queue Breakdown + Live Updates */}
            <div className="space-y-6 lg:col-span-4">
              <div className="glass-card rounded-3xl p-6">
                <div className="flex items-start justify-between gap-3 border-b border-sky-100/80 pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#0F355D]">
                      Physician Profile
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Your clinic assignment &amp; consultation suite
                    </p>
                  </div>
                  <Link
                    to="/doctor/profile"
                    className="text-xs font-medium text-[#0F355D] hover:underline whitespace-nowrap"
                  >
                    Full Profile
                  </Link>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Name</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {doctorProfile.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Specialty</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {doctorProfile.specialization}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Department</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {doctorProfile.department}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Consultation Suite</dt>
                    <dd className="mt-0.5 truncate font-mono text-xs text-slate-700">
                      {doctorProfile.roomNumber
                        ? `Suite ${doctorProfile.roomNumber}`
                        : doctorProfile.id}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="glass-card rounded-3xl p-6">
                <h2 className="text-base font-semibold text-[#0F355D]">
                  Session Summary
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Patient status across today&apos;s consultation list
                </p>

                <dl className="mt-4 divide-y divide-sky-100/70 text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">Waiting in Lounge</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {summary.waitingCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">Called to Room</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {summary.calledCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">In Consultation</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {summary.hasActiveConsultation ? 1 : 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">Completed</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {summary.completedCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">Cancelled / Did Not Attend</dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {summary.cancelledOrNoShowCount}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="glass-card rounded-3xl p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8FBF6] text-[#0D9488]">
                    <Radio className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#0F355D]">
                        Live Clinic Sync
                      </h3>
                      <RealtimeStatusIndicator
                        status={connectionStatus}
                        error={socketError}
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      Front-desk check-ins and room status updates synchronize
                      automatically with your consultation desk.
                    </p>
                    {socketError && (
                      <p className="mt-1.5 text-xs text-rose-700">
                        {socketError}
                      </p>
                    )}
                    {lastRealtimeEvent && (
                      <p className="mt-2 text-xs text-slate-500 tabular-nums">
                        Last update received at{' '}
                        {formatTimeLabel(lastRealtimeEvent.receivedAt)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmationDialog
        isOpen={Boolean(noShowCandidate)}
        title="Mark patient as did not attend?"
        description={`Visit token ${
          noShowCandidate?.tokenNumber || ''
        } will be closed and removed from your active queue.`}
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

export const DoctorDashboardPage = DoctorDashboard;
export default DoctorDashboard;

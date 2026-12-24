import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  ListOrdered,
  RefreshCw,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, type TableColumn } from '../../components/dashboard/DataTable';
import { DoctorAvailabilityToggle } from '../../components/dashboard/DoctorAvailabilityToggle';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { StatCard } from '../../components/dashboard/StatCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useStaffPortal } from '../../hooks/useStaffPortal';
import {
  mapQueueStatusToBadgeVariant,
  type QueueEntryRecord,
} from '../../services/queueService';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

type RecentActivityRow = QueueEntryRecord & { resolvedDoctorName: string };

export function StaffDashboardPage() {
  useDocumentTitle('Care Coordination Desk');
  const navigate = useNavigate();

  const {
    doctors,
    queuesByDoctor,
    sessionPatients,
    overview,
    isLoading,
    isRefreshing,
    togglingDoctorId,
    error,
    actionError,
    lastSyncedAt,
    connectionStatus,
    socketError,
    clearActionError,
    refresh,
    updateDoctorAvailability,
  } = useStaffPortal();

  const recentColumns: TableColumn<RecentActivityRow>[] = [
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
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">
            {row.patientName || 'Outpatient'}
          </p>
          {row.patientId && (
            <p className="truncate font-mono text-[11px] text-slate-500">
              {row.patientId}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'doctor',
      header: 'Physician',
      render: (row) => (
        <span className="text-slate-700">{row.resolvedDoctorName}</span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => (
        <span className="text-xs text-slate-600">
          {row.priority || '—'}
        </span>
      ),
    },
    {
      key: 'wait',
      header: 'Est. Wait',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-600">
          {row.predictedWaitMinutes !== undefined &&
          row.predictedWaitMinutes !== null
            ? formatWaitDuration(row.predictedWaitMinutes)
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (row) => (
        <StatusBadge
          status={mapQueueStatusToBadgeVariant(row.status, row.priority)}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-3xl p-6">
        <PageHeader
          title="Care Coordination Desk"
          description={
            lastSyncedAt
              ? `Outpatient reception, patient check-in, and physician schedules · Updated at ${formatTimeLabel(
                  lastSyncedAt
                )}`
              : 'Outpatient reception, patient check-in, and physician schedules.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <RealtimeStatusIndicator
                status={connectionStatus}
                error={socketError}
              />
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
                to="/staff/patients"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white/85 px-3.5 py-2 text-sm font-medium text-[#0F355D] transition-colors hover:bg-white whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                <span>Register Patient</span>
              </Link>
              <Link
                to="/staff/queue"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap shrink-0"
              >
                <ListOrdered className="h-4 w-4" />
                <span>Live Queue</span>
              </Link>
            </div>
          }
        />
      </div>

      {error && (
        <ErrorMessage
          title="Unable to sync clinic overview"
          message={error}
          onRetry={refresh}
        />
      )}

      {actionError && (
        <ErrorMessage
          title="Action could not be completed"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {isLoading ? (
        <div className="space-y-6">
          <LoadingSkeleton variant="stats" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <LoadingSkeleton variant="card" />
            </div>
            <div className="lg:col-span-6">
              <LoadingSkeleton variant="card" />
            </div>
          </div>
          <LoadingSkeleton variant="table" rows={4} />
        </div>
      ) : (
        <>
          {/* Overview Statistics Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Active Visits"
              value={overview.totalActiveQueue}
              subtitle={`${overview.waitingTotal} waiting · ${overview.inConsultationTotal} in room`}
              icon={Users}
              accent="navy"
            />
            <StatCard
              title="Physicians On Duty"
              value={`${overview.availableDoctorsCount} / ${overview.totalDoctorsCount}`}
              subtitle="Open for outpatient check-ins"
              icon={Stethoscope}
              accent="teal"
            />
            <StatCard
              title="Completed Today"
              value={overview.completedTotal}
              subtitle="Across active consultation rooms"
              icon={CheckCircle2}
              accent="slate"
            />
            <StatCard
              title="Desk Check-Ins"
              value={sessionPatients.length}
              subtitle="Patients assisted this session"
              icon={Activity}
              accent="amber"
            />
          </div>

          {/* Walk-In Welcome Shortcut */}
          <div className="glass-card flex flex-col gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EBF5FF] text-[#0F355D]">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#0F355D]">
                  Walk-In Registration &amp; Queue Placement
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Register arriving patients at the welcome desk and assign them
                  smoothly to an available specialist.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/staff/patients')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F355D] px-4 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap"
              >
                <span>Register Patient</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/staff/queue')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white/85 px-4 py-2.5 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white whitespace-nowrap"
              >
                <span>Add to Queue</span>
              </button>
            </div>
          </div>

          {/* Doctor Availability Overview + Queue Overview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-card overflow-hidden rounded-3xl lg:col-span-6">
              <div className="flex items-center justify-between border-b border-sky-100/80 px-6 py-4.5">
                <div>
                  <h2 className="text-base font-semibold text-[#0F355D]">
                    Physician Availability
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Manage consultation availability across hospital suites
                  </p>
                </div>
                <Link
                  to="/staff/doctors"
                  className="text-xs font-medium text-[#0F355D] hover:underline whitespace-nowrap"
                >
                  View All
                </Link>
              </div>

              {doctors.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Stethoscope}
                    title="No physicians currently listed"
                    description="Clinicians registered with the hospital will appear here."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-sky-100/70">
                  {doctors.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {doc.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {doc.specialization}
                          {doc.roomNumber ? ` · Suite ${doc.roomNumber}` : ''}
                        </p>
                      </div>
                      <DoctorAvailabilityToggle
                        isAvailable={doc.isAvailable}
                        isUpdating={togglingDoctorId === doc.id}
                        onToggle={() =>
                          updateDoctorAvailability(doc.id, !doc.isAvailable)
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="glass-card overflow-hidden rounded-3xl lg:col-span-6">
              <div className="flex items-center justify-between border-b border-sky-100/80 px-6 py-4.5">
                <div>
                  <h2 className="text-base font-semibold text-[#0F355D]">
                    Clinic Queue Overview
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Current patient load across active consultation rooms
                  </p>
                </div>
                <Link
                  to="/staff/queue"
                  className="text-xs font-medium text-[#0F355D] hover:underline whitespace-nowrap"
                >
                  Live Queue
                </Link>
              </div>

              {doctors.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Clock}
                    title="No clinic queues active"
                    description="Room queue totals appear once physicians are on duty."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-sky-100/70">
                  {doctors.map((doc) => {
                    const list = queuesByDoctor[doc.id] || [];
                    const waiting = list.filter(
                      (i) => i.status.toUpperCase() === 'WAITING'
                    ).length;
                    const called = list.filter(
                      (i) => i.status.toUpperCase() === 'CALLED'
                    ).length;
                    const active = list.filter(
                      (i) => i.status.toUpperCase() === 'IN_CONSULTATION'
                    ).length;
                    const completed = list.filter(
                      (i) => i.status.toUpperCase() === 'COMPLETED'
                    ).length;

                    return (
                      <li
                        key={doc.id}
                        className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {doc.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {waiting} waiting · {called} called · {active} in
                            room · {completed} completed
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/staff/queue?doctorId=${doc.id}`)
                          }
                          className="self-start rounded-xl border border-sky-200 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white sm:self-center whitespace-nowrap"
                        >
                          Manage Queue
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Recent Queue Activity */}
          <DataTable
            title="Recent Clinic Activity"
            description="Latest outpatient check-ins and room movements across physicians."
            columns={recentColumns}
            data={overview.recentActivity}
            rowKey={(row) => row.id}
            emptyTitle="No clinic activity yet"
            emptyDescription="Patient check-ins and consultations will appear here in real time."
            emptyActionLabel="Add Patient to Queue"
            onEmptyAction={() => navigate('/staff/queue')}
          />

          {/* Clear Scope Note */}
          <div className="glass-subtle flex items-start gap-3 rounded-2xl p-4 text-xs leading-relaxed text-[#0F355D]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
            <div>
              <span className="font-semibold">Hospital Directory Scope:</span>{' '}
              Counts above reflect live physician queues and patients checked in
              during this desk session. Full hospital-wide patient directory search
              and historical trend reports await connection to the central archive service.
            </div>
          </div>
        </>
      )}
    </div>
  );
}

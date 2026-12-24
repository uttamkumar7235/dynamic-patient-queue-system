import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BellRing,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ListOrdered,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Stethoscope,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, type TableColumn } from '../../components/dashboard/DataTable';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { StatCard } from '../../components/dashboard/StatCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useStaffPortal } from '../../hooks/useStaffPortal';
import type { DoctorRecord } from '../../services/doctorService';
import {
  getPermittedStaffTransitions,
  mapQueueStatusToBadgeVariant,
  type BackendQueueStatus,
  type QueueEntryRecord,
} from '../../services/queueService';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

interface ConfirmTransitionState {
  entry: QueueEntryRecord;
  nextStatus: BackendQueueStatus;
}

type LiveQueueRow = QueueEntryRecord & {
  resolvedDoctorName: string;
  resolvedDoctorSpecialty?: string;
  resolvedRoomNumber?: string;
  computedPosition?: number;
};

export function StaffQueuePage() {
  useDocumentTitle('Live Queue');
  const [searchParams] = useSearchParams();

  const {
    doctors,
    queuesByDoctor,
    predictionsByQueueId,
    predictionLoadingIds,
    predictionErrorsById,
    sessionPatients,
    overview,
    isLoading,
    isRefreshing,
    isMutating,
    mutatingQueueId,
    error,
    actionError,
    lastSyncedAt,
    connectionStatus,
    socketError,
    clearActionError,
    refresh,
    lookupPatientById,
    addPatientToQueue,
    updateQueueStatus,
    fetchPredictionForQueueEntry,
  } = useStaffPortal();

  const initialDoctorParam = searchParams.get('doctorId') || '';
  const initialPatientParam = searchParams.get('patientId') || '';

  // Monitor filter ('ALL' shows all physicians simultaneously; specific doctorId filters to that room)
  const [doctorFilter, setDoctorFilter] = useState<string>(
    initialDoctorParam || 'ALL'
  );
  const [statusFilter, setStatusFilter] = useState<'active' | 'waiting' | 'all'>(
    'active'
  );
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'URGENT'>('ALL');
  const [isCheckInOpen, setIsCheckInOpen] = useState<boolean>(
    Boolean(initialPatientParam)
  );

  // Check-in form state
  const [formDoctorId, setFormDoctorId] = useState(initialDoctorParam);
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientParam);
  const [lookupPatientIdInput, setLookupPatientIdInput] = useState('');
  const [priorityInput, setPriorityInput] = useState('');
  const [symptomsInput, setSymptomsInput] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [serviceInput, setServiceInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [issuedTicket, setIssuedTicket] = useState<{
    tokenNumber: string;
    position: number | null;
    doctorName: string;
  } | null>(null);

  const [confirmTransition, setConfirmTransition] =
    useState<ConfirmTransitionState | null>(null);

  const attemptedPredictionIdsRef = useRef<Set<string>>(new Set());

  const formDepartments = useMemo(
    () => [...new Set(doctors.map((doctor) => doctor.department).filter(Boolean))].sort(),
    [doctors]
  );
  const formDoctors = departmentFilter
    ? doctors.filter((doctor) => doctor.department === departmentFilter)
    : doctors;
  const requestedFormDoctorId =
    formDoctorId || (doctorFilter !== 'ALL' ? doctorFilter : '');
  const effectiveFormDoctorId =
    formDoctors.find((doctor) => doctor.id === requestedFormDoctorId)?.id ??
    formDoctors.find((doctor) => doctor.isAvailable)?.id ??
    formDoctors[0]?.id ??
    '';
  const selectedFormDoctor = formDoctors.find(
    (doctor) => doctor.id === effectiveFormDoctorId
  );
  const effectiveService =
    serviceInput && selectedFormDoctor?.services.includes(serviceInput)
      ? serviceInput
      : selectedFormDoctor?.services[0] ?? '';
  const effectivePatientId = selectedPatientId || sessionPatients[0]?.id || '';

  useEffect(() => {
    if (initialDoctorParam) {
      setDoctorFilter(initialDoctorParam);
      setFormDoctorId(initialDoctorParam);
    }
  }, [initialDoctorParam]);

  useEffect(() => {
    if (initialPatientParam) {
      setSelectedPatientId(initialPatientParam);
      setIsCheckInOpen(true);
    }
  }, [initialPatientParam]);

  const doctorById = useMemo(() => {
    const map = new Map<string, DoctorRecord>();
    for (const doc of doctors) {
      map.set(doc.id, doc);
    }
    return map;
  }, [doctors]);

  // Flatten queues across selected physician(s) with per-doctor active positions
  const allScopedEntries = useMemo<LiveQueueRow[]>(() => {
    const doctorIds =
      doctorFilter === 'ALL'
        ? doctors.map((d) => d.id)
        : [doctorFilter];

    const rows: LiveQueueRow[] = [];
    for (const docId of doctorIds) {
      const list = queuesByDoctor[docId] || [];
      const doc = doctorById.get(docId);
      let activePos = 1;

      for (const entry of list) {
        const s = entry.status.toUpperCase();
        const isActive =
          s === 'WAITING' || s === 'CALLED' || s === 'IN_CONSULTATION';
        const computedPosition = isActive
          ? entry.queuePosition ?? activePos++
          : undefined;

        rows.push({
          ...entry,
          doctorId: entry.doctorId || docId,
          resolvedDoctorName: entry.doctorName || doc?.name || 'Clinician',
          resolvedDoctorSpecialty: doc?.specialization,
          resolvedRoomNumber: doc?.roomNumber,
          computedPosition,
        });
      }
    }

    // Prioritize active visits (In Consultation / Called first, then Urgent, then position/time)
    const statusWeight = (status: string): number => {
      const s = status.toUpperCase();
      if (s === 'IN_CONSULTATION') return 0;
      if (s === 'CALLED') return 1;
      if (s === 'WAITING') return 2;
      return 3;
    };

    return rows.sort((a, b) => {
      const sw = statusWeight(a.status) - statusWeight(b.status);
      if (sw !== 0) return sw;
      const aUrgent =
        a.priority === 'URGENT' || a.priority === 'EMERGENCY' ? 0 : 1;
      const bUrgent =
        b.priority === 'URGENT' || b.priority === 'EMERGENCY' ? 0 : 1;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      const pA = a.computedPosition ?? 999;
      const pB = b.computedPosition ?? 999;
      if (pA !== pB) return pA - pB;
      return (
        new Date(a.createdAt || 0).getTime() -
        new Date(b.createdAt || 0).getTime()
      );
    });
  }, [doctorFilter, doctors, queuesByDoctor, doctorById]);

  const displayedQueue = useMemo(() => {
    return allScopedEntries.filter((item) => {
      const s = item.status.toUpperCase();
      if (statusFilter === 'active') {
        if (s !== 'WAITING' && s !== 'CALLED' && s !== 'IN_CONSULTATION') {
          return false;
        }
      } else if (statusFilter === 'waiting') {
        if (s !== 'WAITING') return false;
      }

      if (priorityFilter === 'URGENT') {
        if (item.priority !== 'URGENT' && item.priority !== 'EMERGENCY') {
          return false;
        }
      }

      return true;
    });
  }, [allScopedEntries, statusFilter, priorityFilter]);

  // Fetch ML waiting-time predictions from GET /api/queue/:id/prediction for visible waiting/called rows
  useEffect(() => {
    const candidates = displayedQueue.filter((item) => {
      const s = item.status.toUpperCase();
      return (
        (s === 'WAITING' || s === 'CALLED') &&
        (item.predictedWaitMinutes === null ||
          item.predictedWaitMinutes === undefined) &&
        !predictionsByQueueId[item.id] &&
        !predictionLoadingIds[item.id] &&
        !predictionErrorsById[item.id] &&
        !attemptedPredictionIdsRef.current.has(item.id)
      );
    });

    for (const entry of candidates.slice(0, 8)) {
      attemptedPredictionIdsRef.current.add(entry.id);
      void fetchPredictionForQueueEntry(entry.id);
    }
  }, [
    displayedQueue,
    predictionsByQueueId,
    predictionLoadingIds,
    predictionErrorsById,
    fetchPredictionForQueueEntry,
  ]);

  const handleLookupPatientForQueue = async () => {
    setFormError(null);
    if (!lookupPatientIdInput.trim()) {
      setFormError('Please enter a Hospital Patient ID to look up.');
      return;
    }
    try {
      const found = await lookupPatientById(lookupPatientIdInput.trim());
      setSelectedPatientId(found.id);
      setLookupPatientIdInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to find that Patient ID.'
      );
    }
  };

  const handleAddPatientToQueue = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIssuedTicket(null);

    if (!effectivePatientId) {
      setFormError(
        'Please select a patient from the session list or look up a Patient ID first.'
      );
      return;
    }
    if (!effectiveFormDoctorId) {
      setFormError('Please select a physician for this consultation.');
      return;
    }
    if (selectedFormDoctor?.services.length && !effectiveService) {
      setFormError('Please select a service for this consultation.');
      return;
    }

    try {
      const created = await addPatientToQueue({
        patientId: effectivePatientId,
        doctorId: effectiveFormDoctorId,
        service: effectiveService || undefined,
        priority: priorityInput || undefined,
        symptoms: symptomsInput.trim() || undefined,
      });

      const doc = doctorById.get(effectiveFormDoctorId);
      const updatedList = queuesByDoctor[effectiveFormDoctorId] || [];
      const activePos =
        created.queuePosition ??
        (() => {
          const idx = updatedList.findIndex((i) => i.id === created.id);
          return idx >= 0 ? idx + 1 : 1;
        })();

      setIssuedTicket({
        tokenNumber: created.tokenNumber,
        position: activePos,
        doctorName: doc?.name || 'Assigned Physician',
      });
      setSymptomsInput('');
      setPriorityInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to add patient to queue.'
      );
    }
  };

  const queueColumns: TableColumn<LiveQueueRow>[] = [
    {
      key: 'position',
      header: 'Pos.',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
          {row.computedPosition ? `#${row.computedPosition}` : '—'}
        </span>
      ),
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
      key: 'doctor',
      header: 'Doctor Assignment',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-800">
            {row.resolvedDoctorName}
          </p>
          {(row.resolvedDoctorSpecialty || row.resolvedRoomNumber || row.service) && (
            <p className="truncate text-xs text-slate-500">
              {row.resolvedDoctorSpecialty || 'Outpatient'}
              {row.service ? ` · ${row.service}` : ''}
              {row.resolvedRoomNumber ? ` · Suite ${row.resolvedRoomNumber}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => {
        const isUrgent =
          row.priority === 'URGENT' || row.priority === 'EMERGENCY';
        return (
          <span
            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              isUrgent
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-slate-200/80 bg-white/80 text-slate-600'
            }`}
          >
            {row.priority === 'URGENT'
              ? 'Urgent'
              : row.priority === 'NORMAL'
              ? 'Standard'
              : row.priority || '—'}
          </span>
        );
      },
    },
    {
      key: 'waitTime',
      header: 'Estimated Wait',
      render: (row) => {
        const isRowLoading = Boolean(predictionLoadingIds[row.id]);
        const waitVal =
          row.predictedWaitMinutes ??
          predictionsByQueueId[row.id]?.predictedWaitMinutes ??
          null;
        const predErr = predictionErrorsById[row.id];
        const statusUpper = row.status.toUpperCase();
        const isActive = statusUpper === 'WAITING' || statusUpper === 'CALLED';

        if (statusUpper === 'IN_CONSULTATION') {
          return (
            <span className="text-xs font-medium text-[#0D9488]">
              In Room
            </span>
          );
        }

        if (isRowLoading) {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="h-3 w-3 animate-spin text-[#0D9488]" />
              <span>Checking...</span>
            </span>
          );
        }

        if (waitVal !== null && waitVal !== undefined) {
          return (
            <span className="inline-flex items-center gap-1 font-medium text-[#0F355D] tabular-nums text-xs">
              <Clock className="h-3 w-3 text-[#0D9488]" />
              <span>{formatWaitDuration(waitVal)}</span>
            </span>
          );
        }

        if (predErr) {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-700">
              <span title={predErr}>Unavailable</span>
              {isActive && (
                <button
                  type="button"
                  onClick={() => {
                    attemptedPredictionIdsRef.current.delete(row.id);
                    void fetchPredictionForQueueEntry(row.id);
                  }}
                  title="Retry wait estimate"
                  aria-label={`Retry wait estimate for ${row.tokenNumber}`}
                  className="rounded p-0.5 text-slate-500 hover:bg-sky-50 hover:text-[#0F355D]"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              )}
            </span>
          );
        }

        return <span className="tabular-nums text-xs text-slate-400">—</span>;
      },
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
      header: 'Status Controls',
      align: 'right',
      render: (row) => {
        const permitted = getPermittedStaffTransitions(row.status);
        const isRowMutating = mutatingQueueId === row.id;

        if (permitted.length === 0) {
          return <span className="text-xs text-slate-400">Closed</span>;
        }

        return (
          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
            {permitted.includes('CALLED') && (
              <button
                type="button"
                disabled={isRowMutating}
                onClick={() => updateQueueStatus(row.doctorId, row.id, 'CALLED')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
              >
                <BellRing className="h-3 w-3" />
                <span>Call</span>
              </button>
            )}
            {permitted.includes('IN_CONSULTATION') && (
              <button
                type="button"
                disabled={isRowMutating}
                onClick={() =>
                  updateQueueStatus(row.doctorId, row.id, 'IN_CONSULTATION')
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F355D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0B2746] disabled:opacity-60"
              >
                <Play className="h-3 w-3" />
                <span>Begin</span>
              </button>
            )}
            {permitted.includes('COMPLETED') && (
              <button
                type="button"
                disabled={isRowMutating}
                onClick={() =>
                  updateQueueStatus(row.doctorId, row.id, 'COMPLETED')
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0D9488] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0F766E] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Complete</span>
              </button>
            )}
            {permitted.includes('NO_SHOW') && (
              <button
                type="button"
                disabled={isRowMutating}
                onClick={() =>
                  setConfirmTransition({ entry: row, nextStatus: 'NO_SHOW' })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                <UserX className="h-3 w-3" />
                <span>No-Show</span>
              </button>
            )}
            {permitted.includes('CANCELLED') && (
              <button
                type="button"
                disabled={isRowMutating}
                onClick={() =>
                  setConfirmTransition({ entry: row, nextStatus: 'CANCELLED' })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
              >
                <XCircle className="h-3 w-3" />
                <span>Cancel</span>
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
          title="Live Queue"
          description={
            lastSyncedAt
              ? `Real-time patient tokens, doctor assignments, estimated wait times, and status controls · Updated at ${formatTimeLabel(
                  lastSyncedAt
                )}`
              : 'Real-time patient tokens, doctor assignments, estimated wait times, and status controls.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <RealtimeStatusIndicator
                status={connectionStatus}
                error={socketError}
              />
              <button
                type="button"
                onClick={() => setIsCheckInOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F355D] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Add to Queue</span>
                {isCheckInOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <Link
                to="/staff/patients"
                className="rounded-xl border border-sky-200 bg-white/85 px-3.5 py-2 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white whitespace-nowrap"
              >
                Register Patient
              </Link>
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
      </div>

      {/* Live Queue Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Active in Queue"
          value={overview.totalActiveQueue}
          subtitle="Across all consultation rooms"
          icon={ListOrdered}
          accent="navy"
        />
        <StatCard
          title="People Waiting"
          value={overview.waitingTotal}
          subtitle={`${overview.calledTotal} currently called`}
          icon={Users}
          accent="amber"
        />
        <StatCard
          title="In Consultation"
          value={overview.inConsultationTotal}
          subtitle={`${overview.completedTotal} completed today`}
          icon={Clock}
          accent="teal"
        />
        <StatCard
          title="Doctors On Duty"
          value={`${overview.availableDoctorsCount} / ${overview.totalDoctorsCount}`}
          subtitle="Available for assignments"
          icon={Stethoscope}
          accent="slate"
        />
      </div>

      {error && (
        <ErrorMessage
          title="Unable to load live queue"
          message={error}
          onRetry={refresh}
        />
      )}

      {actionError && (
        <ErrorMessage
          title="Queue update failed"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {issuedTicket && (
        <div className="flex flex-col gap-2 rounded-2xl border border-teal-200 bg-[#EFFCF9]/90 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#0F355D]">
              Patient checked in with {issuedTicket.doctorName}
            </p>
            <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
              Visit Token:{' '}
              <span className="font-mono font-semibold text-[#0F355D]">
                {issuedTicket.tokenNumber}
              </span>
              {issuedTicket.position !== null
                ? ` · Queue Position #${issuedTicket.position}`
                : ''}
            </p>
          </div>
        </div>
      )}

      {/* Expandable Check-In / Queue Assignment Panel */}
      {isCheckInOpen && (
        <div className="glass-panel rounded-3xl p-6">
          <div className="flex items-center justify-between gap-3 border-b border-sky-100/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8FBF6] text-[#0D9488]">
                <CalendarPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#0F355D]">
                  Check In Patient to Live Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Select a patient and doctor to issue a visit token and priority
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsCheckInOpen(false)}
              className="rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white"
            >
              Hide
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleAddPatientToQueue} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-4">
                <label
                  htmlFor="queue-select-patient"
                  className="block text-xs font-medium text-slate-700"
                >
                  Patient
                </label>
                <select
                  id="queue-select-patient"
                  value={effectivePatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  {sessionPatients.length === 0 ? (
                    <option value="">
                      No session patients — look up or register
                    </option>
                  ) : (
                    sessionPatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.phone || p.id})
                      </option>
                    ))
                  )}
                </select>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={lookupPatientIdInput}
                    onChange={(e) => setLookupPatientIdInput(e.target.value)}
                    placeholder="Or enter Hospital Patient ID"
                    className="flex-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#0F355D] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={handleLookupPatientForQueue}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white/85 px-3 py-2 text-xs font-medium text-[#0F355D] hover:bg-white whitespace-nowrap"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Find</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="queue-select-department"
                  className="block text-xs font-medium text-slate-700"
                >
                  Department
                </label>
                <select
                  id="queue-select-department"
                  value={departmentFilter}
                  onChange={(event) => {
                    const department = event.target.value;
                    const firstDoctor = doctors.find(
                      (doctor) =>
                        (!department || doctor.department === department) &&
                        doctor.isAvailable
                    );
                    setDepartmentFilter(department);
                    setFormDoctorId(firstDoctor?.id ?? '');
                    setServiceInput(firstDoctor?.services[0] ?? '');
                  }}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  <option value="">All</option>
                  {formDepartments.map((department) => (
                    <option key={department} value={department}>{department}</option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <label
                  htmlFor="queue-select-doctor"
                  className="block text-xs font-medium text-slate-700"
                >
                  Assigned Physician
                </label>
                <select
                  id="queue-select-doctor"
                  value={effectiveFormDoctorId}
                  onChange={(e) => {
                    const doctor = formDoctors.find((item) => item.id === e.target.value);
                    setFormDoctorId(e.target.value);
                    setServiceInput(doctor?.services[0] ?? '');
                  }}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  {formDoctors.length === 0 ? (
                    <option value="">No physicians available</option>
                  ) : (
                    formDoctors.map((doc) => (
                      <option key={doc.id} value={doc.id} disabled={!doc.isAvailable}>
                        {doc.name} — {doc.specialization} (
                        {doc.isAvailable ? 'Available' : 'Away'})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-2 lg:col-span-3">
                <label
                  htmlFor="queue-select-priority"
                  className="block text-xs font-medium text-slate-700"
                >
                  Visit Priority (Optional)
                </label>
                <select
                  id="queue-select-priority"
                  value={priorityInput}
                  onChange={(e) => setPriorityInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  <option value="">Clinic Default</option>
                  <option value="NORMAL">Standard</option>
                  <option value="URGENT">Urgent Care</option>
                </select>
              </div>
            </div>

            {selectedFormDoctor?.services.length ? (
              <label
                htmlFor="queue-select-service"
                className="block max-w-sm text-xs font-medium text-slate-700"
              >
                Service
                <select
                  id="queue-select-service"
                  value={effectiveService}
                  onChange={(event) => setServiceInput(event.target.value)}
                  required
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  {selectedFormDoctor.services.map((service) => (
                    <option key={service} value={service}>{service}</option>
                  ))}
                </select>
              </label>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={symptomsInput}
                onChange={(e) => setSymptomsInput(e.target.value)}
                placeholder="Visit notes or symptoms (optional)"
                className="flex-1 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={
                  isMutating || !effectivePatientId || !effectiveFormDoctorId
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Check In Patient</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Central Live Queue Table */}
      <DataTable
        title="Live Clinic Queue"
        description="Unified real-time board with patient tokens, doctor assignments, priority, estimated wait times, and status controls."
        columns={queueColumns}
        data={displayedQueue}
        rowKey={(row) => row.id}
        isLoading={isLoading}
        emptyTitle="No patients match the current filter"
        emptyDescription="Click Add to Queue above to check in a patient or switch filters to view completed visits."
        emptyActionLabel="Add to Queue"
        onEmptyAction={() => setIsCheckInOpen(true)}
        headerActions={
          <div className="flex flex-wrap items-center gap-2.5">
            {doctors.length > 0 && (
              <select
                aria-label="Filter by assigned physician"
                value={doctorFilter}
                onChange={(e) => setDoctorFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0F355D] focus:outline-none"
              >
                <option value="ALL">All Physicians</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} ({doc.specialization})
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'ALL' | 'URGENT')
              }
              className="rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0F355D] focus:outline-none"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent Only</option>
            </select>

            <div className="flex items-center gap-1 rounded-xl bg-sky-50/90 p-1">
              {(
                [
                  { id: 'active', label: 'Active' },
                  { id: 'waiting', label: 'Waiting' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#0F355D] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <ConfirmationDialog
        isOpen={Boolean(confirmTransition)}
        title={
          confirmTransition?.nextStatus === 'CANCELLED'
            ? 'Cancel visit token?'
            : 'Mark patient as did not attend?'
        }
        description={`Visit token ${
          confirmTransition?.entry.tokenNumber || ''
        } will be closed and removed from the active queue.`}
        confirmLabel={
          confirmTransition?.nextStatus === 'CANCELLED'
            ? 'Cancel Token'
            : 'Confirm'
        }
        variant="danger"
        isConfirming={mutatingQueueId === confirmTransition?.entry.id}
        onConfirm={async () => {
          if (!confirmTransition) return;
          const { entry, nextStatus } = confirmTransition;
          setConfirmTransition(null);
          await updateQueueStatus(entry.doctorId, entry.id, nextStatus);
        }}
        onCancel={() => setConfirmTransition(null)}
      />
    </div>
  );
}

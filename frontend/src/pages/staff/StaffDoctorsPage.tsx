import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Search, Stethoscope } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { DoctorAvailabilityToggle } from '../../components/dashboard/DoctorAvailabilityToggle';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useStaffPortal } from '../../hooks/useStaffPortal';

export function StaffDoctorsPage() {
  useDocumentTitle('Physicians');
  const navigate = useNavigate();

  const {
    doctors,
    queuesByDoctor,
    isLoading,
    isRefreshing,
    togglingDoctorId,
    error,
    actionError,
    connectionStatus,
    socketError,
    clearActionError,
    refresh,
    updateDoctorAvailability,
  } = useStaffPortal();

  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<
    'all' | 'available' | 'unavailable'
  >('all');

  const filteredDoctors = useMemo(() => {
    return doctors.filter((doc) => {
      if (availabilityFilter === 'available' && !doc.isAvailable) return false;
      if (availabilityFilter === 'unavailable' && doc.isAvailable) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q)
      );
    });
  }, [doctors, searchQuery, availabilityFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Physician Directory & Availability"
        description="Coordinate clinician schedules, specialties, and room availability across outpatient clinics."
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
          </div>
        }
      />

      {error && (
        <ErrorMessage
          title="Unable to load physician directory"
          message={error}
          onRetry={refresh}
        />
      )}

      {actionError && (
        <ErrorMessage
          title="Availability update failed"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {/* Filter Toolbar */}
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by doctor name or specialty..."
            aria-label="Search physicians"
            className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0F355D] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-sky-50/90 p-1 self-start sm:self-auto">
          {(['all', 'available', 'unavailable'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setAvailabilityFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                availabilityFilter === tab
                  ? 'bg-white text-[#0F355D] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'unavailable'
                ? 'Away'
                : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="card" />
      ) : filteredDoctors.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No matching physicians found"
          description="Try clearing your search or availability filter to view all clinicians."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredDoctors.map((doc) => {
            const doctorQueue = queuesByDoctor[doc.id] || [];
            const activeCount = doctorQueue.filter((item) => {
              const s = item.status.toUpperCase();
              return (
                s === 'WAITING' || s === 'CALLED' || s === 'IN_CONSULTATION'
              );
            }).length;

            return (
              <div
                key={doc.id}
                className="glass-card flex flex-col justify-between rounded-3xl p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-slate-900">
                        {doc.name}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-[#0D9488]">
                        {doc.specialization}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-sky-100/80 pt-4 text-xs">
                    <div>
                      <dt className="text-slate-500">Department</dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {doc.department}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Suite</dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {doc.roomNumber ? `Suite ${doc.roomNumber}` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Active Queue</dt>
                      <dd className="mt-0.5 font-semibold text-[#0F355D] tabular-nums">
                        {activeCount} {activeCount === 1 ? 'patient' : 'patients'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Clinician ID</dt>
                      <dd className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
                        {doc.id}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-sky-100/80 pt-4">
                  <DoctorAvailabilityToggle
                    isAvailable={doc.isAvailable}
                    isUpdating={togglingDoctorId === doc.id}
                    onToggle={() =>
                      updateDoctorAvailability(doc.id, !doc.isAvailable)
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/staff/queue?doctorId=${encodeURIComponent(doc.id)}`)
                    }
                    className="rounded-xl border border-sky-200 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white whitespace-nowrap"
                  >
                    View Queue
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

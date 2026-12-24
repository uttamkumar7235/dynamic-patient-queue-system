import React from 'react';
import { RefreshCw, Stethoscope } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { DoctorAvailabilityToggle } from '../../components/dashboard/DoctorAvailabilityToggle';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDoctorPortal } from '../../hooks/useDoctorPortal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { getInitials } from '../../utils/formatters';

export function DoctorProfilePage() {
  useDocumentTitle('Physician Profile');

  const {
    authUser,
    doctorProfile,
    isLoading,
    isRefreshing,
    isTogglingAvailability,
    error,
    actionError,
    clearActionError,
    refresh,
    toggleAvailability,
  } = useDoctorPortal();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Physician Profile"
        description="Your specialty assignment, consultation suite, and clinic availability."
        actions={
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
        }
      />

      {error && (
        <ErrorMessage
          title="Unable to load physician profile"
          message={error}
          onRetry={refresh}
        />
      )}

      {actionError && (
        <ErrorMessage
          title="Unable to update availability"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {isLoading ? (
        <LoadingSkeleton variant="card" />
      ) : !doctorProfile ? (
        <EmptyState
          icon={Stethoscope}
          title="No clinician profile linked"
          description="Visit the Consultation Desk to select your physician profile."
        />
      ) : (
        <div className="glass-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col gap-4 border-b border-sky-100/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0F355D] text-lg font-semibold text-white shadow-xs">
                {getInitials(doctorProfile.name)}
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {doctorProfile.name}
                </h2>
                <p className="text-sm text-slate-600">
                  {doctorProfile.specialization} ·{' '}
                  {doctorProfile.email || authUser?.email || '—'}
                </p>
              </div>
            </div>

            <DoctorAvailabilityToggle
              isAvailable={doctorProfile.isAvailable}
              isUpdating={isTogglingAvailability}
              onToggle={toggleAvailability}
            />
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Clinician ID
              </dt>
              <dd className="mt-1 font-mono text-sm text-slate-900">
                {doctorProfile.id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Specialty
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {doctorProfile.specialization}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Department
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {doctorProfile.department}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Consultation Suite
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {doctorProfile.roomNumber
                  ? `Suite ${doctorProfile.roomNumber}`
                  : 'Assigned at clinic desk'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Portal Account ID
              </dt>
              <dd className="mt-1 font-mono text-xs text-slate-700">
                {authUser?.id || '—'}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

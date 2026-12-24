import React from 'react';
import { RefreshCw } from 'lucide-react';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { PatientProfileCard } from '../../components/dashboard/PatientProfileCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { usePatientPortal } from '../../hooks/usePatientPortal';
import { getInitials } from '../../utils/formatters';

export function PatientProfilePage() {
  useDocumentTitle('My Profile');
  const {
    authUser,
    patientId,
    patientRecord,
    isLoading,
    isRefreshing,
    isMutating,
    error,
    refresh,
    createPatientProfile,
    linkExistingPatientId,
    unlinkPatientRecord,
  } = usePatientPortal();

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Patient Profile"
        description="Your portal account and personal hospital registration details."
        actions={
          <button
            type="button"
            onClick={refresh}
            disabled={isLoading || isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-white/90 bg-white/85 px-3.5 py-2 text-sm font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[#0D9488]' : ''}`}
            />
            <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
          </button>
        }
      />

      {error && (
        <ErrorMessage
          title="Unable to load your profile"
          message={error}
          onRetry={refresh}
        />
      )}

      {isLoading ? (
        <LoadingSkeleton variant="card" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-card rounded-3xl p-6 lg:col-span-5">
            <div className="flex items-center gap-4 border-b border-sky-100/80 pb-5">
              <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#0F355D] text-base font-semibold text-white shadow-xs">
                {getInitials(authUser?.name)}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {authUser?.name || 'Patient Account'}
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {authUser?.email || '—'}
                </p>
              </div>
            </div>

            <dl className="mt-5 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Portal Account ID</dt>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-800">
                  {authUser?.id || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Account Access</dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  Outpatient Portal
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Hospital Patient ID</dt>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-800">
                  {patientRecord?.id || patientId || 'Not yet linked'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7">
            <PatientProfileCard
              authUser={authUser}
              patientRecord={patientRecord}
              patientId={patientId}
              isMutating={isMutating}
              onCreatePatient={createPatientProfile}
              onLinkPatientId={linkExistingPatientId}
              onUnlinkPatient={unlinkPatientRecord}
            />
          </div>
        </div>
      )}
    </div>
  );
}

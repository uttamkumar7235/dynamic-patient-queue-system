import React, { useState } from 'react';
import { QrCode, RefreshCw, ShieldCheck, Stethoscope } from 'lucide-react';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { ApproachingTurnAlertBanner } from '../../components/common/NotificationCenter';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { SelfCheckInModal } from '../../components/common/SelfCheckInModal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { JoinQueueCard } from '../../components/dashboard/JoinQueueCard';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { PatientQueueHeroCard } from '../../components/dashboard/PatientQueueHeroCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { usePatientPortal } from '../../hooks/usePatientPortal';
import { formatTimeLabel } from '../../utils/formatters';

export function PatientQueuePage() {
  useDocumentTitle('Live Visit Status');
  const [isSelfCheckInOpen, setIsSelfCheckInOpen] = useState(false);
  const {
    patientRecord,
    doctors,
    activeQueueEntry,
    assignedDoctor,
    prediction,
    isPredictionLoading,
    predictionError,
    queueMetrics,
    isLoading,
    isRefreshing,
    isMutating,
    error,
    lastSyncedAt,
    connectionStatus,
    socketError,
    refresh,
    refreshPrediction,
    joinDoctorQueue,
    cancelActiveQueue,
  } = usePatientPortal();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Visit & Queue Status"
        description={
          lastSyncedAt
            ? `Your private visit tracker · Updated at ${formatTimeLabel(lastSyncedAt)}`
            : 'Follow your turn, people ahead of you, and estimated waiting time in real time.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <RealtimeStatusIndicator
              status={connectionStatus}
              error={socketError}
            />
            <button
              type="button"
              onClick={() => setIsSelfCheckInOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0F766E] whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              <span>Self-Check-In</span>
            </button>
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
          </div>
        }
      />

      {error && (
        <ErrorMessage
          title="Unable to refresh visit status"
          message={error}
          onRetry={refresh}
        />
      )}

      {isLoading ? (
        <LoadingSkeleton variant="card" />
      ) : activeQueueEntry ? (
        <div className="space-y-6">
          <ApproachingTurnAlertBanner
            status={activeQueueEntry.status}
            tokenNumber={activeQueueEntry.tokenNumber}
            doctorName={assignedDoctor?.name || activeQueueEntry.doctorName}
            roomNumber={assignedDoctor?.roomNumber}
            patientsAhead={queueMetrics.patientsAhead}
            predictedWaitMinutes={
              prediction?.predictedWaitMinutes ??
              activeQueueEntry.predictedWaitMinutes ??
              null
            }
          />
          <PatientQueueHeroCard
            queueEntry={activeQueueEntry}
            assignedDoctor={assignedDoctor}
            queuePosition={queueMetrics.queuePosition}
            patientsAhead={queueMetrics.patientsAhead}
            currentlyServingToken={queueMetrics.currentlyServingToken}
            currentlyServingStatus={queueMetrics.currentlyServingStatus}
            prediction={prediction}
            isPredictionLoading={isPredictionLoading}
            predictionError={predictionError}
            isMutating={isMutating}
            onRefreshPrediction={refreshPrediction}
            onCancelQueue={cancelActiveQueue}
          />
        </div>
      ) : (
        <JoinQueueCard
          doctors={doctors}
          hasPatientRecord={Boolean(patientRecord)}
          isMutating={isMutating}
          onJoinQueue={joinDoctorQueue}
          onOpenSelfCheckIn={() => setIsSelfCheckInOpen(true)}
        />
      )}

      {/* Privacy-preserving Care Team Availability */}
      <div className="glass-card rounded-3xl p-6">
        <div className="flex flex-col gap-2 border-b border-sky-100/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Stethoscope className="h-4.5 w-4.5 text-[#0F355D]" />
            <div>
              <h2 className="text-base font-semibold text-[#0F355D]">
                Care Team Availability
              </h2>
              <p className="text-xs text-slate-500">
                Physicians currently seeing outpatients. Other patients&apos; visits remain private.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488]">
            <ShieldCheck className="h-4 w-4" />
            <span>Private Patient View</span>
          </span>
        </div>

        {doctors.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No specialists are currently listed for consultation.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {doctors.map((doc) => (
              <li
                key={doc.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-sky-100/80 bg-white/70 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {doc.name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-600">
                    {doc.specialization}
                    {doc.roomNumber ? ` · Suite ${doc.roomNumber}` : ''}
                  </p>
                </div>
                <StatusBadge
                  status={doc.isAvailable ? 'available' : 'offline'}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <SelfCheckInModal
        isOpen={isSelfCheckInOpen}
        onClose={() => setIsSelfCheckInOpen(false)}
        doctors={doctors}
        linkedPatient={patientRecord}
        onCheckInSuccess={() => {
          void refresh();
        }}
      />
    </div>
  );
}

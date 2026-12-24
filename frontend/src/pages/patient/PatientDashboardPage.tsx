import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Clock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { ApproachingTurnAlertBanner } from '../../components/common/NotificationCenter';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { SelfCheckInModal } from '../../components/common/SelfCheckInModal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { JoinQueueCard } from '../../components/dashboard/JoinQueueCard';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { PatientProfileCard } from '../../components/dashboard/PatientProfileCard';
import { PatientQueueHeroCard } from '../../components/dashboard/PatientQueueHeroCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { usePatientPortal } from '../../hooks/usePatientPortal';
import { formatTimeLabel } from '../../utils/formatters';
import clinicBannerImg from '../../assets/images/clinic_portal_banner_1795096710179.jpg';

export function PatientDashboardPage() {
  useDocumentTitle('My Care Overview');
  const [searchParams, setSearchParams] = useSearchParams();
  const [bannerImgErr, setBannerImgErr] = useState(false);
  const [isSelfCheckInOpen, setIsSelfCheckInOpen] = useState(false);
  const [initialCheckInCode, setInitialCheckInCode] = useState('');

  useEffect(() => {
    const codeParam = searchParams.get('checkInCode');
    if (codeParam) {
      setInitialCheckInCode(codeParam);
      setIsSelfCheckInOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('checkInCode');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    authUser,
    patientId,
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
    createPatientProfile,
    linkExistingPatientId,
    unlinkPatientRecord,
    joinDoctorQueue,
    cancelActiveQueue,
  } = usePatientPortal();

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-7">
        {!bannerImgErr && (
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 opacity-25 md:block">
            <img
              src={clinicBannerImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgErr(true)}
              className="h-full w-full object-cover [mask-image:linear-gradient(to_left,black,transparent)]"
            />
          </div>
        )}
        <div className="relative z-10">
          <PageHeader
            title={`Welcome, ${authUser?.name || 'Guest'}`}
            description={`${todayLabel}${
              lastSyncedAt ? ` · Updated at ${formatTimeLabel(lastSyncedAt)}` : ''
            }`}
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
                    className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[#0D9488]' : ''}`}
                  />
                  <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInitialCheckInCode('');
                    setIsSelfCheckInOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-teal-200/90 bg-[#EFFCF9]/95 px-3.5 py-2 text-sm font-medium text-[#0F766E] shadow-xs backdrop-blur-md transition-colors hover:bg-white whitespace-nowrap shrink-0"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Self-Check-In</span>
                </button>
                <Link
                  to="/patient/queue"
                  className="inline-flex items-center justify-center rounded-xl bg-[#0F355D] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap shrink-0"
                >
                  Live Queue
                </Link>
              </div>
            }
          />
        </div>
      </div>

      {error && (
        <ErrorMessage
          title="Unable to update your visit details"
          message={error}
          onRetry={refresh}
        />
      )}

      {isLoading ? (
        <div className="space-y-6">
          <LoadingSkeleton variant="card" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <LoadingSkeleton variant="card" />
            </div>
            <div className="lg:col-span-6">
              <LoadingSkeleton variant="card" />
            </div>
          </div>
        </div>
      ) : (
        <>
          <ApproachingTurnAlertBanner
            status={activeQueueEntry?.status}
            tokenNumber={activeQueueEntry?.tokenNumber}
            doctorName={assignedDoctor?.name || activeQueueEntry?.doctorName}
            roomNumber={assignedDoctor?.roomNumber}
            patientsAhead={queueMetrics.patientsAhead}
            predictedWaitMinutes={
              prediction?.predictedWaitMinutes ??
              activeQueueEntry?.predictedWaitMinutes ??
              null
            }
            showQueueLink
          />

          {/* Central Focus: Prominent Live Queue & Estimated Waiting Time Card */}
          {activeQueueEntry ? (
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
          ) : (
            <div className="glass-panel rounded-3xl p-6 sm:p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E8FBF6] text-[#0D9488]">
                    <Clock className="h-5.5 w-5.5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-[#0F355D]">
                      Ready to Check In for Your Visit
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Select an available physician below to receive your visit token, live queue position, and estimated waiting time.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInitialCheckInCode('');
                    setIsSelfCheckInOpen(true);
                  }}
                  className="inline-flex items-center gap-2 self-start rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0F766E] sm:self-center whitespace-nowrap shrink-0"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Enter Code or Scan QR</span>
                </button>
              </div>
            </div>
          )}

          {/* Supporting Workspace */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {!activeQueueEntry ? (
                <JoinQueueCard
                  doctors={doctors}
                  hasPatientRecord={Boolean(patientRecord)}
                  isMutating={isMutating}
                  onJoinQueue={joinDoctorQueue}
                  onOpenSelfCheckIn={() => {
                    setInitialCheckInCode('');
                    setIsSelfCheckInOpen(true);
                  }}
                />
              ) : (
                <div className="glass-card rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-3 border-b border-sky-100/80 pb-4">
                    <div className="flex items-center gap-2.5">
                      <Stethoscope className="h-4.5 w-4.5 text-[#0F355D]" />
                      <h2 className="text-base font-semibold text-[#0F355D]">
                        Specialists On Duty Today
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Private Patient View</span>
                    </span>
                  </div>
                  <ul className="mt-4 divide-y divide-sky-100/70">
                    {doctors.slice(0, 4).map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {doc.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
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
                </div>
              )}
            </div>

            <div className="space-y-6 lg:col-span-5">
              <PatientProfileCard
                authUser={authUser}
                patientRecord={patientRecord}
                patientId={patientId}
                isMutating={isMutating}
                onCreatePatient={createPatientProfile}
                onLinkPatientId={linkExistingPatientId}
                onUnlinkPatient={unlinkPatientRecord}
              />

              {!activeQueueEntry && (
                <div className="glass-card rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-3 border-b border-sky-100/80 pb-4">
                    <div className="flex items-center gap-2.5">
                      <Stethoscope className="h-4.5 w-4.5 text-[#0F355D]" />
                      <h2 className="text-base font-semibold text-[#0F355D]">
                        Specialists On Duty
                      </h2>
                    </div>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      {doctors.length}{' '}
                      {doctors.length === 1 ? 'physician' : 'physicians'}
                    </span>
                  </div>

                  {doctors.length === 0 ? (
                    <p className="mt-4 text-xs text-slate-500">
                      Specialist availability will appear here as clinic sessions open.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-sky-100/70">
                      {doctors.slice(0, 4).map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {doc.name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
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
              )}
            </div>
          </div>
        </>
      )}

      <SelfCheckInModal
        isOpen={isSelfCheckInOpen}
        onClose={() => setIsSelfCheckInOpen(false)}
        initialCode={initialCheckInCode}
        doctors={doctors}
        linkedPatient={patientRecord}
        onCheckInSuccess={() => {
          void refresh();
        }}
      />
    </div>
  );
}

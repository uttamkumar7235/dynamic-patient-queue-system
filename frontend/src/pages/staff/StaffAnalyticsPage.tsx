import React, { useMemo } from 'react';
import { BarChart3, Info, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RealtimeStatusIndicator } from '../../components/common/RealtimeStatusIndicator';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useStaffPortal } from '../../hooks/useStaffPortal';

const REPORTING_NOTES = [
  {
    title: 'Hospital-Wide Patient Directory Search',
    badge: 'Session Scope',
    note: 'Front-desk teams can register new patients and look up returning patients by their Hospital Patient ID. Full alphabetical patient directory browsing awaits central record service integration.',
  },
  {
    title: 'Historical Wait-Time & Accuracy Reports',
    badge: 'Pending Archive Feed',
    note: 'Multi-day clinic wait trends and historical reporting summaries are awaiting connection to the hospital archive service. The chart above displays live today’s clinic activity.',
  },
];

export function StaffAnalyticsPage() {
  useDocumentTitle('Clinic Overview');

  const {
    doctors,
    queuesByDoctor,
    isLoading,
    isRefreshing,
    error,
    connectionStatus,
    socketError,
    refresh,
  } = useStaffPortal();

  const liveDoctorLoadSeries = useMemo(() => {
    return doctors.map((doc) => {
      const list = queuesByDoctor[doc.id] || [];
      return {
        doctor: doc.name.replace(/^Dr\.\s*/i, ''),
        waiting: list.filter((i) => i.status.toUpperCase() === 'WAITING').length,
        completed: list.filter((i) => i.status.toUpperCase() === 'COMPLETED')
          .length,
      };
    });
  }, [doctors, queuesByDoctor]);

  const hasAnyQueueEntries = liveDoctorLoadSeries.some(
    (item) => item.waiting > 0 || item.completed > 0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clinic Volume & Overview"
        description="Live patient volume across physicians and reporting scope notes."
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
          title="Unable to load clinic volume"
          message={error}
          onRetry={refresh}
        />
      )}

      {isLoading ? (
        <LoadingSkeleton variant="card" />
      ) : hasAnyQueueEntries ? (
        <div className="glass-panel rounded-3xl p-6 sm:p-7">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-[#0F355D]">
              Live Patient Volume by Physician
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Current waiting and completed outpatient visits today
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={liveDoctorLoadSeries}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#DCE8F5"
                  vertical={false}
                />
                <XAxis
                  dataKey="doctor"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#DCE8F5' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(235, 245, 255, 0.7)' }}
                  contentStyle={{
                    borderRadius: '14px',
                    borderColor: 'rgba(226, 238, 249, 0.9)',
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(12px)',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="waiting"
                  name="Waiting"
                  fill="#0F355D"
                  radius={[8, 8, 0, 0]}
                  barSize={28}
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  fill="#14B8A6"
                  radius={[8, 8, 0, 0]}
                  barSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={BarChart3}
          title="No clinic activity to display yet"
          description="Per-physician visit totals will appear here as patients check in today."
        />
      )}

      {/* Clear Plain-English Reporting Scope Section */}
      <div className="glass-card rounded-3xl p-6">
        <div className="flex items-start gap-3 border-b border-sky-100/80 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
            <Info className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#0F355D]">
              Clinic Reporting Scope
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Current live capabilities and upcoming hospital reporting integrations
            </p>
          </div>
        </div>

        <ul className="mt-4 divide-y divide-sky-100/70">
          {REPORTING_NOTES.map((item) => (
            <li key={item.title} className="py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {item.title}
                </p>
                <span className="rounded-lg bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-[#0F355D]">
                  {item.badge}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {item.note}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

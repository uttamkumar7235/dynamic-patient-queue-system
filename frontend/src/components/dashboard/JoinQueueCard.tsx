import React, { useMemo, useState } from 'react';
import { CalendarCheck2, Loader2, QrCode, Stethoscope } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import type { DoctorRecord } from '../../services/doctorService';
import type { CreateQueuePayload, QueueEntryRecord } from '../../services/queueService';

interface JoinQueueCardProps {
  doctors: DoctorRecord[];
  hasPatientRecord: boolean;
  isMutating: boolean;
  onJoinQueue: (payload: Omit<CreateQueuePayload, 'patientId'>) => Promise<QueueEntryRecord>;
  onOpenSelfCheckIn?: () => void;
}

export function JoinQueueCard({
  doctors,
  hasPatientRecord,
  isMutating,
  onJoinQueue,
  onOpenSelfCheckIn,
}: JoinQueueCardProps) {
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(
    doctors[0]?.id || ''
  );
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [symptoms, setSymptoms] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const departments = useMemo(
    () => [...new Set(doctors.map((doctor) => doctor.department).filter(Boolean))].sort(),
    [doctors]
  );
  const filteredDoctors = selectedDepartment
    ? doctors.filter((doctor) => doctor.department === selectedDepartment)
    : doctors;
  const selectedDoctor = filteredDoctors.find((doctor) => doctor.id === selectedDoctorId);
  const effectiveDoctor =
    selectedDoctor?.isAvailable
      ? selectedDoctor
      : filteredDoctors.find((doctor) => doctor.isAvailable);
  const effectiveDoctorId = effectiveDoctor?.id ?? '';
  const effectiveService =
    selectedService && effectiveDoctor?.services.includes(selectedService)
      ? selectedService
      : effectiveDoctor?.services[0] ?? '';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!hasPatientRecord) {
      setFormError('Please complete or link your patient profile first before checking in.');
      return;
    }

    if (!effectiveDoctorId) {
      setFormError('Please choose a physician to check in.');
      return;
    }
    if (effectiveDoctor?.services.length && !effectiveService) {
      setFormError('Please choose a service for this consultation.');
      return;
    }

    try {
      await onJoinQueue({
        doctorId: effectiveDoctorId,
        service: effectiveService || undefined,
        priority,
        symptoms: symptoms.trim() || undefined,
      });
      setSymptoms('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to complete your check-in right now.'
      );
    }
  };

  return (
    <div className="glass-panel rounded-3xl p-6">
      <div className="flex flex-col gap-3 border-b border-sky-100/80 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0F355D]">
            Check In for Consultation
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Choose an available specialist to receive your visit token and live wait estimate.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenSelfCheckIn && (
            <button
              type="button"
              onClick={onOpenSelfCheckIn}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200/90 bg-[#EFFCF9] px-3 py-2 text-xs font-medium text-[#0F766E] transition-colors hover:bg-white whitespace-nowrap"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Code / Scan</span>
            </button>
          )}
          <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8FBF6] text-[#0D9488] sm:flex">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-700"
        >
          {formError}
        </div>
      )}

      {doctors.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-sky-200/80 bg-white/60 p-6 text-center">
          <Stethoscope className="mx-auto h-6 w-6 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            No specialists are listed right now
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Available physicians will appear here as clinic hours open.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="join-queue-department"
              className="block text-xs font-medium text-slate-700"
            >
              Department
            </label>
            <select
              id="join-queue-department"
              value={selectedDepartment}
              onChange={(event) => {
                const department = event.target.value;
                const firstAvailable = doctors.find(
                  (doctor) =>
                    (!department || doctor.department === department) &&
                    doctor.isAvailable
                );
                setSelectedDepartment(department);
                setSelectedDoctorId(firstAvailable?.id ?? '');
                setSelectedService(firstAvailable?.services[0] ?? '');
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none sm:max-w-sm"
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Choose Your Physician
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {doctors.map((doc) => {
                if (selectedDepartment && doc.department !== selectedDepartment) return null;
                const isSelected = effectiveDoctorId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={!doc.isAvailable}
                    onClick={() => {
                      setSelectedDoctorId(doc.id);
                      setSelectedService(doc.services[0] ?? '');
                    }}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-[#0F355D] bg-[#EAF3FD]/90 shadow-xs'
                        : 'border-slate-200/80 bg-white/70 hover:border-sky-300 hover:bg-white'
                    } ${!doc.isAvailable ? 'cursor-not-allowed opacity-60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {doc.name}
                      </span>
                      <StatusBadge
                        status={doc.isAvailable ? 'available' : 'offline'}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      {doc.specialization}
                      {doc.roomNumber ? ` · Suite ${doc.roomNumber}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {effectiveDoctor?.services.length ? (
            <div>
              <label
                htmlFor="join-queue-service"
                className="block text-xs font-medium text-slate-700"
              >
                Service
              </label>
              <select
                id="join-queue-service"
                value={effectiveService}
                onChange={(event) => setSelectedService(event.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none sm:max-w-sm"
              >
                {effectiveDoctor.services.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="join-queue-priority"
                className="block text-xs font-medium text-slate-700"
              >
                Visit Type
              </label>
              <select
                id="join-queue-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'NORMAL' | 'URGENT')}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              >
                <option value="NORMAL">Standard Consultation</option>
                <option value="URGENT">Urgent / Priority Attention</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="join-queue-symptoms"
                className="block text-xs font-medium text-slate-700"
              >
                Reason for Visit (Optional)
              </label>
              <input
                id="join-queue-symptoms"
                type="text"
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Routine check-up, follow-up"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isMutating || !hasPatientRecord || !effectiveDoctorId}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {hasPatientRecord
                ? 'Confirm Check-In & Get Token'
                : 'Complete Patient Profile First'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}

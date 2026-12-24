import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, Link2, Loader2, UserPlus, UserRound } from 'lucide-react';
import type { AuthUser } from '../../services/authService';
import type { CreatePatientPayload, PatientRecord } from '../../services/patientService';

interface PatientProfileCardProps {
  authUser: AuthUser | null;
  patientRecord: PatientRecord | null;
  patientId: string | null;
  isMutating: boolean;
  onCreatePatient: (payload: CreatePatientPayload) => Promise<PatientRecord>;
  onLinkPatientId: (patientId: string) => Promise<PatientRecord>;
  onUnlinkPatient?: () => void;
}

export function PatientProfileCard({
  authUser,
  patientRecord,
  patientId,
  isMutating,
  onCreatePatient,
  onLinkPatientId,
  onUnlinkPatient,
}: PatientProfileCardProps) {
  const [mode, setMode] = useState<'create' | 'link'>('create');
  const [name, setName] = useState(authUser?.name || '');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('FEMALE');
  const [bloodGroup, setBloodGroup] = useState('');
  const [linkIdInput, setLinkIdInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!name.trim() || !phone.trim() || !age.trim()) {
      setFormError('Please provide your name, phone number, and age.');
      return;
    }

    const numericAge = Number(age);
    if (Number.isNaN(numericAge) || numericAge <= 0 || numericAge > 120) {
      setFormError('Please enter a valid age between 1 and 120.');
      return;
    }

    try {
      await onCreatePatient({
        name: name.trim(),
        email: authUser?.email,
        phone: phone.trim(),
        age: numericAge,
        gender,
        bloodGroup: bloodGroup.trim() || undefined,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save your patient profile.'
      );
    }
  };

  const handleLinkSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!linkIdInput.trim()) {
      setFormError('Please enter your Hospital Patient ID.');
      return;
    }
    try {
      await onLinkPatientId(linkIdInput.trim());
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'We could not find a record with that ID.'
      );
    }
  };

  if (patientRecord) {
    return (
      <div className="glass-card rounded-3xl p-6">
        <div className="flex items-start justify-between gap-3 border-b border-sky-100/80 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
              <UserRound className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900">
                {patientRecord.name}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {patientRecord.email || authUser?.email || 'Registered Patient'}
              </p>
            </div>
          </div>
          <Link
            to="/patient/profile"
            className="text-xs font-medium text-[#0F355D] hover:underline whitespace-nowrap shrink-0"
          >
            View Details
          </Link>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Patient ID</dt>
            <dd className="mt-0.5 truncate font-mono text-xs font-medium text-slate-900">
              {patientRecord.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone</dt>
            <dd className="mt-0.5 truncate tabular-nums text-slate-800">
              {patientRecord.phone || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Age &amp; Gender</dt>
            <dd className="mt-0.5 text-slate-800 tabular-nums">
              {patientRecord.age !== undefined ? `${patientRecord.age} yrs` : '—'}
              {patientRecord.gender ? ` · ${patientRecord.gender}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Blood Group</dt>
            <dd className="mt-0.5 text-slate-800">
              {patientRecord.bloodGroup || '—'}
            </dd>
          </div>
        </dl>

        {onUnlinkPatient && !authUser?.patientId && (
          <div className="mt-4 border-t border-sky-100/80 pt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Linked to your hospital file</span>
            <button
              type="button"
              onClick={onUnlinkPatient}
              className="font-medium text-[#0F355D] hover:underline"
            >
              Switch Profile
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="glass-card rounded-3xl p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
          <UserPlus className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Complete Your Patient Profile
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {patientId
              ? `We couldn't locate patient record ${patientId}. Please verify your ID or create a new profile.`
              : 'Create your hospital patient profile or link an existing registration ID to begin checking in.'}
          </p>
        </div>
      </div>

      <div className="glass-subtle mt-4 flex items-start gap-2.5 rounded-2xl p-3.5 text-xs leading-relaxed text-[#0F355D]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
        <span>
          If you registered earlier at our hospital front desk, choose{' '}
          <strong>Link Patient ID</strong> below and enter the ID provided by our care staff.
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-sky-50/80 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('create');
            setFormError(null);
          }}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
            mode === 'create'
              ? 'bg-white text-[#0F355D] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          New Patient Profile
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('link');
            setFormError(null);
          }}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
            mode === 'link'
              ? 'bg-white text-[#0F355D] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Link Patient ID
        </button>
      </div>

      {formError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-700"
        >
          {formError}
        </div>
      )}

      {mode === 'create' ? (
        <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="patient-create-name"
              className="block text-xs font-medium text-slate-700"
            >
              Full Name
            </label>
            <input
              id="patient-create-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Patient full name"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="patient-create-phone"
                className="block text-xs font-medium text-slate-700"
              >
                Phone Number
              </label>
              <input
                id="patient-create-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="patient-create-age"
                className="block text-xs font-medium text-slate-700"
              >
                Age
              </label>
              <input
                id="patient-create-age"
                type="number"
                min={1}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="28"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="patient-create-gender"
                className="block text-xs font-medium text-slate-700"
              >
                Gender
              </label>
              <select
                id="patient-create-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              >
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="patient-create-blood"
                className="block text-xs font-medium text-slate-700"
              >
                Blood Group (Optional)
              </label>
              <input
                id="patient-create-blood"
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                placeholder="O+"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:opacity-60"
          >
            {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Save Patient Profile</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleLinkSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="patient-link-id"
              className="block text-xs font-medium text-slate-700"
            >
              Hospital Patient ID
            </label>
            <div className="relative mt-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="patient-link-id"
                type="text"
                value={linkIdInput}
                onChange={(e) => setLinkIdInput(e.target.value)}
                placeholder="Enter your Patient ID"
                className="w-full rounded-xl border border-slate-200 bg-white/90 py-2.5 pl-9 pr-3 font-mono text-xs text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:opacity-60"
          >
            {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Link My Profile</span>
          </button>
        </form>
      )}
    </div>
  );
}

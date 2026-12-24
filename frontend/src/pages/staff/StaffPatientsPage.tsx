import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Search,
  UserPlus,
} from 'lucide-react';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { DataTable, type TableColumn } from '../../components/dashboard/DataTable';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useStaffPortal } from '../../hooks/useStaffPortal';
import type { PatientRecord } from '../../services/patientService';

export function StaffPatientsPage() {
  useDocumentTitle('Patient Check-In & Lookup');
  const navigate = useNavigate();

  const {
    sessionPatients,
    isMutating,
    actionError,
    clearActionError,
    registerPatient,
    lookupPatientById,
  } = useStaffPortal();

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('FEMALE');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    age?: string;
    phone?: string;
    email?: string;
  }>({});
  const [createdPatient, setCreatedPatient] = useState<PatientRecord | null>(
    null
  );

  const [lookupId, setLookupId] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  const validate = (): boolean => {
    const errors: {
      name?: string;
      age?: string;
      phone?: string;
      email?: string;
    } = {};

    if (!name.trim()) {
      errors.name = 'Patient full name is required.';
    } else if (name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters.';
    }

    const numericAge = Number(age);
    if (!age.trim()) {
      errors.age = 'Age is required.';
    } else if (Number.isNaN(numericAge) || numericAge < 1 || numericAge > 120) {
      errors.age = 'Enter a valid age between 1 and 120.';
    }

    if (!phone.trim()) {
      errors.phone = 'Contact phone number is required.';
    } else if (phone.replace(/\D/g, '').length < 7) {
      errors.phone = 'Enter a valid contact phone number.';
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleRegisterSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    clearActionError();
    setCreatedPatient(null);

    if (!validate()) return;

    try {
      const record = await registerPatient({
        name: name.trim(),
        age: Number(age),
        gender,
        phone: phone.trim(),
        email: email.trim() || undefined,
        bloodGroup: bloodGroup.trim() || undefined,
        medicalHistory: medicalHistory.trim() || undefined,
      });
      setCreatedPatient(record);
      setName('');
      setAge('');
      setPhone('');
      setEmail('');
      setBloodGroup('');
      setMedicalHistory('');
      setFieldErrors({});
    } catch {
      // Handled via actionError
    }
  };

  const handleLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    setLookupError(null);
    if (!lookupId.trim()) {
      setLookupError('Please enter a Hospital Patient ID to retrieve their file.');
      return;
    }
    try {
      await lookupPatientById(lookupId.trim());
      setLookupId('');
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Patient record could not be found.'
      );
    }
  };

  const filteredSessionPatients = sessionPatients.filter((item) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.trim().toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      (item.phone || '').toLowerCase().includes(q)
    );
  });

  const patientColumns: TableColumn<PatientRecord>[] = [
    {
      key: 'id',
      header: 'Patient ID',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-[#0F355D]">
          {row.id}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Patient Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
          {row.email && (
            <p className="text-xs text-slate-500">{row.email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'demographics',
      header: 'Age & Gender',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-700">
          {row.age !== undefined ? `${row.age} yrs` : '—'}
          {row.gender ? ` · ${row.gender}` : ''}
        </span>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (row) => (
        <span className="tabular-nums text-xs text-slate-700">
          {row.phone || '—'}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() =>
            navigate(`/staff/queue?patientId=${encodeURIComponent(row.id)}`)
          }
          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-[#0F355D] hover:bg-white whitespace-nowrap"
        >
          <span>Add to Queue</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Registration & Lookup"
        description="Register arriving outpatients or retrieve an existing patient file by ID."
      />

      {actionError && (
        <ErrorMessage
          title="Registration error"
          message={actionError}
          onRetry={clearActionError}
          retryLabel="Dismiss"
        />
      )}

      {createdPatient && (
        <div className="flex flex-col gap-3 rounded-2xl border border-teal-200 bg-[#EFFCF9]/90 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0D9488]" />
            <div>
              <p className="text-sm font-semibold text-[#0F355D]">
                Patient registered: {createdPatient.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-700">
                Hospital Patient ID:{' '}
                <code className="font-mono font-semibold text-[#0F355D]">
                  {createdPatient.id}
                </code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate(
                `/staff/queue?patientId=${encodeURIComponent(createdPatient.id)}`
              )
            }
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#0F355D] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] sm:self-center whitespace-nowrap"
          >
            <span>Queue This Patient</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Registration Form */}
        <div className="glass-panel rounded-3xl p-6 lg:col-span-5">
          <div className="flex items-center gap-3 border-b border-sky-100/80 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF5FF] text-[#0F355D]">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F355D]">
                New Patient Registration
              </h2>
              <p className="text-xs text-slate-500">Create an outpatient record</p>
            </div>
          </div>

          <form onSubmit={handleRegisterSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="staff-patient-name"
                className="block text-xs font-medium text-slate-700"
              >
                Full Name *
              </label>
              <input
                id="staff-patient-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((p) => ({ ...p, name: undefined }));
                  }
                }}
                placeholder="Priya Deshmukh"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="staff-patient-age"
                  className="block text-xs font-medium text-slate-700"
                >
                  Age *
                </label>
                <input
                  id="staff-patient-age"
                  type="number"
                  min={1}
                  max={120}
                  value={age}
                  onChange={(e) => {
                    setAge(e.target.value);
                    if (fieldErrors.age) {
                      setFieldErrors((p) => ({ ...p, age: undefined }));
                    }
                  }}
                  placeholder="32"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                />
                {fieldErrors.age && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.age}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="staff-patient-gender"
                  className="block text-xs font-medium text-slate-700"
                >
                  Gender *
                </label>
                <select
                  id="staff-patient-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                >
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="staff-patient-phone"
                  className="block text-xs font-medium text-slate-700"
                >
                  Contact Phone *
                </label>
                <input
                  id="staff-patient-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (fieldErrors.phone) {
                      setFieldErrors((p) => ({ ...p, phone: undefined }));
                    }
                  }}
                  placeholder="9876543210"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="staff-patient-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Email (Optional)
                </label>
                <input
                  id="staff-patient-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((p) => ({ ...p, email: undefined }));
                    }
                  }}
                  placeholder="patient@example.org"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="staff-patient-blood"
                  className="block text-xs font-medium text-slate-700"
                >
                  Blood Group (Optional)
                </label>
                <input
                  id="staff-patient-blood"
                  type="text"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="B+"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="staff-patient-notes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Care Notes (Optional)
                </label>
                <input
                  id="staff-patient-notes"
                  type="text"
                  value={medicalHistory}
                  onChange={(e) => setMedicalHistory(e.target.value)}
                  placeholder="Allergies / remarks"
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
              <span>Register Patient</span>
            </button>
          </form>
        </div>

        {/* Lookup by ID + Session Directory */}
        <div className="space-y-6 lg:col-span-7">
          <div className="glass-card rounded-3xl p-6">
            <h2 className="text-base font-semibold text-[#0F355D]">
              Find Returning Patient by ID
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter a Hospital Patient ID to retrieve an existing file
            </p>

            <form
              onSubmit={handleLookup}
              className="mt-3.5 flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Enter Hospital Patient ID"
                className="flex-1 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#0F355D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white/85 px-4 py-2.5 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white disabled:opacity-60 whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Find Record</span>
              </button>
            </form>

            {lookupError && (
              <p className="mt-2 text-xs text-rose-600">{lookupError}</p>
            )}
          </div>

          <DataTable
            title="Current Session Patients"
            description="Patients registered or retrieved at this reception desk during your session."
            columns={patientColumns}
            data={filteredSessionPatients}
            rowKey={(row) => row.id}
            emptyTitle="No patients registered or retrieved yet"
            emptyDescription="Register an arriving patient on the left or look up an existing Patient ID above."
            headerActions={
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter session list..."
                  aria-label="Filter session patients"
                  className="w-48 rounded-xl border border-slate-200 bg-white/90 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F355D] focus:outline-none"
                />
              </div>
            }
          />

          <div className="glass-subtle flex items-start gap-3 rounded-2xl p-4 text-xs leading-relaxed text-[#0F355D]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
            <span>
              <strong>Directory Notice:</strong> Hospital-wide patient directory
              browsing is not yet connected. Only patients registered or retrieved
              by ID during this desk session appear in the table above.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

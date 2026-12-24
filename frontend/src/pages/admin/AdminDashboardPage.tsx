import React, { useCallback, useEffect, useState } from 'react';
import {
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { ErrorMessage } from '../../components/common/ErrorMessage';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/dashboard/PageHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  adminService,
  type AdminDoctor,
  type AdminDoctorPayload,
  type StaffAccount,
} from '../../services/adminService';
import { extractApiErrorMessage } from '../../services/api';

type DirectoryTab = 'doctors' | 'staff';

interface DoctorFormState {
  name: string;
  email: string;
  password: string;
  phone: string;
  department: string;
  specialization: string;
  services: string;
  roomNumber: string;
  avgConsultTime: string;
  shiftStart: string;
  shiftEnd: string;
  isAvailable: boolean;
  isActive: boolean;
}

interface StaffFormState {
  name: string;
  email: string;
  password: string;
  phone: string;
  department: string;
  isActive: boolean;
}

const EMPTY_DOCTOR_FORM: DoctorFormState = {
  name: '',
  email: '',
  password: '',
  phone: '',
  department: '',
  specialization: '',
  services: '',
  roomNumber: '',
  avgConsultTime: '15',
  shiftStart: '09:00',
  shiftEnd: '17:00',
  isAvailable: true,
  isActive: true,
};

const EMPTY_STAFF_FORM: StaffFormState = {
  name: '',
  email: '',
  password: '',
  phone: '',
  department: '',
  isActive: true,
};

interface FormFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  min?: number;
  placeholder?: string;
}

function FormField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  min,
  placeholder,
}: FormFieldProps) {
  const id = `admin-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <label htmlFor={id} className="block text-xs font-medium text-slate-700">
      {label}
      <input
        id={id}
        type={type}
        value={value}
        min={min}
        required={required}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
      />
    </label>
  );
}

function doctorFormFromRecord(doctor: AdminDoctor): DoctorFormState {
  return {
    name: doctor.name,
    email: doctor.email ?? '',
    password: '',
    phone: doctor.phone ?? '',
    department: doctor.department,
    specialization: doctor.specialization,
    services: doctor.services.join('\n'),
    roomNumber: doctor.roomNumber ?? '',
    avgConsultTime: String(doctor.avgConsultTime ?? 15),
    shiftStart: doctor.shiftStart ?? '',
    shiftEnd: doctor.shiftEnd ?? '',
    isAvailable: doctor.isAvailable,
    isActive: doctor.isActive,
  };
}

function doctorPayloadFromForm(form: DoctorFormState): AdminDoctorPayload {
  const services = form.services
    .split(/[\n,]/)
    .map((service) => service.trim())
    .filter(Boolean);
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    ...(form.password ? { password: form.password } : {}),
    phone: form.phone.trim(),
    department: form.department.trim(),
    specialization: form.specialization.trim(),
    services,
    roomNumber: form.roomNumber.trim(),
    avgConsultTime: Number(form.avgConsultTime),
    shiftStart: form.shiftStart,
    shiftEnd: form.shiftEnd,
    isAvailable: form.isAvailable,
    isActive: form.isActive,
  };
}

export function AdminDashboardPage() {
  useDocumentTitle('Doctor & Staff Management');
  const [activeTab, setActiveTab] = useState<DirectoryTab>('doctors');
  const [doctors, setDoctors] = useState<AdminDoctor[]>([]);
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRequiresPassword, setEditingRequiresPassword] = useState(false);
  const [doctorForm, setDoctorForm] = useState(EMPTY_DOCTOR_FORM);
  const [staffForm, setStaffForm] = useState(EMPTY_STAFF_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingDeactivate, setPendingDeactivate] = useState<{
    kind: DirectoryTab;
    id: string;
    name: string;
  } | null>(null);

  const loadDirectories = useCallback(async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const [doctorRecords, staffRecords] = await Promise.all([
        adminService.getDoctors(),
        adminService.getStaff(),
      ]);
      setDoctors(doctorRecords);
      setStaff(staffRecords);
    } catch (loadError) {
      setError(extractApiErrorMessage(loadError, 'Unable to load management directory.'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectories();
  }, [loadDirectories]);

  const startNewRecord = () => {
    setEditingId(null);
    setEditingRequiresPassword(false);
    setDoctorForm(EMPTY_DOCTOR_FORM);
    setStaffForm(EMPTY_STAFF_FORM);
    setSaveError(null);
    setIsFormOpen(true);
  };

  const editDoctor = (doctor: AdminDoctor) => {
    setEditingId(doctor.id);
    setEditingRequiresPassword(!doctor.userId);
    setDoctorForm(doctorFormFromRecord(doctor));
    setSaveError(null);
    setIsFormOpen(true);
  };

  const editStaff = (record: StaffAccount) => {
    setEditingId(record.id);
    setStaffForm({
      name: record.name,
      email: record.email,
      password: '',
      phone: record.phone ?? '',
      department: record.department ?? '',
      isActive: record.isActive,
    });
    setSaveError(null);
    setIsFormOpen(true);
  };

  const saveDoctor = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    try {
      const payload = doctorPayloadFromForm(doctorForm);
      if (editingId) await adminService.updateDoctor(editingId, payload);
      else await adminService.createDoctor(payload);
      setIsFormOpen(false);
      await loadDirectories(true);
    } catch (saveFailure) {
      setSaveError(extractApiErrorMessage(saveFailure, 'Unable to save doctor record.'));
    } finally {
      setIsSaving(false);
    }
  };

  const saveStaff = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    try {
      const payload = {
        name: staffForm.name.trim(),
        email: staffForm.email.trim(),
        ...(staffForm.password ? { password: staffForm.password } : {}),
        phone: staffForm.phone.trim(),
        department: staffForm.department.trim(),
        isActive: staffForm.isActive,
      };
      if (editingId) await adminService.updateStaff(editingId, payload);
      else await adminService.createStaff({ ...payload, password: staffForm.password });
      setIsFormOpen(false);
      await loadDirectories(true);
    } catch (saveFailure) {
      setSaveError(extractApiErrorMessage(saveFailure, 'Unable to save staff account.'));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!pendingDeactivate) return;
    const target = pendingDeactivate;
    setIsSaving(true);
    setSaveError(null);
    try {
      if (target.kind === 'doctors') {
        const doctor = doctors.find((item) => item.id === target.id);
        if (!doctor) return;
        const payload = doctorPayloadFromForm(doctorFormFromRecord(doctor));
        payload.isActive = false;
        payload.isAvailable = false;
        await adminService.updateDoctor(target.id, payload);
      } else {
        const record = staff.find((item) => item.id === target.id);
        if (!record) return;
        await adminService.updateStaff(target.id, {
          ...record,
          isActive: false,
        });
      }
      setPendingDeactivate(null);
      await loadDirectories(true);
    } catch (deactivateError) {
      setSaveError(extractApiErrorMessage(deactivateError, 'Unable to deactivate this account.'));
      setPendingDeactivate(null);
    } finally {
      setIsSaving(false);
    }
  };

  const formHeading = `${editingId ? 'Edit' : 'Add'} ${
    activeTab === 'doctors' ? 'doctor' : 'staff member'
  }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor & Staff Management"
        description="Manage clinician accounts, departments, services, schedules, and staff access."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDirectories(true)}
              disabled={isLoading || isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/90 bg-white/85 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-white disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={startNewRecord}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B2746]"
            >
              <Plus className="h-4 w-4" />
              Add {activeTab === 'doctors' ? 'Doctor' : 'Staff'}
            </button>
          </div>
        }
      />

      {error && <ErrorMessage title="Directory unavailable" message={error} onRetry={() => void loadDirectories()} />}
      {saveError && (
        <ErrorMessage
          title="Management action failed"
          message={saveError}
          onRetry={() => setSaveError(null)}
          retryLabel="Dismiss"
        />
      )}

      <div className="flex gap-2 rounded-2xl bg-sky-50/90 p-1.5 sm:w-fit">
        {([
          ['doctors', 'Doctors', Stethoscope],
          ['staff', 'Staff', Users],
        ] as const).map(([tab, label, Icon]) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setActiveTab(tab);
              setIsFormOpen(false);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
              activeTab === tab
                ? 'bg-white text-[#0F355D] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {isFormOpen && (
        <form
          onSubmit={activeTab === 'doctors' ? saveDoctor : saveStaff}
          className="glass-panel space-y-5 rounded-3xl p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#0F355D]">{formHeading}</h2>
              <p className="mt-1 text-xs text-slate-500">
                Login credentials are private. Leave password blank when editing to keep the current password.
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-[#0D9488]" />
          </div>

          {activeTab === 'doctors' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label="Full name" value={doctorForm.name} required onChange={(name) => setDoctorForm((prev) => ({ ...prev, name }))} />
                <FormField label="Email" type="email" value={doctorForm.email} required onChange={(email) => setDoctorForm((prev) => ({ ...prev, email }))} />
                <FormField label="Temporary password" type="password" value={doctorForm.password} required={!editingId || editingRequiresPassword} onChange={(password) => setDoctorForm((prev) => ({ ...prev, password }))} />
                <FormField label="Phone" value={doctorForm.phone} onChange={(phone) => setDoctorForm((prev) => ({ ...prev, phone }))} />
                <FormField label="Department" value={doctorForm.department} required onChange={(department) => setDoctorForm((prev) => ({ ...prev, department }))} placeholder="Cardiology" />
                <FormField label="Specialization" value={doctorForm.specialization} onChange={(specialization) => setDoctorForm((prev) => ({ ...prev, specialization }))} />
                <FormField label="Room / suite" value={doctorForm.roomNumber} onChange={(roomNumber) => setDoctorForm((prev) => ({ ...prev, roomNumber }))} />
                <FormField label="Consultation duration (minutes)" type="number" min={1} value={doctorForm.avgConsultTime} required onChange={(avgConsultTime) => setDoctorForm((prev) => ({ ...prev, avgConsultTime }))} />
                <FormField label="Shift starts" type="time" value={doctorForm.shiftStart} onChange={(shiftStart) => setDoctorForm((prev) => ({ ...prev, shiftStart }))} />
                <FormField label="Shift ends" type="time" value={doctorForm.shiftEnd} onChange={(shiftEnd) => setDoctorForm((prev) => ({ ...prev, shiftEnd }))} />
              </div>
              <label className="block text-xs font-medium text-slate-700">
                Services offered (one per line)
                <textarea
                  value={doctorForm.services}
                  onChange={(event) => setDoctorForm((prev) => ({ ...prev, services: event.target.value }))}
                  rows={3}
                  placeholder={'Consultation\nFollow-up'}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#0F355D] focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={doctorForm.isAvailable} onChange={(event) => setDoctorForm((prev) => ({ ...prev, isAvailable: event.target.checked }))} />
                  Available for check-in
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={doctorForm.isActive} onChange={(event) => setDoctorForm((prev) => ({ ...prev, isActive: event.target.checked }))} />
                  Account active
                </label>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Full name" value={staffForm.name} required onChange={(name) => setStaffForm((prev) => ({ ...prev, name }))} />
                <FormField label="Email" type="email" value={staffForm.email} required onChange={(email) => setStaffForm((prev) => ({ ...prev, email }))} />
                <FormField label="Temporary password" type="password" value={staffForm.password} required={!editingId} onChange={(password) => setStaffForm((prev) => ({ ...prev, password }))} />
                <FormField label="Phone" value={staffForm.phone} onChange={(phone) => setStaffForm((prev) => ({ ...prev, phone }))} />
                <FormField label="Department" value={staffForm.department} onChange={(department) => setStaffForm((prev) => ({ ...prev, department }))} />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={staffForm.isActive} onChange={(event) => setStaffForm((prev) => ({ ...prev, isActive: event.target.checked }))} />
                Account active
              </label>
            </>
          )}

          {saveError && <p role="alert" className="text-sm text-rose-700">{saveError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIsFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-white">
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className="rounded-xl bg-[#0F355D] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B2746] disabled:opacity-60">
              {isSaving ? 'Saving...' : editingId ? 'Save changes' : 'Create account'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <LoadingSkeleton variant="table" rows={5} />
      ) : activeTab === 'doctors' ? (
        <div className="glass-card overflow-hidden rounded-3xl">
          <div className="border-b border-sky-100/80 px-6 py-4">
            <h2 className="font-semibold text-[#0F355D]">Doctor Directory</h2>
            <p className="mt-1 text-xs text-slate-500">Departments, services, consultation durations, and schedules.</p>
          </div>
          {doctors.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No doctor accounts yet. Add a doctor to publish them to patient and staff check-in.</p>
          ) : (
            <ul className="divide-y divide-sky-100/70">
              {doctors.map((doctor) => (
                <li key={doctor.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{doctor.name}</p>
                    <p className="text-xs text-slate-600">{doctor.email ?? 'No login email'} · {doctor.department}{doctor.specialization ? ` · ${doctor.specialization}` : ''}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {(doctor.services.length ? doctor.services.join(', ') : 'No services configured')}
                      {' · '}{doctor.avgConsultTime ?? '—'} min
                      {doctor.shiftStart && doctor.shiftEnd ? ` · ${doctor.shiftStart}–${doctor.shiftEnd}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${doctor.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {doctor.isActive ? doctor.isAvailable ? 'Active · Available' : 'Active · Away' : 'Deactivated'}
                    </span>
                    <button type="button" onClick={() => editDoctor(doctor)} aria-label={`Edit ${doctor.name}`} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-white">
                      <Pencil className="h-4 w-4" />
                    </button>
                    {doctor.isActive && (
                      <button type="button" onClick={() => setPendingDeactivate({ kind: 'doctors', id: doctor.id, name: doctor.name })} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50">
                        Deactivate
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-3xl">
          <div className="border-b border-sky-100/80 px-6 py-4">
            <h2 className="font-semibold text-[#0F355D]">Staff Directory</h2>
            <p className="mt-1 text-xs text-slate-500">Front-desk and care-coordination accounts.</p>
          </div>
          {staff.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No staff accounts yet.</p>
          ) : (
            <ul className="divide-y divide-sky-100/70">
              {staff.map((record) => (
                <li key={record.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{record.name}</p>
                    <p className="text-xs text-slate-600">{record.email}{record.department ? ` · ${record.department}` : ''}{record.phone ? ` · ${record.phone}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${record.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {record.isActive ? 'Active' : 'Deactivated'}
                    </span>
                    <button type="button" onClick={() => editStaff(record)} aria-label={`Edit ${record.name}`} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-white">
                      <Pencil className="h-4 w-4" />
                    </button>
                    {record.isActive && (
                      <button type="button" onClick={() => setPendingDeactivate({ kind: 'staff', id: record.id, name: record.name })} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50">
                        Deactivate
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmationDialog
        isOpen={Boolean(pendingDeactivate)}
        title={`Deactivate ${pendingDeactivate?.kind === 'doctors' ? 'doctor' : 'staff'}?`}
        description={`${pendingDeactivate?.name ?? 'This account'} will no longer be able to sign in or appear for new patient check-ins.`}
        confirmLabel="Deactivate"
        variant="danger"
        isConfirming={isSaving}
        onConfirm={() => void confirmDeactivate()}
        onCancel={() => setPendingDeactivate(null)}
      />
    </div>
  );
}

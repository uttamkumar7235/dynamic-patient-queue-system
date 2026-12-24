import apiClient from './api';

export interface DoctorRecord {
  id: string;
  userId?: string;
  name: string;
  email?: string;
  specialization: string;
  department: string;
  roomNumber?: string;
  avgConsultTime?: number;
  services: string[];
  shiftStart?: string;
  shiftEnd?: string;
  isActive: boolean;
  phone?: string;
  experienceYears?: number;
  consultationFee?: number;
  status: string;
  isAvailable: boolean;
}

export function normalizeDoctorRecord(raw: Record<string, unknown>): DoctorRecord {
  const userObj =
    raw.user && typeof raw.user === 'object'
      ? (raw.user as Record<string, unknown>)
      : raw.userId && typeof raw.userId === 'object'
      ? (raw.userId as Record<string, unknown>)
      : undefined;

  const rawUserId =
    typeof raw.userId === 'string'
      ? raw.userId
      : userObj?._id
      ? String(userObj._id)
      : userObj?.id
      ? String(userObj.id)
      : undefined;

  const explicitBool =
    raw.isAvailable !== undefined
      ? Boolean(raw.isAvailable)
      : raw.available !== undefined
      ? Boolean(raw.available)
      : undefined;

  const rawStatus = String(
    raw.availabilityStatus ??
      raw.status ??
      (explicitBool === false ? 'UNAVAILABLE' : 'AVAILABLE')
  ).toUpperCase();

  const isAvailable =
    explicitBool !== undefined
      ? explicitBool
      : rawStatus === 'AVAILABLE' || rawStatus === 'ACTIVE' || rawStatus === 'ONLINE';

  return {
    id: String(raw._id ?? raw.id ?? ''),
    userId: rawUserId,
    name: String(raw.name ?? userObj?.name ?? 'Clinician'),
    email: raw.email
      ? String(raw.email)
      : userObj?.email
      ? String(userObj.email)
      : undefined,
    specialization: String(
      raw.specialization ?? raw.department ?? 'General Medicine'
    ),
    department: String(raw.department ?? raw.specialization ?? 'Outpatient'),
    roomNumber: raw.roomNumber
      ? String(raw.roomNumber)
      : raw.room
      ? String(raw.room)
      : undefined,
    avgConsultTime:
      raw.avgConsultTime !== undefined && !Number.isNaN(Number(raw.avgConsultTime))
        ? Number(raw.avgConsultTime)
        : undefined,
    services: Array.isArray(raw.services)
      ? raw.services.filter((service): service is string => typeof service === 'string')
      : [],
    shiftStart: raw.shiftStart ? String(raw.shiftStart) : undefined,
    shiftEnd: raw.shiftEnd ? String(raw.shiftEnd) : undefined,
    isActive: raw.isActive !== false && userObj?.isActive !== false,
    phone: raw.phone
      ? String(raw.phone)
      : userObj?.phone
      ? String(userObj.phone)
      : undefined,
    experienceYears:
      raw.experience !== undefined && !Number.isNaN(Number(raw.experience))
        ? Number(raw.experience)
        : undefined,
    consultationFee:
      raw.consultationFee !== undefined && !Number.isNaN(Number(raw.consultationFee))
        ? Number(raw.consultationFee)
        : undefined,
    status: rawStatus,
    isAvailable,
  };
}

export const doctorService = {
  async getDoctors(): Promise<DoctorRecord[]> {
    const response = await apiClient.get('/doctors');
    const data = response.data?.data ?? response.data;
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.doctors)
      ? data.doctors
      : [];
    return list.map((item: Record<string, unknown>) => normalizeDoctorRecord(item));
  },

  async getDoctorById(doctorId: string): Promise<DoctorRecord> {
    const response = await apiClient.get(`/doctors/${encodeURIComponent(doctorId)}`);
    const data = response.data?.data ?? response.data;
    const raw = (data?.doctor ?? data) as Record<string, unknown>;
    return normalizeDoctorRecord(raw);
  },

  async updateAvailability(
    doctorId: string,
    isAvailable: boolean
  ): Promise<DoctorRecord> {
    const response = await apiClient.patch(
      `/doctors/${encodeURIComponent(doctorId)}/availability`,
      { isAvailable }
    );
    const data = response.data?.data ?? response.data;
    const raw = (data?.doctor ?? data) as Record<string, unknown>;
    return normalizeDoctorRecord(raw);
  },
};

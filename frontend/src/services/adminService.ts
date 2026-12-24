import apiClient from './api';
import { normalizeDoctorRecord, type DoctorRecord } from './doctorService';

export interface AdminDoctorPayload {
  name: string;
  email: string;
  password?: string;
  phone?: string;
  department: string;
  specialization?: string;
  services: string[];
  roomNumber?: string;
  avgConsultTime: number;
  shiftStart?: string;
  shiftEnd?: string;
  isAvailable: boolean;
  isActive?: boolean;
}

export interface AdminDoctor extends DoctorRecord {
  avgConsultTime?: number;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  department?: string;
  isActive: boolean;
}

function unwrap(response: { data?: Record<string, unknown> }) {
  const data = response.data?.data ?? response.data ?? {};
  return data as Record<string, unknown>;
}

function normalizeStaff(raw: Record<string, unknown>): StaffAccount {
  return {
    id: String(raw._id ?? raw.id ?? ''),
    name: String(raw.name ?? ''),
    email: String(raw.email ?? ''),
    phone: raw.phone ? String(raw.phone) : undefined,
    department: raw.department ? String(raw.department) : undefined,
    isActive: raw.isActive !== false,
  };
}

export const adminService = {
  async getDoctors(): Promise<AdminDoctor[]> {
    const data = unwrap(await apiClient.get('/admin/doctors'));
    const list = Array.isArray(data.doctors) ? data.doctors : [];
    return list.map((item) => {
      const doctor = normalizeDoctorRecord(item as Record<string, unknown>);
      const raw = item as Record<string, unknown>;
      return {
        ...doctor,
        avgConsultTime:
          raw.avgConsultTime !== undefined
            ? Number(raw.avgConsultTime)
            : undefined,
      };
    });
  },

  async createDoctor(payload: AdminDoctorPayload): Promise<AdminDoctor> {
    const data = unwrap(await apiClient.post('/admin/doctors', payload));
    const raw = data.doctor as Record<string, unknown>;
    return {
      ...normalizeDoctorRecord(raw),
      avgConsultTime: Number(raw.avgConsultTime),
    };
  },

  async updateDoctor(id: string, payload: AdminDoctorPayload): Promise<AdminDoctor> {
    const data = unwrap(
      await apiClient.patch(`/admin/doctors/${encodeURIComponent(id)}`, payload)
    );
    const raw = data.doctor as Record<string, unknown>;
    return {
      ...normalizeDoctorRecord(raw),
      avgConsultTime: Number(raw.avgConsultTime),
    };
  },

  async getStaff(): Promise<StaffAccount[]> {
    const data = unwrap(await apiClient.get('/admin/staff'));
    const list = Array.isArray(data.staff) ? data.staff : [];
    return list.map((item) => normalizeStaff(item as Record<string, unknown>));
  },

  async createStaff(payload: Omit<StaffAccount, 'id' | 'isActive'> & { password: string }): Promise<StaffAccount> {
    const data = unwrap(await apiClient.post('/admin/staff', payload));
    return normalizeStaff(data.staff as Record<string, unknown>);
  },

  async updateStaff(
    id: string,
    payload: Omit<StaffAccount, 'id'> & { password?: string }
  ): Promise<StaffAccount> {
    const data = unwrap(
      await apiClient.patch(`/admin/staff/${encodeURIComponent(id)}`, payload)
    );
    return normalizeStaff(data.staff as Record<string, unknown>);
  },
};

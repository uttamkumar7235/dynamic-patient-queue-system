import axios from 'axios';
import apiClient from './api';

export interface PatientRecord {
  id: string;
  userId?: string;
  name: string;
  email?: string;
  phone?: string;
  age?: number;
  gender?: string;
  bloodGroup?: string;
  medicalHistory?: string;
  createdAt?: string;
}

export interface CreatePatientPayload {
  name: string;
  email?: string;
  phone: string;
  age: number;
  gender: string;
  bloodGroup?: string;
  medicalHistory?: string;
}

function normalizePatientRecord(raw: Record<string, unknown>): PatientRecord {
  const userObj =
    raw.user && typeof raw.user === 'object'
      ? (raw.user as Record<string, unknown>)
      : undefined;

  return {
    id: String(raw._id ?? raw.id ?? ''),
    userId: raw.userId
      ? String(raw.userId)
      : userObj?._id
      ? String(userObj._id)
      : undefined,
    name: String(raw.name ?? userObj?.name ?? 'Patient'),
    email: raw.email
      ? String(raw.email)
      : userObj?.email
      ? String(userObj.email)
      : undefined,
    phone: raw.phone
      ? String(raw.phone)
      : raw.contact
      ? String(raw.contact)
      : undefined,
    age:
      raw.age !== undefined && raw.age !== null && !Number.isNaN(Number(raw.age))
        ? Number(raw.age)
        : undefined,
    gender: raw.gender ? String(raw.gender) : undefined,
    bloodGroup: raw.bloodGroup ? String(raw.bloodGroup) : undefined,
    medicalHistory: raw.medicalHistory
      ? String(raw.medicalHistory)
      : raw.notes
      ? String(raw.notes)
      : undefined,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
  };
}

export const patientService = {
  async createPatient(payload: CreatePatientPayload): Promise<PatientRecord> {
    const backendPayload = {
      name: payload.name,
      age: payload.age,
      gender: payload.gender,
      contact: payload.phone,
    };
    const response = await apiClient.post('/patients', backendPayload);
    const data = response.data?.data ?? response.data;
    const raw = (data?.patient ?? data) as Record<string, unknown>;
    return normalizePatientRecord(raw);
  },

  async getPatientById(patientId: string): Promise<PatientRecord> {
    const response = await apiClient.get(`/patients/${encodeURIComponent(patientId)}`);
    const data = response.data?.data ?? response.data;
    const raw = (data?.patient ?? data) as Record<string, unknown>;
    return normalizePatientRecord(raw);
  },

  async getMyPatient(): Promise<PatientRecord | null> {
    try {
      const response = await apiClient.get('/patients/me');
      const data = response.data?.data ?? response.data;
      const raw = (data?.patient ?? data) as Record<string, unknown>;
      return normalizePatientRecord(raw);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  async getPatients(): Promise<PatientRecord[]> {
    const response = await apiClient.get('/patients');
    const data = response.data?.data ?? response.data;
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.patients)
      ? data.patients
      : [];
    return list.map((item: Record<string, unknown>) => normalizePatientRecord(item));
  },
};

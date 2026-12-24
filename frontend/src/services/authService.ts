import apiClient from './api';
import { normalizeUserRole, type UserRole } from '../utils/theme';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
  specialization?: string;
  phone?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

function extractNestedId(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const candidate = obj._id ?? obj.id;
    return candidate ? String(candidate) : undefined;
  }
  return undefined;
}

function normalizeAuthUser(raw: Record<string, unknown>): AuthUser {
  return {
    id: String(raw.id ?? raw._id ?? ''),
    name: String(raw.name ?? ''),
    email: String(raw.email ?? ''),
    role: normalizeUserRole(raw.role as string | undefined),
    patientId:
      extractNestedId(raw.patientId) ??
      extractNestedId(raw.patientProfileId) ??
      extractNestedId(raw.patient),
    doctorId:
      extractNestedId(raw.doctorId) ??
      extractNestedId(raw.doctorProfileId) ??
      extractNestedId(raw.doctor),
    department: raw.department ? String(raw.department) : undefined,
    specialization: raw.specialization ? String(raw.specialization) : undefined,
    phone: raw.phone ? String(raw.phone) : undefined,
  };
}

export const authService = {
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const response = await apiClient.post('/auth/login', payload);
    const data = response.data?.data ?? response.data;
    const token = String(data?.token ?? '');
    const rawUser = (data?.user ?? {}) as Record<string, unknown>;
    if (!token || !rawUser) {
      throw new Error('Authentication response did not include a token and user.');
    }
    return {
      token,
      user: normalizeAuthUser(rawUser),
    };
  },

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const response = await apiClient.post('/auth/register', payload);
    const data = response.data?.data ?? response.data;
    const token = String(data?.token ?? '');
    const rawUser = (data?.user ?? {}) as Record<string, unknown>;
    if (!token || !rawUser) {
      throw new Error('Registration response did not include a token and user.');
    }
    return {
      token,
      user: normalizeAuthUser(rawUser),
    };
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response = await apiClient.get('/auth/me');
    const data = response.data?.data ?? response.data;
    const rawUser = (data?.user ?? data) as Record<string, unknown>;
    return normalizeAuthUser(rawUser);
  },
};

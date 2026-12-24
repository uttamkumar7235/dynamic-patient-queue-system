import apiClient from './api';
import type { StatusVariant } from '../utils/theme';

export const ALLOWED_QUEUE_STATUSES = [
  'WAITING',
  'CALLED',
  'IN_CONSULTATION',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;

export type BackendQueueStatus = (typeof ALLOWED_QUEUE_STATUSES)[number];

export interface QueueEntryRecord {
  id: string;
  tokenNumber: string;
  patientId: string;
  patientName?: string;
  patientPhone?: string;
  patientAge?: number;
  patientGender?: string;
  symptoms?: string;
  doctorId: string;
  doctorName?: string;
  department?: string;
  service?: string;
  status: BackendQueueStatus | string;
  priority?: string;
  predictedWaitMinutes?: number | null;
  queuePosition?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface QueuePredictionRecord {
  queueId: string;
  predictedWaitMinutes: number | null;
  confidenceLabel?: string;
  modelName?: string;
  updatedAt?: string;
}

export interface CreateQueuePayload {
  patientId: string;
  doctorId: string;
  priority?: string;
  symptoms?: string;
  service?: string;
}

function extractRefId(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return String(obj._id ?? obj.id ?? '');
  }
  return String(value);
}

function extractRefObject(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object') return undefined;
  return value as Record<string, unknown>;
}

function extractRefName(value: unknown): string | undefined {
  const obj = extractRefObject(value);
  if (!obj) return undefined;
  if (obj.name) return String(obj.name);
  if (obj.user && typeof obj.user === 'object') {
    const nested = obj.user as Record<string, unknown>;
    if (nested.name) return String(nested.name);
  }
  return undefined;
}

function extractWaitCandidate(raw: Record<string, unknown>): number | null {
  const candidate =
    raw.predictedWaitMinutes ??
    raw.predictedWaitTime ??
    raw.predicted_wait_time ??
    raw.estimatedWaitMinutes ??
    raw.estimated_wait_minutes ??
    raw.waitTime ??
    raw.wait_time;

  if (
    candidate !== undefined &&
    candidate !== null &&
    candidate !== '' &&
    !Number.isNaN(Number(candidate))
  ) {
    return Number(candidate);
  }
  return null;
}

function normalizeQueueEntry(raw: Record<string, unknown>): QueueEntryRecord {
  const patientRef = raw.patient ?? raw.patientId;
  const doctorRef = raw.doctor ?? raw.doctorId;
  const patientObj = extractRefObject(patientRef);

  return {
    id: String(raw._id ?? raw.id ?? ''),
    tokenNumber: String(
      raw.tokenNumber ?? raw.token ?? raw.queueNumber ?? raw._id ?? raw.id ?? '—'
    ),
    patientId: extractRefId(patientRef),
    patientName: raw.patientName
      ? String(raw.patientName)
      : extractRefName(patientRef),
    patientPhone: patientObj?.phone ? String(patientObj.phone) : undefined,
    patientAge:
      patientObj?.age !== undefined && !Number.isNaN(Number(patientObj.age))
        ? Number(patientObj.age)
        : undefined,
    patientGender: patientObj?.gender ? String(patientObj.gender) : undefined,
    symptoms: raw.symptoms
      ? String(raw.symptoms)
      : raw.reason
      ? String(raw.reason)
      : undefined,
    doctorId: extractRefId(doctorRef),
    doctorName: raw.doctorName
      ? String(raw.doctorName)
      : extractRefName(doctorRef),
    department: raw.department ? String(raw.department) : undefined,
    service: raw.service ? String(raw.service) : undefined,
    status: String(raw.status ?? 'WAITING').toUpperCase(),
    priority:
      raw.priority !== undefined && raw.priority !== null && String(raw.priority).trim() !== ''
        ? String(raw.priority).toUpperCase()
        : undefined,
    predictedWaitMinutes: extractWaitCandidate(raw),
    queuePosition:
      raw.position !== undefined && !Number.isNaN(Number(raw.position))
        ? Number(raw.position)
        : raw.queuePosition !== undefined && !Number.isNaN(Number(raw.queuePosition))
        ? Number(raw.queuePosition)
        : undefined,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

function normalizePrediction(
  queueId: string,
  raw: Record<string, unknown>
): QueuePredictionRecord {
  const numericCandidate =
    raw.predictedWaitMinutes ??
    raw.predictedWaitTime ??
    raw.predicted_wait_time ??
    raw.estimatedWaitMinutes ??
    raw.estimated_wait_minutes ??
    raw.waitTime ??
    raw.wait_time ??
    raw.prediction ??
    raw.minutes;

  const parsedNumber =
    numericCandidate !== undefined &&
    numericCandidate !== null &&
    !Number.isNaN(Number(numericCandidate))
      ? Number(numericCandidate)
      : null;

  return {
    queueId,
    predictedWaitMinutes: parsedNumber,
    confidenceLabel: raw.confidence ? String(raw.confidence) : undefined,
    modelName: raw.modelName
      ? String(raw.modelName)
      : raw.model
      ? String(raw.model)
      : undefined,
    updatedAt: raw.updatedAt
      ? String(raw.updatedAt)
      : raw.timestamp
      ? String(raw.timestamp)
      : undefined,
  };
}

export function mapQueueStatusToBadgeVariant(
  status?: string,
  priority?: string
): StatusVariant {
  const normalized = String(status || '').toUpperCase();
  const normalizedPriority = String(priority || '').toUpperCase();

  if (normalized === 'CALLED') {
    return 'called';
  }
  if (normalized === 'IN_CONSULTATION' || normalized === 'IN_PROGRESS' || normalized === 'SERVING') {
    return 'in_consultation';
  }
  if (normalized === 'COMPLETED' || normalized === 'DONE') {
    return 'completed';
  }
  if (normalized === 'CANCELLED' || normalized === 'CANCELED') {
    return 'cancelled';
  }
  if (normalized === 'NO_SHOW') {
    return 'no_show';
  }
  if (
    normalized === 'WAITING' &&
    (normalizedPriority === 'URGENT' ||
      normalizedPriority === 'EMERGENCY' ||
      normalizedPriority === 'HIGH')
  ) {
    return 'urgent';
  }
  return 'waiting';
}

export function isCancellationPermitted(status?: string): boolean {
  const normalized = String(status || '').toUpperCase();
  return normalized === 'WAITING' || normalized === 'CALLED';
}

/**
 * Permitted status transitions for DOCTOR role respecting clinical workflow.
 */
export const DOCTOR_PERMITTED_TRANSITIONS: Record<string, BackendQueueStatus[]> = {
  WAITING: ['CALLED', 'IN_CONSULTATION'],
  CALLED: ['IN_CONSULTATION', 'NO_SHOW'],
  IN_CONSULTATION: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function getPermittedDoctorTransitions(
  currentStatus?: string
): BackendQueueStatus[] {
  const upper = String(currentStatus || '').toUpperCase();
  return DOCTOR_PERMITTED_TRANSITIONS[upper] ?? [];
}

/**
 * Permitted status transitions for STAFF front-desk operations.
 */
export const STAFF_PERMITTED_TRANSITIONS: Record<string, BackendQueueStatus[]> = {
  WAITING: ['CALLED', 'IN_CONSULTATION', 'CANCELLED'],
  CALLED: ['IN_CONSULTATION', 'NO_SHOW', 'CANCELLED', 'WAITING'],
  IN_CONSULTATION: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function getPermittedStaffTransitions(
  currentStatus?: string
): BackendQueueStatus[] {
  const upper = String(currentStatus || '').toUpperCase();
  return STAFF_PERMITTED_TRANSITIONS[upper] ?? [];
}

export const queueService = {
  async joinQueue(payload: CreateQueuePayload): Promise<QueueEntryRecord> {
    const response = await apiClient.post('/queue', payload);
    const data = response.data?.data ?? response.data;
    const raw = (data?.queue ?? data?.entry ?? data) as Record<string, unknown>;
    return normalizeQueueEntry(raw);
  },

  async getQueueByDoctor(doctorId: string): Promise<QueueEntryRecord[]> {
    const response = await apiClient.get(`/queue/${encodeURIComponent(doctorId)}`);
    const data = response.data?.data ?? response.data;
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.queue)
      ? data.queue
      : Array.isArray(data?.entries)
      ? data.entries
      : [];
    return list.map((item: Record<string, unknown>) => normalizeQueueEntry(item));
  },

  async updateQueueStatus(
    queueId: string,
    status: BackendQueueStatus
  ): Promise<QueueEntryRecord> {
    const response = await apiClient.patch(
      `/queue/${encodeURIComponent(queueId)}/status`,
      { status }
    );
    const data = response.data?.data ?? response.data;
    const raw = (data?.queue ?? data?.entry ?? data) as Record<string, unknown>;
    return normalizeQueueEntry(raw);
  },

  async getQueuePrediction(queueId: string): Promise<QueuePredictionRecord> {
    const response = await apiClient.get(
      `/queue/${encodeURIComponent(queueId)}/prediction`
    );
    const data = response.data?.data ?? response.data;
    const raw = (data?.prediction && typeof data.prediction === 'object'
      ? data.prediction
      : data) as Record<string, unknown>;
    return normalizePrediction(queueId, raw);
  },
};

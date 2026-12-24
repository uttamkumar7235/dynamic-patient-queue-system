import { io, type Socket } from 'socket.io-client';
import {
  AUTH_UNAUTHORIZED_EVENT,
  TOKEN_STORAGE_KEY,
  extractApiErrorMessage,
} from './api';
import {
  queueService,
  type QueueEntryRecord,
  type QueuePredictionRecord,
} from './queueService';

export const SOCKET_URL =
  import.meta.env?.VITE_SOCKET_URL || 'http://localhost:5000';

export const SOCKET_EVENTS = {
  JOIN_QUEUE_ROOM: 'join_queue_room',
  JOINED_QUEUE_ROOM: 'joined_queue_room',
  QUEUE_UPDATE: 'queue_update',
  ERROR: 'error',
} as const;

export type QueueUpdateEventType =
  | 'queue_entry_added'
  | 'status_changed'
  | 'position_updated'
  | string;

export interface JoinQueueRoomPayload {
  queueId?: string;
  doctorId?: string;
}

export interface NormalizedQueueUpdateEvent {
  eventType: QueueUpdateEventType;
  queueId?: string;
  doctorId?: string;
  tokenNumber?: string;
  status?: string;
  queuePosition?: number;
  patientsAhead?: number;
  predictedWaitMinutes?: number | null;
  predictionAvailable?: boolean;
  entry?: Partial<QueueEntryRecord>;
  raw: Record<string, unknown>;
  receivedAt: string;
}

let socketInstance: Socket | null = null;
let activeConsumers = 0;

export function isSocketAuthError(error: unknown): boolean {
  const message =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '';

  const lower = message.toLowerCase();
  return (
    lower.includes('unauthorized') ||
    lower.includes('jwt') ||
    lower.includes('invalid token') ||
    lower.includes('token expired') ||
    lower.includes('missing token') ||
    lower.includes('no token') ||
    lower.includes('authentication') ||
    lower.includes('401')
  );
}

export function handleSocketAuthExpiration(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  disconnectSocketClient();
  window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
}

export function getSocketClient(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      auth: (cb) => {
        cb({
          token: localStorage.getItem(TOKEN_STORAGE_KEY) || '',
        });
      },
    });
  }
  return socketInstance;
}

export function acquireSocketConnection(): Socket {
  const socket = getSocketClient();
  activeConsumers += 1;

  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token && !socket.connected && !socket.active) {
    socket.connect();
  }
  return socket;
}

export function releaseSocketConnection(): void {
  activeConsumers = Math.max(0, activeConsumers - 1);
  if (activeConsumers === 0 && socketInstance) {
    socketInstance.disconnect();
  }
}

export function disconnectSocketClient(): void {
  activeConsumers = 0;
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function normalizeQueueUpdatePayload(
  rawInput: unknown
): NormalizedQueueUpdateEvent {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : {};

  const nestedEntry =
    raw.queueEntry && typeof raw.queueEntry === 'object'
      ? (raw.queueEntry as Record<string, unknown>)
      : raw.entry && typeof raw.entry === 'object'
      ? (raw.entry as Record<string, unknown>)
      : raw.data && typeof raw.data === 'object'
      ? ((raw.data as Record<string, unknown>).queue && typeof (raw.data as Record<string, unknown>).queue === 'object'
          ? ((raw.data as Record<string, unknown>).queue as Record<string, unknown>)
          : (raw.data as Record<string, unknown>))
      : undefined;

  const source = nestedEntry ? { ...raw, ...nestedEntry } : raw;

  const eventType = String(
    raw.eventType ?? raw.type ?? raw.event ?? 'status_changed'
  );

  const rawQueueId = source.queueId ?? source._id ?? source.id;
  const queueId = rawQueueId ? String(rawQueueId) : undefined;

  const rawDoctorRef = source.doctorId ?? source.doctor;
  const doctorId =
    typeof rawDoctorRef === 'string'
      ? rawDoctorRef
      : rawDoctorRef && typeof rawDoctorRef === 'object'
      ? String(
          (rawDoctorRef as Record<string, unknown>)._id ??
            (rawDoctorRef as Record<string, unknown>).id ??
            ''
        ) || undefined
      : undefined;

  const rawToken =
    source.tokenNumber ?? source.token ?? source.queueNumber;
  const tokenNumber = rawToken ? String(rawToken) : undefined;

  const status = source.status
    ? String(source.status).toUpperCase()
    : undefined;

  const rawPos = source.queuePosition ?? source.position;
  const queuePosition =
    rawPos !== undefined && rawPos !== null && !Number.isNaN(Number(rawPos))
      ? Number(rawPos)
      : undefined;

  const rawAhead = source.patientsAhead ?? source.aheadCount;
  const patientsAhead =
    rawAhead !== undefined &&
    rawAhead !== null &&
    !Number.isNaN(Number(rawAhead))
      ? Number(rawAhead)
      : undefined;

  const predictionObj =
    source.prediction && typeof source.prediction === 'object'
      ? (source.prediction as Record<string, unknown>)
      : undefined;

  const waitCandidate =
    source.predictedWaitTime ??
    source.predicted_wait_time ??
    source.predictedWaitMinutes ??
    source.estimatedWaitMinutes ??
    source.estimated_wait_minutes ??
    source.waitTime ??
    predictionObj?.predictedWaitTime ??
    predictionObj?.predicted_wait_time ??
    predictionObj?.estimatedWaitMinutes ??
    predictionObj?.minutes;

  const predictedWaitMinutes =
    waitCandidate !== undefined &&
    waitCandidate !== null &&
    waitCandidate !== '' &&
    !Number.isNaN(Number(waitCandidate))
      ? Number(waitCandidate)
      : undefined;

  return {
    eventType,
    queueId,
    doctorId,
    tokenNumber,
    status,
    queuePosition,
    patientsAhead,
    predictedWaitMinutes,
    predictionAvailable:
      predictedWaitMinutes !== undefined ? true : undefined,
    entry: nestedEntry
      ? {
          id: queueId,
          tokenNumber,
          doctorId,
          status,
          queuePosition,
          predictedWaitMinutes,
        }
      : undefined,
    raw,
    receivedAt: new Date().toISOString(),
  };
}

export async function fetchPredictionSafe(queueId: string): Promise<{
  prediction: QueuePredictionRecord | null;
  available: boolean;
  error: string | null;
}> {
  try {
    const prediction = await queueService.getQueuePrediction(queueId);
    const hasValue =
      prediction.predictedWaitMinutes !== null &&
      prediction.predictedWaitMinutes !== undefined &&
      !Number.isNaN(prediction.predictedWaitMinutes);

    return {
      prediction,
      available: hasValue,
      error: hasValue ? null : 'Prediction service returned no estimate yet.',
    };
  } catch (err) {
    return {
      prediction: null,
      available: false,
      error: extractApiErrorMessage(
        err,
        'ML waiting-time prediction service is currently unavailable.'
      ),
    };
  }
}

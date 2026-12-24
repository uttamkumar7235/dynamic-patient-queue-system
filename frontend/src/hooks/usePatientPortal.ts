import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth';
import { useQueueRoom } from './useSocket';
import { useOptionalPatientNotifications } from '../context/PatientNotificationContext';
import { extractApiErrorMessage } from '../services/api';
import { doctorService, type DoctorRecord } from '../services/doctorService';
import {
  patientService,
  type CreatePatientPayload,
  type PatientRecord,
} from '../services/patientService';
import {
  queueService,
  type CreateQueuePayload,
  type QueueEntryRecord,
  type QueuePredictionRecord,
} from '../services/queueService';
import type { NormalizedQueueUpdateEvent } from '../services/socket';

function getPatientIdStorageKey(userId: string): string {
  return `cliniqueue_patient_record_id:${userId}`;
}

function getActiveQueueStorageKey(userId: string): string {
  return `cliniqueue_active_queue_ref:${userId}`;
}

interface StoredQueueRef {
  queueId: string;
  doctorId: string;
}

const ACTIVE_QUEUE_STATUSES = new Set([
  'WAITING',
  'CALLED',
  'QUEUED',
  'PENDING',
  'CHECKED_IN',
  'IN_CONSULTATION',
  'IN_PROGRESS',
  'SERVING',
]);

export function usePatientPortal() {
  const { user } = useAuth();
  const notificationCtx = useOptionalPatientNotifications();

  const [patientId, setPatientId] = useState<string | null>(null);
  const [patientRecord, setPatientRecord] = useState<PatientRecord | null>(null);
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [doctorQueue, setDoctorQueue] = useState<QueueEntryRecord[]>([]);
  const [activeQueueEntry, setActiveQueueEntry] = useState<QueueEntryRecord | null>(null);
  const [realtimePatientsAhead, setRealtimePatientsAhead] = useState<number | null>(null);
  const [prediction, setPrediction] = useState<QueuePredictionRecord | null>(null);
  const [isPredictionLoading, setIsPredictionLoading] = useState(false);
  const [predictionError, setPredictionError] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const readStoredPatientId = useCallback(
    (userId: string, explicitId?: string): string | null => {
      if (explicitId) {
        localStorage.setItem(getPatientIdStorageKey(userId), explicitId);
        return explicitId;
      }
      return localStorage.getItem(getPatientIdStorageKey(userId));
    },
    []
  );

  const readStoredQueueRef = useCallback((userId: string): StoredQueueRef | null => {
    try {
      const raw = localStorage.getItem(getActiveQueueStorageKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredQueueRef>;
      if (parsed.queueId && parsed.doctorId) {
        return { queueId: parsed.queueId, doctorId: parsed.doctorId };
      }
    } catch {
      // Ignore malformed storage
    }
    return null;
  }, []);

  const saveQueueRef = useCallback((userId: string, ref: StoredQueueRef | null) => {
    if (!ref) {
      localStorage.removeItem(getActiveQueueStorageKey(userId));
      return;
    }
    localStorage.setItem(getActiveQueueStorageKey(userId), JSON.stringify(ref));
  }, []);

  const loadPredictionOnly = useCallback(async (queueId: string) => {
    setIsPredictionLoading(true);
    setPredictionError(null);
    try {
      const pred = await queueService.getQueuePrediction(queueId);
      if (
        pred.predictedWaitMinutes === null ||
        pred.predictedWaitMinutes === undefined ||
        Number.isNaN(pred.predictedWaitMinutes)
      ) {
        setPrediction(null);
        setPredictionError(
          'Prediction service did not return a waiting-time estimate for this token.'
        );
      } else {
        setPrediction(pred);
      }
    } catch (predErr) {
      setPrediction(null);
      setPredictionError(
        extractApiErrorMessage(
          predErr,
          'ML waiting-time prediction service is currently unavailable.'
        )
      );
    } finally {
      setIsPredictionLoading(false);
    }
  }, []);

  const loadPortalData = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!user) return;

      if (mode === 'initial') {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError(null);
      setPredictionError(null);

      try {
        const doctorList = await doctorService.getDoctors().catch((docErr) => {
          throw new Error(
            extractApiErrorMessage(docErr, 'Unable to load available doctors.')
          );
        });
        setDoctors(doctorList);

        const patientIdHint = readStoredPatientId(user.id, user.patientId);
        let loadedPatient: PatientRecord | null = null;
        try {
          loadedPatient = patientIdHint
            ? await patientService.getPatientById(patientIdHint)
            : await patientService.getMyPatient();
        } catch (patientErr) {
          setPatientRecord(null);
          setPatientId(patientIdHint);
          setError(
            extractApiErrorMessage(
              patientErr,
              patientIdHint
                ? `Unable to retrieve patient record (${patientIdHint}).`
                : 'Unable to retrieve your patient profile.'
            )
          );
          return;
        }

        const resolvedPatientId = loadedPatient?.id ?? null;
        if (resolvedPatientId) {
          readStoredPatientId(user.id, resolvedPatientId);
        }
        setPatientId(resolvedPatientId);
        setPatientRecord(loadedPatient);

        if (!resolvedPatientId) {
          setDoctorQueue([]);
          setActiveQueueEntry(null);
          setPrediction(null);
          setRealtimePatientsAhead(null);
          setLastSyncedAt(new Date().toISOString());
          return;
        }

        const storedQueueRef = readStoredQueueRef(user.id);
        let matchedDoctorId: string | null = storedQueueRef?.doctorId ?? null;
        let matchedQueueList: QueueEntryRecord[] = [];
        let matchedEntry: QueueEntryRecord | null = null;

        if (matchedDoctorId) {
          try {
            const list = await queueService.getQueueByDoctor(matchedDoctorId);
            const found =
              list.find((item) => item.id === storedQueueRef?.queueId) ??
              list.find(
                (item) =>
                  item.patientId === resolvedPatientId &&
                  ACTIVE_QUEUE_STATUSES.has(item.status.toUpperCase())
              ) ??
              null;

            if (found) {
              matchedQueueList = list;
              matchedEntry = found;
            }
          } catch {
            // Fall through to scan active doctors
          }
        }

        if (!matchedEntry && doctorList.length > 0) {
          for (const doc of doctorList) {
            if (doc.id === matchedDoctorId) continue;
            try {
              const list = await queueService.getQueueByDoctor(doc.id);
              const found = list.find(
                (item) =>
                  item.patientId === resolvedPatientId &&
                  ACTIVE_QUEUE_STATUSES.has(item.status.toUpperCase())
              );
              if (found) {
                matchedDoctorId = doc.id;
                matchedQueueList = list;
                matchedEntry = found;
                saveQueueRef(user.id, {
                  queueId: found.id,
                  doctorId: doc.id,
                });
                break;
              }
            } catch {
              // Continue inspecting other doctor queues
            }
          }
        }

        setDoctorQueue(matchedQueueList);
        setActiveQueueEntry(matchedEntry);
        setRealtimePatientsAhead(null);

        if (
          matchedEntry &&
          ACTIVE_QUEUE_STATUSES.has(matchedEntry.status.toUpperCase())
        ) {
          await loadPredictionOnly(matchedEntry.id);
        } else {
          setPrediction(null);
          setPredictionError(null);
        }

        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setError(
          extractApiErrorMessage(err, 'Unable to load patient dashboard data.')
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [
      user,
      readStoredPatientId,
      readStoredQueueRef,
      saveQueueRef,
      loadPredictionOnly,
    ]
  );

  useEffect(() => {
    loadPortalData('initial');
  }, [loadPortalData]);

  // Role-Based Socket Access (PATIENT): Join personal queue room ONLY
  const personalRooms = useMemo(() => {
    if (!user || user.role !== 'PATIENT' || !activeQueueEntry) {
      return [];
    }
    return [
      {
        queueId: activeQueueEntry.id,
        doctorId: activeQueueEntry.doctorId,
      },
    ];
  }, [user, activeQueueEntry]);

  const handlePersonalQueueUpdate = useCallback(
    (event: NormalizedQueueUpdateEvent) => {
      if (!activeQueueEntry) return;

      // Strictly ignore events containing personal info for a different queue entry
      const targetsPersonalEntry =
        !event.queueId || event.queueId === activeQueueEntry.id;

      if (targetsPersonalEntry) {
        setActiveQueueEntry((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            status: event.status ?? prev.status,
            tokenNumber: event.tokenNumber ?? prev.tokenNumber,
            queuePosition: event.queuePosition ?? prev.queuePosition,
            predictedWaitMinutes:
              event.predictedWaitMinutes !== undefined
                ? event.predictedWaitMinutes
                : prev.predictedWaitMinutes,
          };
        });

        if (event.patientsAhead !== undefined) {
          setRealtimePatientsAhead(event.patientsAhead);
        }

        if (event.predictedWaitMinutes !== undefined) {
          if (event.predictedWaitMinutes === null) {
            setPrediction(null);
            setPredictionError('Prediction service unavailable.');
          } else {
            setPrediction((prev) => ({
              queueId: activeQueueEntry.id,
              predictedWaitMinutes: event.predictedWaitMinutes ?? null,
              modelName: prev?.modelName,
              updatedAt: event.receivedAt,
            }));
            setPredictionError(null);
          }
        } else if (
          event.eventType === 'status_changed' ||
          event.eventType === 'position_updated'
        ) {
          // Fetch fresh ML prediction when status or position shifts
          void loadPredictionOnly(activeQueueEntry.id);
        }
      }

      // Sync anonymous queue ordering for the patient's doctor without exposing others' personal fields
      if (activeQueueEntry.doctorId) {
        void queueService
          .getQueueByDoctor(activeQueueEntry.doctorId)
          .then((list) => {
            setDoctorQueue(list);
            const updatedSelf = list.find((i) => i.id === activeQueueEntry.id);
            if (updatedSelf) {
              setActiveQueueEntry(updatedSelf);
            }
          })
          .catch(() => {
            // Retain existing state if silent sync fails
          });
      }

      setLastSyncedAt(event.receivedAt);
    },
    [activeQueueEntry, loadPredictionOnly]
  );

  const { connectionStatus, socketError, lastEvent } = useQueueRoom({
    enabled: Boolean(user?.role === 'PATIENT' && activeQueueEntry),
    rooms: personalRooms,
    onQueueUpdate: handlePersonalQueueUpdate,
  });

  const createPatientProfile = useCallback(
    async (payload: CreatePatientPayload) => {
      if (!user) throw new Error('Authenticated user is required.');
      setIsMutating(true);
      setError(null);
      try {
        const created = await patientService.createPatient(payload);
        if (!created.id) {
          throw new Error('Backend did not return a patient record ID.');
        }
        localStorage.setItem(getPatientIdStorageKey(user.id), created.id);
        setPatientId(created.id);
        setPatientRecord(created);
        await loadPortalData('refresh');
        return created;
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          'Unable to create patient profile.'
        );
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [user, loadPortalData]
  );

  const linkExistingPatientId = useCallback(
    async (candidatePatientId: string) => {
      if (!user) throw new Error('Authenticated user is required.');
      const trimmed = candidatePatientId.trim();
      if (!trimmed) {
        throw new Error('Please enter a valid Patient Record ID.');
      }
      setIsMutating(true);
      setError(null);
      try {
        const record = await patientService.getPatientById(trimmed);
        localStorage.setItem(getPatientIdStorageKey(user.id), record.id || trimmed);
        setPatientId(record.id || trimmed);
        setPatientRecord(record);
        await loadPortalData('refresh');
        return record;
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          'No patient record found for that ID.'
        );
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [user, loadPortalData]
  );

  const unlinkPatientRecord = useCallback(() => {
    if (!user) return;
    localStorage.removeItem(getPatientIdStorageKey(user.id));
    saveQueueRef(user.id, null);
    setPatientId(null);
    setPatientRecord(null);
    setDoctorQueue([]);
    setActiveQueueEntry(null);
    setPrediction(null);
    setRealtimePatientsAhead(null);
  }, [user, saveQueueRef]);

  const joinDoctorQueue = useCallback(
    async (payload: Omit<CreateQueuePayload, 'patientId'>) => {
      if (!user || !patientId) {
        throw new Error('Create or link a patient record before joining a queue.');
      }
      setIsMutating(true);
      setError(null);
      try {
        const entry = await queueService.joinQueue({
          ...payload,
          patientId,
        });
        saveQueueRef(user.id, {
          queueId: entry.id,
          doctorId: entry.doctorId || payload.doctorId,
        });
        await loadPortalData('refresh');
        return entry;
      } catch (err) {
        const message = extractApiErrorMessage(err, 'Unable to join queue.');
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [user, patientId, saveQueueRef, loadPortalData]
  );

  const cancelActiveQueue = useCallback(async () => {
    if (!user || !activeQueueEntry) return;
    setIsMutating(true);
    setError(null);
    try {
      const updated = await queueService.updateQueueStatus(
        activeQueueEntry.id,
        'CANCELLED'
      );
      setActiveQueueEntry(updated);
      saveQueueRef(user.id, null);
      await loadPortalData('refresh');
    } catch (err) {
      const message = extractApiErrorMessage(
        err,
        'Unable to cancel your queue entry.'
      );
      setError(message);
      throw new Error(message);
    } finally {
      setIsMutating(false);
    }
  }, [user, activeQueueEntry, saveQueueRef, loadPortalData]);

  const queueMetrics = useMemo(() => {
    const servingEntry =
      doctorQueue.find((item) => {
        const s = item.status.toUpperCase();
        return (
          s === 'IN_CONSULTATION' || s === 'IN_PROGRESS' || s === 'SERVING'
        );
      }) ??
      doctorQueue.find((item) => {
        const s = item.status.toUpperCase();
        return s === 'CALLED' || s === 'CALLING';
      }) ??
      null;

    const currentlyServingToken = servingEntry?.tokenNumber ?? null;
    const currentlyServingStatus = servingEntry?.status ?? null;

    if (!activeQueueEntry) {
      return {
        queuePosition: null as number | null,
        patientsAhead: null as number | null,
        totalWaitingInDoctorQueue: 0,
        currentlyServingToken,
        currentlyServingStatus,
      };
    }

    const activeEntries = doctorQueue.filter((item) =>
      ACTIVE_QUEUE_STATUSES.has(item.status.toUpperCase())
    );
    const waitingOnly = activeEntries.filter((item) => {
      const s = item.status.toUpperCase();
      return (
        s === 'WAITING' ||
        s === 'CALLED' ||
        s === 'QUEUED' ||
        s === 'PENDING'
      );
    });

    const indexInQueue = activeEntries.findIndex(
      (item) => item.id === activeQueueEntry.id
    );

    const position =
      activeQueueEntry.queuePosition ??
      (indexInQueue >= 0 ? indexInQueue + 1 : null);

    const indexInWaiting = waitingOnly.findIndex(
      (item) => item.id === activeQueueEntry.id
    );

    const upperSelfStatus = activeQueueEntry.status.toUpperCase();
    let ahead: number | null = realtimePatientsAhead;
    if (ahead === null) {
      if (
        upperSelfStatus === 'IN_CONSULTATION' ||
        upperSelfStatus === 'IN_PROGRESS' ||
        upperSelfStatus === 'SERVING' ||
        upperSelfStatus === 'CALLED' ||
        upperSelfStatus === 'CALLING'
      ) {
        ahead = 0;
      } else if (indexInWaiting >= 0) {
        ahead = indexInWaiting;
      } else if (position !== null) {
        ahead = Math.max(0, position - 1);
      }
    }

    return {
      queuePosition: position,
      patientsAhead: ahead,
      totalWaitingInDoctorQueue: waitingOnly.length,
      currentlyServingToken,
      currentlyServingStatus,
    };
  }, [activeQueueEntry, doctorQueue, realtimePatientsAhead]);

  const assignedDoctor = useMemo(() => {
    if (!activeQueueEntry?.doctorId) return null;
    return doctors.find((d) => d.id === activeQueueEntry.doctorId) ?? null;
  }, [activeQueueEntry, doctors]);

  const syncQueueContext = notificationCtx?.syncQueueContext;

  useEffect(() => {
    if (!syncQueueContext) return;
    syncQueueContext({
      queueId: activeQueueEntry?.id ?? null,
      tokenNumber: activeQueueEntry?.tokenNumber,
      status: activeQueueEntry?.status,
      doctorName: assignedDoctor?.name || activeQueueEntry?.doctorName,
      roomNumber: assignedDoctor?.roomNumber,
      queuePosition: queueMetrics.queuePosition,
      patientsAhead: queueMetrics.patientsAhead,
      predictedWaitMinutes:
        prediction?.predictedWaitMinutes ??
        activeQueueEntry?.predictedWaitMinutes ??
        null,
    });
  }, [
    syncQueueContext,
    activeQueueEntry,
    assignedDoctor,
    queueMetrics.queuePosition,
    queueMetrics.patientsAhead,
    prediction?.predictedWaitMinutes,
  ]);

  return {
    authUser: user,
    patientId,
    patientRecord,
    doctors,
    doctorQueue,
    activeQueueEntry,
    assignedDoctor,
    prediction,
    isPredictionLoading,
    predictionError,
    queueMetrics,
    isLoading,
    isRefreshing,
    isMutating,
    error,
    lastSyncedAt,
    connectionStatus,
    socketError,
    lastRealtimeEvent: lastEvent,
    refresh: () => loadPortalData('refresh'),
    refreshPrediction: () =>
      activeQueueEntry ? loadPredictionOnly(activeQueueEntry.id) : Promise.resolve(),
    createPatientProfile,
    linkExistingPatientId,
    unlinkPatientRecord,
    joinDoctorQueue,
    cancelActiveQueue,
  };
}

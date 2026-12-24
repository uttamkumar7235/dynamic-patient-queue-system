import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth';
import { useQueueRoom } from './useSocket';
import { extractApiErrorMessage } from '../services/api';
import { doctorService, type DoctorRecord } from '../services/doctorService';
import {
  patientService,
  type CreatePatientPayload,
  type PatientRecord,
} from '../services/patientService';
import {
  getPermittedStaffTransitions,
  queueService,
  type BackendQueueStatus,
  type CreateQueuePayload,
  type QueueEntryRecord,
  type QueuePredictionRecord,
} from '../services/queueService';
import type { NormalizedQueueUpdateEvent } from '../services/socket';

const SESSION_PATIENTS_STORAGE_KEY = 'cliniqueue_staff_session_patients';

function loadSessionPatients(): PatientRecord[] {
  try {
    const raw = localStorage.getItem(SESSION_PATIENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PatientRecord[]) : [];
  } catch {
    return [];
  }
}

function persistSessionPatients(patients: PatientRecord[]): void {
  try {
    localStorage.setItem(
      SESSION_PATIENTS_STORAGE_KEY,
      JSON.stringify(patients.slice(0, 50))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function useStaffPortal() {
  const { user } = useAuth();
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [queuesByDoctor, setQueuesByDoctor] = useState<
    Record<string, QueueEntryRecord[]>
  >({});
  const [predictionsByQueueId, setPredictionsByQueueId] = useState<
    Record<string, QueuePredictionRecord>
  >({});
  const [predictionLoadingIds, setPredictionLoadingIds] = useState<
    Record<string, boolean>
  >({});
  const [predictionErrorsById, setPredictionErrorsById] = useState<
    Record<string, string>
  >({});
  const [sessionPatients, setSessionPatients] = useState<PatientRecord[]>(() =>
    loadSessionPatients()
  );

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [togglingDoctorId, setTogglingDoctorId] = useState<string | null>(null);
  const [mutatingQueueId, setMutatingQueueId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const upsertSessionPatient = useCallback((record: PatientRecord) => {
    setSessionPatients((prev) => {
      const next = [record, ...prev.filter((item) => item.id !== record.id)];
      persistSessionPatients(next);
      return next;
    });
  }, []);

  const loadStaffPortal = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (mode === 'initial') {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        const [doctorList, patientList] = await Promise.all([
          doctorService.getDoctors(),
          patientService.getPatients().catch(() => []),
        ]);
        setDoctors(doctorList);
        if (patientList.length > 0) {
          setSessionPatients((prev) => {
            const merged = [...patientList, ...prev].filter(
              (item, index, list) => list.findIndex((candidate) => candidate.id === item.id) === index
            );
            persistSessionPatients(merged);
            return merged;
          });
        }

        const queueEntries = await Promise.all(
          doctorList.map(async (doc) => {
            try {
              const entries = await queueService.getQueueByDoctor(doc.id);
              return [doc.id, entries] as const;
            } catch {
              return [doc.id, [] as QueueEntryRecord[]] as const;
            }
          })
        );

        const queueMap: Record<string, QueueEntryRecord[]> = {};
        for (const [docId, entries] of queueEntries) {
          queueMap[docId] = entries;
        }
        setQueuesByDoctor(queueMap);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setError(
          extractApiErrorMessage(err, 'Unable to load staff operations data.')
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadStaffPortal('initial');
  }, [loadStaffPortal]);

  const fetchPredictionForQueueEntry = useCallback(async (queueId: string) => {
    setPredictionLoadingIds((prev) => ({ ...prev, [queueId]: true }));
    try {
      const pred = await queueService.getQueuePrediction(queueId);
      setPredictionsByQueueId((prev) => ({
        ...prev,
        [queueId]: pred,
      }));
      if (
        pred.predictedWaitMinutes === null ||
        pred.predictedWaitMinutes === undefined
      ) {
        setPredictionErrorsById((prev) => ({
          ...prev,
          [queueId]: 'Unavailable',
        }));
      } else {
        setPredictionErrorsById((prev) => {
          const next = { ...prev };
          delete next[queueId];
          return next;
        });
      }
      return pred;
    } catch (err) {
      setPredictionErrorsById((prev) => ({
        ...prev,
        [queueId]: extractApiErrorMessage(err, 'Prediction unavailable'),
      }));
      return null;
    } finally {
      setPredictionLoadingIds((prev) => ({ ...prev, [queueId]: false }));
    }
  }, []);

  // Role-Based Socket Access (STAFF): Join doctor-level queue rooms
  const staffDoctorRooms = useMemo(() => {
    if (!user || user.role !== 'STAFF') return [];
    return doctors.map((doc) => ({ doctorId: doc.id }));
  }, [user, doctors]);

  const handleStaffQueueUpdate = useCallback(
    (event: NormalizedQueueUpdateEvent) => {
      if (event.queueId && event.predictedWaitMinutes !== undefined) {
        if (event.predictedWaitMinutes !== null) {
          setPredictionsByQueueId((prev) => ({
            ...prev,
            [event.queueId!]: {
              queueId: event.queueId!,
              predictedWaitMinutes: event.predictedWaitMinutes ?? null,
              updatedAt: event.receivedAt,
            },
          }));
        }
      }

      const targetDoctorIds = event.doctorId
        ? [event.doctorId]
        : Object.keys(queuesByDoctor);

      if (event.queueId) {
        setQueuesByDoctor((prev) => {
          const next = { ...prev };
          for (const docId of targetDoctorIds) {
            const list = next[docId];
            if (!list) continue;
            next[docId] = list.map((item) => {
              if (item.id !== event.queueId) return item;
              return {
                ...item,
                status: event.status ?? item.status,
                tokenNumber: event.tokenNumber ?? item.tokenNumber,
                queuePosition: event.queuePosition ?? item.queuePosition,
                predictedWaitMinutes:
                  event.predictedWaitMinutes !== undefined
                    ? event.predictedWaitMinutes
                    : item.predictedWaitMinutes,
                updatedAt: event.receivedAt,
              };
            });
          }
          return next;
        });
      }

      // Refresh authoritative doctor queue(s) on backend push
      for (const docId of targetDoctorIds) {
        void queueService
          .getQueueByDoctor(docId)
          .then((freshList) => {
            setQueuesByDoctor((prev) => ({
              ...prev,
              [docId]: freshList,
            }));
            setLastSyncedAt(event.receivedAt);
          })
          .catch(() => {
            // Retain existing queue state
          });
      }

      if (
        event.queueId &&
        event.predictedWaitMinutes === undefined &&
        (event.eventType === 'position_updated' ||
          event.eventType === 'status_changed')
      ) {
        void fetchPredictionForQueueEntry(event.queueId);
      }
    },
    [queuesByDoctor, fetchPredictionForQueueEntry]
  );

  const { connectionStatus, socketError, lastEvent } = useQueueRoom({
    enabled: Boolean(user?.role === 'STAFF' && doctors.length > 0),
    rooms: staffDoctorRooms,
    onQueueUpdate: handleStaffQueueUpdate,
  });

  const registerPatient = useCallback(
    async (payload: CreatePatientPayload): Promise<PatientRecord> => {
      setIsMutating(true);
      setActionError(null);
      try {
        const created = await patientService.createPatient(payload);
        upsertSessionPatient(created);
        return created;
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          'Unable to register patient.'
        );
        setActionError(message);
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [upsertSessionPatient]
  );

  const lookupPatientById = useCallback(
    async (patientId: string): Promise<PatientRecord> => {
      const trimmed = patientId.trim();
      if (!trimmed) {
        throw new Error('Enter a Patient Record ID to look up.');
      }
      setIsMutating(true);
      setActionError(null);
      try {
        const found = await patientService.getPatientById(trimmed);
        upsertSessionPatient(found);
        return found;
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          `No patient found for ID "${trimmed}".`
        );
        setActionError(message);
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [upsertSessionPatient]
  );

  const updateDoctorAvailability = useCallback(
    async (doctorId: string, nextAvailable: boolean) => {
      setTogglingDoctorId(doctorId);
      setActionError(null);
      try {
        const updated = await doctorService.updateAvailability(
          doctorId,
          nextAvailable
        );
        setDoctors((prev) =>
          prev.map((doc) => (doc.id === doctorId ? { ...doc, ...updated } : doc))
        );
      } catch (err) {
        setActionError(
          extractApiErrorMessage(
            err,
            'Unable to update doctor availability.'
          )
        );
      } finally {
        setTogglingDoctorId(null);
      }
    },
    []
  );

  const addPatientToQueue = useCallback(
    async (payload: CreateQueuePayload): Promise<QueueEntryRecord> => {
      setIsMutating(true);
      setActionError(null);
      try {
        const created = await queueService.joinQueue(payload);
        const targetDoctorId = created.doctorId || payload.doctorId;

        const updatedList = await queueService.getQueueByDoctor(targetDoctorId);
        setQueuesByDoctor((prev) => ({
          ...prev,
          [targetDoctorId]: updatedList,
        }));
        setLastSyncedAt(new Date().toISOString());

        const matched =
          updatedList.find((item) => item.id === created.id) ?? created;
        return matched;
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          'Unable to add patient to queue.'
        );
        setActionError(message);
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    []
  );

  const updateQueueStatus = useCallback(
    async (
      doctorId: string,
      queueId: string,
      nextStatus: BackendQueueStatus
    ) => {
      const currentList = queuesByDoctor[doctorId] || [];
      const currentEntry = currentList.find((item) => item.id === queueId);
      if (currentEntry) {
        const permitted = getPermittedStaffTransitions(currentEntry.status);
        if (!permitted.includes(nextStatus)) {
          setActionError(
            `Transition from ${currentEntry.status} to ${nextStatus} is not permitted.`
          );
          return;
        }
      }

      setMutatingQueueId(queueId);
      setActionError(null);
      try {
        await queueService.updateQueueStatus(queueId, nextStatus);
        const updatedList = await queueService.getQueueByDoctor(doctorId);
        setQueuesByDoctor((prev) => ({
          ...prev,
          [doctorId]: updatedList,
        }));
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setActionError(
          extractApiErrorMessage(
            err,
            `Unable to update queue status to ${nextStatus}.`
          )
        );
      } finally {
        setMutatingQueueId(null);
      }
    },
    [queuesByDoctor]
  );

  const overview = useMemo(() => {
    const allEntries: Array<QueueEntryRecord & { resolvedDoctorName: string }> = [];
    const doctorById = new Map(doctors.map((d) => [d.id, d]));

    let waitingTotal = 0;
    let calledTotal = 0;
    let inConsultationTotal = 0;
    let completedTotal = 0;

    for (const [doctorId, list] of Object.entries(queuesByDoctor)) {
      const doc = doctorById.get(doctorId);
      for (const entry of list) {
        const s = entry.status.toUpperCase();
        if (s === 'WAITING') waitingTotal++;
        else if (s === 'CALLED') calledTotal++;
        else if (s === 'IN_CONSULTATION') inConsultationTotal++;
        else if (s === 'COMPLETED') completedTotal++;

        allEntries.push({
          ...entry,
          resolvedDoctorName: entry.doctorName || doc?.name || 'Clinician',
        });
      }
    }

    const recentActivity = [...allEntries].sort((a, b) => {
      const tA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const tB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return tB - tA;
    });

    const availableDoctorsCount = doctors.filter((d) => d.isAvailable).length;

    return {
      totalActiveQueue: waitingTotal + calledTotal + inConsultationTotal,
      waitingTotal,
      calledTotal,
      inConsultationTotal,
      completedTotal,
      availableDoctorsCount,
      totalDoctorsCount: doctors.length,
      recentActivity: recentActivity.slice(0, 10),
    };
  }, [doctors, queuesByDoctor]);

  return {
    doctors,
    queuesByDoctor,
    predictionsByQueueId,
    predictionLoadingIds,
    predictionErrorsById,
    sessionPatients,
    overview,
    isLoading,
    isRefreshing,
    isMutating,
    togglingDoctorId,
    mutatingQueueId,
    error,
    actionError,
    lastSyncedAt,
    connectionStatus,
    socketError,
    lastRealtimeEvent: lastEvent,
    clearActionError: () => setActionError(null),
    refresh: () => loadStaffPortal('refresh'),
    registerPatient,
    lookupPatientById,
    updateDoctorAvailability,
    addPatientToQueue,
    updateQueueStatus,
    fetchPredictionForQueueEntry,
  };
}

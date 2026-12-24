import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth';
import { useQueueRoom } from './useSocket';
import { extractApiErrorMessage } from '../services/api';
import { doctorService, type DoctorRecord } from '../services/doctorService';
import {
  getPermittedDoctorTransitions,
  queueService,
  type BackendQueueStatus,
  type QueueEntryRecord,
} from '../services/queueService';
import type { NormalizedQueueUpdateEvent } from '../services/socket';

function getDoctorLinkStorageKey(userId: string): string {
  return `cliniqueue_doctor_record_id:${userId}`;
}

export function useDoctorPortal() {
  const { user } = useAuth();

  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [doctorProfile, setDoctorProfile] = useState<DoctorRecord | null>(null);
  const [queueEntries, setQueueEntries] = useState<QueueEntryRecord[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTogglingAvailability, setIsTogglingAvailability] = useState(false);
  const [mutatingQueueId, setMutatingQueueId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const loadDoctorPortal = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!user) return;

      if (mode === 'initial') {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        const doctorList = await doctorService.getDoctors();

        setDoctors(doctorList);

        const storedDoctorId = localStorage.getItem(
          getDoctorLinkStorageKey(user.id)
        );
        const matchedFromList = doctorList.find(
          (doc) =>
            (user.doctorId && doc.id === user.doctorId) ||
            (storedDoctorId && doc.id === storedDoctorId) ||
            (doc.userId && doc.userId === user.id) ||
            (doc.email &&
              doc.email.toLowerCase() === user.email.toLowerCase())
        );

        const resolvedDoctorId =
          user.doctorId || storedDoctorId || matchedFromList?.id || null;

        if (!resolvedDoctorId) {
          setDoctorProfile(null);
          setQueueEntries([]);
          setLastSyncedAt(new Date().toISOString());
          return;
        }

        localStorage.setItem(
          getDoctorLinkStorageKey(user.id),
          resolvedDoctorId
        );

        const [profile, queue] = await Promise.all([
          doctorService.getDoctorById(resolvedDoctorId),
          queueService.getQueueByDoctor(resolvedDoctorId),
        ]);

        setDoctorProfile(profile);
        setQueueEntries(queue);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setError(
          extractApiErrorMessage(err, 'Unable to load doctor dashboard data.')
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    loadDoctorPortal('initial');
  }, [loadDoctorPortal]);

  // Role-Based Socket Access (DOCTOR): Join doctor-level queue room
  const doctorRooms = useMemo(() => {
    if (!user || user.role !== 'DOCTOR' || !doctorProfile) {
      return [];
    }
    return [{ doctorId: doctorProfile.id }];
  }, [user, doctorProfile]);

  const handleDoctorQueueUpdate = useCallback(
    (event: NormalizedQueueUpdateEvent) => {
      if (!doctorProfile) return;
      if (event.doctorId && event.doctorId !== doctorProfile.id) return;

      // Apply immediate in-memory patch when matching entry exists
      if (event.queueId) {
        setQueueEntries((prev) =>
          prev.map((item) => {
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
          })
        );
      }

      // Sync authoritative queue list from backend (handles queue_entry_added, position_updated, etc.)
      void queueService
        .getQueueByDoctor(doctorProfile.id)
        .then((freshList) => {
          setQueueEntries(freshList);
          setLastSyncedAt(event.receivedAt);
        })
        .catch(() => {
          // Keep optimistic in-place state if background sync fails
        });
    },
    [doctorProfile]
  );

  const { connectionStatus, socketError, lastEvent } = useQueueRoom({
    enabled: Boolean(user?.role === 'DOCTOR' && doctorProfile),
    rooms: doctorRooms,
    onQueueUpdate: handleDoctorQueueUpdate,
  });

  const selectDoctorProfile = useCallback(
    async (doctorId: string) => {
      if (!user || !doctorId) return;
      localStorage.setItem(getDoctorLinkStorageKey(user.id), doctorId);
      await loadDoctorPortal('refresh');
    },
    [user, loadDoctorPortal]
  );

  const toggleAvailability = useCallback(async () => {
    if (!doctorProfile) return;
    setIsTogglingAvailability(true);
    setActionError(null);

    try {
      const nextAvailability = !doctorProfile.isAvailable;
      const updated = await doctorService.updateAvailability(
        doctorProfile.id,
        nextAvailability
      );
      setDoctorProfile((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              isAvailable: updated.isAvailable,
            }
          : updated
      );
    } catch (err) {
      setActionError(
        extractApiErrorMessage(
          err,
          'Unable to update doctor availability status.'
        )
      );
    } finally {
      setIsTogglingAvailability(false);
    }
  }, [doctorProfile]);

  const updatePatientQueueStatus = useCallback(
    async (queueId: string, nextStatus: BackendQueueStatus) => {
      const entry = queueEntries.find((item) => item.id === queueId);
      if (entry) {
        const permitted = getPermittedDoctorTransitions(entry.status);
        if (!permitted.includes(nextStatus)) {
          setActionError(
            `Transition from ${entry.status} to ${nextStatus} is not permitted.`
          );
          return;
        }
      }

      setMutatingQueueId(queueId);
      setActionError(null);

      try {
        await queueService.updateQueueStatus(queueId, nextStatus);
        if (doctorProfile) {
          const updatedQueue = await queueService.getQueueByDoctor(
            doctorProfile.id
          );
          setQueueEntries(updatedQueue);
        }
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
    [queueEntries, doctorProfile]
  );

  const summary = useMemo(() => {
    const waitingList = queueEntries.filter(
      (item) => item.status.toUpperCase() === 'WAITING'
    );
    const calledList = queueEntries.filter(
      (item) => item.status.toUpperCase() === 'CALLED'
    );
    const inConsultationEntry =
      queueEntries.find(
        (item) => item.status.toUpperCase() === 'IN_CONSULTATION'
      ) ?? null;
    const completedList = queueEntries.filter(
      (item) => item.status.toUpperCase() === 'COMPLETED'
    );
    const cancelledOrNoShowList = queueEntries.filter((item) => {
      const s = item.status.toUpperCase();
      return s === 'CANCELLED' || s === 'NO_SHOW';
    });

    const currentFocusPatient = inConsultationEntry ?? calledList[0] ?? null;
    const upcomingPatients = queueEntries.filter((item) => {
      const s = item.status.toUpperCase();
      if (s !== 'WAITING' && s !== 'CALLED') return false;
      return currentFocusPatient ? item.id !== currentFocusPatient.id : true;
    });

    return {
      waitingCount: waitingList.length,
      calledCount: calledList.length,
      completedCount: completedList.length,
      cancelledOrNoShowCount: cancelledOrNoShowList.length,
      hasActiveConsultation: Boolean(inConsultationEntry),
      inConsultationEntry,
      currentFocusPatient,
      upcomingPatients,
    };
  }, [queueEntries]);

  return {
    authUser: user,
    doctors,
    doctorProfile,
    queueEntries,
    summary,
    isLoading,
    isRefreshing,
    isTogglingAvailability,
    mutatingQueueId,
    error,
    actionError,
    lastSyncedAt,
    connectionStatus,
    socketError,
    lastRealtimeEvent: lastEvent,
    clearActionError: () => setActionError(null),
    refresh: () => loadDoctorPortal('refresh'),
    selectDoctorProfile,
    toggleAvailability,
    updatePatientQueueStatus,
  };
}

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  SOCKET_EVENTS,
  acquireSocketConnection,
  normalizeQueueUpdatePayload,
  releaseSocketConnection,
  type NormalizedQueueUpdateEvent,
} from '../services/socket';
import { formatWaitDuration } from '../utils/formatters';

export type PatientNotificationSeverity =
  | 'urgent'
  | 'approaching'
  | 'info'
  | 'completed';

export interface PatientNotificationItem {
  id: string;
  title: string;
  message: string;
  severity: PatientNotificationSeverity;
  tokenNumber?: string;
  doctorName?: string;
  roomNumber?: string;
  patientsAhead?: number | null;
  queuePosition?: number | null;
  predictedWaitMinutes?: number | null;
  eventType: string;
  createdAt: string;
  read: boolean;
}

export interface PatientQueueSnapshot {
  queueId: string | null;
  tokenNumber?: string;
  status?: string;
  doctorName?: string;
  roomNumber?: string;
  queuePosition: number | null;
  patientsAhead: number | null;
  predictedWaitMinutes: number | null;
}

interface PatientNotificationContextValue {
  notifications: PatientNotificationItem[];
  unreadCount: number;
  activeBannerAlert: PatientNotificationItem | null;
  activeToast: PatientNotificationItem | null;
  soundEnabled: boolean;
  isApproachingTurn: boolean;
  toggleSound: () => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissAlert: (id: string) => void;
  dismissToast: () => void;
  clearAll: () => void;
  syncQueueContext: (snapshot: PatientQueueSnapshot) => void;
}

const PatientNotificationContext = createContext<
  PatientNotificationContextValue | undefined
>(undefined);

const MAX_NOTIFICATIONS = 25;
const APPROACHING_PATIENTS_THRESHOLD = 2;
const APPROACHING_WAIT_MINUTES_THRESHOLD = 10;

function getStorageKey(userId: string): string {
  return `cliniqueue_patient_notifications:${userId}`;
}

function getSoundPrefKey(userId: string): string {
  return `cliniqueue_patient_sound_enabled:${userId}`;
}

function playGentleChime(isUrgent: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = isUrgent ? [587.33, 783.99, 987.77] : [523.25, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });

    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1200);
  } catch {
    // Browser audio autoplay or Web Audio API unavailable — ignore silently
  }
}

interface NotificationDraft {
  milestoneKey: string;
  title: string;
  message: string;
  severity: PatientNotificationSeverity;
}

function buildApproachingOrStatusDraft(params: {
  status?: string;
  tokenNumber?: string;
  doctorName?: string;
  roomNumber?: string;
  patientsAhead?: number | null;
  queuePosition?: number | null;
  predictedWaitMinutes?: number | null;
  eventType: string;
  forcePositionUpdate?: boolean;
}): NotificationDraft | null {
  const upperStatus = (params.status || '').toUpperCase();
  const tokenLabel = params.tokenNumber ? `Token ${params.tokenNumber}` : 'Your visit';
  const doctorLabel = params.doctorName || 'your physician';
  const suiteLabel = params.roomNumber ? `Suite ${params.roomNumber}` : 'the consultation room';

  if (upperStatus === 'CALLED' || upperStatus === 'CALLING') {
    return {
      milestoneKey: 'STATUS:CALLED',
      title: 'It’s Your Turn Now',
      message: `${tokenLabel} has been called. Please proceed to ${suiteLabel} to see ${doctorLabel}.`,
      severity: 'urgent',
    };
  }

  if (upperStatus === 'IN_CONSULTATION' || upperStatus === 'SERVING') {
    return {
      milestoneKey: 'STATUS:IN_CONSULTATION',
      title: 'Consultation Underway',
      message: `${tokenLabel} with ${doctorLabel} is now in consultation.`,
      severity: 'info',
    };
  }

  if (upperStatus === 'COMPLETED' || upperStatus === 'DONE') {
    return {
      milestoneKey: 'STATUS:COMPLETED',
      title: 'Visit Completed',
      message: `Your consultation with ${doctorLabel} has been marked complete. Thank you for visiting.`,
      severity: 'completed',
    };
  }

  if (upperStatus === 'CANCELLED' || upperStatus === 'CANCELED') {
    return {
      milestoneKey: 'STATUS:CANCELLED',
      title: 'Visit Cancelled',
      message: `${tokenLabel} has been cancelled. You may check in again whenever needed.`,
      severity: 'info',
    };
  }

  const ahead = params.patientsAhead;
  const pos = params.queuePosition;
  const wait = params.predictedWaitMinutes;

  if (ahead !== null && ahead !== undefined) {
    if (ahead === 0) {
      return {
        milestoneKey: 'AHEAD:0',
        title: 'You Are Next in Line',
        message: `You are next to see ${doctorLabel}. Please stay near ${suiteLabel} so you are ready when called.`,
        severity: 'approaching',
      };
    }

    if (ahead <= APPROACHING_PATIENTS_THRESHOLD) {
      return {
        milestoneKey: `AHEAD:${ahead}`,
        title: 'Your Turn Is Approaching',
        message: `Only ${ahead} ${
          ahead === 1 ? 'patient' : 'patients'
        } ahead of ${tokenLabel} for ${doctorLabel}. Please begin making your way toward the waiting lounge.`,
        severity: 'approaching',
      };
    }
  }

  if (pos !== null && pos !== undefined && pos <= 2) {
    return {
      milestoneKey: `POS:${pos}`,
      title: pos === 1 ? 'You Are Next in Line' : 'Your Turn Is Approaching',
      message:
        pos === 1
          ? `You are #1 in line for ${doctorLabel}. Please remain close to ${suiteLabel}.`
          : `You are now #${pos} in line for ${doctorLabel}. Your consultation will begin soon.`,
      severity: 'approaching',
    };
  }

  if (
    wait !== null &&
    wait !== undefined &&
    !Number.isNaN(wait) &&
    wait <= APPROACHING_WAIT_MINUTES_THRESHOLD
  ) {
    return {
      milestoneKey: 'WAIT:LE_10',
      title: 'Estimated Wait Under 10 Minutes',
      message: `${tokenLabel} is expected in about ${formatWaitDuration(
        wait
      )} with ${doctorLabel}. Please stay nearby.`,
      severity: 'approaching',
    };
  }

  if (
    params.forcePositionUpdate &&
    (params.eventType === 'position_updated' ||
      params.eventType === 'status_changed')
  ) {
    const posText = pos ? `Position #${pos}` : 'Queue updated';
    const aheadText =
      ahead !== null && ahead !== undefined
        ? `${ahead} ${ahead === 1 ? 'patient' : 'patients'} ahead`
        : '';
    const waitText =
      wait !== null && wait !== undefined
        ? `Est. wait ${formatWaitDuration(wait)}`
        : '';
    const details = [posText, aheadText, waitText].filter(Boolean).join(' · ');

    return {
      milestoneKey: `UPDATE:${pos ?? ''}:${ahead ?? ''}:${upperStatus}`,
      title: 'Live Queue Update',
      message: details
        ? `${tokenLabel} updated — ${details}.`
        : `${tokenLabel} status was updated for ${doctorLabel}.`,
      severity: 'info',
    };
  }

  return null;
}

export function PatientNotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isAuthenticated } = useAuth();
  const isPatient = Boolean(isAuthenticated && user?.role === 'PATIENT');

  const [notifications, setNotifications] = useState<PatientNotificationItem[]>(
    []
  );
  const [dismissedBannerIds, setDismissedBannerIds] = useState<string[]>([]);
  const [activeToast, setActiveToast] =
    useState<PatientNotificationItem | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  const snapshotRef = useRef<PatientQueueSnapshot>({
    queueId: null,
    queuePosition: null,
    patientsAhead: null,
    predictedWaitMinutes: null,
  });
  const firedMilestonesRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Load persisted notifications & sound preference for this patient session
  useEffect(() => {
    if (!isPatient || !user) {
      setNotifications([]);
      setActiveToast(null);
      firedMilestonesRef.current.clear();
      return;
    }

    try {
      const saved = sessionStorage.getItem(getStorageKey(user.id));
      if (saved) {
        const parsed = JSON.parse(saved) as PatientNotificationItem[];
        if (Array.isArray(parsed)) {
          setNotifications(parsed.slice(0, MAX_NOTIFICATIONS));
        }
      }
      const savedSound = localStorage.getItem(getSoundPrefKey(user.id));
      setSoundEnabled(savedSound === 'true');
    } catch {
      // Ignore storage access errors
    }
  }, [isPatient, user]);

  useEffect(() => {
    if (!isPatient || !user) return;
    try {
      sessionStorage.setItem(
        getStorageKey(user.id),
        JSON.stringify(notifications.slice(0, MAX_NOTIFICATIONS))
      );
    } catch {
      // Ignore storage write errors
    }
  }, [isPatient, user, notifications]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (user) {
        try {
          localStorage.setItem(getSoundPrefKey(user.id), String(next));
        } catch {
          // Ignore storage error
        }
      }
      if (next) {
        playGentleChime(false);
      }
      return next;
    });
  }, [user]);

  const pushNotification = useCallback(
    (
      draft: NotificationDraft,
      meta: {
        queueId?: string | null;
        tokenNumber?: string;
        doctorName?: string;
        roomNumber?: string;
        patientsAhead?: number | null;
        queuePosition?: number | null;
        predictedWaitMinutes?: number | null;
        eventType: string;
        createdAt?: string;
      }
    ) => {
      const scopedMilestone = `${meta.queueId || 'active'}:${draft.milestoneKey}`;
      if (firedMilestonesRef.current.has(scopedMilestone)) {
        return;
      }
      firedMilestonesRef.current.add(scopedMilestone);

      const item: PatientNotificationItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: draft.title,
        message: draft.message,
        severity: draft.severity,
        tokenNumber: meta.tokenNumber,
        doctorName: meta.doctorName,
        roomNumber: meta.roomNumber,
        patientsAhead: meta.patientsAhead,
        queuePosition: meta.queuePosition,
        predictedWaitMinutes: meta.predictedWaitMinutes,
        eventType: meta.eventType,
        createdAt: meta.createdAt || new Date().toISOString(),
        read: false,
      };

      setNotifications((prev) => [item, ...prev].slice(0, MAX_NOTIFICATIONS));

      if (draft.severity === 'urgent' || draft.severity === 'approaching') {
        setActiveToast(item);
        if (toastTimerRef.current) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setActiveToast((curr) => (curr?.id === item.id ? null : curr));
        }, 9000);

        if (soundEnabledRef.current) {
          playGentleChime(draft.severity === 'urgent');
        }
      }
    },
    []
  );

  // Subscribe once to existing `queue_update` socket event for the authenticated patient
  useEffect(() => {
    if (!isPatient) return;

    const socket = acquireSocketConnection();

    const handleQueueUpdate = (rawPayload: unknown) => {
      const event: NormalizedQueueUpdateEvent =
        normalizeQueueUpdatePayload(rawPayload);
      const current = snapshotRef.current;

      // Privacy safeguard: if payload explicitly names a different queueId than the patient's active token, skip
      if (event.queueId && current.queueId && event.queueId !== current.queueId) {
        return;
      }

      const mergedStatus = event.status ?? current.status;
      const mergedToken = event.tokenNumber ?? current.tokenNumber;
      const mergedAhead =
        event.patientsAhead !== undefined
          ? event.patientsAhead
          : current.patientsAhead;
      const mergedPos =
        event.queuePosition !== undefined
          ? event.queuePosition
          : current.queuePosition;
      const mergedWait =
        event.predictedWaitMinutes !== undefined
          ? event.predictedWaitMinutes
          : current.predictedWaitMinutes;

      const draft = buildApproachingOrStatusDraft({
        status: mergedStatus,
        tokenNumber: mergedToken,
        doctorName: current.doctorName,
        roomNumber: current.roomNumber,
        patientsAhead: mergedAhead,
        queuePosition: mergedPos,
        predictedWaitMinutes: mergedWait,
        eventType: event.eventType,
        forcePositionUpdate: true,
      });

      if (draft) {
        pushNotification(draft, {
          queueId: event.queueId || current.queueId,
          tokenNumber: mergedToken,
          doctorName: current.doctorName,
          roomNumber: current.roomNumber,
          patientsAhead: mergedAhead,
          queuePosition: mergedPos,
          predictedWaitMinutes: mergedWait,
          eventType: event.eventType,
          createdAt: event.receivedAt,
        });
      }
    };

    socket.on(SOCKET_EVENTS.QUEUE_UPDATE, handleQueueUpdate);

    return () => {
      socket.off(SOCKET_EVENTS.QUEUE_UPDATE, handleQueueUpdate);
      releaseSocketConnection();
    };
  }, [isPatient, pushNotification]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const syncQueueContext = useCallback(
    (snapshot: PatientQueueSnapshot) => {
      const prev = snapshotRef.current;
      snapshotRef.current = snapshot;

      if (!snapshot.queueId) {
        return;
      }

      // If switching to a brand new queue visit, reset milestone tracking for the new queueId
      if (prev.queueId && prev.queueId !== snapshot.queueId) {
        setDismissedBannerIds([]);
      }

      const draft = buildApproachingOrStatusDraft({
        status: snapshot.status,
        tokenNumber: snapshot.tokenNumber,
        doctorName: snapshot.doctorName,
        roomNumber: snapshot.roomNumber,
        patientsAhead: snapshot.patientsAhead,
        queuePosition: snapshot.queuePosition,
        predictedWaitMinutes: snapshot.predictedWaitMinutes,
        eventType: 'status_sync',
        forcePositionUpdate: false,
      });

      if (draft) {
        pushNotification(draft, {
          queueId: snapshot.queueId,
          tokenNumber: snapshot.tokenNumber,
          doctorName: snapshot.doctorName,
          roomNumber: snapshot.roomNumber,
          patientsAhead: snapshot.patientsAhead,
          queuePosition: snapshot.queuePosition,
          predictedWaitMinutes: snapshot.predictedWaitMinutes,
          eventType: 'status_sync',
        });
      }
    },
    [pushNotification]
  );

  const markAsRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const dismissAlert = useCallback((id: string) => {
    setDismissedBannerIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    setActiveToast(null);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const activeBannerAlert = useMemo(() => {
    return (
      notifications.find(
        (item) =>
          (item.severity === 'urgent' || item.severity === 'approaching') &&
          !item.read &&
          !dismissedBannerIds.includes(item.id)
      ) ?? null
    );
  }, [notifications, dismissedBannerIds]);

  const isApproachingTurn = useMemo(() => {
    const snap = snapshotRef.current;
    const upper = (snap.status || '').toUpperCase();
    if (upper === 'CALLED' || upper === 'CALLING') return true;
    if (
      snap.patientsAhead !== null &&
      snap.patientsAhead <= APPROACHING_PATIENTS_THRESHOLD &&
      upper !== 'COMPLETED' &&
      upper !== 'CANCELLED'
    ) {
      return true;
    }
    if (
      snap.predictedWaitMinutes !== null &&
      snap.predictedWaitMinutes <= APPROACHING_WAIT_MINUTES_THRESHOLD &&
      upper === 'WAITING'
    ) {
      return true;
    }
    return Boolean(activeBannerAlert);
  }, [activeBannerAlert, notifications]);

  const value = useMemo<PatientNotificationContextValue>(
    () => ({
      notifications,
      unreadCount,
      activeBannerAlert,
      activeToast,
      soundEnabled,
      isApproachingTurn,
      toggleSound,
      markAsRead,
      markAllAsRead,
      dismissAlert,
      dismissToast,
      clearAll,
      syncQueueContext,
    }),
    [
      notifications,
      unreadCount,
      activeBannerAlert,
      activeToast,
      soundEnabled,
      isApproachingTurn,
      toggleSound,
      markAsRead,
      markAllAsRead,
      dismissAlert,
      dismissToast,
      clearAll,
      syncQueueContext,
    ]
  );

  return (
    <PatientNotificationContext.Provider value={value}>
      {children}
    </PatientNotificationContext.Provider>
  );
}

export function usePatientNotifications(): PatientNotificationContextValue {
  const ctx = useContext(PatientNotificationContext);
  if (!ctx) {
    throw new Error(
      'usePatientNotifications must be used within a PatientNotificationProvider'
    );
  }
  return ctx;
}

export function useOptionalPatientNotifications(): PatientNotificationContextValue | null {
  return useContext(PatientNotificationContext) ?? null;
}

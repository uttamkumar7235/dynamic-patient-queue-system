import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import {
  SOCKET_EVENTS,
  acquireSocketConnection,
  handleSocketAuthExpiration,
  isSocketAuthError,
  normalizeQueueUpdatePayload,
  releaseSocketConnection,
  type JoinQueueRoomPayload,
  type NormalizedQueueUpdateEvent,
} from '../services/socket';

export type SocketConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export function useSocketConnection(enabled = true) {
  const { isAuthenticated, token } = useAuth();
  const [status, setStatus] = useState<SocketConnectionStatus>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shouldConnect = enabled && isAuthenticated && Boolean(token);

  useEffect(() => {
    if (!shouldConnect) {
      setStatus('disconnected');
      setErrorMessage(null);
      return;
    }

    const socket = acquireSocketConnection();
    setStatus(socket.connected ? 'connected' : 'connecting');

    const handleConnect = () => {
      setStatus('connected');
      setErrorMessage(null);
    };

    const handleDisconnect = (reason: string) => {
      if (reason === 'io client disconnect') {
        setStatus('disconnected');
      } else {
        setStatus('reconnecting');
      }
    };

    const handleConnectError = (err: Error) => {
      if (isSocketAuthError(err)) {
        setStatus('error');
        setErrorMessage('Session expired. Please sign in again.');
        handleSocketAuthExpiration();
        return;
      }
      setStatus('error');
      setErrorMessage(err?.message || 'Unable to connect to real-time queue server.');
    };

    const handleServerError = (payload: unknown) => {
      if (isSocketAuthError(payload)) {
        setStatus('error');
        setErrorMessage('Session expired. Please sign in again.');
        handleSocketAuthExpiration();
        return;
      }
      const msg =
        typeof payload === 'string'
          ? payload
          : payload && typeof payload === 'object' && 'message' in payload
          ? String((payload as { message?: unknown }).message ?? '')
          : 'Real-time queue error received.';
      setErrorMessage(msg);
    };

    const handleReconnectAttempt = () => {
      setStatus('reconnecting');
    };

    const handleReconnect = () => {
      setStatus('connected');
      setErrorMessage(null);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on(SOCKET_EVENTS.ERROR, handleServerError);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.io.on('reconnect', handleReconnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off(SOCKET_EVENTS.ERROR, handleServerError);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.io.off('reconnect', handleReconnect);
      releaseSocketConnection();
    };
  }, [shouldConnect, token]);

  return {
    connectionStatus: status,
    socketError: errorMessage,
    isConnected: status === 'connected',
  };
}

interface UseQueueRoomOptions {
  enabled: boolean;
  rooms: JoinQueueRoomPayload[];
  onQueueUpdate: (event: NormalizedQueueUpdateEvent) => void;
}

function buildRoomKey(room: JoinQueueRoomPayload): string {
  return `${room.doctorId || ''}:${room.queueId || ''}`;
}

export function useQueueRoom({
  enabled,
  rooms,
  onQueueUpdate,
}: UseQueueRoomOptions) {
  const { connectionStatus, socketError, isConnected } =
    useSocketConnection(enabled);

  const [joinedRooms, setJoinedRooms] = useState<string[]>([]);
  const [lastEvent, setLastEvent] =
    useState<NormalizedQueueUpdateEvent | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  const onQueueUpdateRef = useRef(onQueueUpdate);
  onQueueUpdateRef.current = onQueueUpdate;

  // Deduplicate and stabilize room subscriptions
  const normalizedRooms = useMemo(() => {
    const seen = new Set<string>();
    const list: JoinQueueRoomPayload[] = [];
    for (const room of rooms) {
      if (!room.queueId && !room.doctorId) continue;
      const key = buildRoomKey(room);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        ...(room.queueId ? { queueId: room.queueId } : {}),
        ...(room.doctorId ? { doctorId: room.doctorId } : {}),
      });
    }
    return list;
  }, [rooms]);

  const roomsKey = useMemo(
    () => normalizedRooms.map(buildRoomKey).sort().join('|'),
    [normalizedRooms]
  );

  const normalizedRoomsRef = useRef(normalizedRooms);
  normalizedRoomsRef.current = normalizedRooms;

  useEffect(() => {
    const roomsToJoin = normalizedRoomsRef.current;
    if (!enabled || roomsToJoin.length === 0) {
      setJoinedRooms([]);
      return;
    }

    const socket = acquireSocketConnection();

    const emitJoinAll = () => {
      for (const room of normalizedRoomsRef.current) {
        socket.emit(SOCKET_EVENTS.JOIN_QUEUE_ROOM, room);
      }
    };

    const handleJoinedRoom = (ack: unknown) => {
      const obj =
        ack && typeof ack === 'object' ? (ack as Record<string, unknown>) : {};
      const key = buildRoomKey({
        doctorId: obj.doctorId ? String(obj.doctorId) : undefined,
        queueId: obj.queueId ? String(obj.queueId) : undefined,
      });
      if (key !== ':') {
        setJoinedRooms((prev) => (prev.includes(key) ? prev : [...prev, key]));
      }
      setRoomError(null);
    };

    const handleQueueUpdate = (payload: unknown) => {
      const normalized = normalizeQueueUpdatePayload(payload);
      setLastEvent(normalized);
      onQueueUpdateRef.current(normalized);
    };

    const handleRoomError = (payload: unknown) => {
      if (isSocketAuthError(payload)) {
        handleSocketAuthExpiration();
        return;
      }
      const msg =
        typeof payload === 'string'
          ? payload
          : payload && typeof payload === 'object' && 'message' in payload
          ? String((payload as { message?: unknown }).message ?? '')
          : 'Unable to subscribe to queue updates.';
      setRoomError(msg);
    };

    socket.on('connect', emitJoinAll);
    socket.on(SOCKET_EVENTS.JOINED_QUEUE_ROOM, handleJoinedRoom);
    socket.on(SOCKET_EVENTS.QUEUE_UPDATE, handleQueueUpdate);
    socket.on(SOCKET_EVENTS.ERROR, handleRoomError);

    if (socket.connected) {
      emitJoinAll();
    }

    return () => {
      socket.off('connect', emitJoinAll);
      socket.off(SOCKET_EVENTS.JOINED_QUEUE_ROOM, handleJoinedRoom);
      socket.off(SOCKET_EVENTS.QUEUE_UPDATE, handleQueueUpdate);
      socket.off(SOCKET_EVENTS.ERROR, handleRoomError);
      releaseSocketConnection();
    };
  }, [enabled, roomsKey]);

  return {
    connectionStatus,
    isConnected,
    joinedRooms,
    lastEvent,
    socketError: roomError || socketError,
  };
}

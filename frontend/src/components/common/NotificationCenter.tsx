import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  useOptionalPatientNotifications,
  type PatientNotificationItem,
  type PatientNotificationSeverity,
} from '../../context/PatientNotificationContext';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

function getSeverityStyles(severity: PatientNotificationSeverity): {
  iconWrap: string;
  badge: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (severity) {
    case 'urgent':
      return {
        iconWrap: 'bg-[#0F355D] text-white',
        badge: 'bg-sky-50 text-[#0F355D] border-sky-200',
        label: 'Your Turn',
        Icon: BellRing,
      };
    case 'approaching':
      return {
        iconWrap: 'bg-[#E8FBF6] text-[#0D9488]',
        badge: 'bg-teal-50 text-[#0F766E] border-teal-200',
        label: 'Approaching',
        Icon: Clock,
      };
    case 'completed':
      return {
        iconWrap: 'bg-emerald-50 text-emerald-700',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        label: 'Completed',
        Icon: CheckCircle2,
      };
    default:
      return {
        iconWrap: 'bg-[#EBF5FF] text-[#0F355D]',
        badge: 'bg-sky-50/80 text-slate-700 border-sky-200/80',
        label: 'Update',
        Icon: Sparkles,
      };
  }
}

function useEnterTransition(triggerKey: string | boolean, enabled = true): boolean {
  const [entered, setEntered] = useState(!enabled);

  useEffect(() => {
    if (!enabled || !triggerKey) {
      setEntered(!enabled);
      return;
    }

    setEntered(false);
    let raf1 = 0;
    let raf2 = 0;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setEntered(true);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [triggerKey, enabled]);

  return entered;
}

interface NotificationFeedItemProps {
  item: PatientNotificationItem;
  isFreshArrival: boolean;
  onMarkAsRead: (id: string) => void;
}

function NotificationFeedItem({
  item,
  isFreshArrival,
  onMarkAsRead,
}: NotificationFeedItemProps) {
  const style = getSeverityStyles(item.severity);
  const Icon = style.Icon;
  const entered = useEnterTransition(item.id, isFreshArrival);

  return (
    <li
      className={`notification-row-shell ${
        entered ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div
        className={`notification-row-inner ${
          entered
            ? 'translate-y-0 opacity-100'
            : '-translate-y-2.5 opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={() => onMarkAsRead(item.id)}
          className={`flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors duration-300 ease-in-out hover:bg-sky-50/60 ${
            item.read
              ? 'opacity-75'
              : isFreshArrival
              ? 'bg-[#EFFCF9]/75'
              : 'bg-white/55'
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-[#0F355D]">
                {item.title}
              </p>
              {!item.read && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#0D9488]"
                  aria-label="Unread"
                />
              )}
            </div>

            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {item.message}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
              <span
                className={`rounded-md border px-2 py-0.5 font-medium ${style.badge}`}
              >
                {style.label}
              </span>
              {item.tokenNumber && (
                <span className="font-mono font-medium text-[#0F355D]">
                  {item.tokenNumber}
                </span>
              )}
              <span>· {formatTimeLabel(item.createdAt)}</span>
            </div>
          </div>
        </button>
      </div>
    </li>
  );
}

interface NotificationPopoverPanelProps {
  notifications: PatientNotificationItem[];
  unreadCount: number;
  soundEnabled: boolean;
  freshArrivalIds: string[];
  onToggleSound: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

function NotificationPopoverPanel({
  notifications,
  unreadCount,
  soundEnabled,
  freshArrivalIds,
  onToggleSound,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onClose,
}: NotificationPopoverPanelProps) {
  const panelEntered = useEnterTransition('popover-open', true);

  return (
    <div
      role="dialog"
      aria-label="Patient Visit Notification Center"
      className={`glass-panel notification-panel-transition absolute right-0 z-40 mt-2.5 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-3xl ${
        panelEntered ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-sky-100/80 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-[#0F355D]">
            Visit Notifications
          </h2>
          <p className="text-xs text-slate-500">
            {unreadCount > 0
              ? `${unreadCount} unread ${
                  unreadCount === 1 ? 'alert' : 'alerts'
                }`
              : 'Up to date with your queue'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSound}
            title={
              soundEnabled
                ? 'Mute gentle arrival chime'
                : 'Enable gentle arrival chime'
            }
            aria-label={
              soundEnabled
                ? 'Mute gentle arrival chime'
                : 'Enable gentle arrival chime'
            }
            className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#0D9488]" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              title="Mark all as read"
              aria-label="Mark all notifications as read"
              className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
            >
              <CheckCheck className="h-4 w-4" />
            </button>
          )}

          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Clear notifications"
              aria-label="Clear all notifications"
              className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Notification List */}
      {notifications.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF5FF] text-[#0F355D]">
            <Bell className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-800">
            No alerts right now
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            We&apos;ll notify you here the moment your place moves forward or
            your consultation turn is approaching.
          </p>
        </div>
      ) : (
        <ul className="max-h-96 divide-y divide-sky-100/70 overflow-y-auto">
          {notifications.map((item) => (
            <NotificationFeedItem
              key={item.id}
              item={item}
              isFreshArrival={freshArrivalIds.includes(item.id)}
              onMarkAsRead={onMarkAsRead}
            />
          ))}
        </ul>
      )}

      <div className="border-t border-sky-100/80 bg-white/50 px-5 py-3">
        <Link
          to="/patient/queue"
          onClick={onClose}
          className="inline-flex w-full items-center justify-between text-xs font-medium text-[#0F355D] hover:underline"
        >
          <span>Open Live Visit Status</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function NotificationCenter() {
  const ctx = useOptionalPatientNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const [freshArrivalIds, setFreshArrivalIds] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const arrivalTimersRef = useRef<number[]>([]);

  const notifications = ctx?.notifications ?? [];

  // Detect newly arrived queue_update notifications so they animate smoothly on arrival
  useEffect(() => {
    if (!knownIdsRef.current) {
      knownIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }

    const newlyArrived = notifications
      .filter((n) => !knownIdsRef.current?.has(n.id))
      .map((n) => n.id);

    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((id) => knownIdsRef.current?.add(id));
    setFreshArrivalIds((prev) => Array.from(new Set([...prev, ...newlyArrived])));

    const timer = window.setTimeout(() => {
      setFreshArrivalIds((prev) =>
        prev.filter((id) => !newlyArrived.includes(id))
      );
    }, 3500);
    arrivalTimersRef.current.push(timer);
  }, [notifications]);

  useEffect(() => {
    return () => {
      arrivalTimersRef.current.forEach((id) => window.clearTimeout(id));
      arrivalTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  if (!ctx) return null;

  const {
    unreadCount,
    soundEnabled,
    toggleSound,
    markAsRead,
    markAllAsRead,
    clearAll,
  } = ctx;

  const hasUrgentUnread = notifications.some(
    (item) => !item.read && item.severity === 'urgent'
  );

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Visit notifications (${unreadCount} unread)`
            : 'Visit notifications'
        }
        className={`relative inline-flex h-10 items-center gap-2 rounded-2xl border px-3 text-sm font-medium backdrop-blur-md transition-all duration-200 ease-in-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] shadow-xs ${
          hasUrgentUnread
            ? 'border-teal-300/90 bg-[#EFFCF9]/90 text-[#0F355D] hover:bg-white'
            : 'border-white/85 bg-white/80 text-slate-700 hover:bg-white hover:text-[#0F355D]'
        }`}
      >
        {hasUrgentUnread ? (
          <BellRing className="h-4.5 w-4.5 text-[#0D9488]" />
        ) : (
          <Bell className="h-4.5 w-4.5 text-[#0F355D]" />
        )}
        <span className="hidden md:inline text-xs font-medium">Alerts</span>
        {unreadCount > 0 && (
          <span
            className={`inline-flex min-w-[20px] items-center justify-center rounded-lg px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white transition-transform duration-200 ease-in-out ${
              hasUrgentUnread ? 'bg-[#0F355D]' : 'bg-[#0D9488]'
            }`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <NotificationPopoverPanel
          notifications={notifications}
          unreadCount={unreadCount}
          soundEnabled={soundEnabled}
          freshArrivalIds={freshArrivalIds}
          onToggleSound={toggleSound}
          onMarkAsRead={markAsRead}
          onMarkAllAsRead={markAllAsRead}
          onClearAll={clearAll}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}

interface ApproachingTurnAlertBannerProps {
  status?: string;
  tokenNumber?: string;
  doctorName?: string;
  roomNumber?: string;
  patientsAhead?: number | null;
  predictedWaitMinutes?: number | null;
  showQueueLink?: boolean;
}

function AnimatedApproachingBanner({
  bannerKey,
  isUrgent,
  title,
  resolvedToken,
  description,
  showQueueLink,
  onDismiss,
}: {
  bannerKey: string;
  isUrgent: boolean;
  title: string;
  resolvedToken?: string;
  description: string;
  showQueueLink: boolean;
  onDismiss?: () => void;
}) {
  const entered = useEnterTransition(bannerKey, true);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`glass-panel notification-toast-transition relative overflow-hidden rounded-3xl border p-5 sm:p-6 ${
        entered ? 'translate-y-0 opacity-100' : '-translate-y-2.5 opacity-0'
      } ${
        isUrgent
          ? 'border-sky-300/90 bg-gradient-to-r from-[#EAF4FE]/95 via-white/90 to-[#EFFCF9]/95'
          : 'border-teal-200/90 bg-gradient-to-r from-[#EFFCF9]/95 via-white/90 to-[#F1F8FE]/95'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-xs ${
              isUrgent
                ? 'bg-[#0F355D] text-white'
                : 'bg-[#0D9488] text-white'
            }`}
          >
            {isUrgent ? (
              <BellRing className="h-5.5 w-5.5" />
            ) : (
              <Clock className="h-5.5 w-5.5" />
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#0F355D]">
                {title}
              </h2>
              {resolvedToken && (
                <span className="rounded-lg border border-sky-200/80 bg-white/90 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#0F355D]">
                  {resolvedToken}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-700">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {showQueueLink && (
            <Link
              to="/patient/queue"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F355D] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap"
            >
              <span>View Visit Status</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/85 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-white whitespace-nowrap"
            >
              <span>Dismiss</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ApproachingTurnAlertBanner({
  status,
  tokenNumber,
  doctorName,
  roomNumber,
  patientsAhead,
  predictedWaitMinutes,
  showQueueLink = false,
}: ApproachingTurnAlertBannerProps) {
  const ctx = useOptionalPatientNotifications();
  const bannerAlert = ctx?.activeBannerAlert ?? null;

  const upperStatus = (status || '').toUpperCase();
  const isCalled = upperStatus === 'CALLED' || upperStatus === 'CALLING';
  const isApproachingByMetrics =
    upperStatus === 'WAITING' &&
    ((patientsAhead !== null &&
      patientsAhead !== undefined &&
      patientsAhead <= 2) ||
      (predictedWaitMinutes !== null &&
        predictedWaitMinutes !== undefined &&
        predictedWaitMinutes <= 10));

  const shouldRender = Boolean(bannerAlert || isCalled || isApproachingByMetrics);
  if (!shouldRender) {
    return null;
  }

  const bannerKey = bannerAlert?.id || `${upperStatus}-${patientsAhead ?? ''}`;
  const isUrgent = isCalled || bannerAlert?.severity === 'urgent';
  const title =
    bannerAlert?.title ||
    (isUrgent
      ? 'It’s Your Turn Now'
      : patientsAhead === 0
      ? 'You Are Next in Line'
      : 'Your Turn Is Approaching');

  const resolvedDoctor =
    doctorName || bannerAlert?.doctorName || 'your physician';
  const resolvedSuite = roomNumber
    ? `Suite ${roomNumber}`
    : bannerAlert?.roomNumber
    ? `Suite ${bannerAlert.roomNumber}`
    : 'the consultation suite';
  const resolvedToken = tokenNumber || bannerAlert?.tokenNumber;

  const description =
    bannerAlert?.message ||
    (isUrgent
      ? `${
          resolvedToken ? `Token ${resolvedToken}` : 'Your visit'
        } has been called. Please proceed to ${resolvedSuite} for ${resolvedDoctor}.`
      : patientsAhead === 0
      ? `You are next to see ${resolvedDoctor}. Please remain close to ${resolvedSuite}.`
      : patientsAhead !== null && patientsAhead !== undefined
      ? `Only ${patientsAhead} ${
          patientsAhead === 1 ? 'patient' : 'patients'
        } ahead of you for ${resolvedDoctor}.`
      : `Estimated wait is around ${formatWaitDuration(
          predictedWaitMinutes
        )}. Please stay nearby.`);

  return (
    <AnimatedApproachingBanner
      key={bannerKey}
      bannerKey={bannerKey}
      isUrgent={isUrgent}
      title={title}
      resolvedToken={resolvedToken}
      description={description}
      showQueueLink={showQueueLink}
      onDismiss={
        bannerAlert && ctx ? () => ctx.dismissAlert(bannerAlert.id) : undefined
      }
    />
  );
}

function AnimatedToastCard({
  toast,
  onDismiss,
  onOpenQueue,
}: {
  toast: PatientNotificationItem;
  onDismiss: () => void;
  onOpenQueue: () => void;
}) {
  const entered = useEnterTransition(toast.id, true);
  const isUrgent = toast.severity === 'urgent';

  return (
    <div
      className={`glass-panel notification-toast-transition rounded-2xl border p-4 shadow-[0_20px_50px_-15px_rgba(15,53,93,0.22)] ${
        entered ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
      } ${isUrgent ? 'border-sky-300' : 'border-teal-200'}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isUrgent
              ? 'bg-[#0F355D] text-white'
              : 'bg-[#0D9488] text-white'
          }`}
        >
          {isUrgent ? (
            <BellRing className="h-4.5 w-4.5" />
          ) : (
            <Clock className="h-4.5 w-4.5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-[#0F355D]">
              {toast.title}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close notification"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-sky-50 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {toast.message}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <Link
              to="/patient/queue"
              onClick={onOpenQueue}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline"
            >
              <span>Check visit progress</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
            {toast.tokenNumber && (
              <span className="font-mono text-[11px] font-semibold text-[#0F355D]">
                {toast.tokenNumber}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotificationToast() {
  const ctx = useOptionalPatientNotifications();
  const toast: PatientNotificationItem | null = ctx?.activeToast ?? null;

  if (!ctx || !toast) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed bottom-5 right-5 z-50 w-[min(24rem,calc(100vw-2.5rem))]"
    >
      <AnimatedToastCard
        key={toast.id}
        toast={toast}
        onDismiss={ctx.dismissToast}
        onOpenQueue={() => {
          ctx.markAsRead(toast.id);
          ctx.dismissToast();
        }}
      />
    </div>
  );
}

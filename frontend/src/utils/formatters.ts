/**
 * Pure presentation formatters for UI display only.
 * Wait-time predictions are strictly computed by the Python FastAPI + LightGBM backend.
 */

export function formatWaitDuration(minutes?: number | null): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) {
    return 'Pending backend';
  }
  if (minutes < 1) {
    return '< 1 min';
  }
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatTimeLabel(isoOrTime?: string | null): string {
  if (!isoOrTime) return '—';
  const parsed = new Date(isoOrTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrTime;
  }
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

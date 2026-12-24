export const THEME = {
  brand: {
    name: 'CliniQueue',
    tagline: 'Dynamic Patient Queue & Wait-Time Operations',
  },
  colors: {
    primary: '#123B66',
    primaryHover: '#0E2E52',
    primaryLight: '#E4EDF7',
    secondary: '#14B8A6',
    secondaryHover: '#0D9488',
    secondaryLight: '#F0FDFA',
    background: '#F5F8FC',
    surface: '#FFFFFF',
    border: '#E2E8F0',
    borderSubtle: '#EDF2F7',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    status: {
      success: '#16A34A',
      successBg: '#F0FDF4',
      successBorder: '#BBF7D0',
      warning: '#D97706',
      warningBg: '#FFFBEB',
      warningBorder: '#FDE68A',
      danger: '#DC2626',
      dangerBg: '#FEF2F2',
      dangerBorder: '#FECACA',
      info: '#123B66',
      infoBg: '#EFF6FF',
      infoBorder: '#BFDBFE',
      neutral: '#475569',
      neutralBg: '#F8FAFC',
      neutralBorder: '#E2E8F0',
    },
  },
  layout: {
    sidebarWidth: '256px',
    topNavbarHeight: '64px',
    maxContentWidth: '1360px',
  },
  radii: {
    card: '12px',
    control: '8px',
    badge: '6px',
  },
  shadows: {
    card: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    dropdown: '0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -6px rgba(15, 23, 42, 0.04)',
    modal: '0 20px 35px -10px rgba(15, 23, 42, 0.14)',
  },
  typography: {
    fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    monoFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
} as const;

export type UserRole = 'PATIENT' | 'DOCTOR' | 'STAFF' | 'ADMIN';

export function normalizeUserRole(role?: string | null): UserRole {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'DOCTOR') return 'DOCTOR';
  if (upper === 'STAFF') return 'STAFF';
  if (upper === 'ADMIN') return 'ADMIN';
  return 'PATIENT';
}

export type StatusVariant =
  | 'waiting'
  | 'called'
  | 'in_consultation'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'urgent'
  | 'available'
  | 'busy'
  | 'offline';

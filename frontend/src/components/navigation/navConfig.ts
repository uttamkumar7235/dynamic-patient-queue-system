import type React from 'react';
import {
  BarChart3,
  Clock,
  LayoutDashboard,
  ListOrdered,
  Stethoscope,
  UserCircle,
  Users,
  ShieldCheck,
} from 'lucide-react';
import type { UserRole } from '../../utils/theme';

export interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  PATIENT: 'Patient Portal',
  DOCTOR: 'Doctor Portal',
  STAFF: 'Staff Operations',
  ADMIN: 'Administration',
};

export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  PATIENT: '/patient/dashboard',
  DOCTOR: '/doctor/dashboard',
  STAFF: '/staff/dashboard',
  ADMIN: '/admin/dashboard',
};

export const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  PATIENT: [
    { label: 'Dashboard', path: '/patient/dashboard', icon: LayoutDashboard },
    { label: 'Live Queue', path: '/patient/queue', icon: Clock },
    { label: 'Profile', path: '/patient/profile', icon: UserCircle },
  ],
  DOCTOR: [
    { label: 'Dashboard', path: '/doctor/dashboard', icon: LayoutDashboard },
    { label: 'Patient Queue', path: '/doctor/queue', icon: ListOrdered },
    { label: 'Profile', path: '/doctor/profile', icon: UserCircle },
  ],
  STAFF: [
    { label: 'Dashboard', path: '/staff/dashboard', icon: LayoutDashboard },
    { label: 'Patients', path: '/staff/patients', icon: Users },
    { label: 'Live Queue', path: '/staff/queue', icon: ListOrdered },
    { label: 'Doctors', path: '/staff/doctors', icon: Stethoscope },
    { label: 'Analytics', path: '/staff/analytics', icon: BarChart3 },
  ],
  ADMIN: [
    { label: 'Management', path: '/admin/dashboard', icon: ShieldCheck },
  ],
};

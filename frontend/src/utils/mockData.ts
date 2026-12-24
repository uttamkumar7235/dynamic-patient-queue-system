import type { StatusVariant, UserRole } from './theme';

export interface MockUserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  title: string;
}

export interface MockQueuePreviewRow {
  token: string;
  patientName: string;
  department: string;
  doctorName: string;
  status: StatusVariant;
  checkInTime: string;
  predictedWaitLabel: string;
}

export const PREVIEW_USERS: Record<UserRole, MockUserProfile> = {
  PATIENT: {
    id: 'PAT-1042',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@example.org',
    role: 'PATIENT',
    title: 'Registered Patient',
  },
  DOCTOR: {
    id: 'DOC-208',
    name: 'Dr. Meera Nair',
    email: 'm.nair@cliniqueue.org',
    role: 'DOCTOR',
    department: 'General Medicine',
    title: 'Senior Consultant',
  },
  STAFF: {
    id: 'STF-019',
    name: 'Rohan Kulkarni',
    email: 'r.kulkarni@cliniqueue.org',
    role: 'STAFF',
    department: 'Outpatient Operations',
    title: 'Queue Coordinator',
  },
  ADMIN: {
    id: 'ADM-001',
    name: 'Clinic Administrator',
    email: 'admin@example.org',
    role: 'ADMIN',
    title: 'System Administrator',
  },
};

export const PREVIEW_QUEUE_ROWS: MockQueuePreviewRow[] = [
  {
    token: 'GM-014',
    patientName: 'Priya Deshmukh',
    department: 'General Medicine',
    doctorName: 'Dr. Meera Nair',
    status: 'in_consultation',
    checkInTime: '09:15 AM',
    predictedWaitLabel: 'In room',
  },
  {
    token: 'GM-015',
    patientName: 'Siddharth Verma',
    department: 'General Medicine',
    doctorName: 'Dr. Meera Nair',
    status: 'waiting',
    checkInTime: '09:24 AM',
    predictedWaitLabel: 'Awaiting API',
  },
  {
    token: 'CR-008',
    patientName: 'Ananya Iyer',
    department: 'Cardiology',
    doctorName: 'Dr. Vikram Rao',
    status: 'urgent',
    checkInTime: '09:30 AM',
    predictedWaitLabel: 'Awaiting API',
  },
  {
    token: 'PD-021',
    patientName: 'Kabir Mehta',
    department: 'Pediatrics',
    doctorName: 'Dr. Neha Kapoor',
    status: 'completed',
    checkInTime: '08:50 AM',
    predictedWaitLabel: 'Completed',
  },
];

export const PREVIEW_WAIT_CHART_SERIES = [
  { slot: '09:00', volume: 8 },
  { slot: '10:00', volume: 14 },
  { slot: '11:00', volume: 19 },
  { slot: '12:00', volume: 12 },
  { slot: '13:00', volume: 7 },
  { slot: '14:00', volume: 15 },
];

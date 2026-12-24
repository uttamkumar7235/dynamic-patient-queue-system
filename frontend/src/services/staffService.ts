import type { PatientRecord } from './patientService';

export interface StaffAnalyticsSummary {
  totalPatientsServed: number;
  averageWaitMinutes: number | null;
  peakHours: Array<{ slot: string; volume: number }>;
}

export interface StaffBackendCapabilityGap {
  feature: string;
  requiredEndpoint: string;
  status: 'MISSING_BACKEND_SUPPORT';
  note: string;
}

export const STAFF_BACKEND_LIMITATIONS: StaffBackendCapabilityGap[] = [
  {
    feature: 'Historical Analytics & Wait-Time Accuracy Summaries',
    requiredEndpoint: 'GET /api/analytics',
    status: 'MISSING_BACKEND_SUPPORT',
    note: 'Historical analytics summary endpoints are not yet exposed by the backend. Live per-doctor queue load is aggregated from existing queue and doctor endpoints.',
  },
];

/**
 * Staff service interfaces ready for future backend expansion.
 * Does NOT call unimplemented endpoints or return fabricated data.
 */
export const staffService = {
  getPatientsList(): Promise<PatientRecord[]> {
    return import('./patientService').then(({ patientService }) =>
      patientService.getPatients()
    );
  },

  getAnalyticsSummaryUnsupported(): Promise<StaffAnalyticsSummary> {
    return Promise.reject(
      new Error(
        'Retrieving historical analytics summaries requires a backend analytics endpoint, which is not yet implemented.'
      )
    );
  },
};

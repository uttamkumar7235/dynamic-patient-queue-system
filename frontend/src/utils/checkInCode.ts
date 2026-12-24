export interface ParsedCheckInCode {
  patientId: string;
  doctorId?: string;
  priority?: 'NORMAL' | 'URGENT';
  symptoms?: string;
  raw: string;
  format: 'json' | 'url' | 'prefixed' | 'direct';
}

function normalizePriority(value: unknown): 'NORMAL' | 'URGENT' | undefined {
  if (!value) return undefined;
  const upper = String(value).trim().toUpperCase();
  if (upper === 'URGENT' || upper === 'EMERGENCY' || upper === 'HIGH') {
    return 'URGENT';
  }
  if (upper === 'NORMAL' || upper === 'STANDARD' || upper === 'ROUTINE') {
    return 'NORMAL';
  }
  return undefined;
}

/**
 * Parses an appointment check-in code entered manually or decoded from a clinic QR pass.
 * Supports:
 * 1. JSON payload: {"patientId":"...","doctorId":"...","priority":"NORMAL","symptoms":"..."}
 * 2. URL containing query params: ?patientId=...&doctorId=... (or code / id)
 * 3. Prefixed hospital pass string: CQ:<patientId>[:<doctorId>] or PAT:<patientId>
 * 4. Plain Hospital Patient ID / appointment code string
 */
export function parseCheckInCode(input: string): ParsedCheckInCode | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. JSON QR payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const patientId =
        parsed.patientId ??
        parsed.patient_id ??
        parsed.appointmentCode ??
        parsed.code ??
        parsed.id ??
        parsed._id;
      if (patientId && String(patientId).trim()) {
        const doctorId = parsed.doctorId ?? parsed.doctor_id ?? parsed.doctor;
        const symptoms = parsed.symptoms ?? parsed.reason ?? parsed.notes;
        return {
          patientId: String(patientId).trim(),
          doctorId:
            typeof doctorId === 'string' && doctorId.trim()
              ? doctorId.trim()
              : undefined,
          priority: normalizePriority(parsed.priority),
          symptoms:
            typeof symptoms === 'string' && symptoms.trim()
              ? symptoms.trim()
              : undefined,
          raw: trimmed,
          format: 'json',
        };
      }
    } catch {
      // Fall through to other formats
    }
  }

  // 2. URL with query parameters
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?')) {
    try {
      const url = new URL(
        /^https?:\/\//i.test(trimmed)
          ? trimmed
          : `https://cliniqueue.local/${trimmed.replace(/^\//, '')}`
      );
      const patientId =
        url.searchParams.get('patientId') ||
        url.searchParams.get('patient_id') ||
        url.searchParams.get('appointmentCode') ||
        url.searchParams.get('code') ||
        url.searchParams.get('id');

      if (patientId && patientId.trim()) {
        const doctorId =
          url.searchParams.get('doctorId') ||
          url.searchParams.get('doctor_id') ||
          undefined;
        const symptoms =
          url.searchParams.get('symptoms') ||
          url.searchParams.get('reason') ||
          undefined;
        return {
          patientId: patientId.trim(),
          doctorId: doctorId?.trim() || undefined,
          priority: normalizePriority(url.searchParams.get('priority')),
          symptoms: symptoms?.trim() || undefined,
          raw: trimmed,
          format: 'url',
        };
      }
    } catch {
      // Fall through
    }
  }

  // 3. Prefixed hospital pass string: CQ:<patientId>:<doctorId> or PAT:<patientId>
  if (/^(CQ|PAT|APT):/i.test(trimmed)) {
    const parts = trimmed.split(':').map((p) => p.trim());
    if (parts[1]) {
      return {
        patientId: parts[1],
        doctorId: parts[2] || undefined,
        raw: trimmed,
        format: 'prefixed',
      };
    }
  }

  // 4. Plain Hospital Patient ID / appointment reference
  return {
    patientId: trimmed,
    raw: trimmed,
    format: 'direct',
  };
}

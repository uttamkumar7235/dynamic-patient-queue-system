import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Hash,
  Keyboard,
  Loader2,
  LogIn,
  QrCode,
  ShieldCheck,
  Stethoscope,
  Ticket,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { extractApiErrorMessage } from '../../services/api';
import { doctorService, type DoctorRecord } from '../../services/doctorService';
import { patientService, type PatientRecord } from '../../services/patientService';
import {
  queueService,
  type CreateQueuePayload,
  type QueueEntryRecord,
  type QueuePredictionRecord,
} from '../../services/queueService';
import { parseCheckInCode, type ParsedCheckInCode } from '../../utils/checkInCode';
import { formatTimeLabel, formatWaitDuration } from '../../utils/formatters';

interface BarcodeResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<BarcodeResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;
  return ctor ?? null;
}

type CheckInStep = 'identify' | 'confirm' | 'pass';
type InputMode = 'code' | 'scan';

export interface SelfCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional pre-populated code (e.g. handed off from landing page query param) */
  initialCode?: string;
  /** Optional pre-loaded list of doctors from the patient portal */
  doctors?: DoctorRecord[];
  /** Optional already-linked patient record for one-tap self-check-in */
  linkedPatient?: PatientRecord | null;
  /** Optional callback invoked after patient record lookup so parent portal links the patient */
  onPatientLinked?: (patient: PatientRecord) => void;
  /** Optional callback invoked to join queue via parent portal state hook */
  onJoinQueue?: (
    payload: Omit<CreateQueuePayload, 'patientId'> & { patientId?: string }
  ) => Promise<QueueEntryRecord>;
  /** Optional callback invoked after the whole check-in flow completes */
  onCheckInSuccess?: (entry: QueueEntryRecord) => void;
}

const STEP_LABELS: Array<{ id: CheckInStep; label: string }> = [
  { id: 'identify', label: 'Code or Scan' },
  { id: 'confirm', label: 'Confirm Visit' },
  { id: 'pass', label: 'Visit Pass' },
];

export function SelfCheckInModal({
  isOpen,
  onClose,
  initialCode = '',
  doctors: initialDoctors,
  linkedPatient,
  onPatientLinked,
  onJoinQueue,
  onCheckInSuccess,
}: SelfCheckInModalProps) {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<CheckInStep>('identify');
  const [inputMode, setInputMode] = useState<InputMode>('code');
  const [codeInput, setCodeInput] = useState(initialCode);
  const [parsedCode, setParsedCode] = useState<ParsedCheckInCode | null>(null);

  const [verifiedPatient, setVerifiedPatient] = useState<PatientRecord | null>(null);
  const [doctors, setDoctors] = useState<DoctorRecord[]>(initialDoctors ?? []);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedService, setSelectedService] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [symptoms, setSymptoms] = useState('');

  const [isVerifying, setIsVerifying] = useState(false);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignInForCode, setNeedsSignInForCode] = useState<string | null>(null);

  // Confirmed Digital Pass state
  const [issuedEntry, setIssuedEntry] = useState<QueueEntryRecord | null>(null);
  const [issuedDoctor, setIssuedDoctor] = useState<DoctorRecord | null>(null);
  const [prediction, setPrediction] = useState<QueuePredictionRecord | null>(null);
  const [isPredictionLoading, setIsPredictionLoading] = useState(false);
  const [predictionNote, setPredictionNote] = useState<string | null>(null);

  // Camera scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'starting' | 'active' | 'unsupported' | 'denied' | 'error'
  >('idle');
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [isReadingImage, setIsReadingImage] = useState(false);

  const stopCamera = useCallback(() => {
    if (scanLoopRef.current !== null) {
      window.clearInterval(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Keep doctors synced when parent updates them
  useEffect(() => {
    if (initialDoctors && initialDoctors.length > 0) {
      setDoctors(initialDoctors);
    }
  }, [initialDoctors]);

  const initialDoctorsRef = useRef(initialDoctors);
  initialDoctorsRef.current = initialDoctors;
  const initialCodeRef = useRef(initialCode);
  initialCodeRef.current = initialCode;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Reset modal cleanly when opened/closed
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    setStep('identify');
    setInputMode('code');
    setCodeInput(initialCodeRef.current || '');
    setParsedCode(null);
    setVerifiedPatient(null);
    setError(null);
    setNeedsSignInForCode(null);
    setIssuedEntry(null);
    setIssuedDoctor(null);
    setPrediction(null);
    setPredictionNote(null);
    setCameraStatus('idle');
    setCameraMessage(null);
    setPriority('NORMAL');
    setSymptoms('');
    setSelectedDoctorId(initialDoctorsRef.current?.[0]?.id || '');

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      stopCamera();
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, stopCamera]);

  const ensureDoctorsLoaded = useCallback(
    async (preferredDoctorId?: string): Promise<DoctorRecord[]> => {
      if (doctors.length > 0) {
        if (preferredDoctorId && doctors.some((d) => d.id === preferredDoctorId)) {
          setSelectedDoctorId(preferredDoctorId);
        } else if (!selectedDoctorId) {
          const firstAvailable = doctors.find((d) => d.isAvailable) ?? doctors[0];
          if (firstAvailable) setSelectedDoctorId(firstAvailable.id);
        }
        return doctors;
      }

      setIsLoadingDoctors(true);
      try {
        const list = await doctorService.getDoctors();
        setDoctors(list);
        if (preferredDoctorId && list.some((d) => d.id === preferredDoctorId)) {
          setSelectedDoctorId(preferredDoctorId);
        } else if (list.length > 0) {
          const firstAvailable = list.find((d) => d.isAvailable) ?? list[0];
          setSelectedDoctorId(firstAvailable.id);
        }
        return list;
      } catch {
        return [];
      } finally {
        setIsLoadingDoctors(false);
      }
    },
    [doctors, selectedDoctorId]
  );

  const verifyCodeAndProceed = useCallback(
    async (rawCode: string) => {
      setError(null);
      setNeedsSignInForCode(null);

      const parsed = parseCheckInCode(rawCode);
      if (!parsed) {
        setError('Please enter your appointment code or scan your check-in pass.');
        return;
      }

      stopCamera();
      setParsedCode(parsed);

      if (parsed.priority) {
        setPriority(parsed.priority);
      }
      if (parsed.symptoms) {
        setSymptoms(parsed.symptoms);
      }

      // Public visitor arriving before signing in — hand off smoothly with code preserved
      if (!isAuthenticated) {
        setNeedsSignInForCode(rawCode.trim());
        return;
      }

      setIsVerifying(true);
      try {
        const [patient] = await Promise.all([
          linkedPatient && linkedPatient.id === parsed.patientId
            ? Promise.resolve(linkedPatient)
            : patientService.getPatientById(parsed.patientId),
          ensureDoctorsLoaded(parsed.doctorId),
        ]);

        setVerifiedPatient(patient);
        if (onPatientLinked) {
          onPatientLinked(patient);
        }
        setStep('confirm');
      } catch (err) {
        const message = extractApiErrorMessage(
          err,
          'We could not find an appointment record matching that code. Please double-check the code or speak with the reception desk.'
        );
        setError(message);
      } finally {
        setIsVerifying(false);
      }
    },
    [
      isAuthenticated,
      linkedPatient,
      ensureDoctorsLoaded,
      onPatientLinked,
      stopCamera,
    ]
  );

  // Start/stop camera when switching to Scan mode
  useEffect(() => {
    if (!isOpen || step !== 'identify' || inputMode !== 'scan') {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      const DetectorCtor = getBarcodeDetectorCtor();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setCameraStatus('unsupported');
          setCameraMessage(
            'Camera access is unavailable on this browser. Upload a photo of your pass or enter your code manually.'
          );
        }
        return;
      }

      if (!cancelled) {
        setCameraStatus('starting');
        setCameraMessage(null);
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        if (!DetectorCtor) {
          setCameraStatus('unsupported');
          setCameraMessage(
            'Live automatic QR detection is not supported in this browser. Please enter your appointment code below or ask reception for assistance.'
          );
          return;
        }

        const detector = new DetectorCtor({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
        });

        setCameraStatus('active');

        scanLoopRef.current = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) {
            return;
          }
          try {
            const detected = await detector.detect(videoRef.current);
            const firstValue = detected?.[0]?.rawValue?.trim();
            if (firstValue) {
              setCodeInput(firstValue);
              void verifyCodeAndProceed(firstValue);
            }
          } catch {
            // Transient frame decode error — continue scanning
          }
        }, 420);
      } catch (err) {
        if (cancelled) return;
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setCameraMessage(
            'Camera permission was declined. Please allow camera access or enter your appointment code manually.'
          );
        } else {
          setCameraStatus('error');
          setCameraMessage(
            'Could not open the camera on this device. Please enter your appointment code manually or upload a photo of your QR pass.'
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, step, inputMode, stopCamera, verifyCodeAndProceed]);

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    const DetectorCtor = getBarcodeDetectorCtor();
    if (!DetectorCtor) {
      setError(
        'Automatic QR image reading is not supported in this browser. Please type your appointment code manually.'
      );
      return;
    }

    setIsReadingImage(true);
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({
        formats: ['qr_code', 'code_128', 'code_39'],
      });
      const results = await detector.detect(bitmap);
      if ('close' in bitmap && typeof bitmap.close === 'function') {
        bitmap.close();
      }
      const value = results?.[0]?.rawValue?.trim();
      if (!value) {
        setError(
          'No check-in QR code was found in that image. Please try a clearer photo or enter your code manually.'
        );
        return;
      }
      setCodeInput(value);
      await verifyCodeAndProceed(value);
    } catch {
      setError(
        'Unable to read that image. Please try another photo or enter your code manually.'
      );
    } finally {
      setIsReadingImage(false);
    }
  };

  const handleConfirmCheckIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!verifiedPatient) {
      setError('Please verify your appointment code first.');
      return;
    }
    if (!selectedDoctorId) {
      setError('Please choose your assigned physician to continue.');
      return;
    }
    const selectedDoctor = doctors.find((doctor) => doctor.id === selectedDoctorId);
    const service =
      selectedService && selectedDoctor?.services.includes(selectedService)
        ? selectedService
        : selectedDoctor?.services[0] ?? '';
    if (selectedDoctor?.services.length && !service) {
      setError('Please choose a service for this consultation.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        patientId: verifiedPatient.id,
        doctorId: selectedDoctorId,
        service: service || undefined,
        priority,
        symptoms: symptoms.trim() || undefined,
      };

      const entry = onJoinQueue
        ? await onJoinQueue(payload)
        : await queueService.joinQueue(payload);

      if (user?.id) {
        try {
          localStorage.setItem(
            `cliniqueue_patient_record_id:${user.id}`,
            verifiedPatient.id
          );
          localStorage.setItem(
            `cliniqueue_active_queue_ref:${user.id}`,
            JSON.stringify({
              queueId: entry.id,
              doctorId: entry.doctorId || selectedDoctorId,
            })
          );
        } catch {
          // Ignore storage issues
        }
      }

      const matchedDoctor =
        doctors.find((d) => d.id === (entry.doctorId || selectedDoctorId)) ??
        null;

      setIssuedEntry(entry);
      setIssuedDoctor(matchedDoctor);
      setStep('pass');

      if (onCheckInSuccess) {
        onCheckInSuccess(entry);
      }

      // Fetch real waiting-time prediction (never fabricated)
      if (entry.id) {
        setIsPredictionLoading(true);
        setPredictionNote(null);
        try {
          const pred = await queueService.getQueuePrediction(entry.id);
          if (
            pred.predictedWaitMinutes !== null &&
            pred.predictedWaitMinutes !== undefined &&
            !Number.isNaN(pred.predictedWaitMinutes)
          ) {
            setPrediction(pred);
          } else {
            setPrediction(null);
            setPredictionNote('Your estimated wait will appear shortly.');
          }
        } catch {
          setPrediction(null);
          setPredictionNote(
            'Wait-time estimate is currently unavailable. Your visit token is active and tracked.'
          );
        } finally {
          setIsPredictionLoading(false);
        }
      }
    } catch (err) {
      setError(
        extractApiErrorMessage(
          err,
          'Unable to join the live queue right now. Please try again or visit the reception desk.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToSignIn = () => {
    const codeParam = needsSignInForCode
      ? `?checkInCode=${encodeURIComponent(needsSignInForCode)}`
      : '';
    onClose();
    navigate('/login', {
      state: { from: `/patient/dashboard${codeParam}` },
    });
  };

  const handleGoToRegister = () => {
    onClose();
    navigate('/register');
  };

  const handleOpenLiveQueue = () => {
    onClose();
    navigate('/patient/queue');
  };

  if (!isOpen) return null;

  const activeStepIndex = STEP_LABELS.findIndex((s) => s.id === step);
  const resolvedWaitMinutes =
    prediction?.predictedWaitMinutes ?? issuedEntry?.predictedWaitMinutes ?? null;
  const hasWaitEstimate =
    resolvedWaitMinutes !== null &&
    resolvedWaitMinutes !== undefined &&
    !Number.isNaN(resolvedWaitMinutes);

  return (
    <div
      className="self-checkin-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#09223D]/45 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="self-checkin-title"
    >
      <div className="self-checkin-panel glass-panel relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] border border-white/95 shadow-[0_32px_80px_-24px_rgba(9,34,61,0.38)]">
        {/* Ambient corner light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-teal-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-sky-200/40 blur-3xl"
        />

        {/* Modal Header */}
        <div className="relative z-10 flex items-start justify-between gap-4 border-b border-sky-100/80 px-6 py-5 sm:px-7">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F355D] text-white shadow-xs">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="self-checkin-title"
                className="text-lg font-semibold tracking-tight text-[#0F355D]"
              >
                Digital Self-Check-In
              </h2>
              <p className="text-xs text-slate-500">
                Arrive at the clinic and join the live queue in seconds
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close self-check-in"
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="relative z-10 border-b border-sky-100/70 bg-white/45 px-6 py-3 sm:px-7">
          <ol className="flex items-center justify-between gap-2">
            {STEP_LABELS.map((item, idx) => {
              const isDone = idx < activeStepIndex;
              const isCurrent = idx === activeStepIndex;
              return (
                <li key={item.id} className="flex flex-1 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
                      isDone
                        ? 'bg-[#0D9488] text-white'
                        : isCurrent
                        ? 'bg-[#0F355D] text-white'
                        : 'bg-sky-100/90 text-slate-500'
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </span>
                  <span
                    className={`truncate text-xs font-medium ${
                      isCurrent
                        ? 'text-[#0F355D]'
                        : isDone
                        ? 'text-[#0D9488]'
                        : 'text-slate-400'
                    }`}
                  >
                    {item.label}
                  </span>
                  {idx < STEP_LABELS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`h-px flex-1 ${
                        isDone ? 'bg-teal-300' : 'bg-sky-100'
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Modal Body */}
        <div className="relative z-10 overflow-y-auto px-6 py-6 sm:px-7">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200/90 bg-rose-50/90 px-4 py-3 text-xs leading-relaxed text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: IDENTIFY OR SCAN */}
          {step === 'identify' && (
            <div className="space-y-5">
              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Check-in method"
                className="grid grid-cols-2 gap-1.5 rounded-2xl border border-sky-100/90 bg-sky-50/75 p-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'code'}
                  onClick={() => {
                    setError(null);
                    setNeedsSignInForCode(null);
                    setInputMode('code');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
                    inputMode === 'code'
                      ? 'bg-white text-[#0F355D] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F355D]'
                  }`}
                >
                  <Keyboard className="h-4 w-4" />
                  <span>Enter Appointment Code</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'scan'}
                  onClick={() => {
                    setError(null);
                    setNeedsSignInForCode(null);
                    setInputMode('scan');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
                    inputMode === 'scan'
                      ? 'bg-white text-[#0F355D] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F355D]'
                  }`}
                >
                  <Camera className="h-4 w-4" />
                  <span>Scan QR Pass</span>
                </button>
              </div>

              {needsSignInForCode ? (
                <div className="glass-subtle rounded-3xl p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F355D] text-white">
                    <ShieldCheck className="h-5.5 w-5.5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#0F355D]">
                    Sign In to Complete Your Check-In
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    For your privacy, please sign in with your patient account. Your code{' '}
                    <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono font-semibold text-[#0F355D]">
                      {needsSignInForCode}
                    </span>{' '}
                    is saved and will open automatically once you sign in.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleGoToSignIn}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746]"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>Sign In &amp; Continue</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGoToRegister}
                      className="inline-flex items-center justify-center rounded-xl border border-sky-200 bg-white/90 px-4 py-2.5 text-sm font-medium text-[#0F355D] transition-colors hover:bg-white"
                    >
                      New Patient? Register
                    </button>
                  </div>
                </div>
              ) : inputMode === 'code' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void verifyCodeAndProceed(codeInput);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="self-checkin-code"
                      className="block text-sm font-medium text-[#0F355D]"
                    >
                      Appointment Code or Hospital Patient ID
                    </label>
                    <p className="mt-1 text-xs text-slate-500">
                      Found on your booking confirmation message, printed slip, or patient profile.
                    </p>
                    <div className="relative mt-2.5">
                      <Ticket className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="self-checkin-code"
                        type="text"
                        autoFocus
                        value={codeInput}
                        onChange={(e) => {
                          setCodeInput(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. 67a9f2... or CQ:patientId:doctorId"
                        className="w-full rounded-2xl border border-sky-200/90 bg-white/90 py-3.5 pl-11 pr-4 font-mono text-sm text-[#0F355D] placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F355D] focus:outline-none focus:ring-2 focus:ring-[#0F355D]/15"
                      />
                    </div>
                  </div>

                  {linkedPatient && (
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={() => {
                        setCodeInput(linkedPatient.id);
                        void verifyCodeAndProceed(linkedPatient.id);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-teal-200/90 bg-[#EFFCF9]/90 p-3.5 text-left transition-colors hover:bg-white disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
                          <UserCheck className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0F355D]">
                            Check In as {linkedPatient.name}
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-600">
                            ID: {linkedPatient.id}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#0D9488]" />
                    </button>
                  )}

                  <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isVerifying || !codeInput.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify &amp; Continue</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Frosted QR Scanner Viewfinder */}
                  <div className="relative mx-auto flex h-64 w-full items-center justify-center overflow-hidden rounded-3xl border border-sky-200/90 bg-[#09223D]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`h-full w-full object-cover transition-opacity duration-300 ${
                        cameraStatus === 'active' ? 'opacity-100' : 'opacity-20'
                      }`}
                    />

                    {/* Reticle corners */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute h-48 w-48"
                    >
                      <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-4 border-t-4 border-[#2DD4BF]" />
                      <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-4 border-t-4 border-[#2DD4BF]" />
                      <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-[#2DD4BF]" />
                      <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-[#2DD4BF]" />
                      {cameraStatus === 'active' && (
                        <span className="qr-scan-line absolute left-1 right-1 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent shadow-[0_0_12px_#2DD4BF]" />
                      )}
                    </div>

                    {cameraStatus === 'starting' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09223D]/70 text-white">
                        <Loader2 className="h-7 w-7 animate-spin text-[#2DD4BF]" />
                        <p className="mt-2.5 text-xs font-medium text-sky-100">
                          Opening camera scanner...
                        </p>
                      </div>
                    )}

                    {(cameraStatus === 'unsupported' ||
                      cameraStatus === 'denied' ||
                      cameraStatus === 'error') && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09223D]/85 p-6 text-center text-white">
                        <Camera className="h-8 w-8 text-sky-300" />
                        <p className="mt-3 max-w-xs text-xs leading-relaxed text-sky-100">
                          {cameraMessage}
                        </p>
                      </div>
                    )}
                  </div>

                  <p className="text-center text-xs text-slate-600">
                    Hold your clinic QR pass inside the frame. We will verify it automatically.
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={isReadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white/90 px-4 py-2 text-xs font-medium text-[#0F355D] transition-colors hover:bg-white disabled:opacity-60"
                    >
                      {isReadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488]" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isReadingImage ? 'Reading Pass...' : 'Upload QR Pass Image'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputMode('code')}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/75 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-white"
                    >
                      <Keyboard className="h-3.5 w-3.5" />
                      <span>Type Code Instead</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-2xl border border-sky-100/90 bg-sky-50/55 px-4 py-3 text-xs text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                <span>
                  Your personal health details remain private. Checking in issues a visit token linked strictly to your own care session.
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: VERIFY DETAILS & CONFIRM VISIT */}
          {step === 'confirm' && verifiedPatient && (
            <form onSubmit={handleConfirmCheckIn} className="space-y-5">
              {/* Verified Patient Summary */}
              <div className="glass-subtle flex items-start justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#0F766E]">
                      Patient Verified
                    </p>
                    <p className="mt-0.5 text-base font-semibold text-[#0F355D]">
                      {verifiedPatient.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {verifiedPatient.age ? `Age ${verifiedPatient.age}` : ''}
                      {verifiedPatient.age && verifiedPatient.gender ? ' · ' : ''}
                      {verifiedPatient.gender || ''}
                      {(verifiedPatient.age || verifiedPatient.gender) &&
                      verifiedPatient.phone
                        ? ' · '
                        : ''}
                      {verifiedPatient.phone || ''}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg border border-sky-200/80 bg-white/90 px-2 py-1 font-mono text-[10px] font-medium text-slate-600">
                  {parsedCode?.format === 'direct'
                    ? verifiedPatient.id.slice(-8)
                    : 'Pass Verified'}
                </span>
              </div>

              {/* Select Physician */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#0F355D]">
                    Confirm Your Physician
                  </label>
                  {parsedCode?.doctorId && (
                    <span className="text-[11px] font-medium text-[#0D9488]">
                      Pre-selected from your pass
                    </span>
                  )}
                </div>

                {isLoadingDoctors ? (
                  <div className="mt-2 flex items-center gap-2 rounded-2xl border border-sky-100 bg-white/70 p-4 text-xs text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0D9488]" />
                    <span>Loading available physicians...</span>
                  </div>
                ) : doctors.length === 0 ? (
                  <div className="mt-2 rounded-2xl border border-dashed border-sky-200 bg-white/60 p-5 text-center text-xs text-slate-500">
                    <Stethoscope className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
                    No physicians are currently available. Please check with the welcome desk.
                  </div>
                ) : (
                  <div className="mt-2 grid max-h-48 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {doctors.map((doc) => {
                      const isSelected = selectedDoctorId === doc.id;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          disabled={!doc.isAvailable}
                          onClick={() => {
                            setSelectedDoctorId(doc.id);
                            setSelectedService(doc.services[0] ?? '');
                          }}
                          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                            isSelected
                              ? 'border-[#0F355D] bg-[#EAF3FD]/95 shadow-xs'
                              : 'border-slate-200/80 bg-white/75 hover:border-sky-300 hover:bg-white'
                          } ${!doc.isAvailable ? 'cursor-not-allowed opacity-60' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {doc.name}
                            </span>
                            <StatusBadge
                              status={doc.isAvailable ? 'available' : 'offline'}
                            />
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {doc.specialization}
                            {doc.roomNumber ? ` · Suite ${doc.roomNumber}` : ''}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {doctors.find((doctor) => doctor.id === selectedDoctorId)?.services.length ? (
                <div>
                  <label
                    htmlFor="self-checkin-service"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Service
                  </label>
                  <select
                    id="self-checkin-service"
                    value={selectedService || doctors.find((doctor) => doctor.id === selectedDoctorId)?.services[0] || ''}
                    onChange={(event) => setSelectedService(event.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                  >
                    {doctors.find((doctor) => doctor.id === selectedDoctorId)?.services.map((service) => (
                      <option key={service} value={service}>{service}</option>
                    ))}
                  </select>
                </div>
              ) : null}

              {/* Priority & Notes */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="self-checkin-priority"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Visit Priority
                  </label>
                  <select
                    id="self-checkin-priority"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as 'NORMAL' | 'URGENT')
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                  >
                    <option value="NORMAL">Standard Consultation</option>
                    <option value="URGENT">Urgent / Priority Attention</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="self-checkin-symptoms"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Reason for Visit (Optional)
                  </label>
                  <input
                    id="self-checkin-symptoms"
                    type="text"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="Follow-up, check-up..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F355D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-sky-100/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('identify');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-white"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Change Code</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedDoctorId}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Joining Live Queue...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Join Live Queue</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: DIGITAL CHECK-IN PASS */}
          {step === 'pass' && issuedEntry && (
            <div className="space-y-5">
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8FBF6] text-[#0D9488]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-lg font-semibold text-[#0F355D]">
                  You&apos;re Checked In!
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Your visit token is active. We&apos;ll alert you here as your turn approaches.
                </p>
              </div>

              {/* Digital Pass Card */}
              <div className="overflow-hidden rounded-3xl border border-white/95 bg-gradient-to-br from-[#0F355D] via-[#134272] to-[#0D5D73] p-6 text-white shadow-[0_20px_45px_-20px_rgba(15,53,93,0.45)]">
                <div className="flex items-start justify-between gap-4 border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs font-medium text-sky-100/80">
                      Your Visit Token
                    </p>
                    <p className="mt-1.5 font-mono text-5xl font-bold tracking-tight tabular-nums">
                      {issuedEntry.tokenNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-sky-100/80">Checked In</p>
                    <p className="mt-1 text-sm font-medium tabular-nums">
                      {formatTimeLabel(issuedEntry.createdAt || new Date().toISOString())}
                    </p>
                    {verifiedPatient && (
                      <p className="mt-1 text-xs text-sky-100/90">
                        {verifiedPatient.name}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-sky-100/75">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Estimated Waiting Time</span>
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {isPredictionLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-normal">
                          <Loader2 className="h-4 w-4 animate-spin text-[#2DD4BF]" />
                          Checking...
                        </span>
                      ) : hasWaitEstimate ? (
                        formatWaitDuration(resolvedWaitMinutes)
                      ) : (
                        <span className="text-sm font-medium text-sky-100">
                          Updating shortly
                        </span>
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-sky-100/75">
                      <Hash className="h-3.5 w-3.5" />
                      <span>Queue Position</span>
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {issuedEntry.queuePosition
                        ? `#${issuedEntry.queuePosition}`
                        : 'Assigned Live'}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-white/15 pt-4">
                  <p className="text-xs text-sky-100/75">Assigned Doctor</p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {issuedDoctor?.name ||
                      issuedEntry.doctorName ||
                      'Outpatient Physician'}
                    {issuedDoctor?.roomNumber
                      ? ` · Suite ${issuedDoctor.roomNumber}`
                      : ''}
                  </p>
                  {issuedDoctor?.specialization && (
                    <p className="text-xs text-sky-100/80">
                      {issuedDoctor.specialization}
                    </p>
                  )}
                </div>
              </div>

              {predictionNote && !hasWaitEstimate && !isPredictionLoading && (
                <p className="rounded-2xl border border-amber-200/80 bg-amber-50/85 px-4 py-2.5 text-center text-xs text-amber-900">
                  {predictionNote}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white/85 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-white"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={handleOpenLiveQueue}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746]"
                >
                  <span>View Live Queue Status</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarHeart,
  Check,
  Clock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ROLE_HOME_ROUTES } from '../../components/navigation/navConfig';
import { CareJourneyIllustration } from '../../components/common/MedicalIllustration';
import { SelfCheckInModal } from '../../components/common/SelfCheckInModal';
import atriumHeroImage from '../../assets/images/hospital_atrium_hero_1795096710746.jpg';
import loungeCareImage from '../../assets/images/hospital_lounge_care_1795096710808.jpg';
import doctorConsultImage from '../../assets/images/doctor_consultation_care_1795096710903.jpg';

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Gentle Online or Desk Check-In',
    description:
      'Patients register from home or at our welcome desk to receive a personal visit token without waiting in crowded lines.',
  },
  {
    step: '02',
    title: 'Thoughtful Priority Placement',
    description:
      'Care coordinators guide patients to the right specialist while ensuring urgent medical needs receive immediate attention.',
  },
  {
    step: '03',
    title: 'Intelligent Wait-Time Guidance',
    description:
      'Live clinic flow and consultation pace shape realistic wait-time estimates so you can relax in comfort until your turn.',
  },
  {
    step: '04',
    title: 'Calm, Seamless Room Transitions',
    description:
      'Patients, physicians, and front-desk coordinators stay effortlessly synchronized the moment a consultation suite opens.',
  },
];

const CARE_STANDARDS = [
  {
    title: 'Thoughtful Wait-Time Clarity',
    description:
      'Instead of rough guesses, our scheduling engine observes real clinic movement to offer trustworthy arrival and waiting guidance.',
    icon: Clock,
  },
  {
    title: 'Effortless Live Updates',
    description:
      'Waiting lounges, consultation rooms, and patient phones update quietly in real time as each visit moves forward.',
    icon: Sparkles,
  },
  {
    title: 'Attentive Triage & Balance',
    description:
      'Care teams can gently prioritize urgent visits and balance clinic flow across specialists during busy hospital hours.',
    icon: CalendarHeart,
  },
  {
    title: 'Private & Protected Records',
    description:
      'Patients view only their own visit progress while doctors and coordinators access dedicated workspaces tailored to their care role.',
    icon: ShieldCheck,
  },
];

const ROLE_BENEFITS = [
  {
    role: 'For Patients',
    subtitle: 'Calm, Unrushed Visits',
    icon: UserCheck,
    items: [
      'Check in online and follow your visit token peacefully from anywhere',
      'See clear, realistic wait expectations before entering the lounge',
      'Know the exact moment your doctor and consultation suite are ready',
    ],
  },
  {
    role: 'For Physicians',
    subtitle: 'Focused Clinical Care',
    icon: Stethoscope,
    items: [
      'See an organized, prioritized sequence of upcoming patient consultations',
      'Call and complete visits in one calm step without desk interruptions',
      'Share real-time availability with front-desk teams effortlessly',
    ],
  },
  {
    role: 'For Care Coordinators',
    subtitle: 'Harmonized Hospital Flow',
    icon: Building2,
    items: [
      'Welcome walk-in patients and connect them to available specialists quickly',
      'Monitor clinic rooms and balance waiting lounges during peak hours',
      'Keep every department coordinated with clear live visibility',
    ],
  },
];

export function LandingPage() {
  useDocumentTitle('Outpatient Care & Wait-Time Portal');
  const { isAuthenticated, user } = useAuth();
  const [heroImgErr, setHeroImgErr] = useState(false);
  const [loungeImgErr, setLoungeImgErr] = useState(false);
  const [consultImgErr, setConsultImgErr] = useState(false);
  const [isSelfCheckInOpen, setIsSelfCheckInOpen] = useState(false);

  const dashboardRoute = user ? ROLE_HOME_ROUTES[user.role] : '/login';

  return (
    <div className="pb-10">
      {/* Sunlit Private-Hospital Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-8 pb-16 sm:px-6 lg:px-8 lg:pt-12 lg:pb-20">
        <div className="glass-panel overflow-hidden rounded-[2rem] p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <p className="text-sm font-medium text-[#0D9488]">
                CliniQueue Outpatient Care Center
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#0F355D] sm:text-4xl lg:text-[2.85rem] lg:leading-[1.13] [text-wrap:balance]">
                Unrushed outpatient care, with clear wait times from arrival to consultation.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                CliniQueue brings calm transparency to every hospital visit — uniting
                gentle patient check-in, live room updates, and intelligent wait-time
                guidance for patients, physicians, and care coordinators.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                {isAuthenticated && user ? (
                  <>
                    <Link
                      to={dashboardRoute}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#0B2746] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] whitespace-nowrap shrink-0"
                    >
                      <span>Open My Care Portal</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    {user.role === 'PATIENT' && (
                      <button
                        type="button"
                        onClick={() => setIsSelfCheckInOpen(true)}
                        className="inline-flex items-center gap-2 rounded-xl border border-teal-200/90 bg-[#EFFCF9]/95 px-5 py-3 text-sm font-medium text-[#0F766E] shadow-xs backdrop-blur-md transition-colors hover:bg-white whitespace-nowrap shrink-0"
                      >
                        <QrCode className="h-4 w-4" />
                        <span>Self-Check-In</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsSelfCheckInOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#0F766E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9488] whitespace-nowrap shrink-0"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>Express Self-Check-In</span>
                    </button>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#0B2746] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] whitespace-nowrap shrink-0"
                    >
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/register"
                      className="inline-flex items-center justify-center rounded-xl border border-sky-200/90 bg-white/80 px-5 py-3 text-sm font-medium text-[#0F355D] backdrop-blur-md transition-colors hover:bg-white whitespace-nowrap shrink-0"
                    >
                      Register
                    </Link>
                  </>
                )}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>Live Visit Tracking</span>
                <span aria-hidden="true">·</span>
                <span>Estimated Wait Guidance</span>
                <span aria-hidden="true">·</span>
                <span>Patient, Physician &amp; Staff Portals</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-3xl border border-white/90 bg-[#EBF4FD] shadow-[0_20px_50px_-20px_rgba(15,53,93,0.18)]">
                {!heroImgErr ? (
                  <img
                    src={atriumHeroImage}
                    alt="Sunlit modern hospital outpatient reception atrium with warm oak desk and glass architecture"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgErr(true)}
                    className="aspect-[16/10] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[16/10] flex-col items-center justify-center p-8 text-center">
                    <Clock className="h-10 w-10 text-[#0F355D]" />
                    <p className="mt-3 text-sm font-semibold text-[#0F355D]">
                      CliniQueue Outpatient Reception
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Patient Journey Section + Frosted Lounge Photo */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-sm font-medium text-[#0D9488]">The Outpatient Experience</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#0F355D] sm:text-3xl [text-wrap:balance]">
              Designed to replace waiting room uncertainty with quiet clarity
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
              From the moment you check in to the moment your physician greets you,
              CliniQueue keeps every step calm, transparent, and gently coordinated.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="glass-card overflow-hidden rounded-3xl p-2.5">
              {!loungeImgErr ? (
                <img
                  src={loungeCareImage}
                  alt="Peaceful hospital outpatient waiting lounge with frosted glass partitions and natural light"
                  referrerPolicy="no-referrer"
                  onError={() => setLoungeImgErr(true)}
                  className="aspect-[16/8] w-full rounded-2xl object-cover"
                />
              ) : (
                <div className="flex aspect-[16/8] items-center justify-center rounded-2xl bg-[#EBF5FF]">
                  <CareJourneyIllustration className="h-28 w-64" />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_STEPS.map((item) => (
            <div key={item.step} className="glass-card rounded-3xl p-6">
              <span className="font-mono text-sm font-semibold text-[#0D9488]">
                {item.step}
              </span>
              <h3 className="mt-3 text-base font-semibold text-[#0F355D]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Care Standards & Physician Consultation Photography */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="glass-panel rounded-[2rem] p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-3xl border border-white/90 bg-[#EBF4FD] shadow-sm">
                {!consultImgErr ? (
                  <img
                    src={doctorConsultImage}
                    alt="Attentive physician speaking warmly with a patient in a sunlit modern hospital consultation suite"
                    referrerPolicy="no-referrer"
                    onError={() => setConsultImgErr(true)}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center">
                    <Stethoscope className="h-10 w-10 text-[#0F355D]" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#0D9488]">Modern Hospital Standards</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#0F355D] sm:text-3xl [text-wrap:balance]">
                Human-centered care supported by thoughtful technology
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Every detail is crafted so patients feel respected and clinical teams
                can focus fully on the person in front of them.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
                {CARE_STANDARDS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl border border-sky-100/90 bg-white/75 p-5 backdrop-blur-md"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F355D] text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-3.5 text-sm font-semibold text-[#0F355D]">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role-Aligned Benefits */}
      <section id="benefits" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#0D9488]">Built for Every Care Role</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#0F355D] sm:text-3xl">
            Dedicated portals for patients, physicians, and care staff
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
            Each member of the care experience enters a calm, focused workspace
            designed specifically around their needs.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {ROLE_BENEFITS.map((group) => {
            const Icon = group.icon;
            return (
              <div
                key={group.role}
                className="glass-card flex flex-col justify-between rounded-3xl p-7"
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EBF5FF] text-[#0F355D]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#0F355D]">
                        {group.role}
                      </h3>
                      <p className="text-xs text-slate-500">{group.subtitle}</p>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-3.5 border-t border-sky-100/80 pt-5">
                    {group.items.map((benefit) => (
                      <li
                        key={benefit}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Closing Welcome Band */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="glass-panel flex flex-col gap-6 rounded-3xl p-8 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-[#0F355D]">
              Ready for a calmer hospital visit?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Patients can register online in moments to follow live visit progress.
              Physicians and care coordinators sign in with their hospital credentials.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-xl border border-sky-200 bg-white/85 px-5 py-2.5 text-sm font-medium text-[#0F355D] transition-colors hover:bg-white whitespace-nowrap"
            >
              Patient Registration
            </Link>
            <Link
              to={isAuthenticated ? dashboardRoute : '/login'}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] whitespace-nowrap"
            >
              <span>{isAuthenticated ? 'Open Portal' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <SelfCheckInModal
        isOpen={isSelfCheckInOpen}
        onClose={() => setIsSelfCheckInOpen(false)}
      />
    </div>
  );
}

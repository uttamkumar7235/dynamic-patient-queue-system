import React from 'react';

export function CareJourneyIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="care-wave" x1="16" y1="70" x2="304" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F355D" stopOpacity="0.18" />
          <stop offset="0.5" stopColor="#0D9488" stopOpacity="0.65" />
          <stop offset="1" stopColor="#38BDF8" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <rect x="8" y="16" width="304" height="108" rx="22" fill="#F0F8FF" fillOpacity="0.6" stroke="#BAE6FD" strokeOpacity="0.65" />
      <path
        d="M28 76H84L100 48L118 98L136 62L150 76H292"
        stroke="url(#care-wave)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="84" cy="76" r="4.5" fill="#0F355D" fillOpacity="0.75" />
      <circle cx="150" cy="76" r="5" fill="#0D9488" />
      <circle cx="150" cy="76" r="11" stroke="#14B8A6" strokeOpacity="0.28" strokeWidth="2" />
      <circle cx="240" cy="76" r="4.5" fill="#0284C7" fillOpacity="0.7" />
      <rect x="40" y="34" width="44" height="8" rx="4" fill="#0F355D" fillOpacity="0.1" />
      <rect x="196" y="34" width="68" height="8" rx="4" fill="#0D9488" fillOpacity="0.14" />
      <rect x="196" y="96" width="84" height="7" rx="3.5" fill="#0F355D" fillOpacity="0.08" />
    </svg>
  );
}

export function ConsultationCrestIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle cx="60" cy="60" r="52" fill="#EFF8FF" stroke="#BAE6FD" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="38" fill="#FFFFFF" fillOpacity="0.9" stroke="#E0F2FE" strokeWidth="1.5" />
      <path
        d="M60 41V79M41 60H79"
        stroke="#0F355D"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="80" cy="40" r="7" fill="#14B8A6" fillOpacity="0.22" />
      <circle cx="80" cy="40" r="3.5" fill="#0D9488" />
    </svg>
  );
}

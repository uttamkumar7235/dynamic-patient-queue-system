import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '../components/common/BrandMark';
import clinicPortalBackdrop from '../assets/images/clinic_portal_banner_1795096710179.jpg';

export function AuthLayout() {
  return (
    <div className="hospital-mesh-bg relative flex min-h-screen flex-col overflow-hidden text-slate-900">
      {/* Soft atmospheric hospital background */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-20">
        <img
          src={clinicPortalBackdrop}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#F2F7FC]/85 via-[#F2F7FC]/75 to-[#EBF5FF]/90" />
      </div>

      <header className="glass-nav relative z-10 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-[#0F355D]"
          >
            <BrandMark />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-[#0F355D] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

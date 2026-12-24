import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { BrandMark } from '../components/common/BrandMark';
import { ROLE_HOME_ROUTES } from '../components/navigation/navConfig';
import { useAuth } from '../hooks/useAuth';

export function PublicLayout() {
  const { isAuthenticated, user } = useAuth();
  const dashboardPath = user ? ROLE_HOME_ROUTES[user.role] : '/login';

  return (
    <div className="hospital-mesh-bg flex min-h-screen flex-col text-slate-900">
      <header className="glass-nav sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-17 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D]"
          >
            <BrandMark />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
          >
            <a
              href="/#how-it-works"
              className="transition-colors hover:text-[#0F355D] whitespace-nowrap shrink-0"
            >
              Patient Journey
            </a>
            <a
              href="/#features"
              className="transition-colors hover:text-[#0F355D] whitespace-nowrap shrink-0"
            >
              Care Standards
            </a>
            <a
              href="/#benefits"
              className="transition-colors hover:text-[#0F355D] whitespace-nowrap shrink-0"
            >
              For Patients &amp; Clinicians
            </a>
            {!isAuthenticated && (
              <Link
                to="/register"
                className="transition-colors hover:text-[#0F355D] whitespace-nowrap shrink-0"
              >
                Patient Registration
              </Link>
            )}
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={isAuthenticated ? dashboardPath : '/login'}
              className="inline-flex items-center justify-center rounded-xl bg-[#0F355D] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Portal' : 'Patient & Staff Sign In'}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-sky-100/90 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <BrandMark />
              <p className="mt-3.5 max-w-sm text-sm leading-relaxed text-slate-600">
                Thoughtful outpatient coordination and clear wait-time guidance,
                designed to make every hospital visit calmer for patients, doctors,
                and care teams.
              </p>
            </div>

            <div className="md:col-span-3">
              <h2 className="text-sm font-semibold text-[#0F355D]">Care Portal</h2>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600">
                <li>
                  <a href="/#how-it-works" className="hover:text-[#0F355D] transition-colors">
                    Patient Journey
                  </a>
                </li>
                <li>
                  <a href="/#features" className="hover:text-[#0F355D] transition-colors">
                    Care Standards
                  </a>
                </li>
                <li>
                  <a href="/#benefits" className="hover:text-[#0F355D] transition-colors">
                    Patients &amp; Clinicians
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h2 className="text-sm font-semibold text-[#0F355D]">Access Your Visit</h2>
              <ul className="mt-3.5 space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link to="/login" className="hover:text-[#0F355D] transition-colors">
                    Sign In to Your Portal
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-[#0F355D] transition-colors">
                    New Patient Registration
                  </Link>
                </li>
                <li className="pt-1 text-xs leading-relaxed text-slate-500">
                  Physicians and hospital coordinators sign in with credentials
                  provided by hospital administration.
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t border-sky-100/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} CliniQueue Outpatient Care Center.</p>
            <p>Patient · Physician · Care Coordination Portals</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NotificationToast } from '../components/common/NotificationCenter';
import { Sidebar } from '../components/navigation/Sidebar';
import { TopNavbar } from '../components/navigation/TopNavbar';
import { PatientNotificationProvider } from '../context/PatientNotificationContext';
import { useAuth } from '../hooks/useAuth';
import { useSidebar } from '../hooks/useSidebar';
import type { UserRole } from '../utils/theme';

const ROUTE_TITLES: Record<string, string> = {
  '/patient/dashboard': 'My Care Overview',
  '/patient/queue': 'Live Visit Status',
  '/patient/profile': 'My Profile',
  '/doctor/dashboard': 'Consultation Desk',
  '/doctor/queue': 'Patient Queue',
  '/doctor/profile': 'Physician Profile',
  '/staff/dashboard': 'Care Coordination',
  '/staff/patients': 'Patient Check-In',
  '/staff/queue': 'Live Queue',
  '/staff/doctors': 'Physicians',
  '/staff/analytics': 'Clinic Overview',
  '/admin/dashboard': 'Doctor & Staff Management',
};

interface DashboardLayoutProps {
  role: UserRole;
}

export function DashboardLayout({ role }: DashboardLayoutProps) {
  const { user } = useAuth();
  const location = useLocation();
  const {
    isMobileOpen,
    isCollapsed,
    openMobile,
    closeMobile,
    toggleCollapsed,
  } = useSidebar();

  const activeRole = user?.role ?? role;
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Portal';

  const layoutContent = (
    <div className="hospital-mesh-bg flex min-h-screen text-slate-900">
      <Sidebar
        role={activeRole}
        isMobileOpen={isMobileOpen}
        isCollapsed={isCollapsed}
        onCloseMobile={closeMobile}
        onToggleCollapse={toggleCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNavbar
          role={activeRole}
          pageTitle={pageTitle}
          onOpenMobileMenu={openMobile}
        />

        <main className="flex-1 px-4 py-7 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1340px]">
            <Outlet />
          </div>
        </main>
      </div>

      {activeRole === 'PATIENT' && <NotificationToast />}
    </div>
  );

  if (activeRole === 'PATIENT') {
    return (
      <PatientNotificationProvider>
        {layoutContent}
      </PatientNotificationProvider>
    );
  }

  return layoutContent;
}

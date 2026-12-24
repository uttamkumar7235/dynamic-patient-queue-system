import React from 'react';
import { Menu } from 'lucide-react';
import { NotificationCenter } from '../common/NotificationCenter';
import { UserProfileDropdown } from './UserProfileDropdown';
import { ROLE_LABELS } from './navConfig';
import type { UserRole } from '../../utils/theme';

interface TopNavbarProps {
  role: UserRole;
  pageTitle: string;
  onOpenMobileMenu: () => void;
}

export function TopNavbar({
  role,
  pageTitle,
  onOpenMobileMenu,
}: TopNavbarProps) {
  return (
    <header className="glass-nav sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-100 bg-white/80 text-slate-600 transition-colors hover:bg-white hover:text-[#0F355D] lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
            {ROLE_LABELS[role]}
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <span className="truncate font-semibold text-[#0F355D]">
            {pageTitle}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {role === 'PATIENT' && <NotificationCenter />}
        <UserProfileDropdown />
      </div>
    </header>
  );
}

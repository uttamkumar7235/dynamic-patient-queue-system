import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, UserCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getInitials } from '../../utils/formatters';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { ROLE_LABELS } from './navConfig';

export function UserProfileDropdown() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  if (!user) return null;

  const profileRoute =
    user.role === 'STAFF'
      ? '/staff/dashboard'
      : user.role === 'ADMIN'
      ? '/admin/dashboard'
      : `/${user.role.toLowerCase()}/profile`;

  const roleSubtitle = user.department || ROLE_LABELS[user.role];

  const handleConfirmSignOut = () => {
    setShowSignOutModal(false);
    setIsOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className="flex items-center gap-2.5 rounded-2xl border border-white/85 bg-white/80 px-2.5 py-1.5 text-left backdrop-blur-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] shadow-xs"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F355D] text-xs font-semibold text-white">
            {getInitials(user.name)}
          </span>
          <span className="hidden sm:block max-w-[150px]">
            <span className="block truncate text-sm font-medium text-slate-900">
              {user.name}
            </span>
            <span className="block truncate text-xs text-slate-500">
              {roleSubtitle}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>

        {isOpen && (
          <div
            role="menu"
            className="glass-panel absolute right-0 z-30 mt-2 w-64 rounded-2xl py-2"
          >
            <div className="border-b border-sky-100/80 px-4 py-2.5">
              <p className="truncate text-sm font-semibold text-slate-900">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              <p className="mt-1 text-xs font-medium text-[#0D9488]">
                {ROLE_LABELS[user.role]}
              </p>
            </div>

            <div className="py-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  navigate(profileRoute);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 transition-colors hover:bg-sky-50/70 hover:text-[#0F355D]"
              >
                <UserCircle className="h-4 w-4 text-slate-400" />
                <span>
                  {user.role === 'STAFF'
                    ? 'Care Coordination'
                    : user.role === 'ADMIN'
                    ? 'Management'
                    : 'My Profile'}
                </span>
              </button>
            </div>

            <div className="border-t border-sky-100/80 pt-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  setShowSignOutModal(true);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50/80"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmationDialog
        isOpen={showSignOutModal}
        title="Sign out of CliniQueue?"
        description="Your active portal session will end on this device. You can sign back in whenever you need."
        confirmLabel="Sign Out"
        variant="danger"
        onConfirm={handleConfirmSignOut}
        onCancel={() => setShowSignOutModal(false)}
      />
    </>
  );
}

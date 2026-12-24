import React, { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
import { ROLE_LABELS, ROLE_NAV_ITEMS } from './navConfig';
import type { UserRole } from '../../utils/theme';

interface SidebarProps {
  role: UserRole;
  isMobileOpen: boolean;
  isCollapsed: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
}

export function Sidebar({
  role,
  isMobileOpen,
  isCollapsed,
  onCloseMobile,
  onToggleCollapse,
}: SidebarProps) {
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const navItems = ROLE_NAV_ITEMS[role] || [];
  const portalLabel = ROLE_LABELS[role];

  const renderLinks = (collapsed: boolean) => (
    <nav aria-label={`${portalLabel} navigation`} className="flex-1 space-y-1.5 px-3 py-5">
      {!collapsed && (
        <div className="px-3 pb-2 text-xs font-medium text-slate-400">
          {portalLabel}
        </div>
      )}
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-[#0F355D] text-white shadow-[0_8px_20px_-8px_rgba(15,53,93,0.45)]'
                  : 'text-slate-600 hover:bg-sky-50/90 hover:text-[#0F355D]'
              } ${collapsed ? 'justify-center px-2' : ''}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4.5 w-4.5 shrink-0 ${
                    isActive
                      ? 'text-[#2DD4BF]'
                      : 'text-slate-400 group-hover:text-[#0F355D]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Frosted Sidebar */}
      <aside
        className={`glass-nav hidden lg:flex lg:flex-col lg:shrink-0 lg:border-r transition-[width] duration-200 ${
          isCollapsed ? 'lg:w-[78px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-sky-100/80 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <NavLink
            to="/"
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-[#0F355D]"
          >
            <BrandMark compact={isCollapsed} />
          </NavLink>
          {!isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderLinks(isCollapsed)}

        {isCollapsed && (
          <div className="flex justify-center border-t border-sky-100/80 p-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#09223D]/30 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile Slide-Over Frosted Sidebar */}
      <aside
        className={`glass-panel fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/90 transition-transform duration-200 lg:hidden ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Mobile navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-sky-100/80 px-4">
          <NavLink to="/" onClick={onCloseMobile}>
            <BrandMark />
          </NavLink>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0F355D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {renderLinks(false)}
      </aside>
    </>
  );
}

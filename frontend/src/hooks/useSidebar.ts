import { useCallback, useState } from 'react';

export function useSidebar(initialOpen = false) {
  const [isMobileOpen, setIsMobileOpen] = useState(initialOpen);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const openMobile = useCallback(() => setIsMobileOpen(true), []);
  const closeMobile = useCallback(() => setIsMobileOpen(false), []);
  const toggleMobile = useCallback(() => setIsMobileOpen((prev) => !prev), []);
  const toggleCollapsed = useCallback(() => setIsCollapsed((prev) => !prev), []);

  return {
    isMobileOpen,
    isCollapsed,
    openMobile,
    closeMobile,
    toggleMobile,
    toggleCollapsed,
  };
}

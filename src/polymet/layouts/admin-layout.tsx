import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { AdminSidebar } from "@/polymet/layouts/admin-sidebar";
import { AdminTopbar } from "@/polymet/layouts/admin-topbar";
import { useAdminAuth } from "@/polymet/components/admin-auth-provider";
import { GuidedTour } from "@/polymet/components/guided-tour";
import { adminTour, loadTour, saveTour } from "@/polymet/lib/guided-tour";
import { documentTitleForAdminPath } from "@/polymet/data/admin-nav";

const SIDEBAR_WIDTH_KEY = "internflare.admin.sidebarWidth";
const SIDEBAR_MIN_WIDTH = 208;
const SIDEBAR_MAX_WIDTH = 360;
const SIDEBAR_DEFAULT_WIDTH = 256;

const clampSidebarWidth = (value: number) => Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)));

function readStoredSidebarWidth(): number | null {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampSidebarWidth(parsed) : null;
  } catch {
    return null;
  }
}

function persistSidebarWidth(value: number) {
  try {
    window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(value));
  } catch {
    // Storage can be blocked; the width then lasts for this session only.
  }
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const [replay, setReplay] = useState(0);
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(() => readStoredSidebarWidth());
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef<number | null>(sidebarWidth);
  const previousTitleRef = useRef<string | null>(null);
  const { admin } = useAdminAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    if (previousTitleRef.current === null) previousTitleRef.current = document.title;
    document.title = documentTitleForAdminPath(pathname);
  }, [pathname]);

  useEffect(() => () => {
    if (previousTitleRef.current !== null) document.title = previousTitleRef.current;
  }, []);

  const applyWidth = useCallback((next: number) => {
    const clamped = clampSidebarWidth(next);
    widthRef.current = clamped;
    setSidebarWidth(clamped);
  }, []);

  const startSidebarResize = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    const container = event.currentTarget.closest<HTMLElement>('[data-sidebar="sidebar"]');
    const startWidth = container?.getBoundingClientRect().width ?? widthRef.current ?? SIDEBAR_DEFAULT_WIDTH;
    const startX = event.clientX;
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    setResizing(true);

    const onMove = (moveEvent: PointerEvent) => applyWidth(startWidth + (moveEvent.clientX - startX));
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      setResizing(false);
      if (widthRef.current !== null) persistSidebarWidth(widthRef.current);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }, [applyWidth]);

  const nudgeSidebarWidth = useCallback((delta: number) => {
    const container = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]');
    const base = widthRef.current ?? container?.getBoundingClientRect().width ?? SIDEBAR_DEFAULT_WIDTH;
    applyWidth(base + delta);
    if (widthRef.current !== null) persistSidebarWidth(widthRef.current);
  }, [applyWidth]);

  const sidebarStyle = sidebarWidth === null ? undefined : ({ "--sidebar-width": `${sidebarWidth}px` } as React.CSSProperties);
  return (
    <SidebarProvider style={sidebarStyle} data-sidebar-resizing={resizing ? "true" : "false"}>
      <AdminSidebar onResizeStart={startSidebarResize} onResizeKey={nudgeSidebarWidth} resizing={resizing} />
      <SidebarInset className="min-w-0 bg-background">
        <AdminTopbar onReplayTour={() => setReplay((n) => n + 1)} />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </SidebarInset>
      <Toaster position="bottom-right" richColors closeButton />
      <GuidedTour identity={admin?.id} steps={adminTour} load={loadTour} save={saveTour} replay={replay} autoStart={pathname === "/"} />
    </SidebarProvider>
  );
}

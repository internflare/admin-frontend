import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { AdminSidebar } from "@/polymet/layouts/admin-sidebar";
import { AdminTopbar } from "@/polymet/layouts/admin-topbar";
import { useAdminAuth } from "@/polymet/components/admin-auth-provider";
import { GuidedTour } from "@/polymet/components/guided-tour";
import { adminTour, loadTour, saveTour } from "@/polymet/lib/guided-tour";

export function AdminLayout({ children }: { children: ReactNode }) {
  const [replay, setReplay] = useState(0);
  const { admin } = useAdminAuth();
  const { pathname } = useLocation();
  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <AdminTopbar onReplayTour={() => setReplay((n) => n + 1)} />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </SidebarInset>
      <Toaster position="bottom-right" richColors closeButton />
      <GuidedTour identity={admin?.id} steps={adminTour} load={loadTour} save={saveTour} replay={replay} autoStart={pathname === "/"} />
    </SidebarProvider>
  );
}

import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { AccessDenied, ErrorState, LoadingState } from "@/polymet/components/state-views";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { fetchTicket } from "@/polymet/lib/support-tickets";
import { TicketDetail } from "@/polymet/pages/support";
export default function SupportTicketDetailPage() {
  const { ticketId } = useParams();
  const { can, role } = useAdminRole();
  const query = useAdminQuery(useCallback((signal: AbortSignal) => {
    if (!ticketId) return Promise.reject(new Error("A ticket ID is required."));
    return fetchTicket(ticketId, signal);
  }, [ticketId]), can("support.view"));
  if (!can("support.view")) return <AccessDenied roleLabel={role?.label ?? "Unknown"} permissionLabel="View support tickets" />;
  return <div className="min-w-0 space-y-4 p-4 md:p-6">
    <Link className="text-sm underline" to="/support">Back to support tickets</Link>
    {query.loading ? <LoadingState label="Loading ticket" /> : query.error ? <ErrorState description={query.error} onRetry={query.retry} /> :
      query.data && <TicketDetail key={`${query.data._id}:${query.data.version}`} ticket={query.data} canManage={can("support.manage")} onSaved={query.retry} />}
  </div>;
}

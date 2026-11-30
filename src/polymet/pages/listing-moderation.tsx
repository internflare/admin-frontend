import { useCallback } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/polymet/components/page-header";
import { ResourcePage } from "@/polymet/components/resource-page";
import { ConfirmActionDialog } from "@/polymet/components/confirm-action-dialog";
import { PermissionButton } from "@/polymet/components/permission-controls";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { useState } from "react";
import { displayValue } from "@/polymet/components/resource-page";
import { mutateAdmin, resources, type AdminRecord } from "@/polymet/lib/admin-service";

const MODERATION_ACTIONS = [
  { action: "Approve", label: "Approve", destructive: false, description: "Publishes the listing and records moderation_status Approved." },
  { action: "Reject", label: "Reject", destructive: true, description: "Removes the listing from public view and records moderation_status Rejected." },
  { action: "Flag", label: "Flag for review", destructive: false, description: "Keeps the listing flagged for further investigation (moderation_status Flagged)." },
] as const;

/**
 * Listing moderation queue: distinct from Jobs & internships. Opens on the
 * Pending filter, requires listings.moderate for row actions, and confirms
 * every decision with a reason before sending it to the backend.
 */
export default function ListingModerationPage() {
  const { can } = useAdminRole();
  const [pending, setPending] = useState<{ record: AdminRecord; action: (typeof MODERATION_ACTIONS)[number]; refresh: () => void } | null>(null);
  const canModerate = can("listings.moderate");

  const rowActions = useCallback((record: AdminRecord, refresh: () => void) => {
    const current = String(record.moderation_status ?? "Pending");
    const statusOf = (action: string) =>
      action === "Approve" ? "Approved" : action === "Reject" ? "Rejected" : "Flagged";
    return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant="outline">
        <a href={`/listings/${encodeURIComponent(String(record._id ?? record.id ?? ""))}`}>View record</a>
      </Button>
      {MODERATION_ACTIONS.map((item) => (
        <PermissionButton
          key={item.action}
          permission="listings.moderate"
          size="sm"
          variant={item.destructive ? "destructive" : "outline"}
          disabled={current === statusOf(item.action)}
          onClick={() => setPending({ record, action: item, refresh })}
        >
          {item.label}
        </PermissionButton>
      ))}
    </div>
    );
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Listing moderation"
        description="Review listings awaiting a moderation decision. Every action is confirmed and recorded with a reason."
      />
      <ResourcePage
        resource={resources.listingsModeration}
        actions={undefined}
        rowActions={canModerate ? rowActions : undefined}
      />
      {pending && (
        <ConfirmActionDialog
          key={`${String(pending.record._id ?? pending.record.id)}:${pending.action.action}`}
          open
          onOpenChange={(open) => { if (!open) setPending(null); }}
          title={`${pending.action.label}: ${displayValue(pending.record.title ?? pending.record._id ?? pending.record.id)}`}
          description={pending.action.description}
          target={displayValue(pending.record.title ?? pending.record._id ?? pending.record.id)}
          consequences={["The backend records the decision, the moderator and the reason in the audit log."]}
          confirmLabel={pending.action.label}
          destructive={pending.action.destructive}
          onConfirm={async ({ reason, note }) => {
            const id = String(pending.record._id ?? pending.record.id ?? "");
            await mutateAdmin(`/listings/${encodeURIComponent(id)}/moderate`, {
              action: pending.action.action,
              reason: reason || note,
              note,
            });
            toast.success(`Listing ${pending.action.action.toLowerCase()} confirmed by the backend`);
            const refresh = pending.refresh;
            setPending(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

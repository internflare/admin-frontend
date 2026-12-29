import { useState, type ReactNode } from "react";
import { AlertTriangleIcon, Loader2Icon, ShieldAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { useAdminAuth } from "@/polymet/components/admin-auth-provider";
import { cn } from "@/lib/utils";
import { useAdminMutation } from "@/polymet/lib/use-admin-mutation";

/** Must match the backend audit-reason validation (10–2000 characters). */
const REASON_MIN_LENGTH = 10;
const REASON_MAX_LENGTH = 2000;

export interface ConfirmActionPayload {
  reason: string;
  note: string;
}

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  target?: string;
  consequences?: string[];
  confirmLabel?: string;
  destructive?: boolean;
  requireReason?: boolean;
  reasonOptions?: string[];
  requireAcknowledgement?: boolean;
  onConfirm: (payload: ConfirmActionPayload) => void | Promise<void>;
  children?: ReactNode;
  contentClassName?: string;
  /** Keep the footer actions visible when a tall dialog body scrolls. */
  stickyFooter?: boolean;
}

export function ConfirmActionDialog({
  open, onOpenChange, title, description, target, consequences = [], confirmLabel = "Confirm",
  destructive, requireReason = true, reasonOptions, requireAcknowledgement, onConfirm, children, contentClassName, stickyFooter,
}: ConfirmActionDialogProps) {
  const { role } = useAdminRole();
  const { admin } = useAdminAuth();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [ack, setAck] = useState(false);
  const { submitting: isSubmitting, error, run, reset: resetMutation } = useAdminMutation("The backend did not confirm this change.");

  const reasonValid = !requireReason || (reasonOptions ? reason.length > 0 : note.trim().length >= REASON_MIN_LENGTH);
const reasonRemaining = Math.max(0, REASON_MIN_LENGTH - note.trim().length);
const showReasonCounter = requireReason && !reasonOptions;
  const canSubmit = reasonValid && (!requireAcknowledgement || ack) && !isSubmitting;

  const reset = () => {
    setReason("");
    setNote("");
    setAck(false);
    resetMutation();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !isSubmitting) {
          reset();
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className={cn("sm:max-w-lg", contentClassName)}>
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
                destructive ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" : "bg-accent text-accent-foreground",
              )}
            >
              {destructive ? <AlertTriangleIcon className="size-4" /> : <ShieldAlertIcon className="size-4" />}
            </span>
            <div className="space-y-1 text-left">
              <DialogTitle>{title}</DialogTitle>
              {description && <DialogDescription>{description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!canSubmit) return;
            await run(async () => {
              await onConfirm({ reason, note });
              reset();
              onOpenChange(false);
            });
          }}
        >
          {children}
          {target && (
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <span className="text-xs text-muted-foreground">Affected record</span>
              <p className="font-medium">{target}</p>
            </div>
          )}

          {consequences.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">What will happen</p>
              <ul className="space-y-1 text-sm">
                {consequences.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-foreground/50" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {reasonOptions && (
            <div className="space-y-1.5">
              <Label htmlFor="confirm-reason">Reason{requireReason && <span className="text-red-600"> *</span>}</Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger id="confirm-reason">
                  <SelectValue placeholder="Select a reason" />
                </SelectTrigger>
                <SelectContent>
                  {reasonOptions.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="confirm-note">
              {reasonOptions ? "Internal note" : "Reason"}
              {requireReason && !reasonOptions && <span className="text-red-600"> *</span>}
            </Label>
            <Textarea
              id="confirm-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={reasonOptions ? "Optional context for reviewers (internal only)" : "Explain the decision (min. 10 characters). Internal only."}
              maxLength={showReasonCounter ? REASON_MAX_LENGTH : undefined}
              aria-describedby={showReasonCounter ? "confirm-note-hint" : undefined}
              rows={3}
            />
            {showReasonCounter && (
              <p id="confirm-note-hint" className="text-xs text-muted-foreground">
                {reasonRemaining > 0
                  ? `Minimum ${REASON_MIN_LENGTH} characters — ${reasonRemaining} more needed.`
                  : `Minimum ${REASON_MIN_LENGTH} characters met.`}{" "}
                {note.length}/{REASON_MAX_LENGTH}
              </p>
            )}
          </div>

          {requireAcknowledgement && (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} className="mt-0.5" />
              <span>I understand the impact of this action and have verified the record.</span>
            </label>
          )}

          <p className="text-xs text-muted-foreground">
            This request will be sent as <span className="font-medium text-foreground">{admin?.name ?? "Administrator"}</span> ({role?.label ?? "No active administrator"}). A successful backend mutation records its audit event.
          </p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <DialogFooter className={cn("gap-2 sm:gap-0", stickyFooter && "sticky bottom-0 z-10 -mx-6 -mb-6 border-t bg-background px-6 pb-6 pt-3")}>
            <Button
              type="button"
              variant="outline"
              className="bg-background"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={!canSubmit}>
              {isSubmitting ? (
                <>
                  <Loader2Icon className="mr-2 size-4 animate-spin" />
                  Processing...
                </>
              ) : (
                confirmLabel
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

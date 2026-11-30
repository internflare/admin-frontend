import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/polymet/components/section-card";
import { ResourcePage } from "@/polymet/components/resource-page";
import { ConfirmActionDialog } from "@/polymet/components/confirm-action-dialog";
import { ErrorState, LoadingState } from "@/polymet/components/state-views";
import { resources } from "@/polymet/lib/admin-service";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { useAdminMutation } from "@/polymet/lib/use-admin-mutation";
import {
  fetchConfiguration, savePlatform, saveSecurity, revokeSessions,
  type ConfigurationResponse,
} from "@/polymet/lib/platform-settings";

function ConfigurationForm({ section, data, onSaved }: {
  section: "platform" | "security"; data: ConfigurationResponse; onSaved: () => void;
}) {
  const [platform, setPlatform] = useState(data.settings.platform);
  const [minutes, setMinutes] = useState(String(data.settings.security.adminSessionMinutes));
  const [passwordLength, setPasswordLength] = useState(String(data.settings.security.passwordMinLength));
  const [reason, setReason] = useState("");
  const { submitting, error, run } = useAdminMutation("The settings change was not confirmed.");
  return (
    <form className="max-w-xl space-y-4" onSubmit={async (event) => {
      event.preventDefault();
      if (submitting) return;
      await run(async () => {
        if (section === "platform") await savePlatform(platform, data.settings.revision, reason);
        else await saveSecurity({
          adminSessionMinutes: Number(minutes), passwordMinLength: Number(passwordLength),
        }, data.settings.revision, reason);
        toast.success("Settings saved");
        onSaved();
      });
    }}>
      <fieldset className="space-y-4" disabled={submitting}>
        {section === "platform" ? <>
          <div className="space-y-1"><Label htmlFor="platform-name">Platform name</Label><Input id="platform-name" required minLength={2} maxLength={120} value={platform.name} onChange={(event) => setPlatform({ ...platform, name: event.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="platform-support">Support email</Label><Input id="platform-support" type="email" required maxLength={254} value={platform.supportEmail} onChange={(event) => setPlatform({ ...platform, supportEmail: event.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={platform.maintenanceEnabled} onChange={(event) => setPlatform({ ...platform, maintenanceEnabled: event.target.checked })} />Show maintenance banner</label>
          <div className="space-y-1"><Label htmlFor="maintenance-message">Maintenance message</Label><Textarea id="maintenance-message" required maxLength={1000} value={platform.maintenanceMessage} onChange={(event) => setPlatform({ ...platform, maintenanceMessage: event.target.value })} /></div>
          <p className="text-xs text-muted-foreground">This is a notice only. Browsing, sign-in, account actions and payments remain available.</p>
        </> : <>
          <div className="space-y-1"><Label htmlFor="admin-session-minutes">Administrator session duration (minutes)</Label><Input id="admin-session-minutes" type="number" required min={5} max={480} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} /></div>
          <p className="text-xs text-muted-foreground">Absolute duration from sign-in, not an idle timeout. Shortening it applies to existing sessions on their next request. Increasing it never restores an expired session. Maximum: 8 hours.</p>
          <div className="space-y-1"><Label htmlFor="minimum-password-length">Minimum password length</Label><Input id="minimum-password-length" type="number" required min={8} max={128} step={1} value={passwordLength} onChange={(event) => setPasswordLength(event.target.value)} /></div>
          <p className="text-xs text-muted-foreground">Applied to new accounts, password changes and resets. Existing passwords continue to work.</p>
          <div className="rounded-md border p-3 text-sm">
            <p>Email verification is required for password sign-in.</p>
            <p>Administrators must sign in with a single-use email code.</p>
            <p>{data.authentication.otpLength} digits, {data.authentication.otpExpiresSeconds / 60} minutes, {data.authentication.otpAttempts} attempts. These protections cannot be disabled here.</p>
          </div>
        </>}
        <div className="space-y-1"><Label htmlFor={`${section}-reason`}>Reason for change</Label><Textarea id={`${section}-reason`} required minLength={10} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={submitting}>{submitting ? "Saving..." : "Save settings"}</Button>
      </fieldset>
    </form>
  );
}

function ConfigurationSection({ section }: { section: "platform" | "security" }) {
  const query = useAdminQuery(fetchConfiguration);
  return <SectionCard title={section === "platform" ? "Platform details & maintenance" : "Session timeout & authentication policy"}>
    {query.loading ? <LoadingState label="Loading settings" /> : query.error ?
      <ErrorState title="Settings could not be loaded" description={query.error} onRetry={query.retry} /> :
      query.data && <>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={query.retry}>Refresh settings</Button>
          <span className="text-xs text-muted-foreground">Last saved: {new Date(query.data.settings.updatedAt).toLocaleString()}</span>
        </div>
        <ConfigurationForm key={query.data.settings.revision} section={section} data={query.data} onSaved={query.retry} />
      </>}
  </SectionCard>;
}

function SessionRevocation() {
  const [audience, setAudience] = useState<"admins" | "users" | null>(null);
  return <SectionCard title="Revoke active sessions" description="A confirmed operation invalidates the selected audience's existing sessions. Accounts and billing records are not deleted.">
    <div className="flex flex-wrap gap-3">
      <Button variant="destructive" onClick={() => setAudience("admins")}>Revoke administrator sessions</Button>
      <Button variant="outline" onClick={() => setAudience("users")}>Revoke talent/employer sessions</Button>
    </div>
    <ConfirmActionDialog key={audience ?? "closed"} open={audience !== null} onOpenChange={(open) => { if (!open) setAudience(null); }}
      title={audience === "admins" ? "Revoke all administrator sessions?" : "Revoke all talent/employer sessions?"}
      description="This action cannot be undone. Everyone affected must sign in again."
      consequences={[audience === "admins" ? "Includes your own administrator session. You will be signed out." : "Administrator sessions remain active.", "New sign-ins remain available."]}
      confirmLabel="Revoke sessions" destructive requireAcknowledgement onConfirm={async ({ note }) => {
        if (!audience) throw new Error("Select the session audience.");
        const count = await revokeSessions(audience, note);
        toast.success(`${count} sessions revoked`);
        if (audience === "admins") window.dispatchEvent(new Event("internflare:unauthorized"));
      }} />
  </SectionCard>;
}

export function PlatformTab() {
  return <div className="space-y-5">
    <ConfigurationSection section="platform" />
    <SectionCard title="AI usage limits" description="These are the existing backend billing limits and per-request charges, not a second AI limit configuration. Null values are unconfigured, not unlimited.">
      <ResourcePage resource={{ ...resources.plans, title: "Monthly AI allowances", fields: [
        { key: "name", label: "Plan" }, { key: "audience", label: "Audience" },
        { key: "limits.monthly_ai_credits", label: "Monthly AI credits" }, { key: "is_active", label: "Active" },
      ] }} />
      <ResourcePage resource={{ ...resources.aiCreditPrices, note: "Configured charges are used by backend AI credit charging. Unsupported/unconfigured tasks are not assumed free." }} />
      <Button asChild variant="outline"><Link to="/plans">Manage plans & AI charges</Link></Button>
    </SectionCard>
  </div>;
}

export function SecurityTab() {
  return <div className="space-y-5"><ConfigurationSection section="security" /><SessionRevocation /></div>;
}

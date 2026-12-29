import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmActionDialog } from "@/polymet/components/confirm-action-dialog";
import { DateTimeField } from "@/polymet/components/date-time-field";
import { EmptyState, ErrorState, LoadingState } from "@/polymet/components/state-views";
import { invalidResponse, isRecord, mutateAdmin, type AdminRecord } from "@/polymet/lib/admin-service";
import { apiClient } from "@/polymet/lib/api-client";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";

const textareaClass = "min-h-20 w-full rounded-md border border-input bg-transparent p-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

type CampaignAudience = "all" | "talent" | "employer" | "portfolio";
type CampaignTheme = "default" | "festive" | "flash" | "launch";

interface Campaign {
  id: string;
  name: string;
  audience: CampaignAudience;
  coupon_code: string;
  title: string;
  slogan: string;
  message: string;
  badge: string | null;
  theme: CampaignTheme;
  cta_label: string;
  cta_url: string;
  starts_at: string;
  ends_at: string;
  effective_starts_at: string;
 effective_ends_at: string;
  is_active: boolean;
  status: string;
  notified_at: string | null;
  ending_notified_at?: string | null;
  updated_at: string;
}

interface CouponOption {
  code: string; name: string; audience: CampaignAudience; discount_type: "percent" | "fixed"; discount_value: number; is_active: boolean; ends_at: string;
}

const AUDIENCES: CampaignAudience[] = ["all", "talent", "employer", "portfolio"];
const THEMES: CampaignTheme[] = ["default", "festive", "flash", "launch"];
const isIso = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

function readCampaign(record: AdminRecord): Campaign | null {
  if (typeof record.id !== "string" || typeof record.name !== "string" ||
    !AUDIENCES.includes(record.audience as CampaignAudience) || typeof record.coupon_code !== "string" ||
    typeof record.title !== "string" || typeof record.slogan !== "string" || typeof record.message !== "string" ||
    (record.badge !== null && typeof record.badge !== "string") || !THEMES.includes(record.theme as CampaignTheme) ||
    typeof record.cta_label !== "string" || typeof record.cta_url !== "string" ||
    !isIso(record.starts_at) || !isIso(record.ends_at) || !isIso(record.effective_starts_at) || !isIso(record.effective_ends_at) ||
    typeof record.is_active !== "boolean" || typeof record.status !== "string" ||
    (record.notified_at !== null && !isIso(record.notified_at)) || !isIso(record.updated_at)) return null;
  return {
    id: record.id, name: record.name, audience: record.audience as CampaignAudience, coupon_code: record.coupon_code,
    title: record.title, slogan: record.slogan, message: record.message, badge: record.badge as string | null,
    theme: record.theme as CampaignTheme, cta_label: record.cta_label, cta_url: record.cta_url,
    starts_at: record.starts_at, ends_at: record.ends_at, effective_starts_at: record.effective_starts_at, effective_ends_at: record.effective_ends_at,
    is_active: record.is_active, status: record.status, notified_at: record.notified_at as string | null,
    ending_notified_at: isIso(record.ending_notified_at) ? record.ending_notified_at : null, updated_at: record.updated_at,
  };
}

function readCouponOption(record: AdminRecord): CouponOption | null {
  if (typeof record.code !== "string" || typeof record.name !== "string" ||
    !AUDIENCES.includes(record.audience as CampaignAudience) ||
    (record.discount_type !== "percent" && record.discount_type !== "fixed") ||
    typeof record.discount_value !== "number" || !Number.isFinite(record.discount_value) || !isIso(record.ends_at) ||
    typeof record.is_active !== "boolean") return null;
  return { code: record.code, name: record.name, audience: record.audience as CampaignAudience,
    discount_type: record.discount_type, discount_value: record.discount_value, is_active: record.is_active, ends_at: record.ends_at };
}

function formatDiscount(option: CouponOption): string {
  return option.discount_type === "percent" ? `${option.discount_value}% off` : `${option.discount_value} (fixed)`;
}

const statusLabel: Record<string, string> = {
  live: "Live", scheduled: "Scheduled", expired: "Expired", exhausted: "Exhausted", disabled: "Disabled",
  coupon_missing: "Coupon missing", coupon_disabled: "Coupon disabled", audience_mismatch: "Audience mismatch",
};

const statusClass: Record<string, string> = {
  live: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  scheduled: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  expired: "bg-muted text-muted-foreground",
  exhausted: "bg-muted text-muted-foreground",
  disabled: "bg-muted text-muted-foreground",
};

/**
 * Discount campaigns: an admin-managed presentation layer over existing coupons.
 * The public site and notification fan-out only ever see campaigns whose linked
 * coupon the backend judges live; status shown here is computed server-side.
 */
export function CampaignManagement({ editable }: { editable: boolean }) {
  const campaignsFetcher = useCallback(async (signal: AbortSignal) => {
    const response = await apiClient.get<unknown>("/plans/campaigns", { signal });
    if (!isRecord(response) || response.success !== true) invalidResponse("/plans/campaigns");
    const raw = response.campaigns;
    if (!Array.isArray(raw)) invalidResponse("/plans/campaigns");
    const campaigns = raw.map((entry) => (isRecord(entry) ? readCampaign(entry) : null));
    if (campaigns.some((entry) => entry === null)) invalidResponse("/plans/campaigns");
    return campaigns as Campaign[];
  }, []);
  const couponsFetcher = useCallback(async (signal: AbortSignal) => {
    const response = await apiClient.get<unknown>("/plans/coupons", { signal });
    if (!isRecord(response) || !Array.isArray(response.coupons)) return [] as CouponOption[];
    return response.coupons.flatMap((entry) => {
      const option = isRecord(entry) ? readCouponOption(entry) : null;
      return option ? [option] : [];
    });
  }, []);

  const result = useAdminQuery(campaignsFetcher);
  const coupons = useAdminQuery(couponsFetcher);
  const [selected, setSelected] = useState<{ campaign: Campaign | null; refresh: () => void } | null>(null);
  const [announcing, setAnnouncing] = useState<{ campaign: Campaign; refresh: () => void } | null>(null);

  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">Discount campaigns</h2>
        <p className="text-sm text-muted-foreground">
          Publicise an existing coupon with a slogan, badge and call to action. Campaigns go live on the website only while their coupon is active, in-window and not exhausted. Announcing sends an in-app and email notification once to every user the campaign targets.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={result.retry} disabled={result.loading}>Refresh</Button>
        {editable && <Button size="sm" disabled={coupons.loading || Boolean(coupons.error)} onClick={() => setSelected({ campaign: null, refresh: () => { result.retry(); coupons.retry(); } })}>Add campaign</Button>}
      </div>
    </div>

    {coupons.error && <p role="alert" className="text-sm text-destructive">Could not load coupons, so campaigns cannot be linked: {coupons.error}</p>}
    {result.loading && <LoadingState label="Loading campaigns (the billing service can be slow)" />}
    {result.error && <ErrorState title="Could not load campaigns" description={result.error} onRetry={result.retry} />}
    {result.data && result.data.length === 0 && <EmptyState title="No campaigns yet" description="The billing service returned no campaigns. Add one to promote a coupon on the website, or refresh if the service is slow." />}
    {result.data && result.data.length > 0 && <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Campaign</th>
            <th className="px-3 py-2">Coupon</th>
            <th className="px-3 py-2">Audience</th>
            <th className="px-3 py-2">Theme</th>
            <th className="px-3 py-2">Window</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Announced</th>
            <th className="px-3 py-2">Final-days reminder</th>
            <th className="px-3 py-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {result.data.map((campaign) => <tr key={campaign.id} className="border-b last:border-0 align-top">
            <td className="px-3 py-2">
              <p className="font-medium">{campaign.title}{campaign.badge && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase">{campaign.badge}</span>}</p>
              <p className="text-xs text-muted-foreground">{campaign.slogan}</p>
            </td>
            <td className="px-3 py-2 font-mono text-xs">{campaign.coupon_code}</td>
            <td className="px-3 py-2 capitalize">{campaign.audience}</td>
            <td className="px-3 py-2 capitalize">{campaign.theme}</td>
            <td className="px-3 py-2 text-xs text-muted-foreground">
              <p>{new Date(campaign.effective_starts_at).toLocaleString()}</p>
              <p>→ {new Date(campaign.effective_ends_at).toLocaleString()}</p>
            </td>
            <td className="px-3 py-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass[campaign.status] ?? "bg-destructive/10 text-destructive"}`}>
                {statusLabel[campaign.status] ?? campaign.status}
              </span>
            </td>
            <td className="px-3 py-2 text-xs text-muted-foreground">{campaign.notified_at ? new Date(campaign.notified_at).toLocaleString() : "Not yet"}</td>
            <td className="px-3 py-2 text-xs text-muted-foreground">{campaign.ending_notified_at ? new Date(campaign.ending_notified_at).toLocaleString() : campaign.status === "live" || campaign.status === "scheduled" ? "Automatic in final 3 days" : "—"}</td>
            <td className="px-3 py-2">
              <div className="flex justify-end gap-2">
                {editable && campaign.status === "live" && !campaign.notified_at && (
                  <Button variant="outline" size="sm" onClick={() => setAnnouncing({ campaign, refresh: result.retry })}>Announce…</Button>
                )}
                <Button variant="outline" size="sm" onClick={() => setSelected({ campaign, refresh: () => { result.retry(); coupons.retry(); } })}>
                  {editable ? "Edit…" : "View…"}
                </Button>
              </div>
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>}

    {selected && <CampaignEditor campaign={selected.campaign} coupons={coupons.data ?? []} editable={editable}
      onClose={() => setSelected(null)} onSaved={selected.refresh} />}

    {announcing && <ConfirmActionDialog open onOpenChange={(open) => { if (!open) setAnnouncing(null); }}
      title="Announce campaign" target={announcing.campaign.title}
      description="Queues a one-time in-app and email notification about this live campaign to every user in its audience. It cannot be sent again for this campaign."
      consequences={["Users in the campaign audience receive an email and an in-app notification.", "Delivery is deduplicated per user and campaign.", "You can only announce a campaign that is live, and only once."]}
      requireReason={false} requireAcknowledgement confirmLabel="Queue announcement"
      onConfirm={async () => {
        await mutateAdmin(`/plans/campaigns/${encodeURIComponent(announcing.campaign.id)}/announce`, {}, "post");
        toast.success("Campaign announcement queued");
        announcing.refresh();
      }} />}
  </section>;
}

function CampaignEditor({ campaign, coupons, editable, onClose, onSaved }: {
  campaign: Campaign | null; coupons: CouponOption[]; editable: boolean; onClose: () => void; onSaved: () => void;
}) {
  const creating = campaign === null;
  const defaultCoupon = coupons.find((c) => c.is_active && c.audience === "all") ?? coupons[0];
  const [name, setName] = useState(campaign?.name ?? "");
  const [audience, setAudience] = useState<CampaignAudience>(campaign?.audience ?? "all");
  const [couponCode, setCouponCode] = useState(campaign?.coupon_code ?? defaultCoupon?.code ?? "");
  const [title, setTitle] = useState(campaign?.title ?? "");
  const [slogan, setSlogan] = useState(campaign?.slogan ?? "");
  const [message, setMessage] = useState(campaign?.message ?? "");
  const [badge, setBadge] = useState(campaign?.badge ?? "");
  const [theme, setTheme] = useState<CampaignTheme>(campaign?.theme ?? "default");
  const [ctaLabel, setCtaLabel] = useState(campaign?.cta_label ?? "See plans");
  const [ctaUrl, setCtaUrl] = useState(campaign?.cta_url ?? "/pricing");
  const [startsAt, setStartsAt] = useState(campaign?.starts_at ?? "");
  const [endsAt, setEndsAt] = useState(campaign?.ends_at ?? "");
  const [isActive, setIsActive] = useState(campaign?.is_active ?? true);
 const selectedCoupon = coupons.find((c) => c.code === couponCode);
 const couponEndsAt = selectedCoupon?.ends_at ?? "";
 useEffect(() => { if (couponEndsAt) setEndsAt(couponEndsAt); }, [couponEndsAt]);

  // Only coupons whose audience the backend will accept are offered.
  const compatible = coupons.filter((c) => c.audience === "all" || c.audience === audience);

  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    title={creating ? "Create campaign" : editable ? "Save campaign" : "Campaign (read-only)"}
    target={creating ? "New discount campaign" : campaign.title}
    description="A campaign advertises one existing coupon. The website shows it only while the coupon is actually redeemable, and the coupon's own dates and caps always win."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    contentClassName="sm:max-w-2xl"
    stickyFooter
    onConfirm={async ({ note }) => {
      if (!editable) return;
      if (!couponCode) throw new Error("Choose the coupon this campaign promotes.");
      if (!/^\/[^\s]*$/.test(ctaUrl.trim()) || ctaUrl.trim().startsWith("//")) throw new Error("Call-to-action link must be a path on this website, starting with '/'.");
      const starts = new Date(startsAt), ends = new Date(endsAt);
      if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime())) throw new Error("Set the start and end date/time.");
      if (ends <= starts) throw new Error("The end date/time must be after the start date/time.");
      const payload: Record<string, unknown> = {
        name: name.trim(), audience, coupon_code: couponCode, title: title.trim(), slogan: slogan.trim(), message: message.trim(),
        badge: badge.trim() || null, theme, cta_label: ctaLabel.trim(), cta_url: ctaUrl.trim(),
        starts_at: starts.toISOString(), ends_at: ends.toISOString(), is_active: isActive, reason: note,
      };
      if (creating) await mutateAdmin("/plans/campaigns", payload, "post");
      else await mutateAdmin(`/plans/campaigns/${encodeURIComponent(campaign.id)}`, { ...payload, updated_at: campaign.updated_at }, "patch");
      toast.success(creating ? "Campaign created" : "Campaign saved");
      onSaved();
    }}>
    {!editable && <p role="note" className="rounded-md border bg-muted/30 p-2 text-sm text-muted-foreground">Read-only view. Editing needs both plans.manage and finance.manage (super administrators can always edit).</p>}
    <div className="max-h-[50vh] space-y-4 overflow-y-auto pr-2">
      <fieldset disabled={!editable} className="space-y-4">
        {campaign && <p className="text-xs text-muted-foreground">Status {statusLabel[campaign.status] ?? campaign.status} · ends {new Date(campaign.effective_ends_at).toLocaleString()}{campaign.notified_at ? " · announced " + new Date(campaign.notified_at).toLocaleString() : ""}.</p>}
        <label className="block space-y-1 text-sm"><span>Internal name</span>
          <Input aria-label="Campaign name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. New year flash sale" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="block space-y-1 text-sm"><span>Audience</span>
            <Select value={audience} onValueChange={(value) => setAudience(value as CampaignAudience)}>
              <SelectTrigger aria-label="Campaign audience" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {AUDIENCES.map((a) => <SelectItem key={a} value={a}>{a === "all" ? "Everyone (talent, employers & portfolio)" : a === "talent" ? "Talent only" : a === "employer" ? "Employers only" : "Portfolio only"}</SelectItem>)}
              </SelectContent>
            </Select></div>
          <div className="block space-y-1 text-sm"><span>Coupon promoted</span>
            <Select value={couponCode} onValueChange={setCouponCode}>
              <SelectTrigger aria-label="Coupon" className="w-full"><SelectValue placeholder={compatible.length === 0 ? "No compatible coupons" : "Choose a coupon"} /></SelectTrigger>
              <SelectContent>
                {compatible.map((c) => <SelectItem key={c.code} value={c.code}>{c.code} — {formatDiscount(c)}, {c.audience}{c.is_active ? "" : " (inactive)"}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">A campaign can only promote a coupon that covers its whole audience.</span></div>
        </div>
        <label className="block space-y-1 text-sm"><span>Headline</span>
          <Input aria-label="Campaign title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 20% off Pro this week" /></label>
        <label className="block space-y-1 text-sm"><span>Slogan</span>
          <Input aria-label="Campaign slogan" value={slogan} maxLength={160} onChange={(e) => setSlogan(e.target.value)} placeholder="Short supporting line" /></label>
        <label className="block space-y-1 text-sm"><span>Message (used in notifications)</span>
          <textarea aria-label="Campaign message" className={textareaClass} value={message} maxLength={600} onChange={(e) => setMessage(e.target.value)} placeholder="Explain the offer and what to do next" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm"><span>Badge (optional)</span>
            <Input aria-label="Campaign badge" value={badge} maxLength={40} onChange={(e) => setBadge(e.target.value)} placeholder="e.g. Limited time" /></label>
          <div className="block space-y-1 text-sm"><span>Theme</span>
            <Select value={theme} onValueChange={(value) => setTheme(value as CampaignTheme)}>
              <SelectTrigger aria-label="Campaign theme" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {THEMES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select></div>
          <label className="block space-y-1 text-sm"><span>Call-to-action label</span>
            <Input aria-label="CTA label" value={ctaLabel} maxLength={40} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g. See plans" /></label>
          <label className="block space-y-1 text-sm"><span>Call-to-action link (site path)</span>
            <Input aria-label="CTA link" value={ctaUrl} maxLength={300} onChange={(e) => setCtaUrl(e.target.value)} placeholder="/pricing" />
            <span className="text-xs text-muted-foreground">Internal path only, e.g. /pricing. External links are rejected.</span></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateTimeField id="campaign-starts-at" label="Starts" value={startsAt} onChange={setStartsAt} disabled={!creating && new Date(campaign.starts_at).getTime() <= Date.now()} hint={!creating && new Date(campaign.starts_at).getTime() <= Date.now() ? "This campaign has started; the start date/time is locked." : "When the campaign begins showing."}
 min={creating ? new Date(Math.floor(Date.now() / 60000) * 60000).toISOString() : undefined} />
          <DateTimeField id="campaign-ends-at" label="Ends" value={endsAt} onChange={setEndsAt} disabled hint="Campaigns always end when the linked coupon ends; this follows the chosen coupon." min={startsAt || undefined} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span>Campaign enabled (shows on the website while the coupon is redeemable)</span>
        </label>
      </fieldset>
    </div>
  </ConfirmActionDialog>;
}

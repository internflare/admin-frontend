import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { ConfirmActionDialog } from "@/polymet/components/confirm-action-dialog";
import { DateTimeField } from "@/polymet/components/date-time-field";
import { PageHeader, type Crumb } from "@/polymet/components/page-header";
import { ResourcePage } from "@/polymet/components/resource-page";
import { EmptyState, ErrorState, LoadingState } from "@/polymet/components/state-views";
import { StatusBadge } from "@/polymet/components/status-badge";
import { mutateAdmin, resources, type AdminRecord } from "@/polymet/lib/admin-service";
import { planUpdatePayload, readManagedPlan, type LimitValue, type ManagedPlan } from "@/polymet/lib/plan-management";
import { apiClient } from "@/polymet/lib/api-client";
import { invalidResponse, isRecord } from "@/polymet/lib/admin-service";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { CampaignManagement } from "@/polymet/pages/campaign-management";
import { readSubscriptionTerm, readSubscriptionTerms, subscriptionTermPayload, type SubscriptionTerm } from "@/polymet/lib/subscription-term-management";

const PLANS_BREADCRUMBS: Crumb[] = [
  { label: "Overview", href: "/" },
  { label: "Plans & entitlements" },
];

/** Mirrors the gating in `editable` below and the nav description in `admin-nav.tsx`. */
const READ_ONLY_NOTICE = "Read-only view. Editing needs both plans.manage and finance.manage (super administrators can always edit).";

const EMPTY_CATALOGUE_DESCRIPTION = "The billing service returned an empty catalogue. Refresh to check again: the service may be slow or temporarily unavailable, so an empty list does not prove no tiers exist.";

function storedLimitBadge(value: LimitValue, unit: string) {
  if (value === null) return <StatusBadge status="Not configured" />;
  if (typeof value === "boolean") return <StatusBadge status={value ? "Enabled" : "Disabled"} />;
  return <StatusBadge status={`${value.toLocaleString()} ${unit}`} tone="info" />;
}

export default function PlansPage() {
  const { can, role } = useAdminRole();
  const editable = role?.id === "super_admin" || (can("plans.manage") && can("finance.manage"));
  const [selected, setSelected] = useState<{ plan: ManagedPlan; refresh: () => void } | null>(null);
  const [selectedPrice, setSelectedPrice] = useState<{ price: AiCreditPrice; refresh: () => void } | null>(null);
  const [selectedPack, setSelectedPack] = useState<{ pack: AiCreditPack | null; refresh: () => void } | null>(null);
  const [packsVersion, setPacksVersion] = useState(0);
  const [selectedCoupon, setSelectedCoupon] = useState<{ coupon: Coupon | null; refresh: () => void } | null>(null);
  const [couponsVersion, setCouponsVersion] = useState(0);
  const canViewCommercial = can("plans.manage") || can("finance.view");
  const planRowActions = (record: AdminRecord, refresh: () => void) => {
    const plan = readManagedPlan(record);
    return <Button variant="outline" size="sm" disabled={!plan} onClick={() => plan && setSelected({ plan, refresh })}>
      {!plan ? "Invalid plan data" : editable ? "Edit price & limits…" : "View limits…"}
    </Button>;
  };
  const planEditor = selected && <PlanEditor key={`${selected.plan.code}:${selected.plan.updated_at}`} plan={selected.plan}
    editable={editable} onClose={() => setSelected(null)} onSaved={selected.refresh} />;
  return <div className="space-y-6">
    <Tabs defaultValue="talent">
      <TabsList className="flex h-auto flex-wrap justify-start gap-1">
        <TabsTrigger value="talent">Talent plans</TabsTrigger>
        <TabsTrigger value="employer">Employer plans</TabsTrigger>
        <TabsTrigger value="portfolio">Portfolio pricing</TabsTrigger>
        {canViewCommercial && <TabsTrigger value="discounts">Term discounts</TabsTrigger>}
        {canViewCommercial && <TabsTrigger value="coupons">Coupons & campaigns</TabsTrigger>}
        <TabsTrigger value="ai">AI charges & packs</TabsTrigger>
      </TabsList>
      <TabsContent value="talent" className="space-y-4">
        <ResourcePage resource={resources.plans} initialParams={{ audience: "talent" }} rowActions={planRowActions}
          breadcrumbs={PLANS_BREADCRUMBS} emptyTitle="No talent plans in the catalogue" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION} />
        {planEditor}
      </TabsContent>
      <TabsContent value="employer" className="space-y-4">
        <ResourcePage resource={resources.plans} initialParams={{ audience: "employer" }} rowActions={planRowActions}
          breadcrumbs={PLANS_BREADCRUMBS} emptyTitle="No employer plans in the catalogue" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION} />
        {planEditor}
      </TabsContent>
      <TabsContent value="portfolio" className="space-y-4">
        <p className="text-sm text-muted-foreground">Portfolio builder billing is separate from job-search plans: each talent has an independent portfolio subscription. The Starter tier is the free fallback and must stay at zero; Plus and Pro prices, currency and limits can be edited here.</p>
        <ResourcePage resource={resources.plans} initialParams={{ audience: "portfolio" }} rowActions={planRowActions}
          breadcrumbs={PLANS_BREADCRUMBS} emptyTitle="No portfolio tiers in the catalogue" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION} />
        {planEditor}
      </TabsContent>
      {canViewCommercial && <TabsContent value="discounts" className="space-y-10">
        <PageHeader title="Term discounts" breadcrumbs={PLANS_BREADCRUMBS}
          description={`Discounts on the full-term upfront price. Viewing needs plans.manage or finance.view; editing needs both plans.manage and finance.manage.`} />
        <SubscriptionDiscounts editable={editable} title="Job & employer term discounts"
          description="Discounts apply to the base monthly plan price for the full term paid upfront, for talent and employer plans. AI credits and tracked allowances reset monthly."
          endpoint="/plans/subscription-terms" />
        <SubscriptionDiscounts editable={editable} title="Portfolio term discounts"
          description="Portfolio builder billing has its own term discounts, independent of job and employer plans. They apply only to portfolio subscriptions."
          endpoint="/plans/portfolio-subscription-terms" />
      </TabsContent>}
      {canViewCommercial && <TabsContent value="coupons" className="space-y-10">
        <ResourcePage key={couponsVersion} resource={resources.coupons} breadcrumbs={PLANS_BREADCRUMBS}
          emptyTitle="No coupons in the catalogue" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION}
          actions={editable && <Button size="sm" onClick={() => setSelectedCoupon({ coupon: null, refresh: () => setCouponsVersion((v) => v + 1) })}>Add coupon</Button>}
          rowActions={(record, refresh) => {
            const coupon = readCoupon(record);
            return <Button variant="outline" size="sm" disabled={!coupon} onClick={() => coupon && setSelectedCoupon({ coupon, refresh })}>
              {!coupon ? "Invalid coupon data" : editable ? "Edit coupon…" : "View coupon…"}
            </Button>;
          }} />
        {selectedCoupon && <CouponEditor key={selectedCoupon.coupon ? selectedCoupon.coupon.code + ":" + selectedCoupon.coupon.updated_at : "new"} coupon={selectedCoupon.coupon} editable={editable}
          onClose={() => setSelectedCoupon(null)} onSaved={selectedCoupon.refresh} />}
        <CampaignManagement editable={editable} />
      </TabsContent>}
      <TabsContent value="ai" className="space-y-10">
        <ResourcePage resource={resources.aiCreditPrices} breadcrumbs={PLANS_BREADCRUMBS}
          emptyTitle="No AI task charges returned" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION}
          rowActions={(record, refresh) => {
            const price = readAiCreditPrice(record);
            return <Button variant="outline" size="sm" disabled={!price} onClick={() => price && setSelectedPrice({ price, refresh })}>
              {!price ? "Invalid task data" : editable ? "Edit charge..." : "View charge..."}
            </Button>;
          }} />
        {selectedPrice && <AiCreditPriceEditor key={`${selectedPrice.price.id}:${selectedPrice.price.updated_at}`} price={selectedPrice.price}
          editable={editable} onClose={() => setSelectedPrice(null)} onSaved={selectedPrice.refresh} />}
        <ResourcePage key={packsVersion} resource={resources.aiCreditPacks} breadcrumbs={PLANS_BREADCRUMBS}
          emptyTitle="No credit packs configured" emptyDescription={EMPTY_CATALOGUE_DESCRIPTION}
          actions={editable && <Button size="sm" onClick={() => setSelectedPack({ pack: null, refresh: () => setPacksVersion((value) => value + 1) })}>Add pack</Button>}
          rowActions={(record, refresh) => {
            const pack = readAiCreditPack(record);
            return <Button variant="outline" size="sm" disabled={!pack} onClick={() => pack && setSelectedPack({ pack, refresh })}>
              {!pack ? "Invalid pack data" : editable ? "Edit pack..." : "View pack..."}
            </Button>;
          }} />
        {selectedPack && <AiCreditPackEditor pack={selectedPack.pack} editable={editable}
          onClose={() => setSelectedPack(null)} onSaved={selectedPack.refresh} />}
      </TabsContent>
    </Tabs>
  </div>;
}

interface SubscriptionDiscountsProps {
  editable: boolean;
  title: string;
  description: string;
  /** Collection endpoint: /plans/subscription-terms (job/employer) or /plans/portfolio-subscription-terms. */
  endpoint: string;
}

function SubscriptionDiscounts({ editable, title, description, endpoint }: SubscriptionDiscountsProps) {
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const response = await apiClient.get<unknown>(endpoint, { signal });
    return readSubscriptionTerms(response) ?? invalidResponse(endpoint);
  }, [endpoint]);
  const result = useAdminQuery(fetcher);
  return <section className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <Button variant="outline" size="sm" onClick={result.retry} disabled={result.loading}>Refresh</Button>
    </div>
    <p className="text-sm text-muted-foreground">{description}</p>
    {result.loading && <LoadingState label="Loading term discounts (the billing service can be slow)" />}
    {result.error && <ErrorState description={result.error} onRetry={result.retry} />}
    {result.data && result.data.length === 0 && <EmptyState title="No term discounts configured"
      description="The billing service returned an empty discount catalogue. Refresh to check again: the service may be slow or temporarily unavailable." />}
    {result.data && result.data.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {result.data.map((term) => <SubscriptionDiscount key={`${term.code}:${term.updated_at}`} term={term} editable={editable} endpoint={endpoint} onSaved={result.retry} />)}
    </div>}
  </section>;
}

function SubscriptionDiscount({ term, editable, endpoint, onSaved }: { term: SubscriptionTerm; editable: boolean; endpoint: string; onSaved: () => void }) {
  const [value, setValue] = useState(String(term.discount_percent));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = editable && term.code !== "monthly";
  async function save() {
    setError(null);
    try {
      const payload = subscriptionTermPayload(term, value);
      setSaving(true);
      const url = `${endpoint}/${encodeURIComponent(term.code)}`;
      const response = await apiClient.put<unknown>(url, payload);
      const updated = isRecord(response) ? readSubscriptionTerm(response.term) : null;
      if (!updated || updated.code !== term.code || updated.discount_percent !== payload.discount_percent) invalidResponse(url);
      toast.success("Subscription discount saved");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save discount.");
    } finally {
      setSaving(false);
    }
  }
  return <div className="space-y-2 rounded-lg border p-3">
    <label className="block space-y-1 text-sm">
      <span className="capitalize">{term.code} ({term.months} {term.months === 1 ? "month" : "months"})</span>
      <Input aria-label={`${term.code} discount percentage`} type="number" min="0" max="99" step="1" value={value}
        disabled={!canEdit || saving} onChange={(event) => setValue(event.target.value)} />
    </label>
    {term.code === "monthly" && <p className="text-xs text-muted-foreground">Monthly discount is fixed at 0%.</p>}
    {canEdit && <Button size="sm" onClick={() => void save()} disabled={saving}>{saving ? <Spinner aria-label="Saving discount" /> : "Save discount"}</Button>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}

interface Coupon {
  code: string; name: string; audience: "talent" | "employer" | "portfolio" | "all"; plan_codes: string[];
  discount_type: "percent" | "fixed"; discount_value: number; starts_at: string; ends_at: string;
  is_active: boolean; max_redemptions: number | null; max_redemptions_per_user: number | null;
  reserved_count: number; redeemed_count: number; status: string; updated_at: string;
}

function readCoupon(record: AdminRecord): Coupon | null {
  const numOrNull = (v: unknown) => v === null ? null : (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : undefined);
  if (typeof record.code !== "string" || typeof record.name !== "string" ||
    (record.audience !== "talent" && record.audience !== "employer" && record.audience !== "portfolio" && record.audience !== "all") ||
    !Array.isArray(record.plan_codes) || !record.plan_codes.every((c) => typeof c === "string") ||
    (record.discount_type !== "percent" && record.discount_type !== "fixed") ||
    typeof record.discount_value !== "number" || !Number.isFinite(record.discount_value) || record.discount_value <= 0 ||
    typeof record.starts_at !== "string" || !Number.isFinite(Date.parse(record.starts_at)) ||
    typeof record.ends_at !== "string" || !Number.isFinite(Date.parse(record.ends_at)) ||
    typeof record.is_active !== "boolean" || typeof record.updated_at !== "string" || !Number.isFinite(Date.parse(record.updated_at)) ||
    typeof record.reserved_count !== "number" || typeof record.redeemed_count !== "number" ||
    typeof record.status !== "string" || numOrNull(record.max_redemptions) === undefined || numOrNull(record.max_redemptions_per_user) === undefined) return null;
  return {
    code: record.code, name: record.name, audience: record.audience, plan_codes: record.plan_codes as string[],
    discount_type: record.discount_type, discount_value: record.discount_value, starts_at: record.starts_at, ends_at: record.ends_at,
    is_active: record.is_active, max_redemptions: record.max_redemptions as number | null, max_redemptions_per_user: record.max_redemptions_per_user as number | null,
    reserved_count: record.reserved_count, redeemed_count: record.redeemed_count, status: record.status, updated_at: record.updated_at,
  };
}

function CouponEditor({ coupon, editable, onClose, onSaved }: {
  coupon: Coupon | null; editable: boolean; onClose: () => void; onSaved: () => void;
}) {
  const creating = coupon === null;
  const [code, setCode] = useState(coupon?.code ?? "");
  const [name, setName] = useState(coupon?.name ?? "");
  const [audience, setAudience] = useState<Coupon["audience"]>(coupon?.audience ?? "all");
  const [tierAll, setTierAll] = useState(!coupon || coupon.plan_codes.length === 0);
  const [planCodes, setPlanCodes] = useState(coupon ? coupon.plan_codes.join(", ") : "");
  const [discountType, setDiscountType] = useState<Coupon["discount_type"]>(coupon?.discount_type ?? "percent");
  const [discountValue, setDiscountValue] = useState(coupon ? String(coupon.discount_value) : "10");
  const [startsAt, setStartsAt] = useState(coupon?.starts_at ?? "");
  const [endsAt, setEndsAt] = useState(coupon?.ends_at ?? "");
  const [isActive, setIsActive] = useState(coupon?.is_active ?? true);
  const [maxRedemptions, setMaxRedemptions] = useState(coupon?.max_redemptions == null ? "" : String(coupon.max_redemptions));
  const [maxPerUser, setMaxPerUser] = useState(coupon?.max_redemptions_per_user == null ? "" : String(coupon.max_redemptions_per_user));
  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    title={creating ? "Create coupon" : editable ? "Save coupon" : "Coupon (read-only)"}
    target={creating ? "New coupon code" : coupon.code}
    description="Finance sets the code, validity date/time, user category and tier here. The discount is re-priced server-side at checkout; a reserved use only becomes redeemed when payment settles."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    stickyFooter
    consequences={editable ? ["Payers see the discounted total before Squad checkout; later edits never rewrite an existing checkout.","Caps count open checkouts as reserved, so parallel attempts cannot overshoot the limit."] : []}
    onConfirm={async ({ note }) => {
      if (!editable) return;
      const value = Number(discountValue);
      if (!creating && !coupon) throw new Error("Coupon is unavailable.");
      if (!code.trim() || !/^[A-Za-z0-9_-]{2,64}$/.test(code.trim())) throw new Error("Enter a coupon code of 2–64 letters, digits, '-' or '_'.");
      if (!name.trim()) throw new Error("Enter a coupon name.");
      if (!(value > 0) || !Number.isFinite(value)) throw new Error("Enter a discount greater than zero.");
      if (discountType === "percent" && (value < 1 || value > 99)) throw new Error("Percent discounts must be between 1% and 99%.");
      const starts = new Date(startsAt); const ends = new Date(endsAt);
      if (!startsAt || !endsAt || Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime())) throw new Error("Set the start and end date/time.");
      if (ends <= starts) throw new Error("The end date/time must be after the start date/time.");
      const cap = (raw: string, label: string) => {
        if (!raw.trim()) return null;
        const n = Number(raw);
        if (!Number.isSafeInteger(n) || n <= 0) throw new Error(label + " must be a positive whole number, or blank for unlimited.");
        return n;
      };
      const maxR = cap(maxRedemptions, "Overall redemption limit");
      const maxU = cap(maxPerUser, "Per-user limit");
      if (maxR !== null && maxU !== null && maxU > maxR) throw new Error("Per-user limit cannot exceed the overall limit.");
      const codes = tierAll ? [] : planCodes.split(",").map((c) => c.trim()).filter(Boolean);
      if (!tierAll && codes.length === 0) throw new Error("Enter at least one tier code, or choose all tiers.");
      const payload: Record<string, unknown> = {
        code: code.trim().toUpperCase(), name: name.trim(), audience, plan_codes: codes,
        discount_type: discountType, discount_value: value,
        starts_at: starts.toISOString(), ends_at: ends.toISOString(), is_active: isActive,
        max_redemptions: maxR, max_redemptions_per_user: maxU, reason: note,
      };
      if (creating) await mutateAdmin("/plans/coupons", payload, "post");
      else await mutateAdmin("/plans/coupons/" + encodeURIComponent(coupon!.code), { ...payload, updated_at: coupon!.updated_at }, "patch");
      toast.success(creating ? "Coupon created" : "Coupon saved");
      onSaved();
    }}>
    {!editable && <p role="note" className="rounded-md border bg-muted/30 p-2 text-sm text-muted-foreground">{READ_ONLY_NOTICE}</p>}
    <div className="max-h-[50vh] space-y-4 overflow-y-auto pr-2">
      <fieldset disabled={!editable} className="space-y-4">
        {coupon && <p className="text-xs text-muted-foreground">Status {coupon.status} · reserved {coupon.reserved_count} · redeemed {coupon.redeemed_count}{coupon.max_redemptions != null ? " / " + coupon.max_redemptions : ""}. Code cannot be changed after creation.</p>}
        <label className="block space-y-1 text-sm"><span>Coupon code (keyword)</span>
          <Input aria-label="Coupon code" value={code} disabled={!creating} onChange={(e) => setCode(e.target.value)} placeholder="e.g. WELCOME10" /></label>
        <label className="block space-y-1 text-sm"><span>Internal name</span>
          <Input aria-label="Coupon name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Talent welcome offer" /></label>
        <div className="block space-y-1 text-sm"><span>Valid for (user category)</span>
          <Select value={audience} onValueChange={(value) => setAudience(value as Coupon["audience"])}>
            <SelectTrigger aria-label="Valid for" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All users (talent, employers &amp; portfolio)</SelectItem>
              <SelectItem value="talent">Talent only</SelectItem>
              <SelectItem value="employer">Employers only</SelectItem>
              <SelectItem value="portfolio">Portfolio only</SelectItem>
            </SelectContent>
          </Select>
          <span className="block text-xs text-muted-foreground">"All users" works on both billing tracks: job-search/employer plans and portfolio plans. Talent/employers = job-track checkout only; Portfolio = portfolio-track checkout only.</span></div>
        <div className="block space-y-1 text-sm"><span>Valid on (plan tier)</span>
          <Select value={tierAll ? "all" : "some"} onValueChange={(value) => setTierAll(value === "all")}>
            <SelectTrigger aria-label="Plan tier" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tiers</SelectItem>
              <SelectItem value="some">Specific tiers only</SelectItem>
            </SelectContent>
          </Select></div>
        {!tierAll && <label className="block space-y-1 text-sm"><span>Tier codes (comma-separated, e.g. pro, elite)</span>
          <Input aria-label="Tier codes" value={planCodes} onChange={(e) => setPlanCodes(e.target.value)} placeholder="pro, elite" />
          <span className="text-xs text-muted-foreground">Use the billing codes from Subscription plans above (job/employer codes like pro, elite; portfolio codes like portfolio-plus, portfolio-pro). For both tracks, list the codes from each.</span></label>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="block space-y-1 text-sm"><span>Discount type</span>
            <Select value={discountType} onValueChange={(value) => setDiscountType(value as Coupon["discount_type"])}>
              <SelectTrigger aria-label="Discount type" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">Percent off</SelectItem>
                <SelectItem value="fixed">Fixed amount off</SelectItem>
              </SelectContent>
            </Select></div>
          <label className="block space-y-1 text-sm"><span>{discountType === "percent" ? "Percent off (%)" : "Amount off (major units)"}</span>
            <Input aria-label="Discount value" type="number" min="0" step="0.01" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateTimeField id="coupon-valid-from" label="Valid from (date & time)" value={startsAt} onChange={setStartsAt} />
          <DateTimeField id="coupon-valid-until" label="Valid until (date & time)" value={endsAt} onChange={setEndsAt} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm"><span>Overall redemption limit (blank = unlimited)</span>
            <Input aria-label="Overall redemption limit" type="number" min="1" step="1" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} /></label>
          <label className="block space-y-1 text-sm"><span>Per-user / per-company limit (blank = unlimited)</span>
            <Input aria-label="Per-user limit" type="number" min="1" step="1" value={maxPerUser} onChange={(e) => setMaxPerUser(e.target.value)} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active (payers can use it inside its window)</label>
      </fieldset>
    </div>
  </ConfirmActionDialog>;
}

interface AiCreditPack {

  code: string;
  name: string;
  audience: "talent" | "employer";
  credits: number;
  price: number;
  currency: "NGN" | "USD";
  validity_days: number;
  is_active: boolean;
  updated_at: string;
}

function readAiCreditPack(record: AdminRecord): AiCreditPack | null {
  if (typeof record.code !== "string" || typeof record.name !== "string" ||
      (record.audience !== "talent" && record.audience !== "employer") ||
      typeof record.credits !== "number" || !Number.isSafeInteger(record.credits) || record.credits < 1 ||
      typeof record.price !== "number" || !Number.isFinite(record.price) || record.price <= 0 ||
      (record.currency !== "NGN" && record.currency !== "USD") ||
      typeof record.validity_days !== "number" || !Number.isInteger(record.validity_days) || record.validity_days < 1 ||
      typeof record.is_active !== "boolean" || typeof record.updated_at !== "string" || !Number.isFinite(Date.parse(record.updated_at))) return null;
  return {
    code: record.code, name: record.name, audience: record.audience, credits: record.credits, price: record.price,
    currency: record.currency, validity_days: record.validity_days, is_active: record.is_active, updated_at: record.updated_at,
  };
}

function AiCreditPackEditor({ pack, editable, onClose, onSaved }: {
  pack: AiCreditPack | null; editable: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [code, setCode] = useState(pack?.code ?? "");
  const [name, setName] = useState(pack?.name ?? "");
  const [audience, setAudience] = useState<"talent" | "employer">(pack?.audience ?? "talent");
  const [credits, setCredits] = useState(pack ? String(pack.credits) : "");
  const [price, setPrice] = useState(pack ? String(pack.price) : "");
  const [currency, setCurrency] = useState<"NGN" | "USD">(pack?.currency ?? "NGN");
  const [validity, setValidity] = useState(pack ? String(pack.validity_days) : "");
  const [active, setActive] = useState(pack?.is_active ?? false);

  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    title={!editable ? "Credit pack (read-only)" : pack ? "Edit credit pack" : "Create credit pack"}
    description="Define the amount, price and expiry. Purchases are not available yet, even if a pack is active."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    contentClassName="max-h-[90dvh] overflow-y-auto"
    stickyFooter
    onConfirm={async ({ note }) => {
      if (!editable) return;
      const count = Number(credits);
      const amount = Number(price);
      const days = Number(validity);
      if (!/^[a-z][a-z0-9-]{0,79}$/.test(code) || !name.trim()) throw new Error("Enter a name and a lowercase pack code using letters, numbers or hyphens.");
      if (!credits.trim() || !Number.isSafeInteger(count) || count < 1) throw new Error("Enter a positive whole number of credits.");
      if (!price.trim() || !Number.isFinite(amount) || amount < 0.01 || Math.abs(amount * 100 - Math.round(amount * 100)) >= 0.000001) throw new Error("Enter a positive price with at most two decimal places.");
      if (!validity.trim() || !Number.isInteger(days) || days < 1 || days > 36500) throw new Error("Enter a validity between 1 and 36,500 days.");
      await mutateAdmin(`/plans/ai-credit-packs/${encodeURIComponent(code)}`, {
        name: name.trim(), audience, credits: count, price: amount, currency, validity_days: days,
        is_active: active, updated_at: pack?.updated_at ?? null, reason: note,
      }, "patch");
      toast.success("Credit pack saved");
      onSaved();
    }}>
    {!editable && <p role="note" className="rounded-md border bg-muted/30 p-2 text-sm text-muted-foreground">{READ_ONLY_NOTICE}</p>}
    <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm"><span>Pack code</span><Input value={code} disabled={!!pack || !editable} onChange={(event) => setCode(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Name</span><Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
      <div className="space-y-1 text-sm"><span>Audience</span>
        <Select value={audience} onValueChange={(value) => setAudience(value === "employer" ? "employer" : "talent")}>
          <SelectTrigger aria-label="Pack audience" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="talent">Talent</SelectItem>
            <SelectItem value="employer">Employer</SelectItem>
          </SelectContent>
        </Select></div>
      <label className="space-y-1 text-sm"><span>Credits</span><Input type="number" min="1" step="1" value={credits} onChange={(event) => setCredits(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Price (major units)</span><Input type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
      <div className="space-y-1 text-sm"><span>Currency</span>
        <Select value={currency} onValueChange={(value) => setCurrency(value === "USD" ? "USD" : "NGN")}>
          <SelectTrigger aria-label="Pack currency" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="NGN">NGN</SelectItem>
            <SelectItem value="USD">USD</SelectItem>
          </SelectContent>
        </Select></div>
      <label className="space-y-1 text-sm"><span>Validity in days</span><Input type="number" min="1" max="36500" step="1" value={validity} onChange={(event) => setValidity(event.target.value)} required /></label>
      <div className="space-y-1 text-sm"><span>Pack status</span>
        <Select value={active ? "active" : "inactive"} onValueChange={(value) => setActive(value === "active")}>
          <SelectTrigger aria-label="Pack status" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="active">Active</SelectItem>
          </SelectContent>
        </Select></div>
    </fieldset>
  </ConfirmActionDialog>;
}

interface AiCreditPrice {
  id: string;
  label: string;
  audience: "talent" | "employer";
  credits: number | null;
  updated_at: string | null;
}

function readAiCreditPrice(record: AdminRecord): AiCreditPrice | null {
  if (typeof record.id !== "string" || typeof record.label !== "string" ||
      (record.audience !== "talent" && record.audience !== "employer") ||
      (record.credits !== null && (typeof record.credits !== "number" || !Number.isSafeInteger(record.credits) || record.credits < 0)) ||
      (record.updated_at !== null && (typeof record.updated_at !== "string" || !Number.isFinite(Date.parse(record.updated_at))))) return null;
  return { id: record.id, label: record.label, audience: record.audience, credits: record.credits, updated_at: record.updated_at };
}

function AiCreditPriceEditor({ price, editable, onClose, onSaved }: {
  price: AiCreditPrice; editable: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [configured, setConfigured] = useState(price.credits !== null);
  const [credits, setCredits] = useState(price.credits === null ? "" : String(price.credits));
  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    title={editable ? "Save AI task charge" : "AI task charge (read-only)"}
    target={`${price.label} - ${price.audience}`}
    description="A null charge is unconfigured, not free. Supported AI tools use the saved charge."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    onConfirm={async ({ note }) => {
      if (!editable) return;
      const amount = Number(credits);
      if (configured && (!credits.trim() || !Number.isSafeInteger(amount) || amount < 0)) {
        throw new Error("Enter a non-negative whole number of credits.");
      }
      await mutateAdmin(`/plans/ai-credit-prices/${encodeURIComponent(price.id)}`, {
        credits: configured ? amount : null, updated_at: price.updated_at, reason: note,
      }, "patch");
      toast.success("AI task charge saved");
      onSaved();
    }}>
    {!editable && <p role="note" className="rounded-md border bg-muted/30 p-2 text-sm text-muted-foreground">{READ_ONLY_NOTICE}</p>}
    <fieldset disabled={!editable} className="space-y-3">
      <div className="block space-y-1 text-sm">
        <span>Charge configuration</span>
        <Select value={configured ? "configured" : "unconfigured"} onValueChange={(value) => setConfigured(value === "configured")}>
          <SelectTrigger aria-label="Charge configuration" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="unconfigured">Not configured</SelectItem>
            <SelectItem value="configured">Configured</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {configured && <label className="block space-y-1 text-sm">
        <span>Credits per request</span>
        <Input type="number" min="0" max={Number.MAX_SAFE_INTEGER} step="1" required value={credits}
          onChange={(event) => setCredits(event.target.value)} />
      </label>}
    </fieldset>
  </ConfirmActionDialog>;
}

function PlanEditor({ plan, editable, onClose, onSaved }: {
  plan: ManagedPlan; editable: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [price, setPrice] = useState(String(plan.price_monthly));
  const [currency, setCurrency] = useState(plan.currency);
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(plan.limits).map(([key, value]) => [key, String(value)])),
  );
  const reservedFree = plan.code === "free" || plan.code === "emp-free" || plan.code === "portfolio-free";
  const setLimit = (key: string, value: string) => setLimits((previous) => ({ ...previous, [key]: value }));

  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    contentClassName="max-h-[90dvh] overflow-y-auto"
    title={editable ? "Save tier price & limits" : "Tier price & limits (read-only)"}
    target={`${plan.name} · ${plan.audience} · ${plan.code}`}
    description="Amounts are major currency units, not kobo or cents. New specification fields start unconfigured; enter approved values here. Unconfigured never means unlimited."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    stickyFooter
    consequences={editable ? ["The public catalogue and new checkouts use the saved price. Existing payment amounts are not rewritten.","Credit allocations are issued for billing cycles. Supported AI tools use credits; other usage limits may not yet be enforced.","A stale update is rejected. Refresh the table and reopen the editor to review current values."] : []}
    onConfirm={async ({ note }) => {
      if (!editable) return;
      const payload = planUpdatePayload(plan, price, currency, limits, note);
      await mutateAdmin(`/plans/${encodeURIComponent(plan.code)}`, payload, "patch");
      toast.success("Billing tier updated");
      onSaved();
    }}>
    {!editable && <p role="note" className="rounded-md border bg-muted/30 p-2 text-sm text-muted-foreground">{READ_ONLY_NOTICE}</p>}
    <div className="space-y-4">
      <fieldset disabled={!editable} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span>Monthly price (major units; currently {plan.currency} {plan.price_monthly.toLocaleString()})</span>
          <Input aria-label="Monthly price" type="number" min="0" step="0.01" required value={price}
            disabled={reservedFree} onChange={(event) => setPrice(event.target.value)} />
        </label>
        {reservedFree && <p className="text-xs text-muted-foreground">Reserved fallback tier: its price must stay zero. Limits remain configurable.</p>}
        <div className="block space-y-1 text-sm">
          <span>Currency</span>
          <Select value={currency} onValueChange={(value) => setCurrency(value as ManagedPlan["currency"])}>
            <SelectTrigger aria-label="Currency" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="NGN">NGN — Nigerian naira</SelectItem>
              <SelectItem value="USD">USD — US dollars</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">Counts are non-negative whole numbers. Zero grants no allowance. “Not configured” stores null; it does not grant unlimited use. Credit allocations are fixed once issued; other usage limits are not yet enforced.</p>
        {plan.limitDefinitions.map((definition) => {
          const current = limits[definition.key];
          return <div key={definition.key} className="space-y-2 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`limit-config-${definition.key}`} className="text-sm font-medium">{definition.label} ({definition.unit})</label>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                Stored
                {storedLimitBadge(plan.limits[definition.key], definition.unit)}
              </span>
            </div>
            <Select value={current === "null" ? "null" : "configured"}
              onValueChange={(value) => setLimit(definition.key, value === "null" ? "null" : definition.type === "boolean" ? "true" : "0")}>
              <SelectTrigger id={`limit-config-${definition.key}`} aria-label={`${definition.label} configuration`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="null">Not configured</SelectItem>
                <SelectItem value="configured">Configured</SelectItem>
              </SelectContent>
            </Select>
            {current !== "null" && (definition.type === "boolean" ? (
              <div className="flex items-center gap-3">
                <Switch id={`limit-${definition.key}`} aria-label={`${definition.label} enabled`}
                  checked={current === "true"} onCheckedChange={(checked) => setLimit(definition.key, checked ? "true" : "false")} />
                <label htmlFor={`limit-${definition.key}`} className="text-sm">{current === "true" ? "Enabled" : "Disabled"}</label>
              </div>
            ) : (
              <Input id={`limit-${definition.key}`} aria-label={`${definition.label} value`} type="number" min="0" max={Number.MAX_SAFE_INTEGER}
                step="1" required value={current} onChange={(event) => setLimit(definition.key, event.target.value)} />
            ))}
          </div>;
        })}
      </fieldset>
    </div>
  </ConfirmActionDialog>;
}

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { ConfirmActionDialog } from "@/polymet/components/confirm-action-dialog";
import { ResourcePage } from "@/polymet/components/resource-page";
import { mutateAdmin, resources, type AdminRecord } from "@/polymet/lib/admin-service";
import { planUpdatePayload, readManagedPlan, type ManagedPlan } from "@/polymet/lib/plan-management";
import { apiClient } from "@/polymet/lib/api-client";
import { invalidResponse, isRecord } from "@/polymet/lib/admin-service";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { Spinner } from "@/components/ui/spinner";
import { readSubscriptionTerm, readSubscriptionTerms, subscriptionTermPayload, type SubscriptionTerm } from "@/polymet/lib/subscription-term-management";

export default function PlansPage() {
  const { can, role } = useAdminRole();
  const editable = role?.id === "super_admin" || (can("plans.manage") && can("finance.manage"));
  const [selected, setSelected] = useState<{ plan: ManagedPlan; refresh: () => void } | null>(null);
  const [selectedPrice, setSelectedPrice] = useState<{ price: AiCreditPrice; refresh: () => void } | null>(null);
  const [selectedPack, setSelectedPack] = useState<{ pack: AiCreditPack | null; refresh: () => void } | null>(null);
  const [packsVersion, setPacksVersion] = useState(0);
  return <div className="space-y-10">
    <ResourcePage resource={resources.plans} rowActions={(record, refresh) => {
      const plan = readManagedPlan(record);
      return <Button variant="outline" size="sm" disabled={!plan} onClick={() => plan && setSelected({ plan, refresh })}>
        {!plan ? "Invalid plan data" : editable ? "Edit price & limits…" : "View limits…"}
      </Button>;
    }} />
    {selected && <PlanEditor key={`${selected.plan.code}:${selected.plan.updated_at}`} plan={selected.plan}
      editable={editable} onClose={() => setSelected(null)} onSaved={selected.refresh} />}
    {(can("plans.manage") || can("finance.view")) && <SubscriptionDiscounts editable={editable} />}
    <ResourcePage resource={resources.aiCreditPrices} rowActions={(record, refresh) => {
      const price = readAiCreditPrice(record);
      return <Button variant="outline" size="sm" disabled={!price} onClick={() => price && setSelectedPrice({ price, refresh })}>
        {!price ? "Invalid task data" : editable ? "Edit charge..." : "View charge..."}
      </Button>;
    }} />
    {selectedPrice && <AiCreditPriceEditor key={`${selectedPrice.price.id}:${selectedPrice.price.updated_at}`} price={selectedPrice.price}
      editable={editable} onClose={() => setSelectedPrice(null)} onSaved={selectedPrice.refresh} />}
    <ResourcePage key={packsVersion} resource={resources.aiCreditPacks}
      actions={editable && <Button size="sm" onClick={() => setSelectedPack({ pack: null, refresh: () => setPacksVersion((value) => value + 1) })}>Add pack</Button>}
      rowActions={(record, refresh) => {
        const pack = readAiCreditPack(record);
        return <Button variant="outline" size="sm" disabled={!pack} onClick={() => pack && setSelectedPack({ pack, refresh })}>
          {!pack ? "Invalid pack data" : editable ? "Edit pack..." : "View pack..."}
        </Button>;
      }} />
    {selectedPack && <AiCreditPackEditor pack={selectedPack.pack} editable={editable}
      onClose={() => setSelectedPack(null)} onSaved={selectedPack.refresh} />}
  </div>;
}

function SubscriptionDiscounts({ editable }: { editable: boolean }) {
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const response = await apiClient.get<unknown>("/plans/subscription-terms", { signal });
    return readSubscriptionTerms(response) ?? invalidResponse("/plans/subscription-terms");
  }, []);
  const result = useAdminQuery(fetcher);
  return <section className="space-y-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Subscription term discounts</h2>
      <Button variant="outline" size="sm" onClick={result.retry} disabled={result.loading}>Refresh</Button>
    </div>
    <p className="text-sm text-muted-foreground">Discounts apply to the base monthly plan price for the full term paid upfront, for talent and employers. AI credits and tracked allowances reset monthly.</p>
    {result.loading && <div role="status"><Spinner aria-label="Loading discounts" /></div>}
    {result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
    {result.data && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {result.data.map((term) => <SubscriptionDiscount key={`${term.code}:${term.updated_at}`} term={term} editable={editable} onSaved={result.retry} />)}
    </div>}
  </section>;
}

function SubscriptionDiscount({ term, editable, onSaved }: { term: SubscriptionTerm; editable: boolean; onSaved: () => void }) {
  const [value, setValue] = useState(String(term.discount_percent));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = editable && term.code !== "monthly";
  async function save() {
    setError(null);
    try {
      const payload = subscriptionTermPayload(term, value);
      setSaving(true);
      const endpoint = `/plans/subscription-terms/${encodeURIComponent(term.code)}`;
      const response = await apiClient.put<unknown>(endpoint, payload);
      const updated = isRecord(response) ? readSubscriptionTerm(response.term) : null;
      if (!updated || updated.code !== term.code || updated.discount_percent !== payload.discount_percent) invalidResponse(endpoint);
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
    <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm"><span>Pack code</span><Input value={code} disabled={!!pack || !editable} onChange={(event) => setCode(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Name</span><Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
      <label className="space-y-1 text-sm"><span>Audience</span><select className="w-full rounded-md border bg-background p-2" value={audience} onChange={(event) => setAudience(event.target.value === "employer" ? "employer" : "talent")}><option value="talent">Talent</option><option value="employer">Employer</option></select></label>
      <label className="space-y-1 text-sm"><span>Credits</span><Input type="number" min="1" step="1" value={credits} onChange={(event) => setCredits(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Price (major units)</span><Input type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Currency</span><select className="w-full rounded-md border bg-background p-2" value={currency} onChange={(event) => setCurrency(event.target.value === "USD" ? "USD" : "NGN")}><option value="NGN">NGN</option><option value="USD">USD</option></select></label>
      <label className="space-y-1 text-sm"><span>Validity in days</span><Input type="number" min="1" max="36500" step="1" value={validity} onChange={(event) => setValidity(event.target.value)} required /></label>
      <label className="space-y-1 text-sm"><span>Pack status</span><select className="w-full rounded-md border bg-background p-2" value={active ? "active" : "inactive"} onChange={(event) => setActive(event.target.value === "active")}><option value="inactive">Inactive</option><option value="active">Active</option></select></label>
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
    <fieldset disabled={!editable} className="space-y-3">
      <label className="block space-y-1 text-sm">
        <span>Charge configuration</span>
        <select className="w-full rounded-md border bg-background p-2" value={configured ? "configured" : "unconfigured"}
          onChange={(event) => setConfigured(event.target.value === "configured")}>
          <option value="unconfigured">Not configured</option><option value="configured">Configured</option>
        </select>
      </label>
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
  const reservedFree = plan.code === "free" || plan.code === "emp-free";
  const setLimit = (key: string, value: string) => setLimits((previous) => ({ ...previous, [key]: value }));

  return <ConfirmActionDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    contentClassName="max-h-[90dvh] overflow-y-auto"
    title={editable ? "Save tier price & limits" : "Tier price & limits (read-only)"}
    target={`${plan.name} · ${plan.audience} · ${plan.code}`}
    description="Amounts are major currency units, not kobo or cents. New specification fields start unconfigured; enter approved values here. Unconfigured never means unlimited."
    requireReason={editable} requireAcknowledgement={editable} confirmLabel={editable ? "Confirm & save" : "Close"}
    consequences={editable ? ["The public catalogue and new checkouts use the saved price. Existing payment amounts are not rewritten.",
      "Credit allocations are issued for billing cycles. Supported AI tools use credits; other usage limits may not yet be enforced.",
      "A stale update is rejected. Refresh the table and reopen the editor to review current values."] : []}
    onConfirm={async ({ note }) => {
      if (!editable) return;
      const payload = planUpdatePayload(plan, price, currency, limits, note);
      await mutateAdmin(`/plans/${encodeURIComponent(plan.code)}`, payload, "patch");
      toast.success("Billing tier updated");
      onSaved();
    }}>
    <div className="max-h-[45vh] space-y-4 overflow-y-auto pr-2">
      <fieldset disabled={!editable} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span>Monthly price (major units; currently {plan.currency} {plan.price_monthly.toLocaleString()})</span>
          <Input aria-label="Monthly price" type="number" min="0" step="0.01" required value={price}
            disabled={reservedFree} onChange={(event) => setPrice(event.target.value)} />
        </label>
        {reservedFree && <p className="text-xs text-muted-foreground">Reserved fallback tier: its price must stay zero. Limits remain configurable.</p>}
        <label className="block space-y-1 text-sm">
          <span>Currency</span>
          <select aria-label="Currency" className="w-full rounded-md border bg-background p-2" value={currency}
            onChange={(event) => setCurrency(event.target.value as ManagedPlan["currency"])}>
            <option value="NGN">NGN — Nigerian naira</option><option value="USD">USD — US dollars</option>
          </select>
        </label>
        <p className="text-xs text-muted-foreground">Counts are non-negative whole numbers. Zero grants no allowance. “Not configured” stores null; it does not grant unlimited use. Credit allocations are fixed once issued; other usage limits are not yet enforced.</p>
        {plan.limitDefinitions.map((definition) => <div key={definition.key} className="space-y-1">
          <label htmlFor={definition.type === "count" && limits[definition.key] === "null" ? `configuration-${definition.key}` : `limit-${definition.key}`} className="text-sm font-medium">{definition.label} ({definition.unit})</label>
          <p className="text-xs text-muted-foreground">Stored: {plan.limits[definition.key] === null ? "Not configured" : String(plan.limits[definition.key])}</p>
          {definition.type === "boolean" ? (
            <select id={`limit-${definition.key}`} className="w-full rounded-md border bg-background p-2 text-sm"
              value={limits[definition.key]} onChange={(event) => setLimit(definition.key, event.target.value)}>
              <option value="null">Not configured (null)</option><option value="true">Enabled</option><option value="false">Disabled</option>
            </select>
          ) : <>
            <select id={`configuration-${definition.key}`} aria-label={`${definition.label} configuration`} className="w-full rounded-md border bg-background p-2 text-sm"
              value={limits[definition.key] === "null" ? "null" : "count"}
              onChange={(event) => setLimit(definition.key, event.target.value === "null" ? "null" : "0")}>
              <option value="null">Not configured (null)</option><option value="count">Configured count</option>
            </select>
            {limits[definition.key] !== "null" && <Input id={`limit-${definition.key}`} type="number" min="0" max={Number.MAX_SAFE_INTEGER}
              step="1" required value={limits[definition.key]} onChange={(event) => setLimit(definition.key, event.target.value)} />}
          </>}
        </div>)}
      </fieldset>
      {!editable && <p className="text-sm text-muted-foreground">Finance viewing access is read-only. Editing requires finance.manage and plans.manage.</p>}
    </div>
  </ConfirmActionDialog>;
}

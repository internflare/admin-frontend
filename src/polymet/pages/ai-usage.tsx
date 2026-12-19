import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/polymet/components/page-header";
import { MetricCard } from "@/polymet/components/metric-card";
import { PermissionGuard } from "@/polymet/components/permission-controls";
import { SectionCard, DetailGrid } from "@/polymet/components/section-card";
import { ErrorState, LoadingState } from "@/polymet/components/state-views";
import { apiClient } from "@/polymet/lib/api-client";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";

type AiRecord = Record<string, unknown>;

const WINDOWS = [
 { value: "7", label: "Last 7 days" },
 { value: "30", label: "Last 30 days" },
 { value: "90", label: "Last 90 days" },
] as const;

function isRecord(value: unknown): value is AiRecord {
 return typeof value === "object" && value !== null && !Array.isArray(value);
}
function num(value: unknown): number | null {
 return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function text(value: unknown): string {
 return typeof value === "string" && value ? value : "Not supplied";
}
function moneyUsd(value: unknown): string {
 const amount = num(value);
 return amount === null ? "Not configured" : `$${amount.toFixed(4)}`;
}
function int(value: unknown): string {
 const amount = num(value);
 return amount === null ? "Not supplied" : amount.toLocaleString();
}
function pct(value: unknown): string {
 const amount = num(value);
 return amount === null ? "Not supplied" : `${(amount * 100).toFixed(1)}%`;
}
function when(value: unknown): string {
 return typeof value === "string" && value ? new Date(value).toLocaleString() : "Not supplied";
}
function rows(value: unknown): AiRecord[] {
 return Array.isArray(value) ? value.filter(isRecord) : [];
}

function BreakdownTable({ title, description, columns, data }: {
 title: string;
 description: string;
 columns: { key: string; label: string; format?: (v: unknown, row: AiRecord) => string }[];
 data: AiRecord[];
}) {
 return (
 <SectionCard title={title} description={description}>
 {data.length === 0 ? <p className="text-sm text-muted-foreground">No recorded usage in this window.</p> : (
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead>
 <tr className="border-b text-left text-xs text-muted-foreground">
 {columns.map((c) => <th key={c.key} className="py-2 pr-4 font-medium">{c.label}</th>)}
 </tr>
 </thead>
 <tbody>
 {data.map((row, i) => (
 <tr key={i} className="border-b last:border-0">
 {columns.map((c) => <td key={c.key} className="py-2 pr-4">{c.format ? c.format(row[c.key], row) : text(row[c.key])}</td>)}
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </SectionCard>
 );
}

export default function AIUsagePage({ initialTab = "usage" }: { initialTab?: "usage" | "matching" }) {
 const [days, setDays] = useState<string>("30");
 const fetcher = useCallback(async (signal: AbortSignal) => {
 const response = await apiClient.get<unknown>(`/ai-usage/overview?days=${days}&limit=20`, { signal });
 if (!isRecord(response)) throw new Error("The AI usage API returned an invalid response. No data has been substituted.");
 return response;
 }, [days]);
 const result = useAdminQuery(fetcher);
 const data = result.data;
 const totals = isRecord(data?.totals) ? data.totals : {};
 const pricing = isRecord(data?.pricing) ? data.pricing : {};
 const health = isRecord(data?.modelHealth) ? data.modelHealth : {};
 const economy = isRecord(data?.creditEconomy) ? data.creditEconomy : {};
 const pricingConfigured = num(pricing.inputUsdPer1M) !== null && num(pricing.outputUsdPer1M) !== null;

 return (
 <PermissionGuard permission="ai.view">
 <div className="space-y-5">
 <PageHeader
 title={initialTab === "matching" ? "AI matching review" : "AI usage & cost"}
 description="Provider calls, tokens, estimated spend and credit economy recorded by the AI and billing services."
 actions={<>
 <Select value={days} onValueChange={setDays}>
 <SelectTrigger className="w-[160px]" aria-label="Usage window"><SelectValue /></SelectTrigger>
 <SelectContent>{WINDOWS.map((w) => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}</SelectContent>
 </Select>
 <Button variant="outline" size="sm" onClick={result.retry} disabled={result.loading}>Refresh</Button>
 </>}
 />
 {result.loading && <LoadingState label="Loading AI usage" />}
 {result.error && <ErrorState description={result.error} onRetry={result.retry} />}
 {data && <>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
 <MetricCard label={`Estimated spend (USD, ${days}d)`} value={moneyUsd(totals.estimatedCostUsd)} footnote={pricingConfigured ? `at $${num(pricing.inputUsdPer1M)}/$${num(pricing.outputUsdPer1M)} per 1M in/out tokens` : "set OPENAI_INPUT_USD_PER_1M / OPENAI_OUTPUT_USD_PER_1M on ai-service"} />
 <MetricCard label="Model in use" value={text(data.currentModel)} footnote={`success rate ${pct(totals.successRate)}`} />
 <MetricCard label="AI calls" value={int(totals.calls)} footnote={`${int(totals.succeeded)} succeeded · ${int(totals.failed)} failed`} />
 <MetricCard label="Tokens" value={int(totals.totalTokens)} footnote={`${int(totals.promptTokens)} in · ${int(totals.completionTokens)} out`} />
 </div>

 <SectionCard title="Model & provider health">
 <DetailGrid items={[
 { label: "Configured model", value: text(data.currentModel) },
 { label: "Models seen in window", value: Array.isArray(totals.distinctModels) && totals.distinctModels.length ? totals.distinctModels.map((m) => text(m)).join(", ") : "None recorded" },
 { label: "Input rate (USD / 1M tokens)", value: num(pricing.inputUsdPer1M) === null ? "Not configured" : `$${num(pricing.inputUsdPer1M)}` },
 { label: "Output rate (USD / 1M tokens)", value: num(pricing.outputUsdPer1M) === null ? "Not configured" : `$${num(pricing.outputUsdPer1M)}` },
 { label: "Average latency", value: num(totals.avgLatencyMs) === null ? "Not supplied" : `${Math.round(num(totals.avgLatencyMs) ?? 0)} ms` },
 { label: "Last call", value: when(health.lastCallAt) },
 { label: "Last success", value: when(health.lastSuccessAt) },
 { label: "Last failure", value: when(health.lastFailureAt) },
 { label: "Last provider error", value: text(health.lastError) },
 ]} />
 </SectionCard>

 <div className="grid gap-4 lg:grid-cols-2">
 <BreakdownTable title="Spend by operation" description="Grading, question generation, career tools and listing descriptions."
 data={rows(data.byOperation)}
 columns={[
 { key: "operation", label: "Operation" },
 { key: "calls", label: "Calls", format: int },
 { key: "promptTokens", label: "Input tokens", format: int },
 { key: "completionTokens", label: "Output tokens", format: int },
 { key: "estimatedCostUsd", label: "Est. cost (USD)", format: moneyUsd },
 ]} />
 <BreakdownTable title="Spend by model" description="Every model that served calls in this window."
 data={rows(data.byModel)}
 columns={[
 { key: "model", label: "Model" },
 { key: "calls", label: "Calls", format: int },
 { key: "totalTokens", label: "Tokens", format: (v, row) => int(num(row.promptTokens) !== null && num(row.completionTokens) !== null ? (num(row.promptTokens) ?? 0) + (num(row.completionTokens) ?? 0) : v) },
 { key: "estimatedCostUsd", label: "Est. cost (USD)", format: moneyUsd },
 ]} />
 </div>

 <BreakdownTable title="Daily calls & tokens" description="Recorded provider calls per day in this window."
 data={rows(data.daily)}
 columns={[
 { key: "date", label: "Day" },
 { key: "calls", label: "Calls", format: int },
 { key: "succeeded", label: "Succeeded", format: int },
 { key: "failed", label: "Failed", format: int },
 { key: "totalTokens", label: "Tokens", format: int },
 ]} />

 <div className="grid gap-4 lg:grid-cols-2">
 <SectionCard title="Credit economy" description="User-facing AI credits consumed in this window (billing ledger).">
 <DetailGrid items={[
 { label: "Credits consumed", value: int(economy.consumedCredits) },
 { label: "Credits released (failed runs)", value: int(economy.releasedCredits) },
 { label: "Credits reserved in flight", value: int(economy.reservedCredits) },
 { label: "Reservations", value: int(economy.reservations) },
 { label: "Credits issued", value: int(economy.creditsIssued) },
 { label: "Credits revoked", value: int(economy.creditsRevoked) },
 { label: "Task prices configured", value: int(economy.pricesConfigured) },
 ]} />
 </SectionCard>
 <BreakdownTable title="Top AI tasks" description="Most-used credit tasks in this window."
 data={rows(data.byTask)}
 columns={[
 { key: "taskId", label: "Task" },
 { key: "calls", label: "Calls", format: int },
 { key: "promptTokens", label: "Input tokens", format: int },
 { key: "completionTokens", label: "Output tokens", format: int },
 ]} />
 </div>

 <BreakdownTable title="Recent provider calls" description="Latest recorded calls. No prompt or completion text is stored."
 data={rows(data.events)}
 columns={[
 { key: "created_at", label: "When", format: when },
 { key: "operation", label: "Operation" },
 { key: "model", label: "Model" },
 { key: "status", label: "Status" },
 { key: "total_tokens", label: "Tokens", format: int },
 { key: "latency_ms", label: "Latency (ms)", format: int },
 ]} />

 <p className="text-sm text-muted-foreground">
 {pricingConfigured
 ? `Spend is estimated from recorded token usage at the configured per-1M rates. Provider invoices remain authoritative.`
 : `Token usage is recorded exactly as reported by the provider; spend stays “Not configured” until per-1M rates are set on ai-service, so no cost is estimated. Matching reviews and actions have no admin endpoint yet.`}
 </p>
 </>}
 </div>
 </PermissionGuard>
 );
}

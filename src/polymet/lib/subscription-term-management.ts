import { isRecord } from "@/polymet/lib/admin-service";

const monthsByCode = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12 } as const;
export type TermCode = keyof typeof monthsByCode;
export interface SubscriptionTerm {
  code: TermCode;
  months: number;
  discount_percent: number;
  updated_at: string;
}

export function readSubscriptionTerm(value: unknown): SubscriptionTerm | null {
  if (!isRecord(value) || typeof value.code !== "string" || !Object.hasOwn(monthsByCode, value.code)) return null;
  const code = value.code as TermCode;
  if (value.months !== monthsByCode[code] || typeof value.discount_percent !== "number" ||
      !Number.isInteger(value.discount_percent) || value.discount_percent < 0 || value.discount_percent > 99 ||
      (code === "monthly" && value.discount_percent !== 0) || typeof value.updated_at !== "string" ||
      !Number.isFinite(Date.parse(value.updated_at))) return null;
  return { code, months: monthsByCode[code], discount_percent: value.discount_percent, updated_at: value.updated_at };
}

export function readSubscriptionTerms(value: unknown): SubscriptionTerm[] | null {
  if (!isRecord(value) || !Array.isArray(value.terms)) return null;
  const terms = value.terms.map(readSubscriptionTerm);
  if (terms.some((term) => !term) || terms.length !== 4 || new Set(terms.map((term) => term?.code)).size !== 4) return null;
  return terms as SubscriptionTerm[];
}

export function subscriptionTermPayload(term: SubscriptionTerm, value: string) {
  const discount = Number(value);
  if (!value.trim() || !Number.isInteger(discount) || discount < 0 || discount > 99 || (term.code === "monthly" && discount !== 0)) {
    throw new Error("Enter a whole percentage from 0 to 99. Monthly must remain 0%.");
  }
  return { discount_percent: discount, expected_updated_at: term.updated_at };
}

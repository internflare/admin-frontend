import { apiClient, ApiError, handleApiError } from "@/polymet/lib/api-client";
import type { AdminRoleId, Permission } from "@/polymet/data/admin-roles";

export type AdminRecord = Record<string, unknown>;
export type QueryParams = Record<string, string | number | undefined>;

export interface ResourceField {
  key: string;
  label: string;
  format?: "date" | "status" | "money";
  href?: (record: AdminRecord) => string | undefined;
}

export interface ResourceDefinition {
  title: string;
  endpoint: string;
  envelope: string;
  permission: Permission;
  alternativePermission?: Permission;
  fields: ResourceField[];
  paginated?: boolean;
  search?: boolean;
  searchPath?: string;
  searchTitleKey?: string;
  detailPath?: string;
  note?: string;
  filters?: { key: string; label: string; options: string[]; defaultValue?: string; allValue?: string; allLabel?: string }[];
}

export interface CollectionResult {
  records: AdminRecord[];
  pagination?: { page: number; total: number; totalPages: number };
}

export function isRecord(value: unknown): value is AdminRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function recordId(record: AdminRecord): string {
  const id = record._id ?? record.id ?? record.key;
  return typeof id === "string" ? id : "";
}

export function fieldValue(record: AdminRecord, key: string): unknown {
  return key.split(".").reduce<unknown>((value, part) => isRecord(value) ? value[part] : undefined, record);
}

export function invalidResponse(endpoint: string): never {
  throw handleApiError(new ApiError(502, "Invalid API response", {
    message: `The API returned an invalid response for ${endpoint}. No data has been substituted.`,
  }));
}

export const resources = {
  users: {
    title: "Talent & user accounts", endpoint: "/users", envelope: "users", permission: "users.view",
    paginated: true, search: true, searchPath: "/users", searchTitleKey: "name", detailPath: "/users",
    fields: [{ key: "name", label: "Name" }, { key: "email", label: "Email (server-authorised)" }, { key: "accountType", label: "Account type" }, { key: "onboardingStatus", label: "Onboarding", format: "status" }, { key: "status", label: "Status", format: "status" }, { key: "identityVerificationStatus", label: "Identity verification", format: "status" }, { key: "headlineQualification", label: "Qualification" }, { key: "profileCompleteness", label: "Profile completeness" }, { key: "plan", label: "Plan" }, { key: "emailVerified", label: "Email verified" }, { key: "lastActiveAt", label: "Last active", format: "date" }, { key: "createdAt", label: "Registered", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["Active", "Restricted", "Suspended", "Deactivated"] }, { key: "accountType", label: "Type", options: ["talent", "employer", "admin", "not_onboarded"] }, { key: "onboardingStatus", label: "Onboarding", options: ["not_started", "in_progress", "completed"] }],
    note: "Identity verification is the Didit identity decision (email verification only proves mailbox control). Qualification, completeness, plan and last-active come from the profile, billing and session records; a blank value means no such record exists yet.",
  },
  companies: {
    title: "Company directory", endpoint: "/companies", envelope: "companies", permission: "companies.view",
    paginated: true, search: true, searchPath: "/companies", searchTitleKey: "name", detailPath: "/companies",
    fields: [{ key: "name", label: "Company" }, { key: "industry", label: "Industry" }, { key: "country", label: "Country" }, { key: "verification_status", label: "Verification", format: "status" }, { key: "representative_name", label: "Representative" }, { key: "created_at", label: "Registered", format: "date" }],
    filters: [{ key: "verificationStatus", label: "Verification", options: ["UNVERIFIED", "PENDING_REVIEW", "VERIFIED", "REJECTED"] }],
  },
  verification: {
    title: "Company verification", endpoint: "/verification", envelope: "queue", permission: "companies.view",
    paginated: true, search: true, searchPath: "/verification", searchTitleKey: "company.name", detailPath: "/verification",
    fields: [{ key: "company.name", label: "Company" }, { key: "status", label: "Decision", format: "status" }, { key: "reviewer_id", label: "Reviewer ID" }, { key: "created_at", label: "Submitted", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["OPEN", "PENDING_REVIEW", "MORE_INFO_REQUIRED", "APPROVED", "REJECTED"], defaultValue: "ALL", allValue: "ALL", allLabel: "All decisions" }],
  },
  listings: {
    title: "Jobs & internships", endpoint: "/listings", envelope: "listings", permission: "listings.view",
    paginated: true, search: true, searchPath: "/listings", searchTitleKey: "title", detailPath: "/listings",
    fields: [{ key: "title", label: "Listing" }, { key: "company.name", label: "Company" }, { key: "external_company_name", label: "External company" }, { key: "source_type", label: "Source" }, { key: "opportunity_type", label: "Type" }, { key: "work_arrangement", label: "Arrangement" }, { key: "status", label: "Publication", format: "status" }, { key: "moderation_status", label: "Moderation", format: "status" }, { key: "created_at", label: "Created", format: "date" }],
    filters: [{ key: "moderationStatus", label: "Moderation", options: ["Pending", "Approved", "Rejected", "Flagged"] }],
    note: "The list API does not provide application totals, expiry dates or report counts. Publication status and moderation status are separate backend fields.",
  },
  listingsModeration: {
title: "Listing moderation queue", endpoint: "/listings", envelope: "listings", permission: "listings.moderate",
paginated: true, search: true, searchPath: "/listings", searchTitleKey: "title", detailPath: "/listings",
fields: [{ key: "title", label: "Listing" }, { key: "company.name", label: "Company" }, { key: "moderation_status", label: "Moderation", format: "status" }, { key: "status", label: "Publication", format: "status" }, { key: "created_at", label: "Created", format: "date" }],
filters: [{ key: "moderationStatus", label: "Moderation", options: ["Pending", "Approved", "Rejected", "Flagged"], defaultValue: "Pending" }],
note: "Moderation queue: listings awaiting a decision first. Publication status and moderation status are separate backend fields.",
},
portfolio: {
title: "Portfolio & evidence", endpoint: "/talent-oversight/portfolio", envelope: "portfolios", permission: "users.manage",
paginated: true, search: true, searchPath: "/talent-oversight/portfolio", searchTitleKey: "full_name",
fields: [{ key: "full_name", label: "Talent" }, { key: "headline", label: "Headline" }, { key: "portfolio_count", label: "Portfolios" }, { key: "section_count", label: "Sections" }, { key: "evidence_count", label: "Evidence items" }, { key: "profile_completeness", label: "Completeness" }, { key: "created_at", label: "Registered", format: "date" }],
note: "Read-only oversight of real portfolios and evidence. Contact details are masked without users.pii.",
},
readiness: {
title: "Readiness & learning", endpoint: "/talent-oversight/readiness", envelope: "readiness", permission: "users.view",
paginated: true, search: true, searchPath: "/talent-oversight/readiness", searchTitleKey: "full_name",
fields: [{ key: "full_name", label: "Talent" }, { key: "readiness_score", label: "Readiness score" }, { key: "profile_completeness", label: "Completeness" }, { key: "onboarding_status", label: "Onboarding", format: "status" }, { key: "created_at", label: "Registered", format: "date" }],
note: "Read-only readiness scores as recorded on talent profiles. Missing scores are shown as not supplied, never estimated.",
},
applications: {
    title: "Applications", endpoint: "/applications", envelope: "applications", permission: "recruitment.view",
    paginated: true, search: true, searchPath: "/applications", searchTitleKey: "talent.name",
    fields: [{ key: "talent.name", label: "Candidate", href: (r) => typeof r.talent_id === "string" ? `/users/${encodeURIComponent(r.talent_id)}` : undefined }, { key: "opportunity.title", label: "Opportunity", href: (r) => typeof r.opportunity_id === "string" ? `/listings/${encodeURIComponent(r.opportunity_id)}` : undefined }, { key: "current_stage", label: "Stage", format: "status" }, { key: "ai_match_score", label: "Recorded match score" }, { key: "applied_at", label: "Applied", format: "date" }],
    filters: [{ key: "stage", label: "Stage", options: ["New", "Shortlisted", "Interview", "Offer", "Hired", "Rejected"] }],
    note: "Read-only oversight. Application stage changes and employer outreach are not implemented in the admin API.",
  },
  placements: {
    title: "Recorded hires & placements", endpoint: "/placements", envelope: "placements", permission: "recruitment.view", alternativePermission: "placements.manage",
    paginated: true, search: true, searchPath: "/placements", searchTitleKey: "talent.name",
    fields: [{ key: "talent.name", label: "Candidate" }, { key: "opportunity.title", label: "Opportunity" }, { key: "opportunity.external_company_name", label: "External company" }, { key: "current_stage", label: "Stage", format: "status" }, { key: "hired_at", label: "Hired at", format: "date" }],
    note: "These are applications whose recorded stage is Hired. Engagement completion, employment conversion, supervisor allocation and payment status are not supplied by this endpoint.",
  },
  workspaces: {
    title: "SquadCot workspaces", endpoint: "/workspaces", envelope: "workspaces", permission: "workspaces.view",
    paginated: true, search: true, searchPath: "/workspaces", searchTitleKey: "name", detailPath: "/workspaces",
    fields: [{ key: "name", label: "Workspace" }, { key: "company_name", label: "Company" }, { key: "plan_tier", label: "Plan" }, { key: "seats_used", label: "Seats used" }, { key: "seat_quota", label: "Seat quota" }, { key: "status", label: "Status", format: "status" }, { key: "last_synced_at", label: "Last synced", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["Active", "Suspended", "Over_Quota", "Provisioning_Error"] }],
    note: "Member lists, projects, reports, onboarding and individual access issues are not exposed by the admin API.",
  },
  feedback: {
    title: "Bug reports & feature ideas", endpoint: "/feedback", envelope: "feedback", permission: "support.view",
    paginated: true, search: true, searchPath: "/feedback", searchTitleKey: "title", detailPath: "/feedback",
    fields: [{ key: "reference", label: "Reference" }, { key: "title", label: "Title" }, { key: "type", label: "Type" }, { key: "portal", label: "Portal" }, { key: "severity", label: "Severity" }, { key: "status", label: "Status", format: "status" }, { key: "submitter.name", label: "Submitted by" }, { key: "created_at", label: "Submitted", format: "date" }],
    filters: [{ key: "type", label: "Type", options: ["bug", "feature"] }, { key: "status", label: "Status", options: ["New", "Triaged", "Planned", "Resolved", "Declined"] }, { key: "portal", label: "Portal", options: ["talent", "employer"] }],
    note: "Submitted by talent and employers from the account menu. Search matches the reference, title and description. Severity applies to bug reports only.",
  },
  mentors: {
    title: "Mentor directory", endpoint: "/mentors", envelope: "mentors", permission: "mentors.manage", paginated: true, search: true, searchPath: "/mentors", searchTitleKey: "name",
    fields: [{ key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "status", label: "Account status", format: "status" }, { key: "createdAt", label: "Registered", format: "date" }],
    note: "Bookings, actual availability, ratings, assigned mentees and payouts are unavailable. The endpoint's baseline assignment counts are deliberately not displayed.",
  },
  supervisors: {
    title: "Supervisor directory", endpoint: "/supervisors", envelope: "supervisors", permission: "supervisors.manage", paginated: true, search: true, searchPath: "/supervisors", searchTitleKey: "name",
    fields: [{ key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "status", label: "Account status", format: "status" }, { key: "createdAt", label: "Registered", format: "date" }],
    note: "Allocation requests, actual student counts, invitations and supervisor actions are unavailable. The endpoint's baseline student counts are deliberately not displayed.",
  },
  plans: {
    title: "Subscription plans", endpoint: "/plans", envelope: "plans", permission: "plans.manage", alternativePermission: "finance.view",
    fields: [{ key: "name", label: "Plan" }, { key: "code", label: "Billing code" }, { key: "audience", label: "Audience" }, { key: "price_monthly", label: "Monthly price (major units)", format: "money" }, { key: "currency", label: "Currency" }, { key: "is_active", label: "Active" }, { key: "updated_at", label: "Last changed", format: "date" }],
    filters: [{ key: "audience", label: "Audience", options: ["talent", "employer"] }],
    note: "Live billing catalogue, including inactive tiers. Editing requires plans.manage and finance.manage, and an audited reason; finance.view alone is read-only. Null means not configured, never unlimited. Subscriber totals are not supplied. Billing seeds missing tiers without overwriting configured values.",
  },
  aiCreditPrices: {
    title: "AI task credit charges", endpoint: "/plans/ai-credit-prices", envelope: "prices", permission: "plans.manage", alternativePermission: "finance.view",
    fields: [{ key: "label", label: "Task" }, { key: "audience", label: "Audience" }, { key: "credits", label: "Credits per request" }, { key: "updated_at", label: "Last changed", format: "date" }],
    note: "Enter approved charges for each AI task. Unconfigured does not mean free. These stored prices are not yet connected to AI credit accounting or enforcement.",
  },
  coupons: {
    title: "Discount coupons", endpoint: "/plans/coupons", envelope: "coupons", permission: "plans.manage", alternativePermission: "finance.view",
    fields: [{ key: "code", label: "Code" }, { key: "name", label: "Name" }, { key: "audience", label: "Valid for" }, { key: "discount_type", label: "Discount type" }, { key: "discount_value", label: "Discount" }, { key: "starts_at", label: "Starts", format: "date" }, { key: "ends_at", label: "Ends", format: "date" }, { key: "redeemed_count", label: "Redeemed" }, { key: "status", label: "Status", format: "status" }, { key: "updated_at", label: "Last changed", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["active", "scheduled", "expired", "exhausted", "disabled"] }, { key: "audience", label: "Valid for", options: ["talent", "employer", "all"] }],
    note: "Coupons are priced server-side at checkout. Reserved counts come from open checkouts; a reserved use becomes redeemed only when payment settles.",
  },
  aiCreditPacks: {
    title: "AI credit top-up packs", endpoint: "/plans/ai-credit-packs", envelope: "packs", permission: "plans.manage", alternativePermission: "finance.view",
    fields: [{ key: "code", label: "Code" }, { key: "name", label: "Pack" }, { key: "audience", label: "Audience" }, { key: "credits", label: "Credits" }, { key: "price", label: "Price (major units)", format: "money" }, { key: "currency", label: "Currency" }, { key: "validity_days", label: "Validity (days)" }, { key: "is_active", label: "Active" }, { key: "updated_at", label: "Last changed", format: "date" }],
    note: "Configure packs here; top-up purchases are not available yet. No packs or values are created automatically.",
  },
  subscriptions: {
title: "Subscriptions", endpoint: "/subscriptions", envelope: "subscriptions", permission: "finance.view",
paginated: true, search: true, searchPath: "/subscriptions", searchTitleKey: "owner.name", detailPath: "/subscriptions",
fields: [{ key: "owner.name", label: "Subscriber" }, { key: "plan_code", label: "Plan" }, { key: "audience", label: "Audience" }, { key: "status", label: "Status", format: "status" }, { key: "cancel_at_period_end", label: "Cancels at period end" }, { key: "current_period_start", label: "Period start", format: "date" }, { key: "current_period_end", label: "Period end", format: "date" }, { key: "created_at", label: "Created", format: "date" }],
filters: [{ key: "status", label: "Status", options: ["pending", "active", "failed", "cancelled", "expired"] }, { key: "audience", label: "Audience", options: ["talent", "employer"] }],
note: "Live billing subscriptions. Scheduling cancellation keeps access until the paid period ends. Payment retries and entitlement resync are billing-service flows and are not available here.",
},
transactions: {
    title: "Transaction ledger", endpoint: "/finance/transactions", envelope: "transactions", permission: "finance.view", paginated: true, search: true, searchPath: "/transactions", searchTitleKey: "id",
    fields: [{ key: "id", label: "Transaction" }, { key: "payer", label: "Payer" }, { key: "payee", label: "Payee" }, { key: "category", label: "Category" }, { key: "gross", label: "Gross", format: "money" }, { key: "fee", label: "Fee", format: "money" }, { key: "net", label: "Net", format: "money" }, { key: "currency", label: "Currency" }, { key: "provider", label: "Provider" }, { key: "providerRef", label: "Provider reference" }, { key: "status", label: "Status", format: "status" }, { key: "createdAt", label: "Created", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["Successful", "Failed", "Pending", "Refunded", "Disputed", "Reversed"] }],
    note: "Refunds, receipt generation, payouts, escrow and wallet actions have no admin endpoints and are unavailable.",
  },
  reconciliation: {
    title: "Payment reconciliation", endpoint: "/finance/reconciliation", envelope: "reconciliations", permission: "finance.view", paginated: true,
    fields: [{ key: "id", label: "Record" }, { key: "transactionId", label: "Transaction" }, { key: "provider", label: "Provider" }, { key: "discrepancyType", label: "Discrepancy" }, { key: "ledgerAmount", label: "Ledger amount", format: "money" }, { key: "gatewayAmount", label: "Gateway amount", format: "money" }, { key: "variance", label: "Variance", format: "money" }, { key: "currency", label: "Currency" }, { key: "status", label: "Resolution", format: "status" }, { key: "detectedAt", label: "Detected", format: "date" }],
    filters: [{ key: "status", label: "Status", options: ["Unresolved", "Settled", "Written_Off", "Escalated"] }],
  },
  audit: {
    title: "Audit logs", endpoint: "/audit-logs", envelope: "logs", permission: "audit.view", paginated: true, search: true, searchPath: "/audit-logs", searchTitleKey: "action",
    fields: [{ key: "createdAt", label: "When", format: "date" }, { key: "actorName", label: "Who" }, { key: "actorRole", label: "Role" }, { key: "action", label: "Action" }, { key: "entityType", label: "Entity type" }, { key: "entityId", label: "Entity ID" }, { key: "outcome", label: "Outcome", format: "status" }, { key: "ipAddress", label: "IP address" }, { key: "reason", label: "Reason" }],
    filters: [
      { key: "outcome", label: "Outcome", options: ["Success", "Failed"] },
      { key: "entityType", label: "Entity", options: ["admin_session", "admin_user", "user", "company", "company_verification", "listing", "workspace", "reconciliation", "feature_flag", "Feedback", "Incident", "system"] },
    ],
    note: "Every administrative change, sign-in, sign-out and denied attempt is recorded with the actor, their role, the client IP address and browser. Open a record to see exactly what changed. Search also matches IP addresses.",
  },
  admins: {
    title: "Admin users & roles", endpoint: "/settings/admins", envelope: "admins", permission: "system.manage",
    fields: [{ key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "roleId", label: "Role" }, { key: "mfaEnabled", label: "MFA enabled" }, { key: "status", label: "Status", format: "status" }, { key: "lastActiveAt", label: "Last active", format: "date" }],
    note: "Role changes take effect on the administrator's next request and are recorded in the audit log. Super administrator and developer roles are protected; assign these roles through invitations. You cannot change your own role. Revoking all sessions is not implemented.",
  },
  features: {
    title: "Feature availability", endpoint: "/settings/features", envelope: "flags", permission: "system.manage",
    fields: [{ key: "name", label: "Feature" }, { key: "key", label: "Key" }, { key: "area", label: "Area" }, { key: "state", label: "State", format: "status" }, { key: "isLocked", label: "Locked" }, { key: "note", label: "Note" }],
  },
} satisfies Record<string, ResourceDefinition>;

export async function fetchCollection(
  resource: ResourceDefinition,
  params: QueryParams = {},
  signal?: AbortSignal,
): Promise<CollectionResult> {
  const response = await apiClient.get<unknown>(resource.endpoint, { params, signal });
  if (!isRecord(response) || response.success !== true) invalidResponse(resource.endpoint);
  const records = response[resource.envelope];
  if (!Array.isArray(records) || !records.every((record) => isRecord(record) && recordId(record))) {
    invalidResponse(resource.endpoint);
  }
  if (!resource.paginated) return { records };
  const pagination = response.pagination;
  if (!isRecord(pagination) || !Number.isInteger(pagination.page) || !Number.isInteger(pagination.total) ||
      !Number.isInteger(pagination.totalPages) || Number(pagination.page) < 1 ||
      Number(pagination.total) < 0 || Number(pagination.totalPages) < 1) invalidResponse(resource.endpoint);
  return { records, pagination: { page: Number(pagination.page), total: Number(pagination.total), totalPages: Number(pagination.totalPages) } };
}

export async function fetchDetail(endpoint: string, envelope: string): Promise<AdminRecord> {
  const response = await apiClient.get<unknown>(endpoint);
  if (!isRecord(response) || response.success !== true || !isRecord(response[envelope]) ||
      !recordId(response[envelope])) invalidResponse(endpoint);
  return response[envelope];
}

/** Companies/workspaces have no detail endpoint. Read the actual paginated directory, never a fixture. */
export async function findDirectoryRecord(resource: ResourceDefinition, id: string): Promise<AdminRecord> {
  if (!id) throw new Error("A record ID is required.");
  let page = 1;
  while (true) {
    const result = await fetchCollection(resource, { page, limit: 100 });
    const record = result.records.find((entry) => recordId(entry) === id);
    if (record) return record;
    if (!result.pagination || page >= result.pagination.totalPages) break;
    page++;
  }
  throw new Error(`The requested ${resource.title.toLowerCase()} record was not found.`);
}

export async function mutateAdmin(endpoint: string, payload: AdminRecord, method: "post" | "patch" = "post"): Promise<AdminRecord> {
  const response = await apiClient[method]<unknown>(endpoint, payload);
  if (!isRecord(response) || response.success !== true) invalidResponse(endpoint);
  return response;
}

export interface RoleMatrixEntry {
  id: AdminRoleId;
  label: string;
  description: string;
  permissions: Permission[];
  adminCount: number;
}

/** Role definitions as enforced by the backend, so the matrix never drifts from real access. */
export async function fetchRoleMatrix(): Promise<RoleMatrixEntry[]> {
  const response = await apiClient.get<unknown>("/settings/roles");
  if (!isRecord(response) || response.success !== true || !Array.isArray(response.roles)) invalidResponse("/settings/roles");
  const roles: unknown[] = response.roles;
  if (!roles.every((role) => isRecord(role) && typeof role.id === "string" && typeof role.label === "string" &&
      typeof role.description === "string" && Array.isArray(role.permissions) && Number.isInteger(role.adminCount))) {
    invalidResponse("/settings/roles");
  }
  return roles as RoleMatrixEntry[];
}

export async function fetchHealth(): Promise<AdminRecord> {
  const response = await apiClient.get<unknown>("/health");
  if (!isRecord(response) || typeof response.status !== "string" ||
      typeof response.service !== "string" || typeof response.timestamp !== "string" ||
      !isRecord(response.dependencies)) invalidResponse("/health");
  return response;
}

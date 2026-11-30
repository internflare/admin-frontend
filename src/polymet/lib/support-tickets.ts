import { z } from "zod";
import { apiClient } from "@/polymet/lib/api-client";
import { invalidResponse, mutateAdmin } from "@/polymet/lib/admin-service";

export const TICKET_STATUSES = ["Open", "In progress", "Awaiting information", "Escalated", "Resolved", "Closed"] as const;
export const TICKET_CATEGORIES = ["Billing", "Account", "internflareJobs", "SquadCot", "Other"] as const;
export const TICKET_PRIORITIES = ["Low", "Medium", "High", "Critical"] as const;
const ticketSchema = z.object({
  _id: z.string().min(1), reference: z.string().min(1), subject: z.string().min(1),
  category: z.enum(TICKET_CATEGORIES), priority: z.enum(TICKET_PRIORITIES), status: z.enum(TICKET_STATUSES),
  requester: z.object({ user_id: z.string().min(1), name: z.string(), email: z.string() }),
  assignee_id: z.string().nullish(), team_id: z.string().nullish(), version: z.number().int().nonnegative(),
  created_at: z.string().datetime(), updated_at: z.string().datetime(),
  messages: z.array(z.object({ author_id: z.string(), author_name: z.string(), kind: z.enum(["user", "agent", "internal"]), body: z.string(), at: z.string().datetime() })),
  history: z.array(z.object({ action: z.string(), actor_id: z.string(), at: z.string().datetime(), reason: z.string(), assignee_id: z.string().optional(), team_id: z.string().optional() })),
});
export type SupportTicket = z.infer<typeof ticketSchema>;
const pageSchema = z.object({
  success: z.literal(true), tickets: z.array(ticketSchema),
  pagination: z.object({ page: z.number().int().positive(), total: z.number().int().nonnegative(), totalPages: z.number().int().positive() }),
});
const choiceSchema = z.object({ id: z.string().min(1), label: z.string() });
const targetsSchema = z.object({ success: z.literal(true), teams: z.array(choiceSchema), admins: z.array(choiceSchema.extend({ team_id: z.string() })) });
const endpoint = "/support/tickets";
export type TicketAction =
  | { action: "assign" | "escalate"; assignee_id?: string; team_id?: string }
  | { action: "message"; body: string; internal: boolean }
  | { action: "status"; status: typeof TICKET_STATUSES[number]; priority: typeof TICKET_PRIORITIES[number] };
export async function fetchTickets(params: Record<string, string | number | undefined>, signal?: AbortSignal) {
  const parsed = pageSchema.safeParse(await apiClient.get<unknown>(endpoint, { params, signal }));
  if (!parsed.success) invalidResponse(endpoint);
  return parsed.data;
}
export async function fetchTicketTargets(signal: AbortSignal, search?: string) {
  const parsed = targetsSchema.safeParse(await apiClient.get<unknown>(`${endpoint}/lookup/targets`, { signal, params: { search } }));
  if (!parsed.success) invalidResponse(endpoint);
  return parsed.data;
}
export async function findTicketUsers(search: string) {
  const parsed = z.object({ success: z.literal(true), users: z.array(choiceSchema) }).safeParse(
    await apiClient.get<unknown>(`${endpoint}/lookup/users`, { params: { search } }),
  );
  if (!parsed.success) invalidResponse(endpoint);
  return parsed.data.users;
}
function readTicket(response: unknown) {
  const parsed = z.object({ success: z.literal(true), ticket: ticketSchema }).safeParse(response);
  if (!parsed.success) invalidResponse(endpoint);
  return parsed.data.ticket;
}
export async function fetchTicket(id: string, signal?: AbortSignal) {
  return readTicket(await apiClient.get<unknown>(`${endpoint}/${encodeURIComponent(id)}`, { signal }));
}
export async function createTicket(input: {
  user_id: string; subject: string; category: string; priority: string; description: string; reason: string;
}) {
  return readTicket(await mutateAdmin(endpoint, input));
}
export async function updateTicket(ticket: SupportTicket, action: TicketAction, reason: string) {
  return readTicket(await mutateAdmin(`${endpoint}/${encodeURIComponent(ticket._id)}`, { ...action, version: ticket.version, reason }));
}

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(await readFile(new URL("../src/polymet/lib/support-tickets.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ticket = {
  _id: "ticket-1", reference: "TKT-TEST", subject: "Payment investigation", category: "Billing", priority: "High", status: "Escalated", version: 4,
  requester: { user_id: "user-1", name: "Test user", email: "masked@example.test" }, team_id: "super_admin",
  created_at: "2026-11-29T00:00:00.000Z", updated_at: "2026-11-29T01:00:00.000Z", messages: [], history: [],
};
function harness(reply = { success: true, ticket }) {
  const exports = {}, calls = [];
  runInNewContext(compiled, { exports, require: name => {
    if (name === "@/polymet/lib/api-client") return { apiClient: { get: async (...args) => { calls.push(args); return reply; } } };
    if (name === "@/polymet/lib/admin-service") return { invalidResponse: () => { throw new Error("Invalid support response"); },
      mutateAdmin: async (...args) => { calls.push(args); return reply; } };
    return require(name);
  } });
  return { ...exports, calls };
}
test("escalation carries the loaded version and exactly the chosen recipient and reason", async () => {
  const api = harness();
  await api.updateTicket(ticket, { action: "escalate", assignee_id: "super-admin" }, "Needs a technical investigation");
  assert.equal(api.calls[0][0], "/support/tickets/ticket-1");
  assert.equal(api.calls[0][1].version, 4);
  assert.equal(api.calls[0][1].assignee_id, "super-admin");
  assert.equal(api.calls[0][1].team_id, undefined);
  assert.equal(api.calls[0][1].reason, "Needs a technical investigation");
  await api.updateTicket(ticket, { action: "escalate", team_id: "super_admin" }, "Hand over to the super administrator team");
  assert.equal(api.calls[1][1].assignee_id, undefined);
});
test("queue filters and abort signals reach the backend, and malformed versions fail explicitly", async () => {
  const api = harness({ success: true, tickets: [ticket], pagination: { page: 1, total: 1, totalPages: 1 } });
  const signal = new AbortController().signal;
  const result = await api.fetchTickets({ status: "Escalated", assigned: "me", page: 1 }, signal);
  assert.equal(result.tickets[0].team_id, "super_admin");
  assert.equal(api.calls[0][1].signal, signal);
  assert.equal(api.calls[0][1].params.assigned, "me");
  await assert.rejects(harness({ success: true, ticket: { ...ticket, version: undefined } }).updateTicket(ticket, { action: "message", body: "Internal", internal: true }, "Investigation note"), /Invalid support response/);
});

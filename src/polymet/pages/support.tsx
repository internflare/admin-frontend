import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/polymet/components/section-card";
import { AccessDenied, EmptyState, ErrorState, LoadingState } from "@/polymet/components/state-views";
import { useAdminRole } from "@/polymet/components/admin-role-provider";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { useAdminMutation } from "@/polymet/lib/use-admin-mutation";
import {
  fetchTickets, fetchTicketTargets, findTicketUsers, createTicket, updateTicket,
  TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, type SupportTicket, type TicketAction,
} from "@/polymet/lib/support-tickets";

const ALL_STATUSES = "__all__";
function NewTicket({ onCreated }: { onCreated: (ticket: SupportTicket) => void }) {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<{ id: string; label: string }[]>([]);
  const [userId, setUserId] = useState("");
  const [category, setCategory] = useState<typeof TICKET_CATEGORIES[number]>(TICKET_CATEGORIES[0]);
  const [priority, setPriority] = useState<typeof TICKET_PRIORITIES[number]>("Medium");
  const mutation = useAdminMutation("Support ticket could not be created.");
  return <SectionCard title="Create a ticket for a user">
    <form className="max-w-xl space-y-3" onSubmit={event => {
      event.preventDefault();
      if (mutation.submitting) return;
      const form = event.currentTarget;
      const values = new FormData(form);
      void mutation.run(async () => {
        const ticket = await createTicket({ user_id: userId, subject: String(values.get("subject")), category,
          priority, description: String(values.get("description")), reason: String(values.get("reason")) });
        toast.success("Support ticket created");
        form.reset(); setUserId(""); setCategory(TICKET_CATEGORIES[0]); setPriority("Medium"); onCreated(ticket);
      });
    }}>
      <fieldset className="space-y-3" disabled={mutation.submitting}>
        <Label htmlFor="ticket-user-search">Find requester by name or user ID</Label>
        <div className="flex gap-2"><Input id="ticket-user-search" value={search} onChange={event => { setSearch(event.target.value); setUsers([]); setUserId(""); }} />
          <Button type="button" variant="outline" disabled={search.trim().length < 3} onClick={() => void mutation.run(async () => {
            const result = await findTicketUsers(search.trim()); setUsers(result);
            if (!result.length) throw new Error("No matching user was found.");
          })}>Find user</Button></div>
        <Label htmlFor="ticket-requester">Requester</Label>
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger id="ticket-requester" aria-label="Requester" className="w-full"><SelectValue placeholder="Select a user" /></SelectTrigger>
          <SelectContent>
            {users.length === 0
              ? <div className="px-2 py-1.5 text-sm text-muted-foreground">Find a user first</div>
              : users.map(user => <SelectItem key={user.id} value={user.id}>{user.label} ({user.id})</SelectItem>)}
          </SelectContent>
        </Select>
        <Label htmlFor="ticket-subject">Subject</Label><Input id="ticket-subject" name="subject" required minLength={5} maxLength={120} />
        <Label htmlFor="ticket-category">Category</Label>
        <Select value={category} onValueChange={value => setCategory(value as typeof category)}>
          <SelectTrigger id="ticket-category" aria-label="Category" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{TICKET_CATEGORIES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
        <Label htmlFor="ticket-priority">Priority</Label>
        <Select value={priority} onValueChange={value => setPriority(value as typeof priority)}>
          <SelectTrigger id="ticket-priority" aria-label="Priority" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{TICKET_PRIORITIES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
        <Label htmlFor="ticket-description">Issue details (visible to the user)</Label><Textarea id="ticket-description" name="description" required minLength={20} maxLength={5000} />
        <Label htmlFor="ticket-create-reason">Internal audit reason</Label><Textarea id="ticket-create-reason" name="reason" required minLength={3} maxLength={2000} />
        {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error}</p>}
        <Button disabled={mutation.submitting || !userId}>{mutation.submitting ? "Saving..." : "Create ticket"}</Button>
      </fieldset>
    </form>
  </SectionCard>;
}

export function TicketDetail({ ticket, onSaved, canManage }: { ticket: SupportTicket; onSaved: () => void; canManage: boolean }) {
  const [recipientSearch, setRecipientSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const targets = useAdminQuery(useCallback((signal: AbortSignal) => fetchTicketTargets(signal, submittedSearch || undefined), [submittedSearch]), canManage);
  const [action, setAction] = useState<"message" | "assign" | "escalate" | "status">("message");
  const [recipient, setRecipient] = useState("");
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const mutation = useAdminMutation("Ticket change was not confirmed.");
  const recipientLabel = ticket.assignee_id ?
    targets.data?.admins.find(admin => admin.id === ticket.assignee_id)?.label ?? ticket.assignee_id :
    targets.data?.teams.find(team => team.id === ticket.team_id)?.label ?? ticket.team_id ?? "Unassigned";
  return <SectionCard title={`${ticket.reference}: ${ticket.subject}`} description={`${ticket.requester.name} · ${ticket.requester.email}`}>
    <div className="space-y-4 break-words">
      <p className="text-sm">{ticket.category} · {ticket.priority} · {ticket.status} · Recipient: {recipientLabel}</p>
      <p className="text-xs text-muted-foreground">Updated {new Date(ticket.updated_at).toLocaleString()}</p>
      <div className="space-y-3">{ticket.messages.map((message, index) => <article key={index} className="rounded-md border p-3 text-sm">
        <p className="font-medium">{message.author_name} · {message.kind === "internal" ? "Internal note (not visible to user)" : message.kind === "agent" ? "Support reply" : "User message"}</p>
        <small>{new Date(message.at).toLocaleString()}</small><p className="mt-2 whitespace-pre-wrap">{message.body}</p>
      </article>)}</div>
      <details><summary className="cursor-pointer text-sm font-medium">Routing & change history ({ticket.history.length})</summary>
        {ticket.history.map((entry, index) => <p key={index} className="mt-2 whitespace-pre-wrap text-sm">
          {entry.action} · {new Date(entry.at).toLocaleString()} · {entry.actor_id}{entry.assignee_id ? ` → ${entry.assignee_id}` : entry.team_id ? ` → ${entry.team_id}` : ""}: {entry.reason}
        </p>)}
      </details>
      {canManage ? <form className="max-w-xl space-y-3" onSubmit={event => {
        event.preventDefault();
        if (mutation.submitting) return;
        const values = new FormData(event.currentTarget);
        let change: TicketAction;
        if (action === "message") change = { action, body: String(values.get("body")), internal };
        else if (action === "status") change = { action, status, priority };
        else {
          const [kind, ...id] = recipient.split(":");
          change = { action, ...(kind === "admin" ? { assignee_id: id.join(":") } : { team_id: id.join(":") }) };
        }
        void mutation.run(async () => {
          await updateTicket(ticket, change, String(values.get("reason")));
          toast.success(action === "escalate" ? "Ticket escalated" : "Ticket updated"); onSaved();
        });
      }}>
        <fieldset className="space-y-3" disabled={mutation.submitting}>
          <Label htmlFor="ticket-action">Action</Label>
          <Select value={action} onValueChange={value => setAction(value as typeof action)}>
            <SelectTrigger id="ticket-action" aria-label="Action" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="message">Reply / internal note</SelectItem>
              <SelectItem value="assign">Assign</SelectItem>
              <SelectItem value="escalate">Escalate to another team / administrator</SelectItem>
              <SelectItem value="status">Update status / reopen</SelectItem>
            </SelectContent>
          </Select>
          {(action === "assign" || action === "escalate") && <>
            <Label htmlFor="recipient-search">Find administrator by name</Label>
            <div className="flex gap-2"><Input id="recipient-search" value={recipientSearch} maxLength={100} onChange={event => setRecipientSearch(event.target.value)} />
              <Button type="button" variant="outline" disabled={recipientSearch.trim().length > 0 && recipientSearch.trim().length < 3}
                onClick={() => { setSubmittedSearch(recipientSearch.trim()); setRecipient(""); }}>Find</Button></div>
            {targets.loading ? <LoadingState label="Loading recipients" /> : targets.error ? <ErrorState description={targets.error} onRetry={targets.retry} /> : <>
              <Label htmlFor="ticket-recipient">Recipient</Label>
              <Select value={recipient} onValueChange={setRecipient}>
                <SelectTrigger id="ticket-recipient" aria-label="Recipient" className="w-full"><SelectValue placeholder="Choose one recipient" /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Team queues</SelectLabel>
                    {targets.data?.teams.map(team => <SelectItem key={team.id} value={`team:${team.id}`}>{team.label}</SelectItem>)}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Individual administrators</SelectLabel>
                    {targets.data?.admins.map(admin => <SelectItem key={admin.id} value={`admin:${admin.id}`}>{admin.label} ({admin.team_id})</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </>}
            <p className="text-xs text-muted-foreground">Routing replaces the previous recipient. Only active administrators with ticket read/manage permissions are eligible.</p>
          </>}
          {action === "message" && <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={internal} onChange={event => setInternal(event.target.checked)} />Internal note (not visible to user)</label>
            <Label htmlFor="ticket-body">{internal ? "Internal note" : "Reply to user"}</Label><Textarea id="ticket-body" name="body" required maxLength={5000} />
          </>}
          {action === "status" && <>
            <Label htmlFor="ticket-status">Status</Label>
            <Select value={status} onValueChange={value => setStatus(value as typeof status)}>
              <SelectTrigger id="ticket-status" aria-label="Ticket status" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{TICKET_STATUSES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
            <Label htmlFor="ticket-detail-priority">Priority</Label>
            <Select value={priority} onValueChange={value => setPriority(value as typeof priority)}>
              <SelectTrigger id="ticket-detail-priority" aria-label="Ticket priority" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{TICKET_PRIORITIES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
          </>}
          <Label htmlFor="ticket-change-reason">{action === "escalate" ? "Escalation reason and handover details (internal)" : "Internal audit reason"}</Label>
          <Textarea id="ticket-change-reason" name="reason" required minLength={3} maxLength={2000} />
          {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error}</p>}
          <Button disabled={mutation.submitting || ((action === "assign" || action === "escalate") && (targets.loading || !!targets.error || !recipient))}>
            {mutation.submitting ? "Saving..." : action === "escalate" ? "Escalate ticket" : "Save change"}
          </Button>
        </fieldset>
      </form> : <p className="text-sm text-muted-foreground">Ticket changes require support.manage. Ask a super administrator to review your permissions.</p>}
    </div>
  </SectionCard>;
}
export default function SupportPage({ initialView = "all" }: { initialView?: "all" | "escalated" }) {
  const { can, role } = useAdminRole();
  const [status, setStatus] = useState(initialView === "escalated" ? "Escalated" : "");
  const [assigned, setAssigned] = useState(false);
  const [search, setSearch] = useState("");
  const [draftSearch, setDraftSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const query = useAdminQuery(useCallback((signal: AbortSignal) => fetchTickets({
    status: status || undefined, search: search || undefined, assigned: assigned ? "me" : undefined, page, limit: 20,
  }, signal), [status, search, assigned, page]), can("support.view"));
  if (!can("support.view")) return <AccessDenied roleLabel={role?.label ?? "Unknown"} permissionLabel="View support tickets" />;
  const ticket = query.data?.tickets.find(ticket => ticket._id === selected);
  return <div className="min-w-0 space-y-6 p-4 md:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-semibold">{initialView === "escalated" ? "Reports & escalations" : "Support tickets"}</h1>
        <p className="text-sm text-muted-foreground">Route user issues to the appropriate team or administrator, with a shared conversation and internal handover history.</p></div>
      <div className="flex flex-wrap gap-2"><Link className="text-sm underline" to={initialView === "escalated" ? "/support" : "/support/escalations"}>{initialView === "escalated" ? "All tickets" : "Escalations"}</Link>
        <Button variant="outline" onClick={query.retry}>Refresh</Button>{can("support.manage") && <Button onClick={() => setCreating(value => !value)}>Create ticket</Button>}</div>
    </header>
    {creating && can("support.manage") && <NewTicket onCreated={created => { setSelected(created._id); setCreating(false); setStatus(""); setSearch(""); setPage(1); query.retry(); }} />}
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setSearch(draftSearch.trim()); setPage(1); }}>
      <div><Label htmlFor="support-search">Search subject / reference</Label><Input id="support-search" value={draftSearch} minLength={3} maxLength={100} onChange={event => setDraftSearch(event.target.value)} /></div>
      <Button variant="outline">Search</Button>
      <div className="space-y-1"><Label htmlFor="support-status-filter">Status</Label>
        <Select value={status || ALL_STATUSES} onValueChange={value => { setStatus(value === ALL_STATUSES ? "" : value); setPage(1); }}>
          <SelectTrigger id="support-status-filter" aria-label="Filter by status" className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_STATUSES}>All statuses</SelectItem>
            {TICKET_STATUSES.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={assigned} onChange={event => { setAssigned(event.target.checked); setPage(1); }} />Assigned to me / my team</label>
    </form>
    {query.loading ? <LoadingState label="Loading support tickets" /> : query.error ? <ErrorState description={query.error} onRetry={query.retry} /> : query.data && <>
      {!query.data.tickets.length ? <EmptyState title="No matching support tickets" /> : <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)]">
        <div className="space-y-2">{query.data.tickets.map(ticket => <button key={ticket._id} onClick={() => setSelected(ticket._id)} aria-pressed={selected === ticket._id}
          className={`w-full rounded-lg border p-3 text-left text-sm ${selected === ticket._id ? "border-primary bg-muted" : "bg-background"}`}>
          <span className="block break-words font-medium">{ticket.subject}</span><span className="block">{ticket.reference} · {ticket.status}</span>
          <span className="block text-muted-foreground">{ticket.category} · {ticket.priority}</span>
        </button>)}</div>
        {ticket ? <TicketDetail key={`${ticket._id}:${ticket.version}`} ticket={ticket} onSaved={query.retry} canManage={can("support.manage")} /> : <EmptyState title="Select a ticket to review" />}
      </div>}
      <div className="flex items-center gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
        <span className="text-sm">Page {query.data.pagination.page} of {query.data.pagination.totalPages} · {query.data.pagination.total} tickets</span>
        <Button variant="outline" disabled={page >= query.data.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</Button></div>
    </>}
  </div>;
}

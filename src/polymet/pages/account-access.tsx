import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/polymet/components/page-header";
import { SectionCard } from "@/polymet/components/section-card";
import { DataTable } from "@/polymet/components/data-table";
import { FieldValue } from "@/polymet/components/resource-page";
import { PermissionGuard } from "@/polymet/components/permission-controls";
import { ErrorState } from "@/polymet/components/state-views";
import { apiClient } from "@/polymet/lib/api-client";
import { invalidResponse, isRecord, recordId, type AdminRecord, type QueryParams } from "@/polymet/lib/admin-service";
import { useAdminQuery } from "@/polymet/lib/use-admin-query";
import { useAdminSearch } from "@/polymet/lib/use-admin-search";
import { StatusBadge } from "@/polymet/components/status-badge";

interface InvitationPage {
  invitations: AdminRecord[];
  pagination: { page: number; total: number; totalPages: number };
}

async function fetchInvitations(params: QueryParams, signal: AbortSignal): Promise<InvitationPage> {
  const response = await apiClient.get<unknown>("/access/invitations", { params, signal });
  if (!isRecord(response) || response.success !== true || !Array.isArray(response.invitations)) {
    invalidResponse("/access/invitations");
  }
  const invitations = response.invitations.filter(isRecord);
  if (!invitations.every((record) => recordId(record))) invalidResponse("/access/invitations");
  const pagination = isRecord(response.pagination) ? response.pagination : undefined;
  if (
    !pagination ||
    !Number.isInteger(pagination.page) ||
    !Number.isInteger(pagination.total) ||
    !Number.isInteger(pagination.totalPages)
  ) {
    invalidResponse("/access/invitations");
  }
  return {
    invitations,
    pagination: { page: Number(pagination.page), total: Number(pagination.total), totalPages: Number(pagination.totalPages) },
  };
}

const COLUMNS = [
  { key: "email", header: "Invited user" },
  { key: "channel", header: "Channel" },
  { key: "role", header: "Role" },
  { key: "status", header: "Status" },
  { key: "invitedBy", header: "Invited by" },
  { key: "companyName", header: "Company" },
  { key: "invitedAt", header: "Invited" },
] as const;

function InvitedUserCell({ record }: { record: AdminRecord }) {
  const email = typeof record.email === "string" ? record.email : "";
  const name = typeof record.name === "string" && record.name ? record.name : null;
  if (record.channel === "company" && typeof record.companyId === "string" && record.companyId) {
    return (
      <span className="block min-w-0">
        {name && <span className="block truncate font-medium">{name}</span>}
        <Link className="block truncate hover:underline" to={`/companies/${encodeURIComponent(record.companyId)}`}>
          {email || "Not supplied"}
        </Link>
      </span>
    );
  }
  return (
    <span className="block min-w-0">
      {name && <span className="block truncate font-medium">{name}</span>}
      <span className="block truncate text-muted-foreground">{email || "Not supplied"}</span>
    </span>
  );
}

function InvitedByCell({ record }: { record: AdminRecord }) {
  const label = typeof record.invitedBy === "string" ? record.invitedBy : "Not supplied";
  const detail = typeof record.inviterEmail === "string" && record.inviterEmail ? record.inviterEmail : null;
  return (
    <span className="block min-w-0">
      <span className="block truncate">{label}</span>
      {detail && <span className="block truncate font-mono text-[11px] text-muted-foreground">{detail}</span>}
    </span>
  );
}

export default function AccountAccessPage() {
  return (
    <PermissionGuard permission="users.manage">
      <InvitationsContent />
    </PermissionGuard>
  );
}

function InvitationsContent() {
  const [page, setPage] = useState(1);
  const [channel, setChannel] = useState("all");
  const [inviteStatus, setInviteStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const search = useAdminSearch("", true);

  const paramsKey = JSON.stringify({ page, channel, inviteStatus, search: search.state.phase === "ready" ? search.state.query : undefined });
  const fetcher = useCallback(
    (signal: AbortSignal) => {
      const params: QueryParams = { page, limit: 20 };
      if (channel !== "all") params.channel = channel;
      if (inviteStatus !== "all") params.inviteStatus = inviteStatus;
      if (search.state.phase === "ready" && search.state.query) params.search = search.state.query;
      return fetchInvitations(params, signal);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paramsKey],
  );
  const result = useAdminQuery(fetcher, search.state.phase !== "pending");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invitations & access"
        description="Every platform invitation and who sent it. Administrators invited by another admin, and company members invited by an employer so they can manage the company profile together. Only real stored records are shown; email addresses are masked without the PII permission."
        actions={
          <button
            type="button"
            className="rounded-md border bg-background px-3 py-1.5 text-sm"
            onClick={() => result.retry()}
            disabled={result.loading}
          >
            Refresh
          </button>
        }
      />
      <SectionCard title="Filters">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block space-y-1 text-sm">
            Search invitations
            <input
              aria-label="Search invitations"
              className="block w-full rounded-md border bg-background p-2 text-sm"
              placeholder="Name, email, inviter or company (3–100 characters)…"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
                search.update(event.target.value);
              }}
            />
          </label>
          <div className="block space-y-1 text-sm">
            <span>Channel</span>
            <Select value={channel} onValueChange={(value) => { setChannel(value); setPage(1); }}>
              <SelectTrigger aria-label="Channel" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels</SelectItem>
                <SelectItem value="admin">Admin invitations</SelectItem>
                <SelectItem value="company">Company invitations</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="block space-y-1 text-sm">
            <span>Status</span>
            <Select value={inviteStatus} onValueChange={(value) => { setInviteStatus(value); setPage(1); }}>
              <SelectTrigger aria-label="Invitation status" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Pending + accepted</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Accepted">Accepted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {search.state.phase === "too-short" && <p className="text-xs text-muted-foreground" role="status">Enter at least 3 characters. Short searches are not sent.</p>}
        {search.state.phase === "too-long" && <p className="text-xs text-destructive" role="alert">Search must be 100 characters or fewer.</p>}
      </SectionCard>
      {result.error ? (
        <ErrorState description={result.error} onRetry={result.retry} />
      ) : (
        <>
          <DataTable
            data={result.data?.invitations}
            loading={result.loading}
            error={null}
            onRetry={result.retry}
            getRowId={recordId}
            serverPaginated
            dense
            emptyTitle="No invitations recorded"
            emptyDescription="No stored invitation matches these filters."
            columns={COLUMNS.map((col) => ({
              key: col.key,
              header: col.header,
              cell: (record: AdminRecord) => {
                if (col.key === "email") return <InvitedUserCell record={record} />;
                if (col.key === "invitedBy") return <InvitedByCell record={record} />;
                if (col.key === "status") {
                  const value = typeof record.status === "string" ? record.status : "Unknown";
                  return <StatusBadge status={value} />;
                }
                if (col.key === "channel") {
                  return <span>{record.channel === "admin" ? "Admin" : record.channel === "company" ? "Company" : "Not supplied"}</span>;
                }
                if (col.key === "companyName") {
                  return typeof record.companyName === "string" && record.companyName ? (
                    <span className="block max-w-52 truncate">{record.companyName}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  );
                }
                if (col.key === "invitedAt") {
                  const value = typeof record.invitedAt === "string" ? record.invitedAt : typeof record.joinedAt === "string" ? record.joinedAt : null;
                  return value && !Number.isNaN(Date.parse(value)) ? <span>{new Date(value).toLocaleString()}</span> : <FieldValue record={record} field={{ key: "invitedAt", label: "Invited" }} />;
                }
                return <FieldValue record={record} field={{ key: col.key, label: col.header }} />;
              },
            }))}
          />
          {result.data?.pagination && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>
                {result.data.pagination.total.toLocaleString()} matching records · Page {result.data.pagination.page} of {result.data.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button type="button" className="rounded-md border bg-background px-3 py-1.5 text-sm disabled:opacity-50" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                  Previous
                </button>
                <button
                  type="button"
                  className="rounded-md border bg-background px-3 py-1.5 text-sm disabled:opacity-50"
                  disabled={!result.data || page >= result.data.pagination.totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Gift, X } from "lucide-react";
import {
  approveRewardClaim,
  getOwnerRewardSummary,
  getOwnerRewardUsers,
  rejectRewardClaim,
  type OwnerRewardSummary,
  type OwnerRewardUser,
} from "../../../lib/app-api";
import { useConfirm } from "../../ui/ConfirmDialog";
import { DataTable } from "../../ui/DataTable";
import { ReasonDialog, RowAction } from "../../ui/Dialog";
import { FILTER_CONTROL, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const PAGE_SIZE = 25;
const NO_FILTERS = { search: "", status: "" };
const STATUS: Record<string, { label: string; tone: string }> = {
  pending_approval: { label: "Waiting for approval", tone: "text-amber-300" },
  approved: { label: "Approved", tone: "text-emerald-300" },
  rejected: { label: "Rejected", tone: "text-red-300" },
};

function day(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

/** User rewards: one row per customer, with Approve / Reject while a request is waiting. */
export function RewardConsole({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [summary, setSummary] = useState<OwnerRewardSummary | null>(null);
  const [data, setData] = useState<{ rows: OwnerRewardUser[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState(false);
  const [rejecting, setRejecting] = useState<OwnerRewardUser | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextSummary, users] = await Promise.all([
        getOwnerRewardSummary(credential),
        getOwnerRewardUsers(credential, { ...query, pageSize: PAGE_SIZE }),
      ]);
      setSummary(nextSummary);
      setData(users);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the rewards.");
    }
  }, [credential, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async (user: OwnerRewardUser) => {
    if (!user.claim) return;
    const ok = await confirm({
      title: "Approve this reward?",
      message: `${user.claim.points} points will be added for ${user.name || user.mobileMasked}. This can't be undone.`,
      confirmLabel: "Approve",
      danger: false,
    });
    if (!ok) return;
    setActing(true);
    setActionError("");
    try {
      await approveRewardClaim(credential, user.claim.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not approve this reward.");
    } finally {
      await load();
      setActing(false);
    }
  };

  const loading = !data && !error;
  return (
    <>
      <ListLayout
        title="User rewards"
        summary={data ? `${data.total} ${data.total === 1 ? "user" : "users"}` : "Loading…"}
        cards={
          <>
            <StatCard label="Waiting for approval" value={summary?.pending} icon={Clock} loading={loading} error={error} />
            <StatCard label="Approved" value={summary?.approved} icon={Check} tone="text-emerald-400" loading={loading} error={error} />
            <StatCard label="Rejected" value={summary?.rejected} icon={X} tone="text-red-400" loading={loading} error={error} />
            <StatCard label="Points given" value={summary?.pointsIssued} icon={Gift} loading={loading} error={error} />
          </>
        }
        onApply={() => setQuery({ ...draft, page: 1 })}
        onReset={() => {
          setDraft(NO_FILTERS);
          setQuery({ ...NO_FILTERS, page: 1 });
        }}
        filters={
          <>
            <input
              value={draft.search}
              onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
              placeholder="Search name or last digits"
              aria-label="Search name or last digits"
              className={`${FILTER_CONTROL} sm:w-52`}
            />
            <FilterSelect
              label="Status"
              value={draft.status}
              onChange={(status) => setDraft((value) => ({ ...value, status }))}
              options={[
                { value: "", label: "All statuses" },
                ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label })),
              ]}
            />
          </>
        }
      >
        {actionError ? <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">{actionError}</p> : null}
        <DataTable<OwnerRewardUser>
          rows={data?.rows ?? []}
          rowKey={(user) => user.customerId}
          loading={loading}
          error={error}
          empty={query.search || query.status ? "No user matches these filters." : "No reward request yet."}
          pagination={{
            page: query.page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            onPageChange: (page) => setQuery((value) => ({ ...value, page })),
          }}
          columns={[
            { key: "name", header: "Name", cell: (user) => <span className="text-[12.5px] font-semibold text-white">{user.name || "No name"}</span> },
            { key: "mobile", header: "Mobile", cell: (user) => <span className="whitespace-nowrap text-[12px]">{user.mobileMasked}</span> },
            { key: "visits", header: "Visits", cell: (user) => user.visits },
            { key: "rewards", header: "Rewards received", cell: (user) => user.rewards },
            { key: "points", header: "Points", cell: (user) => user.points },
            { key: "last", header: "Last visit", cell: (user) => <span className="whitespace-nowrap text-[12px] text-silver-400">{day(user.lastVisit)}</span> },
            {
              key: "status",
              header: "Status",
              cell: (user) => (
                <span className={`text-[12px] font-semibold ${STATUS[user.status]?.tone ?? ""}`}>
                  {STATUS[user.status]?.label ?? user.status}
                  {user.pending > 1 ? ` (${user.pending})` : ""}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              cell: (user) =>
                user.claim ? (
                  <div className="flex flex-wrap gap-1.5">
                    <RowAction label="Approve" subject={user.name || user.mobileMasked} tone="good" disabled={acting} onClick={() => void approve(user)} />
                    <RowAction label="Reject" subject={user.name || user.mobileMasked} tone="danger" disabled={acting} onClick={() => setRejecting(user)} />
                  </div>
                ) : (
                  <span className="text-silver-600">—</span>
                ),
            },
          ]}
        />
      </ListLayout>
      {rejecting?.claim ? (
        <ReasonDialog
          title={`Reject the reward of ${rejecting.name || rejecting.mobileMasked}?`}
          submitLabel="Reject"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await rejectRewardClaim(credential, rejecting.claim!.id, reason);
            await load();
          }}
        />
      ) : null}
    </>
  );
}

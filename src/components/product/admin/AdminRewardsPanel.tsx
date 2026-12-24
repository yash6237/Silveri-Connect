import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Gift, Store } from "lucide-react";
import {
  approveRewardClaim,
  listAdminRewards,
  openClientConsole,
  rejectRewardClaim,
  type AdminRewardRow,
  type AdminRewards,
  type Restaurant,
} from "../../../lib/app-api";
import { BusinessMultiSelect } from "../../ui/BusinessMultiSelect";
import { useConfirm } from "../../ui/ConfirmDialog";
import { DataTable } from "../../ui/DataTable";
import { ReasonDialog, RowAction } from "../../ui/Dialog";
import { FilterDates, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const PAGE_SIZE = 25;
const NO_FILTERS = { businessIds: [] as string[], status: "", from: "", to: "" };

export const REWARD_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
};

export function AdminRewardsPanel({
  token,
  restaurants,
  onManage,
}: {
  token: string;
  restaurants: Restaurant[];
  /** Super admin only: opens that client's console. Also turns on Approve and Reject. */
  onManage?: (businessId: string) => void;
}) {
  const clients = restaurants.filter((rest) => (rest.modules as { rewards?: boolean })?.rewards);
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [data, setData] = useState<AdminRewards | null>(null);
  const [error, setError] = useState("");

  const { confirm } = useConfirm();
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState("");
  const [rejecting, setRejecting] = useState<AdminRewardRow | null>(null);
  const reload = useCallback(
    async () => setData(await listAdminRewards(token, { ...query, pageSize: PAGE_SIZE })),
    [token, query]
  );

  const approve = async (row: AdminRewardRow) => {
    const ok = await confirm({
      title: "Approve this reward?",
      message: `${row.points} points from ${row.businessName} will be added for ${row.name || row.mobileMasked}. This can't be undone.`,
      confirmLabel: "Approve",
      danger: false,
    });
    if (!ok) return;
    setActing(true);
    setActionError("");
    try {
      const client = await openClientConsole(token, row.businessId);
      await approveRewardClaim(client.token, row.id);
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not approve this reward.");
    } finally {
      setActing(false);
    }
  };

  useEffect(() => {
    let current = true;
    setData(null);
    setError("");
    listAdminRewards(token, { ...query, pageSize: PAGE_SIZE })
      .then((next) => current && setData(next))
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not load rewards."));
    return () => {
      current = false;
    };
  }, [token, query]);

  const loading = !data && !error;
  return (
    <div className="mt-5">
      <ListLayout
        title="Digital Rewards"
        summary={data ? `${data.total} ${data.total === 1 ? "reward" : "rewards"}` : "Loading…"}
        cards={
          <>
            <StatCard label="Businesses" value={data?.summary.businesses} icon={Store} loading={loading} error={error} />
            <StatCard label="Pending" value={data?.summary.pending} icon={Clock} loading={loading} error={error} />
            <StatCard label="Approved" value={data?.summary.approved} icon={Check} tone="text-emerald-400" loading={loading} error={error} />
            <StatCard label="Points issued" value={data?.summary.points} icon={Gift} loading={loading} error={error} />
          </>
        }
        actions={
          onManage && clients.length ? (
            <FilterSelect
              label="Manage a business"
              value=""
              onChange={(id) => id && onManage(id)}
              options={[
                { value: "", label: "Manage a business…" },
                ...clients.map((rest) => ({ value: rest.id, label: rest.name })),
              ]}
            />
          ) : null
        }
        onApply={() => setQuery({ ...draft, page: 1 })}
        onReset={() => {
          setDraft(NO_FILTERS);
          setQuery({ ...NO_FILTERS, page: 1 });
        }}
        filters={
          <>
            <BusinessMultiSelect
              businesses={clients}
              value={draft.businessIds}
              onChange={(businessIds) => setDraft((value) => ({ ...value, businessIds }))}
            />
            <FilterSelect
              label="Status"
              value={draft.status}
              onChange={(status) => setDraft((value) => ({ ...value, status }))}
              options={[
                { value: "", label: "All statuses" },
                ...Object.entries(REWARD_STATUS_LABEL).map(([value, label]) => ({ value, label })),
              ]}
            />
            <FilterDates
              from={draft.from}
              to={draft.to}
              onChange={(range) => setDraft((value) => ({ ...value, ...range }))}
            />
          </>
        }
      >
        {actionError ? (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">{actionError}</p>
        ) : null}
        <DataTable<AdminRewardRow>
          rows={data?.rows ?? []}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          empty="No rewards match these filters."
          columns={[
            { key: "business", header: "Business", cell: (row) => <span className="text-[12px] font-medium text-white">{row.businessName}</span> },
            {
              key: "user",
              header: "User",
              cell: (row) => (
                <div className="text-[12px]">
                  <p className="text-silver-200">{row.name || "No name"}</p>
                  <p className="text-[10.5px] text-silver-500">{row.mobileMasked}</p>
                </div>
              ),
            },
            { key: "points", header: "Reward / points", cell: (row) => <span className="text-[12px]">{row.points} points</span> },
            { key: "status", header: "Status", cell: (row) => <span className="text-[12px]">{REWARD_STATUS_LABEL[row.status] || row.status}</span> },
            { key: "date", header: "Date", cell: (row) => <span className="whitespace-nowrap text-[11px] text-silver-400">{new Date(row.createdAt).toLocaleString()}</span> },
            ...(onManage
              ? [
                  {
                    key: "manage",
                    header: "Actions",
                    cell: (row: AdminRewardRow) => (
                      <div className="flex flex-wrap items-center gap-1.5">
                      {row.status === "pending_approval" ? (
                        <>
                          <RowAction label="Approve" subject={row.name || row.mobileMasked} tone="good" disabled={acting} onClick={() => void approve(row)} />
                          <RowAction label="Reject" subject={row.name || row.mobileMasked} tone="danger" disabled={acting} onClick={() => setRejecting(row)} />
                        </>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onManage(row.businessId)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 text-[10.5px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
                      >
                        Manage
                      </button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
          pagination={{
            page: query.page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            onPageChange: (page) => setQuery((value) => ({ ...value, page })),
          }}
        />
      </ListLayout>
      {rejecting ? (
        <ReasonDialog
          title={`Reject the reward of ${rejecting.name || rejecting.mobileMasked}?`}
          submitLabel="Reject"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            const client = await openClientConsole(token, rejecting.businessId);
            await rejectRewardClaim(client.token, rejecting.id, reason);
            await reload();
          }}
        />
      ) : null}
    </div>
  );
}

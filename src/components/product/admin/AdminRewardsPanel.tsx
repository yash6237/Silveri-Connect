import { useEffect, useState } from "react";
import { Check, Clock, Gift, Store } from "lucide-react";
import { listAdminRewards, type AdminRewardRow, type AdminRewards, type Restaurant } from "../../../lib/app-api";
import { BusinessMultiSelect } from "../../ui/BusinessMultiSelect";
import { DataTable } from "../../ui/DataTable";
import { FilterDates, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const PAGE_SIZE = 25;
const NO_FILTERS = { businessIds: [] as string[], status: "", from: "", to: "" };

export const REWARD_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
};

export function AdminRewardsPanel({ token, restaurants }: { token: string; restaurants: Restaurant[] }) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [data, setData] = useState<AdminRewards | null>(null);
  const [error, setError] = useState("");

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
        onApply={() => setQuery({ ...draft, page: 1 })}
        onReset={() => {
          setDraft(NO_FILTERS);
          setQuery({ ...NO_FILTERS, page: 1 });
        }}
        filters={
          <>
            <BusinessMultiSelect
              businesses={restaurants.filter((rest) => (rest.modules as { rewards?: boolean })?.rewards)}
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
          ]}
          pagination={{
            page: query.page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            onPageChange: (page) => setQuery((value) => ({ ...value, page })),
          }}
        />
      </ListLayout>
    </div>
  );
}

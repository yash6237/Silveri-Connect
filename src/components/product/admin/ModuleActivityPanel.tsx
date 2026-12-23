import { useEffect, useState } from "react";
import {
  queryAdminActivity,
  type AdminActivityModule,
  type AdminActivityRow,
  type Restaurant,
} from "../../../lib/app-api";
import { DataTable, type DataColumn } from "../../ui/DataTable";
import { FilterDates, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { ACTIVITY_ROLE_OPTIONS, ActivityChanges, activityRoleLabel } from "../ActivityChanges";

const PAGE_SIZE = 25;
const NO_FILTERS = { businessId: "", role: "", from: "", to: "" };

const TITLE: Record<AdminActivityModule, string> = {
  review: "QR Review activity",
  menu: "Digital Menu activity",
  queue: "Waiting Queue activity",
  reward: "Digital Rewards activity",
  plan: "Plan activity",
};

const COLUMNS: DataColumn<AdminActivityRow>[] = [
  {
    key: "when",
    header: "When",
    cell: (row) => (
      <span className="whitespace-nowrap text-[11px] text-silver-400">{formatWhen(row.createdAt)}</span>
    ),
  },
  {
    key: "business",
    header: "Business",
    cell: (row) => <span className="text-[12px] text-white">{row.businessName || "—"}</span>,
  },
  {
    key: "who",
    header: "Who",
    cell: (row) => (
      <div className="max-w-[11rem]">
        <p className="text-[12px] text-silver-200">{activityRoleLabel(row.actorRole)}</p>
        {row.actorId.includes("@") ? (
          <p className="truncate text-[10.5px] text-silver-500" title={row.actorId}>{row.actorId}</p>
        ) : null}
        {row.meta?.approvedBy ? <p className="text-[10.5px] text-emerald-400">Approved</p> : null}
      </div>
    ),
  },
  {
    key: "action",
    header: "Action",
    cell: (row) => <span className="text-[12px] font-medium text-white">{actionText(row)}</span>,
  },
  {
    key: "changes",
    header: "Before → After",
    className: "min-w-[14rem]",
    cell: (row) => <ActivityChanges changes={row.changes} />,
  },
];

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function actionText(row: AdminActivityRow): string {
  return row.message || row.type.replace(/_/g, " ");
}

/**
 * Activity log child tab. The server filters by module, business, person and
 * date before paging, so a quiet module keeps its full history.
 */
export function ModuleActivityPanel({
  token,
  module,
  restaurants,
}: {
  token: string;
  module: AdminActivityModule;
  restaurants: Restaurant[];
}) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [rows, setRows] = useState<AdminActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    queryAdminActivity(token, { ...query, module, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!current) return;
        setRows(data.activity);
        setTotal(data.total);
      })
      .catch((err) => {
        if (current) setError(err instanceof Error ? err.message : "Could not load activity.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [token, module, query]);

  return (
    <div className="mt-5">
      <ListLayout
        title={TITLE[module]}
        summary={loading ? "Loading…" : `${total} ${total === 1 ? "entry" : "entries"}`}
        onApply={() => setQuery({ ...draft, page: 1 })}
        onReset={() => {
          setDraft(NO_FILTERS);
          setQuery({ ...NO_FILTERS, page: 1 });
        }}
        filters={
          <>
            <FilterSelect
              label="Business"
              value={draft.businessId}
              onChange={(businessId) => setDraft((value) => ({ ...value, businessId }))}
              options={[
                { value: "", label: "All businesses" },
                ...restaurants.map((rest) => ({ value: rest.id, label: rest.name })),
              ]}
            />
            <FilterSelect
              label="Who"
              value={draft.role}
              onChange={(role) => setDraft((value) => ({ ...value, role }))}
              options={ACTIVITY_ROLE_OPTIONS}
            />
            <FilterDates
              from={draft.from}
              to={draft.to}
              onChange={(range) => setDraft((value) => ({ ...value, ...range }))}
            />
          </>
        }
      >
        <DataTable
          rows={rows}
          columns={COLUMNS}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          empty="No activity matches these filters."
          pagination={{
            page: query.page,
            pageSize: PAGE_SIZE,
            total,
            onPageChange: (page) => setQuery((value) => ({ ...value, page })),
          }}
        />
      </ListLayout>
    </div>
  );
}

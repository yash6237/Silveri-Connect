import { useEffect, useMemo, useState } from "react";
import {
  listOwnerActivity,
  listOwnerScans,
  type ActivityChange,
  type AdminActivityModule,
} from "../../../lib/app-api";
import { DataTable } from "../../ui/DataTable";
import { FilterDates, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { ACTIVITY_ROLE_OPTIONS, ActivityChanges, activityRoleLabel } from "../ActivityChanges";

type Kind = Exclude<AdminActivityModule, "plan">;

type Row = {
  id: string;
  when: string;
  text: string;
  role: string;
  changes?: ActivityChange[];
};

const PAGE_SIZE = 25;
const NO_FILTERS = { role: "", from: "", to: "", sort: "newest" as "newest" | "oldest" };

const LOG: Record<Kind, { title: string; scan: string; product: string }> = {
  review: { title: "Custom review activity", scan: "Scanned the review QR", product: "review" },
  menu: { title: "Digital Menu activity", scan: "Opened the menu page", product: "menu" },
  queue: { title: "Waiting Queue activity", scan: "Opened the queue page", product: "queue" },
  reward: { title: "Digital Rewards activity", scan: "Opened the reward page", product: "rewards" },
};

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/**
 * With `kindFilter`: the Activity log of one product, customer scans included.
 * Without it: History, everything the owner and assistants changed themselves.
 */
export function HistoryPanel({ credential, kindFilter }: { credential: string; kindFilter?: Kind }) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const { from, to } = query;

  useEffect(() => {
    let current = true;
    setRows(null);
    setError("");
    Promise.all([
      listOwnerActivity(credential, { from, to, limit: 300, module: kindFilter, side: kindFilter ? undefined : "client" }),
      kindFilter ? listOwnerScans(credential, { from, to, limit: 100, product: LOG[kindFilter].product }) : null,
    ])
      .then(([activity, scans]) => {
        if (!current) return;
        setRows([
          ...activity.activity.map((row) => ({
            id: row.id,
            when: row.createdAt,
            text: row.message || row.type.replace(/_/g, " "),
            role: row.actorRole || "owner",
            changes: row.changes,
          })),
          ...(scans?.scans ?? []).map((scan) => ({
            id: `scan-${scan.id}`,
            when: scan.createdAt || new Date(scan.ts).toISOString(),
            text: LOG[kindFilter!].scan,
            role: "customer",
          })),
        ]);
      })
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not load the activity."));
    return () => {
      current = false;
    };
  }, [credential, kindFilter, from, to]);

  const visible = useMemo(
    () =>
      (rows ?? [])
        .filter((row) => !query.role || row.role === query.role)
        .sort((a, b) => (query.sort === "oldest" ? a.when.localeCompare(b.when) : b.when.localeCompare(a.when))),
    [rows, query]
  );
  const show = (next: typeof NO_FILTERS) => {
    setDraft(next);
    setQuery(next);
    setPage(1);
  };
  const loading = !rows && !error;

  return (
    <ListLayout
      title={kindFilter ? LOG[kindFilter].title : "History"}
      summary={loading ? "Loading…" : `${visible.length} ${visible.length === 1 ? "entry" : "entries"}`}
      onApply={() => show(draft)}
      onReset={() => show(NO_FILTERS)}
      filters={
        <>
          <FilterSelect
            label="Who"
            value={draft.role}
            onChange={(role) => setDraft((value) => ({ ...value, role }))}
            options={kindFilter ? ACTIVITY_ROLE_OPTIONS : ACTIVITY_ROLE_OPTIONS.filter(({ value }) => ["", "owner", "assistant"].includes(value))}
          />
          <FilterSelect
            label="Sort"
            value={draft.sort}
            onChange={(sort) => setDraft((value) => ({ ...value, sort: sort as typeof value.sort }))}
            options={[
              { value: "newest", label: "Newest first" },
              { value: "oldest", label: "Oldest first" },
            ]}
          />
          <FilterDates from={draft.from} to={draft.to} onChange={(range) => setDraft((value) => ({ ...value, ...range }))} />
        </>
      }
    >
      <DataTable<Row>
        rows={visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        empty="No activity for this selection yet."
        pagination={{ page, pageSize: PAGE_SIZE, total: visible.length, onPageChange: setPage }}
        columns={[
          { key: "when", header: "When", cell: (row) => <span className="whitespace-nowrap text-[11.5px] text-silver-400">{formatWhen(row.when)}</span> },
          { key: "who", header: "Who", cell: (row) => <span className="text-[12px]">{activityRoleLabel(row.role)}</span> },
          { key: "action", header: "Action", cell: (row) => <span className="text-[12px] font-medium text-white">{row.text}</span> },
          { key: "changes", header: "Before → After", className: "min-w-[14rem]", cell: (row) => <ActivityChanges changes={row.changes} /> },
        ]}
      />
    </ListLayout>
  );
}

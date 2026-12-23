import { Activity, ScanLine } from "lucide-react";
import { DataTable, type DataColumn } from "../../ui/DataTable";
import { StatCard } from "../../ui/StatCard";
import type { AdminSummary, ScanEvent } from "../../../lib/app-api";

type ActivityRow = Record<string, unknown> & {
  id?: string;
  type?: string;
  actor?: string;
  message?: string;
  summary?: string;
  createdAt?: string;
  ts?: number | string;
  businessName?: string;
};

function text(row: ActivityRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value) return value;
    if (typeof value === "number") return String(value);
  }
  return "";
}

function when(row: ActivityRow): string {
  const raw = text(row, "createdAt", "at", "timestamp") || String(row.ts ?? "");
  if (!raw) return "—";
  const date = new Date(Number.isNaN(Number(raw)) ? raw : Number(raw));
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString();
}

export function ScanSummaryCards({ summary }: { summary: AdminSummary | null }) {
  const byProduct = summary?.scans.byProduct;
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <StatCard label="Review QR scans" value={byProduct?.review ?? 0} icon={ScanLine} loading={!summary} />
      <StatCard label="Menu QR scans" value={byProduct?.menu ?? 0} icon={ScanLine} loading={!summary} />
      <StatCard label="Queue QR scans" value={byProduct?.queue ?? 0} icon={ScanLine} loading={!summary} />
      <StatCard label="Total scans" value={summary?.scans.total ?? 0} icon={ScanLine} loading={!summary} />
    </div>
  );
}

export function ActivityFeed({
  rows,
  loading,
  error,
}: {
  rows: ActivityRow[];
  loading: boolean;
  error: string;
}) {
  const columns: DataColumn<ActivityRow>[] = [
    {
      key: "when",
      header: "When",
      cell: (row) => <span className="whitespace-nowrap text-[11px] text-silver-500">{when(row)}</span>,
    },
    {
      key: "activity",
      header: "Activity",
      cell: (row) => (
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-white">
            {text(row, "message", "summary", "label") || text(row, "type", "action") || "Event"}
          </p>
          <p className="truncate text-[11px] text-silver-500">
            {text(row, "businessName", "business", "actor") || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      cell: (row) => (
        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-silver-300">
          {text(row, "type", "action") || "event"}
        </span>
      ),
    },
  ];

  return (
    <section className="panel p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Activity className="h-4 w-4 text-amber-400" aria-hidden="true" />
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
          Activity feed
        </h2>
        <span className="ml-auto text-[10.5px] text-silver-500">Latest {rows.length} actions</span>
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row, index) => text(row, "id") || `${text(row, "type")}-${index}`}
        loading={loading}
        error={error}
        scroll
        empty="No activity recorded yet."
        csv={{
          filename: "silveri-activity",
          columns: [
            { header: "When", value: (row) => when(row) },
            { header: "Type", value: (row) => text(row, "type", "action") },
            { header: "Activity", value: (row) => text(row, "message", "summary", "label") },
            { header: "Business", value: (row) => text(row, "businessName", "business") },
            { header: "Actor", value: (row) => text(row, "actor") },
          ],
        }}
      />
    </section>
  );
}

export function RecentScans({ rows, names }: { rows: ScanEvent[]; names: Record<string, string> }) {
  const columns: DataColumn<ScanEvent>[] = [
    {
      key: "when",
      header: "When",
      cell: (row) => (
        <span className="whitespace-nowrap text-[11px] text-silver-500">
          {new Date(row.ts).toLocaleString()}
        </span>
      ),
    },
    {
      key: "product",
      header: "Product",
      cell: (row) => <span className="text-[11.5px] capitalize text-white">{row.product}</span>,
    },
    {
      key: "business",
      header: "Business",
      cell: (row) => <span className="text-[11.5px] text-silver-300">{names[row.businessId] || "—"}</span>,
    },
  ];
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
        Latest scans
      </h2>
      <DataTable
        rows={rows.slice(0, 20)}
        columns={columns}
        rowKey={(row) => row.id}
        scroll
        empty="No scans recorded yet."
      />
    </section>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Inbox, Mail, Phone, RefreshCw } from "lucide-react";
import {
  listLeads,
  markLeadsSeen,
  updateLeadStatus,
} from "../../../lib/app-api";
import { downloadCsv } from "../../../lib/csv";
import { DataTable, type DataColumn } from "../../ui/DataTable";
import { FILTER_CONTROL, FilterSelect, LIST_ACTION, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";
import { useConfirm } from "../../ui/ConfirmDialog";
import { useToast } from "../../ui/Toast";

type Lead = {
  id: string;
  name?: string;
  email?: string;
  business?: string;
  phone?: string;
  city?: string;
  products?: string[];
  /** Legacy field; new requests store the requirement in `message`. */
  why?: string;
  message?: string;
  status?: string;
  note?: string;
  createdAt?: string;
};

/** The server stores the requirement as `message`; old records used `why`. */
function needOf(lead: Lead): string {
  return lead.message || lead.why || "";
}

const NO_FILTERS = { search: "", status: "all" };

export function LeadsPanel({ token }: { token: string }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [busyId, setBusyId] = useState("");
  const { confirm } = useConfirm();
  const { success, error: showError } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listLeads(token);
      setLeads(Array.isArray(data.leads) ? data.leads : []);
      // This screen is where leads become "seen" — the sidebar badge clears.
      try {
        await markLeadsSeen(token);
        window.dispatchEvent(new CustomEvent("silveri:seen-change"));
      } catch {
        // Non-fatal: badges refresh on the next poll if this call fails.
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load leads.";
      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  }, [token, showError]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = applied.search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (applied.status !== "all" && (lead.status || "new") !== applied.status) return false;
      if (!term) return true;
      return [lead.name, lead.email, lead.business, lead.city, lead.phone, needOf(lead)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [leads, applied]);

  const countOf = (status: string) => leads.filter((lead) => (lead.status || "new") === status).length;

  async function changeStatus(lead: Lead, nextStatus: string) {
    setBusyId(lead.id);
    try {
      const data = await updateLeadStatus(token, lead.id, { status: nextStatus });
      setLeads((current) =>
        current.map((item) => (item.id === lead.id ? { ...item, ...data.lead } : item))
      );
      success(`Lead marked ${nextStatus}.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : "Could not update lead.");
    } finally {
      setBusyId("");
    }
  }

  async function markContacted(lead: Lead) {
    const ok = await confirm({
      title: "Mark as contacted?",
      message: `${lead.name || "This lead"} will move out of the New list. You can still change the status later.`,
      confirmLabel: "Mark contacted",
      danger: false,
    });
    if (ok) await changeStatus(lead, "contacted");
  }

  const columns: DataColumn<Lead>[] = [
    {
      key: "lead",
      header: "Lead",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-semibold text-white">{row.name || "Unnamed"}</p>
          <p className="truncate text-[11px] text-silver-500">
            {[row.business, row.city].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (row) => (
        <div className="text-[11.5px]">
          <p className="text-silver-200">{row.email || "—"}</p>
          <p className="text-silver-500">{row.phone || ""}</p>
        </div>
      ),
    },
    {
      key: "products",
      header: "Products",
      cell: (row) => (
        <span className="text-[11.5px] text-silver-300">
          {(row.products || []).join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "need",
      header: "Need",
      cell: (row) => (
        <span className="line-clamp-2 text-[11.5px] text-silver-400" title={needOf(row)}>
          {needOf(row) || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
            (row.status || "new") === "new"
              ? "bg-amber-400/15 text-amber-300"
              : "bg-emerald-400/15 text-emerald-300"
          }`}
        >
          {row.status || "new"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Action",
      cell: (row) =>
        busyId === row.id ? (
          <RefreshCw className="h-4 w-4 animate-spin text-amber-400" aria-label="Updating" />
        ) : (row.status || "new") === "new" ? (
          <button
            type="button"
            onClick={() => void markContacted(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 px-2 py-1 text-[10.5px] text-emerald-300 hover:bg-emerald-400/10"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Contacted
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void changeStatus(row, "new")}
            className="rounded-lg border border-white/15 px-2 py-1 text-[10.5px] text-silver-300 hover:bg-white/5"
          >
            Reopen
          </button>
        ),
    },
  ];

  return (
    <div className="mt-5">
      <ListLayout
        title="Leads"
        summary={loading && !leads.length ? "Loading…" : `${filtered.length} of ${leads.length} shown · newest first`}
        cards={
          <>
            <StatCard label="Total leads" value={leads.length} icon={Inbox} loading={loading} error={error} />
            <StatCard label="New leads" value={countOf("new")} icon={Mail} loading={loading} error={error} />
            <StatCard label="Contacted" value={countOf("contacted")} icon={Phone} loading={loading} error={error} />
            <StatCard label="Done" value={countOf("done")} icon={CheckCircle2} tone="text-emerald-400" loading={loading} error={error} />
          </>
        }
        onApply={() => setApplied(draft)}
        onReset={() => {
          setDraft(NO_FILTERS);
          setApplied(NO_FILTERS);
        }}
        filters={
          <>
            <input
              value={draft.search}
              onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
              placeholder="Search name, email, business"
              aria-label="Search name, email, business"
              className={`${FILTER_CONTROL} sm:w-56`}
            />
            <FilterSelect
              label="Status"
              value={draft.status}
              onChange={(value) => setDraft((current) => ({ ...current, status: value }))}
              options={[
                { value: "all", label: "All statuses" },
                { value: "new", label: "New" },
                { value: "contacted", label: "Contacted" },
                { value: "done", label: "Done" },
              ]}
            />
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                downloadCsv("silveri-leads", filtered, [
                  { header: "Name", value: (row) => row.name },
                  { header: "Email", value: (row) => row.email },
                  { header: "Business", value: (row) => row.business },
                  { header: "Phone", value: (row) => row.phone },
                  { header: "City", value: (row) => row.city },
                  { header: "Products", value: (row) => (row.products || []).join("; ") },
                  { header: "Need", value: needOf },
                  { header: "Status", value: (row) => row.status || "new" },
                  { header: "Created", value: (row) => row.createdAt },
                ])
              }
              disabled={filtered.length === 0}
              className={LIST_ACTION}
            >
              Export CSV
            </button>
            <button type="button" onClick={() => void load()} className={LIST_ACTION}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      >
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          empty={leads.length === 0 ? "No leads yet." : "No leads match these filters."}
        />
      </ListLayout>
    </div>
  );
}

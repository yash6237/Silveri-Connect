import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  Archive,
  Check,
  Clock,
  ClipboardCopy,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import {
  approveSignup,
  getSignupMail,
  listSignups,
  markSignupsSeen,
  rejectSignup,
  type MailDraft,
  type SignupRequest,
  type SignupStatus,
} from "../../../lib/app-api";
import { PLAN_DURATIONS } from "../../../lib/plans";
import { downloadCsv } from "../../../lib/csv";
import { useConfirm } from "../../ui/ConfirmDialog";
import { FILTER_CONTROL, FilterDates, FilterSelect, LIST_ACTION, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
];

const NO_FILTERS = { search: "", status: "all", from: "", to: "", pageSize: 10 };

const STATUS_CLASS: Record<SignupStatus, string> = {
  pending: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  approved: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  rejected: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  expired: "border-white/15 bg-white/[0.04] text-silver-400",
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function timeLeft(entry: SignupRequest): string {
  if (entry.status !== "pending" || !entry.expiresAt) return "—";
  const left = entry.expiresAt - Date.now();
  if (left <= 0) return "expired";
  const minutes = Math.max(1, Math.round(left / 60000));
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}h ${rest}m left`;
}

/**
 * Signups → admin approval. Approving creates the business record and the owner
 * login in one go, so the visitor can sign in immediately.
 */
export function SignupsPanel({ token }: { token: string }) {
  const [rows, setRows] = useState<SignupRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [acting, setActing] = useState("");
  const [mailConfigured, setMailConfigured] = useState(true);
  const [mail, setMail] = useState<{ id: string; draft: MailDraft } | null>(null);
  const [copied, setCopied] = useState("");
  const { confirm } = useConfirm();
  const [page, setPage] = useState(1);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setBusy(true);
        setError("");
      }
      try {
        const data = await listSignups(token);
        setRows(data.signups);
        setMailConfigured(data.mailConfigured !== false);
        // Opening this screen counts as reviewing the pending requests.
        try {
          await markSignupsSeen(token);
          window.dispatchEvent(new CustomEvent("silveri:seen-change"));
        } catch {
          // Non-fatal: the sidebar badge refreshes on its next poll.
        }
      } catch (err) {
        if (!silent) setError(err instanceof Error ? err.message : "Could not load signups.");
      } finally {
        if (!silent) setBusy(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Requests can arrive while the console is open. Poll quietly so the admin
  // sees a new signup and its Approve button without reloading the page.
  useEffect(() => {
    const interval = window.setInterval(() => void load(true), 20000);
    return () => window.clearInterval(interval);
  }, [load]);

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: rows.length };
    for (const row of rows) base[row.status] = (base[row.status] || 0) + 1;
    return base;
  }, [rows]);

  const visible = useMemo(() => {
    const { status, from: fromDate, to: toDate } = applied;
    const needle = applied.search.trim().toLowerCase();
    return rows.filter((row) => {
      if (status !== "all" && row.status !== status) return false;
      const t = new Date(row.createdAt || 0).getTime();
      if (fromDate) {
        const start = Date.parse(fromDate + "T00:00:00");
        if (Number.isFinite(start) && t < start) return false;
      }
      if (toDate) {
        const end = Date.parse(toDate + "T23:59:59.999");
        if (Number.isFinite(end) && t > end) return false;
      }
      if (!needle) return true;
      return [row.businessName, row.ownerName, row.email, row.phone, row.city]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, applied]);

  const { pageSize } = applied;
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = visible.slice((safePage - 1) * pageSize, safePage * pageSize);

  const decide = async (row: SignupRequest, action: "approve" | "reject") => {
    if (action === "reject") {
      const ok = await confirm({
        title: "Reject this signup?",
        message: `${row.businessName} (${row.email}) will be marked rejected. They can submit a new request later.`,
        confirmLabel: "Reject signup",
        danger: true,
      });
      if (!ok) return;
    }
    setActing(row.id);
    setError("");
    setNotice("");
    try {
      if (action === "approve") {
        const result = await approveSignup(token, row.id);
        setNotice(
          `${row.businessName} approved. The owner can sign in now with ${row.email}.` +
            (result.restaurantId ? ` Business id: ${result.restaurantId}` : "")
        );
      } else {
        await rejectSignup(token, row.id);
        setNotice(`${row.businessName} rejected.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} this signup.`);
    } finally {
      setActing("");
    }
  };

  const openMail = async (row: SignupRequest) => {
    setActing(row.id);
    setError("");
    try {
      const data = await getSignupMail(token, row.id);
      setMail({ id: row.id, draft: data.mail });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build the mail draft.");
    } finally {
      setActing("");
    }
  };

  const copyMail = async (id: string, draft: MailDraft) => {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
      setCopied(id);
      window.setTimeout(() => setCopied(""), 2500);
    } catch {
      /* clipboard blocked; text stays visible */
    }
  };

  return (
    <div className="mt-5 space-y-4">
      <ListLayout
        title="Signups"
        summary={busy && !rows.length ? "Loading…" : `${visible.length} of ${rows.length} shown`}
        cards={
          <>
            <StatCard label="Signups" value={rows.length} icon={UserPlus} />
            <StatCard label="Pending" value={counts.pending || 0} icon={Clock} />
            <StatCard label="Approved" value={counts.approved || 0} icon={Check} tone="text-emerald-400" />
            <StatCard label="Rejected / expired" value={(counts.rejected || 0) + (counts.expired || 0)} icon={Archive} />
          </>
        }
        onApply={() => {
          setApplied({ ...draft, search: draft.search.trim() });
          setPage(1);
        }}
        onReset={() => {
          setDraft(NO_FILTERS);
          setApplied(NO_FILTERS);
          setPage(1);
        }}
        filters={
          <>
            <input
              value={draft.search}
              onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
              placeholder="Search name, email, city"
              aria-label="Search name, email, city"
              className={`${FILTER_CONTROL} sm:w-56`}
            />
            <FilterSelect
              label="Status"
              value={draft.status}
              onChange={(value) => setDraft((current) => ({ ...current, status: value }))}
              options={STATUS_OPTIONS}
            />
            <FilterSelect
              label="Rows per page"
              value={String(draft.pageSize)}
              onChange={(value) => setDraft((current) => ({ ...current, pageSize: Number(value) }))}
              options={[10, 20, 50].map((size) => ({ value: String(size), label: `${size} / page` }))}
            />
            <FilterDates from={draft.from} to={draft.to} onChange={(range) => setDraft((value) => ({ ...value, ...range }))} />
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                downloadCsv("silveri-signups", visible, [
                  { header: "Business", value: (r) => r.businessName },
                  { header: "Owner", value: (r) => r.ownerName || "" },
                  { header: "Email", value: (r) => r.email },
                  { header: "Phone", value: (r) => r.phone || "" },
                  { header: "City", value: (r) => r.city || "" },
                  { header: "Status", value: (r) => r.status },
                  { header: "Created", value: (r) => r.createdAt },
                ])
              }
              disabled={visible.length === 0}
              className={LIST_ACTION}
            >
              Export CSV
            </button>
            <button type="button" onClick={() => void load()} disabled={busy} className={LIST_ACTION}>
              <RefreshCw className={clsx("h-3.5 w-3.5", busy && "animate-spin")} aria-hidden="true" /> Refresh
            </button>
          </>
        }
        pagination={
          visible.length > 0 ? (
            <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-silver-500">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="rounded border border-white/10 px-2 py-1 disabled:opacity-40">Prev</button>
              <span>Page {safePage} / {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} className="rounded border border-white/10 px-2 py-1 disabled:opacity-40">Next</button>
            </div>
          ) : null
        }
      >
      <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-silver-500">
        New requests refresh automatically every 20 seconds. Approve or Reject stays available for
        24 hours after signup; after that a request expires and the applicant must sign up again.
      </p>

      {!mailConfigured ? (
        <p role="note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
          Email is not set up, so no confirmation email is sent. New owners can sign in after your approval alone.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200">
          {notice}
        </p>
      ) : null}

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-ink-900/40 p-2">
        <table className="w-full min-w-[900px] border-separate border-spacing-y-1 px-1 text-left">
          <thead>
            <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              <th className="px-2 py-1">Business</th>
              <th className="px-2 py-1">Owner</th>
              <th className="px-2 py-1">Contact</th>
              <th className="px-2 py-1">Requested</th>
              <th className="px-2 py-1">Status</th>
              <th className="px-2 py-1 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-2 py-8 text-center text-[12px] text-silver-500">
                  {busy ? "Loading..." : "No signup requests here yet."}
                </td>
              </tr>
            ) : (
              paged.map((row) => (
                <tr key={row.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                  <td className="rounded-l-lg px-2 py-2">
                    <p className="font-semibold text-white">{row.businessName}</p>
                    <p className="text-[10px] text-silver-500">
                      {row.type} · {row.city || "—"}
                    </p>
                    {row.purchase ? (
                      <p className="mt-0.5 text-[10.5px] text-amber-300">
                        {row.purchase.planLabel} · {PLAN_DURATIONS.find((item) => item.key === row.purchase?.duration)?.label} · ₹
                        {row.purchase.price.toLocaleString("en-IN")}
                      </p>
                    ) : row.selectedProduct ? (
                      <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-amber-300">
                        {[row.selectedPlan, row.selectedProduct].filter(Boolean).join(" / ")}
                      </p>
                    ) : null}
                    {row.message ? (
                      <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-silver-600">
                        “{row.message}”
                      </p>
                    ) : null}
                  </td>
                  <td className="px-2 py-2">{row.ownerName || "—"}</td>
                  <td className="px-2 py-2">
                    <p className="text-silver-200">{row.email}</p>
                    <p className="text-[10px] text-silver-500">{row.phone || "—"}</p>
                    {row.emailConfirmedAt ? (
                      <p className="text-[10px] text-emerald-300">Email confirmed</p>
                    ) : row.emailRequired ? (
                      <p className="text-[10px] text-amber-300">Email not confirmed yet</p>
                    ) : row.emailError ? (
                      <p className="text-[10px] text-rose-300">Confirmation email failed</p>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-[10.5px] text-silver-400">
                    <p>{formatWhen(row.createdAt)}</p>
                    <p className={row.status === "pending" ? "text-amber-300" : "text-silver-600"}>
                      {timeLeft(row)}
                    </p>
                  </td>
                  <td className="px-2 py-2">
                    <span
                      className={clsx(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize",
                        STATUS_CLASS[row.status]
                      )}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="rounded-r-lg px-2 py-2">
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => void openMail(row)}
                        disabled={acting === row.id}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:text-white disabled:opacity-50"
                      >
                        <Mail className="h-3 w-3" aria-hidden="true" /> Mail
                      </button>
                      {row.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void decide(row, "approve")}
                            disabled={acting === row.id}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2 text-[10.5px] font-semibold text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-50"
                          >
                            {acting === row.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void decide(row, "reject")}
                            disabled={acting === row.id}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2 text-[10.5px] font-semibold text-rose-200 transition hover:bg-rose-400/20 disabled:opacity-50"
                          >
                            <X className="h-3 w-3" aria-hidden="true" /> Reject
                          </button>
                        </>
                      ) : row.status === "approved" && row.businessId ? (
                        <span className="text-[10px] text-silver-500">{row.businessId}</span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </ListLayout>

      {mail ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Signup mail draft"
          className="fixed inset-0 z-50 grid place-items-center bg-ink-950/80 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-ink-900 p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[14px] font-semibold text-white">Admin mail draft</h3>
                <p className="text-[11px] text-silver-500">
                  Copy it into your mail app, or send automatically once a provider key is added.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMail(null)}
                aria-label="Close"
                className="rounded-lg border border-white/10 p-1.5 text-silver-400 transition hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-[11.5px] font-semibold text-white">{mail.draft.subject}</p>
            <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-ink-950/60 p-3 text-[11px] leading-relaxed text-silver-400">
              {mail.draft.body}
            </pre>
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1 text-[10.5px] text-silver-600">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Draft mode — nothing was sent.
              </p>
              <button
                type="button"
                onClick={() => void copyMail(mail.id, mail.draft)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied === mail.id ? "Copied" : "Copy draft"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

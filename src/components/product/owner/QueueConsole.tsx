import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Ticket,
  Undo2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  getOwnerQueue,
  getOwnerQueueAudit,
  queueAddWalkIn,
  queueEntryAction,
  queueNext,
  queueReset,
  queueSetOpen,
  type OwnerQueue,
  type QueueAction,
  type QueueAuditRow,
  type QueueEntry,
} from "../../../lib/app-api";
import { useConfirm } from "../../ui/ConfirmDialog";
import { StatCard } from "../../ui/StatCard";

function time(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function statusLabel(entry: QueueEntry): string {
  const labels: Record<string, string> = {
    booked: "Waiting",
    waiting: "Waiting",
    notified: "Called",
    serving: "Called",
    visited: "Visited",
    no_show: "Not visited",
    done: "Visited",
    skipped: "Not visited",
    cancelled: "Cancelled",
  };
  return entry.statusLabel || labels[entry.status] || entry.status;
}

export function QueueConsole({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const [data, setData] = useState<OwnerQueue | null>(null);
  const [busy, setBusy] = useState(true);
  const [acting, setActing] = useState("");
  const [error, setError] = useState("");
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");
  const [walkParty, setWalkParty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [audit, setAudit] = useState<QueueAuditRow[]>([]);
  const [auditOpen, setAuditOpen] = useState(false);
  const [reasonPrompt, setReasonPrompt] = useState<{
    entryId: string;
    action: Extract<QueueAction, "no_show" | "cancel">;
    title: string;
  } | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy(true);
      try {
        const state = await getOwnerQueue(credential);
        setData(state);
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load the queue.");
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [credential]
  );

  const loadAudit = useCallback(async () => {
    try {
      const result = await getOwnerQueueAudit(credential);
      setAudit(result.rows);
    } catch {
      setAudit([]);
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(true), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const run = async (key: string, task: () => Promise<unknown>) => {
    setActing(key);
    setError("");
    try {
      await task();
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Queue action failed.");
    } finally {
      setActing("");
    }
  };

  const addWalkIn = async () => {
    if (!walkName.trim()) {
      setError("Enter the guest's name to add a walk-in.");
      return;
    }
    setAdding(true);
    setError("");
    try {
      await queueAddWalkIn(credential, {
        name: walkName.trim(),
        phone: walkPhone.trim(),
        partySize: walkParty,
      });
      setWalkName("");
      setWalkPhone("");
      setWalkParty(1);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the walk-in.");
    } finally {
      setAdding(false);
    }
  };

  if (busy) {
    return (
      <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
        Loading the queue…
      </div>
    );
  }

  if (!data) {
    return (
      <p className="rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-[12px] text-red-300">
        {error || "Queue is unavailable."}
      </p>
    );
  }

  const applyAction = (entryId: string, action: QueueAction, value = "") =>
    run(`${entryId}-${action}`, () => queueEntryAction(credential, entryId, action, value));

  const actionButton = (
    entry: QueueEntry,
    action: QueueAction,
    label: string,
    Icon: typeof Check,
    needsReason = false,
    before?: () => void
  ) => (
    <button
      key={action}
      type="button"
      disabled={Boolean(acting)}
      onClick={() => {
        if (before) {
          before();
          return;
        }
        if (needsReason) {
          setReason("");
          setReasonPrompt({
            entryId: entry.id,
            action: action as Extract<QueueAction, "no_show" | "cancel">,
            title: label,
          });
          return;
        }
        void applyAction(entry.id, action);
      }}
      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300 disabled:opacity-40"
    >
      {acting === `${entry.id}-${action}` ? (
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      ) : (
        <Icon className="h-3 w-3" aria-hidden="true" />
      )}
      {label}
    </button>
  );

  const callEntry = async (entry: QueueEntry) => {
    const current = data.current;
    if (current && current.id !== entry.id) {
      const ok = await confirm({
        title: `Call token ${entry.token}?`,
        message: `Token ${current.token} is at the counter right now. Calling this token sends token ${current.token} back to waiting.`,
        confirmLabel: "Call this token",
        danger: false,
      });
      if (!ok) return;
    }
    await applyAction(entry.id, "recall");
  };

  const confirmReason = () => {
    if (!reasonPrompt || !reason.trim()) {
      setError("Add a reason before continuing.");
      return;
    }
    const { entryId, action } = reasonPrompt;
    setReasonPrompt(null);
    setError("");
    void applyAction(entryId, action, reason.trim());
  };

  const query = search.trim().toLowerCase();
  const matches = (entry: QueueEntry) =>
    !query ||
    [entry.token, entry.name, entry.phone]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(query);
  const waiting = data.waiting.filter(matches);
  const done = data.done.filter(matches);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatCard label="Today's tokens" value={data.stats.total} icon={Ticket} />
        <StatCard label="Waiting" value={data.stats.waiting} icon={Clock} />
        <StatCard label="Visited today" value={data.stats.served} icon={UserCheck} tone="text-emerald-400" />
        <StatCard label="Visitors this month" value={data.monthTotal} icon={CalendarDays} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold",
              data.open
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-200"
            )}
          >
            <span className={clsx("h-1.5 w-1.5 rounded-full", data.open ? "bg-emerald-400" : "bg-amber-400")} />
            {data.open ? "Accepting customers" : "Paused"}
          </span>
          <span className="text-[10.5px] text-silver-500">
            {data.stats.noShow} not visited · {data.stats.cancelled} cancelled
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <label className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find token, name, phone"
              aria-label="Search queue"
              className="min-h-[32px] w-[190px] rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/40 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            disabled={Boolean(acting)}
            onClick={() => void run("open", () => queueSetOpen(credential, !data.open))}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300 disabled:opacity-40"
          >
            {data.open ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
            {data.open ? "Pause" : "Resume"}
          </button>
          <button
            type="button"
            disabled={Boolean(acting)}
            onClick={async () => {
              const ok = await confirm({ title: "Reset today's queue?", message: "Every token will start again from 1. This can't be undone.", confirmLabel: "Reset queue", danger: true });
              if (!ok) return;
              void run("reset", () => queueReset(credential));
            }}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-red-500/40 hover:text-red-300 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset day
          </button>
          <button
            type="button"
            onClick={() => {
              void loadAudit();
              setAuditOpen(true);
            }}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
          >
            Audit trail
          </button>
        </div>
      </div>

      <form
        className="flex flex-col gap-2 rounded-xl border border-white/10 bg-ink-950/40 p-2.5 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          void addWalkIn();
        }}
      >
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
          Add walk-in
        </span>
        <input
          value={walkName}
          onChange={(event) => setWalkName(event.target.value)}
          maxLength={60}
          required
          placeholder="Guest name"
          aria-label="Walk-in guest name"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/70 px-2.5 py-1.5 text-[11.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
        />
        <input
          value={walkPhone}
          onChange={(event) => setWalkPhone(event.target.value)}
          maxLength={18}
          inputMode="tel"
          placeholder="Phone (optional)"
          aria-label="Walk-in phone number (optional)"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/70 px-2.5 py-1.5 text-[11.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
        />
        <select
          value={walkParty}
          onChange={(event) => setWalkParty(Number(event.target.value))}
          aria-label="Walk-in party size"
          className="min-h-[32px] rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[11px] text-white focus:border-amber-500/50 focus:outline-none"
        >
          {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
            <option key={count} value={count}>
              {count} {count === 1 ? "guest" : "guests"}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={adding}
          className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-40"
        >
          {adding ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : null}
          Add token
        </button>
      </form>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1.2fr]">
        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">
            Now serving
          </p>
          <p className="mt-1 font-display text-5xl font-bold text-white">
            {data.current?.token ?? "—"}
          </p>
          <p className="mt-1 truncate text-[12px] text-silver-300">
            {data.current ? data.current.name || data.current.phone : "No one at the counter"}
          </p>
          {data.current ? (
            <p className="mt-0.5 text-[10px] text-silver-500">
              Called at {time(data.current.calledAt)}
            </p>
          ) : null}
          <div className="mt-3 flex justify-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(acting) || Boolean(data.current) || !data.waiting.length}
              onClick={() => void run("next", () => queueNext(credential))}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              {acting === "next" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
              Call next
            </button>
            {data.current ? (
              <button
                type="button"
                disabled={Boolean(acting)}
                onClick={async () => {
                  const ok = await confirm({
                    title: "Mark token visited?",
                    message: `Token ${data.current?.token} will be closed as visited. This is recorded in the audit trail.`,
                    confirmLabel: "Mark visited",
                    danger: false,
                  });
                  if (ok) void applyAction(data.current!.id, "visited");
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 text-[11.5px] font-bold text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-40"
              >
                <Check className="h-4 w-4" aria-hidden="true" /> Visited
              </button>
            ) : null}
            {data.current ? actionButton(data.current, "no_show", "Not visited", X, true) : null}
          </div>
          {data.current?.partySize && data.current.partySize > 1 ? (
            <p className="mt-2 text-[10px] text-silver-500">Party of {data.current.partySize}</p>
          ) : null}
          {data.current && data.waiting.length > 0 ? (
            <p className="mt-2 text-[10px] leading-relaxed text-silver-500">
              Mark this token Visited or Not visited before calling the next one.
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
            <Users className="h-3.5 w-3.5" aria-hidden="true" /> Waiting ({waiting.length}
            {query && waiting.length !== data.waiting.length ? ` of ${data.waiting.length}` : ""})
          </p>
          {waiting.length === 0 ? (
            <p className="mt-2 text-[11.5px] text-silver-500">
              {query ? "No waiting guest matches that search." : "No one is waiting right now."}
            </p>
          ) : (
            <ul className="mt-2 max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
              {waiting.map((entry, index) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-ink-950/40 px-2.5 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-silver-300">
                    <span className="mr-1 inline-block rounded bg-amber-500/15 px-1 text-[9.5px] font-bold text-amber-300">
                      {index + 1}
                    </span>
                    <strong className="text-white">{entry.token}</strong> · {entry.name || "Guest"}
                    {entry.phone ? ` · ${entry.phone}` : ""}
                    {entry.partySize && entry.partySize > 1 ? ` · party of ${entry.partySize}` : ""}
                    {entry.source === "customer-login" ? "" : " · walk-in"}
                  </span>
                  <span className="shrink-0 text-[9.5px] text-silver-500">{time(entry.joinedAt)}</span>
                  {actionButton(entry, "recall", "Call", Undo2, false, () => void callEntry(entry))}
                  {actionButton(entry, "cancel", "Cancel", X, true)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {done.length > 0 ? (
        <section className="rounded-2xl border border-white/[0.08] bg-ink-900/40 p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
            Finished today
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {done.slice(0, 24).map((entry) => (
              <li
                key={entry.id}
                className={clsx(
                  "rounded-md border px-1.5 py-0.5 text-[10px]",
                  entry.status === "visited" || entry.status === "done"
                    ? "border-emerald-400/20 text-emerald-300"
                    : entry.status === "no_show" || entry.status === "cancelled"
                      ? "border-rose-400/20 text-rose-300"
                      : "border-silver-500/20 text-silver-400"
                )}
              >
                {entry.token} · {entry.name || "Guest"} · {statusLabel(entry)}
                {entry.noShowReason ? ` · ${entry.noShowReason}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
          {error}
        </p>
      ) : null}

      {auditOpen ? (
        <section className="rounded-2xl border border-white/10 bg-ink-900/50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              Status audit
            </p>
            <button
              type="button"
              onClick={() => setAuditOpen(false)}
              className="text-[10.5px] font-semibold text-silver-400 transition hover:text-white"
            >
              Close
            </button>
          </div>
          {audit.length === 0 ? (
            <p className="mt-2 text-[11px] text-silver-500">No status changes recorded yet.</p>
          ) : (
            <ul className="mt-2 max-h-[220px] space-y-1 overflow-y-auto pr-0.5">
              {audit.slice(0, 40).map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-ink-950/40 px-2 py-1 text-[10px] text-silver-400"
                >
                  <span className="truncate">
                    Token {row.token} · {row.previousStatus || "new"} → {row.newStatus}
                    {row.reason ? ` · ${row.reason}` : ""}
                  </span>
                  <span className="shrink-0 text-silver-600">
                    {time(row.createdAt)} · {row.actorId}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {reasonPrompt ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reason-title"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-ink-900 p-5 shadow-2xl"
          >
            <h2 id="reason-title" className="font-display text-base font-semibold text-white">
              {reasonPrompt.title}
            </h2>
            <p className="mt-1 text-[11.5px] text-silver-400">
              Add a short reason. It is stored in the audit trail only.
            </p>
            <label className="mt-4 block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Reason
              </span>
              <input
                autoFocus
                value={reason}
                maxLength={160}
                onChange={(event) => setReason(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") confirmReason();
                }}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonPrompt(null)}
                className="rounded-lg border border-white/15 px-3 py-2 text-[12px] text-silver-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReason}
                disabled={!reason.trim()}
                className="rounded-lg bg-red-500 px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <p className="text-[10px] leading-relaxed text-silver-600">
        Customers see their own token and live position. When you call next, the next two people
        get a heads-up through every configured channel (webhook, Telegram, SMS or WhatsApp).
        Mark a token visited only after the guest arrives — every status change is audited. Once
        visited, a token cannot be reopened without an admin correction.
      </p>
    </div>
  );
}

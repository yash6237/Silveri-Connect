import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Check,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Undo2,
  Users,
  X,
} from "lucide-react";
import {
  getOwnerQueue,
  queueAddWalkIn,
  queueEntryAction,
  queueNext,
  queueReset,
  queueSetOpen,
  type OwnerQueue,
  type QueueEntry,
} from "../../../lib/app-api";
import { useConfirm } from "../../ui/ConfirmDialog";

function time(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function QueueConsole({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const [data, setData] = useState<OwnerQueue | null>(null);
  const [busy, setBusy] = useState(true);
  const [acting, setActing] = useState("");
  const [error, setError] = useState("");
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");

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
      await queueAddWalkIn(credential, { name: walkName.trim(), phone: walkPhone.trim() });
      setWalkName("");
      setWalkPhone("");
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

  const actionButton = (
    entry: QueueEntry,
    action: "done" | "skip" | "recall",
    label: string,
    Icon: typeof Check
  ) => (
    <button
      key={action}
      type="button"
      disabled={Boolean(acting)}
      onClick={() => void run(`${entry.id}-${action}`, () => queueEntryAction(credential, entry.id, action))}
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
            {data.stats.waiting} waiting · {data.stats.served} served · {data.stats.total} today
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
        <button
          type="submit"
          disabled={adding}
          className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-40"
        >
          {adding ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : null}
          Add token
        </button>
      </form>

      <p className="mt-3 text-[11px] text-silver-500">Example: Rahul Sharma • 9876543210 • waiting (position 2).</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1.2fr]">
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
              disabled={Boolean(acting) || (!data.waiting.length && !data.current)}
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
            {data.current ? actionButton(data.current, "done", "Done", Check) : null}
            {data.current ? actionButton(data.current, "skip", "Skip", X) : null}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
            <Users className="h-3.5 w-3.5" aria-hidden="true" /> Waiting ({waiting.length}
            {query && waiting.length !== data.waiting.length ? ` of ${data.waiting.length}` : ""})
          </p>
          {waiting.length === 0 ? (
            <p className="mt-2 text-[11.5px] text-silver-500">
              {query ? "No waiting guest matches that search." : "No one is waiting right now. Example: Rahul Sharma • 9876543210."}
            </p>
          ) : (
            <ul className="mt-2 max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
              {waiting.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-ink-950/40 px-2.5 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-silver-300">
                    <strong className="text-white">{entry.token}</strong> · {entry.name || "Guest"}
                    {entry.phone ? ` · ${entry.phone}` : ""}
                  </span>
                  <span className="shrink-0 text-[9.5px] text-silver-500">{time(entry.joinedAt)}</span>
                  {actionButton(entry, "recall", "Call", Undo2)}
                  {actionButton(entry, "skip", "Skip", X)}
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
                  entry.status === "done"
                    ? "border-emerald-400/20 text-emerald-300"
                    : "border-silver-500/20 text-silver-400"
                )}
              >
                {entry.token} · {entry.name || "Guest"} · {entry.status}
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

      <p className="text-[10px] leading-relaxed text-silver-600">
        Customers see their own token and live position. When you call next, the next two people
        get a heads-up through every configured channel (webhook, Telegram, SMS or WhatsApp).
        Mobile verification turns on automatically once an SMS/WhatsApp provider is configured.
      </p>
    </div>
  );
}

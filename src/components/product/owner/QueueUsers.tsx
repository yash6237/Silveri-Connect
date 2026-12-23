import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Clock, Plus, Ticket, UserCheck } from "lucide-react";
import {
  getOwnerQueue,
  getOwnerQueueUsers,
  queueAddWalkIn,
  queueEntryAction,
  type OwnerQueueUsers,
  type QueueAction,
  type QueueEntry,
} from "../../../lib/app-api";
import { useConfirm } from "../../ui/ConfirmDialog";
import { DataTable } from "../../ui/DataTable";
import { DialogField, DialogForm, PRIMARY_ACTION, ReasonDialog, RowAction } from "../../ui/Dialog";
import { FILTER_CONTROL, FilterDates, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const PAGE_SIZE = 25;
const REFRESH_MS = 10_000;
const NO_FILTERS = { search: "", status: "", from: "", to: "" };

export const VISIT_STATUS: Record<string, string> = {
  booked: "Waiting",
  waiting: "Waiting",
  notified: "Called",
  serving: "Called",
  visited: "Visited",
  done: "Visited",
  no_show: "Not visited",
  skipped: "Not visited",
  cancelled: "Cancelled",
};

const WAITING = ["booked", "waiting"];
const CALLED = ["notified", "serving"];
const VISITED = ["visited", "done"];

function when(value?: string | null): string {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Queue users (every token) and Waiting list (guests still in line today) are the same table. */
export function QueueUsers({
  credential,
  waitingOnly = false,
  canAdd = true,
}: {
  credential: string;
  waitingOnly?: boolean;
  canAdd?: boolean;
}) {
  const { confirm } = useConfirm();
  const [draft, setDraft] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [data, setData] = useState<OwnerQueueUsers | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notVisited, setNotVisited] = useState<QueueEntry | null>(null);

  const load = useCallback(async () => {
    try {
      setData(
        await getOwnerQueueUsers(credential, { ...query, view: waitingOnly ? "waiting" : "", pageSize: PAGE_SIZE })
      );
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the queue users.");
    }
  }, [credential, query, waitingOnly]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (entry: QueueEntry, action: QueueAction, reason = "") => {
    setActing(true);
    setActionError("");
    try {
      await queueEntryAction(credential, entry.id, action, reason);
      await load();
    } finally {
      setActing(false);
    }
  };
  const actNow = (entry: QueueEntry, action: QueueAction) =>
    act(entry, action).catch((err) => setActionError(err instanceof Error ? err.message : "Could not update this token."));

  const call = async (entry: QueueEntry) => {
    const current = await getOwnerQueue(credential).then((queue) => queue.current).catch(() => null);
    if (current && current.id !== entry.id) {
      const ok = await confirm({
        title: `Call token ${entry.token}?`,
        message: `Token ${current.token} is called right now. It will go back to waiting.`,
        confirmLabel: "Call this token",
        danger: false,
      });
      if (!ok) return;
    }
    await actNow(entry, "recall");
  };

  const loading = !data && !error;
  const summary = data?.summary;
  return (
    <>
      <ListLayout
        title={waitingOnly ? "Waiting list" : "Queue users"}
        summary={data ? `${data.total} ${data.total === 1 ? "user" : "users"}` : "Loading…"}
        cards={
          <>
            <StatCard label="Today's tokens" value={summary?.today} icon={Ticket} loading={loading} error={error} />
            <StatCard label="Waiting" value={summary?.waiting} icon={Clock} loading={loading} error={error} />
            <StatCard label="Visited today" value={summary?.visited} icon={UserCheck} tone="text-emerald-400" loading={loading} error={error} />
            <StatCard label="Visitors this month" value={summary?.month} icon={CalendarDays} loading={loading} error={error} />
          </>
        }
        actions={
          canAdd ? (
            <button type="button" className={PRIMARY_ACTION} onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add user
            </button>
          ) : null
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
              placeholder="Search name, phone or token"
              aria-label="Search name, phone or token"
              className={`${FILTER_CONTROL} sm:w-52`}
            />
            {waitingOnly ? null : (
              <>
                <FilterSelect
                  label="Visit status"
                  value={draft.status}
                  onChange={(status) => setDraft((value) => ({ ...value, status }))}
                  options={[
                    { value: "", label: "All statuses" },
                    { value: "waiting", label: "Waiting" },
                    { value: "called", label: "Called" },
                    { value: "visited", label: "Visited" },
                    { value: "no_show", label: "Not visited" },
                    { value: "cancelled", label: "Cancelled" },
                  ]}
                />
                <FilterDates from={draft.from} to={draft.to} onChange={(range) => setDraft((value) => ({ ...value, ...range }))} />
              </>
            )}
          </>
        }
      >
        {actionError ? <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">{actionError}</p> : null}
        <DataTable<QueueEntry>
          rows={data?.rows ?? []}
          rowKey={(entry) => entry.id}
          loading={loading}
          error={error}
          empty={waitingOnly ? "No one is waiting right now." : "No queue user matches these filters."}
          pagination={{
            page: query.page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            onPageChange: (page) => setQuery((value) => ({ ...value, page })),
          }}
          columns={[
            { key: "name", header: "Name", cell: (entry) => <span className="text-[12.5px] font-semibold text-white">{entry.name || "Guest"}</span> },
            { key: "phone", header: "Phone", cell: (entry) => <span className="whitespace-nowrap text-[12px]">{entry.phone || "—"}</span> },
            { key: "scanned", header: "Scanned at", cell: (entry) => <Time value={entry.scannedAt} /> },
            { key: "joined", header: "Token generated at", cell: (entry) => <Time value={entry.joinedAt} /> },
            { key: "token", header: "Token no.", cell: (entry) => <span className="font-semibold text-amber-300">{entry.token}</span> },
            { key: "monthly", header: "Monthly no.", cell: (entry) => <span className="text-[12px]">{entry.monthlyNo ?? "—"}</span> },
            {
              key: "status",
              header: "Visit status",
              cell: (entry) => (
                <div className="text-[12px]">
                  <span className={VISITED.includes(entry.status) ? "text-emerald-300" : CALLED.includes(entry.status) ? "text-amber-300" : "text-silver-200"}>
                    {VISIT_STATUS[entry.status] || entry.status}
                  </span>
                  {entry.noShowReason ? <p className="max-w-[10rem] break-words text-[10.5px] text-silver-500">{entry.noShowReason}</p> : null}
                </div>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              cell: (entry) => {
                // Only today's tokens can still change.
                if (entry.day !== data?.today || VISITED.includes(entry.status)) return <span className="text-silver-600">—</span>;
                const inLine = WAITING.includes(entry.status) || CALLED.includes(entry.status);
                const subject = `token ${entry.token}`;
                return (
                  <div className="flex flex-wrap gap-1.5">
                    {CALLED.includes(entry.status) ? null : <RowAction label="Call" subject={subject} disabled={acting} onClick={() => void call(entry)} />}
                    {inLine ? (
                      <>
                        <RowAction label="Visited" subject={subject} tone="good" disabled={acting} onClick={() => void actNow(entry, "visited")} />
                        <RowAction label="Not visited" subject={subject} tone="danger" disabled={acting} onClick={() => setNotVisited(entry)} />
                      </>
                    ) : null}
                  </div>
                );
              },
            },
          ]}
        />
      </ListLayout>
      {notVisited ? (
        <ReasonDialog
          title={`Token ${notVisited.token}: Not visited`}
          submitLabel="Save"
          onClose={() => setNotVisited(null)}
          onSubmit={(reason) => act(notVisited, "no_show", reason)}
        />
      ) : null}
      {adding ? <AddUserDialog credential={credential} onClose={() => setAdding(false)} onAdded={load} /> : null}
    </>
  );
}

function Time({ value }: { value?: string }) {
  return <span className="whitespace-nowrap text-[11.5px] text-silver-400">{when(value)}</span>;
}

function AddUserDialog({ credential, onClose, onAdded }: { credential: string; onClose: () => void; onAdded: () => Promise<void> }) {
  const [form, setForm] = useState({ name: "", phone: "", partySize: 1 });
  return (
    <DialogForm
      title="Add user"
      submitLabel="Add user"
      onClose={onClose}
      onSubmit={async () => {
        await queueAddWalkIn(credential, { ...form, name: form.name.trim(), phone: form.phone.trim() });
        await onAdded();
      }}
    >
      <DialogField label="Name">
        <input required pattern=".*\S.*" maxLength={60} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={FILTER_CONTROL} />
      </DialogField>
      <DialogField label="Phone (optional)">
        <input
          type="tel"
          inputMode="tel"
          maxLength={18}
          pattern="(\D*\d){10,13}\D*"
          title="Enter a mobile number with 10 digits"
          value={form.phone}
          onChange={(event) => setForm({ ...form, phone: event.target.value })}
          className={FILTER_CONTROL}
        />
      </DialogField>
      <DialogField label="Guests">
        <input type="number" min={1} max={10} required value={form.partySize} onChange={(event) => setForm({ ...form, partySize: Number(event.target.value) })} className={FILTER_CONTROL} />
      </DialogField>
    </DialogForm>
  );
}

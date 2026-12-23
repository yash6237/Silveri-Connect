import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { listPlanReminders, type PlanReminders, type PlatformSettings, type Restaurant } from "../../../lib/app-api";
import { DataTable } from "../../ui/DataTable";
import { FILTER_CONTROL } from "../../ui/ListLayout";

const PRESETS = [5, 10, 15];

/** Businesses whose running plan ends within the reminder window. */
export function aboutToExpire(restaurants: Restaurant[], days: number): Restaurant[] {
  return restaurants
    .filter((rest) => {
      const left = rest.subscription?.daysLeft;
      return rest.status !== "disabled" && rest.subscription?.status === "active" && typeof left === "number" && left <= days;
    })
    .sort((a, b) => (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0));
}

export function PlanNotifications({
  token,
  settings,
  restaurants,
  refreshKey,
  onSave,
  onSendMail,
}: {
  token: string;
  settings: PlatformSettings;
  restaurants: Restaurant[];
  refreshKey: unknown;
  onSave: (patch: { reminderDays: number; remindersOn: boolean }) => Promise<void>;
  onSendMail: (business: Restaurant) => void;
}) {
  const [days, setDays] = useState(String(settings.reminderDays));
  const [custom, setCustom] = useState(!PRESETS.includes(settings.reminderDays));
  const [on, setOn] = useState(settings.remindersOn);
  const [data, setData] = useState<PlanReminders | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let current = true;
    listPlanReminders(token)
      .then((next) => current && setData(next))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [token, refreshKey]);

  const save = async () => {
    const value = Math.round(Number(days));
    if (!(value >= 1 && value <= 90)) return setNotice("Choose 1 to 90 days.");
    setSaving(true);
    setNotice("");
    try {
      await onSave({ reminderDays: value, remindersOn: on });
      setNotice("Saved.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const rows = aboutToExpire(restaurants, settings.reminderDays);
  return (
    <div className="mt-5 space-y-4">
      <section className="panel p-5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">Expiry reminder</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] text-silver-400">Send expiry reminder before</span>
            <select
              value={custom ? "custom" : days}
              onChange={(event) => {
                const isCustom = event.target.value === "custom";
                setCustom(isCustom);
                if (!isCustom) setDays(event.target.value);
              }}
              className={`${FILTER_CONTROL} sm:w-40`}
            >
              {PRESETS.map((value) => <option key={value} value={value}>{value} days</option>)}
              <option value="custom">Custom days</option>
            </select>
          </label>
          {custom ? (
            <label className="block">
              <span className="mb-1 block text-[11px] text-silver-400">Days</span>
              <input type="number" min={1} max={90} value={days} onChange={(event) => setDays(event.target.value)} className={`${FILTER_CONTROL} w-24`} />
            </label>
          ) : null}
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Expiry reminder"
            onClick={() => setOn((value) => !value)}
            className={`min-h-[38px] rounded-lg border px-4 text-[12px] font-semibold ${on ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-white/15 text-silver-300"}`}
          >
            {on ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-5 text-[12px] font-bold text-ink-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null} Save
          </button>
          {notice ? <span role="status" className="self-center text-[12px] text-silver-300">{notice}</span> : null}
        </div>
        <p className="mt-2 text-[11px] text-silver-500">
          When it is on, each business gets one email for each end date. A failed email is tried again the next day.
        </p>
        {data && !data.mail.configured ? (
          <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-[11.5px] text-amber-100">
            Email is not set up, so no reminder can be sent yet.
          </p>
        ) : null}
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
          About to expire <span className="font-normal normal-case tracking-normal text-silver-500">· next {settings.reminderDays} days</span>
        </h2>
        <DataTable
          rows={rows}
          rowKey={(row) => row.id}
          empty={`No plan ends in the next ${settings.reminderDays} days.`}
          columns={[
            { key: "business", header: "Business", cell: (row) => <span className="text-[12.5px] font-medium text-white">{row.name}</span> },
            { key: "owner", header: "Owner", cell: (row) => <span className="text-[12px]">{row.ownerName || row.owner?.email || "—"}</span> },
            { key: "plan", header: "Plan", cell: (row) => <span className="text-[12px]">{row.subscription?.planLabel || row.subscription?.plan}</span> },
            { key: "end", header: "End date", cell: (row) => <span className="whitespace-nowrap text-[12px]">{row.subscription?.endDate}</span> },
            { key: "left", header: "Days left", cell: (row) => <span className="text-[12px] font-semibold text-amber-300">{row.subscription?.daysLeft}</span> },
            {
              key: "last",
              header: "Last reminder",
              cell: (row) => {
                const last = data?.reminders[row.id];
                const text = last?.sentAt ? new Date(last.sentAt).toLocaleDateString() : last?.error ? "Failed" : "Not sent";
                return <span className="whitespace-nowrap text-[12px]" title={last?.error || undefined}>{text}</span>;
              },
            },
            {
              key: "send",
              header: "Action",
              cell: (row) => (
                <button type="button" onClick={() => onSendMail(row)} className="min-h-[30px] whitespace-nowrap rounded-lg border border-white/15 px-2.5 text-[10.5px] font-semibold text-silver-200 hover:border-amber-500/40 hover:text-amber-200">
                  Send mail
                </button>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import clsx from "clsx";
import {
  CUSTOMER_TOKEN_KEY,
  getCustomerHistory,
  getCustomerVisits,
  storeLink,
  type CustomerVisit,
} from "../../lib/app-api";
import { storePlace } from "../../lib/store";
import { BusinessLogo } from "./BusinessLogo";
import { ProductShell } from "./ProductShell";

const STATUS: Record<string, { label: string; tone: string }> = {
  booked: { label: "In queue", tone: "border-amber-500/30 bg-amber-500/10 text-amber-200" },
  waiting: { label: "In queue", tone: "border-amber-500/30 bg-amber-500/10 text-amber-200" },
  notified: { label: "Please come to counter", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
  serving: { label: "Your turn", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
  visited: { label: "Visited", tone: "border-white/10 bg-white/[0.03] text-silver-300" },
  done: { label: "Visited", tone: "border-white/10 bg-white/[0.03] text-silver-300" },
  no_show: { label: "No-show", tone: "border-rose-400/25 bg-rose-400/10 text-rose-200" },
  skipped: { label: "Skipped", tone: "border-rose-400/25 bg-rose-400/10 text-rose-200" },
  cancelled: { label: "Cancelled", tone: "border-white/10 bg-white/[0.03] text-silver-400" },
  left: { label: "Left queue", tone: "border-white/10 bg-white/[0.03] text-silver-400" },
};

function when(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function CustomerPage({ id }: { id: string }) {
  const [visits, setVisits] = useState<CustomerVisit[] | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      let token = "";
      try {
        token = localStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
      } catch {
        /* ignore */
      }
      // A verified session returns only this customer's visits. The id-based
      // endpoint remains for older links saved before sign-in existed.
      const data = token ? await getCustomerHistory() : await getCustomerVisits(id);
      setVisits(data.visits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your visits.");
    }
  };

  useEffect(() => {
    setVisits(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loading = visits === null && !error;

  return (
    <ProductShell maxWidth="max-w-md" label="Your visits">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-amber-300">
            <Ticket className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-semibold text-white">Your visits</h1>
            <p className="truncate text-[11.5px] text-silver-500">
              Tokens and queues from this phone
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-silver-400 transition hover:text-amber-300"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[10.5px] leading-relaxed text-silver-500">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
          Saved to your verified mobile number. Only your signed-in session can see this list.
        </p>

        <div className="mt-4 rounded-3xl border border-white/10 bg-ink-900/80 p-4 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[12.5px] text-silver-400">Loading your tokens…</p>
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-2 text-[12.5px] font-semibold text-red-300">Could not load visits</p>
              <p className="mt-1 text-[11.5px] text-silver-500">{error}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-3 inline-flex min-h-[38px] items-center rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition hover:text-amber-300"
              >
                Try again
              </button>
            </div>
          ) : (visits ?? []).length === 0 ? (
            <div className="py-8 text-center">
              <Ticket className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
              <p className="mt-2 text-[12.5px] font-semibold text-white">No tokens yet</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
                Join a queue from any store and your token will show up here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {(visits ?? []).map((visit) => {
                const status = STATUS[visit.status] || STATUS.done;
                const label = visit.statusLabel || status.label;
                return (
                  <li
                    key={`${visit.entryId}-${visit.joinedAt}`}
                    className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <BusinessLogo
                          logo={visit.logo}
                          name={visit.brandName || visit.name}
                          className="mt-0.5 h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-amber-300"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold text-white">
                            {visit.brandName || visit.name}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-silver-500">
                            <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            {visit.name}
                            {storePlace(visit) ? ` · ${storePlace(visit)}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={clsx(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                          status.tone
                        )}
                      >
                        {label}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-baseline gap-1.5">
                        <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                          Token
                        </span>
                        <span className="font-display text-xl font-bold text-white">
                          {visit.token}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-silver-600">
                        <Clock3 className="h-2.5 w-2.5" aria-hidden="true" /> {when(visit.joinedAt)}
                      </span>
                    </div>

                    {visit.partySize && visit.partySize > 1 ? (
                      <p className="mt-1 text-[10px] text-silver-500">Party of {visit.partySize}</p>
                    ) : null}
                    {visit.reason ? (
                      <p className="mt-1 text-[10px] text-silver-500">{visit.reason}</p>
                    ) : null}

                    {["booked", "waiting", "notified", "serving"].includes(visit.status) ? (
                      <a
                        href={storeLink({ slug: visit.slug, storeCode: visit.storeCode }, "queue")}
                        className="mt-2 inline-flex min-h-[32px] items-center rounded-lg border border-amber-500/25 bg-amber-500/[0.08] px-2.5 text-[10.5px] font-semibold text-amber-200"
                      >
                        Open live queue
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-4 text-center">
          <a
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Silveri Connect
          </a>
        </div>
      </div>
    </ProductShell>
  );
}

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  Check,
  Clipboard,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  approveRewardClaim,
  copyText,
  createRewardQr,
  getOwnerRewardAudit,
  getOwnerRewardClaims,
  getOwnerRewardSummary,
  rejectRewardClaim,
  type OwnerRewardClaim,
  type OwnerRewardSummary,
  type RewardAuditRow,
  type RewardQr,
} from "../../../lib/app-api";
import { useConfirm } from "../../ui/ConfirmDialog";

function time(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusTone(status: string): string {
  if (status === "approved") return "text-emerald-300";
  if (status === "rejected") return "text-rose-300";
  return "text-amber-300";
}

function statusLabel(status: string): string {
  return (
    {
      pending_approval: "Awaiting approval",
      approved: "Approved",
      rejected: "Not approved",
    } as Record<string, string>
  )[status] || status;
}

export function RewardConsole({ credential }: { credential: string }) {
  const { confirm } = useConfirm();
  const [summary, setSummary] = useState<OwnerRewardSummary | null>(null);
  const [claims, setClaims] = useState<OwnerRewardClaim[]>([]);
  const [audit, setAudit] = useState<RewardAuditRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [acting, setActing] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [campaign, setCampaign] = useState("");
  const [maxClaims, setMaxClaims] = useState(0);
  const [qr, setQr] = useState<RewardQr | null>(null);
  const [rejecting, setRejecting] = useState<OwnerRewardClaim | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy(true);
      setError("");
      try {
        const [nextSummary, nextClaims, nextAudit] = await Promise.all([
          getOwnerRewardSummary(credential),
          getOwnerRewardClaims(credential, "pending_approval"),
          getOwnerRewardAudit(credential),
        ]);
        setSummary(nextSummary);
        setClaims(nextClaims.claims);
        setAudit(nextAudit.rows.slice(0, 10));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load reward claims.");
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [credential]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, task: () => Promise<unknown>, success: string) => {
    setActing(key);
    setError("");
    setNotice("");
    try {
      await task();
      setNotice(success);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete the action.");
    } finally {
      setActing("");
    }
  };

  const approve = async (claim: OwnerRewardClaim) => {
    const ok = await confirm({
      title: "Approve this reward claim?",
      message: `${claim.points} points will be added to ${claim.mobileMasked}'s wallet. This cannot be undone.`,
      confirmLabel: "Approve claim",
    });
    if (!ok) return;
    await run("approve:" + claim.id, () => approveRewardClaim(credential, claim.id), "Claim approved. Points added to the wallet.");
  };

  const reject = async () => {
    if (!rejecting || !reason.trim()) return;
    const claim = rejecting;
    await run("reject:" + claim.id, () => rejectRewardClaim(credential, claim.id, reason.trim()), "Claim rejected. No points were added.");
    setRejecting(null);
    setReason("");
  };

  const issueQr = async () => {
    await run(
      "qr",
      async () => {
        const created = await createRewardQr(credential, {
          campaignId: campaign.trim(),
          maxClaims: maxClaims > 0 ? maxClaims : undefined,
        });
        setQr(created);
      },
      "Reward QR created."
    );
  };

  return (
    <div className="space-y-3">
      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-3 text-[11.5px] text-rose-100">
          <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] p-3 text-[11.5px] text-emerald-100">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {notice}
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-4">
        {[
          { label: "Pending", value: summary?.pending ?? 0, tone: "text-amber-300" },
          { label: "Approved", value: summary?.approved ?? 0, tone: "text-emerald-300" },
          { label: "Rejected", value: summary?.rejected ?? 0, tone: "text-rose-300" },
          { label: "Points issued", value: summary?.pointsIssued ?? 0, tone: "text-white" },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
            <p className={clsx("font-display text-2xl font-bold", card.tone)}>{card.value}</p>
            <p className="mt-0.5 text-[9px] uppercase tracking-wide text-silver-500">{card.label}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-white">Claim QR</h2>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10px] font-semibold text-silver-300 hover:text-amber-300 disabled:opacity-50"
          >
            <RefreshCw className={clsx("h-3 w-3", busy && "animate-spin")} aria-hidden="true" /> Refresh
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-silver-400">
          Each signed QR can be used once per mobile number. Every claim still needs your approval.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_110px_auto]">
          <input
            value={campaign}
            onChange={(event) => setCampaign(event.target.value)}
            placeholder="Campaign name (optional)"
            className="h-9 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 text-[11px] text-white outline-none focus:border-amber-400/60"
          />
          <input
            value={maxClaims || ""}
            onChange={(event) => setMaxClaims(Number(event.target.value.replace(/\D/g, "")) || 0)}
            inputMode="numeric"
            placeholder="Max claims"
            className="h-9 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 text-[11px] text-white outline-none focus:border-amber-400/60"
          />
          <button
            type="button"
            onClick={() => void issueQr()}
            disabled={acting === "qr"}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 text-[10.5px] font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {acting === "qr" ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3 w-3" aria-hidden="true" />}
            Create QR
          </button>
        </div>
        {qr ? (
          <div className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">Guest link</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all text-[10.5px] text-silver-200">{qr.url}</code>
              <button
                type="button"
                onClick={() => {
                  const full = `${window.location.origin}${qr.url}`;
                  void copyText(full).then((ok) => setNotice(ok ? "Reward link copied." : "Could not copy the link."));
                }}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-white/10 px-2 text-[10px] font-semibold text-silver-300 hover:text-amber-300"
              >
                <Clipboard className="h-3 w-3" aria-hidden="true" /> Copy
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
          <h2 className="text-[13px] font-semibold text-white">Pending approvals</h2>
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
            {claims.length}
          </span>
        </div>
        {claims.length === 0 ? (
          <p className="mt-3 text-[11px] text-silver-500">No claims waiting for approval.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {claims.map((claim) => (
              <li
                key={claim.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-ink-950/40 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11.5px] font-medium text-white">
                    {claim.mobileMasked}
                    <span className="ml-2 text-silver-500">
                      {claim.source === "qr" ? "QR claim" : "Take a Reward"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-silver-500">
                    {claim.points} points · {time(claim.requestedAt)} · {statusLabel(claim.status)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void approve(claim)}
                    disabled={Boolean(acting)}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg bg-emerald-400/15 px-2.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-400/25 disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejecting(claim);
                      setReason("");
                    }}
                    disabled={Boolean(acting)}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10px] font-semibold text-silver-300 hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-50"
                  >
                    <X className="h-3 w-3" aria-hidden="true" /> Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {rejecting ? (
        <section className="rounded-2xl border border-rose-400/25 bg-rose-400/[0.06] p-4">
          <h2 className="text-[12px] font-semibold text-white">Reject claim from {rejecting.mobileMasked}</h2>
          <p className="mt-1 text-[10.5px] text-rose-100/80">Add a short reason. No points will be added.</p>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 160))}
            rows={2}
            placeholder="Reason for rejection"
            className="mt-2 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 py-2 text-[11px] text-white outline-none focus:border-rose-400/50"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void reject()}
              disabled={!reason.trim() || Boolean(acting)}
              className="inline-flex min-h-[32px] items-center rounded-lg bg-rose-400/25 px-3 text-[10.5px] font-bold text-rose-100 hover:bg-rose-400/35 disabled:opacity-50"
            >
              Confirm rejection
            </button>
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="inline-flex min-h-[32px] items-center rounded-lg border border-white/10 px-3 text-[10.5px] font-semibold text-silver-300"
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="text-[13px] font-semibold text-white">Decision audit</h2>
        {audit.length === 0 ? (
          <p className="mt-2 text-[11px] text-silver-500">No reward decisions yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {audit.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-2 text-[10.5px] text-silver-400">
                <span className={clsx("font-semibold uppercase tracking-wide", statusTone(row.action))}>
                  {row.action}
                </span>
                <span className="text-silver-500">{row.claimId}</span>
                <span>by {row.actorId}</span>
                {row.reason ? <span className="text-rose-200/80">“{row.reason}”</span> : null}
                <span className="ml-auto text-silver-600">{time(row.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

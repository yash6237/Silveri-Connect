import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CalendarPlus, CheckCircle2, Copy, Info, KeyRound, Loader2, RefreshCw, ShieldOff, TimerOff, Undo2, Users } from "lucide-react";
import {
  copyText,
  createAccessCode,
  createSeedCredentials,
  extendAccessCode,
  listAccessCodes,
  restoreAccessCode,
  rotateAccessCode,
  revokeAccessCode,
  type AccessCode,
  type AccessCodeScope,
  type Restaurant,
} from "../../../lib/app-api";
import { CLIENT_COMBOS } from "../../../lib/entitlements";
import { useConfirm } from "../../ui/ConfirmDialog";
import { FILTER_CONTROL, FilterSelect, LIST_ACTION, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";

const NO_FILTERS = { search: "", businessId: "", state: "all" };

type CodeState = "Active" | "Locked" | "Expired" | "Revoked";

function codeState(code: AccessCode): CodeState {
  if (code.revokedAt) return "Revoked";
  if (code.expiresAt !== null && code.expiresAt <= Date.now()) return "Expired";
  return code.lockedUntil > Date.now() ? "Locked" : "Active";
}

/** Admin-only 4-digit code tooling. The plaintext value is shown exactly once,
 *  immediately after create/rotate; the server never returns it again. */
export function AccessCodesPanel({
  token,
  businesses,
}: {
  token: string;
  businesses: Restaurant[];
}) {
  const { confirm } = useConfirm();
  const [businessId, setBusinessId] = useState("");
  const [scope, setScope] = useState<AccessCodeScope>("review");
  const [label, setLabel] = useState("");
  const [expiryDays, setExpiryDays] = useState("30");
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [oneTimePin, setOneTimePin] = useState("");
  const [copied, setCopied] = useState(false);
  const [extending, setExtending] = useState("");
  const [seedBusy, setSeedBusy] = useState(false);
  const [seedError, setSeedError] = useState("");
  const [seedResult, setSeedResult] = useState<{ email: string; password: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setCodes(await listAccessCodes(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load assistants.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visible = useMemo(() => {
    const term = applied.search.trim().toLowerCase();
    return codes.filter((code) => {
      if (applied.businessId && code.businessId !== applied.businessId) return false;
      if (applied.state !== "all" && codeState(code) !== applied.state) return false;
      if (!term) return true;
      const business = businesses.find((item) => item.id === code.businessId)?.name;
      return [code.id, code.label, business].filter(Boolean).join(" ").toLowerCase().includes(term);
    });
  }, [codes, applied, businesses]);
  const countOf = (state: CodeState) => codes.filter((code) => codeState(code) === state).length;

  const selected = businesses.find((item) => item.id === businessId);
  const availableScopes = CLIENT_COMBOS.filter((combo) =>
    combo.products.every((product) => {
      if (!selected) return true;
      const features = Array.isArray((selected as unknown as { features?: string[] }).features)
        ? ((selected as unknown as { features: string[] }).features)
        : [];
      const modules = selected.modules as Record<string, boolean>;
      const on = product === "rewards" ? Boolean(modules.rewards) : Boolean(modules[product]);
      return features.length === 0 ? on : features.includes(product);
    })
  );

  const effectiveScope = availableScopes.some((combo) => combo.id === scope)
    ? scope
    : (availableScopes[0]?.id as AccessCodeScope) || "review";

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    setMessage("");
    setCopied(false);
    try {
      const result = await action();
      setOneTimePin(
        result && typeof result === "object" && "pin" in result && typeof result.pin === "string"
          ? result.pin
          : ""
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this assistant.");
    } finally {
      setBusy(false);
    }
  };

  const days = expiryDays === "never" ? null : Number(expiryDays) || 30;

  return (
    <div className="mt-5 space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-sky-100/80">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
        <p>
          <span className="font-semibold text-sky-100">
            Give a manager access without sharing the owner&apos;s email or password.
          </span>{" "}
          Revoking stops that assistant at once. The owner&apos;s own login is separate and keeps working.
        </p>
      </div>

      <section className="panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Add an assistant
            </h2>
            <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-silver-500">
              The assistant signs in with a code ID and a 4-digit code, and sees only the products you
              choose here. The 4-digit code is shown once.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <label className="block">
            <span className="text-[10px] uppercase tracking-wider text-silver-500">Business</span>
            <select
              value={businessId}
              onChange={(event) => { setBusinessId(event.target.value); setOneTimePin(""); }}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
            >
              <option value="">Choose a business</option>
              {businesses.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] uppercase tracking-wider text-silver-500">Product combination</span>
            <select
              value={effectiveScope}
              onChange={(event) => setScope(event.target.value as AccessCodeScope)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
            >
              {availableScopes.map((combo) => (
                <option key={combo.id} value={combo.id}>{combo.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] uppercase tracking-wider text-silver-500">Expiry</span>
            <select
              value={expiryDays}
              onChange={(event) => setExpiryDays(event.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
            >
              <option value="30">30 days</option>
              <option value="7">7 days</option>
              <option value="90">90 days</option>
              <option value="never">Never</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] uppercase tracking-wider text-silver-500">Assistant name</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Manager name"
              className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={busy || !businessId || !effectiveScope}
          onClick={() =>
            void run(() =>
              createAccessCode(token, {
                businessId,
                scope: effectiveScope,
                label: label.trim() || undefined,
                expiryDays: days,
              })
            )
          }
          className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
          Create assistant code
        </button>
      </section>

      {oneTimePin ? (
        <section className="rounded-xl border border-amber-400/30 bg-amber-400/[0.07] p-4" role="status">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-200">Copy this code now</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-[0.4em] text-white">{oneTimePin}</span>
            <button
              type="button"
              onClick={() => {
                void copyText(oneTimePin).then(() => setCopied(true)).catch(() => setCopied(false));
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-300/30 px-3 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-300/10"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-amber-100/70">
            Share the code ID shown in the table below together with this 4-digit value. It cannot be retrieved later.
          </p>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-300">{error}</p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2.5 text-[12px] text-emerald-200">{message}</p>
      ) : null}

      <ListLayout
        title="Assistants"
        summary={loading && !codes.length ? "Loading…" : `${visible.length} of ${codes.length} shown`}
        cards={
          <>
            <StatCard label="Assistants" value={codes.length} icon={Users} />
            <StatCard label="Active" value={countOf("Active")} icon={CheckCircle2} tone="text-emerald-400" />
            <StatCard label="Expired" value={countOf("Expired")} icon={TimerOff} />
            <StatCard label="Revoked" value={countOf("Revoked")} icon={ShieldOff} />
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
              placeholder="Search code ID, assistant, business"
              aria-label="Search code ID, assistant, business"
              className={`${FILTER_CONTROL} sm:w-60`}
            />
            <FilterSelect
              label="Business"
              value={draft.businessId}
              onChange={(value) => setDraft((current) => ({ ...current, businessId: value }))}
              options={[
                { value: "", label: "All businesses" },
                ...businesses.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
            <FilterSelect
              label="State"
              value={draft.state}
              onChange={(value) => setDraft((current) => ({ ...current, state: value }))}
              options={[
                { value: "all", label: "All statuses" },
                ...["Active", "Locked", "Expired", "Revoked"].map((state) => ({ value: state, label: state })),
              ]}
            />
          </>
        }
        actions={
          <button type="button" onClick={() => void refresh()} disabled={loading} className={LIST_ACTION}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
          </button>
        }
      >
      <section className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[11.5px]">
            <thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-silver-500">
              <tr>
                <th className="px-5 py-2.5">Code ID</th>
                <th className="px-3 py-2.5">Business</th>
                <th className="px-3 py-2.5">Products</th>
                <th className="px-3 py-2.5">Assistant</th>
                <th className="px-3 py-2.5">Expires</th>
                <th className="px-3 py-2.5">Last used</th>
                <th className="px-3 py-2.5">State</th>
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {visible.map((code) => {
                const state = codeState(code);
                const revoked = state === "Revoked";
                const expired = code.expiresAt !== null && code.expiresAt <= Date.now();
                return (
                  <Fragment key={code.id}>
                  <tr className="text-silver-300">
                    <td className="px-5 py-2.5 font-mono text-[10.5px] text-white">{code.id}</td>
                    <td className="max-w-[160px] truncate px-3 py-2.5">{businesses.find((item) => item.id === code.businessId)?.name || code.businessId}</td>
                    <td className="px-3 py-2.5">{CLIENT_COMBOS.find((combo) => combo.id === code.scope)?.label || code.scope}</td>
                    <td className="max-w-[140px] truncate px-3 py-2.5">{code.label || "—"}</td>
                    <td className="px-3 py-2.5">{code.expiresAt === null ? "Never" : new Date(code.expiresAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2.5">{code.lastUsedAt ? new Date(code.lastUsedAt).toLocaleString() : "Never"}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        state === "Active" ? "bg-emerald-500/15 text-emerald-300"
                          : state === "Revoked" ? "bg-red-500/15 text-red-300"
                            : "bg-amber-500/15 text-amber-300"
                      }`}>{state}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-2">
                        {revoked ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await restoreAccessCode(token, code.id);
                                setMessage("Revoke cancelled. Staff can sign in with this code again.");
                                return { entry: null };
                              })
                            }
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-emerald-400/30 px-2 text-[10.5px] font-semibold text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-40"
                          >
                            <Undo2 className="h-3 w-3" aria-hidden="true" /> Cancel revoke
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy || code.expiresAt === null}
                              title={code.expiresAt === null ? "This code has no expiry" : undefined}
                              aria-expanded={extending === code.id}
                              onClick={() => setExtending((id) => (id === code.id ? "" : code.id))}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-amber-400/30 px-2 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/10 disabled:opacity-40"
                            >
                              <CalendarPlus className="h-3 w-3" aria-hidden="true" /> Extend access
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void run(() => rotateAccessCode(token, code.id, { expiryDays: days }))}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/15 px-2 text-[10.5px] font-semibold text-silver-200 transition hover:text-white disabled:opacity-40"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" /> New code
                            </button>
                            <button
                              type="button"
                              disabled={busy || expired}
                              onClick={() => void run(() => revokeAccessCode(token, code.id))}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-red-400/30 px-2 text-[10.5px] font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                            >
                              <ShieldOff className="h-3 w-3" aria-hidden="true" /> Revoke
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  {extending === code.id ? (
                    <tr>
                      <td colSpan={8} className="bg-white/[0.02] px-5 py-3">
                        <ExtendAccess
                          busy={busy}
                          onExtend={(input) =>
                            void run(async () => {
                              const { entry } = await extendAccessCode(token, code.id, input);
                              setExtending("");
                              setMessage(
                                entry.expiresAt === null
                                  ? "Access now has no expiry. The code is the same."
                                  : `Access extended to ${new Date(entry.expiresAt).toLocaleDateString()}. The code is the same.`
                              );
                            })
                          }
                        />
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                );
              })}
              {!visible.length && !loading ? (
                <tr><td colSpan={8} className="px-5 py-6 text-center text-silver-600">{codes.length ? "No assistants match these filters." : "No assistants yet."}</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      </ListLayout>

      <section className="panel p-5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
          Test sign-in credentials
        </h2>
        <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-silver-500">
          Admin-only tooling. Replaces the selected business&apos;s owner email and password with a
          fresh random test login. The old owner login stops working immediately, so copy the new
          values now. Built-in preview accounts are protected and cannot be regenerated here.
        </p>
        <button
          type="button"
          disabled={seedBusy || !businessId}
          onClick={async () => {
            const target = businesses.find((item) => item.id === businessId);
            const ok = await confirm({
              title: "Replace owner login with test credentials?",
              message: `This replaces the owner email and password for ${target?.name || "the selected business"}. The old owner login stops working immediately. Built-in preview accounts cannot be changed.`,
              confirmLabel: "Generate new login",
              danger: true,
            });
            if (!ok) return;
            setSeedBusy(true);
            setSeedError("");
            setSeedResult(null);
            try {
              const result = await createSeedCredentials(token, businessId);
              setSeedResult({ email: result.email, password: result.password });
              await refresh();
            } catch (err) {
              setSeedError(err instanceof Error ? err.message : "Could not generate test credentials.");
            } finally {
              setSeedBusy(false);
            }
          }}
          className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3.5 text-[11.5px] font-semibold text-white transition hover:border-amber-400/40 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {seedBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
          Generate test credentials
        </button>
        {seedError ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">{seedError}</p>
        ) : null}
        {seedResult ? (
          <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.07] p-4" role="status">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-200">Copy now — shown once</p>
            <div className="mt-2 grid gap-2 text-[12px] text-white sm:grid-cols-2">
              <p><span className="text-silver-500">Email: </span><span className="font-mono">{seedResult.email}</span></p>
              <p><span className="text-silver-500">Password: </span><span className="font-mono">{seedResult.password}</span></p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function ExtendAccess({
  busy,
  onExtend,
}: {
  busy: boolean;
  onExtend: (input: { days: number | null } | { until: string }) => void;
}) {
  const [until, setUntil] = useState("");
  const button =
    "min-h-[32px] rounded-lg border border-white/15 px-3 text-[11px] font-semibold text-silver-200 transition hover:border-amber-400/40 hover:text-white disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-silver-400">
      <span>Same code, more time:</span>
      {[7, 30, 90].map((days) => (
        <button key={days} type="button" disabled={busy} onClick={() => onExtend({ days })} className={button}>
          {days} days
        </button>
      ))}
      <button type="button" disabled={busy} onClick={() => onExtend({ days: null })} className={button}>
        No expiry
      </button>
      <span>or until</span>
      <input
        type="date"
        aria-label="Extend until"
        value={until}
        min={new Date().toISOString().slice(0, 10)}
        onChange={(event) => setUntil(event.target.value)}
        className="min-h-[32px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11px] text-white"
      />
      <button type="button" disabled={busy || !until} onClick={() => onExtend({ until })} className={button}>
        Set date
      </button>
    </div>
  );
}

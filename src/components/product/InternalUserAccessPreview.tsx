import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { getAdminSession } from "../../lib/app-api";
import { usePageMeta } from "../../lib/meta";
import {
  CLIENT_COMBOS,
  clientComboById,
  loginRequiredProducts,
  scopeFromFeatures,
  userPages,
} from "../../lib/entitlements";
import { ProductShell } from "./ProductShell";

/** Admin-only spec screen for the guest/customer side of one combination. */
export function InternalUserAccessPreview({ comboId }: { comboId: string }) {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const combo = useMemo(
    () =>
      clientComboById(comboId) ||
      (comboId === "queue-reward"
        ? {
            id: "queue-reward",
            label: "Waiting Queue + Digital Reward (custom Scale alias)",
            products: ["queue", "rewards"] as Array<"queue" | "rewards">,
            landing: "Client Waiting Queue console",
          }
        : undefined),
    [comboId]
  );
  const scope = useMemo(() => (combo ? scopeFromFeatures(combo.products) : null), [combo]);
  const pages = useMemo(() => (scope ? userPages(scope) : []), [scope]);
  const gated = useMemo(() => (scope ? loginRequiredProducts(scope) : []), [scope]);

  usePageMeta({
    title: "Internal user access preview | Silveri Connect",
    description: "Admin-only customer entitlement preview.",
    path: `/internal/access/user/${comboId}`,
    noindex: true,
  });

  useEffect(() => {
    let token = "";
    try {
      token = localStorage.getItem("silveri_admin_token") || "";
    } catch {
      /* ignore */
    }
    if (!token) {
      setAuthorized(false);
      return;
    }
    let cancelled = false;
    void getAdminSession(token)
      .then((session) => { if (!cancelled) setAuthorized(Boolean(session)); })
      .catch(() => { if (!cancelled) setAuthorized(false); });
    return () => { cancelled = true; };
  }, []);

  if (authorized === null) {
    return (
      <ProductShell maxWidth="max-w-4xl" label="Internal preview">
        <p className="mt-10 text-center text-[12px] text-silver-500">Checking admin access…</p>
      </ProductShell>
    );
  }

  if (!authorized) {
    return (
      <ProductShell maxWidth="max-w-md" label="Internal preview">
        <div className="mx-auto mt-10 rounded-2xl border border-white/10 bg-ink-900/80 p-6 text-center">
          <ShieldCheck className="mx-auto h-7 w-7 text-amber-400" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-semibold text-white">Admin sign-in required</h1>
          <p className="mt-2 text-[12px] leading-relaxed text-silver-500">
            This preview is internal only. Sign in as an admin to see what a customer combination unlocks.
          </p>
          <a href="/login" className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400">
            Go to sign in <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </ProductShell>
    );
  }

  return (
    <ProductShell maxWidth="max-w-4xl" label="Internal preview">
      <div className="mx-auto mt-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">
            Internal / noindex
          </span>
          <a href="/admin" className="text-[11px] text-silver-500 transition hover:text-white">Back to admin console</a>
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold text-white">User access preview</h1>
        <p className="mt-1 text-[12px] leading-relaxed text-silver-500">
          Guest-facing pages unlocked by one combination, using the same entitlement engine as the live pages.
        </p>

        <nav aria-label="User combinations" className="mt-5 flex flex-wrap gap-2">
          {CLIENT_COMBOS.map((item) => (
            <a
              key={item.id}
              href={`/internal/access/user/${item.id}`}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                item.id === comboId
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                  : "border-white/10 bg-white/[0.02] text-silver-400 hover:text-white"
              }`}
            >
              {item.id}
            </a>
          ))}
          <a href="/internal/access/user/queue-reward" className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-medium text-silver-400 transition hover:text-white">
            queue-reward (custom alias)
          </a>
        </nav>

        {!combo || !scope ? (
          <p className="mt-6 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-4 py-3 text-[12px] text-amber-100">
            Unknown combination. Pick one from the list above.
          </p>
        ) : (
          <div className="mt-6 space-y-4">
            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">Combination</h2>
              <p className="mt-2 text-lg font-semibold text-white">{combo.label}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {combo.products.map((product) => (
                  <span key={product} className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-silver-200">{product}</span>
                ))}
              </div>
            </section>

            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">User pages</h2>
              {pages.length ? (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {pages.map((page) => (
                    <li key={page} className="rounded-lg border border-white/10 bg-ink-950/40 px-3 py-2 text-[12px] text-white">{page}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[12px] text-silver-500">No user pages are enabled for this combination.</p>
              )}
            </section>

            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">One-time sign-in</h2>
              <p className="mt-2 text-[12px] leading-relaxed text-silver-400">
                {gated.length
                  ? `A verified mobile session is required before ${gated.join(" and ")}. Signing in once covers every enabled page.`
                  : "Guest pages are open without sign-in. A verified mobile session is still available for history."}
              </p>
            </section>

            <p className="text-[11px] leading-relaxed text-silver-600">
              Disabled products show a clean “Feature unavailable” state with no CTA to a broken page.
            </p>
          </div>
        )}
      </div>
    </ProductShell>
  );
}

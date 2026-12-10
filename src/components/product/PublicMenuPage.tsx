import { useEffect, useState } from "react";
import { AlertTriangle, ChevronLeft, Loader2, RefreshCw, UtensilsCrossed } from "lucide-react";
import { getPublicMenu, type MenuPayload } from "../../lib/app-api";
import { rememberStore } from "../../lib/store";
import { ProductShell } from "./ProductShell";
import { StoreIdentity } from "./StoreIdentity";

type Step = "loading" | "error" | "ready";

export function PublicMenuPage({ slug }: { slug: string }) {
  const [step, setStep] = useState<Step>("loading");
  const [data, setData] = useState<MenuPayload | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    setStep("loading");
    setError("");
    try {
      const result = await getPublicMenu(slug);
      setData(result);
      rememberStore(result.restaurant);
      setStep("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "This menu is unavailable.");
      setStep("error");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (step !== "ready" || !data) {
    return (
      <ProductShell maxWidth="max-w-md" label="Menu">
        <div className="mx-auto mt-10 w-full max-w-md">
          {step === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Opening the menu…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">Menu unavailable</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This QR code may be old or the business was removed."}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void load()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                </button>
                <a
                  href="/"
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-3.5 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Home
                </a>
              </div>
            </div>
          )}
        </div>
      </ProductShell>
    );
  }

  const sections = data.sections ?? [];

  return (
    <ProductShell maxWidth="max-w-lg" label="Digital Menu">
      <div className="mx-auto w-full max-w-lg">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-ink-950">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-semibold text-white">{data.restaurant.name}</h1>
              <p className="truncate text-[11.5px] text-silver-500">
                {data.restaurant.address || "Digital menu"}
              </p>
            </div>
          </div>

          <StoreIdentity store={data.restaurant} purpose="menu" label={data.restaurant.name} />

          {slug === "silveri-demo" ? (
            <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2 text-[10.5px] font-semibold leading-relaxed text-amber-200">
              Demo menu · sample items. Nothing here is saved.
            </p>
          ) : null}

          {sections.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-5 text-center text-[12.5px] text-silver-400">
              The menu is being updated. Please ask the staff for today&apos;s items.
            </p>
          ) : (
            <div className="mt-5 space-y-6">
              {sections.map((section) => {
                const items = (section.items ?? []).filter((item) => item.active !== false);
                if (items.length === 0) return null;
                return (
                  <section key={section.id}>
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
                      {section.name}
                    </h2>
                    <ul className="mt-2.5 space-y-2">
                      {items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-2.5"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              loading="lazy"
                              className="h-16 w-16 shrink-0 rounded-xl object-cover"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[13px] font-semibold text-white">{item.name}</p>
                              <p className="shrink-0 text-[12.5px] font-bold text-amber-300">
                                {item.price}
                              </p>
                            </div>
                            {item.description ? (
                              <p className="mt-0.5 text-[11.5px] leading-relaxed text-silver-400">
                                {item.description}
                              </p>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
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

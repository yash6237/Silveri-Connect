import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, X } from "lucide-react";
import { savePlans, type PlanFeature, type PlanOption, type PlanTier } from "../../../lib/app-api";
import { NO_PRICES, PLAN_DURATIONS, type PlanPrices } from "../../../lib/plans";
import { DataTable, type DataColumn } from "../../ui/DataTable";

type Kind = "product" | "package";
type Open = { kind: Kind; mode: "view" | "edit" | "add"; plan: PlanOption };

const PRODUCTS: Array<{ id: PlanFeature; label: string }> = [
  { id: "review", label: "QR Review" },
  { id: "menu", label: "Digital Menu" },
  { id: "queue", label: "Waiting Queue" },
  { id: "rewards", label: "Digital Rewards" },
];
const TIER_LABEL: Record<string, string> = { single: "Single product", starter: "Starter", growth: "Growth", scale: "Scale" };
const INPUT =
  "min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none";
const ROW_BUTTON =
  "min-h-[30px] rounded-lg border border-white/15 px-2.5 text-[10.5px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white disabled:opacity-50";
const MAX_POINTS = 12;

const productNames = (plan: PlanOption) =>
  PRODUCTS.filter((item) => plan.features?.includes(item.id)).map((item) => item.label).join(", ") || "—";

function PriceCell({ plan, duration }: { plan: PlanOption; duration: keyof PlanPrices }) {
  const price = plan.prices?.[duration];
  return <span className="whitespace-nowrap text-[12px]">{price ? `₹${price.toLocaleString("en-IN")}` : "—"}</span>;
}

/** The two catalogues behind the website prices and every new subscription. */
export function PlansPanel({
  token,
  plans,
  onSaved,
  onToast,
}: {
  token: string;
  plans: PlanOption[];
  onSaved: (plans: PlanOption[]) => void;
  onToast: (message: string) => void;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const persist = async (next: PlanOption[]) => onSaved((await savePlans(token, next)).plans);

  const toggle = async (plan: PlanOption) => {
    setBusy(plan.id);
    setError("");
    try {
      await persist(plans.map((item) => (item.id === plan.id ? { ...item, active: !item.active } : item)));
      onToast(`${plan.label} ${plan.active ? "disabled" : "enabled"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the plan.");
    } finally {
      setBusy("");
    }
  };

  const add = (kind: Kind) =>
    setOpen({
      kind,
      mode: "add",
      plan: {
        id: `plan-${Date.now().toString(36)}`,
        label: "",
        months: 1,
        price: 0,
        active: true,
        order: plans.length,
        tier: kind === "product" ? "single" : "growth",
        features: kind === "product" ? ["review"] : ["review", "menu"],
        prices: NO_PRICES,
        description: "",
        points: [],
      },
    });

  const columns = (kind: Kind): DataColumn<PlanOption>[] => [
    {
      key: "name",
      header: "Name",
      cell: (plan) => (
        <div className="min-w-[11rem]">
          <p className="text-[12.5px] font-medium text-white">{plan.label}</p>
          {kind === "package" ? (
            <p className="text-[10.5px] text-silver-500">
              {TIER_LABEL[plan.tier || ""] || `Old plan · ${plan.months} mo · ₹${plan.price.toLocaleString("en-IN")}`}
            </p>
          ) : null}
        </div>
      ),
    },
    { key: "products", header: "Products", cell: (plan) => <span className="text-[11.5px]">{productNames(plan)}</span> },
    ...PLAN_DURATIONS.map(({ key, label }) => ({
      key,
      header: label,
      cell: (plan: PlanOption) =>
        plan.tier === "scale" ? (
          <span className="whitespace-nowrap text-[11.5px] text-silver-400">{key === "monthly" ? "Contact us" : "—"}</span>
        ) : (
          <PriceCell plan={plan} duration={key} />
        ),
    })),
    {
      key: "status",
      header: "Status",
      cell: (plan) => (
        <span className={clsx("text-[11.5px] font-semibold", plan.active ? "text-emerald-300" : "text-silver-500")}>
          {plan.active ? "Active" : "Disabled"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (plan) => (
        <div className="flex gap-1.5">
          <button type="button" className={ROW_BUTTON} onClick={() => setOpen({ kind, mode: "view", plan })} aria-label={`View ${plan.label}`}>
            View
          </button>
          <button type="button" className={ROW_BUTTON} onClick={() => setOpen({ kind, mode: "edit", plan })} aria-label={`Edit ${plan.label}`}>
            Edit
          </button>
          <button
            type="button"
            className={ROW_BUTTON}
            disabled={busy !== ""}
            onClick={() => void toggle(plan)}
            aria-label={`${plan.active ? "Disable" : "Enable"} ${plan.label}`}
          >
            {plan.active ? "Disable" : "Enable"}
          </button>
        </div>
      ),
    },
  ];

  const box = (kind: Kind, title: string, note: string, rows: PlanOption[]) => (
    <section className="panel p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">{title}</h2>
          <p className="mt-0.5 text-[11px] text-silver-500">{note}</p>
        </div>
        <button
          type="button"
          onClick={() => add(kind)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
        </button>
      </div>
      <DataTable rows={rows} columns={columns(kind)} rowKey={(plan) => plan.id} empty="No plans yet." />
    </section>
  );

  return (
    <>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-[12px] text-red-200">
          {error}
        </p>
      ) : null}
      {box(
        "product",
        "Product Plan Catalogue",
        "Single products, without a dashboard. The website shows these prices.",
        plans.filter((plan) => plan.tier === "single")
      )}
      {box(
        "package",
        "Package Plan Catalogue",
        "Starter, Growth and Scale, with a dashboard. Running subscriptions keep their old price.",
        plans.filter((plan) => plan.tier !== "single")
      )}
      {open ? (
        <PlanDialog
          key={open.plan.id + open.mode}
          open={open}
          onClose={() => setOpen(null)}
          onSave={async (plan) => {
            await persist(open.mode === "add" ? [...plans, plan] : plans.map((item) => (item.id === plan.id ? plan : item)));
            onToast(`${plan.label} saved.`);
            setOpen(null);
          }}
        />
      ) : null}
    </>
  );
}

function PlanDialog({
  open: { kind, mode, plan },
  onClose,
  onSave,
}: {
  open: Open;
  onClose: () => void;
  onSave: (plan: PlanOption) => Promise<void>;
}) {
  const [draft, setDraft] = useState(plan);
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(PLAN_DURATIONS.map(({ key }) => [key, plan.prices?.[key] ? String(plan.prices[key]) : ""]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);
  const points = draft.points || [];
  const features = draft.features || [];
  const set = (patch: Partial<PlanOption>) => setDraft((current) => ({ ...current, ...patch }));

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // Focus only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const movePoint = (index: number, step: number) => {
    const next = [...points];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    set({ points: next });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const bad = PLAN_DURATIONS.find(({ key }) => prices[key].trim() && !(Math.round(Number(prices[key])) >= 1));
    if (bad) return setError(`${bad.label} price must be 1 or more. Leave it empty if it is not offered.`);
    if (kind === "package" && draft.tier !== "custom" && features.length === 0) return setError("Choose at least one product.");
    if (draft.tier === "starter" && features.length !== 1) return setError("Starter has exactly one product.");
    if (draft.tier === "growth" && features.length < 2) return setError("Growth needs two or more products.");
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...draft,
        label: draft.label.trim(),
        points: points.map((point) => point.trim()).filter(Boolean),
        prices: Object.fromEntries(
          PLAN_DURATIONS.map(({ key }) => [key, prices[key].trim() ? Math.round(Number(prices[key])) : null])
        ) as PlanPrices,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the plan.");
      setSaving(false);
    }
  };

  const title = mode === "view" ? plan.label : mode === "edit" ? `Edit ${plan.label}` : kind === "product" ? "Add product plan" : "Add package plan";
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3" role="presentation">
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border border-white/10 bg-ink-900 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-silver-300 hover:text-white">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {mode === "view" ? (
          <dl className="space-y-3 overflow-y-auto p-5 text-[12.5px]">
            <Detail label="Short description">{plan.description || "—"}</Detail>
            <Detail label="Products">{productNames(plan)}</Detail>
            <Detail label="Points">
              {plan.points?.length ? (
                <ul className="list-disc space-y-1 pl-4">{plan.points.map((point) => <li key={point}>{point}</li>)}</ul>
              ) : features.length > 1 ? "The website shows the points of each product." : "—"}
            </Detail>
            <Detail label="Prices">
              {plan.tier === "scale"
                ? "Contact us"
                : PLAN_DURATIONS.map(({ key, label }) => (
                    <p key={key}>{label}: {plan.prices?.[key] ? `₹${plan.prices[key]?.toLocaleString("en-IN")}` : "Not offered"}</p>
                  ))}
            </Detail>
            <Detail label="Status">{plan.active ? "Active" : "Disabled"}</Detail>
          </dl>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-4 overflow-y-auto p-5">
              <Field label="Name">
                <input required maxLength={64} value={draft.label} onChange={(event) => set({ label: event.target.value })} className={INPUT} />
              </Field>
              <Field label="Short description">
                <textarea rows={2} maxLength={240} value={draft.description || ""} onChange={(event) => set({ description: event.target.value })} className={`${INPUT} py-2`} />
              </Field>
              {kind === "product" ? (
                <Field label="Product">
                  <select
                    value={features[0] || ""}
                    onChange={(event) => set({ features: event.target.value ? [event.target.value as PlanFeature] : [] })}
                    className={INPUT}
                  >
                    {PRODUCTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    <option value="">New product type</option>
                  </select>
                  {features.length === 0 ? (
                    <span className="mt-1.5 block text-[11px] text-amber-200/90">
                      A new product type is only a card with an enquiry button on the website. Its pages must be built first before it can be sold.
                    </span>
                  ) : null}
                </Field>
              ) : draft.tier === "custom" || draft.tier === "free" ? null : (
                <>
                  <Field label="Package">
                    <select value={draft.tier} onChange={(event) => set({ tier: event.target.value as PlanTier })} className={INPUT}>
                      <option value="starter">Starter</option>
                      <option value="growth">Growth</option>
                      <option value="scale">Scale</option>
                    </select>
                  </Field>
                  <fieldset>
                    <legend className="text-[11px] font-semibold text-silver-400">Products in this package</legend>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {PRODUCTS.map((item) => (
                        <label key={item.id} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-white/10 px-2.5 text-[12px]">
                          <input
                            type="checkbox"
                            checked={features.includes(item.id)}
                            onChange={() =>
                              set({
                                features: PRODUCTS.map((row) => row.id).filter((id) =>
                                  id === item.id ? !features.includes(id) : features.includes(id)
                                ),
                              })
                            }
                            className="h-4 w-4 accent-amber-500"
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              <fieldset>
                <legend className="text-[11px] font-semibold text-silver-400">Points</legend>
                {features.length > 1 && draft.tier === "growth" ? (
                  <p className="mt-0.5 text-[10.5px] text-silver-500">Leave empty to show the points of each product.</p>
                ) : null}
                <div className="mt-1.5 space-y-1.5">
                  {points.map((point, index) => (
                    <div key={index} className="flex gap-1.5">
                      <input
                        value={point}
                        maxLength={120}
                        aria-label={`Point ${index + 1}`}
                        onChange={(event) => set({ points: points.map((row, i) => (i === index ? event.target.value : row)) })}
                        className={INPUT}
                      />
                      <IconButton label={`Move point ${index + 1} up`} disabled={index === 0} onClick={() => movePoint(index, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconButton>
                      <IconButton label={`Move point ${index + 1} down`} disabled={index === points.length - 1} onClick={() => movePoint(index, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconButton>
                      <IconButton label={`Remove point ${index + 1}`} onClick={() => set({ points: points.filter((_, i) => i !== index) })}><Trash2 className="h-3.5 w-3.5" /></IconButton>
                    </div>
                  ))}
                </div>
                {points.length < MAX_POINTS ? (
                  <button type="button" onClick={() => set({ points: [...points, ""] })} className={`${ROW_BUTTON} mt-2`}>Add point</button>
                ) : null}
              </fieldset>
              {draft.tier === "scale" ? (
                <p className="text-[12px] text-silver-400">Price: Contact us</p>
              ) : (
                <fieldset>
                  <legend className="text-[11px] font-semibold text-silver-400">Prices (₹)</legend>
                  <p className="mt-0.5 text-[10.5px] text-silver-500">Leave a price empty if it is not offered. The website hides it.</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                    {PLAN_DURATIONS.map(({ key, label }) => (
                      <Field key={key} label={label}>
                        <input
                          type="number"
                          min={1}
                          inputMode="numeric"
                          value={prices[key]}
                          placeholder="Not offered"
                          onChange={(event) => setPrices((current) => ({ ...current, [key]: event.target.value }))}
                          className={INPUT}
                        />
                      </Field>
                    ))}
                  </div>
                </fieldset>
              )}
              <label className="flex items-center gap-2 text-[12.5px]">
                <input type="checkbox" checked={draft.active} onChange={(event) => set({ active: event.target.checked })} className="h-4 w-4 accent-amber-500" />
                Active
              </label>
            </div>
            <div className="border-t border-white/10 px-5 py-3.5">
              {error ? <p role="alert" className="mb-2 text-[12px] text-red-300">{error}</p> : null}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={onClose} className="min-h-[38px] rounded-lg border border-white/15 px-4 text-[12px] font-semibold text-silver-200">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-5 text-[12px] font-bold text-ink-950 hover:bg-amber-400 disabled:opacity-50">
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  Save
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-silver-400">{label}</span>
      {children}
    </label>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[10.5px] font-semibold text-silver-500">{label}</dt>
      <dd className="mt-0.5 text-silver-200">{children}</dd>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid h-[38px] w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-silver-400 hover:text-white disabled:opacity-30">
      {children}
    </button>
  );
}

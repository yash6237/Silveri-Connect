import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import clsx from "clsx";
import {
  getReviewTextsAdmin,
  getReviewTextsOwner,
  resetReviewTextsAdmin,
  resetReviewTextsOwner,
  saveReviewTextsAdmin,
  saveReviewTextsOwner,
  type ReviewTexts,
} from "../../../lib/app-api";
import { RATINGS, type RatingValue } from "../../../lib/review";
import { useConfirm } from "../../ui/ConfirmDialog";

const EMPTY: ReviewTexts = { "1": [], "2": [], "3": [], "4": [], "5": [] };

type Props = {
  scope: "admin" | "owner";
  credential: string;
  businessId?: string;
  onClose?: () => void;
};

export function ReviewTextsEditor({ scope, credential, businessId = "", onClose }: Props) {
  const { confirm } = useConfirm();
  const [texts, setTexts] = useState<ReviewTexts>(EMPTY);
  const [rating, setRating] = useState<RatingValue>(5);
  const [source, setSource] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = async () => {
    setBusy(true);
    setError("");
    setLoadError("");
    try {
      const data =
        scope === "admin"
          ? await getReviewTextsAdmin(credential, businessId)
          : await getReviewTextsOwner(credential);
      setTexts({ ...EMPTY, ...data.texts });
      setSource(data.poolSource);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load review texts.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, credential, businessId]);

  const list = useMemo(() => texts[String(rating)] ?? [], [texts, rating]);

  const updateAt = (index: number, value: string) => {
    setTexts((current) => {
      const next = [...(current[String(rating)] ?? [])];
      next[index] = value;
      return { ...current, [String(rating)]: next };
    });
    setMessage("");
  };

  const addOne = () => {
    setTexts((current) => ({
      ...current,
      [String(rating)]: [...(current[String(rating)] ?? []), ""],
    }));
    setMessage("");
  };

  const removeAt = (index: number) => {
    setTexts((current) => ({
      ...current,
      [String(rating)]: (current[String(rating)] ?? []).filter((_, i) => i !== index),
    }));
    setMessage("");
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data =
        scope === "admin"
          ? await saveReviewTextsAdmin(credential, businessId, texts)
          : await saveReviewTextsOwner(credential, texts);
      setTexts({ ...EMPTY, ...data.texts });
      setMessage("Saved. The live review page uses these texts now.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save texts.");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    const ok = await confirm({ title: "Replace current texts?", message: "Current review texts will be replaced with a freshly generated set.", confirmLabel: "Replace texts", danger: true });
    if (!ok) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data =
        scope === "admin"
          ? await resetReviewTextsAdmin(credential, businessId)
          : await resetReviewTextsOwner(credential);
      setTexts({ ...EMPTY, ...data.texts });
      setSource(data.poolSource);
      setLoadError("");
      setMessage(`Fresh set generated (${data.poolSource === "ai" ? "AI" : "starter templates"}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not regenerate texts.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-ink-950/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-silver-400">
            Review texts
          </p>
          <p className="mt-0.5 text-[10.5px] text-silver-600">
            {source === null
              ? busy
                ? "Loading saved texts…"
                : "Texts could not be loaded"
              : `${source === "ai" ? "AI generated" : source === "manual" || source === "owner" ? "Edited by you" : "Starter set"} · saved in the database`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void reset()}
            disabled={saving || busy || Boolean(loadError)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300 disabled:opacity-50"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reset to AI
          </button>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-silver-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {RATINGS.map((item) => {
          const count = texts[String(item.value)]?.length ?? 0;
          const active = rating === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setRating(item.value)}
              aria-pressed={active}
              className={clsx(
                "inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[10.5px] font-semibold transition",
                active
                  ? "border-amber-500/40 bg-amber-500/[0.12] text-amber-200"
                  : "border-white/10 text-silver-400 hover:border-white/20"
              )}
            >
              {item.value}★ <span className="text-silver-600">{count}</span>
            </button>
          );
        })}
      </div>

      {busy ? (
        <div className="mt-3 flex items-center gap-2 text-[11.5px] text-silver-400" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Loading saved texts…
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-[11px] leading-relaxed text-red-300"
        >
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-2 inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-red-400/30 px-2.5 text-[10.5px] font-semibold text-red-200 transition hover:bg-red-500/10"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Try again
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-1.5">
          {list.length === 0 ? (
            <p className="rounded-lg border border-dashed border-white/12 p-2.5 text-[11px] text-silver-500">
              No texts for {rating}★ yet. Add one below.
            </p>
          ) : null}
          {list.map((text, index) => (
            <div key={`${rating}-${index}`} className="flex items-start gap-1.5">
              <textarea
                value={text}
                onChange={(event) => updateAt(index, event.target.value)}
                rows={2}
                maxLength={700}
                className="min-h-[44px] w-full resize-y rounded-lg border border-white/10 bg-ink-900/70 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-silver-100 focus:border-amber-500/50 focus:outline-none"
                placeholder={`${rating}★ review text`}
              />
              <button
                type="button"
                onClick={() => removeAt(index)}
                aria-label="Remove text"
                className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-red-500/20 text-red-300/80 hover:border-red-500/40 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addOne}
            disabled={list.length >= 12}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/10 disabled:opacity-40"
          >
            <Plus className="h-3 w-3" aria-hidden="true" /> Add text
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
          {message}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void save()}
        disabled={saving || busy || Boolean(loadError)}
        className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
        Save {rating}★ texts
      </button>
    </div>
  );
}

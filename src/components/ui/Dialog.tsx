import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import { FILTER_CONTROL } from "./ListLayout";

/** Plain dialog frame: title, close button, scrolling body. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // Focus only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-white/10 bg-ink-900 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <h2 className="min-w-0 break-words font-display text-base font-semibold">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-silver-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Form inside a dialog: it closes itself after a successful save and shows the error otherwise. */
export function DialogForm({
  title,
  submitLabel = "Save",
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
      setSaving(false);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-4 overflow-y-auto p-5">{children}</div>
        <div className="border-t border-white/10 px-5 py-3.5">
          {error ? <p role="alert" className="mb-2 text-[12px] text-red-300">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-[38px] rounded-lg border border-white/15 px-4 text-[12px] font-semibold text-silver-200">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-5 text-[12px] font-bold text-ink-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              {submitLabel}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export function DialogField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-silver-400">{label}</span>
      {children}
    </label>
  );
}

/** Asks for the short reason that "Not visited" and "Reject" need. */
export function ReasonDialog({
  title,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  return (
    <DialogForm title={title} submitLabel={submitLabel} onClose={onClose} onSubmit={() => onSubmit(reason.trim())}>
      <DialogField label="Reason">
        <input
          required
          pattern=".*\S.*"
          maxLength={160}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className={FILTER_CONTROL}
        />
      </DialogField>
    </DialogForm>
  );
}

/** Small button for the Actions column of a table. */
export function RowAction({
  label,
  subject,
  tone = "plain",
  disabled,
  onClick,
}: {
  label: string;
  /** What the action is for, read out by screen readers. */
  subject: string;
  tone?: "plain" | "good" | "danger";
  disabled?: boolean;
  onClick: () => void;
}) {
  const color =
    tone === "good"
      ? "border-emerald-400/30 text-emerald-300 hover:bg-emerald-400/10"
      : tone === "danger"
        ? "border-red-400/30 text-red-300 hover:bg-red-400/10"
        : "border-white/15 text-silver-200 hover:bg-white/5 hover:text-white";
  return (
    <button
      type="button"
      aria-label={`${label}: ${subject}`}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[32px] whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold transition disabled:opacity-40 ${color}`}
    >
      {label}
    </button>
  );
}

export const PRIMARY_ACTION =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50";

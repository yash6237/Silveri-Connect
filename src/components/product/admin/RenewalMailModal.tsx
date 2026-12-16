import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Mail, X } from "lucide-react";
import {
  copyText,
  getRenewalMail,
  sendRenewalMail,
  type MailStatus,
  type RenewalMailDraft,
  type Restaurant,
} from "../../../lib/app-api";

type Props = {
  token: string;
  business: Restaurant;
  status: "soon" | "expired";
  onClose: () => void;
  onToast: (message: string) => void;
};

/**
 * Renewal mail composer. Draft mode works with zero setup: the admin copies the
 * subject/body into their own mail app. Once a provider key is configured the
 * same modal sends directly.
 */
export function RenewalMailModal({ token, business, status, onClose, onToast }: Props) {
  const [draft, setDraft] = useState<RenewalMailDraft | null>(null);
  const [mail, setMail] = useState<MailStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState<"" | "subject" | "body" | "all">("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const data = await getRenewalMail(token, business.id, status);
        if (!alive) return;
        setDraft(data.draft);
        setMail(data.mail);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not build the mail.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token, business.id, status]);

  const copy = async (kind: "subject" | "body" | "all") => {
    if (!draft) return;
    const text =
      kind === "subject" ? draft.subject : kind === "body" ? draft.body : `${draft.subject}\n\n${draft.body}`;
    const ok = await copyText(text);
    if (ok) {
      setCopied(kind);
      window.setTimeout(() => setCopied((current) => (current === kind ? "" : current)), 1800);
      onToast(kind === "all" ? "Subject and body copied." : `${kind === "subject" ? "Subject" : "Body"} copied.`);
    }
  };

  const send = async () => {
    if (!draft) return;
    setSending(true);
    setError("");
    try {
      const data = await sendRenewalMail(token, business.id, {
        status,
        to: draft.to,
        subject: draft.subject,
        body: draft.body,
      });
      if (data.result.sent) {
        onToast(`Email sent to ${draft.to || "the owner"}.`);
        onClose();
        return;
      }
      onToast(data.result.error || "No mail provider is configured — please copy the draft instead.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the mail.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-ink-900 p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-base font-semibold text-white">
              <Mail className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Renewal mail
            </h2>
            <p className="mt-0.5 text-[11px] text-silver-500">
              {business.name} · {status === "expired" ? "plan expired" : "expiring soon"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-silver-400 transition hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-10 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
            Preparing draft…
          </div>
        ) : draft ? (
          <div className="mt-3 space-y-2.5">
            {!mail?.configured ? (
              <p className="rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-200/90">
                No mail provider is configured, so nothing will be sent. Copy the draft and send it from your own email app.
                <span className="text-amber-200/60"> (Once a provider key is added, this modal will send directly.)</span>
              </p>
            ) : null}

            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">To</span>
              <input
                value={draft.to}
                onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                placeholder="owner@email.com"
                className="mt-1 min-h-[36px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Subject
                <button
                  type="button"
                  onClick={() => void copy("subject")}
                  className="inline-flex items-center gap-1 text-[9.5px] font-semibold tracking-normal text-silver-400 hover:text-amber-300"
                >
                  {copied === "subject" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  copy
                </button>
              </span>
              <input
                value={draft.subject}
                onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
                className="mt-1 min-h-[36px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Body
                <button
                  type="button"
                  onClick={() => void copy("body")}
                  className="inline-flex items-center gap-1 text-[9.5px] font-semibold tracking-normal text-silver-400 hover:text-amber-300"
                >
                  {copied === "body" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  copy
                </button>
              </span>
              <textarea
                value={draft.body}
                onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                rows={9}
                className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-ink-950/70 px-2.5 py-2 text-[11.5px] leading-relaxed text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>

            {error ? <p className="text-[11px] text-red-300">{error}</p> : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => void copy("all")}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
              >
                {copied === "all" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                Copy draft
              </button>
              <button
                type="button"
                onClick={() => void send()}
                disabled={sending || !draft.to.trim()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                {mail?.configured ? "Send mail" : "Try send"}
              </button>
            </div>
          </div>
        ) : (
          <p className="py-8 text-[12px] text-red-300">{error || "Could not prepare the draft."}</p>
        )}
      </div>
    </div>
  );
}

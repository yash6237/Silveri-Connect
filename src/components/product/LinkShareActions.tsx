import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { copyText } from "../../lib/app-api";

export type LinkShareActionsProps = {
  /** The link being copied/shared. */
  url: string;
  /** Short name used in labels, share title and email subject. */
  title: string;
  /** One-line description that travels with the link (never private data). */
  text?: string;
  /** Visible copy label; defaults to "Copy link". */
  copyLabel?: string;
  /** Icon-only buttons when false (for dense rows/cards). */
  showLabels?: boolean;
  /** Hide the copy button where another copy action already exists. */
  showCopy?: boolean;
  className?: string;
};

/**
 * Shared copy + share controls for every link/QR surface (admin, owner, client).
 *
 * Copy puts the exact link on the clipboard. Share opens a small menu with
 * WhatsApp, Email and the device share sheet ("More apps") so the same actions
 * exist everywhere instead of one screen inventing its own buttons.
 */
export function LinkShareActions({
  url,
  title,
  text,
  copyLabel = "Copy link",
  showLabels = true,
  showCopy = true,
  className,
}: LinkShareActionsProps) {
  const [copied, setCopied] = useState<"" | "copy" | "more">("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("touchstart", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("touchstart", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const flashCopied = (source: "copy" | "more") => {
    setCopied(source);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(""), 1800);
  };

  const copy = async () => {
    const ok = await copyText(url);
    if (ok) flashCopied("copy");
  };

  const shareText = `${text ? `${text}\n` : ""}${url}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(
    text ? `${text}\n\n${url}` : url
  )}`;

  const nativeOrCopy = async () => {
    setOpen(false);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        // Closing the native sheet is a choice, not an error.
        if ((error as { name?: string })?.name === "AbortError") return;
      }
    }
    const ok = await copyText(url);
    if (ok) flashCopied("more");
  };

  const iconButton =
    "inline-flex min-h-[32px] shrink-0 items-center justify-center rounded-lg border text-[10.5px] font-semibold transition";
  const idle = "border-white/10 bg-white/[0.03] text-silver-300 hover:border-white/25 hover:text-amber-300";
  const active = "border-emerald-400/40 bg-emerald-400/10 text-emerald-300";

  return (
    <div
      ref={wrapRef}
      className={clsx("relative inline-flex items-center gap-1.5", className)}
      data-link-actions
    >
      {showCopy ? (
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={copied === "copy" ? "Link copied" : `Copy ${title} link`}
          className={clsx(
            iconButton,
            copied === "copy" ? active : idle,
            showLabels ? "gap-1 px-2.5" : "w-8 px-0"
          )}
        >
          {copied === "copy" ? (
            <Check className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Copy className="h-3 w-3" aria-hidden="true" />
          )}
          {showLabels ? (copied === "copy" ? "Copied" : copyLabel) : null}
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Share ${title}`}
        className={clsx(
          iconButton,
          open ? "border-amber-500/40 bg-amber-500/10 text-amber-200" : idle,
          showLabels ? "gap-1 px-2.5" : "w-8 px-0"
        )}
      >
        <Share2 className="h-3 w-3" aria-hidden="true" />
        {showLabels ? "Share" : null}
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={`Share ${title}`}
          className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-xl border border-white/10 bg-ink-900 p-1.5 shadow-2xl shadow-black/50"
        >
          <p className="px-2 pb-1 pt-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-silver-600">
            Share link
          </p>
          <a
            role="menuitem"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex min-h-[36px] items-center gap-2 rounded-lg px-2 text-[11.5px] font-medium text-silver-200 transition hover:bg-white/[0.06] hover:text-white"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" /> WhatsApp
          </a>
          <a
            role="menuitem"
            href={mailHref}
            onClick={() => setOpen(false)}
            className="flex min-h-[36px] items-center gap-2 rounded-lg px-2 text-[11.5px] font-medium text-silver-200 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Mail className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" /> Email
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => void nativeOrCopy()}
            className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-2 text-left text-[11.5px] font-medium text-silver-200 transition hover:bg-white/[0.06] hover:text-white"
          >
            {copied === "more" ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <Share2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            )}
            {copied === "more" ? "Link copied" : "More apps"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronLeft, Loader2, QrCode } from "lucide-react";
import { resolveShortCode, type ShortCodePayload } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

/**
 * Printed QR codes point at `/x/CODE`. The server owns the mapping, so the same
 * table card keeps working when a store renames or moves to another slug.
 */
export function ShortLinkPage({ code }: { code: string }) {
  const [payload, setPayload] = useState<ShortCodePayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const result = await resolveShortCode(code);
        if (!alive) return;
        setPayload(result);
        window.location.replace(result.url);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "This code is not active.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  return (
    <ProductShell maxWidth="max-w-md" label="Opening">
      <div className="mx-auto mt-10 w-full max-w-sm">
        {error ? (
          <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
            <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
            <p className="mt-3 text-[13px] font-semibold text-red-300">Code not found</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
              {error} Ask the staff for a fresh QR, or open the store page directly.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <a
                href="/"
                className="inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-3.5 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Home
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-amber-300">
              <QrCode className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-white">Opening your page…</p>
            <Loader2 className="mx-auto mt-3 h-5 w-5 animate-spin text-amber-400" aria-hidden="true" />
            {payload ? (
              <a
                href={payload.url}
                className="mt-4 inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
              >
                <ChevronLeft className="h-3.5 w-3.5 rotate-180" aria-hidden="true" /> Continue to{" "}
                {payload.store.name}
              </a>
            ) : null}
          </div>
        )}
      </div>
    </ProductShell>
  );
}

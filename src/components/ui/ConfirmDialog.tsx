import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import clsx from "clsx";
import { AlertTriangle } from "lucide-react";

type Options = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type ConfirmApi = { confirm: (options: Options) => Promise<boolean> };
type Pending = Options & { resolve: (ok: boolean) => void };

const ConfirmContext = createContext<ConfirmApi | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);

  const finish = useCallback((ok: boolean) => {
    const current = pendingRef.current;
    setPending(null);
    pendingRef.current = null;
    current?.resolve(ok);
  }, []);

  const confirm = useCallback((options: Options) => {
    // Resolve any stale request before opening a new one.
    pendingRef.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const next = { ...options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const api = useMemo<ConfirmApi>(() => ({ confirm }), [confirm]);

  return (
    <ConfirmContext.Provider value={api}>
      {children}
      {pending ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4" role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-message"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-900 p-5 text-white shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-red-500/10 p-2 text-red-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="confirm-title" className="font-display text-lg font-semibold">{pending.title}</h2>
                <p id="confirm-message" className="mt-1 text-sm text-silver-300">{pending.message}</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                className="rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                onClick={() => finish(false)}
              >
                {pending.cancelLabel || "Cancel"}
              </button>
              <button
                type="button"
                className={clsx(
                  "rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400",
                  pending.danger === false
                    ? "bg-amber-400 text-ink-900 hover:bg-amber-300"
                    : "bg-red-500 text-white hover:bg-red-400"
                )}
                onClick={() => finish(true)}
              >
                {pending.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  );
}

/** Falls back to window.confirm outside a provider, preserving old behaviour. */
export function useConfirm(): ConfirmApi {
  const value = useContext(ConfirmContext);
  if (value) return value;
  return {
    confirm: (options) => Promise.resolve(typeof window === "undefined" ? false : window.confirm(options.message)),
  };
}

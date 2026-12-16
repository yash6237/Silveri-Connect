import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import clsx from "clsx";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
type Toast = { id: number; message: string; kind: Kind };
type ToastApi = {
  toast: (message: string, kind?: Kind) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const toast = useCallback((message: string, kind: Kind = "info") => {
    if (!message) return;
    const id = Date.now() + Math.random();
    setItems((current) => [...current.slice(-3), { id, message, kind }]);
    window.setTimeout(() => {
      setItems((current) => current.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      success: (message: string) => toast(message, "success"),
      error: (message: string) => toast(message, "error"),
    }),
    [toast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(92vw,24rem)] flex-col gap-2" aria-live="polite">
        {items.map((item) => {
          const Icon = item.kind === "success" ? CheckCircle2 : item.kind === "error" ? AlertCircle : Info;
          return (
            <div
              key={item.id}
              role="status"
              className={clsx(
                "pointer-events-auto flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm shadow-lg backdrop-blur",
                item.kind === "success"
                  ? "border-emerald-400/30 bg-emerald-950/90 text-emerald-100"
                  : item.kind === "error"
                    ? "border-red-400/30 bg-red-950/90 text-red-100"
                    : "border-amber-400/30 bg-ink-900/95 text-white"
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{item.message}</span>
              <button
                type="button"
                className="rounded p-0.5 opacity-70 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                aria-label="Dismiss notification"
                onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

/** Falls back to a no-op outside a provider so existing panels stay safe. */
export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (value) return value;
  return {
    toast: () => undefined,
    success: () => undefined,
    error: () => undefined,
  };
}

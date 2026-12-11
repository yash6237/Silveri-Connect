import { useState } from "react";
import clsx from "clsx";
import { QRCodeCanvas } from "qrcode.react";
import { Check, Copy, Download, QrCode } from "lucide-react";
import {
  copyText,
  menuLink,
  queueLink,
  reviewQrLink,
  type Restaurant,
} from "../../lib/app-api";

type Purpose = "review" | "menu" | "queue";

const PURPOSE_LABEL: Record<Purpose, string> = {
  review: "Review",
  menu: "Digital menu",
  queue: "Waiting queue",
};

const PURPOSE_CLASS: Record<Purpose, string> = {
  review: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  menu: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  queue: "border-sky-500/30 bg-sky-500/10 text-sky-200",
};

function canvasId(businessId: string, key: string): string {
  return `qr-bundle-${businessId}-${key}`.replace(/[^A-Za-z0-9_-]/g, "-");
}

function downloadQr(id: string, name: string) {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = `${name.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-qr.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

type QrItem = {
  key: string;
  label: string;
  purpose: Purpose;
  url: string;
};

function bundleItems(business: Restaurant): QrItem[] {
  const storeRef = business.storeCode || business.slug;
  const modules = business.modules ?? { review: true, menu: true, queue: false };
  const items: QrItem[] = [];

  for (const qr of business.qrs ?? []) {
    const purpose: Purpose = qr.purpose === "menu" ? "menu" : qr.purpose === "queue" ? "queue" : "review";
    const url =
      purpose === "menu"
        ? menuLink(storeRef)
        : purpose === "queue"
          ? queueLink(storeRef)
          : reviewQrLink(storeRef, business.id, qr.id);
    items.push({ key: qr.id, label: qr.label || PURPOSE_LABEL[purpose], purpose, url });
  }

  const covered = new Set(items.map((item) => item.purpose));
  if (modules.review && !covered.has("review")) {
    items.unshift({
      key: "default-review",
      label: "Main review QR",
      purpose: "review",
      url: reviewQrLink(storeRef, business.id, ""),
    });
  }
  if (modules.menu && !covered.has("menu")) {
    items.push({ key: "default-menu", label: "Digital menu QR", purpose: "menu", url: menuLink(storeRef) });
  }
  if (modules.queue && !covered.has("queue")) {
    items.push({ key: "default-queue", label: "Waiting queue QR", purpose: "queue", url: queueLink(storeRef) });
  }

  return items;
}

/**
 * Every QR card for one outlet with copy + PNG download. Shared by the admin
 * Client Profile and the owner Profile tab so both roles see the same bundle.
 */
export function QrBundle({ business }: { business: Restaurant }) {
  const [copied, setCopied] = useState("");
  const items = bundleItems(business);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-5 text-center">
        <QrCode className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
        <p className="mt-2 text-[12px] text-silver-500">
          No modules are enabled for this business, so there are no QR cards yet.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => {
        const id = canvasId(business.id, item.key);
        return (
          <div
            key={item.key}
            className="flex flex-col rounded-2xl border border-white/10 bg-ink-950/50 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[12px] font-semibold text-white">{item.label}</p>
              <span
                className={clsx(
                  "shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide",
                  PURPOSE_CLASS[item.purpose]
                )}
              >
                {item.purpose}
              </span>
            </div>

            <div className="mt-3 flex justify-center rounded-xl border border-white/10 bg-white p-2.5">
              <QRCodeCanvas
                id={id}
                value={item.url}
                size={512}
                level="M"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#080604"
                className="block"
                style={{ width: 136, height: 136 }}
              />
            </div>

            <p className="mt-2 break-all text-[10px] leading-relaxed text-silver-500">{item.url}</p>

            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void copyText(item.url).then((ok) => {
                    if (!ok) return;
                    setCopied(item.key);
                    window.setTimeout(() => setCopied(""), 1800);
                  });
                }}
                className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
              >
                {copied === item.key ? (
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                {copied === item.key ? "Copied" : "Copy link"}
              </button>
              <button
                type="button"
                onClick={() => downloadQr(id, `${business.name} ${item.label}`)}
                className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg bg-white px-2 text-[10.5px] font-bold text-ink-950 transition hover:bg-neutral-200"
              >
                <Download className="h-3 w-3" aria-hidden="true" /> PNG
              </button>
            </div>
            <p className="mt-1.5 text-[9.5px] text-silver-600">
              {item.purpose === "review" ? "Scan" : "Opens"} · tracked in analytics
            </p>
          </div>
        );
      })}
    </div>
  );
}

import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { QRCodeCanvas } from "qrcode.react";
import { Check, Copy, Download, ExternalLink, Plus } from "lucide-react";
import {
  copyText,
  menuLink,
  ownerLink,
  queueLink,
  reviewQrLink,
  rewardLink,
  type Restaurant,
} from "../../../lib/app-api";
import { LinkShareActions } from "../LinkShareActions";

export type LinkProduct = "review" | "menu" | "queue" | "rewards";
type QrPurpose = "review" | "menu" | "queue";

const PRODUCTS: Array<{ id: LinkProduct; tab: string; label: string }> = [
  { id: "review", tab: "Review", label: "User review page" },
  { id: "menu", tab: "Menu", label: "User menu page" },
  { id: "queue", tab: "Queue", label: "User queue page" },
  { id: "rewards", tab: "Reward", label: "User reward page" },
];

function pageUrl(business: Restaurant, product: LinkProduct, qrId = ""): string {
  const ref = business.storeCode || business.slug;
  if (product === "menu") return menuLink(ref);
  if (product === "queue") return queueLink(ref);
  if (product === "rewards") return rewardLink(ref);
  return reviewQrLink(ref, business.id, qrId);
}

/** Links and QR actions of one business. `scope` limits it to one product. */
export function BusinessLinks({
  business,
  scope,
  busy,
  onAddQr,
}: {
  business: Restaurant;
  scope: LinkProduct | null;
  busy: boolean;
  onAddQr: (label: string, purpose: QrPurpose) => Promise<boolean>;
}) {
  const modules = business.modules as Partial<Record<LinkProduct, boolean>> | undefined;
  const products = PRODUCTS.filter(
    (item) => modules?.[item.id] && (!scope || item.id === scope)
  );
  const [tab, setTab] = useState<LinkProduct | "">("");
  const [name, setName] = useState("");
  const product = products.find((item) => item.id === tab) ?? products[0];

  const qrs = product
    ? (business.qrs ?? []).filter((qr) => (qr.purpose ?? "review") === product.id)
    : [];
  const rows = product
    ? qrs.length
      ? qrs.map((qr) => ({
          id: qr.id,
          // The QR made with the business was called "Login page" in old data.
          name: !qr.label || qr.label === "Login page" ? "Main QR" : qr.label,
          url: pageUrl(business, product.id, qr.id),
        }))
      : [{ id: `main-${product.id}`, name: "Main QR", url: pageUrl(business, product.id) }]
    : [];

  const add = async () => {
    if (!product || product.id === "rewards" || !name.trim()) return;
    if (await onAddQr(name.trim(), product.id)) setName("");
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="space-y-3">
        {business.ownerToken && !scope ? (
          <LinkGroup title="Owner">
            <LinkRow
              label="Owner login link"
              hint={business.owner?.email}
              url={ownerLink(business.ownerToken)}
              title={`${business.name} · Owner login`}
              text={`Owner login for ${business.name}. Keep this link private.`}
            />
          </LinkGroup>
        ) : null}
        <LinkGroup title="User pages">
          {products.length ? (
            products.map((item) => (
              <LinkRow
                key={item.id}
                label={item.label}
                url={pageUrl(business, item.id)}
                title={`${business.name} · ${item.label}`}
                text={`${item.label} of ${business.name}`}
              />
            ))
          ) : (
            <p className="px-1 py-2 text-[11.5px] text-silver-500">No product is on for this business.</p>
          )}
        </LinkGroup>
      </div>

      {product ? (
        <LinkGroup
          title="QR codes"
          aside={
            products.length > 1 ? (
              <div className="flex rounded-lg border border-white/10 bg-ink-950/60 p-0.5">
                {products.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    aria-pressed={product.id === item.id}
                    className={clsx(
                      "min-h-[28px] rounded-md px-2.5 text-[10.5px] font-semibold transition",
                      product.id === item.id
                        ? "bg-amber-500 text-ink-950"
                        : "text-silver-400 hover:text-silver-200"
                    )}
                  >
                    {item.tab}
                  </button>
                ))}
              </div>
            ) : null
          }
        >
          {rows.map((row) => (
            <QrRow key={row.id} business={business} {...row} />
          ))}
          {product.id !== "rewards" ? (
            <form
              className="flex gap-1.5 pt-1"
              onSubmit={(event) => {
                event.preventDefault();
                void add();
              }}
            >
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                aria-label="New QR name"
                placeholder="Table 1"
                className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/80 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/15 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add QR
              </button>
            </form>
          ) : null}
        </LinkGroup>
      ) : null}
    </div>
  );
}

function LinkGroup({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="h-fit rounded-xl border border-white/10 bg-ink-950/40 p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">{title}</h3>
        {aside}
      </div>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

function LinkRow({
  label,
  hint,
  url,
  title,
  text,
}: {
  label: string;
  hint?: string;
  url: string;
  title: string;
  text: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.07] px-2.5 py-2">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-[12px] font-semibold text-white">{label}</p>
        {hint ? <p className="truncate text-[10.5px] text-silver-500">{hint}</p> : null}
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 hover:text-amber-300"
      >
        <ExternalLink className="h-3 w-3" aria-hidden="true" /> Open
      </a>
      <LinkShareActions url={url} title={title} text={text} />
    </div>
  );
}

const QR_BUTTON =
  "inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 hover:text-amber-300";

function QrRow({ business, id, name, url }: { business: Restaurant; id: string; name: string; url: string }) {
  const [note, setNote] = useState("");
  const canvasId = `qr-${business.id}-${id}`;
  const canvas = () => document.getElementById(canvasId) as HTMLCanvasElement | null;

  const flash = (message: string) => {
    setNote(message);
    window.setTimeout(() => setNote(""), 2600);
  };

  const copyImage = async () => {
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const node = canvas();
        if (!node) reject(new Error("QR is not ready."));
        else node.toBlob((value) => (value ? resolve(value) : reject(new Error("QR is not ready."))), "image/png");
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flash("QR code copied");
    } catch {
      // Some browsers cannot put an image on the clipboard.
      flash((await copyText(url)) ? "This browser can't copy images, so the link was copied" : "Could not copy");
    }
  };

  const download = () => {
    const node = canvas();
    if (!node) return;
    const link = document.createElement("a");
    link.download = `${`${business.name} ${name}`.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-qr.png`;
    link.href = node.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="rounded-lg border border-white/[0.07] px-2.5 py-2" data-qr-row>
      <QRCodeCanvas
        id={canvasId}
        value={url}
        size={1024}
        level="M"
        marginSize={2}
        bgColor="#ffffff"
        fgColor="#080604"
        style={{ display: "none" }}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="min-w-0 flex-1 basis-24 truncate text-[12px] font-semibold text-white">{name}</p>
        <button type="button" onClick={() => void copyImage()} className={QR_BUTTON}>
          <Copy className="h-3 w-3" aria-hidden="true" /> Copy QR code
        </button>
        <button type="button" onClick={download} className={QR_BUTTON}>
          <Download className="h-3 w-3" aria-hidden="true" /> Download QR code
        </button>
        <LinkShareActions url={url} title={`${business.name} · ${name}`} text={name} showCopy={false} />
      </div>
      {note ? (
        <p role="status" className="mt-1.5 flex items-center gap-1 text-[10.5px] text-emerald-300">
          <Check className="h-3 w-3" aria-hidden="true" /> {note}
        </p>
      ) : null}
    </div>
  );
}

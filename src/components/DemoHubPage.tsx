import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  LayoutDashboard,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
  Store,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { ProductShell } from "./product/ProductShell";
import { usePageMeta } from "../lib/meta";

type Health = {
  ok?: boolean;
  service?: string;
  storage?: string;
  adminConfigured?: boolean;
  aiConfigured?: boolean;
  queueOtp?: string;
  queueNotifications?: string[];
};

type DemoCard = {
  title: string;
  href: string;
  icon: typeof QrCode;
  body: string;
  tag: string;
  demo: boolean;
  featured?: boolean;
};

const DEMOS: DemoCard[] = [
  {
    title: "Search the directory",
    href: "/find",
    icon: Search,
    body: "Type a brand, an outlet, an area or a city. You get the chain first, then its outlets, and each outlet's real score — or No ratings yet.",
    tag: "Brand → outlet → rating",
    demo: false,
  },
  {
    title: "Multi-store chain",
    href: "/b/silveri-demo-kitchen",
    icon: Store,
    body: "One brand, three outlets. Open the finder, pick an outlet and every link keeps its own store code — the page always shows which store you are on.",
    tag: "3 outlets · 1 brand",
    demo: false,
    featured: true,
  },
  {
    title: "QR reviews",
    href: "/review/silveri-demo?qr=demo",
    icon: QrCode,
    body: "1–2★ keeps the feedback private, 3–5★ hands over a ready-to-edit draft and the Google button.",
    tag: "No login needed",
    demo: true,
  },
  {
    title: "Digital menu",
    href: "/menu/silveri-demo",
    icon: UtensilsCrossed,
    body: "A customer scans one QR and gets a clean mobile menu. Owners edit sections, items and photos.",
    tag: "No login needed",
    demo: true,
  },
  {
    title: "Queue with OTP",
    href: "/queue/silveri-demo",
    icon: Users,
    body: "Verify the number, get a token, watch the live position. In demo mode the code appears on screen.",
    tag: "Code shown on screen",
    demo: true,
  },
  {
    title: "Admin console",
    href: "/admin",
    icon: ShieldCheck,
    body: "Every business, analytics events, review texts and a QR per purpose — one control room.",
    tag: "Password protected",
    demo: false,
  },
  {
    title: "Owner console",
    href: "/owner/login",
    icon: LayoutDashboard,
    body: "A scoped dashboard for one business: overview, texts, menu manager and the queue.",
    tag: "Email + password",
    demo: false,
  },
  {
    title: "Health endpoint",
    href: "/api/health",
    icon: Activity,
    body: "The raw JSON behind the status strip below — storage, OTP mode and notification channels.",
    tag: "JSON",
    demo: false,
  },
];

const CHANNEL_LABEL: Record<string, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  webhook: "Webhook",
  telegram: "Telegram",
};

function StatusPill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={
        ok
          ? "inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200"
          : "inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-400/[0.08] px-2.5 py-1 text-[10.5px] font-semibold text-rose-200"
      }
    >
      <span className={ok ? "h-1.5 w-1.5 rounded-full bg-emerald-300" : "h-1.5 w-1.5 rounded-full bg-rose-300"} />
      {label}
    </span>
  );
}

export function DemoHubPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);

  usePageMeta({
    title: "Live demo | Silveri Connect",
    description:
      "Try the whole thing: a demo chain with three outlets, the review flow, a live menu, a queue, and both the admin and owner consoles. No sign-up, no SMS.",
    path: "/demo",
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("bad status"))))
      .then((data: Health) => {
        if (!cancelled) setHealth(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const channels = health?.queueNotifications ?? [];

  return (
    <ProductShell maxWidth="max-w-4xl" label="Live demo">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
          <QrCode className="h-3 w-3" aria-hidden="true" /> Live demo
        </p>
        <h1 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[30px]">
          Try every flow — no setup needed.
        </h1>
        <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-silver-400">
          Every card opens a real flow. Anything you do on a demo business is not saved — no
          analytics, no feedback, no token. The admin and owner consoles ask for their own login.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {failed ? (
            <StatusPill label="API unreachable" ok={false} />
          ) : health ? (
            <>
              <StatusPill label={`API ${health.ok ? "ok" : "down"}`} ok={Boolean(health.ok)} />
              <StatusPill label={`Storage: ${health.storage || "?"}`} ok={Boolean(health.storage)} />
              <StatusPill label="Admin" ok={Boolean(health.adminConfigured)} />
              <StatusPill label="AI" ok={Boolean(health.aiConfigured)} />
              <StatusPill label={`OTP: ${health.queueOtp || "?"}`} ok={(health.queueOtp || "off") !== "off"} />
              <StatusPill
                label={
                  channels.length
                    ? `Alerts: ${channels.map((c) => CHANNEL_LABEL[c] || c).join(", ")}`
                    : "Alerts: off"
                }
                ok={channels.length > 0}
              />
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-silver-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Checking live status…
            </span>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {DEMOS.map((demo) => (
          <a
            key={demo.title}
            href={demo.href}
            target={demo.href.startsWith("/api/") ? "_blank" : undefined}
            rel={demo.href.startsWith("/api/") ? "noopener noreferrer" : undefined}
            className={`group flex flex-col rounded-2xl border p-4 transition ${
              demo.featured
                ? "border-amber-500/50 bg-amber-500/[0.06] ring-1 ring-amber-500/20 hover:border-amber-500/70 hover:bg-amber-500/[0.09]"
                : "border-white/[0.08] bg-ink-900/70 hover:border-amber-500/30 hover:bg-ink-900"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
                <demo.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="flex items-center gap-1.5">
                {demo.featured ? (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-ink-950">
                    Start here
                  </span>
                ) : null}
                {demo.demo ? (
                  <span className="rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-amber-300">
                    Demo
                  </span>
                ) : null}
                <ArrowUpRight
                  className="h-4 w-4 text-silver-600 transition group-hover:text-amber-300"
                  aria-hidden="true"
                />
              </div>
            </div>
            <h2 className="mt-3 text-[14px] font-semibold text-white">{demo.title}</h2>
            <p className="mt-1 flex-1 text-[12px] leading-relaxed text-silver-400">{demo.body}</p>
            <span className="mt-3 inline-flex w-fit rounded-md border border-white/10 bg-white/[0.02] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              {demo.tag}
            </span>
          </a>
        ))}
      </div>

      <section className="mt-6 rounded-2xl border border-white/[0.08] bg-ink-900/60 p-5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <h2 className="text-[14px] font-semibold text-white">Notifications, in plain words</h2>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-silver-400">
          OTP and turn alerts are both pluggable. For SMS: Fast2SMS, Twilio or a webhook; for
          WhatsApp: Meta or a webhook. A turn alert only goes out when a channel is chosen in{" "}
          <code>QUEUE_NOTIFY_CHANNEL</code> — by default webhook and Telegram, so dropping in keys
          never starts a bill on its own.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">OTP message</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-silver-300">
              {`${"Silveri Demo Café"} · Your verification code is 482913. It expires in 5 minutes.`}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Turn alert</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-silver-300">
              Token 4, it is almost your turn. Please come to the counter — Silveri Demo Café.
            </p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-silver-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          Live channels show in the status strip above, straight from /api/health.
        </p>
      </section>

      <p className="mt-6 text-center text-[10.5px] leading-relaxed text-silver-600">
        Demo data is built in memory on every request, so a refresh puts the queue back at token 4 —
        that is deliberate.
      </p>
    </ProductShell>
  );
}

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  LayoutDashboard,
  Loader2,
  QrCode,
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
};

type DemoFlow = {
  title: string;
  icon: typeof QrCode;
  tag: string;
  customer: { body: string; href: string; cta: string };
  owner: { body: string; href: string; cta: string };
  steps: string[];
};

const FLOWS: DemoFlow[] = [
  {
    title: "AI Review (QR review)",
    icon: QrCode,
    tag: "Product 1",
    customer: {
      body: "Customer QR scan karta hai, rating deta hai, ready draft milta hai — Google pe post.",
      href: "/review/silveri-demo?qr=demo",
      cta: "Customer view dekho",
    },
    owner: {
      body: "Owner console me review texts, ratings aur feedback dekhta/manage karta hai.",
      href: "/owner/login",
      cta: "Owner view dekho",
    },
    steps: [
      "Customer side: rating choose karo (1–5).",
      "3–5★ pe draft edit karo aur Google button dabao; 1–2★ pe private feedback jaata hai.",
      "Owner side: login karke Reviews/Customers me wahi data dekho.",
    ],
  },
  {
    title: "Digital QR Menu",
    icon: UtensilsCrossed,
    tag: "Product 2",
    customer: {
      body: "Customer QR scan karke mobile menu dekhta hai — no app.",
      href: "/menu/silveri-demo",
      cta: "Customer menu dekho",
    },
    owner: {
      body: "Owner Menu Manager me section/item add karta hai, price/photo dalta hai, Save karta hai.",
      href: "/owner/login",
      cta: "Menu kaise dale (owner)",
    },
    steps: [
      "Owner login → Digital Menu tab.",
      "“Add section” dabao, phir “Add item” me naam/price/photo daalo.",
      "Save menu dabao — customer link pe turant dikhega.",
    ],
  },
  {
    title: "Digital Rewards",
    icon: Store,
    tag: "Product 3",
    customer: {
      body: "Customer repeat visit pe reward/stamp collect karta hai (demo).",
      href: "/review/silveri-demo?qr=demo",
      cta: "Demo flow dekho",
    },
    owner: {
      body: "Admin/owner side me reward setup aur customer visits ka record (demo setup).",
      href: "/admin",
      cta: "Admin view dekho",
    },
    steps: [
      "Admin login → business/plan me Rewards enable.",
      "Owner apne regular customers ko reward offer karta hai.",
      "Demo me ye sample flow hai — real stamp data next config me connect hota hai.",
    ],
  },
  {
    title: "Waiting Queue",
    icon: Users,
    tag: "Product 4",
    customer: {
      body: "Customer QR scan karke number verify karta hai, token milta hai, live position dikhti hai.",
      href: "/queue/silveri-demo",
      cta: "Customer queue dekho",
    },
    owner: {
      body: "Owner/Staff console se Next/Done/Skip karte hain — customer screen auto update hoti hai.",
      href: "/owner/login",
      cta: "Queue manage karo (owner)",
    },
    steps: [
      "Customer side: naam/number daalo, demo code screen pe dikhega, token lo.",
      "Owner login → Waiting Queue tab → Next/Done/Skip.",
      "Customer page pe position live badlegi.",
    ],
  },
];

const CONSOLES = [
  {
    title: "Owner console (client)",
    href: "/owner/login",
    icon: LayoutDashboard,
    body: "Business owner ka dashboard: reviews, menu, queue, customers, profile. Demo login: demo@silveri.menu / silveri123",
    tag: "demo@silveri.menu",
  },
  {
    title: "Admin console",
    href: "/admin",
    icon: ShieldCheck,
    body: "Super admin: saare businesses, plans, signups, reviews, users, QR. Admin password aapke paas hai (demo/local me 1234).",
    tag: "Admin demo",
  },
];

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

  return (
    <ProductShell maxWidth="max-w-5xl" label="Live demo">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
          <QrCode className="h-3 w-3" aria-hidden="true" /> Live demo — client ko dikhane ke liye
        </p>
        <h1 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[30px]">
          Har product ka demo — customer view bhi, owner/admin view bhi.
        </h1>
        <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-silver-400">
          Neeche har card me 2 button hain: <span className="text-silver-200">Customer jaisa dikhega</span> aur{" "}
          <span className="text-silver-200">Owner/Admin kaise karega</span>. Demo data sample hai — real
          data save nahi hota. Is page ko screen-share karke step-by-step samjhao.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {failed ? (
            <StatusPill label="API unreachable" ok={false} />
          ) : health ? (
            <>
              <StatusPill label={`API ${health.ok ? "ok" : "down"}`} ok={Boolean(health.ok)} />
              <StatusPill label="Demo mode: nothing saved" ok />
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-silver-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Checking live status…
            </span>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        {FLOWS.map((flow) => {
          const Icon = flow.icon;
          return (
            <section key={flow.title} className="rounded-2xl border border-white/[0.08] bg-ink-900/70 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-amber-300">{flow.tag}</p>
                    <h2 className="text-[14px] font-semibold text-white">{flow.title}</h2>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Customer ko aisa dikhega</p>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">{flow.customer.body}</p>
                  <a href={flow.customer.href} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400">
                    {flow.customer.cta} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Owner/Admin kaise karega</p>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">{flow.owner.body}</p>
                  <a href={flow.owner.href} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300">
                    {flow.owner.cta} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Explain kaise karo (steps)</p>
                <ol className="mt-2 space-y-1.5">
                  {flow.steps.map((step, i) => (
                    <li key={step} className="flex gap-2 text-[11.5px] leading-relaxed text-silver-400">
                      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-amber-500/15 text-[9px] font-bold text-amber-300">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {CONSOLES.map((item) => (
          <a key={item.title} href={item.href} className="group rounded-2xl border border-white/[0.08] bg-ink-900/70 p-4 transition hover:border-amber-500/30">
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
                <item.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="rounded-md border border-white/10 bg-white/[0.02] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">{item.tag}</span>
            </div>
            <h2 className="mt-3 text-[14px] font-semibold text-white">{item.title}</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-silver-400">{item.body}</p>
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
          Example alert text. The demo never sends it; live stores send turn alerts once an SMS,
          WhatsApp, Telegram or webhook channel is configured.
        </p>
      </section>

      <p className="mt-6 text-center text-[10.5px] leading-relaxed text-silver-600">
        Demo data is built in memory on every request, so a refresh puts the queue back at token 4 —
        that is deliberate.
      </p>
    </ProductShell>
  );
}

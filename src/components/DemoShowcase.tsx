import type { ReactNode } from "react";
import { ArrowRight, Bell, QrCode, ShieldQuestion, UtensilsCrossed } from "lucide-react";
import { Badge, Reveal, Section, SectionHead } from "./ui";

const DEMO_LINKS = {
  menu: "/menu/silveri-demo",
  queue: "/queue/silveri-demo",
  all: "/demo",
};

function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto w-full max-w-[248px] rounded-[2rem] border border-white/[0.12] bg-ink-950 p-2 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
      <div className="overflow-hidden rounded-[1.6rem] border border-white/[0.06] bg-ink-900">
        <div className="flex h-6 items-center justify-center">
          <span className="h-1.5 w-12 rounded-full bg-white/10" aria-hidden="true" />
        </div>
        <div className="px-3 pb-4">{children}</div>
      </div>
    </div>
  );
}

const MENU_SAMPLE = [
  { name: "Filter Coffee", price: "₹70", note: "Steel tumbler, hot milk" },
  { name: "Masala Chai", price: "₹40", note: "Ginger and cardamom" },
  { name: "Brownie", price: "₹95", note: "With vanilla scoop" },
];

function MenuMock() {
  return (
    <PhoneFrame>
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-ink-950">
          <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[10.5px] font-semibold text-white">Silveri Demo Café</p>
          <p className="truncate text-[8.5px] text-silver-500">Sample menu · nothing saved</p>
        </div>
      </div>

      <p className="mt-3 text-[7.5px] font-semibold uppercase tracking-[0.18em] text-amber-300">
        Coffee &amp; Chai
      </p>
      <div className="mt-1.5 space-y-1.5">
        {MENU_SAMPLE.map((item) => (
          <div
            key={item.name}
            className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5"
          >
            <div className="min-w-0">
              <p className="truncate text-[9.5px] font-semibold text-white">{item.name}</p>
              <p className="truncate text-[8px] text-silver-500">{item.note}</p>
            </div>
            <span className="shrink-0 rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-semibold text-silver-200">
              {item.price}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[7.5px] font-semibold uppercase tracking-[0.18em] text-silver-500">
        Something Sweet
      </p>
      <div className="mt-1 space-y-1">
        {["Gulab Jamun (2 pc)", "Cold Coffee"].map((name, index) => (
          <div key={name} className="flex items-center justify-between gap-2 px-2 py-1">
            <p className="truncate text-[9px] text-silver-300">{name}</p>
            <span className="text-[9px] font-semibold text-silver-400">
              {index === 0 ? "₹70" : "₹110"}
            </span>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-4 h-6 bg-gradient-to-t from-ink-900 to-transparent" />
    </PhoneFrame>
  );
}

function QueueMock() {
  return (
    <PhoneFrame>
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-ink-950">
          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[10.5px] font-semibold text-white">Silveri Demo Café</p>
          <p className="truncate text-[8.5px] text-silver-500">Sample queue · demo code</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.12em] text-silver-500">
            Now serving
          </p>
          <p className="text-[15px] font-bold text-white">1</p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.12em] text-silver-500">
            Waiting
          </p>
          <p className="text-[15px] font-bold text-white">3</p>
        </div>
      </div>

      <p className="mt-3 text-[7px] font-semibold uppercase tracking-[0.14em] text-silver-400">
        Mobile number
      </p>
      <div className="mt-1 rounded-lg border border-white/[0.1] bg-ink-950/70 px-2 py-1.5 text-[9.5px] text-white">
        98765 43210
      </div>

      <p className="mt-2 text-[7px] font-semibold uppercase tracking-[0.14em] text-silver-400">
        Verification code
      </p>
      <div className="mt-1 flex justify-between gap-1">
        {"482913".split("").map((digit, index) => (
          <span
            key={`${digit}-${index}`}
            className="grid h-6 flex-1 place-items-center rounded border border-amber-500/30 bg-amber-500/[0.06] text-[10px] font-bold text-white"
          >
            {digit}
          </span>
        ))}
      </div>
      <p className="mt-1 rounded-md border border-emerald-400/25 bg-emerald-400/[0.08] px-1.5 py-1 text-[7.5px] text-emerald-200">
        Demo mode: code is shown here, no SMS is sent.
      </p>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-2 py-1.5 text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.12em] text-amber-200/80">
            Your token
          </p>
          <p className="text-[15px] font-bold text-white">4</p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.12em] text-silver-500">
            People ahead
          </p>
          <p className="text-[15px] font-bold text-white">3</p>
        </div>
      </div>

      <p className="mt-2 flex items-center justify-center gap-1 rounded-md border border-white/[0.06] bg-white/[0.02] px-1.5 py-1 text-[7.5px] text-silver-400">
        <Bell className="h-2.5 w-2.5" aria-hidden="true" /> Updates itself every 3 seconds
      </p>
    </PhoneFrame>
  );
}

function DemoCard({
  badge,
  title,
  description,
  href,
  cta,
  children,
}: {
  badge: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex flex-col rounded-3xl border border-white/[0.08] bg-ink-900/60 p-4 sm:p-5">
      <span className="absolute right-4 top-4 z-10">
        <Badge tone="amber">Demo</Badge>
      </span>
      <div className="flex items-center gap-2 pr-16">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-amber-300">
          {badge === "Menu" ? (
            <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          ) : (
            <QrCode className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-silver-500">
            {badge} demo
          </p>
          <h3 className="text-[15px] font-semibold text-white">{title}</h3>
        </div>
      </div>

      <p className="mt-2 text-[12px] leading-relaxed text-silver-400">{description}</p>

      <div className="relative mt-4 flex-1">{children}</div>

      <a
        href={href}
        className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 transition hover:bg-amber-400"
      >
        {cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
      <p className="mt-2 text-center text-[10px] text-silver-600">
        Sample data — kuch bhi save nahi hota.
      </p>
    </div>
  );
}

export function DemoShowcase() {
  return (
    <Section id="live-demo" ariaLabel="Menu and queue demos">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Live demo"
              title={
                <>
                  Menu aur OTP, <span className="text-amber-300">chalte hue dekho.</span>
                </>
              }
              description="Yahan sab kuch sample data hai — asli customer ka nahi. Neeche wale buttons se poora demo khulta hai, jahan bhi Demo likha hai samajh lo wo dummy hai."
            />
            <a
              href={DEMO_LINKS.all}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-[11.5px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
            >
              <ShieldQuestion className="h-3.5 w-3.5" aria-hidden="true" /> Sab demos ek jagah
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Reveal>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <Reveal delay={0.05}>
            <DemoCard
              badge="Menu"
              title="Digital menu preview"
              description="Customer QR scan karta hai aur seedha yeh menu khulta hai. Owner yahi sections, items aur photos dashboard se badalta hai."
              href={DEMO_LINKS.menu}
              cta="Open menu demo"
            >
              <MenuMock />
            </DemoCard>
          </Reveal>

          <Reveal delay={0.1}>
            <DemoCard
              badge="OTP"
              title="Queue + OTP preview"
              description="Number daalo, 6-digit code verify karo, token lo. Demo me code screen pe hi dikhta hai — asli SMS sirf live business pe jaata hai."
              href={DEMO_LINKS.queue}
              cta="Open OTP demo"
            >
              <QueueMock />
            </DemoCard>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}

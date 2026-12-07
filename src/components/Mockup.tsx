import clsx from "clsx";
import {
  CalendarCheck,
  Check,
  Gift,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  Nfc,
  Phone,
  Sparkles,
  Star,
} from "lucide-react";

const qrPattern = [
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
  [1, 0, 1, 0, 0, 0, 1, 0, 1],
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
  [0, 0, 0, 1, 0, 1, 0, 0, 0],
  [1, 0, 1, 0, 1, 0, 1, 0, 1],
  [0, 0, 0, 1, 0, 1, 0, 0, 0],
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
  [1, 0, 1, 0, 0, 0, 1, 0, 1],
  [1, 1, 1, 0, 1, 0, 1, 1, 1],
];

const menuItems = [
  { name: "Masala Pasta", price: "₹220" },
  { name: "Cold Coffee", price: "₹120" },
  { name: "Paneer Wrap", price: "₹180" },
];

const slots = ["10:00", "11:30", "12:15", "3:00", "4:30", "6:00"];

function ReviewMockup() {
  return (
    <div className="rounded-xl border border-white/10 bg-ink-800/90 p-3 shadow-inner-line">
      <div className="flex items-center gap-2">
        <div className="grid h-7 w-7 place-items-center rounded-full bg-silver-300 text-[9px] font-bold text-ink-950">
          AR
        </div>
        <div className="flex-1">
          <div className="h-1.5 w-20 rounded-full bg-white/25" />
          <div className="mt-1 h-1 w-12 rounded-full bg-white/10" />
        </div>
        <div className="flex gap-0.5 text-amber-400">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="h-2.5 w-2.5 fill-current" />
          ))}
        </div>
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-silver-300">
        "Loved the pasta and the service was quick. Coming back!"
      </p>
      <div className="mt-3 flex items-center justify-between">
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[9px] text-silver-400">
          AI draft
        </span>
        <span className="rounded-md bg-amber-500 px-2 py-1 text-[9px] font-bold text-ink-950">
          Post to Google
        </span>
      </div>
    </div>
  );
}

function FilterMockup() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
          <Star className="h-3 w-3 fill-current" /> 5★ happy
        </span>
        <span className="text-[9px] text-emerald-300">Google →</span>
      </div>
      <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-silver-300">
          <MessageCircle className="h-3 w-3" /> 2★ unhappy
        </span>
        <span className="text-[9px] text-silver-400">Private inbox →</span>
      </div>
      <div className="rounded-lg border border-white/10 bg-ink-800 px-2.5 py-2">
        <div className="h-1.5 w-24 rounded-full bg-white/[0.15]" />
        <div className="mt-1.5 h-1.5 w-32 rounded-full bg-white/10" />
      </div>
    </div>
  );
}

function MenuMockup() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-white">Café Silveri</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[8px] text-silver-300">Menu</span>
      </div>
      <div className="mt-2 space-y-1.5">
        {menuItems.map((item) => (
          <div key={item.name} className="flex items-center justify-between rounded-md bg-white/[0.03] px-2 py-1.5">
            <span className="text-[9px] text-silver-300">{item.name}</span>
            <span className="text-[9px] font-semibold text-silver-200">{item.price}</span>
          </div>
        ))}
      </div>
      <div className="mt-auto flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/90 py-1.5 text-[9px] font-bold text-emerald-950">
        <MessageCircle className="h-3 w-3" /> Order on WhatsApp
      </div>
    </div>
  );
}

function LoyaltyMockup() {
  return (
    <div className="rounded-xl border border-white/10 bg-ink-800 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-white">Silveri Rewards</span>
        <Gift className="h-3.5 w-3.5 text-amber-400" />
      </div>
      <div className="mt-2 grid grid-cols-6 gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className={clsx(
              "grid aspect-square place-items-center rounded-full border",
              i < 4
                ? "border-amber-500/40 bg-amber-500/[0.15] text-amber-300"
                : "border-white/10 bg-white/[0.03] text-white/20"
            )}
          >
            <Star className="h-2.5 w-2.5 fill-current" />
          </div>
        ))}
      </div>
      <p className="mt-2 text-[9px] text-silver-400">2 more stamps for a free coffee</p>
    </div>
  );
}

function QueueMockup() {
  return (
    <div className="rounded-xl border border-white/10 bg-ink-800 p-3 text-center">
      <span className="text-[8px] uppercase tracking-widest text-silver-500">Your token</span>
      <div className="font-display text-2xl font-bold text-white">A-24</div>
      <div className="mt-1 text-[9px] text-silver-400">~12 min wait</div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-2/3 rounded-full bg-amber-500" />
      </div>
      <div className="mt-2 inline-flex items-center gap-1 rounded bg-emerald-400/10 px-1.5 py-0.5 text-[8px] text-emerald-300">
        <Check className="h-2.5 w-2.5" /> SMS sent
      </div>
    </div>
  );
}

function AppointmentMockup() {
  return (
    <div className="rounded-xl border border-white/10 bg-ink-800 p-3">
      <div className="flex items-center justify-between text-[9px] text-silver-400">
        <span>Today</span>
        <CalendarCheck className="h-3 w-3 text-amber-400" />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {slots.map((time, i) => (
          <div
            key={time}
            className={clsx(
              "rounded-md border py-1 text-center text-[8px]",
              i === 4
                ? "border-amber-500/50 bg-amber-500 font-bold text-ink-950"
                : "border-white/10 bg-white/[0.03] text-silver-300"
            )}
          >
            {time}
          </div>
        ))}
      </div>
      <div className="mt-2 rounded-md bg-silver-200 py-1 text-center text-[8px] font-bold text-ink-950">
        Book 4:30 PM
      </div>
    </div>
  );
}

function ReplyMockup() {
  return (
    <div className="space-y-2">
      <div className="rounded-xl rounded-tl-sm border border-white/10 bg-white/[0.04] p-2">
        <div className="text-[8px] text-silver-500">Customer review</div>
        <p className="mt-1 text-[9px] text-silver-300">"Great food but the wait was long."</p>
      </div>
      <div className="rounded-xl rounded-tr-sm border border-amber-500/20 bg-amber-500/[0.08] p-2">
        <div className="flex items-center gap-1 text-[8px] text-amber-300">
          <Sparkles className="h-2.5 w-2.5" /> AI reply · Positive
        </div>
        <p className="mt-1 text-[9px] text-silver-200">
          "Thank you! We're working on faster service..."
        </p>
      </div>
    </div>
  );
}

function ProfileMockup() {
  return (
    <div className="flex h-full flex-col items-center rounded-xl border border-white/10 bg-ink-800 p-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-silver-200 to-silver-500 text-[10px] font-bold text-ink-950">
        AM
      </div>
      <div className="mt-1.5 text-[9px] font-semibold text-white">Aarav Mehta</div>
      <div className="text-[7px] text-silver-500">Silveri Studio</div>
      <div className="mt-2 w-full space-y-1">
        <div className="flex items-center gap-1.5 rounded bg-white/[0.04] px-1.5 py-1 text-[8px] text-silver-300">
          <Phone className="h-2.5 w-2.5 text-silver-400" /> Call
        </div>
        <div className="flex items-center gap-1.5 rounded bg-white/[0.04] px-1.5 py-1 text-[8px] text-silver-300">
          <MapPin className="h-2.5 w-2.5 text-silver-400" /> Directions
        </div>
        <div className="flex items-center gap-1.5 rounded bg-white/[0.04] px-1.5 py-1 text-[8px] text-silver-300">
          <Instagram className="h-2.5 w-2.5 text-silver-400" /> Instagram
        </div>
        <div className="flex items-center gap-1.5 rounded bg-white/[0.04] px-1.5 py-1 text-[8px] text-silver-300">
          <Globe className="h-2.5 w-2.5 text-silver-400" /> Website
        </div>
      </div>
    </div>
  );
}

function QrMockup() {
  return (
    <div className="flex h-full flex-col items-center justify-center">
      <div className="grid grid-cols-9 gap-[2px] rounded-lg border border-white/10 bg-ink-800 p-2">
        {qrPattern.flat().map((cell, i) => (
          <div
            key={i}
            className={clsx("h-1.5 w-1.5 rounded-[1px]", cell ? "bg-silver-100" : "bg-transparent")}
          />
        ))}
      </div>
      <div className="mt-2 text-[8px] text-silver-400">Scan to open menu</div>
    </div>
  );
}

function NfcMockup() {
  return (
    <div className="relative flex h-full items-center justify-center">
      <div className="absolute h-24 w-36 -rotate-6 rounded-xl border border-white/20 bg-gradient-to-br from-silver-100 via-silver-300 to-silver-500 p-2.5 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="text-[7px] font-bold tracking-widest text-ink-900">SILVERI</span>
          <Nfc className="h-3 w-3 text-ink-900" />
        </div>
        <div className="mt-8 text-[6px] font-semibold uppercase tracking-widest text-ink-800/70">
          Tap to connect
        </div>
      </div>
      <div className="absolute h-24 w-36 translate-x-4 translate-y-3 rotate-6 rounded-xl border border-white/10 bg-ink-700 p-2.5 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="text-[7px] font-bold tracking-widest text-amber-400">SILVERI</span>
          <Nfc className="h-3 w-3 text-silver-300" />
        </div>
        <div className="mt-8 text-[6px] font-semibold uppercase tracking-widest text-silver-500">
          Review card
        </div>
      </div>
    </div>
  );
}

function renderMockup(kind: string) {
  switch (kind) {
    case "review":
      return <ReviewMockup />;
    case "filter":
      return <FilterMockup />;
    case "menu":
      return <MenuMockup />;
    case "loyalty":
      return <LoyaltyMockup />;
    case "queue":
      return <QueueMockup />;
    case "appointment":
      return <AppointmentMockup />;
    case "reply":
      return <ReplyMockup />;
    case "profile":
      return <ProfileMockup />;
    case "qr":
      return <QrMockup />;
    case "nfc":
      return <NfcMockup />;
    default:
      return <ReviewMockup />;
  }
}

export function Mockup({
  kind,
  className,
}: {
  kind: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "relative overflow-hidden rounded-2xl border border-white/10 bg-[#0f0b08] p-3",
        className
      )}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_0%,rgba(245,166,35,0.07),transparent_62%)]" />
      <div className="relative h-full">{renderMockup(kind)}</div>
    </div>
  );
}

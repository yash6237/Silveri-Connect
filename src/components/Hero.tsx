import { ArrowRight, BadgeCheck, Play, QrCode, Search } from "lucide-react";
import { Btn, Reveal } from "./ui";
import { SilverOrb } from "./SilverOrb";

const avatars = [
  { initials: "RK", className: "from-amber-300 to-amber-600" },
  { initials: "PS", className: "from-silver-200 to-silver-500" },
  { initials: "AM", className: "from-[#d9b06a] to-[#8a5525]" },
  { initials: "NK", className: "from-[#e9dfd0] to-[#9d8d77]" },
];

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden pt-24 sm:pt-28 lg:pt-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-10 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(245,166,35,0.12),transparent_65%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-40 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(234,228,216,0.06),transparent_65%)] blur-2xl"
      />

      <div className="container-x">
        <div className="grid items-center gap-10 pb-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-6 lg:pb-20">
          <div>
            <Reveal>
              <a
                href="#products"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-3.5 text-[11.5px] font-semibold text-amber-200 transition hover:border-amber-500/40 hover:bg-amber-500/[0.12]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                Live · TapQueue shows a real token and position
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Reveal>

            <Reveal delay={0.05}>
              <h1 className="mt-6 text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.2rem]">
                Digital tools for{" "}
                <span className="text-amber-300">real Indian business.</span>
              </h1>
            </Reveal>

            <Reveal delay={0.1}>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-silver-400 sm:text-lg">
                Menus, reviews, queue tokens, loyalty and bookings — built for the way local
                businesses actually work. Customers just scan, tap or open a link; there is
                nothing to install.
              </p>
            </Reveal>

            <Reveal delay={0.13}>
              <form
                action="/find"
                method="get"
                role="search"
                className="mt-7 flex max-w-xl items-center gap-2 rounded-2xl border border-amber-500/25 bg-ink-900/70 p-1.5 backdrop-blur"
              >
                <Search className="ml-2 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <input
                  name="q"
                  type="search"
                  placeholder="Search a brand, outlet or area — try PVG or Koramangala"
                  aria-label="Search brands and outlets"
                  className="min-h-[40px] w-full min-w-0 bg-transparent text-[13px] text-white placeholder:text-silver-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-[12.5px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Search
                </button>
              </form>
            </Reveal>

            <Reveal delay={0.15}>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Btn href="#start" className="w-full sm:w-auto">
                  Start free — no card
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Btn>
                <Btn href="#products" variant="ghost" className="w-full sm:w-auto">
                  <Play className="h-4 w-4" aria-hidden="true" />
                  See all tools
                </Btn>
                <Btn href="#review-studio" variant="ghost" className="w-full sm:w-auto">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Try QR
                </Btn>
              </div>
            </Reveal>

            <Reveal delay={0.2}>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2" aria-hidden="true">
                    {avatars.map((avatar) => (
                      <span
                        key={avatar.initials}
                        className={`grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br ${avatar.className} text-[10px] font-bold text-ink-950 ring-2 ring-ink-900`}
                      >
                        {avatar.initials}
                      </span>
                    ))}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">No app needed</div>
                    <div className="text-xs text-silver-500">guests scan and go</div>
                  </div>
                </div>

                <div className="hidden h-8 w-px bg-white/10 sm:block" aria-hidden="true" />

                <div className="flex items-center gap-2">
                  <div className="flex text-emerald-300" aria-hidden="true">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <BadgeCheck key={i} className="h-3.5 w-3.5" />
                    ))}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">3 live modules</div>
                    <div className="text-xs text-silver-500">reviews, menu, queue</div>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.25}>
              <ul className="mt-6 flex flex-wrap gap-2">
                {["No app needed", "Free to start", "Made for India"].map((item) => (
                  <li
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11.5px] font-medium text-silver-300"
                  >
                    <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>

          <Reveal delay={0.12} className="relative">
            <div className="relative mx-auto w-full max-w-[520px]">
              <SilverOrb className="h-[330px] w-full sm:h-[400px] lg:h-[500px]" />

              <div className="absolute left-1 top-6 hidden rounded-xl border border-white/10 bg-ink-800/80 px-3 py-2 shadow-glow backdrop-blur sm:block">
                <div className="text-[10px] uppercase tracking-widest text-silver-500">
                  Try it now
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Demo store
                </div>
              </div>

              <div className="absolute bottom-8 right-0 hidden rounded-xl border border-white/10 bg-ink-800/80 px-3 py-2 shadow-glow backdrop-blur sm:block">
                <div className="text-[10px] uppercase tracking-widest text-silver-500">
                  One tap
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  Connect instantly
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

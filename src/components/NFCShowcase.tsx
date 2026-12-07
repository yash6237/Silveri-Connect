import { useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Nfc, QrCode, Star } from "lucide-react";
import { Mockup } from "./Mockup";
import { Btn, Reveal, Section } from "./ui";

function TiltScene() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (reduce || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    ref.current.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
    ref.current.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
  };

  const handleLeave = () => {
    if (!ref.current) return;
    ref.current.style.setProperty("--rx", "0deg");
    ref.current.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform:
          "perspective(1100px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
      }}
      className="relative mx-auto h-[320px] w-full max-w-[420px] transition-transform duration-200 ease-out sm:h-[380px]"
    >
      <div className="absolute right-0 top-0 h-44 w-60 rotate-[9deg] rounded-2xl border border-white/10 bg-ink-700 p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
        <div className="flex items-center justify-between">
          <span className="text-[8px] font-bold tracking-[0.2em] text-amber-400">
            SILVERI REVIEW
          </span>
          <QrCode className="h-4 w-4 text-silver-400" aria-hidden="true" />
        </div>
        <div className="mt-5 flex gap-0.5 text-amber-400" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="h-3.5 w-3.5 fill-current" />
          ))}
        </div>
        <div className="mt-2 text-[11px] font-medium text-silver-200">
          Tap and share your experience
        </div>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-white/[0.05] px-2 py-1 text-[8px] text-silver-400">
          <QrCode className="h-3 w-3" /> Scan or tap
        </div>
      </div>

      <div className="absolute left-0 top-14 z-10 h-44 w-60 -rotate-[9deg] rounded-2xl border border-white/30 bg-gradient-to-br from-silver-100 via-silver-300 to-silver-500 p-4 shadow-[0_40px_90px_-20px_rgba(0,0,0,0.95)]">
        <div className="flex items-center justify-between">
          <span className="font-display text-[13px] font-bold tracking-[0.2em] text-ink-950">
            SILVERI
          </span>
          <Nfc className="h-5 w-5 text-ink-950" aria-hidden="true" />
        </div>
        <div className="mt-7 flex items-end justify-between">
          <div>
            <div className="text-[7.5px] uppercase tracking-[0.18em] text-ink-950/60">
              Digital business card
            </div>
            <div className="mt-1 text-[13px] font-semibold text-ink-950">Aarav Mehta</div>
            <div className="text-[9px] text-ink-950/70">Silveri Studio</div>
          </div>
          <div className="h-8 w-11 rounded-md bg-gradient-to-br from-amber-300 to-amber-600" />
        </div>
        <div className="mt-3 text-[7px] font-semibold uppercase tracking-[0.22em] text-ink-950/50">
          Tap to connect
        </div>
      </div>

      <div className="absolute bottom-0 right-6 z-20 rounded-[1.6rem] border border-white/[0.15] bg-ink-950 p-1.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.95)]">
        <div className="rounded-[1.25rem] bg-ink-900 p-1">
          <Mockup kind="profile" className="h-48 w-28" />
        </div>
      </div>
    </div>
  );
}

const perks = ["NFC business cards", "Review cards", "Table + counter stands"];

export function NFCShowcase() {
  return (
    <Section ariaLabel="NFC cards and QR stands">
      <div className="container-x">
        <div className="panel relative overflow-hidden p-6 sm:p-9 lg:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(245,166,35,0.12),transparent_65%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(234,228,216,0.07),transparent_65%)]"
          />

          <div className="relative grid items-center gap-10 lg:grid-cols-2">
            <div>
              <Reveal>
                <span className="eyebrow">
                  <span className="h-px w-7 bg-amber-500/80" aria-hidden="true" />
                  Physical + digital
                </span>
                <h2 className="mt-3 text-3xl font-semibold leading-[1.08] text-white sm:text-4xl">
                  Take your digital experience{" "}
                  <span className="text-silver-400">offline.</span>
                </h2>
                <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-silver-400">
                  Put Silveri Connect where your customers already are. NFC cards and QR
                  stands connect your physical counter to your digital menu, reviews,
                  loyalty and profile.
                </p>
              </Reveal>

              <Reveal delay={0.08}>
                <ul className="mt-6 space-y-2.5">
                  {perks.map((perk) => (
                    <li
                      key={perk}
                      className="flex items-center gap-2 text-[13px] text-silver-300"
                    >
                      <span className="grid h-5 w-5 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      </span>
                      {perk}
                    </li>
                  ))}
                </ul>
              </Reveal>

              <Reveal delay={0.14}>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <Btn href="#products">
                    Shop NFC cards
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Btn>
                  <Btn href="#start" variant="ghost">
                    Try free QR generator
                  </Btn>
                </div>
              </Reveal>
            </div>

            <Reveal delay={0.1}>
              <TiltScene />
            </Reveal>
          </div>
        </div>
      </div>
    </Section>
  );
}

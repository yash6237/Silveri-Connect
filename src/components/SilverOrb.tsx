import { Suspense, lazy, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

const OrbScene = lazy(() => import("./OrbScene"));

export function FallbackOrb({ className }: { className?: string }) {
  return (
    <div className={`relative mx-auto h-full w-full max-w-[520px] ${className ?? ""}`} aria-hidden="true">
      <div className="absolute inset-[10%] rounded-full bg-[radial-gradient(circle_at_46%_44%,rgba(245,166,35,0.22),rgba(193,184,168,0.09)_45%,transparent_72%)] blur-3xl" />
      <div className="absolute inset-x-[20%] bottom-[8%] h-[12%] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(245,166,35,0.16),transparent_70%)] blur-2xl" />

      <div className="absolute left-1/2 top-1/2 h-[54%] w-[78%] -translate-x-1/2 -translate-y-1/2 -rotate-[7deg] rounded-[22px] border border-white/35 bg-[linear-gradient(135deg,#fcfaf6_0%,#c1b8a8_24%,#75695a_47%,#eae4d8_66%,#a89f90_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),inset_0_-18px_36px_rgba(0,0,0,0.3),0_36px_90px_-28px_rgba(0,0,0,0.95)]">
        <div className="absolute left-[7%] top-[19%] h-[62%] w-[36%] rounded-full border border-amber-400/25" />
        <div className="absolute left-[11%] top-[27%] h-[46%] w-[27%] rounded-full border border-amber-400/45" />
        <div className="absolute left-[15%] top-[35%] h-[30%] w-[18%] rounded-full border border-amber-400/75" />
        <div className="absolute left-[21%] top-[45%] h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_16px_rgba(245,166,35,0.9)]" />

        <div className="absolute right-[9%] top-[17%] aspect-square h-[66%] rounded-lg bg-white p-[7px] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <div className="h-full w-full bg-[linear-gradient(#140f0a_25%,transparent_25%,transparent_75%,#140f0a_75%),linear-gradient(90deg,#140f0a_25%,transparent_25%,transparent_75%,#140f0a_75%)] bg-[length:11px_11px] bg-white" />
        </div>
      </div>

      <div className="absolute left-1/2 top-1/2 h-[56%] w-[92%] -translate-x-1/2 -translate-y-1/2 rotate-[14deg] rounded-[50%] border border-white/15" />
      <div className="absolute right-[14%] top-[18%] h-2.5 w-2.5 rounded-full bg-amber-400/90 shadow-[0_0_18px_rgba(245,166,35,0.85)]" />
    </div>
  );
}

export function SilverOrb({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"off" | "lite" | "full">("off");

  useEffect(() => {
    if (reduce) {
      setMode("off");
      return;
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const tooLowMemory = typeof nav.deviceMemory === "number" && nav.deviceMemory < 2;
    const tooFewCores =
      typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency < 2;
    if (tooLowMemory || tooFewCores) {
      setMode("off");
      return;
    }
    const compact = window.matchMedia("(max-width: 768px)").matches;
    setMode(compact ? "lite" : "full");
  }, [reduce]);

  if (mode === "off") {
    return <FallbackOrb className={className} />;
  }

  const maskImage =
    "radial-gradient(closest-side, #000 84%, rgba(0,0,0,0.96) 92%, rgba(0,0,0,0.5) 98%, transparent 100%)";

  return (
    <div className={`relative ${className ?? ""}`} aria-hidden="true">
      <div className="pointer-events-none absolute inset-[5%] rounded-full bg-[radial-gradient(circle_at_48%_43%,rgba(245,166,35,0.14),rgba(234,228,216,0.05)_42%,transparent_70%)] blur-[56px]" />
      <div className="pointer-events-none absolute inset-x-[18%] bottom-[3%] h-[17%] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(245,166,35,0.11),rgba(234,228,216,0.035)_46%,transparent_74%)] blur-3xl" />
      <div className="orb-canvas absolute inset-0" style={{ maskImage, WebkitMaskImage: maskImage }}>
        <Suspense fallback={<FallbackOrb />}>
          <OrbScene lite={mode === "lite"} />
        </Suspense>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,transparent_62%,rgba(8,6,4,0.05)_78%,rgba(8,6,4,0.26)_100%)]" />
    </div>
  );
}

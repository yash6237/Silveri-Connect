import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { navLinks } from "../data";

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <a
      href="#top"
      onClick={onClick}
      className="group flex min-h-[44px] items-center gap-1.5 sm:gap-2.5"
    >
      <span className="relative grid h-7 w-7 place-items-center rounded-xl bg-ink-800 ring-1 ring-white/10 transition group-hover:ring-amber-500/40 sm:h-9 sm:w-9">
        <span className="h-3.5 w-3.5 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.45)] sm:h-5 sm:w-5" />
        <span className="absolute h-2.5 w-6 -rotate-[24deg] rounded-[50%] border border-amber-500/80 sm:h-3 sm:w-8" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[13px] font-semibold tracking-tight text-white sm:text-[15px]">
          Silveri <span className="text-silver-400">Connect</span>
        </span>
        <span className="mt-1 text-[8px] font-medium uppercase tracking-[0.18em] text-silver-500 sm:text-[9px] sm:tracking-[0.22em]">
          Digital tools
        </span>
      </span>
    </a>
  );
}

const spyIds = ["top", "solutions", "products", "journey", "pricing", "faq"];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("top");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const sections = spyIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="container-x">
        <div
          className={clsx(
            "glass mt-3 flex items-center justify-between rounded-2xl px-3 transition-all duration-300 sm:px-5",
            scrolled ? "h-14 shadow-[0_16px_40px_-20px_rgba(0,0,0,0.9)]" : "h-16"
          )}
        >
          <Logo />

          <nav aria-label="Main navigation" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {navLinks.map((link) => {
                const id = link.href.replace("#", "");
                const isActive = active === id;
                return (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      aria-current={isActive ? "true" : undefined}
                      className={clsx(
                        "relative inline-flex min-h-[44px] items-center rounded-lg px-3 text-[13.5px] font-medium transition",
                        isActive
                          ? "text-white"
                          : "text-silver-400 hover:bg-white/[0.04] hover:text-silver-200"
                      )}
                    >
                      {link.label}
                      {isActive ? (
                        <span className="absolute inset-x-3 -bottom-0.5 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
                      ) : null}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <a
              href="#start"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-[13.5px] font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
            >
              Book now
            </a>
            <a
              href="/signup"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[13.5px] font-bold text-ink-950 shadow-amber transition hover:-translate-y-0.5 hover:bg-amber-400"
            >
              Start now <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="flex items-center gap-1 lg:hidden">
            <a
              href="#start"
              className="hidden min-h-[40px] items-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 text-[11px] font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.08] min-[360px]:inline-flex"
            >
              Book now
            </a>
            <a
              href="/signup"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-amber-500 px-2.5 text-[11.5px] font-bold text-ink-950 shadow-amber"
            >
              Start now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

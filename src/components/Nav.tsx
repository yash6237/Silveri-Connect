import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowRight, Search } from "lucide-react";
import { navLinks } from "../data";

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <a
      href="#top"
      onClick={onClick}
      className="group flex min-h-[44px] items-center gap-2.5"
    >
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-ink-800 ring-1 ring-white/10 transition group-hover:ring-amber-500/40">
        <span className="h-5 w-5 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.45)]" />
        <span className="absolute h-3 w-8 -rotate-[24deg] rounded-[50%] border border-amber-500/80" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[15px] font-semibold tracking-tight text-white">
          Silveri <span className="text-silver-400">Connect</span>
        </span>
        <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-silver-500">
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
            "glass mt-3 flex items-center justify-between rounded-2xl px-4 transition-all duration-300 sm:px-5",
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
              href="/find"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-[13.5px] font-semibold text-silver-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" /> Find a store
            </a>
            <a
              href="/demo"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 text-[13px] font-semibold text-amber-300 transition hover:border-amber-500/50 hover:bg-amber-500/[0.14]"
            >
              Live demo
            </a>
            <a
              href="#start"
              className="inline-flex min-h-[44px] items-center rounded-lg px-3 text-[13.5px] font-semibold text-silver-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              Book a demo
            </a>
            <a
              href="#start"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[13.5px] font-bold text-ink-950 shadow-amber transition hover:-translate-y-0.5 hover:bg-amber-400"
            >
              Start free <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <a
            href="#start"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-[12.5px] font-bold text-ink-950 shadow-amber lg:hidden"
          >
            Start free <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}

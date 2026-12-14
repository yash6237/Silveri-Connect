import clsx from "clsx";
import { HelpCircle, House, LayoutGrid, Sparkles, Store } from "lucide-react";
import { useEffect, useState } from "react";

const items: { label: string; href: string; icon: typeof House; id: string; static?: boolean }[] = [
  { label: "Home", href: "#top", icon: House, id: "top" },
  { label: "Tools", href: "#products", icon: LayoutGrid, id: "products" },
  { label: "Demo", href: "/demo", icon: Store, id: "demo", static: true },
  { label: "FAQ", href: "#faq", icon: HelpCircle, id: "faq" },
];

export function MobileNav() {
  const [active, setActive] = useState("top");

  useEffect(() => {
    const ids = ["top", "products", "journey", "faq", "start"];
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-ink-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="grid grid-cols-6 items-end px-2 pt-2">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          const className = clsx(
            "flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition",
            isActive ? "text-amber-400" : "text-silver-500 active:bg-white/[0.04]",
            item.static && "cursor-default select-none"
          );
          return (
            <li key={item.label}>
              {item.static ? (
                <span aria-label="Live demo" className={className}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.href}
                  aria-current={isActive ? "true" : undefined}
                  className={className}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </a>
              )}
            </li>
          );
        })}
        <li>
          <a
            href="#start"
            className={clsx(
              "mx-auto -mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-amber-500 text-ink-950 shadow-amber transition",
              active === "start" && "ring-2 ring-amber-300/70 ring-offset-2 ring-offset-ink-900"
            )}
            aria-current={active === "start" ? "true" : undefined}
            aria-label="Start free with Silveri Connect"
          >
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            <span className="mt-0.5 text-[8px] font-bold">Start</span>
          </a>
        </li>
      </ul>
    </nav>
  );
}

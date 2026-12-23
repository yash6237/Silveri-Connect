import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ArrowLeft, Menu, Moon, Sun, X } from "lucide-react";
import clsx from "clsx";
import { BusinessLogo } from "./BusinessLogo";

/**
 * Shared console layout for the admin and owner dashboards.
 *
 * Both roles get the exact same chrome — black & white sidebar on the left,
 * page header on top, content in the middle — so the only difference is the
 * data and the navigation items passed in. Keeping this in one component is
 * what stops the two consoles drifting apart again.
 *
 * The console has two themes (dark default, light) stored on this wrapper as
 * `data-theme`. The palette override lives in `index.css` under
 * `.console-shell[data-theme="light"]`, so public pages stay untouched.
 */
export type ConsoleNavChild = {
  id: string;
  label: string;
};

export type ConsoleNavItem = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Nested child tabs, shown indented under the parent section. */
  children?: ConsoleNavChild[];
  /** Optional notification count shown as a small badge/dot. */
  badge?: number;
};

export type ConsoleNavGroup = {
  label?: string;
  items: ConsoleNavItem[];
};

const THEME_KEY = "silveri_console_theme";

function readTheme(): "dark" | "light" {
  try {
    return window.localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function ConsoleShell({
  role,
  nav,
  active,
  onNavigate,
  title,
  subtitle,
  actions,
  consoleLabel,
  brandLogo,
  brandName,
  children,
}: {
  role: "admin" | "owner";
  nav: ConsoleNavGroup[];
  active: string;
  onNavigate: (id: string) => void;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  consoleLabel?: string;
  /** Business identity shown in the console header (owner console). */
  brandLogo?: string;
  brandName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(readTheme);
  // Child links are hover-only. A short close delay plus a fade-slide
  // animation keeps the submenu from vanishing the instant the pointer
  // slips off the parent row, on every console.
  const [openChildren, setOpenChildren] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openKids = (id: string | null) => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    if (id) {
      setOpenChildren(id);
      return;
    }
    closeTimer.current = setTimeout(() => setOpenChildren(null), 160);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }, [theme]);

  const toggleTheme = () => setTheme((value) => (value === "light" ? "dark" : "light"));

  // A navigation tap should always close the mobile drawer.
  useEffect(() => {
    setOpen(false);
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-white/10 px-4">
        <a
          href="/"
          aria-label="Silveri Connect home"
          className="grid h-9 w-9 place-items-center rounded-lg bg-white text-black"
        >
          <span className="font-display text-[14px] font-bold">S</span>
        </a>
        <div className="min-w-0 leading-none">
          <p className="truncate font-display text-[13.5px] font-semibold text-white">
            Silveri Connect
          </p>
          <p className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
            {consoleLabel ?? (role === "admin" ? "Admin console" : "Owner console")}
          </p>
        </div>
      </div>

      <nav aria-label="Console sections" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {nav.map((group, index) => (
          <div key={group.label ?? `group-${index}`}>
            {group.label ? (
              <p className="px-2 pb-2 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-neutral-600">
                {group.label}
              </p>
            ) : null}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === active;
                const childActive = item.children?.some((child) => child.id === active) ?? false;
                return (
                  <li
                    key={item.id}
                    onMouseEnter={() => item.children?.length && openKids(item.id)}
                    onMouseLeave={() => openKids(null)}
                    onFocus={() => item.children?.length && openKids(item.id)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        openKids(null);
                      }
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (item.children?.length) openKids(item.id);
                        onNavigate(item.id);
                      }}
                      aria-current={isActive ? "page" : undefined}
                      aria-expanded={item.children?.length ? openChildren === item.id : undefined}
                      className={clsx(
                        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition",
                        isActive || childActive
                          ? "bg-white text-black"
                          : "text-neutral-400 hover:bg-white/5 hover:text-white"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.badge ? (
                        <span className="ml-auto inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      ) : null}
                    </button>
                    {item.children?.length && openChildren === item.id ? (
                      <ul
                        aria-label={`${item.label} sections`}
                        className="ml-3 mt-1 space-y-0.5 border-l border-white/10 pl-2"
                        style={{ animation: "silveri-hover-tabs-in 150ms ease-out" }}
                      >
                        {item.children.map((child) => {
                          const childIsActive = child.id === active;
                          return (
                            <li key={child.id}>
                              <button
                                type="button"
                                onClick={() => onNavigate(child.id)}
                                aria-current={childIsActive ? "page" : undefined}
                                className={clsx(
                                  "flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] font-medium transition",
                                  childIsActive
                                    ? "bg-white/15 text-white"
                                    : "text-neutral-500 hover:bg-white/5 hover:text-white"
                                )}
                              >
                                <span className="truncate">{child.label}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-2">
        <a
          href="/"
          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11.5px] font-medium text-neutral-500 transition hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to site
        </a>
      </div>
    </div>
  );

  return (
    <div
      className={clsx(
        "console-shell min-h-screen",
        theme === "light" ? "bg-[#f5f5f2] text-neutral-900" : "bg-[#0a0a0a] text-neutral-100"
      )}
      data-theme={theme}
    >
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/10 bg-black lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Console menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside className="relative h-full w-72 max-w-[85vw] border-r border-white/10 bg-black shadow-2xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3.5 z-10 grid h-8 w-8 place-items-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-black/85 backdrop-blur">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-neutral-300 transition hover:bg-white/5 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            {brandName ? (
              <BusinessLogo
                logo={brandLogo}
                name={brandName}
                className="h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold uppercase text-silver-200"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-[17px] font-semibold text-white sm:text-xl">
                {title}
              </h1>
              {subtitle ? (
                <p className="truncate text-[11px] text-neutral-500">{subtitle}</p>
              ) : null}
            </div>
            {actions ? (
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {actions}
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
              title={theme === "light" ? "Dark theme" : "Light theme"}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-neutral-300 transition hover:border-white/25 hover:text-white"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

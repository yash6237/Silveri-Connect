import { useState } from "react";
import { ArrowRight, Compass, Home, LifeBuoy, Search, Store } from "lucide-react";
import { ProductShell } from "./product/ProductShell";
import { usePageMeta } from "../lib/meta";

const LINKS = [
  {
    href: "/",
    icon: Home,
    title: "Home",
    body: "What Silveri Connect does, pricing and the rest.",
  },
  {
    href: "/find",
    icon: Store,
    title: "Find a store",
    body: "Search every brand and outlet by name, area or city.",
  },
  {
    href: "/demo",
    icon: Compass,
    title: "Live demo",
    body: "Reviews, menu, queue and both consoles in one place.",
  },
  {
    href: "/changelog",
    icon: LifeBuoy,
    title: "What's new",
    body: "Everything that shipped recently, in plain English.",
  },
];

export function NotFoundPage() {
  const [query, setQuery] = useState("");

  usePageMeta({
    title: "Page not found | Silveri Connect",
    description: "This link is not working. Search for the right outlet instead.",
    noindex: true,
  });

  return (
    <ProductShell maxWidth="max-w-2xl" label="Page not found">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 text-center shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-8">
        <p className="font-display text-[54px] font-bold leading-none text-amber-300/90">404</p>
        <h1 className="mt-3 text-[20px] font-semibold leading-snug text-white sm:text-[24px]">
          This link is not working.
        </h1>
        <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-silver-400">
          The QR may be old, or the address may have a typo. Search for the outlet below, or show
          this screen to the staff — they will need to send the link again.
        </p>

        <form
          className="mx-auto mt-5 flex max-w-md items-center gap-2 rounded-xl border border-amber-500/25 bg-ink-950/80 px-3"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const q = query.trim();
            window.location.href = q ? `/find?q=${encodeURIComponent(q)}` : "/find";
          }}
        >
          <Search className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Brand, outlet, area or city"
            aria-label="Search for a brand or outlet"
            className="min-h-[42px] w-full bg-transparent text-left text-[13px] text-white placeholder:text-silver-600 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
          >
            Search
          </button>
        </form>

        <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 transition hover:border-amber-500/30 hover:bg-white/[0.04]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-amber-300">
                <link.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2 flex items-center gap-1 text-[12.5px] font-semibold text-white">
                {link.title}
                <ArrowRight
                  className="h-3 w-3 text-silver-600 transition group-hover:text-amber-300"
                  aria-hidden="true"
                />
              </p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-silver-500">{link.body}</p>
            </a>
          ))}
        </div>

        <p className="mt-6 text-[10.5px] leading-relaxed text-silver-600">
          Business owner? You can copy your QR, menu or queue link again from the admin console.
        </p>
      </div>
    </ProductShell>
  );
}

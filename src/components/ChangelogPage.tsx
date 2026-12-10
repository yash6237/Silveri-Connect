import { MinusCircle, RefreshCw, Sparkles, ListTodo } from "lucide-react";
import { ProductShell } from "./product/ProductShell";
import { usePageMeta } from "../lib/meta";

type Entry = {
  title: string;
  body: string;
};

const ADDED: Entry[] = [
  {
    title: "The public queue page no longer shows anyone's phone number",
    body: "Anyone with a queue link used to receive the full name and phone number of the guest being served and of everyone called before. Now the public page says Token 12 · A. — a token and the first initial — and the owner console keeps the name and number staff actually need. Your own token still shows your details, never someone else's. Queue rows are filed per day, so each three-second refresh reads today's handful of rows instead of the store's whole history, and rows older than 30 days are removed automatically.",
  },
  {
    title: "Staff can add a walk-in from the counter",
    body: "The owner queue console has an Add walk-in form: type a name, leave the phone blank if the guest would rather not share it, and the guest gets the next token in line. No OTP, no app — the person is standing in front of you.",
  },
  {
    title: "The health endpoint now says only whether the site is up",
    body: "/api/health used to publish the storage driver, whether an admin password or AI key was configured, the OTP mode and the active notification channels — a useful map for anyone probing the site. It now returns { ok, service }. The same detail is available to a logged-in admin at /api/admin/health.",
  },
  {
    title: "Review, menu and queue links load in a fraction of the time",
    body: "Every page path used to download the landing page's 3D orb along with React, about 1 MB of JavaScript before a guest could tap a star. The landing page is now its own lazy chunk, so a QR scan loads roughly 5 kB of app code plus React and only the screen it needs. The orb itself is fetched only when the landing page reaches it.",
  },
  {
    title: "Security headers, tightened",
    body: "Every response now carries a Content-Security-Policy that allows scripts and styles from this site only, the old X-XSS-Protection header (ignored by modern browsers) is gone, and the API refuses to boot on a hosted deploy if the auth secret or admin password is missing or still the public default.",
  },
  {
    title: "The website's numbers now describe the product, not imaginary customers",
    body: "The 500+ businesses, 10K+ interactions and 4.8 average-rating widgets are replaced by facts you can check on the site: no app for guests, three live modules, one tap to rate or join. The invented owner testimonials are now clearly labelled example workflows, the unused social links are gone, and the review product is described as what it is — an optional private feedback inbox with no review gating.",
  },
  {
    title: "Every outlet link previews properly now",
    body: "Each review, menu, queue and brand page rewrites its own title, description, canonical URL and Open Graph tags, so a QR or a WhatsApp forward shows the outlet's real name and score before the site even opens. Real guest ratings are published as structured data for search engines; sample demo scores are not, and admin and owner consoles are marked noindex. A Share button uses the phone's own share sheet, with copy-link as the fallback. The sitemap at /sitemap.xml is now built from the live store list, so every outlet's link is in it as soon as it is created.",
  },
  {
    title: "A finder that remembers you",
    body: "The store finder keeps your last few searches on this device, suggests cities from the outlets that exist, and adds a Nearest sort that ranks outlets by distance after you allow location — the position never leaves the browser. Press / anywhere on the page to jump into the search box. Each outlet's score now opens into a 5-to-1 star breakdown so a 4.6 made of ninety 5★ and twenty 3★ reads honestly, and a 404 page now has its own search box instead of a dead end.",
  },
  {
    title: "Everything also lands in a local database",
    body: "Businesses, ratings, private feedback, queue entries, short codes and menu photos now live in one SQLite file on this machine (server/.data/silveri.db) when you run the API locally, instead of a single JSON blob. npm run db opens it for queries. npm run mirror pulls a full copy of the live site into that same database, page by page, so the production data is on your disk too — and a second run updates rows in place instead of duplicating them.",
  },
  {
    title: "One language across the whole site",
    body: "Every page, demo note, 404 screen and confirm dialog now reads in English. Mixed Hindi-English copy was fine while the product was being built, but a business owner in another state should never have to guess what a button means.",
  },
  {
    title: "Search a brand, then pick the outlet",
    body: "Type a brand, an outlet, an area or a city at /find — the page answers the two questions a chain guest actually has: how many outlets this brand has, and which one am I at. Pick the brand first, then the outlet, the way a ticketing app asks for the cinema before the seat. Every result links straight to that outlet's review, menu and queue.",
  },
  {
    title: "Ratings that come only from real visits",
    body: "Each outlet shows its own score — 4.6 (23) — counted from the stars guests actually tapped on a Silveri review page. Private feedback stays private and scans are not opinions, so neither is counted. An outlet nobody has rated says No ratings yet instead of showing 0 stars: an empty score is not a bad score.",
  },
  {
    title: "Rank by best rated or most reviewed",
    body: "Both the brand page and the search results sort by best rated, most reviewed or nearest (when location is allowed). Unrated outlets sit at the bottom of a rating sort rather than pretending to be zero, so a single 5★ never outranks fifty 4.8★ visits.",
  },
  {
    title: "Demo outlets say Demo on the badge",
    body: "The example chain carries a sample score so you can see how a ranked list looks, and that badge is tagged Demo — it is never presented as guest opinion. The first real star a guest leaves replaces the sample completely, and the demo score then disappears on its own.",
  },
  {
    title: "One brand, many stores",
    body: "A business record is now a brand plus a store. Give each outlet a stable store code like mcd-koramangala-412 and every link stays the same even if the name or slug changes. Admin gets brand, store number, city, area, hours, phone, map coordinates and average minutes per guest.",
  },
  {
    title: "A store finder instead of a guess",
    body: "A chain link like /b/chai-point lists every outlet with its area, hours and distance when location is allowed. The page always says which store you're reviewing or queuing at — QR code, then ?store=, then the last store on this phone, then distance, then a picker. It never silently picks one for you. Every link carries the store code (/r/pvg-pune-101), the page shows the city and the code, and the admin entries table names the store — so a Pune rating can never land on the Mumbai counter.",
  },
  {
    title: "Short QR codes that never need a reprint",
    body: "/x/CODE is a six-character code the server maps to a store and a purpose. Print it once; if the store renames, moves or switches from review to menu, the same code keeps working. The old long links stay as aliases.",
  },
  {
    title: "One login for every outlet",
    body: "The same owner email and password now covers all stores in a chain. The owner console shows a store switcher and swaps the session for a token scoped to the chosen outlet, so stats and queue stay per-store and one store can never read another's data.",
  },
  {
    title: "Your visits, on your phone only",
    body: "Join a queue and the page remembers your token under /c/<id> — past visits, store, area, time and status. It lives in the browser, needs no account, and is never tied to the businesses' analytics.",
  },
  {
    title: "Three products on one business record",
    body: "Reviews, menu and queue used to be separate things. Now all three read from a single business doc (schemaVersion 3) — set the name, Google link, owner, brand, store details and modules in one place and the rest follows.",
  },
  {
    title: "A review page that keeps 1–2★ feedback private",
    body: "Give 1 or 2 stars and it doesn't send you to Google. A private popup opens instead — pick what went wrong, or write it yourself. Only the owner ever sees that. The editable draft and the Google button only show up for 3–5★.",
  },
  {
    title: "Digital menu with a customer page and an owner editor",
    body: "A clean mobile menu at /menu/<slug>, plus add, edit and delete for sections and items in the owner dashboard, with photo upload. If the menu is empty, customers get a polite \"the menu is being updated\" note instead of a blank screen.",
  },
  {
    title: "Queue with OTP verification",
    body: "Customers verify their number, join, and see their token plus a live position. The owner console handles next, done, skip, recall and reset. Codes are 6 digits, expire in 5 minutes, allow 5 attempts, have a 30 second resend cooldown and work only once.",
  },
  {
    title: "Pluggable notifications — SMS, WhatsApp, webhook, Telegram",
    body: "SMS through Fast2SMS, Twilio or a generic webhook. WhatsApp through Meta or a webhook. QUEUE_NOTIFY_CHANNEL decides where turn alerts go. Out of the box only webhook and Telegram fire, so dropping in keys never starts an SMS bill on its own.",
  },
  {
    title: "Admin and owner consoles",
    body: "Admin gets every business, analytics events, entries, the review-text editor and a QR for each purpose. Owners get a scoped dashboard after email and password login — overview, texts, menu and queue. Tokens are signed and public writes are rate limited.",
  },
  {
    title: "A demo business that saves nothing",
    body: "silveri-demo is built in. It runs the real review, menu and queue flows, but events and feedback are thrown away. So you or anyone else can try the whole thing without leaving test data behind.",
  },
  {
    title: "A health endpoint and our own deploy script",
    body: "/api/health answers with a bare ok flag now; the full picture — storage, admin, AI, OTP mode and channels — lives behind admin login at /api/admin/health. scripts/deploy.mjs tries a production deploy first, then falls back to a draft and promotes it, so the site still updates when credits run out.",
  },
];

const REMOVED: Entry[] = [
  {
    title: "The old hash links are gone, but nothing broke",
    body: "New routes are /admin, /owner/login, /review/<slug>, /menu/<slug> and /queue/<slug>. The old #admin, #rest/<id>, #menu/<id> and #queue/<id> links still resolve, because those QRs are already printed — breaking them would be a bad trade.",
  },
  {
    title: "The website's old demo QR link is replaced",
    body: "The QR studio used to generate #review?b=Silveri+Demo..., the legacy preview with no 1–2★ popup at all. That QR now points at /review/silveri-demo?qr=demo. Old demo links that people already scanned redirect themselves to the same page.",
  },
  {
    title: "3★ is no longer treated as a low rating",
    body: "Private feedback used to open up to 3 stars. Now it's only 1–2★. A 3★ customer still gets the Google option, because that rating is neutral — not happy, not upset.",
  },
  {
    title: "The old landing copy is gone",
    body: "Hero, products, goals, journey, industries, reasons and FAQs were all rewritten in our own words. Nothing copied from a reference site. Prices, ids, categories and mockup keys stayed the same so nothing else broke.",
  },
  {
    title: "The stale-cache problem on phones is gone",
    body: "SPA entry routes (/, /review/*, /menu/*, /queue/*, /admin, /owner/*) now come with no-store headers. Only hashed /assets/* are immutable. So the moment a new build ships, phones pick up the fresh file too.",
  },
];

const CHANGED: Entry[] = [
  {
    title: "How the review flow behaves",
    body: "The draft is still editable in the customer's own words, and nothing is ever posted automatically. The difference is that a low rating now asks for feedback first, and a thank-you popup appears after submitting.",
  },
  {
    title: "Queue OTP is mode-driven",
    body: "QUEUE_OTP_MODE=auto switches verification on by itself the day an SMS or WhatsApp provider exists. off, dev (the code comes back in the response), sms, whatsapp and any all work. With no provider configured today the queue runs without a code, and adding keys flips it on without a code change.",
  },
  {
    title: "How deploys happen",
    body: "Netlify's production deploy credits ran out. So deploy.mjs now tries a production deploy, and on failure creates a draft and promotes it. The site stays live, the pipeline is just different.",
  },
  {
    title: "Demo page preview params",
    body: "/review/silveri-demo?b=<name>&g=<google-link> lets anyone preview the demo with their own business name and Google link. The page says \"Demo preview · nothing is saved\" so nobody gets confused.",
  },
  {
    title: "Smaller fixes",
    body: "The redirect for old demo QRs, a cache-buster on the QR (?qr=demo), no-store for in-app browsers on mobile, and the {ok:true,demo:true} response for demo events and feedback — all landed in this cycle.",
  },
];

const PENDING: Entry[] = [
  {
    title: "Social previews for bots that do not run JavaScript",
    body: "Each page sets its own title, Open Graph tags and canonical URL in the browser, which is what guests and search engines see. WhatsApp and Facebook preview bots often fetch the HTML without running JavaScript, so a forward can still show the site-wide default card. Server-side injection of those tags is the remaining fix.",
  },
  {
    title: "Final QR test on a phone",
    body: "Scan the new QR and tap 1★. If the popup shows, we're done. If it doesn't, we look at the specific browser or webview.",
  },
  {
    title: "A channel for turn alerts",
    body: "No turn alert is going out anywhere right now, because QUEUE_NOTIFY_CHANNEL is empty. Telegram is free, so starting there is the cheapest option.",
  },
  {
    title: "Owner password reset and invites",
    body: "Login works, but there's no flow yet for a forgotten password or inviting a new owner.",
  },
  {
    title: "Billing and payments",
    body: "The pricing page is marketing copy only. An actual subscription system with Razorpay or Stripe is still to do.",
  },
  {
    title: "Everything else",
    body: "Configuring the WhatsApp provider, a CSV export for analytics, a custom domain, per-owner audit logs and a Lighthouse plus accessibility pass are still on the list. The API smoke suite (npm run test:smoke) and the sitemap already run against live data.",
  },
];

function Section({
  icon,
  eyebrow,
  title,
  tint,
  items,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  tint: string;
  items: Entry[];
}) {
  return (
    <section className="mt-10 first:mt-0">
      <div className="flex items-center gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${tint}`}>
          {icon}
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-silver-500">
            {eyebrow}
          </p>
          <h2 className="text-[19px] font-semibold tracking-tight text-white">{title}</h2>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <article
            key={item.title}
            className="rounded-2xl border border-white/[0.08] bg-ink-900/70 p-4 transition hover:border-white/[0.16]"
          >
            <h3 className="text-[13.5px] font-semibold text-white">{item.title}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-silver-400">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ChangelogPage() {
  usePageMeta({
    title: "Changelog | Silveri Connect",
    description:
      "What was added, changed or removed on Silveri Connect, in plain English — every release, one page, no fluff.",
    path: "/changelog",
  });

  return (
    <ProductShell maxWidth="max-w-2xl" label="Changelog">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
          <Sparkles className="h-3 w-3" aria-hidden="true" /> Changelog
        </p>
        <h1 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[28px]">
          What actually changed.
        </h1>
        <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-silver-400">
          This isn&apos;t a corporate release note — it&apos;s what got added, what got removed or
          replaced, and what&apos;s still pending, all in one place — one cycle, no fluff.
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5 text-[10.5px] font-medium text-silver-500">
          {["Updated 10 Dec 2026"].map((label) => (
            <span
              key={label}
              className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1 text-silver-400"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      <Section
        icon={<Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />}
        eyebrow="Added"
        title="What's new"
        tint="border-emerald-500/25 bg-emerald-500/[0.08]"
        items={ADDED}
      />
      <Section
        icon={<MinusCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />}
        eyebrow="Removed or replaced"
        title="What's gone"
        tint="border-rose-500/25 bg-rose-500/[0.08]"
        items={REMOVED}
      />
      <Section
        icon={<RefreshCw className="h-4 w-4 text-sky-300" aria-hidden="true" />}
        eyebrow="Changed"
        title="What behaves differently"
        tint="border-sky-500/25 bg-sky-500/[0.08]"
        items={CHANGED}
      />
      <Section
        icon={<ListTodo className="h-4 w-4 text-amber-300" aria-hidden="true" />}
        eyebrow="Still pending"
        title="What's left"
        tint="border-amber-500/25 bg-amber-500/[0.08]"
        items={PENDING}
      />

      <p className="mt-8 text-center text-[11px] leading-relaxed text-silver-600">
        Something stuck, or does a piece look missing? Name it and I&apos;ll go straight at it.
      </p>
    </ProductShell>
  );
}

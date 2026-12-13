import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Lock, Mail, X } from "lucide-react";
import { goals, products } from "../data";
import { Logo } from "./Nav";

type LegalKey = "privacy" | "terms" | "refund";

const legalContent: Record<LegalKey, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy Policy",
    body: [
      "Silveri Connect respects your privacy. We collect only what a feature needs to work, and we never sell it or share it with advertisers.",
      "When you contact us we store your name, email, business type and optional phone number, only to reply and set up your account.",
      "When you use a QR review page we store the star rating, any feedback text you send, the business and QR you scanned, and a random device ID plus your IP address and browser type for abuse prevention. 1–2 star notes are sent privately to the business; you can still post publicly on Google if you choose.",
      "The device ID is a random value kept in your browser's local storage — not an advertising ID. IP address, device ID and browser are used only to count scans, stop fake or duplicate reviews, and show the business its own totals.",
      "When you place a menu order we store the items, quantity, total, any name, phone or note you typed, your device ID and IP, so the business can prepare and hand over the order. Orders are requests; payment happens at the counter.",
      "When you join a queue we store your 10-digit mobile number (hashed where possible), your name if you give one, and your token for that day. The number is used only for the OTP and, if the business enables it, turn alerts.",
      "Who sees what: Silveri Connect admin can see all business and visit data; a business owner sees only their own scans, reviews, ratings, queue, menu, orders and customer name/phone — never IP addresses or device IDs; the public pages show no customer data at all.",
      "Retention: visit events (scans, ratings, reviews, orders) are kept for 90 days by default, queue tokens expire daily and OTP codes expire in minutes. You can ask us to delete your feedback, order or number by writing to hello@silvericonnect.in and we will remove it within 7 days.",
      "Customer-facing pages show only the business information the owner chooses to publish. No customer phone number is ever displayed publicly.",
    ],
  },
  terms: {
    title: "Terms of Service",
    body: [
      "By using this website you agree to use Silveri Connect tools responsibly and only for lawful business purposes.",
      "Free tools are provided as-is. Paid plans renew monthly or annually and can be cancelled at any time from your account.",
      "We may update these terms as the product grows. Continued use of the platform means you accept the latest version.",
    ],
  },
  refund: {
    title: "Refund Policy",
    body: [
      "Free tools stay free and do not require a refund.",
      "Paid plans can be cancelled anytime. If a billing error happens, contact us within 7 days and we will review it.",
      "Physical NFC cards and QR stands are made to order. Damaged or defective items are replaced after verification.",
    ],
  },
};

const footerProducts = products.slice(0, 6);
const footerGoals = goals.slice(0, 5);

export function Footer() {
  const [legal, setLegal] = useState<LegalKey | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!legal) return;
    const previous = triggerRef.current ?? (document.activeElement as HTMLElement | null);
    const getFocusable = () => {
      const panel = panelRef.current;
      if (!panel) return [];
      return [...panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )].filter((element) => element.getClientRects().length > 0);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLegal(null);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [legal]);

  const content = legal ? legalContent[legal] : null;

  return (
    <footer className="relative mt-10 border-t border-white/10 bg-ink-950/80">
      <div className="container-x py-14">
        <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-silver-500">
              Helping Indian restaurants, shops and professionals grow digitally — QR menus,
              smart reviews, NFC profiles and more.
            </p>
            <div className="mt-5 flex gap-2">
              <a
                href="mailto:hello@silvericonnect.in"
                aria-label="Email Silveri Connect"
                className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-silver-400 transition hover:-translate-y-0.5 hover:border-amber-500/30 hover:text-amber-300"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
            <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[10.5px] text-silver-500">
              <Lock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              HTTPS only · no customer app
            </p>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
              Products
            </h3>
            <ul className="mt-4 space-y-2.5">
              {footerProducts.map((product) => (
                <li key={product.id}>
                  <a
                    href={`#product-${product.id}`}
                    className="text-[12.5px] text-silver-500 transition hover:text-silver-200"
                  >
                    {product.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
              Solutions
            </h3>
            <ul className="mt-4 space-y-2.5">
              {footerGoals.map((goal) => (
                <li key={goal.id}>
                  <a
                    href={`#product-${goal.productId}`}
                    className="text-[12.5px] text-silver-500 transition hover:text-silver-200"
                  >
                    {goal.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
              Company
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a href="#pricing" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#faq" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  FAQ
                </a>
              </li>
              <li>
                <a href="#industries" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Industries
                </a>
              </li>
              <li>
                <a href="#start" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Contact
                </a>
              </li>
              <li>
                <a href="/login" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Sign in
                </a>
              </li>
              <li>
                <a href="/signup" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Create account
                </a>
              </li>
              <li>
                <a href="/changelog" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  What&apos;s new
                </a>
              </li>
              <li>
                <a href="/demo" className="text-[12.5px] text-silver-500 transition hover:text-silver-200">
                  Live demo
                </a>
              </li>
            </ul>

            <h3 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
              Legal
            </h3>
            <ul className="mt-4 space-y-2.5">
              {(["privacy", "terms", "refund"] as LegalKey[]).map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={(event) => {
                      triggerRef.current = event.currentTarget;
                      setLegal(key);
                    }}
                    className="inline-flex items-center gap-1 text-[12.5px] text-silver-500 transition hover:text-silver-200"
                  >
                    {legalContent[key].title}
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11.5px] text-silver-500">
            © {new Date().getFullYear()} Silveri Connect · Made in India · All rights reserved.
          </p>
          <p className="text-[11.5px] text-silver-500">Built for real Indian businesses.</p>
        </div>
      </div>

      {content ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-title"
          className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setLegal(null)}
        >
          <div
            ref={panelRef}
            className="panel relative w-full max-w-lg p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="legal-title" className="text-lg font-semibold text-white">
                {content.title}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setLegal(null)}
                aria-label="Close dialog"
                className="grid h-11 w-11 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-silver-400 transition hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {content.body.map((paragraph) => (
                <p key={paragraph} className="text-[12.5px] leading-relaxed text-silver-400">
                  {paragraph}
                </p>
              ))}
            </div>
            <p className="mt-5 text-[10.5px] text-silver-500">
              Questions? Email hello@silvericonnect.in
            </p>
          </div>
        </div>
      ) : null}
    </footer>
  );
}

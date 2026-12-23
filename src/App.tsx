import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { parseRoute } from "./lib/routes";

/** Routes that hold credentials or private customer data — never indexable. */
const INTERNAL_ROUTE_NAMES = new Set([
  "admin",
  "owner",
  "owner-login",
  "login",
  "customer-login",
  "client-access-preview",
  "user-access-preview",
  "customer",
  "customer-home",
  "queue-status",
  "reward",
  "reward-wallet",
  "unavailable",
  "thanks",
  "signup",
  "forgot-password",
  "confirm-email",
  "reset-password",
]);

/* Route-level code splitting: a guest scanning a QR gets the review, menu or
 * queue chunk plus React, not the landing page and its 3D orb. */
const LandingPage = lazy(() => import("./components/LandingPage"));
const ReviewPage = lazy(() =>
  import("./components/ReviewPage").then((module) => ({ default: module.ReviewPage }))
);
const ChangelogPage = lazy(() =>
  import("./components/ChangelogPage").then((module) => ({ default: module.ChangelogPage }))
);
const PlaceholderPage = lazy(() =>
  import("./components/PlaceholderPage").then((module) => ({ default: module.PlaceholderPage }))
);
const NotFoundPage = lazy(() =>
  import("./components/NotFoundPage").then((module) => ({ default: module.NotFoundPage }))
);
const AdminPage = lazy(() =>
  import("./components/product/AdminPage").then((module) => ({ default: module.AdminPage }))
);
const OwnerPage = lazy(() =>
  import("./components/product/OwnerPage").then((module) => ({ default: module.OwnerPage }))
);
const LoginPage = lazy(() =>
  import("./components/product/LoginPage").then((module) => ({ default: module.LoginPage }))
);
const OwnerLoginPage = lazy(() =>
  import("./components/product/OwnerLoginPage").then((module) => ({
    default: module.OwnerLoginPage,
  }))
);
const InternalClientAccessPreview = lazy(() =>
  import("./components/product/InternalClientAccessPreview").then((module) => ({
    default: module.InternalClientAccessPreview,
  }))
);
const InternalUserAccessPreview = lazy(() =>
  import("./components/product/InternalUserAccessPreview").then((module) => ({
    default: module.InternalUserAccessPreview,
  }))
);
const CustomerLoginPage = lazy(() =>
  import("./components/product/CustomerLoginPage").then((module) => ({
    default: module.CustomerLoginPage,
  }))
);
const ScaleContactPage = lazy(() =>
  import("./components/product/ScaleContactPage").then((module) => ({
    default: module.ScaleContactPage,
  }))
);
const SignupPage = lazy(() =>
  import("./components/product/SignupPage").then((module) => ({ default: module.SignupPage }))
);
const ConfirmEmailPage = lazy(() =>
  import("./components/product/ConfirmEmailPage").then((module) => ({ default: module.ConfirmEmailPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./components/product/PasswordPages").then((module) => ({
    default: module.ForgotPasswordPage,
  }))
);
const ResetPasswordPage = lazy(() =>
  import("./components/product/PasswordPages").then((module) => ({
    default: module.ResetPasswordPage,
  }))
);
const PublicReviewPage = lazy(() =>
  import("./components/product/PublicReviewPage").then((module) => ({
    default: module.PublicReviewPage,
  }))
);
const PublicMenuPage = lazy(() =>
  import("./components/product/PublicMenuPage").then((module) => ({
    default: module.PublicMenuPage,
  }))
);
const PublicQueuePage = lazy(() =>
  import("./components/product/PublicQueuePage").then((module) => ({
    default: module.PublicQueuePage,
  }))
);
const BrandFinderPage = lazy(() =>
  import("./components/product/BrandFinderPage").then((module) => ({
    default: module.BrandFinderPage,
  }))
);

const ShortLinkPage = lazy(() =>
  import("./components/product/ShortLinkPage").then((module) => ({
    default: module.ShortLinkPage,
  }))
);
const CustomerPage = lazy(() =>
  import("./components/product/CustomerPage").then((module) => ({ default: module.CustomerPage }))
);
const RewardPage = lazy(() =>
  import("./components/product/RewardPage").then((module) => ({ default: module.RewardPage }))
);
const UserFlowPage = lazy(() =>
  import("./components/product/UserFlowPages").then((module) => ({ default: module.UserFlowPage }))
);

/** Legacy hash links from older printed QR codes still resolve to the review flow. */

function RouteLoading() {
  return (
    <div
      className="grid min-h-screen place-items-center bg-ink-950 px-4 text-center"
      role="status"
      aria-live="polite"
    >
      <div>
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-amber-400" />
        <p className="mt-3 text-[12px] text-silver-500">Loading…</p>
      </div>
    </div>
  );
}

export default function App() {
  const [location, setLocation] = useState(() => ({
    pathname: typeof window === "undefined" ? "/" : window.location.pathname,
    hash: typeof window === "undefined" ? "" : window.location.hash,
  }));

  useEffect(() => {
    const sync = () =>
      setLocation({ pathname: window.location.pathname, hash: window.location.hash });
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  const route = parseRoute(location.pathname, location.hash);

  // Internal, signed-in and preview pages must never be indexed. Public pages
  // own their meta via usePageMeta; this runs after child effects on mount, so
  // it is the final word for the routes below without hiding public pages.
  useEffect(() => {
    if (typeof document === "undefined" || !INTERNAL_ROUTE_NAMES.has(route.name)) return;
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.content = "noindex, nofollow";
  }, [route.name]);

  let page: ReactNode;

  if (route.name === "legacy-review") {
    page = <ReviewPage initialHash={location.hash} />;
  } else if (route.name === "admin") {
    page = <AdminPage />;
  } else if (route.name === "owner-login") {
    page = <OwnerLoginPage />;
  } else if (route.name === "client-access-preview") {
    page = <InternalClientAccessPreview comboId={route.combo} />;
  } else if (route.name === "user-access-preview") {
    page = <InternalUserAccessPreview comboId={route.combo} />;
  } else if (route.name === "customer-login") {
    page = <CustomerLoginPage />;
  } else if (route.name === "login") {
    page = <LoginPage />;
  } else if (route.name === "scale-contact") {
    page = <ScaleContactPage />;
  } else if (route.name === "signup") {
    page = <SignupPage />;
  } else if (route.name === "confirm-email") {
    page = <ConfirmEmailPage />;
  } else if (route.name === "forgot-password") {
    page = <ForgotPasswordPage />;
  } else if (route.name === "reset-password") {
    page = <ResetPasswordPage />;
  } else if (route.name === "owner") {
    page = <OwnerPage token={route.token} />;
  } else if (route.name === "review") {
    page = (
      <PublicReviewPage
        slug={route.slug}
        qrId={route.qrId}
        restaurantId={route.restaurantId}
        storeCode={route.storeCode}
      />
    );
  } else if (route.name === "menu") {
    page = <PublicMenuPage slug={route.slug} />;
  } else if (route.name === "queue") {
    page = <PublicQueuePage slug={route.slug} />;
  } else if (route.name === "reward") {
    page = <RewardPage slug={route.slug} qr={route.qr} />;
  } else if (route.name === "reward-wallet") {
    page = <RewardPage walletOnly />;
  } else if (route.name === "customer-home") {
    page = <UserFlowPage kind="customer-home" businessId={route.businessId} />;
  } else if (route.name === "queue-status") {
    page = <UserFlowPage kind="queue-status" slug={route.slug} />;
  } else if (route.name === "unavailable") {
    page = <UserFlowPage kind="unavailable" product={route.product} />;
  } else if (route.name === "thanks") {
    page = <UserFlowPage kind="thanks" type={route.type} />;
  } else if (route.name === "store") {
    page =
      route.purpose === "menu" ? (
        <PublicMenuPage slug={route.code} />
      ) : route.purpose === "queue" ? (
        <PublicQueuePage slug={route.code} />
      ) : (
        <PublicReviewPage slug={route.code} qrId="" restaurantId="" storeCode={route.code} />
      );
  } else if (route.name === "short") {
    page = <ShortLinkPage code={route.code} />;
  } else if (route.name === "brand") {
    page = (
      <BrandFinderPage
        brandId={route.brandId}
        purpose={route.purpose}
        currentStoreCode={route.storeCode}
      />
    );
  } else if (route.name === "customer") {
    page = <CustomerPage id={route.id} />;
  } else if (route.name === "changelog") {
    page = <ChangelogPage />;
  // REMOVED per client 13-Dec: /find and /search hidden. Keep landing redirect.
  } else if (route.name === "find") {
    page = <LandingPage />;
  } else if (route.name === "company") {
    page = (
      <PlaceholderPage
        title="How it works"
        subtitle="Silveri Connect builds simple, QR-first tools that help local businesses collect reviews, share menus, manage waiting lists, and understand customer feedback from one place."
        points={[
          { title: "What we build", text: "Practical tools for daily operations: QR Google reviews, QR menu, QR waiting list, and a feedback dashboard." },
          { title: "Built for local businesses", text: "Designed for restaurants, cafes, salons, clinics, and retail stores that want a simple setup without heavy software." },
          { title: "One connected system", text: "Each tool works on its own, but together they give owners a clearer view of customers and service." },
          { title: "Simple by design", text: "Fast to set up, easy for staff to use, and clear for customers to scan and act on." },
        ]}
        ctaLabel="See products"
        ctaHref="/#products"
        note="Pick a plan, sign up, get admin approval, then sign in to your dashboard."
      />
    );
  } else if (route.name === "about") {
    page = (
      <PlaceholderPage
        title="About Silveri"
        subtitle="Silveri is focused on helping businesses turn everyday customer moments into useful action — a review, a menu view, a queue signup, or feedback an owner can actually use."
        points={[
          { title: "Our focus", text: "Make customer-facing tools that feel easy for guests and useful for business owners." },
          { title: "Why it exists", text: "Most local businesses lose reviews, feedback, and queue visibility because the process is manual or scattered." },
          { title: "What you get today", text: "A clean QR review flow, digital menu, waiting list, and owner dashboard with feedback insights." },
          { title: "What’s next", text: "We are improving the product step by step based on real business needs." },
        ]}
        ctaLabel="Get started"
        ctaHref="/#start"
        note="Full About page content is being prepared."
      />
    );
  } else if (route.name === "industries") {
    page = (
      <PlaceholderPage
        title="What we offer"
        subtitle="Silveri Connect is built for businesses where customers scan, wait, order, or share feedback. Here’s where it fits best."
        points={[
          { title: "Restaurants & Cafes", text: "Collect Google reviews, show a QR menu, and manage busy-hour waiting lists." },
          { title: "Salons & Clinics", text: "Let visitors join a queue, reduce front-desk pressure, and capture feedback after service." },
          { title: "Retail Stores", text: "Use QR touchpoints to gather reviews and understand customer experience." },
          { title: "Multi-outlet businesses", text: "Keep each outlet’s links, QR flow, and feedback organized in one system." },
        ]}
        ctaLabel="Talk to us"
        ctaHref="/#contact"
        note="Choose the combo that fits your business and start from the signup page."
      />
    );
  } else if (route.name === "not-found") {
    page = <NotFoundPage />;
  } else {
    page = <LandingPage />;
  }

  return <Suspense fallback={<RouteLoading />}>{page}</Suspense>;
}

import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { parseRoute } from "./lib/routes";
import { parseReviewConfig } from "./lib/review";

/* Route-level code splitting: a guest scanning a QR gets the review, menu or
 * queue chunk plus React, not the landing page and its 3D orb. */
const LandingPage = lazy(() => import("./components/LandingPage"));
const ReviewPage = lazy(() =>
  import("./components/ReviewPage").then((module) => ({ default: module.ReviewPage }))
);
const ChangelogPage = lazy(() =>
  import("./components/ChangelogPage").then((module) => ({ default: module.ChangelogPage }))
);
const DemoHubPage = lazy(() =>
  import("./components/DemoHubPage").then((module) => ({ default: module.DemoHubPage }))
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
const OwnerLoginPage = lazy(() =>
  import("./components/product/OwnerLoginPage").then((module) => ({
    default: module.OwnerLoginPage,
  }))
);
const SignupPage = lazy(() =>
  import("./components/product/SignupPage").then((module) => ({ default: module.SignupPage }))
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

/** Old printed/demo QRs point at #review?b=Silveri+Demo…; send them to the real
 * demo page so they get the current flow (and the 1-2 star popup). */
function LegacyDemoRedirect() {
  useEffect(() => {
    window.location.replace("/review/silveri-demo?qr=demo");
  }, []);
  return (
    <div className="grid min-h-screen place-items-center bg-ink-950 px-4 text-center text-[13px] text-silver-400">
      Opening the demo…
    </div>
  );
}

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
  let page: ReactNode;

  if (route.name === "legacy-review") {
    const legacyConfig = parseReviewConfig(location.hash);
    page = /silveri\s*demo/i.test(legacyConfig.business) ? (
      <LegacyDemoRedirect />
    ) : (
      <ReviewPage initialHash={location.hash} />
    );
  } else if (route.name === "admin") {
    page = <AdminPage />;
  } else if (route.name === "owner-login" || route.name === "login") {
    page = <OwnerLoginPage />;
  } else if (route.name === "signup") {
    page = <SignupPage />;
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
  } else if (route.name === "demo") {
    page = <DemoHubPage />;
  // REMOVED per client 13-Dec: /find and /search hidden. Keep landing redirect.
  } else if (route.name === "find") {
    page = <LandingPage />;
  } else if (route.name === "about" || route.name === "company") {
    page = <PlaceholderPage title={route.name === "company" ? "Company" : "About Silveri"} subtitle="Content coming soon. We are keeping this page simple for now." />;
  } else if (route.name === "industries") {
    page = <PlaceholderPage title="Industries" subtitle="Restaurants, caf?s, salons, retail shops and clinics use Silveri Connect. Full content coming soon." />;
  } else if (route.name === "not-found") {
    page = <NotFoundPage />;
  } else {
    page = <LandingPage />;
  }

  return <Suspense fallback={<RouteLoading />}>{page}</Suspense>;
}

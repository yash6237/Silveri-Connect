import { useEffect, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { AmbientBackground } from "./components/AmbientBackground";
import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { ProofBar } from "./components/ProofBar";
import { Goals } from "./components/Goals";
import { Products } from "./components/Products";
import { Journey } from "./components/Journey";
import { Industries } from "./components/Industries";
import { WhyUs } from "./components/WhyUs";
import { Testimonials } from "./components/Testimonials";
import { NFCShowcase } from "./components/NFCShowcase";
import { Pricing } from "./components/Pricing";
import { AboutStrip } from "./components/AboutStrip";
import { FAQ } from "./components/FAQ";
import { StartCTA } from "./components/StartCTA";
import { Footer } from "./components/Footer";
import { MobileNav } from "./components/MobileNav";
import { ReviewStudio } from "./components/ReviewStudio";
import { DemoShowcase } from "./components/DemoShowcase";
import { ReviewPage } from "./components/ReviewPage";
import { ChangelogPage } from "./components/ChangelogPage";
import { DemoHubPage } from "./components/DemoHubPage";
import { NotFoundPage } from "./components/NotFoundPage";
import { AdminPage } from "./components/product/AdminPage";
import { OwnerPage } from "./components/product/OwnerPage";
import { OwnerLoginPage } from "./components/product/OwnerLoginPage";
import { PublicReviewPage } from "./components/product/PublicReviewPage";
import { PublicMenuPage } from "./components/product/PublicMenuPage";
import { PublicQueuePage } from "./components/product/PublicQueuePage";
import { BrandFinderPage } from "./components/product/BrandFinderPage";
import { FindPage } from "./components/product/FindPage";
import { ShortLinkPage } from "./components/product/ShortLinkPage";
import { CustomerPage } from "./components/product/CustomerPage";
import { parseRoute } from "./lib/routes";
import { parseReviewConfig } from "./lib/review";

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

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-gradient-to-r from-amber-600 via-amber-400 to-silver-200"
    />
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

  if (route.name === "legacy-review") {
    const legacyConfig = parseReviewConfig(location.hash);
    if (/silveri\s*demo/i.test(legacyConfig.business)) {
      return <LegacyDemoRedirect />;
    }
    return <ReviewPage initialHash={location.hash} />;
  }
  if (route.name === "admin") {
    return <AdminPage />;
  }
  if (route.name === "owner-login") {
    return <OwnerLoginPage />;
  }
  if (route.name === "owner") {
    return <OwnerPage token={route.token} />;
  }
  if (route.name === "review") {
    return (
      <PublicReviewPage
        slug={route.slug}
        qrId={route.qrId}
        restaurantId={route.restaurantId}
        storeCode={route.storeCode}
      />
    );
  }
  if (route.name === "menu") {
    return <PublicMenuPage slug={route.slug} />;
  }
  if (route.name === "queue") {
    return <PublicQueuePage slug={route.slug} />;
  }
  if (route.name === "store") {
    if (route.purpose === "menu") return <PublicMenuPage slug={route.code} />;
    if (route.purpose === "queue") return <PublicQueuePage slug={route.code} />;
    return <PublicReviewPage slug={route.code} qrId="" restaurantId="" storeCode={route.code} />;
  }
  if (route.name === "short") {
    return <ShortLinkPage code={route.code} />;
  }
  if (route.name === "brand") {
    return (
      <BrandFinderPage
        brandId={route.brandId}
        purpose={route.purpose}
        currentStoreCode={route.storeCode}
      />
    );
  }
  if (route.name === "customer") {
    return <CustomerPage id={route.id} />;
  }
  if (route.name === "changelog") {
    return <ChangelogPage />;
  }
  if (route.name === "demo") {
    return <DemoHubPage />;
  }
  if (route.name === "find") {
    return <FindPage initialQuery={route.query} initialSort={route.sort} />;
  }
  if (route.name === "not-found") {
    return <NotFoundPage />;
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden pb-24 md:pb-0">
      <ScrollProgress />

      <AmbientBackground />

      <Nav />

      <main id="main-content">
        <Hero />
        <ProofBar />
        <Goals />
        <Products />
        <Journey />
        <Industries />
        <WhyUs />
        <Testimonials />
        <NFCShowcase />
        <Pricing />
        <AboutStrip />
        <FAQ />
        <DemoShowcase />
        <ReviewStudio />
        <StartCTA />
      </main>

      <Footer />
      <MobileNav />
    </div>
  );
}

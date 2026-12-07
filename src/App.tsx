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
import { ReviewPage, shouldShowReviewPage } from "./components/ReviewPage";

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
  const [hash, setHash] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash
  );

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (shouldShowReviewPage(hash)) {
    return <ReviewPage initialHash={hash} />;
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
        <ReviewStudio />
        <StartCTA />
      </main>

      <Footer />
      <MobileNav />
    </div>
  );
}

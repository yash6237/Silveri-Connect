import { motion, useScroll, useSpring } from "framer-motion";
import { AmbientBackground } from "./AmbientBackground";
import { Nav } from "./Nav";
import { Hero } from "./Hero";
import { ProofBar } from "./ProofBar";
import { Goals } from "./Goals";
import { Products } from "./Products";
import { Journey } from "./Journey";
import { Industries } from "./Industries";
import { WhyUs } from "./WhyUs";
import { Testimonials } from "./Testimonials";
import { NFCShowcase } from "./NFCShowcase";
import { Pricing } from "./Pricing";
import { AboutStrip } from "./AboutStrip";
import { FAQ } from "./FAQ";
import { StartCTA } from "./StartCTA";
import { Footer } from "./Footer";
import { MobileNav } from "./MobileNav";
import { ReviewStudio } from "./ReviewStudio";
import { DemoShowcase } from "./DemoShowcase";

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

/**
 * The marketing page is its own lazy chunk. QR routes never download the
 * animated orb, the landing sections or framer-motion.
 */
export function LandingPage() {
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

export default LandingPage;

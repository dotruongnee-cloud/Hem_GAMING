import Script from "next/script";
import { HeroSection } from "@/components/HeroSection";
import { Navbar } from "@/components/Navbar";
import { PromotionsCountdown } from "@/components/PromotionsCountdown";
import { SiteFooter } from "@/components/SiteFooter";
import { SpaceAndAmenities } from "@/components/SpaceAndAmenities";
import { TopMarquee } from "@/components/TopMarquee";
import { apiOrigin } from "@/data/hemData";

export default function HomePage() {
  return (
    <>
      <Script
        src={`${apiOrigin}/widget.js`}
        data-server={apiOrigin}
        strategy="lazyOnload"
      />
      <TopMarquee />
      <Navbar />
      <main>
        <HeroSection />
        <PromotionsCountdown />
        <SpaceAndAmenities />
        <SiteFooter />
      </main>
    </>
  );
}

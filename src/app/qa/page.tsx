import { CircleHelp } from "lucide-react";
import { FaqSection } from "@/components/FaqSection";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { TopMarquee } from "@/components/TopMarquee";

export const metadata = {
  title: "Q&A — Câu hỏi thường gặp | HEM Gaming",
  description: "Giải đáp nhanh về giá chơi, đặt máy, giờ hoạt động và tiện ích tại HEM Gaming.",
};

export default function QuestionsPage() {
  return (
    <>
      <TopMarquee />
      <Navbar />
      <main>
        <section className="bg-grid-purple border-b border-violet-100 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <p className="font-mono inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-violet-600">
              <CircleHelp size={15} aria-hidden="true" /> Hỗ trợ game thủ
            </p>
            <h1 className="font-display mt-3 text-4xl font-bold uppercase text-purple-950 sm:text-6xl">Q&amp;A <span className="text-violet-600">HEM Gaming</span></h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-violet-950/65 sm:text-base">
              Các thông tin thường cần trước khi ghé quán hoặc đặt máy.
            </p>
          </div>
        </section>
        <FaqSection />
        <SiteFooter />
      </main>
    </>
  );
}

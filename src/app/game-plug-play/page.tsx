import { Gamepad2 } from "lucide-react";
import { GameLibrary } from "@/components/GameLibrary";
import { Navbar } from "@/components/Navbar";
import { TopMarquee } from "@/components/TopMarquee";

export const metadata = {
  title: "GAME Plug & Play — HEM Gaming",
  description: "Khám phá và tìm kiếm các tựa game cài sẵn tại HEM Gaming.",
};

export default function GamePlugAndPlayPage() {
  return (
    <>
      <TopMarquee />
      <Navbar />
      <main>
        <section className="bg-grid-purple border-b border-violet-100 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <p className="font-mono inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-violet-600">
              <Gamepad2 size={15} aria-hidden="true" /> 14 tựa game · Cài sẵn
            </p>
            <h1 className="font-display mt-3 text-4xl font-bold uppercase text-purple-950 sm:text-6xl">GAME <span className="text-violet-600">Plug &amp; Play</span></h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-violet-950/65 sm:text-base">
              Chọn game yêu thích, tìm theo thể loại hoặc gọi HEM nếu bạn muốn cài thêm tựa game khác.
            </p>
          </div>
        </section>
        <GameLibrary />
      </main>
    </>
  );
}

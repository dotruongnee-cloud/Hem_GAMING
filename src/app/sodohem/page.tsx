import { ArrowDown, MapPinned } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SpecsAndPricing } from "@/components/SpecsAndPricing";
import { TopMarquee } from "@/components/TopMarquee";

export const metadata = {
  title: "Sơ đồ máy & cấu hình — HEM Gaming",
  description: "Xem trạng thái trực tiếp 40 máy, cấu hình và giá tại HEM Gaming; chọn máy còn trống để gửi yêu cầu đặt chỗ.",
};

export default function SeatMapPage() {
  return (
    <>
      <TopMarquee />
      <Navbar />
      <main>
        <section className="bg-grid-purple border-b border-violet-100 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <p className="font-mono inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-violet-600">
              <MapPinned size={15} aria-hidden="true" /> Chọn chỗ ngồi, vào trận
            </p>
            <h1 className="font-display mt-3 text-4xl font-bold uppercase text-purple-950 sm:text-6xl">Sơ đồ HEM Gaming</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-violet-950/65 sm:text-base">
              Theo dõi trạng thái 40 máy theo thời gian thực, xem cấu hình và giá. Chọn máy còn trống trên sơ đồ để gửi yêu cầu đặt chỗ.
            </p>
            <a href="#so-do-may" className="mt-5 inline-flex min-h-11 items-center gap-2 bg-purple-950 px-4 text-sm font-extrabold text-white transition hover:bg-violet-700">
              <ArrowDown size={16} aria-hidden="true" /> Xem sơ đồ và đặt máy
            </a>
          </div>
        </section>
        <SpecsAndPricing />
      </main>
    </>
  );
}

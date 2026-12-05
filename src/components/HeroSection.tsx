"use client";

import Image from "next/image";
import { ArrowRight, Clock3, Phone } from "lucide-react";
import { useBooking } from "./booking/BookingProvider";

export function HeroSection() {
  const { openBooking } = useBooking();

  return (
    <section
      id="top"
      className="relative isolate min-h-[min(760px,calc(100svh-8rem))] overflow-hidden bg-[#0b0d14] text-white"
    >
      <figure className="absolute inset-0">
        <Image
          src="/trongmaylanh.jpg"
          alt="Dãy máy tính trong phòng máy lạnh tại HEM Gaming"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[58%_50%]"
        />
        <div
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,9,13,.94)_0%,rgba(8,9,13,.76)_36%,rgba(8,9,13,.16)_78%),linear-gradient(0deg,rgba(8,9,13,.5),transparent_38%)]"
          aria-hidden="true"
        />
        <figcaption className="sr-only">
          Không gian phòng máy lạnh 24/7 của HEM Gaming
        </figcaption>
      </figure>

      <div className="relative mx-auto flex min-h-[min(760px,calc(100svh-8rem))] max-w-7xl items-end px-4 pb-14 pt-20 sm:items-center sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-3xl">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <span className="h-px w-8 bg-violet-300" aria-hidden="true" />
            Phòng máy tại ngã tư Hoàng Hoa Thám
          </p>
          <h1 className="font-display mt-5 text-5xl font-semibold leading-[1.04] text-white sm:text-6xl lg:text-7xl">
            Vào HEM.
            <br />
            Bắt chất.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-200 sm:text-lg">
            Mở cửa 24/7, có phòng máy lạnh và khu vực ngoài dành cho khách hút thuốc.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="/sodohem"
              className="inline-flex min-h-12 items-center gap-2 rounded-md bg-violet-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-violet-600"
            >
              Xem sơ đồ máy
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <button
              onClick={() => openBooking()}
              type="button"
              className="inline-flex min-h-12 items-center gap-2 rounded-md border border-white/40 bg-black/35 px-5 text-sm font-medium text-white transition-colors hover:border-white/70 hover:bg-black/55"
            >
              <Phone size={16} aria-hidden="true" />
              Đặt máy nhanh
            </button>
          </div>

          <p className="mt-7 flex items-center gap-2 text-sm text-slate-200">
            <Clock3 size={16} className="text-violet-200" aria-hidden="true" />
            Mở cửa cả tuần và ngày lễ
          </p>
        </div>
      </div>
    </section>
  );
}

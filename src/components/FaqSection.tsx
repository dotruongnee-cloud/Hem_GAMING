"use client";

import { ArrowDown, MapPinned, Phone } from "lucide-react";
import { faqs, contact } from "@/data/hemData";
import { useBooking } from "./booking/BookingProvider";

export function FaqSection() {
  const { openBooking } = useBooking();

  return (
    <section className="border-y border-violet-100 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mb-8 text-center">
          <p className="font-mono text-xs font-bold uppercase tracking-[.2em] text-violet-600">Cần biết trước khi tới</p>
          <h2 className="font-display mt-2 text-3xl font-bold uppercase text-purple-950 sm:text-4xl">Câu hỏi thường gặp</h2>
          <p className="mt-2 text-sm text-violet-950/60">Thông tin nhanh về giá chơi, phòng máy và cách đặt chỗ.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {faqs.map((faq) => (
            <details key={faq.question} className="group border border-violet-200 bg-white p-4 open:border-violet-400">
              <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-3 text-sm font-extrabold text-purple-950 marker:hidden">
                {faq.question}
                <ArrowDown size={16} className="shrink-0 text-violet-500 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-3 border-t border-violet-100 pt-3 text-sm leading-6 text-violet-950/65">{faq.answer}</p>
              {faq.question.startsWith("Làm sao") && (
                <button type="button" onClick={() => openBooking()} className="mt-3 inline-flex items-center gap-2 text-xs font-extrabold text-violet-700 underline underline-offset-4">
                  <Phone size={14} aria-hidden="true" /> Đặt máy nhanh
                </button>
              )}
              {faq.question.startsWith("HEM Gaming nằm") && (
                <a href={contact.maps} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-xs font-extrabold text-violet-700 underline underline-offset-4">
                  <MapPinned size={14} aria-hidden="true" /> Mở Google Maps
                </a>
              )}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

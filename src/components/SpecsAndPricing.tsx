"use client";

import { useState } from "react";
import { Columns3, List } from "lucide-react";
import { formatPrice, rigs } from "@/data/hemData";
import { InteractiveSeatMap } from "./InteractiveSeatMap";

export function SpecsAndPricing() {
  const [comparison, setComparison] = useState(false);
  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <InteractiveSeatMap />
        <div id="bang-gia" className="pt-16 sm:pt-20">
          <div className="mb-9 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-[.2em] text-violet-600">Rõ cấu hình · Rõ giá</p>
            <h2 className="font-display mt-2 text-3xl font-bold uppercase text-purple-950 sm:text-4xl">Bảng giá & cấu hình máy</h2>
            <p className="mt-3 text-sm text-violet-950/65 sm:text-base">Cả ba dàn đồng giá <strong className="text-violet-700">{formatPrice(rigs[0].price)}/giờ</strong>, mở cửa 24/7.</p>
          </div>
          <div className="mb-5 flex justify-center">
            <div className="inline-flex border border-violet-200 bg-white p-1" role="group" aria-label="Chế độ xem cấu hình">
              <button type="button" onClick={() => setComparison(false)} aria-pressed={!comparison} className={`inline-flex min-h-9 items-center gap-2 px-4 text-xs font-bold ${!comparison ? "bg-violet-700 text-white" : "text-violet-700 hover:bg-violet-50"}`}>
                <List size={14} aria-hidden="true" />Thẻ cấu hình
              </button>
              <button type="button" onClick={() => setComparison(true)} aria-pressed={comparison} className={`inline-flex min-h-9 items-center gap-2 px-4 text-xs font-bold ${comparison ? "bg-violet-700 text-white" : "text-violet-700 hover:bg-violet-50"}`}>
                <Columns3 size={14} aria-hidden="true" />So sánh nhanh
              </button>
            </div>
          </div>
          {!comparison ? (
            <div className="grid gap-4 md:grid-cols-3">
              {rigs.map((rig, index) => (
                <article key={rig.key} className={`clip-cyber border bg-white p-5 sm:p-6 ${index === 1 ? "border-violet-400 shadow-[0_16px_50px_-36px_rgba(124,58,237,.6)]" : "border-violet-200"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="bg-violet-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-violet-700">{rig.label}</span>
                    <span className="text-[11px] font-semibold text-violet-400">{rig.description}</span>
                  </div>
                  <h3 className="font-display mt-4 text-2xl font-bold uppercase text-purple-950">{rig.name}</h3>
                  <p className="font-mono mt-1 text-2xl font-bold text-violet-700">{formatPrice(rig.price)}<span className="ml-1 text-xs font-semibold text-violet-400">/giờ</span></p>
                  <dl className="mt-5 divide-y divide-violet-100 border-y border-violet-100 text-sm">
                    {[["CPU", rig.cpu], ["RAM", rig.ram], ["VGA", rig.gpu], ["Màn hình", rig.monitor]].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3 py-3">
                        <dt className="text-violet-500">{label}</dt>
                        <dd className="text-right font-bold text-purple-950">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto border border-violet-200 bg-white">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <caption className="sr-only">So sánh cấu hình và giá ba dàn máy tại HEM Gaming</caption>
                <thead className="bg-violet-50 text-xs uppercase tracking-wide text-violet-700">
                  <tr>{["Dàn máy", "CPU", "VGA", "RAM", "Màn hình", "Giá/giờ"].map((heading) => <th key={heading} scope="col" className="px-4 py-3 font-extrabold">{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-violet-100">
                  {rigs.map((rig) => (
                    <tr key={rig.key} className="hover:bg-violet-50/50">
                      <th scope="row" className="px-4 py-4 font-extrabold text-purple-950">{rig.name}</th>
                      <td className="px-4 py-4">{rig.cpu}</td>
                      <td className="px-4 py-4 font-bold text-violet-700">{rig.gpu}</td>
                      <td className="px-4 py-4">{rig.ram}</td>
                      <td className="px-4 py-4">{rig.monitor}</td>
                      <td className="font-mono px-4 py-4 font-bold text-violet-700">{formatPrice(rig.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

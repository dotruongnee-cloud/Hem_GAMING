"use client";

import { ArrowUpRight, Clock3, Eye, Gamepad2, MapPin, Phone, Wallet } from "lucide-react";
import { contact } from "@/data/hemData";
import { useBooking } from "./booking/BookingProvider";

const visitorSteps = [
  { number: "01", title: "Mở chỉ đường", detail: "Điểm đến là HEM Gaming tại ngã tư Hoàng Hoa Thám.", Icon: MapPin },
  { number: "02", title: "Tìm bảng hiệu HEM", detail: "Bảng hiệu ở mặt tiền quán, thuận tiện nhận ra khi tới nơi.", Icon: Eye },
  { number: "03", title: "Chọn khu vực chơi", detail: "Có phòng máy lạnh 24/7 và khu vực ngoài hút thuốc.", Icon: Gamepad2 },
];

export function SiteFooter() {
  const { notify } = useBooking();
  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(contact.phoneCompact);
      notify(`Đã sao chép SĐT/Zalo: ${contact.phone}`);
    } catch {
      notify(`SĐT/Zalo: ${contact.phone}`);
    }
  }

  return (
    <>
      <section id="lan-dau" className="border-y border-white/10 bg-[#11141c] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="mb-8 max-w-3xl sm:mb-10">
            <p className="mb-3 text-sm font-medium text-violet-300">Lần đầu đến quán</p>
            <h2 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Tìm HEM Gaming
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">
              Một vài thông tin nhanh để bạn tìm quán và chọn khu vực chơi dễ hơn.
            </p>
            <a
              href={contact.maps}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-violet-700 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-600"
            >
              Mở chỉ đường Google Maps
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </header>
          <ol className="grid gap-3 md:grid-cols-3">
            {visitorSteps.map(({ number, title, detail, Icon }) => (
              <li
                key={number}
                className="rounded-xl border border-white/10 bg-[#0b0d14] p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#1a1e28] text-slate-200">
                    <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    Bước {number}
                  </span>
                </div>
                <h3 className="font-display mt-4 text-lg font-medium text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <footer id="dia-chi" className="bg-[#0b0d14] pb-6 pt-12 text-white sm:pt-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <a href="/#top" className="font-display text-2xl font-semibold">HEM <span className="text-violet-300">Gaming</span></a>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-300">Phòng máy thân thiện, cấu hình rõ ràng, giá chuẩn sinh viên. Có phòng máy lạnh 24/7 và khu vực hút thuốc riêng biệt.</p>
            <ul className="mt-6 space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <MapPin size={18} className="mt-0.5 shrink-0 text-slate-400" />
                <span><strong className="block">{contact.address}</strong><a className="mt-1 inline-block text-xs text-purple-200 underline" href={contact.maps} target="_blank" rel="noopener noreferrer">Mở trên Google Maps</a></span>
              </li>
              <li className="flex items-start gap-3"><Clock3 size={18} className="mt-0.5 shrink-0 text-slate-400" /><span><strong className="block">Mở cửa 24/7 · Cả tuần và ngày lễ</strong><small className="text-xs text-slate-400">Combo Sáng 08:00–12:00 · Combo Đêm 23:00–07:00</small></span></li>
              <li className="flex items-start gap-3"><Phone size={18} className="mt-0.5 shrink-0 text-slate-400" /><span><a className="font-medium" href={`tel:${contact.phoneCompact}`}>{contact.phone}</a><button type="button" onClick={copyPhone} className="ml-3 text-xs text-violet-200 underline underline-offset-4">Sao chép SĐT</button></span></li>
              <li className="flex items-start gap-3"><Wallet size={18} className="mt-0.5 shrink-0 text-slate-400" /><span>Hỗ trợ tiền mặt và chuyển khoản ngân hàng qua QR.</span></li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-2">
              <a href={contact.zalo} target="_blank" rel="noopener noreferrer" className="rounded-md border border-white/15 px-3 py-2 text-xs font-medium transition-colors hover:bg-white/5">Chat Zalo</a>
              <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="rounded-md border border-white/15 px-3 py-2 text-xs font-medium transition-colors hover:bg-white/5">Facebook</a>
              <a href="/tuyen-dung" className="rounded-md border border-white/15 px-3 py-2 text-xs font-medium transition-colors hover:bg-white/5">Tuyển dụng</a>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#11141c]">
            <div className="flex items-center justify-between gap-3 border-b border-white/15 px-4 py-3 text-xs">
              <span className="font-medium text-white">Bản đồ đến HEM Gaming</span>
              <a href={contact.maps} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-violet-200 underline underline-offset-4">Xem bản đồ lớn <ArrowUpRight size={14} aria-hidden="true" /></a>
            </div>
            <iframe title="Bản đồ HEM Gaming tại ngã tư Hoàng Hoa Thám" src={contact.mapsEmbed} className="h-64 w-full border-0 sm:h-72" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        </div>
        <div className="mx-auto mt-9 max-w-7xl border-t border-white/10 px-4 pt-5 text-center text-xs text-slate-400 sm:px-6">
          © {new Date().getFullYear()} HEM GAMING — Ngã tư Hoàng Hoa Thám. Mở cửa 24/7.
        </div>
      </footer>
    </>
  );
}

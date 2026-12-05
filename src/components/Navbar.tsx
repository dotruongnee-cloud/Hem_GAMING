"use client";

import { CircleHelp, Gamepad2, MapPinned, Menu, Phone, Store, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { assets } from "@/data/hemData";
import { useBooking } from "./booking/BookingProvider";

const links = [
  { href: "/sodohem", label: "Sơ đồ máy", icon: MapPinned },
  { href: "/game-plug-play", label: "GAME Plug & Play", icon: Gamepad2 },
  { href: "/hub", label: "HẺM HUB", icon: Store },
  { href: "/qa", label: "Q&A", icon: CircleHelp },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { openBooking } = useBooking();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0d14]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href="/" className="flex shrink-0 items-center gap-2" aria-label="HEM Gaming - Trang chủ">
          <Image src={assets.logo} alt="" width={50} height={44} className="h-10 w-12 object-contain" priority />
          <span className="font-display max-[359px]:hidden text-lg font-semibold text-white">
            HEM <span className="text-violet-300">GAMING</span>
          </span>
        </a>
        <nav
          className={`${menuOpen ? "absolute left-0 right-0 top-full block border-b border-white/10 bg-[#11141c] p-3" : "hidden"} lg:static lg:block lg:border-0 lg:bg-transparent lg:p-0`}
          aria-label="Điều hướng chính"
        >
          <ul className="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-0.5">
            {links.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <a
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-10 items-center gap-2 rounded-md border border-transparent px-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
                >
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </a>
              </li>
            ))}
            <li className="lg:hidden">
              <a href="/tuyen-dung" onClick={() => setMenuOpen(false)} className="flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white">Tuyển dụng</a>
            </li>
          </ul>
        </nav>
        <div className="flex shrink-0 items-center gap-2 max-[359px]:gap-1">
          <button
            type="button"
            onClick={() => openBooking()}
            aria-label="Đặt máy nhanh"
            className="inline-flex min-h-10 items-center gap-2 rounded-md bg-violet-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-violet-600 sm:px-4 sm:text-sm max-[359px]:w-10 max-[359px]:justify-center max-[359px]:px-0"
          >
            <Phone size={15} aria-hidden="true" />
            <span className="max-[359px]:hidden sm:hidden">Đặt máy</span>
            <span className="hidden sm:inline">Đặt máy nhanh</span>
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label={menuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
            aria-expanded={menuOpen}
            className="grid h-10 w-10 place-items-center rounded-md border border-white/15 text-slate-200 transition-colors hover:bg-white/5 lg:hidden"
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
    </header>
  );
}

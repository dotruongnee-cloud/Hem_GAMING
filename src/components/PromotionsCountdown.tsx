"use client";

import { useEffect, useState } from "react";
import { Clock3, Coins, Droplets, Gamepad2, Gift, Moon, Sun, Timer } from "lucide-react";
import { comboOffers, formatPrice, offers } from "@/data/hemData";

type Countdown = {
  state: string;
  title: string;
  price: string;
  detail: string;
  label: string;
  time: string;
  active: boolean;
};

const initialCountdown: Countdown = {
  state: "Đang cập nhật khung giờ",
  title: "Ưu đãi theo khung giờ",
  price: "00.000đ",
  detail: "Đang tải thời gian ưu đãi",
  label: "Thời gian còn lại",
  time: "00:00:00",
  active: false,
};

function getCountdown(): Countdown {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const now = Number(values.hour) * 3600 + Number(values.minute) * 60 + Number(values.second);
  const morning = comboOffers[0];
  const night = comboOffers[1];
  let selectedOffer = morning;
  let state = `${morning.name} sắp bắt đầu`;
  let label = "Bắt đầu sau";
  let remaining = morning.startHour * 3600 - now;
  let active = false;

  if (now >= night.startHour * 3600 || now < night.endHour * 3600) {
    selectedOffer = night;
    state = `${night.name} đang diễn ra`;
    label = "Kết thúc sau";
    remaining = now >= night.startHour * 3600
      ? (24 + night.endHour) * 3600 - now
      : night.endHour * 3600 - now;
    active = true;
  } else if (now >= morning.startHour * 3600 && now < morning.endHour * 3600) {
    selectedOffer = morning;
    state = `${morning.name} đang diễn ra`;
    label = "Kết thúc sau";
    remaining = morning.endHour * 3600 - now;
    active = true;
  } else if (now >= morning.endHour * 3600) {
    selectedOffer = night;
    state = `${night.name} sắp bắt đầu`;
    remaining = night.startHour * 3600 - now;
  }

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  const time = [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  return {
    state,
    title: selectedOffer.name,
    price: formatPrice(selectedOffer.price),
    detail: selectedOffer.detail,
    label,
    time,
    active,
  };
}

export function PromotionsCountdown() {
  const [countdown, setCountdown] = useState(initialCountdown);
  useEffect(() => {
    const update = () => setCountdown(getCountdown());
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const ComboIcon = countdown.title === "Combo Sáng" ? Sun : Moon;
  const timeSegments = countdown.time.split(":");
  const segmentLabels = ["Giờ", "Phút", "Giây"];
  const offerIcons = [Coins, Droplets, Gamepad2, Sun];

  return (
    <section id="khuyen-mai" className="border-y border-white/10 bg-[#0b0d14] py-16 text-white sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <header className="mb-8 max-w-3xl sm:mb-10">
          <p className="mb-3 text-sm font-medium text-violet-300">Ưu đãi tại quán</p>
          <h2 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
            Khung giờ chơi và quà tặng
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">
            Nạp tài khoản hoặc chọn Combo Sáng, Combo Đêm để nhận nước uống.
          </p>
        </header>

        <div className="grid gap-6 rounded-xl border border-white/10 bg-[#11141c] p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${countdown.active ? "bg-violet-300" : "bg-slate-500"}`}
                aria-hidden="true"
              />
              {countdown.state}
            </p>
            <h3 className="font-display mt-4 text-2xl font-medium sm:text-3xl">
              {countdown.title}
            </h3>
            <p className="font-display mt-2 text-4xl font-medium tabular-nums sm:text-5xl">
              {countdown.price}
            </p>
            <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-slate-300">
              <Clock3 size={16} className="mt-1 shrink-0 text-slate-400" aria-hidden="true" />
              {countdown.detail}
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#0b0d14] p-4 sm:p-5 lg:min-w-[21rem]">
            <p className="flex items-center justify-center gap-2 text-sm text-slate-300">
              <Timer size={15} className="text-violet-300" aria-hidden="true" />
              {countdown.label}
            </p>
            <div
              className="mt-4 grid grid-cols-3 gap-2"
              role="timer"
              aria-label={`${countdown.label} ${countdown.time}`}
            >
              {timeSegments.map((segment, index) => (
                <div
                  key={segmentLabels[index]}
                  className="rounded-md border border-white/10 bg-[#151922] px-2 py-3 text-center sm:px-3"
                >
                  <time className="font-mono block text-2xl font-medium tabular-nums text-white sm:text-3xl">
                    {segment}
                  </time>
                  <span className="mt-1 block text-xs text-slate-400">
                    {segmentLabels[index]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-2">
          {offers.map((offer, index) => {
            const OfferIcon = offerIcons[index] || Gift;
            return (
              <article
                key={offer.title}
                className="grid min-h-32 grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-4 rounded-xl border border-white/10 bg-[#11141c] p-4 transition-colors hover:border-white/20 hover:bg-[#151922] sm:min-h-36 sm:p-5"
              >
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#1a1e28] text-slate-300">
                  <OfferIcon size={18} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-slate-400">{offer.label}</span>
                    <span className="font-mono text-sm font-medium tabular-nums text-violet-200">
                      {offer.value}
                    </span>
                  </div>
                  <h3 className="font-display mt-2 text-base font-medium leading-snug text-white sm:text-lg">
                    {offer.title}
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-slate-400">{offer.detail}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

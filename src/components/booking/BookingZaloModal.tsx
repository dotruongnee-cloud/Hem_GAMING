"use client";

import {
  CalendarCheck,
  CalendarClock,
  Check,
  ChevronRight,
  Gamepad2,
  Info,
  Monitor,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { contact, formatPrice, rigs, roomTypes } from "@/data/hemData";
import { requestPcBooking } from "./pcBookingSocket";

export type BookingRequest = {
  rigKey?: string;
  pcNumber?: number;
};

type Props = {
  isOpen: boolean;
  request: BookingRequest;
  onClose: () => void;
  notify: (message: string) => void;
};

type SelectedMachineCardProps = {
  pcNumber: number;
  rigName: string;
  price: number;
  room: string;
  roomIsAutomatic: boolean;
};

function getMinimumArrivalTime() {
  const minimum = new Date(Date.now() + 60_000);
  minimum.setSeconds(0, 0);
  return new Date(minimum.getTime() - minimum.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function SelectedMachineCard({
  pcNumber,
  rigName,
  price,
  room,
  roomIsAutomatic,
}: SelectedMachineCardProps) {
  return (
    <section
      aria-label={`Máy ${pcNumber} đã chọn`}
      className="relative mt-5 rounded-2xl border border-violet-300 bg-gradient-to-br from-white via-violet-50 to-purple-100/80 p-4 pt-7 shadow-[inset_0_1px_0_rgba(255,255,255,.9)] sm:p-5 sm:pt-8"
    >
      <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-violet-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-md shadow-violet-300/60">
        <Check size={15} strokeWidth={3} aria-hidden="true" />
        Máy bạn đã chọn
      </div>
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-4">
        <div className="relative grid h-14 w-14 place-items-center rounded-xl border border-violet-200 bg-white text-violet-700 shadow-sm sm:h-20 sm:w-20">
          <Monitor className="h-9 w-9 sm:h-12 sm:w-12" strokeWidth={1.6} aria-hidden="true" />
          <span className="absolute left-1/2 top-[31%] -translate-x-1/2 font-display text-sm font-bold text-violet-700 sm:text-lg">H</span>
          <Sparkles className="absolute -right-1 -top-1 h-4 w-4 text-fuchsia-500" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="font-display text-xl font-bold leading-tight text-purple-950 sm:text-3xl">
            Máy #{String(pcNumber).padStart(2, "0")}
          </h3>
          <p className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full bg-violet-200/80 px-2.5 py-1 text-[10px] font-extrabold leading-4 text-violet-950 sm:text-xs">
            <span className="truncate">{rigName}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{roomIsAutomatic ? "Phòng máy lạnh · Tự động" : room}</span>
          </p>
        </div>
        <div className="col-span-2 flex items-center justify-between border-t border-violet-200 pt-2.5 text-right sm:col-span-1 sm:block sm:border-l sm:border-t-0 sm:border-violet-300 sm:pt-0 sm:pl-5">
          <p className="font-display whitespace-nowrap text-lg font-bold leading-tight text-violet-700 sm:text-3xl">
            {formatPrice(price)}
          </p>
          <p className="mt-1 text-xs font-bold text-violet-600 sm:text-base">/giờ</p>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-5 text-violet-950/80 sm:ml-1 sm:text-xs">
        <Info size={15} className="mt-0.5 shrink-0 text-violet-700" aria-hidden="true" />
        {roomIsAutomatic
          ? "Máy từ 19 trở đi tự động vào Phòng máy lạnh 24/7."
          : "Thông tin máy được tự động nhận diện; bạn có thể chọn khu vực phòng bên dưới."}
      </p>
    </section>
  );
}

function BookingModalHeader({ onClose }: { onClose: () => void }) {
  return (
    <header className="relative overflow-hidden border-b border-violet-200 bg-gradient-to-br from-white via-violet-50 to-purple-100 px-5 pb-5 pt-6 sm:px-8 sm:pb-6 sm:pt-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-5 -top-8 hidden h-48 w-56 sm:block">
        <div className="absolute right-8 top-8 h-32 w-32 rotate-12 rounded-[2rem] bg-gradient-to-br from-violet-200/80 to-fuchsia-200/70" />
        <Sparkles className="absolute right-32 top-5 h-7 w-7 text-violet-300" />
        <Sparkles className="absolute right-4 top-28 h-5 w-5 text-fuchsia-400" />
        <div className="absolute right-8 top-14 grid h-20 w-24 -rotate-6 place-items-center rounded-2xl border-2 border-violet-300 bg-white/80 text-violet-700 shadow-lg shadow-violet-300/40">
          <Gamepad2 size={42} strokeWidth={1.7} />
          <span className="absolute bottom-1 font-display text-xs font-bold">HẺM</span>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng hộp thoại đặt máy"
        className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-xl border border-violet-200 bg-white/90 text-violet-800 transition hover:border-violet-400 hover:bg-white focus-visible:outline-2 focus-visible:outline-violet-600"
      >
        <X size={20} aria-hidden="true" />
      </button>
      <div className="relative max-w-[34rem] pr-10 sm:pr-24">
        <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.14em] text-violet-800 sm:text-xs sm:tracking-[.18em]">
          <Sparkles size={16} className="shrink-0 text-violet-600" aria-hidden="true" />
          HẺM GAMING <span aria-hidden="true">·</span> ĐẶT MÁY ONLINE
        </p>
        <h2 id="booking-title" className="font-display mt-2 text-2xl font-bold leading-tight text-purple-950 sm:text-4xl">
          Đặt máy của bạn
        </h2>
        <div className="mt-2 h-1 w-16 rounded-full bg-violet-600" />
        <p className="mt-3 text-sm font-medium leading-6 text-violet-950/80 sm:text-base">
          Hoàn tất thông tin để giữ chỗ nhanh chóng nhé! <Sparkles size={14} className="inline text-violet-600" aria-hidden="true" />
        </p>
      </div>
      <div className="relative mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3">
        <a
          href={`tel:${contact.phoneCompact}`}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-purple-950 px-2 text-xs font-extrabold text-white transition hover:bg-violet-900 focus-visible:outline-2 focus-visible:outline-violet-600 sm:text-base"
        >
          <Phone size={17} aria-hidden="true" />
          Gọi {contact.phone}
        </a>
        <a
          href={contact.zalo}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0068FF] px-2 text-sm font-extrabold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-violet-600 sm:text-base"
        >
          <Send size={17} aria-hidden="true" />
          Nhắn Zalo
        </a>
      </div>
    </header>
  );
}

export function BookingZaloModal({ isOpen, request, onClose, notify }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [rigKey, setRigKey] = useState(request.rigKey || rigs[0].key);
  const [room, setRoom] = useState(roomTypes[0]);
  const [quantity, setQuantity] = useState("1");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [arrivalAt, setArrivalAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isSeatBooking = Number.isInteger(request.pcNumber);
  const roomIsAutomatic = isSeatBooking && (request.pcNumber ?? 0) >= 19;
  const bookingRoom = roomIsAutomatic ? roomTypes[0] : room;
  const selectedRig = rigs.find((rig) => rig.key === rigKey) || rigs[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setRigKey(request.rigKey || rigs[0].key);
    setRoom(roomTypes[0]);
    setName("");
    setPhone("");
    setArrivalAt("");
    setQuantity("1");
  }, [isOpen, request.pcNumber, request.rigKey]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isSeatBooking && request.pcNumber) {
        const arrivalTimestamp = new Date(arrivalAt).getTime();
        if (!Number.isFinite(arrivalTimestamp) || arrivalTimestamp <= Date.now()) {
          notify("Vui lòng chọn ngày và giờ dự kiến đến trong tương lai.");
          return;
        }
        const result = await requestPcBooking({
          number: request.pcNumber,
          name: name.trim(),
          phone: phone.trim(),
          room: bookingRoom,
          arrivalAt: arrivalTimestamp,
        });
        if (!result.ok) {
          notify(result.error || "Không thể gửi yêu cầu đặt máy. Vui lòng thử lại.");
          return;
        }
        onClose();
        notify(`Đã gửi yêu cầu Máy ${String(request.pcNumber).padStart(2, "0")}. Thu ngân sẽ liên hệ xác nhận.`);
        return;
      }

      const message = `Chào HEM Gaming, mình muốn đặt ${quantity} máy ${selectedRig.name} (${room}).`;
      const zaloWindow = window.open(contact.zalo, "_blank", "noopener,noreferrer");
      try {
        await navigator.clipboard.writeText(message);
        notify(zaloWindow ? "Đã sao chép thông tin đặt máy. Dán tin nhắn trong Zalo để gửi nhé." : "Đã sao chép tin nhắn. Mở Zalo để gửi yêu cầu đặt máy.");
      } catch {
        notify(`Đang mở Zalo. Bạn có thể gọi ${contact.phone} để được hỗ trợ.`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      aria-labelledby="booking-title"
      className="booking-dialog m-auto max-h-[92dvh] w-[min(94vw,50rem)] overflow-y-auto rounded-[1.4rem] border border-violet-300 bg-white p-0 text-purple-950 shadow-[0_30px_90px_-25px_rgba(59,7,100,.5)] backdrop:bg-violet-950/55 backdrop:backdrop-blur-sm"
    >
      <BookingModalHeader onClose={onClose} />

      <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5 sm:space-y-5 sm:px-8 sm:py-6">
        {isSeatBooking && request.pcNumber != null && (
          <SelectedMachineCard
            pcNumber={request.pcNumber}
            rigName={selectedRig.name}
            price={selectedRig.price}
            room={bookingRoom}
            roomIsAutomatic={roomIsAutomatic}
          />
        )}

        {isSeatBooking && (
          <>
            <div>
              <label htmlFor="booking-arrival-at" className="mb-2 flex items-center gap-2 text-sm font-bold text-purple-950 sm:text-base">
                <CalendarClock size={18} className="text-violet-800" aria-hidden="true" />
                Ngày và giờ dự kiến đến
              </label>
              <input
                id="booking-arrival-at"
                type="datetime-local"
                required
                min={getMinimumArrivalTime()}
                value={arrivalAt}
                onChange={(event) => setArrivalAt(event.target.value)}
                aria-describedby="booking-arrival-hint"
                className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-4 text-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100 sm:min-h-14 sm:text-base"
              />
              <p id="booking-arrival-hint" className="mt-1.5 text-xs leading-5 text-violet-900/65">
                Chọn thời điểm bạn dự định tới quán để thu ngân sắp xếp máy.
              </p>
            </div>
            <div>
              <label htmlFor="booking-name" className="mb-2 flex items-center gap-2 text-sm font-bold text-purple-950 sm:text-base">
                <UserRound size={18} className="text-violet-800" aria-hidden="true" />
                Họ và tên
              </label>
              <input
                id="booking-name"
                required
                maxLength={80}
                autoComplete="name"
                placeholder="Nhập tên của bạn..."
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-4 text-sm outline-none transition placeholder:text-violet-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100 sm:min-h-14 sm:text-base"
              />
            </div>
            <div>
              <label htmlFor="booking-phone" className="mb-2 flex items-center gap-2 text-sm font-bold text-purple-950 sm:text-base">
                <Phone size={17} className="text-violet-800" aria-hidden="true" />
                Số điện thoại <span className="font-medium text-violet-700">(không bắt buộc)</span>
              </label>
              <input
                id="booking-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                placeholder={`Ví dụ: ${contact.phone}`}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-4 text-sm outline-none transition placeholder:text-violet-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100 sm:min-h-14 sm:text-base"
              />
            </div>
          </>
        )}

        {(!isSeatBooking || !roomIsAutomatic) && (
          <div className={isSeatBooking ? "" : "grid grid-cols-1 gap-3 sm:grid-cols-3"}>
            {!isSeatBooking && (
              <div>
                <label htmlFor="booking-rig" className="mb-2 block text-sm font-bold text-purple-950">Chọn dàn máy</label>
                <select
                  id="booking-rig"
                  value={rigKey}
                  onChange={(event) => setRigKey(event.target.value)}
                  className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-3 text-sm outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
                >
                  {rigs.map((rig) => <option key={rig.key} value={rig.key}>{rig.name} · {formatPrice(rig.price)}/giờ</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="booking-room" className="mb-2 block text-sm font-bold text-purple-950">Khu vực phòng</label>
              <select
                id="booking-room"
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-3 text-sm outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
              >
                {roomTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            {!isSeatBooking && (
              <div>
                <label htmlFor="booking-quantity" className="mb-2 block text-sm font-bold text-purple-950">Số lượng máy</label>
                <input
                  id="booking-quantity"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="min-h-12 w-full rounded-xl border border-violet-200 bg-white px-3 text-sm outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
                />
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-800 px-4 text-base font-extrabold text-white shadow-[0_8px_24px_-12px_rgba(109,40,217,.8)] transition hover:from-violet-700 hover:to-purple-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-wait disabled:opacity-60 sm:min-h-[4.5rem] sm:text-lg"
        >
          {submitting ? (
            "Đang gửi yêu cầu..."
          ) : isSeatBooking ? (
            <>
              <CalendarCheck size={19} aria-hidden="true" />
              Gửi yêu cầu đặt máy
              <ChevronRight size={20} aria-hidden="true" />
            </>
          ) : (
            "Sao chép tin nhắn & mở Zalo"
          )}
        </button>
        <p className="flex items-center justify-center gap-2 px-1 text-center text-xs leading-5 text-violet-950/70 sm:text-sm">
          {isSeatBooking ? (
            <>
              <ShieldCheck size={16} className="shrink-0 text-violet-700" aria-hidden="true" />
              Nhân viên Hẻm Gaming sẽ xác nhận yêu cầu của bạn.
            </>
          ) : (
            "Yêu cầu đặt chỗ sẽ được nhân viên xác nhận; gọi trực tiếp nếu cần hỗ trợ ngay."
          )}
        </p>
      </form>
    </dialog>
  );
}

"use client";

import { AlertCircle, Check, LoaderCircle, Monitor, RefreshCw } from "lucide-react";
import { io } from "socket.io-client";
import { useEffect, useMemo, useState } from "react";
import { apiOrigin, formatPrice, rigs } from "@/data/hemData";
import { useBooking } from "./booking/BookingProvider";
import { setPcSocket } from "./booking/pcBookingSocket";

type PcStatus = "available" | "occupied" | "reserved" | "maintenance" | "offline" | "loading";
type Machine = { number: number; status: PcStatus };
type ApiMachine = { number: number; status: PcStatus; zone?: string };
const seatNumbers = Array.from({ length: 40 }, (_, index) => index + 1);
const statuses: Record<PcStatus, string> = {
  available: "Sẵn sàng",
  occupied: "Đang dùng",
  reserved: "Đặt trước",
  maintenance: "Bảo trì",
  offline: "Tắt",
  loading: "Đang tải",
};

function getRig(number: number) {
  return rigs[number <= 14 ? 0 : number <= 30 ? 1 : 2];
}

export function InteractiveSeatMap() {
  const [machines, setMachines] = useState<Machine[]>(() => seatNumbers.map((number) => ({ number, status: "loading" })));
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const { openBooking } = useBooking();

  useEffect(() => {
    let active = true;
    const socket = io(apiOrigin, { autoConnect: true, reconnection: true });
    setPcSocket(socket);
    const updateMachines = (pcs: ApiMachine[]) => {
      if (!Array.isArray(pcs) || !active) return;
      const byNumber = new Map(pcs.map((machine) => [Number(machine.number), machine]));
      setMachines(seatNumbers.map((number) => {
        const machine = byNumber.get(number);
        const status = machine?.status;
        const validStatus: PcStatus =
          status === "available" || status === "occupied" || status === "reserved" || status === "maintenance" || status === "offline"
            ? status
            : "loading";
        return { number, status: validStatus };
      }));
      setError("");
    };

    socket.on("connect", () => socket.emit("join_pc_viewers"));
    socket.on("connect_error", () => {
      if (active) setError("Không thể kết nối đồng bộ trạng thái máy.");
    });
    socket.on("pcs_update", updateMachines);
    socket.on("pc_status_error", (message: { message?: string }) => {
      if (active) setError(message?.message || "Không tải được trạng thái máy.");
    });
    void fetch(`${apiOrigin}/api/pcs`)
      .then((response) => {
        if (!response.ok) throw new Error("Không tải được trạng thái máy.");
        return response.json() as Promise<{ pcs?: ApiMachine[] }>;
      })
      .then((data) => updateMachines(data.pcs || []))
      .catch(() => {
        if (active) setError("Không kết nối được máy chủ sơ đồ. Trạng thái trực tiếp chưa khả dụng.");
      });

    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
      setPcSocket(null);
    };
  }, []);

  const counts = useMemo(() => machines.reduce((result, machine) => {
    result[machine.status] += 1;
    return result;
  }, { available: 0, occupied: 0, reserved: 0, maintenance: 0, offline: 0, loading: 0 }), [machines]);
  const visibleMachines = useMemo(() => machines.filter((machine) => {
    if (filter === "available") return machine.status === "available";
    if (filter === "regular") return machine.number <= 14;
    if (filter === "vip") return machine.number >= 15 && machine.number <= 30;
    if (filter === "competition") return machine.number >= 31;
    return true;
  }), [filter, machines]);
  const visibleNumbers = new Set(visibleMachines.map((machine) => machine.number));

  return (
    <section id="so-do-may" aria-labelledby="seat-map-title" className="border border-violet-200 bg-white p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-violet-600">Cập nhật trực tiếp</p>
          <h3 id="seat-map-title" className="font-display mt-1 text-2xl font-bold uppercase text-purple-950 sm:text-3xl">Sơ đồ 40 máy</h3>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-semibold text-violet-800" aria-label="Chú thích trạng thái máy">
          {(["available", "occupied", "reserved", "maintenance", "offline"] as const).map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <i className={`h-2.5 w-2.5 rounded-full ${status === "available" ? "bg-emerald-500" : status === "occupied" ? "bg-rose-500" : status === "reserved" ? "bg-amber-500" : status === "maintenance" ? "bg-slate-400" : "bg-zinc-500"}`} />
              {statuses[status]} <b className="font-mono">{counts[status]}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Lọc máy">
        {[
          ["all", "Tất cả"], ["regular", "Dàn Thường"], ["vip", "Dàn VIP"],
          ["competition", "Dàn Thi Đấu"], ["available", "Còn trống"],
        ].map(([value, label]) => (
          <button type="button" key={value} onClick={() => setFilter(value)} aria-pressed={filter === value} className={`min-h-9 border px-3 text-xs font-bold ${filter === value ? "border-violet-700 bg-violet-700 text-white" : "border-violet-200 bg-white text-violet-800 hover:bg-violet-50"}`}>
            {label}
          </button>
        ))}
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-violet-500">
          {error ? <AlertCircle size={14} /> : counts.loading ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={13} />}
          {error || (counts.loading ? "Đang tải trạng thái" : "Đã đồng bộ")}
        </span>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {[
          { key: "regular", label: "Khu Thường", range: [1, 14] },
          { key: "vip", label: "Khu VIP", range: [15, 30] },
          { key: "competition", label: "Khu Thi Đấu", range: [31, 40] },
        ].map((zone) => {
          const zoneMachines = visibleMachines.filter(({ number }) => number >= zone.range[0] && number <= zone.range[1]);
          return (
            <div key={zone.key} className="border border-violet-100 bg-violet-50/50 p-3.5">
              <div className="mb-3 flex items-center justify-between border-b border-violet-200 pb-2">
                <h4 className="font-display text-sm font-bold uppercase tracking-wide text-purple-950">{zone.label}</h4>
                <span className="font-mono text-[10px] font-semibold text-violet-500">{zone.range[0]}–{zone.range[1]}</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {seatNumbers.filter((number) => number >= zone.range[0] && number <= zone.range[1]).map((number) => {
                  const machine = machines[number - 1];
                  const available = machine.status === "available";
                  const filteredOut = !visibleNumbers.has(number);
                  const rig = getRig(number);
                  const tone = available
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : machine.status === "occupied"
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : machine.status === "reserved"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : machine.status === "maintenance"
                          ? "border-slate-200 bg-slate-100 text-slate-500"
                            : machine.status === "offline"
                              ? "border-zinc-300 bg-zinc-100 text-zinc-500"
                              : "border-violet-100 bg-white text-violet-300";
                  return (
                    <button
                      type="button"
                      key={number}
                      disabled={!available || filteredOut}
                      onClick={() => openBooking({ rigKey: rig.key, pcNumber: number })}
                      aria-label={`Máy ${String(number).padStart(2, "0")}, ${rig.name}, ${statuses[machine.status]}${available ? ", bấm để đặt máy" : ""}`}
                      title={`Máy ${String(number).padStart(2, "0")} · ${rig.name} · ${formatPrice(rig.price)}/giờ · ${statuses[machine.status]}`}
                      className={`clip-cyber-sm relative flex min-h-14 flex-col items-center justify-center border text-[10px] font-extrabold transition disabled:cursor-not-allowed ${tone} ${filteredOut ? "invisible" : ""}`}
                    >
                      {available ? <Check size={12} aria-hidden="true" /> : machine.status === "loading" ? <LoaderCircle size={12} className="animate-spin" aria-hidden="true" /> : <Monitor size={12} aria-hidden="true" />}
                      <span className="font-mono mt-0.5">{String(number).padStart(2, "0")}</span>
                    </button>
                  );
                })}
              </div>
              {zoneMachines.length === 0 && <p className="py-2 text-center text-xs text-violet-400">Không có máy theo bộ lọc.</p>}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs leading-5 text-violet-950/55">Chọn máy còn trống để điền sẵn dàn và gửi yêu cầu đặt chỗ. Thu ngân sẽ xác nhận lại.</p>
    </section>
  );
}

"use client";

import { BadgeCheck, ChefHat, CircleCheck, ClipboardList, Clock3, Eye, PackageCheck, RefreshCw, Sparkles, Truck, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { apiOrigin } from "@/data/hemData";
import robotHemImage from "../../robothem.png";

export type TrackedFoodOrder = {
  id: string;
  orderNumber: number;
  pcNumber: number;
  createdAt: number;
};

type FoodOrderStatus = "pending" | "completed" | "cancelled" | "refunded";

function isFoodOrderStatus(status: unknown): status is FoodOrderStatus {
  return status === "pending" || status === "completed" || status === "cancelled" || status === "refunded";
}

export function FoodOrderTracker({
  order,
  onStatusChange,
}: {
  order: TrackedFoodOrder;
  onStatusChange?: (status: FoodOrderStatus) => void;
}) {
  const [status, setStatus] = useState<FoodOrderStatus>("pending");
  const [hasConnectionError, setHasConnectionError] = useState(false);
  const [isOpen, setIsOpen] = useState(true);
  const previousStatus = useRef(status);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      closeButtonRef.current?.focus();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  function closeTracker() {
    setIsOpen(false);
    window.requestAnimationFrame(() => triggerButtonRef.current?.focus());
  }

  useEffect(() => {
    if (previousStatus.current !== status) {
      previousStatus.current = status;
      onStatusChange?.(status);
    }
  }, [onStatusChange, status]);

  useEffect(() => {
    if (status === "cancelled" || status === "refunded") return;

    let active = true;
    let timer: number;

    async function refreshStatus() {
      try {
        const response = await fetch(`${apiOrigin}/api/food-orders/${encodeURIComponent(order.id)}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Không thể tải trạng thái đơn.");

        const result = (await response.json()) as {
          order?: { id?: string; status?: unknown };
        };
        if (result.order?.id !== order.id ||
            !isFoodOrderStatus(result.order.status)) {
          throw new Error("Trạng thái đơn hàng không hợp lệ.");
        }

        if (active) {
          setStatus(result.order.status);
          setHasConnectionError(false);
        }
      } catch {
        if (active) setHasConnectionError(true);
      } finally {
        const orderAge = Date.now() - order.createdAt;
        if (active && status !== "cancelled" && status !== "refunded" &&
            (status === "pending" || orderAge < 24 * 60 * 60 * 1000)) {
          timer = window.setTimeout(refreshStatus, status === "pending" ? 5000 : 30000);
        }
      }
    }

    timer = window.setTimeout(refreshStatus, 1200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [order.createdAt, order.id, status]);

  const complete = status === "completed";
  const cancelled = status === "cancelled";
  const refunded = status === "refunded";
  const settled = complete || cancelled || refunded;
  const currentStep = complete ? 2 : 1;
  const progress = complete ? 1 : cancelled || refunded ? 0.34 : 0.5;
  const steps = [
    { label: "Đã nhận đơn", icon: <CircleCheck size={17} /> },
    { label: "Bếp đang làm", icon: <ChefHat size={17} /> },
    { label: "Đang tới máy", icon: <Truck size={17} /> },
  ];
  const statusIcon = complete
    ? <Truck size={21} />
    : cancelled || refunded
      ? <RefreshCw size={21} />
      : <ChefHat size={21} />;
  const statusLabel = cancelled
    ? "Đơn đã hủy"
    : refunded
      ? "Đã hoàn tiền"
      : complete
        ? "Món đang trên đường"
        : "Bếp đang chuẩn bị";
  const statusMessage = cancelled
    ? "Đơn đã được thu ngân hủy. Nếu cần hỗ trợ, vui lòng liên hệ nhân viên."
    : refunded
      ? "Thu ngân đã ghi nhận hoàn tiền. Việc chuyển khoản hoàn lại được xử lý riêng."
      : complete
        ? `Món đã sẵn sàng! Nhân viên đang mang tới máy ${String(order.pcNumber).padStart(2, "0")}.`
        : `Bếp vừa nhận đơn và đang chuẩn bị món nóng hổi cho máy ${String(order.pcNumber).padStart(2, "0")}.`;

  return (
    <>
      <button
        ref={triggerButtonRef}
        id="food-order-tracker"
        type="button"
        className={`food-order-tracker-trigger ${complete ? "food-order-tracker-trigger--delivering" : cancelled || refunded ? "food-order-tracker-trigger--stopped" : ""}`}
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-controls="food-order-status-dialog"
        aria-expanded={isOpen}
      >
        <span className={`food-order-tracker-trigger__icon ${complete ? "food-order-tracker__icon--delivering" : cancelled || refunded ? "food-order-tracker__icon--stopped" : "food-order-tracker__icon--preparing"}`} aria-hidden="true">
          {statusIcon}
        </span>
        <span className="food-order-tracker-trigger__copy">
          <span>TRẠNG THÁI ĐƠN · #{String(order.orderNumber).padStart(4, "0")}</span>
          <strong>{statusLabel}</strong>
        </span>
        <span className="food-order-tracker-trigger__machine">
          MÁY {String(order.pcNumber).padStart(2, "0")}
        </span>
        <span className="food-order-tracker-trigger__action">
          <Eye size={15} aria-hidden="true" /> Xem chi tiết
        </span>
        {hasConnectionError && (
          <span className="food-order-tracker-trigger__error" role="status">
            Đang thử kết nối lại
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        id="food-order-status-dialog"
        className="food-order-status-dialog"
        aria-labelledby="food-order-dialog-title"
        onClose={() => setIsOpen(false)}
        onCancel={(event) => {
          event.preventDefault();
          closeTracker();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeTracker();
        }}
      >
        <header className="food-order-status-dialog__header">
          <span className="food-order-status-dialog__header-icon" aria-hidden="true">
            <ClipboardList size={23} />
          </span>
          <div>
            <h2 id="food-order-dialog-title">Trạng thái đơn hàng</h2>
            <p>Theo dõi tiến trình đơn hàng của bạn</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="food-order-status-dialog__close"
            onClick={closeTracker}
            aria-label="Đóng trạng thái đơn hàng"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <section
          aria-labelledby="food-order-status-title"
          className={`food-order-tracker food-order-tracker-arrival relative isolate overflow-hidden border p-5 text-white sm:p-7 ${cancelled || refunded ? "food-order-tracker--stopped" : complete ? "food-order-tracker--delivering" : "food-order-tracker--preparing"}`}
        >
          <div className="food-order-tracker__glow food-order-tracker__glow--one" aria-hidden="true" />
          <div className="food-order-tracker__glow food-order-tracker__glow--two" aria-hidden="true" />
          <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono inline-flex min-h-8 items-center gap-2 border border-fuchsia-300/25 bg-fuchsia-400/10 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-fuchsia-100">
            <Sparkles size={13} className="food-order-tracker__sparkle" aria-hidden="true" />
            HẺM HUB · THEO DÕI ĐƠN
          </p>
          <span className={`food-order-tracker__live font-mono inline-flex min-h-8 items-center gap-2 border px-3 text-[10px] font-bold uppercase tracking-wider ${cancelled || refunded ? "food-order-tracker__live--stopped" : complete ? "food-order-tracker__live--delivering" : ""}`}>
            <span className="food-order-tracker__live-dot" aria-hidden="true" />
            {cancelled || refunded ? "Đã cập nhật" : "Cập nhật trực tiếp"}
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className={`food-order-tracker__icon ${complete ? "food-order-tracker__icon--delivering" : cancelled || refunded ? "food-order-tracker__icon--stopped" : "food-order-tracker__icon--preparing"}`} aria-hidden="true">
              {statusIcon}
              {!settled && <span className="food-order-tracker__icon-ring" />}
            </span>
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold uppercase tracking-[.12em] text-violet-200/75">
                Order #{String(order.orderNumber).padStart(4, "0")}
              </p>
              <h3 id="food-order-status-title" className="font-display mt-1 text-2xl font-bold uppercase leading-tight text-white sm:text-3xl">
                {statusLabel}
              </h3>
            </div>
          </div>
          <div className={`food-order-tracker__machine font-mono inline-flex min-h-14 shrink-0 items-center gap-3 border px-4 py-2 ${complete ? "food-order-tracker__machine--delivering" : cancelled || refunded ? "food-order-tracker__machine--stopped" : ""}`}>
            <span className="food-order-tracker__machine-icon" aria-hidden="true">
              {complete ? <PackageCheck size={20} /> : cancelled || refunded ? <RefreshCw size={19} /> : <Clock3 size={19} />}
            </span>
            <span>
              <span className="block text-[9px] font-bold uppercase tracking-[.18em] opacity-70">Điểm nhận</span>
              <strong className="mt-0.5 block text-lg leading-none">MÁY {String(order.pcNumber).padStart(2, "0")}</strong>
            </span>
          </div>
        </div>

        <div className="food-order-tracker__status-note mt-4">
          <p className="max-w-2xl text-sm leading-6 text-violet-100/80" role="status" aria-live="polite">
            {statusMessage}
          </p>
          <span className="food-order-tracker__mascot" aria-hidden="true">
            <Image src={robotHemImage} alt="" width={112} height={112} sizes="112px" />
          </span>
        </div>

        <div className="food-order-tracker__progress mt-7">
          <div className="food-order-tracker__progress-rail" aria-hidden="true">
            <span className="food-order-tracker__progress-fill" style={{ transform: `scaleX(${progress})` }}>
              {!settled && <span className="food-order-tracker__runner" />}
            </span>
          </div>
          <ol className="relative grid grid-cols-3 gap-1" aria-label="Tiến trình đơn hàng">
            {steps.map((step, index) => {
          const isComplete = complete ? index < currentStep : index === 0;
          const isCurrent = !settled && index === currentStep;
          return (
            <li key={step.label} className="food-order-tracker__step min-w-0" aria-current={isCurrent ? "step" : undefined}>
              <span className={`food-order-tracker__step-icon ${isComplete ? "food-order-tracker__step-icon--complete" : isCurrent ? "food-order-tracker__step-icon--current" : cancelled || refunded ? "food-order-tracker__step-icon--stopped" : ""}`} aria-hidden="true">
                {isComplete ? <BadgeCheck size={18} /> : step.icon}
              </span>
              <span className={`mt-3 block text-[11px] font-bold leading-4 sm:text-xs ${isComplete || isCurrent ? "text-white" : "text-violet-200/45"}`}>
                {step.label}
              </span>
            </li>
          );
        })}
          </ol>
        </div>

        <div className="food-order-tracker__footer mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-200/60">
            {cancelled ? "Cần hỗ trợ? Báo nhân viên tại quầy" : refunded ? "Mọi thắc mắc vui lòng liên hệ thu ngân" : complete ? "Chuẩn bị sẵn sàng · giao tận máy" : "Đơn được cập nhật tự động"}
          </span>
          <span className="font-mono inline-flex items-center gap-1.5 text-[10px] font-bold text-violet-200/70">
            <span className={`h-1.5 w-1.5 rounded-full ${cancelled || refunded ? "bg-rose-400" : complete ? "bg-emerald-300" : "bg-fuchsia-300"}`} aria-hidden="true" />
            HẺM GAMING
          </span>
        </div>
        {hasConnectionError && (
          <p className="mt-4 flex items-center gap-2 border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100" role="status">
            <RefreshCw size={14} className="shrink-0" aria-hidden="true" />
            Chưa cập nhật được trạng thái. Trang sẽ tự thử kết nối lại.
          </p>
        )}
          </div>
        </section>
      </dialog>
    </>
  );
}

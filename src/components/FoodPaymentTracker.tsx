"use client";

import { ClipboardList, LoaderCircle, QrCode, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiOrigin, formatPrice } from "@/data/hemData";
import type { FoodPaymentStatus } from "./food/useFoodOrder";
import { FoodOrderTracker, type TrackedFoodOrder } from "./FoodOrderTracker";

export type TrackedFoodPayment = {
  id: string;
  reference: string;
  transferMemo: string | null;
  paymentMethod: "transfer" | "cash";
  pcNumber: number;
  items: Array<{ id: string; name: string; quantity: number; lineTotal: number }>;
  total: number;
  createdAt: number;
  expiresAt: number;
  qrUrl: string | null;
  bankInfo: { bankBin: string; accountNumber: string; accountName: string } | null;
};

type PaymentStatusResponse = {
  payment?: {
    id?: string;
    status?: unknown;
    customerNotifiedAt?: number | null;
    order?: TrackedFoodOrder | null;
  };
};

function isPaymentStatus(status: unknown): status is FoodPaymentStatus {
  return status === "pending" || status === "confirming" || status === "paid" ||
    status === "cancelled" || status === "expired";
}

function isTrackedOrder(order: unknown): order is TrackedFoodOrder {
  if (typeof order !== "object" || order === null) return false;
  const value = order as Record<string, unknown>;
  return typeof value.id === "string" && typeof value.orderNumber === "number" &&
    Number.isInteger(value.orderNumber) && typeof value.pcNumber === "number" &&
    Number.isInteger(value.pcNumber) && typeof value.createdAt === "number" &&
    Number.isFinite(value.createdAt);
}

export function FoodPaymentTracker({
  payment,
  onStatusChange,
  onOrderStatusChange,
  onToast,
}: {
  payment: TrackedFoodPayment;
  onStatusChange: (status: FoodPaymentStatus) => void;
  onOrderStatusChange: (status: "pending" | "completed" | "cancelled" | "refunded") => void;
  onToast: (tone: "success" | "info" | "error" | "loading", title: string, message: string, duration?: number) => void;
}) {
  const paymentDialogRef = useRef<HTMLDialogElement>(null);
  const paymentCloseButtonRef = useRef<HTMLButtonElement>(null);
  const paymentTriggerRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<FoodPaymentStatus>("pending");
  const [order, setOrder] = useState<TrackedFoodOrder | null>(null);
  const [customerNotifiedAt, setCustomerNotifiedAt] = useState<number | null>(null);
  const [isNotifying, setIsNotifying] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(true);
  const [hasConnectionError, setHasConnectionError] = useState(false);
  const [noticeError, setNoticeError] = useState("");

  useEffect(() => {
    const dialog = paymentDialogRef.current;
    if (!dialog) return;
    if (isPaymentDialogOpen && !dialog.open) {
      dialog.showModal();
      paymentCloseButtonRef.current?.focus();
    } else if (!isPaymentDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isPaymentDialogOpen]);

  useEffect(() => {
    let active = true;
    let timer: number;

    async function refreshStatus() {
      let nextStatus: FoodPaymentStatus = "pending";
      try {
        const response = await fetch(`${apiOrigin}/api/food-payments/${encodeURIComponent(payment.id)}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Không thể tải trạng thái thanh toán.");
        const result = await response.json() as PaymentStatusResponse;
        if (result.payment?.id !== payment.id || !isPaymentStatus(result.payment.status)) {
          throw new Error("Trạng thái thanh toán không hợp lệ.");
        }
        nextStatus = result.payment.status;
        if (active) {
          setStatus(nextStatus);
          setCustomerNotifiedAt(result.payment.customerNotifiedAt || null);
          if (nextStatus === "paid" && isTrackedOrder(result.payment.order)) {
            setOrder(result.payment.order);
          }
          setHasConnectionError(false);
          onStatusChange(nextStatus);
        }
      } catch {
        if (active) setHasConnectionError(true);
      }

      if (active && (nextStatus === "pending" || nextStatus === "confirming")) {
        timer = window.setTimeout(refreshStatus, 4000);
      }
    }

    refreshStatus();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [onStatusChange, payment.id]);

  async function notifyCashier() {
    setIsNotifying(true);
    setNoticeError("");
    try {
      const response = await fetch(`${apiOrigin}/api/food-payments/${encodeURIComponent(payment.id)}/notify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
      });
      const result = await response.json() as { error?: string; customerNotifiedAt?: number };
      if (!response.ok) throw new Error(result.error || "Không thể thông báo thu ngân.");
      setCustomerNotifiedAt(result.customerNotifiedAt || Date.now());
      onToast("info", "Đang chờ thu ngân kiểm tra", "Vui lòng chờ một chút và đừng rời khỏi màn hình.", 5200);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể thông báo thu ngân.";
      setNoticeError(message);
      onToast("error", "Chưa báo được thu ngân", message, 6000);
    } finally {
      setIsNotifying(false);
    }
  }

  function closePaymentDialog() {
    setIsPaymentDialogOpen(false);
    window.requestAnimationFrame(() => paymentTriggerRef.current?.focus());
  }

  if (status === "paid" && order) return <FoodOrderTracker order={order} onStatusChange={onOrderStatusChange} />;

  const isActive = status === "pending" || status === "confirming";
  const isWaitingForCashier = status === "confirming" ||
    (isActive && (payment.paymentMethod === "cash" || customerNotifiedAt !== null || isNotifying));
  const statusLabel = status === "expired"
      ? "Yêu cầu đã hết hạn"
      : status === "cancelled"
        ? "Yêu cầu đã hủy"
        : status === "paid"
          ? "Đã nhận thanh toán"
          : isWaitingForCashier
            ? "Đang chờ thu ngân kiểm tra"
            : "Chờ thanh toán";
  const statusMessage = status === "expired"
    ? "Yêu cầu thanh toán đã hết hạn. Nếu bạn đã chuyển khoản, vui lòng liên hệ thu ngân để được hỗ trợ."
    : status === "cancelled"
      ? "Yêu cầu đã được thu ngân hủy. Nếu bạn đã thanh toán, vui lòng liên hệ thu ngân để được hỗ trợ hoàn tiền."
      : status === "paid"
        ? "Thu ngân đã xác nhận khoản thanh toán. Đơn hàng đang được hoàn tất."
        : isWaitingForCashier
          ? "Đang chờ thu ngân kiểm tra. Bạn vui lòng chờ một chút, đừng rời khỏi màn hình."
          : payment.paymentMethod === "transfer"
            ? `Quét QR đúng ${formatPrice(payment.total)} với nội dung ${payment.transferMemo}. Sau khi chuyển khoản, bấm “Tôi đã chuyển khoản” để thu ngân nhận đơn.`
            : "Đang chờ thu ngân kiểm tra. Bạn vui lòng chờ một chút, đừng rời khỏi màn hình.";

  return (
    <>
      <section id="food-order-tracker" className="food-payment-trigger-wrap">
        <button
          ref={paymentTriggerRef}
          type="button"
          className="food-payment-trigger"
          onClick={() => setIsPaymentDialogOpen(true)}
          aria-haspopup="dialog"
          aria-controls="food-payment-dialog"
          aria-expanded={isPaymentDialogOpen}
        >
          <span className="food-payment-trigger__icon" aria-hidden="true"><QrCode size={20} /></span>
          <span className="food-payment-trigger__copy">
            <strong>{statusLabel}</strong>
            <span>Yêu cầu {payment.reference} · Máy {String(payment.pcNumber).padStart(2, "0")} · {formatPrice(payment.total)}</span>
          </span>
          <span className="food-payment-trigger__action">Xem thanh toán</span>
        </button>
      </section>

      <dialog
        ref={paymentDialogRef}
        id="food-payment-dialog"
        className="food-payment-dialog"
        aria-labelledby="food-payment-dialog-title"
        onClose={() => setIsPaymentDialogOpen(false)}
        onCancel={(event) => {
          event.preventDefault();
          closePaymentDialog();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closePaymentDialog();
        }}
      >
        <header className="food-payment-dialog__header">
          <span className="food-payment-dialog__header-icon" aria-hidden="true"><ClipboardList size={23} /></span>
          <div>
            <p>THANH TOÁN HẺM HUB</p>
            <h2 id="food-payment-dialog-title">{statusLabel}</h2>
          </div>
          <button
            ref={paymentCloseButtonRef}
            type="button"
            className="food-payment-dialog__close"
            onClick={closePaymentDialog}
            aria-label="Đóng xác nhận thanh toán"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="food-payment-dialog__body">
          {isActive && isWaitingForCashier ? (
            <section
              className="food-payment-dialog__waiting"
              role="status"
              aria-live="polite"
              aria-busy={isNotifying || isActive}
            >
              <span className="food-payment-dialog__waiting-orbit" aria-hidden="true">
                <LoaderCircle size={38} />
              </span>
              <span className="food-payment-dialog__waiting-label">
                PC {String(payment.pcNumber).padStart(2, "0")} · YÊU CẦU {payment.reference}
              </span>
              <h3>{isNotifying ? "Đang báo thu ngân..." : "Đang chờ thu ngân kiểm tra"}</h3>
              <p>
                {isNotifying
                  ? "Đang gửi thông báo để thu ngân nhận đơn."
                  : "Bạn vui lòng chờ một chút, đừng rời khỏi màn hình. Thu ngân sẽ kiểm tra và cập nhật đơn ngay sau khi tiếp nhận."}
              </p>
              <strong className="food-payment-dialog__waiting-total">{formatPrice(payment.total)}</strong>
            </section>
          ) : (
            <>
              <section className="food-payment-dialog__summary" aria-label="Thông tin đơn hàng">
                <div className="food-payment-dialog__request">
                  <span>YÊU CẦU {payment.reference}</span>
                  <strong>MÁY {String(payment.pcNumber).padStart(2, "0")}</strong>
                </div>
                <p className="food-payment-dialog__message" role="status" aria-live="polite">{statusMessage}</p>
                <ul className="food-payment-dialog__items">
                  {payment.items.map((item) => (
                    <li key={item.id}>
                      <span>{item.name} × {item.quantity}</span>
                      <strong>{formatPrice(item.lineTotal)}</strong>
                    </li>
                  ))}
                </ul>
                <div className="food-payment-dialog__total">
                  <span>Tổng thanh toán</span>
                  <strong>{formatPrice(payment.total)}</strong>
                </div>
              </section>

              <section className="food-payment-dialog__method" aria-label="Chi tiết thanh toán">
                {payment.paymentMethod === "transfer" ? (
                  <>
                    <p className="food-payment-dialog__method-title">Quét QR để chuyển khoản</p>
                    {payment.qrUrl ? (
                      <img
                        src={payment.qrUrl}
                        alt={`Mã QR chuyển khoản ${formatPrice(payment.total)} với nội dung ${payment.transferMemo}`}
                        className="food-payment-dialog__qr"
                      />
                    ) : (
                      <p className="food-payment-dialog__warning" role="alert">
                        Máy chủ chưa cung cấp mã QR. Vui lòng liên hệ thu ngân để được hỗ trợ.
                      </p>
                    )}
                    {payment.bankInfo && (
                      <div className="food-payment-dialog__bank">
                        <p>Ngân hàng BIN: <strong>{payment.bankInfo.bankBin}</strong></p>
                        <p>Số tài khoản: <strong>{payment.bankInfo.accountNumber}</strong></p>
                        <p>Chủ tài khoản: <strong>{payment.bankInfo.accountName}</strong></p>
                      </div>
                    )}
                    <div className="food-payment-dialog__memo">
                      <span>NỘI DUNG CHUYỂN KHOẢN</span>
                      <strong>{payment.transferMemo}</strong>
                    </div>
                  </>
                ) : (
                  <div className="food-payment-dialog__cash">
                    <span className="food-payment-dialog__cash-icon" aria-hidden="true"><ClipboardList size={24} /></span>
                    <p className="food-payment-dialog__method-title">Thanh toán tiền mặt tại quầy</p>
                    <p>Đưa mã yêu cầu <strong>{payment.reference}</strong> cho thu ngân khi thanh toán.</p>
                  </div>
                )}

                {isActive && payment.paymentMethod === "transfer" && !customerNotifiedAt && (
                  <button
                    type="button"
                    onClick={notifyCashier}
                    disabled={isNotifying}
                    className="food-payment-dialog__confirm"
                  >
                    {isNotifying ? "Đang báo thu ngân..." : "Tôi đã chuyển khoản"}
                  </button>
                )}
                {noticeError && <p className="food-payment-dialog__error" role="alert">{noticeError}</p>}
              </section>
            </>
          )}

          {hasConnectionError && (
            <p className="food-payment-dialog__connection" role="status">
              Chưa cập nhật được trạng thái. Trang sẽ tự thử kết nối lại.
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}

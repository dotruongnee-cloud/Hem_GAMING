"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiOrigin, type HubProduct } from "@/data/hemData";
import type { TrackedFoodPayment } from "../FoodPaymentTracker";
import { FOOD_MACHINE_STORAGE_KEY, saveFoodMachineNumber } from "./machinePreference";

export type OrderFeedback = { message: string; isError: boolean };
export type FoodPaymentMethod = "transfer" | "cash";
export type FoodPaymentStatus = "pending" | "confirming" | "paid" | "cancelled" | "expired";

export function useFoodOrder(products: HubProduct[]) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [pcNumber, setPcNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<FoodPaymentMethod>("transfer");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<OrderFeedback | null>(null);
  const [trackedPayment, setTrackedPayment] = useState<TrackedFoodPayment | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<FoodPaymentStatus | null>(null);

  useEffect(() => {
    setPcNumber(window.localStorage.getItem(FOOD_MACHINE_STORAGE_KEY) || "");
  }, []);

  const count = useMemo(
    () => products.reduce((sum, item) => sum + (quantities[item.id] || 0), 0),
    [products, quantities],
  );
  const total = useMemo(
    () => products.reduce((sum, item) => sum + item.price * (quantities[item.id] || 0), 0),
    [products, quantities],
  );
  const isPaymentPending = paymentStatus === "pending" || paymentStatus === "confirming";

  function changeQuantity(id: string, delta: number) {
    setOrderFeedback(null);
    setQuantities((current) => {
      const next = { ...current, [id]: Math.min(99, Math.max(0, (current[id] || 0) + delta)) };
      if (next[id] === 0) delete next[id];
      return next;
    });
  }

  function changePcNumber(value: string) {
    setPcNumber(value);
    saveFoodMachineNumber(value);
    setOrderFeedback(null);
  }

  function changePaymentMethod(value: FoodPaymentMethod) {
    setPaymentMethod(value);
    setOrderFeedback(null);
  }

  const updatePaymentStatus = useCallback((status: FoodPaymentStatus) => {
    setPaymentStatus(status);
  }, []);

  function clearCart() {
    setQuantities({});
    setOrderFeedback(null);
  }

  async function submitOrder(): Promise<boolean> {
    if (!pcNumber) {
      setOrderFeedback({
        message: "Vui lòng chọn số máy trước khi tạo yêu cầu thanh toán.",
        isError: true,
      });
      return false;
    }
    if (count === 0 || isSubmittingOrder || isPaymentPending) return false;
    const unavailableItem = products.find((item) => quantities[item.id] > 0 && !item.available);
    if (unavailableItem) {
      setOrderFeedback({
        message: unavailableItem.availabilityReason || `${unavailableItem.name} đang tạm hết hàng.`,
        isError: true,
      });
      return false;
    }
    setIsSubmittingOrder(true);
    setOrderFeedback(null);

    try {
      const response = await fetch(`${apiOrigin}/api/food-orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pcNumber: Number(pcNumber),
          paymentMethod,
          items: products
            .filter((item) => quantities[item.id] > 0)
            .map((item) => ({ id: item.id, quantity: quantities[item.id] })),
        }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Máy chủ chưa phản hồi đúng định dạng. Vui lòng liên hệ thu ngân.");
      }

      const result = (await response.json()) as {
        error?: string;
        payment?: {
          id?: string;
          reference?: string;
          transferMemo?: string | null;
          paymentMethod?: FoodPaymentMethod;
          pcNumber?: number;
          items?: Array<{ id: string; name: string; quantity: number; lineTotal: number }>;
          total?: number;
          createdAt?: number;
          expiresAt?: number;
          qrUrl?: string | null;
          bankInfo?: { bankBin: string; accountNumber: string; accountName: string } | null;
        };
      };
      if (!response.ok) throw new Error(result.error || "Không thể gửi order. Vui lòng thử lại.");

      const request = result.payment;
      const validTransferMemo = request?.transferMemo === "LoaVang TKPLD6CB" ||
        request?.transferMemo === `LoaVang TKPLD6CB ${request?.reference}`;
      if (typeof request?.id !== "string" || !request.id ||
          typeof request.reference !== "string" || !request.reference ||
          (paymentMethod === "transfer" &&
            !validTransferMemo) ||
          request.paymentMethod !== paymentMethod ||
          request.pcNumber !== Number(pcNumber) ||
          !Array.isArray(request.items) ||
          typeof request.total !== "number" || !Number.isSafeInteger(request.total) ||
          typeof request.createdAt !== "number" || !Number.isFinite(request.createdAt) ||
          typeof request.expiresAt !== "number" || !Number.isFinite(request.expiresAt) ||
          (paymentMethod === "transfer" &&
            (typeof request.qrUrl !== "string" || !request.qrUrl ||
              !request.bankInfo ||
              typeof request.bankInfo.bankBin !== "string" ||
              typeof request.bankInfo.accountNumber !== "string" ||
              typeof request.bankInfo.accountName !== "string"))) {
        throw new Error("Máy chủ chưa xác nhận yêu cầu thanh toán. Vui lòng hỏi thu ngân trước khi gửi lại.");
      }

      setTrackedPayment({
        id: request.id,
        reference: request.reference,
        transferMemo: request.transferMemo || null,
        paymentMethod: request.paymentMethod,
        pcNumber: request.pcNumber,
        items: request.items,
        total: request.total,
        createdAt: request.createdAt,
        expiresAt: request.expiresAt,
        qrUrl: request.qrUrl || null,
        bankInfo: request.bankInfo || null,
      });
      setPaymentStatus("pending");
      setQuantities({});
      return true;
    } catch (error) {
      setOrderFeedback({
        message: error instanceof Error ? error.message : "Không thể kết nối máy chủ. Vui lòng thử lại.",
        isError: true,
      });
      return false;
    } finally {
      setIsSubmittingOrder(false);
    }
  }

  return {
    quantities,
    pcNumber,
    paymentMethod,
    count,
    total,
    isSubmittingOrder,
    isPaymentPending,
    orderFeedback,
    trackedPayment,
    changeQuantity,
    changePcNumber,
    changePaymentMethod,
    updatePaymentStatus,
    clearCart,
    submitOrder,
  };
}

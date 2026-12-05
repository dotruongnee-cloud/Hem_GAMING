"use client";

import { Check, ChefHat, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { apiOrigin } from "@/data/hemData";
import { FOOD_MACHINE_STORAGE_KEY, saveFoodMachineNumber } from "@/components/food/machinePreference";

type FoodDeliveryNotice = {
  id: string;
  orderNumber: number;
  pcNumber: number;
  items: Array<{ id: string; name: string; quantity: number }>;
};

function isFoodDeliveryNotice(value: unknown): value is FoodDeliveryNotice {
  if (!value || typeof value !== "object") return false;
  const notice = value as Partial<FoodDeliveryNotice>;
  return typeof notice.id === "string" && notice.id.length > 0 &&
    Number.isInteger(notice.orderNumber) &&
    Number.isInteger(notice.pcNumber) &&
    Array.isArray(notice.items) &&
    notice.items.every((item) => item &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      Number.isInteger(item.quantity));
}

export function FoodDeliveryAlerts() {
  const [machineNumber, setMachineNumber] = useState("");
  const [notice, setNotice] = useState<FoodDeliveryNotice | null>(null);
  const [connectionState, setConnectionState] = useState<"idle" | "connecting" | "connected" | "disconnected">("idle");
  const seenNoticeIds = useRef(new Set<string>());
  const dismissTimer = useRef<number | null>(null);

  useEffect(() => {
    const readMachineNumber = () => {
      const saved = window.localStorage.getItem(FOOD_MACHINE_STORAGE_KEY) || "";
      setMachineNumber(/^(?:[1-9]|[1-3]\d|40)$/.test(saved) ? saved : "");
    };
    readMachineNumber();
    window.addEventListener("hem:food-machine-number-change", readMachineNumber);
    window.addEventListener("storage", readMachineNumber);
    return () => {
      window.removeEventListener("hem:food-machine-number-change", readMachineNumber);
      window.removeEventListener("storage", readMachineNumber);
    };
  }, []);

  useEffect(() => {
    if (!machineNumber) {
      setConnectionState("idle");
      setNotice(null);
      return;
    }

    const machine = Number(machineNumber);
    const seenStorageKey = `hem:seen-food-deliveries:${machine}`;
    try {
      seenNoticeIds.current = new Set(
        JSON.parse(window.localStorage.getItem(seenStorageKey) || "[]")
          .filter((id: unknown): id is string => typeof id === "string"),
      );
    } catch (error) {
      console.error("Could not read delivered food notification history.", error);
      seenNoticeIds.current = new Set();
    }

    setConnectionState("connecting");
    const socket = io(apiOrigin, { autoConnect: true, reconnection: true });
    const handleConnect = () => {
      setConnectionState("connected");
      socket.emit("join_food_machine", { pcNumber: machine });
    };
    const handleDisconnect = () => setConnectionState("disconnected");
    const handleNotice = (payload: unknown) => {
      if (!isFoodDeliveryNotice(payload) || payload.pcNumber !== machine ||
          seenNoticeIds.current.has(payload.id)) return;

      seenNoticeIds.current.add(payload.id);
      try {
        window.localStorage.setItem(seenStorageKey, JSON.stringify([...seenNoticeIds.current].slice(-100)));
      } catch (error) {
        console.error("Could not save delivered food notification history.", error);
      }
      setNotice(payload);
      if (dismissTimer.current !== null) window.clearTimeout(dismissTimer.current);
      dismissTimer.current = window.setTimeout(() => setNotice(null), 12000);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("food_order_delivery", handleNotice);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("food_order_delivery", handleNotice);
      socket.disconnect();
      if (dismissTimer.current !== null) {
        window.clearTimeout(dismissTimer.current);
        dismissTimer.current = null;
      }
    };
  }, [machineNumber]);

  function dismissNotice() {
    if (dismissTimer.current !== null) {
      window.clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }
    setNotice(null);
  }

  return (
    <>
      <details className="food-machine-listener">
        <summary>
          <span>NHẬN MÓN</span>
          <strong>{machineNumber ? `MÁY ${machineNumber.padStart(2, "0")}` : "CHỌN MÁY"}</strong>
        </summary>
        <label htmlFor="food-machine-listener-select">Nhận món cho máy</label>
        <select
          id="food-machine-listener-select"
          value={machineNumber}
          onChange={(event) => saveFoodMachineNumber(event.target.value)}
        >
          <option value="">Chọn số máy</option>
          {Array.from({ length: 40 }, (_, index) => {
            const number = String(index + 1);
            return <option key={number} value={number}>Máy {number.padStart(2, "0")}</option>;
          })}
        </select>
        <span className={`food-machine-listener__status food-machine-listener__status--${connectionState}`} role="status">
          <span aria-hidden="true" />
          {connectionState === "connected"
            ? `Đang nhận món cho máy ${machineNumber.padStart(2, "0")}`
            : connectionState === "connecting"
              ? "Đang kết nối thông báo món"
              : connectionState === "disconnected"
                ? "Mất kết nối · đang thử lại"
                : "Chọn máy để nhận thông báo món"}
        </span>
      </details>

      {notice && (
        <section className="food-machine-delivery" role="alert" aria-live="assertive" aria-atomic="true">
          <div className="food-machine-delivery__icon" aria-hidden="true"><ChefHat size={22} /></div>
          <div className="food-machine-delivery__content">
            <p className="food-machine-delivery__eyebrow">MÓN ĐANG ĐƯỢC MANG TỚI</p>
            <h2>Order #{String(notice.orderNumber).padStart(4, "0")} · Máy {String(notice.pcNumber).padStart(2, "0")}</h2>
            <ul>
              {notice.items.map((item) => (
                <li key={item.id}><Check size={15} aria-hidden="true" />{item.name}<strong>× {item.quantity}</strong></li>
              ))}
            </ul>
          </div>
          <button type="button" onClick={dismissNotice} aria-label="Đóng thông báo món">
            <X size={18} />
          </button>
        </section>
      )}
    </>
  );
}

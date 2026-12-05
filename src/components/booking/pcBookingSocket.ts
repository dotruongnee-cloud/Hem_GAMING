"use client";

import type { Socket } from "socket.io-client";

let pcSocket: Socket | null = null;

export function setPcSocket(socket: Socket | null) {
  pcSocket = socket;
}

export function requestPcBooking(payload: {
  number: number;
  name: string;
  phone?: string;
  room: string;
  arrivalAt: number;
}) {
  const socket = pcSocket;
  if (!socket?.connected) {
    return Promise.resolve({ ok: false, error: "Chưa kết nối máy chủ đặt chỗ. Vui lòng thử lại." });
  }
  return new Promise<{ ok: boolean; error?: string }>((resolve) => {
    socket.timeout(5000).emit("request_pc_booking", payload, (timeoutError: Error | null, result?: { ok?: boolean; error?: string }) => {
      resolve(timeoutError
        ? { ok: false, error: "Máy chủ chưa phản hồi. Vui lòng thử gửi lại." }
        : { ok: Boolean(result?.ok), error: result?.error });
    });
  });
}

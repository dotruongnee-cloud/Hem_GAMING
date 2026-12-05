"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BookingZaloModal, type BookingRequest } from "./BookingZaloModal";

type BookingContextValue = {
  openBooking: (request?: BookingRequest) => void;
  notify: (message: string) => void;
};

const BookingContext = createContext<BookingContextValue | null>(null);

export function BookingProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [request, setRequest] = useState<BookingRequest>({});
  const [isOpen, setIsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openBooking = useCallback((next: BookingRequest = {}) => {
    setRequest(next);
    setIsOpen(true);
  }, []);
  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3200);
  }, []);
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);
  const value = useMemo(() => ({ openBooking, notify }), [openBooking, notify]);

  return (
    <BookingContext.Provider value={value}>
      {children}
      <BookingZaloModal
        isOpen={isOpen}
        request={request}
        onClose={() => setIsOpen(false)}
        notify={notify}
      />
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-lg border border-violet-300 bg-white px-4 py-3 text-sm font-bold text-violet-950 shadow-xl transition duration-200 ${notice ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
      >
        {notice}
      </div>
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const context = useContext(BookingContext);
  if (!context) throw new Error("useBooking must be used within BookingProvider.");
  return context;
}

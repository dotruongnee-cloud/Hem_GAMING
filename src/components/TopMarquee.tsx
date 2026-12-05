"use client";

import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { promotionalMessages } from "@/data/hemData";

const message = promotionalMessages[0];

export function TopMarquee() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <div className="relative z-50 border-b border-white/10 bg-[#11141c] text-slate-200">
      <div className="mx-auto flex min-h-10 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <span className="shrink-0 text-xs font-medium text-violet-200">Ưu đãi</span>
        <a
          href="/#khuyen-mai"
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-xs transition-colors hover:text-white sm:text-sm"
        >
          <span className="truncate">{message}</span>
          <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
        </a>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Đóng thông báo"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

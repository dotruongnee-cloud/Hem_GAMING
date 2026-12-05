"use client";

import confetti from "canvas-confetti";
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock3,
  Heart,
  Info,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiOrigin, formatPrice, type HubProduct } from "@/data/hemData";
import { FoodSuggestionDialog, LUCKY_SPIN_DURATION_MS } from "./FoodSuggestionDialog";
import { FoodPaymentTracker } from "./FoodPaymentTracker";
import { useFoodOrder, type FoodPaymentMethod, type FoodPaymentStatus } from "./food/useFoodOrder";

type FoodToast = {
  id: number;
  tone: "success" | "info" | "error" | "loading";
  title: string;
  message: string;
  isClosing: boolean;
  highlightPc: boolean;
};

function isHubProduct(value: unknown): value is HubProduct {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.category === "string" &&
    typeof item.description === "string" &&
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    typeof item.icon === "string" &&
    (item.imageUrl === undefined || typeof item.imageUrl === "string") &&
    typeof item.type === "string" &&
    typeof item.available === "boolean" &&
    (item.availabilityReason === undefined || typeof item.availabilityReason === "string");
}

async function fetchHubCatalog(signal: AbortSignal): Promise<HubProduct[]> {
  const response = await fetch(`${apiOrigin}/api/catalog`, { cache: "no-store", signal });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error || "Chưa tải được danh mục HẺM HUB.");
  }
  const result = await response.json() as { items?: unknown };
  if (!Array.isArray(result.items) || !result.items.every(isHubProduct)) {
    throw new Error("Danh mục từ máy chủ không đúng định dạng.");
  }
  return result.items;
}

export function CyberMenu({ standalone = false }: { standalone?: boolean }) {
  const [products, setProducts] = useState<HubProduct[]>([]);
  const [activeCategory, setActiveCategory] = useState("Tất cả");
  const [search, setSearch] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [winner, setWinner] = useState<HubProduct | null>(null);
  const [luckyNotice, setLuckyNotice] = useState("");
  const [isLuckySpinning, setIsLuckySpinning] = useState(false);
  const [luckySpinId, setLuckySpinId] = useState(0);
  const [luckyAudioWarning, setLuckyAudioWarning] = useState("");
  const luckyButtonRef = useRef<HTMLButtonElement>(null);
  const luckyAudioRef = useRef<HTMLAudioElement>(null);
  const luckyResultAudioRef = useRef<HTMLAudioElement>(null);
  const luckyAudioContextRef = useRef<AudioContext | null>(null);
  const luckyAudioGainsRef = useRef(new WeakMap<HTMLAudioElement, GainNode>());
  const luckySpinTimeoutRef = useRef<number | null>(null);
  const luckySpinActiveRef = useRef(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState<FoodToast | null>(null);
  const toastTimer = useRef<number | null>(null);
  const paymentStatusForToast = useRef<FoodPaymentStatus | null>(null);
  const {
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
  } = useFoodOrder(products);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError("");
    fetchHubCatalog(controller.signal)
      .then(setProducts)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setCatalogError(error instanceof Error ? error.message : "Không thể tải danh mục HẺM HUB.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => () => {
    if (luckySpinTimeoutRef.current !== null) {
      window.clearTimeout(luckySpinTimeoutRef.current);
    }
    luckyAudioRef.current?.pause();
    luckyResultAudioRef.current?.pause();
    const context = luckyAudioContextRef.current;
    if (context && context.state !== "closed") {
      void context.close().catch((error: unknown) => {
        console.error("Không thể đóng AudioContext hiệu ứng:", error);
      });
    }
  }, []);

  function boostLuckyAudio(audio: HTMLAudioElement | null) {
    if (!audio) return;
    const sourceVolume = audio.volume;
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      audio.volume = Math.min(1, sourceVolume * 1.2);
      return;
    }

    try {
      let context = luckyAudioContextRef.current;
      if (!context) {
        context = new AudioContextConstructor();
        luckyAudioContextRef.current = context;
      }
      let gain = luckyAudioGainsRef.current.get(audio);
      if (!gain) {
        const source = context.createMediaElementSource(audio);
        gain = context.createGain();
        source.connect(gain);
        gain.connect(context.destination);
        luckyAudioGainsRef.current.set(audio, gain);
      }
      audio.volume = 1;
      gain.gain.value = Math.min(1.2, sourceVolume * 1.2);
      if (context.state === "suspended") {
        void context.resume().catch(() => {
          setLuckyAudioWarning("Trình duyệt không thể khuếch đại âm thanh hiệu ứng.");
        });
      }
    } catch (error) {
      audio.volume = Math.min(1, sourceVolume * 1.2);
      setLuckyAudioWarning(
        error instanceof Error ? error.message : "Không thể tăng âm lượng hiệu ứng.",
      );
    }
  }

  const categories = useMemo(
    () => ["Tất cả", ...new Set(products.map((item) => item.category))],
    [products],
  );
  const availableProducts = useMemo(
    () => products.filter((item) => item.available),
    [products],
  );
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>([["Tất cả", products.length]]);
    products.forEach((item) => counts.set(item.category, (counts.get(item.category) || 0) + 1));
    return counts;
  }, [products]);
  const selectedCategory = categories.includes(activeCategory) ? activeCategory : "Tất cả";
  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return products.filter((item) => {
      const matchesCategory = selectedCategory === "Tất cả" || item.category === selectedCategory;
      const matchesSearch = !query ||
        `${item.name} ${item.category} ${item.description}`.toLocaleLowerCase("vi").includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);
  const unavailableInCart = products.some((item) => quantities[item.id] > 0 && !item.available);

  const dismissToast = useCallback(() => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast((current) => current ? { ...current, isClosing: true } : null);
    toastTimer.current = window.setTimeout(() => setToast(null), 240);
  }, []);

  const showToast = useCallback((
    tone: FoodToast["tone"],
    title: string,
    message: string,
    duration = 3600,
    highlightPc = false,
  ) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), tone, title, message, isClosing: false, highlightPc });
    toastTimer.current = duration > 0
      ? window.setTimeout(dismissToast, duration)
      : null;
  }, [dismissToast]);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  const handleQuantityChange = useCallback((id: string, delta: number) => {
    const item = products.find((product) => product.id === id);
    const currentQuantity = quantities[id] || 0;
    if (!item || (delta > 0 && currentQuantity >= 99) || (delta < 0 && currentQuantity === 0)) return;
    changeQuantity(id, delta);
    if (delta > 0) {
      showToast("success", "Đã thêm vào giỏ", `${item.name} · ${formatPrice(item.price)}`);
    } else if (currentQuantity === 1) {
      showToast("info", "Đã bỏ món khỏi giỏ", item.name);
    } else {
      showToast("info", "Đã cập nhật số lượng", `${item.name} còn ${currentQuantity - 1} phần`);
    }
  }, [changeQuantity, products, quantities, showToast]);

  const handleClearCart = useCallback(() => {
    clearCart();
    setIsCartOpen(false);
    showToast("info", "Giỏ hàng đã được làm trống", "Bạn có thể chọn món mới bất cứ lúc nào.");
  }, [clearCart, showToast]);

  async function handleSubmitOrder() {
    if (!pcNumber) {
      await submitOrder();
      showToast("error", "Bạn chưa chọn PC", "Vui lòng chọn PC của bạn trước khi tạo yêu cầu thanh toán.", 6000, true);
      setIsCartOpen(true);
      window.requestAnimationFrame(() => document.getElementById("food-order-pc-dialog")?.focus());
      return;
    }
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    showToast("loading", "Đang tạo yêu cầu", "Đang kiểm tra món và gửi yêu cầu thanh toán.", 0);
    const submitted = await submitOrder();
    if (!submitted) {
      showToast("error", "Chưa tạo được yêu cầu", "Kiểm tra thông tin trong giỏ rồi thử lại.", 6000);
      setIsCartOpen(true);
      return;
    }
    paymentStatusForToast.current = "pending";
    setIsCartOpen(false);
    if (paymentMethod === "transfer") {
      showToast("success", "Mã QR đã sẵn sàng", "Quét mã chuyển khoản, sau đó bấm “Tôi đã chuyển khoản” để báo thu ngân.", 5200);
    }
  }

  const handlePaymentStatusChange = useCallback((status: FoodPaymentStatus) => {
    updatePaymentStatus(status);
    const previousStatus = paymentStatusForToast.current;
    paymentStatusForToast.current = status;
    if (previousStatus === status) return;
    if (status === "paid") {
      showToast("success", "Đã xác nhận thanh toán", "Đơn của bạn đã được gửi tới nhà bếp.", 5200);
    } else if (status === "confirming") {
      showToast("info", "Đang chờ thu ngân kiểm tra", "Vui lòng chờ một chút và đừng rời khỏi màn hình.", 5200);
    } else if (status === "expired" || status === "cancelled") {
      showToast("error", status === "expired" ? "Yêu cầu đã hết hạn" : "Yêu cầu đã bị hủy", "Liên hệ thu ngân nếu bạn đã thanh toán.", 6500);
    }
  }, [showToast, updatePaymentStatus]);

  const notifyWindows = useCallback((title: string, body: string) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      try {
        new Notification(title, { body, icon: "/hemicon.ico", tag: "hem-hub-order" });
      } catch {
        // Ignore notification errors in restricted contexts
      }
    }
  }, []);

  const handleOrderStatusChange = useCallback((status: "pending" | "completed" | "cancelled" | "refunded") => {
    if (status === "completed") {
      showToast("success", "Món đang tới máy!", "Nhân viên đã nhận đơn và đang mang món tới.", 5200);
      notifyWindows(
        "🎮 HẺM GAMING · Món đang tới máy!",
        "Thu ngân đã xác nhận đơn. Nhân viên đang mang đồ ăn/nước tới máy ngay, chiến tiếp đi nhé! 🍜🥤",
      );
    } else if (status === "cancelled" || status === "refunded") {
      const title = status === "cancelled" ? "Đơn đã bị hủy" : "Đã ghi nhận hoàn tiền";
      showToast("error", title, "Cần hỗ trợ thêm? Hãy hỏi thu ngân nhé.", 6500);
      notifyWindows(
        status === "cancelled" ? "⚠️ HẺM GAMING · Đơn hàng đã hủy" : "💸 HẺM GAMING · Đã hoàn tiền",
        status === "cancelled"
          ? "Đơn gọi món của bạn đã được hủy. Cần hỗ trợ cứ nhắn hoặc gọi thu ngân nhé!"
          : "Hệ thống đã ghi nhận hoàn tiền cho đơn của bạn.",
      );
    }
  }, [notifyWindows, showToast]);

  useEffect(() => {
    if (!trackedPayment) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("food-order-tracker")?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
  }, [trackedPayment?.id]);

  function scheduleLuckySpinCompletion(delay: number) {
    if (luckySpinTimeoutRef.current !== null) {
      window.clearTimeout(luckySpinTimeoutRef.current);
    }
    luckySpinTimeoutRef.current = window.setTimeout(finishLuckySpin, delay);
  }

  function finishLuckySpin() {
    if (!luckySpinActiveRef.current) return;
    luckySpinActiveRef.current = false;
    if (luckySpinTimeoutRef.current !== null) {
      window.clearTimeout(luckySpinTimeoutRef.current);
      luckySpinTimeoutRef.current = null;
    }
    const audio = luckyAudioRef.current;
    audio?.pause();
    const resultAudio = luckyResultAudioRef.current;
    if (resultAudio) {
      resultAudio.currentTime = 0;
      void resultAudio.play().catch(() => {
        setLuckyAudioWarning("Không phát được tiếng hiệu ứng trúng thưởng.");
      });
    }
    setIsLuckySpinning(false);
    confetti({
      particleCount: 85,
      spread: 64,
      origin: { y: 0.72 },
      colors: ["#7c3aed", "#a855f7", "#d8b4fe", "#ffffff"],
      disableForReducedMotion: true,
    });
  }

  function handleLuckyAudioFailure() {
    if (!luckySpinActiveRef.current) return;
    setLuckyAudioWarning("Không phát được nhạc mở hộp. Lucky Box vẫn tiếp tục quay.");
  }

  function openLuckyBox() {
    if (!availableProducts.length) {
      setLuckyNotice("Hiện chưa có món khả dụng để gợi ý.");
      return;
    }
    setLuckyNotice("");
    const chosen = availableProducts[Math.floor(Math.random() * availableProducts.length)];
    setWinner(chosen);
    setLuckyAudioWarning("");
    const resultAudio = luckyResultAudioRef.current;
    resultAudio?.pause();
    if (resultAudio) resultAudio.currentTime = 0;
    boostLuckyAudio(resultAudio);
    setLuckySpinId((current) => current + 1);
    setIsLuckySpinning(true);
    luckySpinActiveRef.current = true;

    const audio = luckyAudioRef.current;
    if (!audio) {
      scheduleLuckySpinCompletion(LUCKY_SPIN_DURATION_MS);
      return;
    }

    boostLuckyAudio(audio);
    audio.pause();
    audio.currentTime = 0;
    scheduleLuckySpinCompletion(LUCKY_SPIN_DURATION_MS);
    try {
      void audio.play().catch(handleLuckyAudioFailure);
    } catch {
      handleLuckyAudioFailure();
    }
  }

  function closeLuckyBox() {
    luckySpinActiveRef.current = false;
    if (luckySpinTimeoutRef.current !== null) {
      window.clearTimeout(luckySpinTimeoutRef.current);
      luckySpinTimeoutRef.current = null;
    }
    const audio = luckyAudioRef.current;
    audio?.pause();
    if (audio) audio.currentTime = 0;
    const resultAudio = luckyResultAudioRef.current;
    resultAudio?.pause();
    if (resultAudio) resultAudio.currentTime = 0;
    setIsLuckySpinning(false);
    setWinner(null);
    window.requestAnimationFrame(() => luckyButtonRef.current?.focus());
  }

  function handleEnableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast("info", "Trình duyệt không hỗ trợ", "Thiết bị hiện tại không hỗ trợ thông báo Windows.", 4000);
      return;
    }
    if (Notification.permission === "granted") {
      showToast("success", "Đã bật thông báo", "Bạn sẽ nhận popup Windows khi đơn hàng hoàn tất.", 3500);
      return;
    }
    Notification.requestPermission().then((perm) => {
      if (perm === "granted") {
        showToast("success", "Đã bật thông báo Windows", "Bạn sẽ nhận thông báo khi món sẵn sàng!", 4000);
      } else {
        showToast("info", "Chưa cấp quyền thông báo", "Hãy cho phép thông báo trong cài đặt trình duyệt nhé.", 4500);
      }
    }).catch(() => {});
  }

  return (
    <section
      id="menu-do-an"
      aria-labelledby="food-menu-title"
      className={`hub-menu-page text-white ${standalone ? "hub-standalone-app" : "pb-32 pt-6 sm:pt-8"}`}
    >
      {standalone && (
        <header className="hub-app-topbar">
          <div className="hub-app-topbar__left">
            <Link href="/" className="hub-rail-brand">
              <span className="hub-rail-logo" aria-hidden="true">H</span>
              <span>
                <strong>HÈM HUB</strong>
                <small>Hẻm Gaming</small>
              </span>
            </Link>
            <nav className="hub-app-breadcrumb" aria-label="Đường dẫn">
              <span>Gọi món nhanh</span>
              <span aria-hidden="true">›</span>
              <strong>Đặt đồ ăn</strong>
            </nav>
          </div>

          <label className="hub-app-search">
            <span className="sr-only">Tìm món ăn, thức uống</span>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm món ăn, thức uống... (Nhập để lọc ngay)"
              autoComplete="off"
            />
          </label>

          <div className="hub-app-topbar__right">
            <span className="hub-pc-pill">
              <i aria-hidden="true" />
              {pcNumber ? `PC ${pcNumber}` : "Sẵn sàng"} · Đang hoạt động
            </span>
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="hub-icon-btn"
              title="Bật thông báo Windows"
              aria-label="Bật thông báo Windows"
            >
              <Bell size={16} />
            </button>
            <Link href="/" className="hub-icon-btn" title="Về trang chủ" aria-label="Về trang chủ">
              <X size={16} />
            </Link>
          </div>
        </header>
      )}

      <div className="hub-menu-frame">
        {luckyNotice && <p className="hub-menu-notice" role="status">{luckyNotice}</p>}

        {trackedPayment && (
          <div className="hub-menu-tracker">
            <FoodPaymentTracker
              key={trackedPayment.id}
              payment={trackedPayment}
              onStatusChange={handlePaymentStatusChange}
              onOrderStatusChange={handleOrderStatusChange}
              onToast={showToast}
            />
          </div>
        )}

        <div className="hub-menu-layout">
          <aside className="hub-menu-sidebar" aria-label="Danh mục món ăn">
            {!standalone && (
              <label className="hub-pos-search">
                <span className="sr-only">Tìm món hoặc dịch vụ</span>
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm món..."
                  autoComplete="off"
                />
              </label>
            )}

            <div className="hub-pos-filters" role="group" aria-label="Lọc sản phẩm theo nhóm">
              {categories.map((category) => (
                <button
                  type="button"
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  aria-pressed={selectedCategory === category}
                  className={`hub-pos-filter${selectedCategory === category ? " is-active" : ""}`}
                >
                  <span className="hub-pos-filter__label">
                    <Utensils size={14} aria-hidden="true" />
                    <span>{category === "Tất cả" ? "Tất cả món" : category}</span>
                  </span>
                  <span className="hub-pos-filter__count">{categoryCounts.get(category) || 0}</span>
                </button>
              ))}
            </div>

            {standalone && (
              <div className="hub-sidebar-bottom">
                <button
                  ref={luckyButtonRef}
                  type="button"
                  onClick={openLuckyBox}
                  disabled={catalogLoading || products.length === 0}
                  className="hub-promo-mini-card"
                >
                  <span className="hub-promo-mini-badge">🎮 HẺM LUCKY BOX</span>
                  <strong>ĂN NGON<br />CHƠI ĐÃ</strong>
                  <small>Quay gợi ý món ngay ›</small>
                </button>
                <div className="hub-sidebar-brand-foot">
                  <span className="hub-rail-logo is-sm" aria-hidden="true">H</span>
                  <div>
                    <strong>HÈM GAMING</strong>
                    <small>Vào hẻm bật chất 💜</small>
                  </div>
                </div>
              </div>
            )}
          </aside>

          <div className="hub-menu-content">
            {standalone && (
              <div className="hub-combo-banner">
                <div className="hub-combo-banner__copy">
                  <span className="hub-combo-kicker">HẺM GAMING · ORDER HUB</span>
                  <h1 id="food-menu-title">COMBO ĐÊM <span>CHILL GAME</span></h1>
                  <p>Nạp năng lượng, gọi món giao tận máy cực nhanh!</p>
                </div>
                <div className="hub-combo-banner__badge">
                  <small>Chỉ từ</small>
                  <strong>50K</strong>
                </div>
              </div>
            )}

            <div className="hub-quick-filter-row">
              <div className="hub-quick-pills">
                {categories.slice(0, 4).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`hub-quick-pill${selectedCategory === cat ? " is-active" : ""}`}
                  >
                    {cat === "Tất cả" ? "🔥 Món bán chạy" : cat}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => { setActiveCategory("Tất cả"); setSearch(""); }}
                className="hub-see-all-btn"
              >
                Xem tất cả ({products.length}) →
              </button>
            </div>

            {catalogLoading ? (
              <div className="hub-pos-grid" aria-label="Đang tải danh mục" aria-busy="true">
                {Array.from({ length: 10 }, (_, index) => (
                  <div key={index} className="hub-pos-skeleton" />
                ))}
              </div>
            ) : catalogError ? (
              <div className="hub-menu-error" role="alert">
                <AlertCircle size={20} aria-hidden="true" />
                <div>
                  <p>Không tải được thực đơn</p>
                  <span>{catalogError}</span>
                  <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
                    Thử tải lại
                  </button>
                </div>
              </div>
            ) : (
              <div className="hub-pos-grid" aria-live="polite">
                {visibleItems.length ? visibleItems.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    quantity={quantities[item.id] || 0}
                    onChange={handleQuantityChange}
                  />
                )) : (
                  <div className="hub-pos-empty">
                    <Utensils size={24} aria-hidden="true" />
                    <p>Chưa tìm thấy món phù hợp</p>
                    <span>Thử từ khóa khác hoặc chọn danh mục khác.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="hub-pos-cart" aria-label="Giỏ hàng">
            <div className="hub-pos-cart__header">
              <div className="flex items-center gap-2 font-bold text-white">
                <ShoppingCart size={18} className="text-purple-400" aria-hidden="true" />
                <span>Giỏ hàng</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-purple-600/40 px-2.5 py-0.5 text-xs font-bold text-purple-200">
                  {count} món
                </span>
                {count > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCart}
                    className="rounded-lg p-1.5 text-xs text-purple-300 hover:bg-purple-500/20 hover:text-white"
                    title="Xóa giỏ hàng"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="hub-pos-cart__items">
              {count === 0 ? (
                <div className="py-10 text-center text-xs text-purple-300/70">
                  Chưa có món nào trong giỏ.<br />Chọn món bên trái để thêm!
                </div>
              ) : (
                products
                  .filter((item) => (quantities[item.id] || 0) > 0)
                  .map((item) => {
                    const qty = quantities[item.id] || 0;
                    return (
                      <div key={item.id} className="hub-pos-cart__item">
                        <div className="relative h-12 w-12 overflow-hidden rounded-lg bg-purple-950/60">
                          {item.imageUrl ? (
                            <Image src={item.imageUrl} alt={item.name} fill className="object-cover" sizes="48px" />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-sm">{item.icon}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                          <p className="text-xs font-bold text-purple-300">{formatPrice(item.price * qty)}</p>
                          <div className="hub-pos-cart__stepper mt-1">
                            <button type="button" onClick={() => handleQuantityChange(item.id, -1)} aria-label={`Giảm ${item.name}`}>-</button>
                            <span className="min-w-[18px] text-center text-xs font-bold text-white">{qty}</span>
                            <button type="button" onClick={() => handleQuantityChange(item.id, 1)} aria-label={`Tăng ${item.name}`}>+</button>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(item.id, -qty)}
                          className="rounded p-1 text-purple-300/60 hover:text-rose-400"
                          aria-label={`Xóa ${item.name}`}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    );
                  })
              )}
            </div>

            <div className="hub-pos-cart__summary">
              <div className="flex justify-between text-xs text-purple-200/75">
                <span>Tạm tính</span>
                <span className="font-semibold text-white">{formatPrice(total)}</span>
              </div>
              <div className="flex justify-between text-xs text-purple-200/75">
                <span>Phụ thu (nếu có)</span>
                <span className="font-semibold text-white">0đ</span>
              </div>
              <div className="hub-pos-cart__total pt-1">
                <span className="text-white">Tổng cộng</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              {orderFeedback && (
                <p className="text-xs font-semibold text-amber-300" role="status">{orderFeedback.message}</p>
              )}
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                disabled={count === 0 || isSubmittingOrder || isPaymentPending || unavailableInCart}
                className="hub-pos-cart__submit"
              >
                {isSubmittingOrder ? "Đang gửi đơn..." : "Thanh toán & Gửi đơn"}
              </button>
            </div>
          </aside>
        </div>
      </div>

      {standalone && (
        <footer className="hub-app-footer">
          <div className="hub-app-footer__left">
            <Info size={14} aria-hidden="true" />
            <span>Đơn hàng sẽ được gửi đến <strong>{pcNumber ? `đúng máy PC ${pcNumber}` : "đúng máy của bạn"}</strong></span>
          </div>
          <div className="hub-app-footer__right">
            <span><Clock3 size={13} aria-hidden="true" /> Thời gian mở: 08:00 - 24:00</span>
            <span className="hidden sm:inline-flex items-center gap-1"><Heart size={13} aria-hidden="true" /> Cảm ơn bạn đã ủng hộ Hẻm Gaming!</span>
          </div>
        </footer>
      )}

      {count > 0 && (
        <CartDock
          count={count}
          total={total}
          onClick={() => setIsCartOpen(true)}
        />
      )}

      <CartDialog
        open={isCartOpen}
        products={products}
        quantities={quantities}
        pcNumber={pcNumber}
        paymentMethod={paymentMethod}
        count={count}
        total={total}
        isSubmitting={isSubmittingOrder}
        isPaymentPending={isPaymentPending}
        isUnavailable={unavailableInCart}
        feedback={orderFeedback}
        toast={isCartOpen ? toast : null}
        highlightPcPicker={Boolean(toast?.highlightPc && !pcNumber)}
        onToastClose={dismissToast}
        onClose={() => setIsCartOpen(false)}
        onChangeQuantity={handleQuantityChange}
        onPcChange={changePcNumber}
        onPaymentMethodChange={changePaymentMethod}
        onClear={handleClearCart}
        onSubmit={handleSubmitOrder}
      />

      {toast && !isCartOpen && <FoodOrderToast key={toast.id} toast={toast} onClose={dismissToast} />}

      <audio
        ref={luckyAudioRef}
        src="/opencase.mp3"
        preload="auto"
        aria-hidden="true"
        onError={handleLuckyAudioFailure}
      />
      <audio
        ref={luckyResultAudioRef}
        src="/sounds/confirmsound.wav"
        preload="auto"
        aria-hidden="true"
      />

      {winner && (
        <FoodSuggestionDialog
          item={winner}
          items={availableProducts}
          isSpinning={isLuckySpinning}
          spinId={luckySpinId}
          audioWarning={luckyAudioWarning}
          onTryAnother={openLuckyBox}
          onClose={closeLuckyBox}
          onAdd={() => {
            handleQuantityChange(winner.id, 1);
            closeLuckyBox();
          }}
        />
      )}
    </section>
  );
}

function MenuItemCard({
  item,
  quantity,
  onChange,
}: {
  item: HubProduct;
  quantity: number;
  onChange: (id: string, delta: number) => void;
}) {
  const unavailable = !item.available;
  return (
    <article className={`hub-pos-product${quantity ? " is-selected" : ""}${unavailable ? " is-unavailable" : ""}`}>
      <div className="hub-pos-product__media">
        {item.imageUrl ? (
          <Image
            src={`${apiOrigin}${item.imageUrl}`}
            alt=""
            width={144}
            height={144}
            sizes="(max-width: 700px) 42vw, (max-width: 1180px) 24vw, 15vw"
            unoptimized
            loading="lazy"
          />
        ) : (
          <span className="hub-pos-product__fallback" aria-hidden="true">
            <Utensils size={34} strokeWidth={1.5} />
          </span>
        )}
        {unavailable && <span className="hub-pos-product__stock">Tạm hết</span>}
      </div>
      <span className="hub-pos-product__type">{item.category}</span>
      <h3>{item.name}</h3>
      <p className="hub-pos-product__description">{item.description || "Món ngon tại HẺM Gaming."}</p>
      {unavailable && item.availabilityReason && <p className="hub-pos-product__availability">{item.availabilityReason}</p>}
      <div className="hub-pos-product__footer">
        <strong>{formatPrice(item.price)}</strong>
        {quantity === 0 ? (
          <button
            type="button"
            onClick={() => onChange(item.id, 1)}
            disabled={unavailable}
            aria-label={unavailable ? `${item.name} tạm hết` : `Thêm ${item.name} vào giỏ`}
            className="hub-pos-product__add"
          >
            <Plus size={17} aria-hidden="true" />
            <span>{unavailable ? "Hết món" : "Thêm món"}</span>
          </button>
        ) : (
          <div className="hub-pos-product__quantity" aria-label={`Số lượng ${item.name}`}>
            <button type="button" onClick={() => onChange(item.id, -1)} aria-label={`Bớt ${item.name}`}>
              <Minus size={16} aria-hidden="true" />
            </button>
            <span>{quantity}</span>
            <button
              type="button"
              onClick={() => onChange(item.id, 1)}
              disabled={unavailable || quantity >= 99}
              aria-label={`Thêm ${item.name}`}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function CartDialog({
  open,
  products,
  quantities,
  pcNumber,
  paymentMethod,
  count,
  total,
  isSubmitting,
  isPaymentPending,
  isUnavailable,
  feedback,
  toast,
  highlightPcPicker,
  onToastClose,
  onChangeQuantity,
  onPcChange,
  onPaymentMethodChange,
  onClear,
  onSubmit,
  onClose,
}: {
  open: boolean;
  products: HubProduct[];
  quantities: Record<string, number>;
  pcNumber: string;
  paymentMethod: FoodPaymentMethod;
  count: number;
  total: number;
  isSubmitting: boolean;
  isPaymentPending: boolean;
  isUnavailable: boolean;
  feedback: { message: string; isError: boolean } | null;
  toast: FoodToast | null;
  highlightPcPicker: boolean;
  onToastClose: () => void;
  onChangeQuantity: (id: string, delta: number) => void;
  onPcChange: (value: string) => void;
  onPaymentMethodChange: (value: FoodPaymentMethod) => void;
  onClear: () => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lines = products.filter((item) => quantities[item.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
      aria-labelledby="order-panel-title"
      className="food-cart-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(95vw,56rem)] overflow-hidden rounded-2xl border border-purple-400/35 bg-gradient-to-br from-[#1b0b40] via-[#12062c] to-[#0a0319] p-0 text-white shadow-[0_30px_90px_-20px_rgba(126,34,206,0.65)] backdrop:bg-black/75 backdrop:backdrop-blur-md"
    >
      <div className="flex max-h-[min(92dvh,54rem)] flex-col">
        {toast && <FoodOrderToast key={toast.id} toast={toast} onClose={onToastClose} inDialog />}
        <div className="flex items-center justify-between border-b border-purple-500/20 bg-purple-950/30 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-500 text-white shadow-lg shadow-purple-700/40" aria-hidden="true">
              <ShoppingCart size={20} />
            </span>
            <div>
              <h3 id="order-panel-title" className="text-lg font-extrabold text-white">Giỏ món của bạn</h3>
              <p className="text-xs text-purple-200/70">Kiểm tra lại đơn hàng trước khi thanh toán nhé!</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng giỏ hàng"
            className="grid h-9 w-9 place-items-center rounded-xl border border-purple-400/25 bg-white/5 text-purple-200 transition hover:bg-purple-500/25 hover:text-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid gap-5 md:grid-cols-[1.25fr_0.95fr]">
            <div className="grid gap-4 content-start">
              <div className="rounded-2xl border border-purple-500/25 bg-[#150834]/80 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-bold text-purple-100">
                    <ShoppingCart size={14} className="text-purple-400" aria-hidden="true" />
                    Danh sách món <span className="text-purple-300/70">({count} món)</span>
                  </span>
                </div>

                {lines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-purple-500/25 bg-white/[0.02] px-4 py-8 text-center">
                    <Utensils size={22} className="mx-auto text-purple-300" aria-hidden="true" />
                    <p className="mt-2 text-sm font-bold text-white">Chưa có món nào</p>
                    <p className="mt-1 text-xs text-purple-200/60">Thêm món yêu thích để bắt đầu order.</p>
                  </div>
                ) : (
                  <ul className="grid max-h-56 gap-2.5 overflow-y-auto pr-1">
                    {lines.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-purple-500/20 bg-white/[0.04] p-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-purple-950/70">
                            {item.imageUrl ? (
                              <Image src={`${apiOrigin}${item.imageUrl}`} alt={item.name} fill className="object-cover" sizes="48px" unoptimized />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-sm">{item.icon}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">{item.name}</p>
                            <p className="font-mono mt-0.5 text-xs font-bold text-purple-300">{formatPrice(item.price * quantities[item.id])}</p>
                            {!item.available && <p className="mt-0.5 text-[10px] text-amber-300">Món hiện không đủ hàng</p>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="inline-flex items-center rounded-lg border border-purple-500/30 bg-[#0d0521] p-0.5">
                            <button type="button" onClick={() => onChangeQuantity(item.id, -1)} aria-label={`Bớt ${item.name}`} className="grid h-7 w-7 place-items-center rounded-md text-purple-200 hover:bg-purple-600 hover:text-white">
                              <Minus size={12} aria-hidden="true" />
                            </button>
                            <span className="font-mono w-6 text-center text-xs font-bold text-white">{quantities[item.id]}</span>
                            <button type="button" onClick={() => onChangeQuantity(item.id, 1)} disabled={quantities[item.id] >= 99 || !item.available} aria-label={`Thêm ${item.name}`} className="grid h-7 w-7 place-items-center rounded-md text-purple-200 hover:bg-purple-600 hover:text-white disabled:opacity-40">
                              <Plus size={12} aria-hidden="true" />
                            </button>
                          </div>
                          <button type="button" onClick={() => onChangeQuantity(item.id, -quantities[item.id])} aria-label={`Xóa ${item.name}`} className="rounded-lg p-1.5 text-purple-300/60 hover:bg-rose-500/15 hover:text-rose-400">
                            <X size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={`food-pc-picker flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-500/25 bg-[#150834]/80 p-3.5 ${highlightPcPicker ? "food-pc-picker--highlight" : ""}`}>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-purple-500/20 text-purple-300" aria-hidden="true">🖥</span>
                  <div>
                    <label htmlFor="food-order-pc-dialog" className="block text-[10px] font-semibold text-purple-200/70">Máy khách</label>
                    <select
                      id="food-order-pc-dialog"
                      value={pcNumber}
                      onChange={(event) => onPcChange(event.target.value)}
                      className="bg-transparent text-sm font-extrabold text-white outline-none"
                    >
                      <option value="" className="bg-[#12062c]">Chọn số máy...</option>
                      {Array.from({ length: 40 }, (_, index) => index + 1).map((number) => (
                        <option key={number} value={number} className="bg-[#12062c]">PC {String(number).padStart(2, "0")}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Đang hoạt động
                </span>
                <span className="text-[11px] text-purple-200/70">ⓘ Đơn gửi đến đúng máy này</span>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-purple-100">💳 Phương thức thanh toán</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onPaymentMethodChange("transfer")}
                    className={`relative flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition ${
                      paymentMethod === "transfer"
                        ? "border-purple-400 bg-purple-600/25 shadow-[0_0_24px_rgba(168,85,247,0.3)]"
                        : "border-purple-500/20 bg-white/[0.03] hover:border-purple-400/50"
                    }`}
                  >
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">Đề xuất</span>
                    <strong className="text-sm font-extrabold text-white">Chuyển khoản QR</strong>
                    <span className="text-[11px] text-purple-200/70">Quét mã để thanh toán</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPaymentMethodChange("cash")}
                    className={`relative flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition ${
                      paymentMethod === "cash"
                        ? "border-purple-400 bg-purple-600/25 shadow-[0_0_24px_rgba(168,85,247,0.3)]"
                        : "border-purple-500/20 bg-white/[0.03] hover:border-purple-400/50"
                    }`}
                  >
                    <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">Tại quầy</span>
                    <strong className="text-sm font-extrabold text-white">Tiền mặt</strong>
                    <span className="text-[11px] text-purple-200/70">Thanh toán tại quầy</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-purple-500/25 bg-[#150834]/85 p-4">
              <div>
                <h4 className="mb-3 flex items-center gap-2 text-xs font-bold text-purple-100">
                  <span>🧾</span> Tóm tắt đơn hàng
                </h4>
                <ul className="grid max-h-40 gap-2 overflow-y-auto border-b border-purple-500/20 pb-3 text-xs">
                  {lines.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-purple-100">{item.name} <small className="text-purple-300/70">× {quantities[item.id]}</small></span>
                      <strong className="font-mono shrink-0 text-white">{formatPrice(item.price * quantities[item.id])}</strong>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 grid gap-1.5 text-xs">
                  <div className="flex justify-between text-purple-200/75">
                    <span>Tạm tính</span>
                    <strong className="font-mono text-white">{formatPrice(total)}</strong>
                  </div>
                  <div className="flex justify-between text-purple-200/75">
                    <span>Phụ thu (nếu có)</span>
                    <strong className="font-mono text-white">0đ</strong>
                  </div>
                </div>
              </div>

              <div className="grid gap-3">
                <div className="flex items-center justify-between rounded-2xl border border-purple-400/35 bg-gradient-to-r from-purple-700/60 to-fuchsia-600/45 p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-lg" aria-hidden="true">💰</span>
                    <div>
                      <span className="block text-[11px] text-purple-100/80">Tổng thanh toán</span>
                      <strong className="font-mono text-2xl font-black text-white">{formatPrice(total)}</strong>
                    </div>
                  </div>
                </div>

                {feedback && (
                  <p className={`rounded-xl border px-3 py-2 text-xs leading-5 ${feedback.isError ? "border-rose-300/30 bg-rose-500/10 text-rose-200" : "border-emerald-300/30 bg-emerald-500/10 text-emerald-200"}`} role={feedback.isError ? "alert" : "status"}>
                    {feedback.message}
                  </p>
                )}
                {isUnavailable && <p className="text-xs text-amber-300">Bỏ món đang tạm hết khỏi giỏ để tiếp tục.</p>}

                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={!count || isSubmitting || isPaymentPending || isUnavailable}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-500 px-4 text-sm font-extrabold text-white shadow-lg shadow-purple-700/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? "Đang tạo yêu cầu..." : isPaymentPending ? "Chờ xác nhận thanh toán" : <><Check size={16} aria-hidden="true" /> Tạo yêu cầu thanh toán ›</>}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-purple-500/20 bg-[#0d0521]/80 px-5 py-3 text-xs">
          <div className="flex items-center gap-4">
            <button type="button" onClick={onClose} className="font-semibold text-purple-200 hover:text-white">
              ← Quay lại chỉnh sửa giỏ hàng
            </button>
            <button type="button" onClick={onClear} disabled={!count || isSubmitting} className="inline-flex items-center gap-1 text-purple-300/70 hover:text-rose-300 disabled:opacity-40">
              <RotateCcw size={12} aria-hidden="true" /> Xóa giỏ
            </button>
          </div>
          <span className="text-[11px] text-emerald-300/85">🛡 Thanh toán an toàn • Nhanh chóng • Tiện lợi</span>
        </div>
      </div>
    </dialog>
  );
}

function CartDock({ count, total, onClick }: { count: number; total: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Mở giỏ hàng, ${count} món, tổng ${formatPrice(total)}`}
      className="food-cart-dock fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 inline-flex min-h-16 items-center gap-3 border px-3 text-left text-white shadow-[0_12px_36px_-18px_rgba(168,85,247,.7)] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fuchsia-300 sm:right-6 sm:px-4"
    >
      <span className="hub-cart-icon relative grid h-11 w-11 place-items-center">
        <ShoppingCart size={20} aria-hidden="true" />
        <span className="font-mono absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center border border-[#222628] bg-white px-1 text-[10px] font-black text-[#24282a]">{count}</span>
      </span>
      <span className="min-w-[5rem]">
        <span className="block text-[10px] font-semibold text-[#b8c0c2]">{count} món trong giỏ</span>
        <strong className="mt-0.5 block text-sm font-bold">{formatPrice(total)}</strong>
      </span>
      <span className="hidden border-l border-white/15 pl-3 text-xs font-bold text-[#f4a45d] sm:block">Mở giỏ</span>
    </button>
  );
}

function FoodOrderToast({
  toast,
  onClose,
  inDialog = false,
}: {
  toast: FoodToast;
  onClose: () => void;
  inDialog?: boolean;
}) {
  const icon = toast.tone === "success"
    ? <CheckCircle2 size={20} />
    : toast.tone === "error"
      ? <AlertCircle size={20} />
      : toast.tone === "loading"
        ? <Clock3 size={20} className="animate-spin" />
        : <Sparkles size={20} />;
  const toneClass = toast.tone === "success"
    ? "border-emerald-300/40 bg-[#071b16] text-emerald-100"
    : toast.tone === "error"
      ? "border-rose-300/40 bg-[#211014] text-rose-100"
      : toast.tone === "loading"
        ? "border-violet-300/40 bg-[#151020] text-violet-100"
        : "border-sky-300/40 bg-[#0b1720] text-sky-100";

  return (
    <div className={inDialog
      ? "pointer-events-none relative z-20 flex justify-center px-3 pt-3 sm:px-6"
      : "pointer-events-none fixed inset-x-3 top-4 z-[70] flex justify-center sm:inset-x-auto sm:right-6 sm:top-6 sm:w-[min(26rem,calc(100vw-3rem))]"}>
      <div
        key={toast.id}
        role={toast.tone === "error" ? "alert" : "status"}
        aria-live={toast.tone === "error" ? "assertive" : "polite"}
        className={`food-order-toast pointer-events-auto flex w-full items-start gap-3 border p-4 shadow-[0_20px_60px_-25px_rgba(0,0,0,.8)] backdrop-blur-xl ${toast.isClosing ? "food-order-toast--out" : ""} ${toneClass}`}
      >
        <span className="food-order-toast__icon mt-0.5 shrink-0" aria-hidden="true">{icon}</span>
        <span className="min-w-0 flex-1">
          <strong className="block text-sm font-extrabold">{toast.title}</strong>
          <span className="mt-1 block text-xs leading-5 opacity-80">{toast.message}</span>
        </span>
        <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center text-current opacity-65 transition hover:opacity-100">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

"use client";

import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiOrigin, formatPrice, type HubProduct } from "@/data/hemData";

export const LUCKY_SPIN_DURATION_MS = 8000;

export function FoodSuggestionDialog({
  item,
  items,
  isSpinning,
  spinId,
  audioWarning,
  onTryAnother,
  onClose,
  onAdd,
}: {
  item: HubProduct;
  items: HubProduct[];
  isSpinning: boolean;
  spinId: number;
  audioWarning: string;
  onTryAnother: () => void;
  onClose: () => void;
  onAdd: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const reelViewportRef = useRef<HTMLDivElement>(null);
  const reelTrackRef = useRef<HTMLDivElement>(null);
  const winningCardRef = useRef<HTMLDivElement>(null);
  const resultPopupCloseRef = useRef<HTMLButtonElement>(null);
  const repeatButtonRef = useRef<HTMLButtonElement>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [showResultPopup, setShowResultPopup] = useState(false);
  const reelItems = useMemo(() => {
    if (!items.length) return [item];
    const runway = Array.from({ length: 32 }, (_, index) => items[(index + spinId) % items.length]);
    return [...runway, item];
  }, [item, items, spinId]);
  const previewItems = isSpinning
    ? items.slice(0, 7)
    : [item, ...items.filter((entry) => entry.id !== item.id)].slice(0, 7);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setPrefersReducedMotion(motionQuery.matches);
    updateMotionPreference();
    motionQuery.addEventListener("change", updateMotionPreference);
    return () => motionQuery.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    setShowResultPopup(!isSpinning);
  }, [isSpinning, spinId]);

  useEffect(() => {
    if (showResultPopup) resultPopupCloseRef.current?.focus();
  }, [showResultPopup]);

  useEffect(() => {
    const viewport = reelViewportRef.current;
    const track = reelTrackRef.current;
    const winningCard = winningCardRef.current;
    if (!viewport || !track || !winningCard) return;

    track.style.transform = "translate3d(0, 0, 0)";
    const offset =
      winningCard.getBoundingClientRect().left +
      winningCard.offsetWidth / 2 -
      viewport.getBoundingClientRect().left -
      viewport.clientWidth / 2;
    const finalPosition = `translate3d(${-offset}px, 0, 0)`;

    if (!isSpinning || prefersReducedMotion) {
      track.style.transform = finalPosition;
      return;
    }

    const animation = track.animate(
      [
        { transform: "translate3d(0, 0, 0)" },
        { transform: finalPosition },
      ],
      {
        duration: LUCKY_SPIN_DURATION_MS,
        easing: "cubic-bezier(0.12, 0.68, 0.18, 1)",
        fill: "forwards",
      },
    );
    animation.onfinish = () => {
      track.style.transform = finalPosition;
    };
    return () => animation.cancel();
  }, [isSpinning, prefersReducedMotion, reelItems, spinId]);

  function dismissResultPopup() {
    setShowResultPopup(false);
    window.requestAnimationFrame(() => repeatButtonRef.current?.focus());
  }

  return (
    <dialog
      ref={dialogRef}
      className="lucky-case-dialog"
      aria-labelledby="lucky-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="lucky-case-header">
        <div className="lucky-case-brand" aria-label="HẺM Gaming Lucky Box">
          <span className="lucky-case-brand__mark" aria-hidden="true"><Sparkles size={20} /></span>
          <span>HẺM <strong>LUCKY BOX</strong></span>
        </div>
        <nav className="lucky-case-nav" aria-label="Điều hướng Lucky Box">
          <span aria-current="page">GỢI Ý MÓN</span>
          <button type="button" onClick={onClose}>THỰC ĐƠN</button>
        </nav>
        <button
          ref={closeButtonRef}
          type="button"
          className="lucky-case-close"
          onClick={onClose}
          aria-label="Đóng HẺM Lucky Box"
        >
          <X size={19} aria-hidden="true" />
        </button>
      </header>

      <div className="lucky-case-categories" aria-label="Danh mục có trong Lucky Box">
        <span className="lucky-case-categories__label">MENU HẺM</span>
        {Array.from(new Set(items.map((entry) => entry.category))).slice(0, 6).map((category) => (
          <span className="lucky-case-category" key={category}>{category}</span>
        ))}
        <span className="lucky-case-categories__count">{items.length} MÓN KHẢ DỤNG</span>
      </div>

      <main className="lucky-case-main">
        <div className="lucky-case-heading">
          <span className="lucky-case-eyebrow"><span aria-hidden="true" /> HẺM MENU PICKER</span>
          <h2 id="lucky-title">Món tiếp theo của bạn?</h2>
          <p>{isSpinning ? "Lucky Box đang quay, chờ một chút nhé..." : "Để HẺM chọn ngẫu nhiên một món trong menu."}</p>
        </div>

        <section
          className="lucky-case-stage"
          aria-label={isSpinning ? "Lucky Box đang quay" : "Món được Lucky Box gợi ý"}
          aria-busy={isSpinning}
        >
          <div className="lucky-case-reel" ref={reelViewportRef} aria-hidden="true">
            <div className="lucky-case-reel__track" ref={reelTrackRef}>
              {reelItems.map((entry, index) => {
                const isWinningCard = index === reelItems.length - 1;
                return (
                  <div
                    className={`lucky-case-reel-card${isWinningCard && !isSpinning ? " is-winning" : ""}`}
                    key={`${index}-${entry.id}`}
                    ref={isWinningCard ? winningCardRef : undefined}
                  >
                    <div className="lucky-case-reel-card__art">
                      {entry.imageUrl ? (
                        <Image
                          src={`${apiOrigin}${entry.imageUrl}`}
                          alt=""
                          width={84}
                          height={84}
                          unoptimized
                          loading={isWinningCard ? "eager" : "lazy"}
                        />
                      ) : (
                        <span>{entry.icon}</span>
                      )}
                    </div>
                    <span className="lucky-case-reel-card__category">{entry.category}</span>
                    <strong className="lucky-case-reel-card__name">{entry.name}</strong>
                    <span className="lucky-case-reel-card__price">{formatPrice(entry.price)}</span>
                  </div>
                );
              })}
            </div>
            <span className="lucky-case-reel__pointer" />
          </div>
        </section>
        <p className="sr-only" role="status">
          {isSpinning ? "Lucky Box đang quay." : `Lucky Box đã chọn được: ${item.name}.`}
        </p>

        <div className="lucky-case-actions">
          <button
            ref={repeatButtonRef}
            type="button"
            className="lucky-case-repeat"
            onClick={onTryAnother}
            disabled={isSpinning}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {isSpinning ? "ĐANG QUAY..." : "GỢI Ý LẠI"}
          </button>
          <button
            type="button"
            className="lucky-case-add"
            onClick={onAdd}
            disabled={isSpinning || !item.available}
          >
            {isSpinning ? "CHỜ KẾT QUẢ..." : item.available ? "THÊM MÓN NÀY VÀO GIỎ" : "MÓN ĐANG TẠM HẾT"}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
        {audioWarning && <p className="lucky-case-audio-warning" role="status">{audioWarning}</p>}
        <p className="lucky-case-disclaimer">
          Gợi ý ngẫu nhiên, không mất phí — không phải quà tặng hay khuyến mãi. Giá món theo menu tại quầy.
        </p>
      </main>

      <section className="lucky-case-menu" aria-labelledby="lucky-menu-title">
        <div className="lucky-case-menu__heading">
          <div>
            <span className="lucky-case-eyebrow">MÓN CÓ THỂ ĐƯỢC GỢI Ý</span>
            <h3 id="lucky-menu-title">Một vòng menu HẺM</h3>
          </div>
          <span>{items.length} MÓN</span>
        </div>
        <ul className="lucky-case-rail">
          {previewItems.map((entry) => (
            <li
              className={`lucky-case-rail-card${!isSpinning && entry.id === item.id ? " is-selected" : ""}`}
              key={entry.id}
              aria-current={!isSpinning && entry.id === item.id ? "true" : undefined}
            >
              <div className="lucky-case-rail-card__art" aria-hidden="true">
                {entry.imageUrl ? (
                  <Image
                    src={`${apiOrigin}${entry.imageUrl}`}
                    alt=""
                    width={64}
                    height={64}
                    unoptimized
                    loading="lazy"
                  />
                ) : (
                  <span>{entry.icon}</span>
                )}
              </div>
              <span className="lucky-case-rail-card__name">{entry.name}</span>
              <strong>{formatPrice(entry.price)}</strong>
            </li>
          ))}
        </ul>
      </section>

      {showResultPopup && (
        <div
          className="lucky-case-result-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) dismissResultPopup();
          }}
        >
          <section
            className="lucky-case-result-popup"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lucky-result-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                dismissResultPopup();
                return;
              }
              if (event.key !== "Tab") return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
              );
              const firstButton = buttons[0];
              const lastButton = buttons[buttons.length - 1];
              if (event.shiftKey && document.activeElement === firstButton) {
                event.preventDefault();
                lastButton?.focus();
              } else if (!event.shiftKey && document.activeElement === lastButton) {
                event.preventDefault();
                firstButton?.focus();
              }
            }}
          >
            <button
              ref={resultPopupCloseRef}
              type="button"
              className="lucky-case-result-popup__close"
              onClick={dismissResultPopup}
              aria-label="Đóng kết quả Lucky Box"
            >
              <X size={18} aria-hidden="true" />
            </button>
            <span className="lucky-case-result-popup__eyebrow">
              <Sparkles size={15} aria-hidden="true" /> KẾT QUẢ LUCKY BOX
            </span>
            <h2 id="lucky-result-title">TRÚNG RỒI!</h2>
            <div className="lucky-case-result-popup__art" aria-hidden="true">
              {item.imageUrl ? (
                <Image
                  src={`${apiOrigin}${item.imageUrl}`}
                  alt=""
                  width={120}
                  height={120}
                  unoptimized
                />
              ) : (
                <span>{item.icon}</span>
              )}
            </div>
            <p role="status">Bạn trúng món <strong>{item.name}</strong>!</p>
            <span className="lucky-case-result-popup__detail">
              {item.category} <i aria-hidden="true">·</i> {formatPrice(item.price)}
            </span>
            {audioWarning && <p className="lucky-case-audio-warning" role="alert">{audioWarning}</p>}
            <button
              type="button"
              className="lucky-case-result-popup__add"
              onClick={onAdd}
              disabled={!item.available}
            >
              {item.available ? "THÊM MÓN NÀY VÀO GIỎ" : "MÓN ĐANG TẠM HẾT"}
            </button>
            <button
              type="button"
              className="lucky-case-result-popup__dismiss"
              onClick={dismissResultPopup}
            >
              XEM VÒNG QUAY
            </button>
          </section>
        </div>
      )}
    </dialog>
  );
}

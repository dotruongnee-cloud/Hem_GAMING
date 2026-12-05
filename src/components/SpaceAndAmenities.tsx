import Image from "next/image";
import { Layers3, Wallet, Zap } from "lucide-react";
import { amenities, gallery } from "@/data/hemData";

const amenityIcons = { wallet: Wallet, zap: Zap, layers: Layers3 };

export function SpaceAndAmenities() {
  return (
    <>
      <section id="khong-gian" className="border-y border-white/10 bg-[#11141c] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="mb-8 max-w-3xl sm:mb-10">
            <p className="mb-3 text-sm font-medium text-violet-300">Tiện ích tại quán</p>
            <h2 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Chơi thoải mái, tiện ngay tại chỗ
            </h2>
          </header>
          <div className="grid gap-3 lg:grid-cols-3">
            {amenities.map((amenity) => {
              const Icon = amenityIcons[amenity.icon as keyof typeof amenityIcons];
              return (
                <article
                  key={amenity.title}
                  className="flex min-h-40 items-start gap-4 rounded-xl border border-white/10 bg-[#0b0d14] p-5 transition-colors hover:border-white/20 sm:p-6"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#1a1e28] text-slate-200">
                    <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-medium leading-snug text-white">
                      {amenity.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{amenity.detail}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 bg-[#0b0d14] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="mb-8 max-w-3xl sm:mb-10">
            <p className="mb-3 text-sm font-medium text-violet-300">Ảnh tại quán</p>
            <h2 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Không gian HEM Gaming
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">
              Ảnh được chụp từ vài năm trước nên hiện trạng thực tế tại quán có thể khác đôi chút.
            </p>
          </header>
          <div className="grid gap-4 md:grid-cols-3">
            {gallery.map((image) => (
              <figure
                key={image.src}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#11141c]"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#151922]">
                  <Image
                    src={image.src}
                    alt={image.alt}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="border-t border-white/10 p-4 sm:p-5">
                  <h3 className="font-display text-base font-medium text-white sm:text-lg">
                    {image.title}
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-slate-300">{image.detail}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

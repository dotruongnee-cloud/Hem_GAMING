import type { Metadata, Viewport } from "next";
import { BookingProvider } from "@/components/booking/BookingProvider";
import { FoodDeliveryAlerts } from "@/components/FoodDeliveryAlerts";
import { assets } from "@/data/hemData";
import "./globals.css";

export const metadata: Metadata = {
  title: "HEM Gaming — Chiến game cực mượt, giá chuẩn sinh viên",
  description:
    "Phòng máy lạnh 24/7, cấu hình rõ ràng, đồng giá theo giờ tại Ngã tư Hoàng Hoa Thám. Chọn máy và đặt chỗ nhanh.",
  icons: { icon: assets.logo },
};

export const viewport: Viewport = {
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <FoodDeliveryAlerts />
        <BookingProvider>{children}</BookingProvider>
      </body>
    </html>
  );
}

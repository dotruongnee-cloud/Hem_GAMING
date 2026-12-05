import { ArrowLeft, ExternalLink } from "lucide-react";
import { contact } from "@/data/hemData";

export const metadata = {
  title: "Tình trạng tuyển dụng — HEM Gaming",
  description: "Cập nhật tình trạng tuyển dụng tại HEM Gaming.",
};

export default function CareersPage() {
  return (
    <main className="min-h-screen bg-grid-purple bg-white">
      <header className="border-b border-violet-100 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <a href="/" className="font-display text-lg font-bold uppercase text-purple-950">HEM <span className="text-violet-600">Gaming</span></a>
          <a href="/" className="inline-flex items-center gap-2 text-sm font-bold text-violet-700"><ArrowLeft size={16} /> Trang chủ</a>
        </div>
      </header>
      <section className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-7xl items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1.2fr_.8fr]">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[.2em] text-violet-600">Cập nhật tuyển dụng</p>
          <h1 className="font-display mt-4 text-5xl font-bold uppercase leading-[.94] text-purple-950 sm:text-7xl">Hiện chưa<br /><span className="text-violet-600">tuyển thêm.</span></h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-violet-950/65">HEM Gaming hiện đang tạm ngưng nhận hồ sơ ứng tuyển. Thông tin sẽ được cập nhật tại đây khi có vị trí mới.</p>
          <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex min-h-12 items-center gap-2 bg-violet-700 px-5 text-sm font-extrabold text-white hover:bg-violet-800">Theo dõi Fanpage HEM <ExternalLink size={15} /></a>
          <p className="font-mono mt-8 text-[10px] font-semibold uppercase tracking-widest text-violet-500">HEM Gaming · Ngã tư Hoàng Hoa Thám · Mở cửa 24/7</p>
        </div>
        <aside className="border border-violet-200 bg-white p-6 sm:p-8">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-violet-600">Tình trạng hiện tại</p>
          <h2 className="font-display mt-2 text-2xl font-bold uppercase text-purple-950">Đang tạm ngưng nhận hồ sơ</h2>
          <p className="mt-2 text-sm leading-6 text-violet-950/60">Khi có vị trí mới, thông tin và cách ứng tuyển sẽ được đăng trên website và Fanpage chính thức.</p>
          <div className="my-6 h-px bg-violet-100" />
          <p className="text-sm font-bold text-purple-950">Hiện tại HEM Gaming chưa tiếp nhận hồ sơ ứng tuyển.</p>
        </aside>
      </section>
    </main>
  );
}

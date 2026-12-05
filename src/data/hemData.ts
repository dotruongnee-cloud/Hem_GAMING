import foodMenuData from "../../food-menu.json";

export const contact = {
  phone: "0986 566 208",
  phoneCompact: "0986566208",
  zalo: "https://zalo.me/0986566208",
  facebook: "https://www.facebook.com/hemgamingcenter",
  maps: "https://www.google.com/maps/place/H%E1%BA%BBm+Gaming/@13.6839168,108.085248,6482m/data=!3m1!1e3!4m6!3m5!1s0x316e8132c8a77e75:0x3e22941943d9822!8m2!3d13.6891793!4d108.0857264!16s%2Fg%2F11l1y2s887?hl=vi&entry=ttu",
  mapsEmbed:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d28226.272217074624!2d108.085248!3d13.683916799999999!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x316e8132c8a77e75%3A0x3e22941943d9822!2zSOG6u20gR2FtaW5n!5e1!3m2!1svi!2s!4v1795708442176!5m2!1svi!2s",
  address: "Ngã tư Hoàng Hoa Thám",
  openHours: "24/7",
};

export const assets = {
  logo: "/logohem.jpg",
  wallpaper: "/HemCyber-WALLPAPER.png",
  topupPoster: "/posternap.png",
  comboPoster: "/postercombo.png",
  servicePoster: "/posterdichvuweb.png",
  slogan: "/scrollslogan.png",
};

export const games = [
  { name: "LMHT", genre: "MOBA · 5v5", keywords: "liên minh huyền thoại league of legends moba" },
  { name: "Valorant", genre: "FPS · Tactical", keywords: "fps tactical riot" },
  { name: "FC Online", genre: "Bóng đá · Esport", keywords: "bóng đá esport fifa" },
  { name: "CS2", genre: "FPS · Competitive", keywords: "counter strike fps" },
  { name: "PUBG", genre: "Battle Royale", keywords: "battlegrounds battle royale" },
  { name: "GTA V", genre: "Open World · RP", keywords: "gta 5 grand theft auto rp" },
  { name: "The Isle", genre: "Sinh tồn · Dino", keywords: "khủng long sinh tồn" },
  { name: "Arknights: Endfield", genre: "Sci-Fi · Action RPG", keywords: "rpg sci-fi" },
  { name: "Delta Force", genre: "FPS · Chiến thuật", keywords: "fps chiến thuật" },
  { name: "Wuthering Waves", genre: "Open World · RPG", keywords: "wuwa open world rpg" },
  { name: "Zenless Zone Zero", genre: "Action RPG · Urban", keywords: "zzz hoyoverse" },
  { name: "Truy Kích", genre: "FPS · Bắn súng", keywords: "truy kich fps" },
  { name: "Đột Kích (CF)", genre: "FPS · Huyền thoại", keywords: "dot kich crossfire cf fps" },
  { name: "Naraka", genre: "Kiếm hiệp · Sinh tồn", keywords: "bladepoint kiếm hiệp battle royale" },
];

export const rigs = [
  {
    key: "regular",
    name: "Dàn Thường",
    label: "Phổ thông",
    description: "Chiến mượt Esport",
    cpu: "Core i5-12100F",
    ram: "16GB DDR4",
    gpu: "GTX 1660 Super",
    monitor: "Thông số Hz đang cập nhật",
    price: 10000,
  },
  {
    key: "vip",
    name: "Dàn VIP",
    label: "Được chọn nhiều",
    description: "Đa nhiệm mượt",
    cpu: "Core i5-12400F",
    ram: "16GB DDR4",
    gpu: "GTX 1660 Super",
    monitor: "Thông số Hz đang cập nhật",
    price: 10000,
  },
  {
    key: "competition",
    name: "Dàn Thi Đấu",
    label: "Cấu hình cao",
    description: "Max Setting / AAA",
    cpu: "Core i5-12400F",
    ram: "16GB DDR4",
    gpu: "RTX 3050",
    monitor: "Thông số Hz đang cập nhật",
    price: 10000,
  },
];

export const roomTypes = ["Phòng máy lạnh 24/7", "Phòng hút thuốc (không máy lạnh)"];

export const promotionalMessages = [
  "Nạp 50.000đ: tặng 1 nước ngọt trị giá 13.000đ",
  "Combo Đêm & Combo Sáng: đều tặng 1 nước ngọt 13.000đ",
  "Nạp 30.000đ: tặng 1 nước lọc trị giá 5.000đ",
];

export const comboOffers = [
  {
    key: "morning",
    name: "Combo Sáng",
    startHour: 8,
    endHour: 12,
    price: 30000,
    detail: "08:00–12:00 · Tặng 1 nước ngọt trị giá 13.000đ",
  },
  {
    key: "night",
    name: "Combo Đêm",
    startHour: 23,
    endHour: 7,
    price: 50000,
    detail: "23:00–07:00 · Tặng 1 nước ngọt trị giá 13.000đ",
  },
];

export const offers = [
  {
    label: "Nạp giờ chơi",
    title: "Nạp 50.000đ · Tặng 1 nước ngọt",
    detail: "Tặng 1 chai nước ngọt bất kỳ trị giá 13.000đ.",
    value: "+13K",
  },
  {
    label: "Nạp nhẹ giải khát",
    title: "Nạp 30.000đ · Tặng 1 nước lọc",
    detail: "Tặng 1 chai nước lọc trị giá 5.000đ.",
    value: "+5K",
  },
  {
    label: "Combo Đêm · 23:00–07:00",
    title: "Combo Chơi Đêm · 50.000đ",
    detail: "Chơi 8 tiếng, tặng 1 nước ngọt trị giá 13.000đ.",
    value: "50K",
  },
  {
    label: "Combo Sáng · 08:00–12:00",
    title: "Combo Chơi Sáng · 30.000đ",
    detail: "Tặng 1 nước ngọt trị giá 13.000đ; đổi Bò Húc hoặc Trà Tắc bù 5.000đ.",
    value: "30K",
  },
];

export const menu = foodMenuData;

export type HubProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  icon: string;
  imageUrl?: string;
  type: string;
  available: boolean;
  availabilityReason?: string;
};

export const amenities = [
  { title: "Ngân hàng & tiền mặt", detail: "Hỗ trợ chuyển khoản ngân hàng qua QR và tiền mặt linh hoạt.", icon: "wallet" },
  { title: "Sạc điện thoại tại quầy", detail: "Hỗ trợ sạc điện thoại miễn phí, an toàn ngay tại quầy thu ngân.", icon: "zap" },
  { title: "Hai khu vực riêng biệt", detail: "Phòng máy lạnh 24/7 và khu vực ngoài hút thuốc thoáng đãng.", icon: "layers" },
];

export const gallery = [
  { src: "/matienhem.jpg", alt: "Mặt tiền quán HEM Gaming", title: "Mặt tiền HEM Gaming", detail: "Bảng hiệu dễ nhận diện, thuận tiện gửi xe" },
  { src: "/trongmaylanh.jpg", alt: "Không gian phòng máy lạnh HEM Gaming", title: "Phòng máy lạnh 24/7", detail: "Mát mẻ, không khói thuốc, tập trung leo rank" },
  { src: "/ngoaihuthuoc.jpg", alt: "Khu vực ngoài hút thuốc tại HEM Gaming", title: "Khu vực ngoài hút thuốc", detail: "Không máy lạnh, thoáng đãng cho anh em" },
];

export const faqs = [
  { question: "Quán mở cửa vào những giờ nào?", answer: "HEM Gaming mở cửa 24/7, cả tuần và ngày lễ." },
  { question: "Giá chơi mỗi giờ là bao nhiêu?", answer: "Cả Dàn Thường, Dàn VIP và Dàn Thi Đấu đều có giá 10.000đ/giờ." },
  { question: "Combo Sáng và Combo Đêm có gì?", answer: "Combo Sáng từ 08:00–12:00 giá 30.000đ; Combo Đêm từ 23:00–07:00 giá 50.000đ. Cả hai tặng 1 nước ngọt trị giá 13.000đ." },
  { question: "Quán có những khu vực phòng nào?", answer: "Có phòng máy lạnh hoạt động 24/7 và khu vực ngoài dành cho khách hút thuốc (không có máy lạnh)." },
  { question: "Quán nhận thanh toán bằng cách nào?", answer: "Bạn có thể thanh toán bằng tiền mặt hoặc chuyển khoản ngân hàng qua QR." },
  { question: "Làm sao để đặt máy trước?", answer: "Chọn Đặt máy nhanh để gửi yêu cầu qua Zalo hoặc gọi 0986 566 208. Nhân viên sẽ xác nhận chỗ trống với bạn." },
  { question: "HEM Gaming nằm ở đâu?", answer: "Quán nằm tại ngã tư Hoàng Hoa Thám. Mở Google Maps để xem đường đi." },
];

export const apiOrigin =
  process.env.NEXT_PUBLIC_HEM_API_ORIGIN ||
  "http://localhost:3001";

export const formatPrice = (price: number) => `${price.toLocaleString("vi-VN")}đ`;

# Kết nối sơ đồ phòng máy realtime với website Next.js trên Vercel

Vercel host giao diện Next.js; một máy chủ Node.js riêng chạy liên tục để cung
cấp API và Socket.IO. Trạng thái máy có thể đồng bộ chỉ đọc từ FNet; khi chưa
cấu hình FNet, backend tiếp tục dùng trạng thái thủ công trong file JSON.
Đặt trước và bảo trì do website quản lý được ưu tiên khi hợp nhất trạng thái.
Backend không ghi dữ liệu ngược vào MySQL/FNetServer. Máy 1–10 là Dàn Thường,
11–30 Dàn VIP và 31–40 Dàn Thi Đấu.

## 1. Triển khai máy chủ backend

Đưa project này lên một host chạy Node.js liên tục, ví dụ VPS hoặc dịch vụ
Node.js có ổ đĩa lưu trữ bền vững. Cấu hình các mục sau trên host:

- Lệnh chạy: `npm run api`
- Đường dẫn kiểm tra tình trạng: `/health`
- `HEM_ADMIN_USERNAME` và `HEM_ADMIN_PASSWORD`: thông tin đăng nhập thu ngân,
  chỉ cấu hình trong môi trường backend. Chọn mật khẩu dài, ngẫu nhiên và không
  dùng lại mật khẩu ở dịch vụ khác; không đưa thông tin này vào `NEXT_PUBLIC_*`.
- `CORS_ORIGINS`: domain website Vercel, không có dấu `/` ở cuối. Với domain
  production hiện tại, đặt `https://hemgaming.vercel.app`. Nếu cần nhiều domain,
  phân cách bằng dấu phẩy.
- `PC_STATE_FILE`: đường dẫn file trên ổ đĩa bền vững, ví dụ
  `/var/data/pc-states.json`
- `PC_BOOKING_FILE`: file lưu yêu cầu đặt máy đang chờ xác minh, ví dụ
  `/var/data/pc-bookings.json` (mặc định là `pc-bookings.json` trong thư mục dự án)
- `FOOD_ORDER_FILE`: file lưu order F&B đang làm và lịch sử đã hoàn tất, ví dụ
  `/var/data/food-orders.json` (mặc định là `food-orders.json` trong thư mục dự án)
  hoặc `D:\HEM\Data\food-orders.json` trên Windows Server; thư mục dữ liệu phải
  tồn tại và nằm trên ổ đĩa không bị xóa khi cập nhật ứng dụng.
- `FOOD_PAYMENT_FILE`: file lưu yêu cầu thanh toán HẺM HUB, ví dụ
  `/var/data/food-payments.json`; đặt trên cùng ổ đĩa bền vững với order.
- `PRODUCT_IMAGE_DIR`: thư mục lưu ảnh sản phẩm/dịch vụ, ví dụ
  `/var/data/product-images` (mặc định `uploads/products` trong thư mục dự án).
  Đặt thư mục này trên ổ đĩa bền vững; ảnh tải lên được backend phục vụ công khai
  tại `/uploads/products/`.
- `HEM_QR_BANK_BIN`, `HEM_QR_BANK_ACCOUNT` và `HEM_QR_ACCOUNT_NAME`: cấu hình
  VietQR của tài khoản cửa hàng. Chỉ nhập BIN ngân hàng 6 chữ số, số tài khoản
  nhận tiền và tên chủ tài khoản chính xác trong môi trường backend. Không dùng
  dữ liệu mẫu; nếu chưa cấu hình, lựa chọn chuyển khoản QR sẽ bị tắt bằng lỗi
  rõ ràng thay vì tạo mã QR giả. QR VietQR được tạo offline trong backend; số tài
  khoản, số tiền và nội dung chuyển khoản không được gửi sang dịch vụ tạo ảnh QR.
  Với ABBank, dùng thông tin tài khoản ABBank thật của cửa hàng. Nội dung QR chỉ
  là `LoaVang TKPLD6CB`; mã `DH###` được giữ nội bộ để tra cứu yêu cầu, không đưa
  vào nội dung chuyển khoản vì loa ABBank không đọc được mã này.

Cần ổ đĩa bền vững cho trạng thái máy, yêu cầu đặt chỗ đang chờ xác minh,
order F&B và ảnh sản phẩm để dữ liệu không bị mất khi backend khởi động lại
hoặc được triển khai phiên bản mới.

Sau khi deploy, kiểm tra:

- `https://DIA-CHI-BACKEND/health` trả về `{"ok":true}`
- `https://DIA-CHI-BACKEND/api/pcs` trả về danh sách 40 máy
- Phản hồi API phải có header
  `Access-Control-Allow-Origin: https://hemgaming.vercel.app`

## 2. Trỏ giao diện Next.js tới backend

Thêm biến môi trường `NEXT_PUBLIC_HEM_API_ORIGIN` vào cấu hình project Vercel
và điền địa chỉ HTTPS của backend:

```text
NEXT_PUBLIC_HEM_API_ORIGIN=https://DIA-CHI-BACKEND
```

Deploy lại website để biến được nhúng vào giao diện. Sơ đồ phòng máy sẽ dùng
địa chỉ này để kết nối API/Socket.IO. Trang thu ngân và khung chat cũ tiếp tục
dùng `public-config.js`, mặc định kết nối cùng origin với backend.

Chỉ đặt URL công khai trong biến này. Tuyệt đối không đặt mật khẩu thu ngân,
mật khẩu MySQL hoặc thông tin bí mật nào vào biến `NEXT_PUBLIC_*`.

## 3. Đăng nhập và sử dụng

Mở `https://DOMAIN-VERCEL/admin`; trang sẽ chuyển tới backend và hiển thị màn
hình đăng nhập. Sau khi xác thực, backend cấp cookie phiên `HttpOnly`,
`SameSite=Strict`, có thời hạn 8 giờ; thao tác đăng xuất sẽ thu hồi phiên ngay.
Các tệp giao diện thu ngân và sự kiện Socket.IO quản trị chỉ hoạt động trong
phiên đã đăng nhập. Nếu chưa cấu hình `HEM_ADMIN_USERNAME` và
`HEM_ADMIN_PASSWORD`, backend từ chối đăng nhập và trả thông báo cấu hình.

Sau khi đăng nhập, quyền quản lý máy và thông tin đặt chỗ được cấp theo phiên
thu ngân. Chọn trạng thái máy trên sơ đồ để kiểm tra cập nhật realtime.

Khách chọn máy đang trống trên sơ đồ, nhập tên rồi gửi yêu cầu; số điện thoại
không bắt buộc. Thông báo máy và khu vực sẽ hiện realtime trên trang thu ngân.
Thu ngân đã đăng nhập có thể xem thông tin. Nếu khách cung cấp số điện thoại,
thu ngân hỏi 3 số cuối để xác minh; nếu không, thu ngân có thể xác nhận trực
tiếp với khách. Máy được giữ ở trạng thái “Đặt trước”; thu ngân có thể hủy yêu
cầu nếu khách không xác minh được. Backend chỉ lưu 4 số cuối (hoặc `null` nếu
không có số) trong danh sách chờ, không gửi số đầy đủ cho trang thu ngân.

Khách chọn món tại `/fb`, số máy và hình thức thanh toán. Với chuyển khoản, backend
tạo mã VietQR offline theo cấu hình tài khoản, nội dung `LoaVang TKPLD6CB`
(mã `DH###` chỉ lưu nội bộ để tra yêu cầu) và một yêu cầu có thời hạn 15 phút;
với tiền mặt, khách thanh toán trực tiếp tại quầy. Cả hai lựa chọn chỉ tạo yêu cầu thanh toán — chưa tạo order bếp. Khi khách
bấm “Tôi đã chuyển khoản”, màn hình Nhà bếp nhấp nháy, phát âm báo trên trình duyệt
và hiển thị số tiền cùng mã `DH###`. Nhân viên nghe loa ABBank, đối chiếu số tiền
với yêu cầu rồi bấm “Đã nhận tiền / Nhận đơn” một lần; lúc đó backend mới tạo order
và gửi realtime vào bếp. Nút báo của khách chỉ là thông báo, không xác minh tiền.
Website không kết nối loa ABBank, không nhận webhook và không tự nghe/đọc giao dịch;
nhân viên vẫn phải xác nhận thủ công sau khi nghe thông báo ngân hàng. Mã `DH###`
được lưu cùng order và hiện trong báo cáo để đối chiếu lịch sử giao dịch cuối ngày.
Chưa bật khoản cộng lẻ 100–999đ; QR hiện thu đúng tổng đơn. Sau khi order được tạo,
đơn chỉ được tính vào báo cáo doanh thu sau khi bếp/thu ngân đánh dấu hoàn tất. Hủy
yêu cầu đã nhận tiền không tự chuyển khoản hoàn lại, thu ngân phải xử lý hoàn tiền
thủ công.

Khi chạy thử trên máy cá nhân, chạy `npm run api` và `npm run dev` ở hai
terminal riêng; giao diện chạy trên `http://localhost:3000`, backend trên
`http://localhost:3001`. Nếu backend ở địa chỉ khác, đặt
`NEXT_PUBLIC_HEM_API_ORIGIN` trong `.env.local`. Trên backend,
`CORS_ORIGINS` phải khớp chính xác với origin của giao diện. Nếu có domain
riêng, thêm domain đó vào cùng biến, phân cách bằng dấu phẩy, rồi khởi động
lại backend để áp dụng.

## 4. Thông tin khách tại máy

Trên trang thu ngân, đăng nhập rồi đổi trạng thái máy trực tiếp; đổi trạng thái
không yêu cầu thông tin khách. Luồng đặt máy yêu cầu tên, còn số điện thoại
là tùy chọn. Backend lưu tên và 4 số cuối (hoặc `null` nếu không có số) cho yêu
cầu đặt máy để thu ngân đã xác thực xem và xác minh; số điện thoại đầy đủ không
được lưu. API và sự kiện máy công
khai chỉ trả số máy, khu và trạng thái, không kèm thông tin cá nhân. Danh bạ
hội viên và giao dịch vẫn chưa được kết nối.
Vì vậy trang thu ngân không giả lập số dư hoặc ghi nhận nạp giờ; cần tích hợp
hệ thống thành viên và thanh toán trước khi bật thao tác này.

Khi cập nhật backend, triển khai `package.json`, `package-lock.json`, các file
`server.js`, `pc-store.js`, `pc-booking-store.js`, `pos-store.js`,
`food-payment-store.js`, `food-menu.json`,
`admin.html`, `admin.css`, `admin.js`,
`admin-login.html`, `admin-login.css` và `admin-login.js`, rồi khởi động lại
dịch vụ. Không chép đè `pc-states.json`, `pc-bookings.json` hoặc
`food-orders.json` hoặc `food-payments.json` bằng file ở máy phát triển vì chúng
chứa dữ liệu vận hành.

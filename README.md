# VBSE Product Hub

Ứng dụng nội bộ để quản lý danh mục sản phẩm, phê duyệt hồ sơ, theo dõi nguồn hàng và tính hoa hồng dự kiến.

## Cấu trúc dự án

| Đường dẫn | Nội dung |
| --- | --- |
| [`site/`](site/) | Giao diện HTML, CSS và JavaScript |
| [`backend/`](backend/) | API Node.js, xác thực OIDC, SQLite và xử lý tệp đính kèm |
| [`vercel.mjs`](vercel.mjs) | Triển khai giao diện lên Vercel và chuyển tiếp yêu cầu API |

## Chạy demo

Cài Node.js 22.5 trở lên. Từ thư mục gốc, chạy các lệnh sau:

```sh
cd backend
npm run demo
```

Mở [http://localhost:3000](http://localhost:3000) và chọn một tài khoản ở mục **Đăng nhập nhanh (demo)**. Xem [hướng dẫn chạy local](HUONG_DAN_CAI_DAT_LOCAL.md) để thực hành luồng lập, kiểm tra và duyệt hồ sơ.

## Triển khai Product với Vercel

Vercel phục vụ giao diện từ `site/` và chuyển tiếp `/api/*` tới backend qua HTTPS. Backend tiếp tục chạy trên máy chủ có ổ đĩa bền vững để lưu SQLite, phiên đăng nhập và tệp đính kèm. Vercel Functions cung cấp thư mục tạm `/tmp`, nên kiến trúc hiện tại cần backend riêng để lưu dữ liệu. [Vercel Functions runtimes](https://vercel.com/docs/functions/runtimes)

### 1. Chuẩn bị backend

1. Trên máy chủ backend, sao chép [`backend/.env.example`](backend/.env.example) thành `backend/.env`. Đặt `PORT=3002`, `AUTH_MODE=oidc`, `COOKIE_SECURE=true` và điền thông tin OIDC do IT cấp. Xóa `ALLOW_DEV_AUTH` nếu có.
2. Đặt `OIDC_REDIRECT_URI` thành URL người dùng truy cập trên Vercel kèm `/api/auth/callback`, ví dụ `https://producthub.example.com/api/auth/callback`. Đăng ký đúng URL đó tại nhà cung cấp SSO. Tạo tài khoản đầu tiên bằng [script cấp tài khoản](HUONG_DAN_CAI_DAT_LOCAL.md#3-chạy-với-dữ-liệu-thật-trên-máy).
3. Cấu hình một địa chỉ HTTPS mà Vercel có thể kết nối, ví dụ `https://api-producthub.example.com`. Dùng chứng chỉ tin cậy cho tên DNS đó. IP nội bộ `10.4.35.31` cần một đường kết nối riêng được IT cấu hình để Vercel truy cập.
4. Chạy backend từ thư mục `backend` và kiểm tra `/api/health` ở địa chỉ HTTPS của backend.

   ```sh
   node --env-file=.env --disable-warning=ExperimentalWarning scripts/run.js local
   ```

Xem thêm [cấu hình SSO, lưu trữ và HTTPS](backend/README.md).

### 2. Import repo trên Vercel

1. Trong Vercel, chọn **Add New → Project** và import `hoangtien07/vbse-product-hub` qua tích hợp GitHub. Cấp cho Vercel quyền đọc repo riêng tư.
2. Giữ **Root Directory** là thư mục gốc của repo. Cấu hình trong `vercel.mjs` đặt thư mục đầu ra là `site`.
3. Thêm biến `PRODUCT_API_ORIGIN` vào môi trường **Production**, ví dụ `https://api-producthub.example.com`. Điền URL gốc HTTPS của backend, không thêm `/api`.
4. Chọn **Deploy**. Kiểm tra `/api/health` trên tên miền Vercel trả về `ok: true`, `authMode: "oidc"` và `demo: false`. Sau đó kiểm tra đăng nhập SSO và quyền truy cập với tài khoản đã được cấp.

Giữ `.env`, cơ sở dữ liệu, tệp tải lên, khóa TLS và token ngoài Git. Xem [cấu hình chuyển tiếp của Vercel](https://vercel.com/docs/routing/rewrites).

## Kiểm thử backend

```sh
cd backend
npm test
```

# VBSE Product Hub

Ứng dụng nội bộ để quản lý danh mục sản phẩm, phê duyệt hồ sơ, theo dõi nguồn hàng và tính hoa hồng dự kiến.

## Cấu trúc dự án

| Đường dẫn | Nội dung |
| --- | --- |
| [`site/`](site/) | Giao diện HTML, CSS và JavaScript |
| [`backend/`](backend/) | API Node.js, phân quyền, nghiệp vụ và lưu trữ |
| [`api/`](api/) | Điểm vào của Vercel Functions |
| [`vercel.json`](vercel.json) | Cấu hình giao diện, API và lịch tác vụ |

## Chạy demo

Cài Node.js 22.5 trở lên. Từ thư mục gốc, chạy các lệnh sau:

```sh
cd backend
npm run demo
```

Mở [http://localhost:3000](http://localhost:3000) và chọn một tài khoản ở mục **Đăng nhập nhanh (demo)**. Xem [hướng dẫn chạy local](HUONG_DAN_CAI_DAT_LOCAL.md) để thực hành luồng lập, kiểm tra và duyệt hồ sơ.

## Triển khai Product với Vercel

Giao diện `site/` và API chạy cùng tên miền Vercel. API sử dụng Neon PostgreSQL cho dữ liệu nghiệp vụ và phiên đăng nhập. Tài liệu và báo cáo lớn được lưu trong Vercel Blob riêng tư, sau bước kiểm tra quyền của ứng dụng. Bản cloud dùng tài khoản riêng do IT quản lý và khởi tạo từ CSDL trống.

### 1. Tạo dự án và kết nối lưu trữ

1. Import repo `hoangtien07/vbse-product-hub` từ nhánh `main`. Chọn **Root Directory** là thư mục gốc và **Framework Preset → Other**. `vercel.json` đặt Output Directory là `site`.
2. Trong **Storage**, kết nối [Neon PostgreSQL](https://vercel.com/docs/postgres) và tạo [Vercel Blob riêng tư](https://vercel.com/docs/vercel-blob/private-storage). Kiểm tra môi trường Production có `DATABASE_URL` và `BLOB_READ_WRITE_TOKEN`.
3. Thêm `CRON_SECRET` với giá trị ngẫu nhiên dài ít nhất 32 ký tự. Tác vụ tự động xử lý hết hạn giữ chỗ, công bố phiên bản đến ngày hiệu lực và thu hồi quyền hết hạn. Lịch mỗi phút cần [gói hỗ trợ Cron một phút](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).

### 2. Khởi tạo CSDL và tài khoản IT

Từ một máy có Node.js 24, tạo file `.env` ở thư mục gốc của bản checkout dùng để khởi tạo:

```dotenv
DATABASE_URL=<chuỗi-kết-nối-Neon>
INIT_ADMIN_EMAIL=<email-quản-trị>
INIT_ADMIN_NAME="Quản trị IT"
INIT_ADMIN_HR=<mã-nhân-sự>
INIT_ADMIN_PASSWORD=<mật-khẩu-riêng-tối-thiểu-12-ký-tự>
```

```sh
npm ci
npm run cloud:init
```

Lệnh áp dụng schema và chỉ tạo tài khoản IT khi bảng người dùng còn trống. Xóa `INIT_ADMIN_PASSWORD` khỏi file cục bộ sau khi khởi tạo. Các biến `INIT_ADMIN_*` chỉ dùng cho lệnh khởi tạo. Giữ `.env` và thông tin đăng nhập ngoài Git.

### 3. Deploy và kiểm tra

Deploy trên Vercel và mở `/api/health`. Phản hồi cần có `ok: true`, `authMode: "managed"` và `cloud: true`. Đăng nhập bằng tài khoản IT đã tạo, rồi vào **Người dùng & phân quyền** để tạo tài khoản, cấp vai trò, khóa hoặc đặt lại mật khẩu. Người dùng tự đổi mật khẩu từ thanh bên. Đổi hoặc đặt lại mật khẩu sẽ thu hồi các phiên cũ.

Bản Vercel dùng `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` và `CRON_SECRET`. Nếu dự án từng import theo hướng chuyển tiếp API, có thể xóa `PRODUCT_API_ORIGIN` khỏi cài đặt Vercel.

## Kiểm thử backend

```sh
cd backend
npm test
```

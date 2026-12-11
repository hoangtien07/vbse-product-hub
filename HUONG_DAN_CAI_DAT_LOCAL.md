# Cài và chạy Product Hub trên máy cá nhân

Giao diện (`site/`) và máy chủ (`backend/`) đã nối với nhau: giao diện đọc và ghi dữ liệu qua API, dữ liệu nằm trong một tệp SQLite. Chạy một lệnh là có cả hai, không cần cài thư viện nào.

## 1. Cần gì

Chỉ cần **Node.js 22.5 trở lên**. Tải bản LTS mới nhất tại https://nodejs.org và cài như phần mềm thông thường. Kiểm tra bằng lệnh `node -v`.

## 2. Chạy thử với dữ liệu minh họa (khuyên dùng lần đầu)

- **Windows:** bấm đúp `CHAY_DEMO.bat`.
- **macOS:** bấm đúp `CHAY_DEMO.command`. Nếu máy báo không mở được, bấm chuột phải, chọn Open, hoặc chạy `chmod +x CHAY_DEMO.command` trong Terminal.
- **Dòng lệnh:** `cd backend` rồi `npm run demo`.

Trình duyệt tự mở `http://localhost:3000`. Ở màn hình đăng nhập, bấm tên một tài khoản trong khung **Đăng nhập nhanh (demo)** rồi bấm Đăng nhập (mật khẩu `Demo@123`).

Chế độ demo nạp sẵn 13 người dùng, 16 sản phẩm, chính sách và hồ sơ đang chờ duyệt. Đồng hồ cố định ở 10/11/2026 17:30 để khớp ví dụ trong URD. Nút **+1 ngày** ở góc dưới trái tua đồng hồ để thử các luồng hết hạn giữ chỗ, quá hạn cập nhật nguồn hàng.

Dữ liệu demo lưu ở `backend/data/demo.db`. Muốn làm lại từ đầu: tắt chương trình, xóa thư mục `backend/data`, chạy lại.

Gợi ý thử một vòng nghiệp vụ, mỗi bước đổi tài khoản bằng ô chọn ở góc dưới trái:

1. **Nguyễn Văn A** (nhập liệu): Sản phẩm của phòng → Thêm sản phẩm mới → điền, tải tài liệu, Gửi kiểm tra.
2. **Trần Thị B** (trưởng phòng): Phê duyệt → mở hồ sơ → Kiểm tra đạt.
3. **Vũ Minh K** (người duyệt cuối): Phê duyệt → Duyệt. Sản phẩm xuất hiện ở Danh mục.
4. **Phạm Thị D** (nguồn hàng): Sổ nguồn hàng → tạo phiếu giữ chỗ, ghi phát sinh.
5. **Hoàng E** (môi giới): Tính hoa hồng dự kiến → Lưu kết quả.

## 3. Chạy với dữ liệu thật trên máy

- **Windows:** `CHAY_THUC_TE.bat`. **macOS:** `CHAY_THUC_TE.command`. **Dòng lệnh:** `npm run local`.

Chế độ này dùng đồng hồ thật và CSDL trống ở `backend/data/producthub.db`. Chưa có ai nên cần tạo tài khoản đầu tiên (người quản trị IT). Mở Terminal hoặc Command Prompt tại thư mục `backend` và chạy:

```
node scripts/add-user.js --email ban@congty.vn --name "Tên của bạn" --dept IT --role it --perm auditlog
```

Rồi đăng nhập bằng email đó, mật khẩu `Demo@123`. Tài khoản IT vào được màn **Người dùng & phân quyền** để cấp vai trò và quyền cho người khác. Thêm cán bộ nghiệp vụ bằng cùng lệnh, ví dụ:

```
node scripts/add-user.js --email a@congty.vn --name "Nguyễn A" --hr NS0101 --dept KDV --role entry --scope KDV --perm commission,import
node scripts/add-user.js --email b@congty.vn --name "Trần B" --hr NS0102 --dept KDV --role checker --scope KDV,TVTCDN --perm commission
node scripts/add-user.js --email k@congty.vn --name "Vũ K" --hr NS0103 --dept KDV --role approver --perm commission,pause,stockDetail
```

- Vai trò: `lookup`, `entry`, `checker`, `approver`, `stock`, `lead`, `it`.
- Quyền nhạy cảm: `commission`, `stockDetail`, `restricted`, `export`, `proprietary`, `reserve`, `transfer`, `import`, `policyAuthor`, `pause`, `report`, `auditlog`.
- Phòng: `KDV`, `TVTCDN`, `MG`, `DT`, `TD`.
- Người lập, người kiểm tra và người duyệt phải là ba người khác nhau. Hệ thống không cho một người tự duyệt hồ sơ của mình.

**Lưu ý:** ở chế độ này vẫn là đăng nhập giả lập (email + `Demo@123`), nghĩa là ai biết email của người dùng đều vào được. Chỉ dùng trên máy cá nhân hoặc mạng nội bộ đã kiểm soát. Muốn đăng nhập SSO thật, xem mục 5.

## 4. Sao lưu và các việc thường gặp

- **Sao lưu:** tắt chương trình rồi chép cả thư mục `backend/data` (gồm CSDL và tệp tài liệu đã tải lên).
- **Đổi cổng:** đặt biến `PORT` trước khi chạy, ví dụ Windows `set PORT=3001`, macOS `PORT=3001 ./CHAY_DEMO.command`.
- **Báo "Cần Node.js 22.5":** cài lại Node.js bản LTS mới nhất.
- **Báo cổng đang được dùng:** đóng cửa sổ chương trình đang chạy trước đó, hoặc đổi cổng.
- **Trang trắng hoặc dữ liệu cũ:** bấm Ctrl+F5.
- **Chạy bộ kiểm thử máy chủ:** `cd backend`, rồi `npm test` (20 kiểm thử).

## 5. Muốn dùng SSO thật (Keycloak, Entra ID…)

Sao chép `backend/.env.example` thành `backend/.env`, đặt `AUTH_MODE=oidc` và điền `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI` (kết thúc bằng `/api/auth/callback`), rồi chạy `npm run local`. Khi đó giao diện ẩn khung đăng nhập nhanh và chỉ còn nút Đăng nhập SSO. Người dùng được khớp theo email (hoặc mã nhân sự) với bảng người dùng, nên cần tạo họ trước bằng `add-user.js`. Chi tiết xem `backend/README.md` và `HUONG_DAN_DEPLOY_FULL.md`.

Thử SSO ngay trên máy với IdP giả lập: `npm run mock-idp` ở một cửa sổ, và ở cửa sổ khác chạy máy chủ với `AUTH_MODE=oidc` cùng các biến `OIDC_*` như `.env.example`.

## 6. Giới hạn hiện tại

- Chưa có màn hình tạo người dùng mới. Dùng `scripts/add-user.js` như trên (cấp thêm vai trò và quyền thì làm được ở giao diện).
- Nhập Excel hỗ trợ hai mẫu: sản phẩm và lô nguồn hàng.
- Chưa gửi email thông báo; thông báo hiển thị trong ứng dụng.
- CSDL là SQLite qua `node:sqlite` (Node vẫn đánh dấu thử nghiệm). Phục vụ vài chục người dùng đồng thời là đủ; quy mô lớn hơn cần chuyển sang PostgreSQL (đã có sẵn lược đồ ở `backend/db/schema.postgres.sql`, chưa được kiểm thử).
- Mở thẳng `site/index.html` bằng file (không qua máy chủ) vẫn chạy được ở chế độ minh họa với dữ liệu tạm trong trình duyệt, không lưu lại.

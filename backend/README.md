# VBSE Product Hub — Backend (API, SSO, CSDL)

Backend cho giao diện Product Hub V3.0: API REST, đăng nhập SSO (OpenID Connect), lưu CSDL, phân quyền theo vai trò + phạm vi phòng, quy trình phê duyệt, sổ nguồn hàng/giữ chỗ, chính sách và tính hoa hồng, nhập Excel, nhật ký bất biến.

- **Node.js ≥ 22.5**, **không phụ thuộc thư viện ngoài** (dùng `node:http`, `node:sqlite`, `node:crypto`). Không cần `npm install`.
- CSDL chạy thử: **SQLite**. Lược đồ PostgreSQL tương đương: `db/schema.postgres.sql` (xem mục *Giới hạn*).
- 18 bài kiểm thử tự động (`npm test`) đều đạt.

## Chạy nhanh (dev)

```bash
cd backend
cp .env.example .env            # AUTH_MODE=dev: đăng nhập giả lập, KHÔNG dùng trên môi trường thật
npm run seed                    # nạp dữ liệu minh họa (12 người dùng, 16 sản phẩm, chính sách, hồ sơ...)
set -a; . ./.env; set +a        # nạp biến môi trường
npm start                       # http://localhost:3000  (phục vụ luôn giao diện ở ../site)
npm test
```

Đăng nhập thử: `curl -c cj -H 'content-type: application/json' -H 'x-requested-with: XMLHttpRequest' -d '{"userId":"u2"}' localhost:3000/api/auth/dev-login`, sau đó `curl -b cj localhost:3000/api/dossiers`.
Tài khoản demo: u1 nhập liệu · u9 chính sách · u2 trưởng phòng · u3 người duyệt · u4 nguồn hàng · u5/u6 môi giới · u7 kiểm soát · u8 IT.

## SSO (OpenID Connect, Authorization Code + PKCE)

Đặt `AUTH_MODE=oidc` và cấu hình:

| Biến | Ý nghĩa |
|---|---|
| `OIDC_ISSUER` | URL issuer của IdP (có `/.well-known/openid-configuration`) |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Đăng ký ứng dụng (confidential client) tại IdP |
| `OIDC_REDIRECT_URI` | `https://<tên-miền>/api/auth/callback` — phải khai báo y hệt ở IdP |
| `OIDC_USER_CLAIM` | `email` (mặc định) hoặc `employee_id` để khớp với `users.email` / `users.hr_code` |

- **Keycloak:** issuer `https://<host>/realms/<realm>`; tạo client *confidential*, bật *Standard flow*, thêm Valid redirect URI.
- **Microsoft Entra ID (Azure AD):** issuer `https://login.microsoftonline.com/<tenant-id>/v2.0`; đăng ký App, thêm Redirect URI loại Web, tạo client secret; claim `email` cần được cấp (hoặc dùng `preferred_username` bằng cách đổi `OIDC_USER_CLAIM`).
- Máy chủ kiểm tra: chữ ký **RS256** theo JWKS, `iss`, `aud`, `exp`, `nonce`; `state` dùng một lần, hết hạn sau 10 phút; PKCE `S256`.
- **SSO chỉ xác thực danh tính.** Quyền nằm trong CSDL (`user_roles`, `user_perms`): người dùng đăng nhập SSO thành công nhưng chưa được IT cấp quyền sẽ bị từ chối (403) và ghi nhật ký.
- Phiên: cookie `HttpOnly; SameSite=Lax` (+`Secure` khi `COOKIE_SECURE=true`), token ngẫu nhiên 256 bit, chỉ lưu **băm** trong CSDL; hết hạn sau 30 phút không hoạt động hoặc 12 giờ tuyệt đối; thu hồi vai trò/khóa tài khoản hủy ngay các phiên.
- Thử SSO cục bộ không cần IdP thật: `npm run mock-idp` (cổng 9000) rồi `AUTH_MODE=oidc` với giá trị mặc định trong `.env.example`.

## Phân quyền

Mọi quyết định quyền nằm **ở máy chủ** (menu ẩn ở giao diện chỉ là tiện ích). Vai trò: `lookup, entry, checker, approver, stock, lead, it` kèm **phạm vi phòng** và thời hạn hiệu lực; quyền nhạy cảm tách riêng: `commission, stockDetail, restricted, export, proprietary, reserve, transfer, import, policyAuthor, pause, report, auditlog`.

Các quy tắc được ép ở backend (có kiểm thử): người lập không tự kiểm tra/duyệt hồ sơ của mình; hồ sơ phải qua kiểm tra rồi mới duyệt; kiểm tra phiên bản hồ sơ (`rev`) trước khi quyết định; xử lý lặp lại không tạo quyết định thứ hai; chỉ IT đổi quyền và không tự đổi quyền của mình; không cấp đồng thời vai trò nhập liệu với kiểm tra/duyệt; tài khoản IT không xem dữ liệu nghiệp vụ; hoa hồng, nguồn hàng chi tiết và tài liệu hạn chế bị che nếu thiếu quyền; vai trò hết hạn bị loại ngay khi đọc và được thu hồi bởi tác vụ định kỳ.

## Toàn vẹn dữ liệu

- **Nguồn hàng**: số lượng lưu số nguyên theo phần nghìn; `CHECK (hạn mức − phân phối − giữ chỗ ≥ 0)` ở mức CSDL; giữ chỗ kiểm tra và trừ khả dụng trong một giao dịch `BEGIN IMMEDIATE` (không chạy đua); `idempotencyKey` duy nhất chống tạo phiếu hai lần; chuyển giữ chỗ → phân phối không trừ khả dụng lần hai; phiếu quá hạn tự giải phóng đúng một lần.
- **Bất biến** (trigger CSDL): `audit_log`, `movements`, `saved_results` không UPDATE/DELETE được.
- **Hoa hồng** tính bằng `BigInt` (không dùng số thực), chọn chính sách theo ngày áp dụng, kết quả đã lưu giữ nguyên ảnh chụp chính sách.
- **Hiệu lực**: bản sửa đã duyệt chờ đến ngày hiệu lực mới thay bản đang công bố (tác vụ `jobs.tick`, mặc định 60 giây/lần; IT gọi tay: `POST /api/admin/run-jobs`).

## Cấu trúc

```
src/server.js      HTTP, CORS, header bảo mật, tệp tĩnh, xử lý lỗi
src/routes.js      bảng định tuyến API
src/auth.js        phiên, OIDC, dev-login
src/rbac.js        nạp người dùng + vai trò + phạm vi + quyền
src/domain/        products, stock, approvals, policies, commission, imports, files, admin(+báo cáo, thông báo), audit
src/jobs.js        tác vụ định kỳ
src/xlsx.js        đọc .xlsx tối thiểu (chặn công thức, chống zip bomb)
src/schema.sql     lược đồ SQLite        db/schema.postgres.sql   lược đồ PostgreSQL
scripts/seed.js    nạp dữ liệu minh họa  mock-idp/idp.js         IdP OIDC giả lập
client/api.js      máy khách fetch cho giao diện
test/              api.test.js, oidc.test.js
```

## API (tiền tố `/api`, JSON; mọi lệnh ghi cần header `X-Requested-With: XMLHttpRequest`)

| Nhóm | Endpoint |
|---|---|
| Hệ thống | `GET /health` · `GET /auth/config` · `GET /auth/login` → IdP · `GET /auth/callback` · `POST /auth/dev-login` (dev) · `POST /auth/logout` · `GET /me` |
| Sản phẩm | `GET /products` (`q,dept,type,status,page`) · `GET /products/:id` · `POST /products` · `PATCH /products/:id` (`If-Match: rev`) · `POST /products/:id/submit|cancel|clone|changes|pause|restore-request` · `PUT /products/:id/featured` · `POST /products/:id/files` · `GET /files/:id` |
| Nguồn hàng | `GET /stock` · `POST /stock/movements` (`distribute|reverse`) · `POST /stock/confirm` · `POST /stock/limit-change` · `POST /reservations` · `POST /reservations/:id/cancel|transfer` |
| Phê duyệt | `GET /dossiers` (`status=mine|returned|own|done`) · `GET /dossiers/:id` · `POST /dossiers/:id/actions` (`check|approve|return|reject` + `rev`, `note`) |
| Chính sách | `GET /policies` · `POST /policies` (`submit:true` để gửi; `baseId` để tạo phiên bản mới) · `POST /policies/:id/versions/:ver/end` · `POST /commission/calculate` · `GET /commission/results` |
| Nhập Excel | `POST /imports/validate` (base64 .xlsx; mẫu `san_pham`, `lo`) · `POST /imports/:id/commit` · `/cancel` · `/undo` · `GET /imports` |
| Giám sát | `GET /reports/overview` · `GET /reports/products.csv` · `GET /reports/:kind` (`dept\|approval\|expiring\|stock\|policy`) · `GET /reports/:kind/export.xlsx` (<=10.000 dòng trả ngay; hơn thì `{queued,jobId}` + `GET /exports`, `GET /exports/:id/download`) · `GET /audit` · `GET /audit.csv` · `GET /catalog/groups`, `GET/PUT /catalog/:kind`, `PUT /catalog/:kind/:code` (FR09) · `GET /users` · `GET /users/:id` · `POST /users/:id/roles` · `DELETE /users/:id/roles/:gid` · `PUT /users/:id/perms/:perm` · `PUT /users/:id/status` |
| Thông báo | `GET /notifications` · `POST /notifications/read-all` · `POST /notifications/:id/open` · `PUT /notifications/prefs/:type` |

Lỗi trả `{ "error": "<thông điệp tiếng Việt theo URD>", ... }` với mã 400 (dữ liệu sai), 401, 403, 404, 409 (xung đột phiên bản/trạng thái).

## Nối với giao diện

Giao diện hiện tại (`site/`) vẫn chạy bằng dữ liệu in-memory. `client/api.js` là lớp gọi API; mỗi màn hình cần thay phần đọc/ghi `PRODUCTS`, `DOSSIERS`… bằng lời gọi API tương ứng. **Phần này chưa được làm trong gói này.**

## Triển khai thật — danh sách kiểm tra

1. `AUTH_MODE=oidc` + 4 biến `OIDC_*` (xem mục SSO) — `node scripts/run.js local` **từ chối khởi động** nếu thiếu, trừ khi tự xác nhận rủi ro bằng `ALLOW_DEV_AUTH=1` (chỉ dùng tạm thời nội bộ, chưa có SSO). `COOKIE_SECURE=true` khi chạy sau reverse proxy HTTPS.
2. TLS: `node scripts/run.js local` **tự bật HTTPS** — nếu chưa đặt `TLS_CERT_FILE`/`TLS_PFX_FILE` thủ công, tự tạo một chứng chỉ tự ký cho `localhost` bằng Windows PKI (`New-SelfSignedCertificate`) vào `data/certs/producthub.pfx`, dùng lại ở các lần chạy sau (không tạo lại). Đây là bảo đảm "không chạy HTTP trần", không thay thế được chứng chỉ do CA thật cấp hoặc TLS do reverse proxy đảm nhiệm — thay bằng `TLS_CERT_FILE`/`TLS_KEY_FILE` (PEM) khi IT có chứng chỉ thật.
3. CSDL/lưu trữ: dùng `DB_FILE`/`STORAGE_DIR` độc lập (mặc định `data/producthub.db`, `data/files/`) trên ổ đĩa được sao lưu — đây là **lựa chọn có chủ đích**, không kết nối/tích hợp với hệ thống CSDL hay lưu trữ doanh nghiệp nào khác (xem *Giới hạn*).
4. Quét mã độc tài liệu: đặt `SCAN_COMMAND` (ví dụ `clamdscan --no-summary`); mặc định chỉ phát hiện chuỗi EICAR/tên chứa “virus”.
5. Không mở `/api/admin/run-jobs` ra ngoài; không bật dev-login (đã bị chặn tự động trừ khi `ALLOW_DEV_AUTH=1`, xem mục 1).
6. Chốt các quyết định mở ở URD mục 13 (ngưỡng quá hạn, thời hạn giữ chỗ…): chỉnh trong `.env`.

### Log vận hành, sao lưu, phục hồi, TLS, kiểm thử tải (đã có trong phiên bản đầu tiên)

- **Log** (`src/log.js`): mỗi request `/api/*` (phương thức, đường dẫn, mã trạng thái, thời gian xử lý) và mọi lỗi được ghi vào `<thư mục CSDL>/logs/app-YYYY-MM-DD.log` (một tệp/ngày, không tự xóa — IT tự đặt chính sách lưu trữ/luân chuyển). Không ghi mật khẩu, token hay cookie. Khác với `audit_log` (nhật ký nghiệp vụ bất biến, phục vụ truy vết nội dung); log này phục vụ theo dõi vận hành (lỗi, tốc độ phản hồi).
- **Sao lưu CSDL** (`src/backup.js`): mỗi khi tác vụ định kỳ chạy (`jobs.tick()`, mặc định 60 giây/lần, hoặc gọi tay `POST /api/admin/run-jobs`), nếu ngày hiện tại theo đồng hồ hệ thống chưa có bản sao lưu thì tạo một bản bằng `VACUUM INTO` (ảnh chụp nhất quán, không cần dừng máy chủ) vào `<thư mục CSDL>/backups/<tên-CSDL>-YYYY-MM-DD.db`. Giữ tối đa `BACKUP_KEEP_DAYS` bản gần nhất (mặc định 30, các bản cũ hơn tự xóa và được ghi log).
- **Phục hồi** (`scripts/restore.js`): `node scripts/restore.js data/backups/<tên-bản-sao-lưu>.db --yes` (dừng máy chủ trước). Tự suy ra đúng tệp CSDL cần ghi đè từ tên bản sao lưu, tự sao lưu bản hiện tại trước khi ghi đè (hoàn tác được), xóa `-wal`/`-shm` cũ. Đã kiểm thử thật: tạo dữ liệu mới → sao lưu → phục hồi về bản trước đó → xác nhận dữ liệu mới biến mất.
- **TLS/HTTPS** (`src/server.js` + `scripts/run.js`): nếu đặt `TLS_CERT_FILE`+`TLS_KEY_FILE` (PEM) hoặc `TLS_PFX_FILE`+`TLS_PFX_PASSPHRASE` (PFX), máy chủ tự phục vụ HTTPS trực tiếp thay vì HTTP; để trống nếu đã có reverse proxy làm TLS phía trước (khuyến nghị triển khai thật). **`node scripts/run.js local` tự bật HTTPS theo mặc định**: nếu chưa đặt TLS_* thủ công, tự tạo (một lần, dùng lại các lần sau) một chứng chỉ tự ký cho `localhost` bằng `New-SelfSignedCertificate`/`Export-PfxCertificate` (Windows PKI có sẵn, không cần OpenSSL), lưu tại `data/certs/producthub.pfx`. Đã kiểm thử thật: tự sinh, khởi động lại dùng lại đúng chứng chỉ cũ (không sinh lại), gọi TLS trực tiếp xác nhận bắt tay thành công, đúng CN `localhost`, hiệu lực 5 năm. **Chứng chỉ do CA thật cấp, hoặc tích hợp hệ thống PKI nội bộ của VBSE, nằm ngoài phạm vi phiên bản đầu tiên** — trình duyệt sẽ luôn cảnh báo "không an toàn" với chứng chỉ tự ký; IT tự thay bằng `TLS_CERT_FILE`/`TLS_KEY_FILE` khi có chứng chỉ thật, hoặc đặt sau reverse proxy TLS.
- **Quét mã độc thật**: đặt `SCAN_COMMAND` (ví dụ `clamdscan --no-summary`). Cơ chế gọi tiến trình ngoài và đọc mã thoát đã viết sẵn và kiểm thử (bằng trình giả lập `scripts/stub-scan-infected.js` luôn báo nhiễm); **cần IT cài đặt ClamAV hoặc engine thật** — nằm ngoài phạm vi phiên bản đầu tiên.
- **Kiểm thử tải nội bộ** (`scripts/loadtest.js`): `node scripts/loadtest.js [url] [số người đồng thời] [số lượt/người]`. Kết quả đo được (máy phát triển, SQLite WAL, 1 tiến trình): 30 người dùng đồng thời × 5 lượt `GET /api/bootstrap` → 150/150 thành công, p95 ≈ 140ms, ~170 yêu cầu/giây; 60 đồng thời × 8 lượt → 480/480 thành công nhưng p95 tăng lên ~1,1s (hàng đợi do một tiến trình/một luồng). Phù hợp quy mô mục tiêu "vài chục người dùng đồng thời"; **kiểm thử tải với lưu lượng và hạ tầng thật (mạng, nhiều người dùng thật, dữ liệu quy mô thật) nằm ngoài phạm vi phiên bản đầu tiên.**

## Giới hạn (nói thẳng)

- **CSDL/lưu trữ độc lập (quyết định có chủ đích, không phải thiếu sót)**: bản "local" dùng CSDL và thư mục lưu trữ **riêng, độc lập** của chính Product Hub (`data/producthub.db`, `data/files/`) — **không** kết nối, đồng bộ hay tích hợp với bất kỳ hệ thống CSDL/lưu trữ doanh nghiệp nào khác của VBSE. Lược đồ PostgreSQL (`db/schema.postgres.sql`) chỉ để tham khảo cho tương lai nếu cần — **không cần thiết** cho phạm vi hiện tại vì đã chốt dùng CSDL độc lập; lớp truy cập dữ liệu hiện vẫn dùng `node:sqlite` (gắn nhãn *experimental* ở Node 22), đủ cho một tiến trình/quy mô nội bộ nhỏ.
- **Phạm vi phiên bản đầu tiên (quyết định có chủ đích, chưa làm)**: tích hợp trình quét mã độc thật (ClamAV), kiểm thử tải ở hạ tầng/mạng sản xuất thật, chứng chỉ TLS do CA thật cấp (bản tự ký đã tự động hoá — xem mục TLS/HTTPS) — những phần này cần hạ tầng ngoài tầm bản đầu tiên; xem mục log/sao lưu/TLS ở trên cho phần đã làm thay thế.
- **Khởi động an toàn**: `node scripts/run.js local` tự chặn (exit 1) nếu `AUTH_MODE` khác `oidc` và không có `ALLOW_DEV_AUTH=1` — tránh vô tình triển khai thật với mật khẩu dùng chung.
- **SSO** đã kiểm thử đầu-cuối (PKCE, state/nonce một lần, chữ ký RS256 theo JWKS, ánh xạ quyền) với IdP giả lập (`npm run mock-idp`); **chưa thử với Keycloak/Entra ID thật** của VBSE — cần thông tin tenant thật (issuer, client id/secret) để cấu hình và kiểm, việc này đòi hỏi phối hợp với IT VBSE, nằm ngoài khả năng kiểm thử ở môi trường này.
- Nhập Excel hỗ trợ mẫu *sản phẩm* và *lô*; mẫu *chính sách* chưa hỗ trợ (tạo qua `POST /policies`).
- Gửi email thông báo, giới hạn tốc độ (rate limit) theo IP và phân trang nâng cao chưa có. Khóa tài khoản do nhập sai mật khẩu **đã có** (5 lần sai trong 15 phút, khóa tạm 15 phút — `POST /api/auth/login`, chỉnh qua `LOGIN_MAX_FAILS`/`LOGIN_WINDOW_MINUTES`/`LOGIN_LOCK_MINUTES`).
- Chưa có kiểm thử tải; SQLite phù hợp quy mô nội bộ nhỏ, một tiến trình.

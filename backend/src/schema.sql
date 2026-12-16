PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, hr_code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  dept TEXT NOT NULL, title TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked')),
  login_fail_count INTEGER NOT NULL DEFAULT 0, login_fail_at TEXT, locked_until TEXT,   -- SCR01-BR02: khóa tạm sau nhiều lần sai mật khẩu
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('lookup','entry','checker','approver','stock','lead','it')),
  scope TEXT NOT NULL DEFAULT '[]',            -- JSON: danh sách mã phòng
  valid_from TEXT NOT NULL, valid_to TEXT,     -- hết hạn: thu hồi lúc 00:00 ngày kế tiếp
  basis TEXT NOT NULL, revoked_at TEXT, revoked_reason TEXT
);
CREATE INDEX IF NOT EXISTS ix_roles_user ON user_roles(user_id);
CREATE TABLE IF NOT EXISTS user_perms (
  user_id TEXT NOT NULL REFERENCES users(id), perm TEXT NOT NULL, PRIMARY KEY (user_id, perm)
);
CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), method TEXT NOT NULL,
  created_at TEXT NOT NULL, last_seen TEXT NOT NULL, expires_at TEXT NOT NULL, ip TEXT
);
CREATE TABLE IF NOT EXISTS oidc_state (
  state TEXT PRIMARY KEY, nonce TEXT NOT NULL, verifier TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sequences (name TEXT PRIMARY KEY, value INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, dept TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('capital','service','book','proprietary')),
  name TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('draft','checking','returned','approved','published','cancelled')),
  version INTEGER NOT NULL DEFAULT 0, open_at TEXT, close_at TEXT, effective_at TEXT,
  dist_override TEXT, pause_reason TEXT, paused_at TEXT,
  nodist INTEGER NOT NULL DEFAULT 0, no_limit INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0,
  created_by TEXT, dossier_id TEXT, rev INTEGER NOT NULL DEFAULT 1, import_batch TEXT,
  data TEXT NOT NULL DEFAULT '{}',      -- JSON: mô tả, điều kiện, rủi ro, ưu đãi, hoa hồng hiển thị, tài liệu...
  pending TEXT,                          -- JSON: thay đổi đã duyệt chờ hiệu lực
  edit_draft TEXT,                       -- JSON: nháp sửa bản công bố, chưa gửi kiểm tra (không ảnh hưởng bản công bố)
  history TEXT NOT NULL DEFAULT '[]',    -- JSON: lịch sử phiên bản
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_products_dept ON products(dept, state);
-- Nguồn hàng dùng khóa ghép sản phẩm và lô. Số lượng lưu theo phần nghìn để kiểm tra số dư với số nguyên.
CREATE TABLE IF NOT EXISTS lots (
  product_id TEXT NOT NULL REFERENCES products(id), lot_id TEXT NOT NULL, unit TEXT NOT NULL,
  limit_m INTEGER NOT NULL CHECK (limit_m >= 0),   -- lưu theo phần nghìn để tránh sai số số thực
  dist_m INTEGER NOT NULL DEFAULT 0 CHECK (dist_m >= 0),
  hold_m INTEGER NOT NULL DEFAULT 0 CHECK (hold_m >= 0),
  updated_at TEXT NOT NULL, PRIMARY KEY (product_id, lot_id),
  CHECK (limit_m - dist_m - hold_m >= 0)           -- khả dụng không bao giờ âm (SCR09-BR01)
);
CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL, lot_id TEXT NOT NULL, qty_m INTEGER NOT NULL CHECK (qty_m > 0), unit TEXT NOT NULL,
  lead_id TEXT NOT NULL, expires_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('holding','transferred','cancelled','expired')),
  ref TEXT, created_by TEXT NOT NULL, idem_key TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL,
  FOREIGN KEY (product_id, lot_id) REFERENCES lots(product_id, lot_id)
);
CREATE INDEX IF NOT EXISTS ix_res_status ON reservations(status, expires_at);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, product_id TEXT NOT NULL, lot_id TEXT NOT NULL,
  type TEXT NOT NULL, qty_m INTEGER NOT NULL, basis TEXT NOT NULL, by_user TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS movements_no_update BEFORE UPDATE ON movements BEGIN SELECT RAISE(ABORT,'movements là bất biến'); END;
CREATE TRIGGER IF NOT EXISTS movements_no_delete BEFORE DELETE ON movements BEGIN SELECT RAISE(ABORT,'movements là bất biến'); END;

CREATE TABLE IF NOT EXISTS policies (
  id TEXT NOT NULL, ver INTEGER NOT NULL, state TEXT NOT NULL CHECK (state IN ('draft','checking','approving','returned','rejected','approved','published','expired')),
  from_at TEXT NOT NULL, to_at TEXT, dossier_id TEXT, approver TEXT, created_by TEXT,
  data TEXT NOT NULL,                     -- JSON: audience, basis, kind, rate/tiers/termRates, decision, cond...
  PRIMARY KEY (id, ver)
);
CREATE TABLE IF NOT EXISTS policy_products (
  policy_id TEXT NOT NULL, ver INTEGER NOT NULL, product_id TEXT NOT NULL, PRIMARY KEY (policy_id, ver, product_id)
);
CREATE TABLE IF NOT EXISTS saved_results (       -- kết quả tính đã lưu: bất biến (SCR06-BR07)
  id TEXT PRIMARY KEY, at TEXT NOT NULL, user_id TEXT NOT NULL, product_id TEXT NOT NULL,
  input TEXT NOT NULL, policy_snapshot TEXT NOT NULL, amount INTEGER NOT NULL, result TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS saved_no_update BEFORE UPDATE ON saved_results BEGIN SELECT RAISE(ABORT,'kết quả đã lưu là bất biến'); END;

-- Hồ sơ ghi riêng bước duyệt, phiên bản của lần xử lý và nội dung đề xuất. Dữ liệu này hỗ trợ gửi lại và
-- phát hiện quyết định trên phiên bản cũ.
CREATE TABLE IF NOT EXISTS dossiers (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, obj_type TEXT NOT NULL, obj_id TEXT NOT NULL, obj_ver INTEGER,
  title TEXT NOT NULL, dept TEXT NOT NULL, by_user TEXT NOT NULL, created_at TEXT NOT NULL,
  step TEXT NOT NULL CHECK (step IN ('checking','approving','returned','rejected','done')),
  effective_at TEXT, rev INTEGER NOT NULL DEFAULT 1, decided_at TEXT,
  diff TEXT NOT NULL DEFAULT '[]', payload TEXT NOT NULL DEFAULT '{}', history TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS ix_dossiers_step ON dossiers(step, dept);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT, action TEXT NOT NULL, object TEXT NOT NULL,
  before TEXT, after TEXT, basis TEXT
);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'nhật ký là bất biến'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'nhật ký là bất biến'); END;

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, urgent INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL, body TEXT,
  route TEXT, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notification_recipients (
  notif_id TEXT NOT NULL REFERENCES notifications(id), user_id TEXT NOT NULL, read_at TEXT, PRIMARY KEY (notif_id, user_id)
);
CREATE TABLE IF NOT EXISTS notif_prefs (user_id TEXT NOT NULL, type TEXT NOT NULL, enabled INTEGER NOT NULL, PRIMARY KEY (user_id, type));

CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY, template TEXT NOT NULL, filename TEXT NOT NULL, sha256 TEXT NOT NULL, user_id TEXT NOT NULL,
  at TEXT NOT NULL, total INTEGER NOT NULL, valid INTEGER NOT NULL, errors TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('validated','committed','cancelled','undone')), rule TEXT, rows TEXT,
  created INTEGER NOT NULL DEFAULT 0, undone_by TEXT, UNIQUE (template, sha256, user_id)
);
CREATE TABLE IF NOT EXISTS catalog_groups (     -- danh mục "nhóm hiển thị" (SCR13-AC04): ngừng sử dụng, không xóa cứng
  code TEXT PRIMARY KEY, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS catalog_items (      -- danh mục cấu hình khác theo FR09: loại sản phẩm, đơn vị tính — cùng quy tắc ngừng sử dụng
  kind TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (kind, code)
);
CREATE TABLE IF NOT EXISTS export_jobs (        -- xuất báo cáo lớn (SCR12-AC04): chạy trên worker_threads riêng, không chặn request
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('running','done','error')),
  rows INTEGER NOT NULL, file TEXT, error TEXT, created_at TEXT NOT NULL, done_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_export_jobs_user ON export_jobs(user_id, created_at);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, product_id TEXT, name TEXT NOT NULL, security TEXT NOT NULL, size INTEGER NOT NULL,
  sha256 TEXT NOT NULL, scan TEXT NOT NULL CHECK (scan IN ('pending','ok','infected')), version TEXT, uploaded_by TEXT, at TEXT NOT NULL
);

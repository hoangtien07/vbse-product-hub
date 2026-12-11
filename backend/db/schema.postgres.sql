-- Product Hub: lược đồ PostgreSQL 14+ tương đương src/schema.sql (SQLite).
-- LƯU Ý: lớp truy cập dữ liệu trong src/ đang dùng node:sqlite. Lược đồ này dùng để IT dựng CSDL thật;
-- cần port lớp src/db.js (và các câu lệnh dùng cú pháp SQLite như INSERT OR IGNORE, json_set) sang driver 'pg' trước khi chạy production.
-- Chưa được kiểm thử trên PostgreSQL thật trong gói này.

CREATE TABLE users (
  id text PRIMARY KEY, hr_code text UNIQUE NOT NULL, name text NOT NULL, email text UNIQUE NOT NULL,
  dept text NOT NULL, title text, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE user_roles (
  id bigserial PRIMARY KEY, user_id text NOT NULL REFERENCES users(id),
  role text NOT NULL CHECK (role IN ('lookup','entry','checker','approver','stock','lead','it')),
  scope jsonb NOT NULL DEFAULT '[]', valid_from timestamptz NOT NULL, valid_to timestamptz,
  basis text NOT NULL, revoked_at timestamptz, revoked_reason text
);
CREATE INDEX ix_roles_user ON user_roles(user_id);
CREATE TABLE user_perms (user_id text NOT NULL REFERENCES users(id), perm text NOT NULL, PRIMARY KEY (user_id, perm));
CREATE TABLE sessions (
  id_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), method text NOT NULL,
  created_at timestamptz NOT NULL, last_seen timestamptz NOT NULL, expires_at timestamptz NOT NULL, ip inet
);
CREATE TABLE oidc_state (state text PRIMARY KEY, nonce text NOT NULL, verifier text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE sequences (name text PRIMARY KEY, value bigint NOT NULL);

CREATE TABLE products (
  id text PRIMARY KEY, dept text NOT NULL, type text NOT NULL CHECK (type IN ('capital','service','book','proprietary')),
  name text NOT NULL, state text NOT NULL CHECK (state IN ('draft','checking','returned','approved','published','cancelled')),
  version int NOT NULL DEFAULT 0, open_at timestamptz, close_at timestamptz, effective_at timestamptz,
  dist_override text, pause_reason text, paused_at timestamptz,
  nodist boolean NOT NULL DEFAULT false, no_limit boolean NOT NULL DEFAULT false, featured boolean NOT NULL DEFAULT false,
  created_by text REFERENCES users(id), dossier_id text, rev int NOT NULL DEFAULT 1, import_batch text,
  data jsonb NOT NULL DEFAULT '{}', pending jsonb, history jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_products_dept ON products(dept, state);
CREATE TABLE lots (
  product_id text NOT NULL REFERENCES products(id), lot_id text NOT NULL, unit text NOT NULL,
  limit_m bigint NOT NULL CHECK (limit_m >= 0), dist_m bigint NOT NULL DEFAULT 0 CHECK (dist_m >= 0), hold_m bigint NOT NULL DEFAULT 0 CHECK (hold_m >= 0),
  updated_at timestamptz NOT NULL, PRIMARY KEY (product_id, lot_id),
  CONSTRAINT available_non_negative CHECK (limit_m - dist_m - hold_m >= 0)
);
CREATE TABLE reservations (
  id text PRIMARY KEY, product_id text NOT NULL, lot_id text NOT NULL, qty_m bigint NOT NULL CHECK (qty_m > 0), unit text NOT NULL,
  lead_id text NOT NULL REFERENCES users(id), expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('holding','transferred','cancelled','expired')),
  ref text, created_by text NOT NULL REFERENCES users(id), idem_key text UNIQUE NOT NULL, created_at timestamptz NOT NULL,
  FOREIGN KEY (product_id, lot_id) REFERENCES lots(product_id, lot_id)
);
CREATE INDEX ix_res_status ON reservations(status, expires_at);
CREATE TABLE movements (
  id bigserial PRIMARY KEY, at timestamptz NOT NULL, product_id text NOT NULL, lot_id text NOT NULL,
  type text NOT NULL, qty_m bigint NOT NULL, basis text NOT NULL, by_user text NOT NULL
);
CREATE TABLE policies (
  id text NOT NULL, ver int NOT NULL,
  state text NOT NULL CHECK (state IN ('draft','checking','approving','returned','rejected','approved','published','expired')),
  from_at timestamptz NOT NULL, to_at timestamptz, dossier_id text, approver text, created_by text, data jsonb NOT NULL,
  PRIMARY KEY (id, ver)
);
CREATE TABLE policy_products (policy_id text NOT NULL, ver int NOT NULL, product_id text NOT NULL REFERENCES products(id), PRIMARY KEY (policy_id, ver, product_id),
  FOREIGN KEY (policy_id, ver) REFERENCES policies(id, ver));
CREATE TABLE saved_results (
  id text PRIMARY KEY, at timestamptz NOT NULL, user_id text NOT NULL, product_id text NOT NULL,
  input jsonb NOT NULL, policy_snapshot jsonb NOT NULL, amount bigint NOT NULL, result jsonb NOT NULL
);
CREATE TABLE dossiers (
  id text PRIMARY KEY, type text NOT NULL, obj_type text NOT NULL, obj_id text NOT NULL, obj_ver int,
  title text NOT NULL, dept text NOT NULL, by_user text NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL,
  step text NOT NULL CHECK (step IN ('checking','approving','returned','rejected','done')),
  effective_at timestamptz, rev int NOT NULL DEFAULT 1, decided_at timestamptz,
  diff jsonb NOT NULL DEFAULT '[]', payload jsonb NOT NULL DEFAULT '{}', history jsonb NOT NULL DEFAULT '[]'
);
CREATE INDEX ix_dossiers_step ON dossiers(step, dept);
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY, at timestamptz NOT NULL, user_id text, action text NOT NULL, object text NOT NULL,
  before text, after text, basis text
);
CREATE TABLE notifications (id text PRIMARY KEY, type text NOT NULL, urgent boolean NOT NULL DEFAULT false, title text NOT NULL, body text, route jsonb, at timestamptz NOT NULL);
CREATE TABLE notification_recipients (notif_id text NOT NULL REFERENCES notifications(id), user_id text NOT NULL, read_at timestamptz, PRIMARY KEY (notif_id, user_id));
CREATE TABLE notif_prefs (user_id text NOT NULL, type text NOT NULL, enabled boolean NOT NULL, PRIMARY KEY (user_id, type));
CREATE TABLE import_batches (
  id text PRIMARY KEY, template text NOT NULL, filename text NOT NULL, sha256 text NOT NULL, user_id text NOT NULL,
  at timestamptz NOT NULL, total int NOT NULL, valid int NOT NULL, errors jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL CHECK (status IN ('validated','committed','cancelled','undone')), rule text, rows jsonb,
  created int NOT NULL DEFAULT 0, undone_by text, UNIQUE (template, sha256, user_id)
);
CREATE TABLE files (
  id text PRIMARY KEY, product_id text, name text NOT NULL, security text NOT NULL, size bigint NOT NULL, sha256 text NOT NULL,
  scan text NOT NULL CHECK (scan IN ('pending','ok','infected')), version text, uploaded_by text, at timestamptz NOT NULL
);

-- Bất biến: nhật ký, phát sinh nguồn hàng, kết quả tính đã lưu
CREATE FUNCTION forbid_change() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION '% là bất biến', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_immutable    BEFORE UPDATE OR DELETE ON audit_log     FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER movements_immutable BEFORE UPDATE OR DELETE ON movements    FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER saved_immutable    BEFORE UPDATE ON saved_results           FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Gợi ý vận hành: tạo role ứng dụng chỉ có INSERT/SELECT trên audit_log, movements; không cấp UPDATE/DELETE.

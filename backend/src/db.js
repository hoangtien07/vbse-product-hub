'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const cfg = require('./config');

let db;
function open(file = cfg.dbFile) {
  if (db) return db;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  migrate(db);
  return db;
}
// Cột/bảng thêm sau khi CSDL đã tồn tại: CREATE TABLE IF NOT EXISTS không áp dụng cho cột mới trên bảng cũ.
function migrate(d) {
  const cols = d.prepare("PRAGMA table_info('products')").all().map(c => c.name);
  if (!cols.includes('edit_draft')) d.exec('ALTER TABLE products ADD COLUMN edit_draft TEXT');
  const userCols = d.prepare("PRAGMA table_info('users')").all().map(c => c.name);
  if (!userCols.includes('login_fail_count')) d.exec('ALTER TABLE users ADD COLUMN login_fail_count INTEGER NOT NULL DEFAULT 0');
  if (!userCols.includes('login_fail_at')) d.exec('ALTER TABLE users ADD COLUMN login_fail_at TEXT');
  if (!userCols.includes('locked_until')) d.exec('ALTER TABLE users ADD COLUMN locked_until TEXT');
  // INSERT OR IGNORE (không phải "chỉ khi bảng rỗng"): để khi thêm danh mục mới ở bản sau, CSDL đã có từ trước
  // vẫn tự bổ sung đúng hàng còn thiếu mà không đụng tới active/trạng thái IT đã đặt cho hàng đã có.
  const groups = [['KDV', 'Kinh doanh vốn'], ['TVTCDN', 'Tư vấn tài chính doanh nghiệp'], ['MG', 'Môi giới'], ['DT', 'Đào tạo & tư vấn đầu tư'], ['TD', 'Tự doanh']];
  const insG = d.prepare('INSERT OR IGNORE INTO catalog_groups(code,name,active) VALUES(?,?,1)');
  for (const [code, name] of groups) insG.run(code, name);
  const items = [
    ['type', 'capital', 'Sản phẩm vốn'], ['type', 'service', 'Dịch vụ'], ['type', 'book', 'Sách, khóa học'], ['type', 'proprietary', 'Danh mục nội bộ'],
    ['unit', 'tỷ đồng', 'Tỷ đồng'], ['unit', 'triệu đồng', 'Triệu đồng'], ['unit', 'đồng', 'Đồng'], ['unit', 'cuốn', 'Cuốn'], ['unit', 'suất', 'Suất'],
    ['dept', 'KDV', 'Kinh doanh vốn'], ['dept', 'TVTCDN', 'Tư vấn tài chính doanh nghiệp'], ['dept', 'MG', 'Môi giới'], ['dept', 'DT', 'Đào tạo & tư vấn đầu tư'], ['dept', 'TD', 'Tự doanh'],
    ['channel', 'Môi giới', 'Môi giới'], ['channel', 'Doanh nghiệp', 'Doanh nghiệp'], ['channel', 'Nội bộ', 'Nội bộ'],
  ];
  const insI = d.prepare('INSERT OR IGNORE INTO catalog_items(kind,code,name,active) VALUES(?,?,?,1)');
  for (const [kind, code, name] of items) insI.run(kind, code, name);
}
function close() { if (db) { db.close(); db = null; } }
const get = (sql, ...p) => open().prepare(sql).get(...p);
const all = (sql, ...p) => open().prepare(sql).all(...p);
const run = (sql, ...p) => open().prepare(sql).run(...p);
const exec = sql => open().exec(sql);   // câu lệnh không nhận tham số (VACUUM INTO...): dùng cho sao lưu
// Giao dịch ghi: BEGIN IMMEDIATE để các thao tác nguồn hàng/giữ chỗ tuần tự, không bị chạy đua.
function tx(fn) {
  const d = open();
  if (d.isTransaction) return fn();           // đã nằm trong giao dịch
  d.exec('BEGIN IMMEDIATE');
  try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { try { d.exec('ROLLBACK'); } catch {} throw e; }
}
function nextSeq(name) {
  return tx(() => {
    const r = get('SELECT value FROM sequences WHERE name=?', name);
    const v = (r ? r.value : 0) + 1;
    run('INSERT INTO sequences(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value', name, v);
    return v;
  });
}
module.exports = { open, close, get, all, run, exec, tx, nextSeq };

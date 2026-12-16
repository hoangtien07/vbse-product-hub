'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const cfg = require('./config');
const { seedCatalog } = require('./catalog-seed');

let db;
// Mở SQLite theo nhu cầu, dựng schema và chạy migration cho máy local. Kết nối được dùng lại đến khi
// close.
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
  if (!userCols.includes('password_hash')) d.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  seedCatalog((sql, ...args) => d.prepare(sql).run(...args));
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
// Hai môi trường dùng chung giao diện get/all/run/tx. Khi có DATABASE_URL, chuyển sang bộ kết nối
// PostgreSQL.
if (process.env.DATABASE_URL) module.exports = require('./postgres');

'use strict';
// Sao lưu CSDL tự động cuối ngày (phiên bản đầu tiên: chưa nối kho lưu trữ doanh nghiệp/TLS — xem backend/README.md).
// Dùng VACUUM INTO: tạo một tệp ảnh chụp nhất quán của CSDL đang chạy mà không cần dừng máy chủ hay khóa ghi.
// Kích hoạt theo NGÀY đã đổi (không theo giờ cố định) để chạy đúng cả khi tua đồng hồ demo bằng số ngày nguyên.
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');
const clock = require('./clock');
const db = require('./db');
const log = require('./log');

const enabled = !cfg.cloud && cfg.dbFile !== ':memory:';
const dir = enabled ? path.join(path.dirname(cfg.dbFile), 'backups') : null;
const base = enabled ? path.basename(cfg.dbFile).replace(/\.db$/, '') : null;
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 30);
if (enabled) fs.mkdirSync(dir, { recursive: true });

function fileFor(date) { return path.join(dir, `${base}-${date}.db`); }
function prune() {
  const files = fs.readdirSync(dir).filter(f => f.startsWith(base + '-') && f.endsWith('.db')).sort();
  for (const f of files.slice(0, Math.max(0, files.length - KEEP_DAYS))) {
    try { fs.unlinkSync(path.join(dir, f)); log.info('[backup] đã xóa bản sao lưu quá hạn lưu trữ:', f); } catch (e) { log.error('[backup] không xóa được', f, e.message); }
  }
}
// Gọi mỗi lần jobs.tick() chạy; chỉ thực sự sao lưu khi ngày hiện tại chưa có bản sao lưu.
function runIfDue() {
  if (!enabled) return null;
  const today = clock.now().toISOString().slice(0, 10);
  const target = fileFor(today);
  if (fs.existsSync(target)) return null;
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    log.info('[backup] đã tạo bản sao lưu CSDL:', target);
    prune();
    return target;
  } catch (e) { log.error('[backup] sao lưu thất bại:', e.message); return null; }
}
module.exports = { runIfDue, fileFor, enabled };

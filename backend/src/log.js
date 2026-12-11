'use strict';
// Log vận hành để theo dõi (khác nhật ký nghiệp vụ bất biến ở audit_log): request, lỗi, khởi động, sao lưu.
// Không ghi mật khẩu, token hay cookie. Một tệp theo ngày trong <thư mục CSDL>/logs, không tự xóa (IT dọn theo chính sách lưu trữ riêng).
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');
const clock = require('./clock');

const enabled = !cfg.cloud && cfg.dbFile !== ':memory:';
const dir = enabled ? path.join(path.dirname(cfg.dbFile), 'logs') : null;
if (enabled) fs.mkdirSync(dir, { recursive: true });

function write(level, parts) {
  if (cfg.cloud) return console.log(level, ...parts);
  if (!enabled) return;
  const now = clock.now();
  const file = path.join(dir, `app-${now.toISOString().slice(0, 10)}.log`);
  const line = `[${clock.iso(now)}] ${level} ${parts.join(' ')}\n`;
  try { fs.appendFileSync(file, line, 'utf8'); } catch { /* đĩa đầy hoặc không ghi được: không làm sập máy chủ vì log */ }
}
module.exports = {
  info: (...parts) => write('INFO', parts),
  warn: (...parts) => write('WARN', parts),
  error: (...parts) => write('ERROR', parts),
};

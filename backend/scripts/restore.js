'use strict';
// Khôi phục CSDL từ một bản sao lưu (xem backend/src/backup.js, backend/data/backups/).
// BẮT BUỘC dừng máy chủ trước khi chạy. Dùng: node scripts/restore.js <đường-dẫn-bản-sao-lưu.db> --yes [--target <đường-dẫn-CSDL-đích>]
//
// Mặc định suy ra đúng tệp CSDL cần ghi đè từ TÊN bản sao lưu (ví dụ "demo-2026-11-10.db" -> "./data/demo.db"),
// KHÔNG dựa vào biến môi trường DB_FILE hiện tại của phiên chạy lệnh này — tránh khôi phục nhầm sang CSDL khác
// (ví dụ chạy lệnh ở một cửa sổ chưa đặt DB_FILE=demo thì lại ghi đè data/producthub.db mặc định).
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const src = process.argv[2];
if (!src || process.argv.includes('--help')) { console.error('Dùng: node scripts/restore.js <đường-dẫn-bản-sao-lưu.db> --yes [--target <đường-dẫn-CSDL-đích>]\nDanh sách bản sao lưu: backend/data/backups/'); process.exit(1); }
if (!fs.existsSync(src)) { console.error('Không tìm thấy tệp:', src); process.exit(1); }

const ti = process.argv.indexOf('--target');
let dbFile = ti >= 0 ? process.argv[ti + 1] : null;
if (!dbFile) {
  const base = path.basename(src).replace(/-\d{4}-\d{2}-\d{2}\.db$/, '');
  if (base === path.basename(src, '.db')) { console.error('Không suy ra được CSDL đích từ tên tệp. Chỉ định rõ bằng --target <đường-dẫn-CSDL>.'); process.exit(1); }
  dbFile = path.join(root, 'data', base + '.db');
}
dbFile = path.resolve(dbFile);

if (!process.argv.includes('--yes')) {
  console.log(`SẮP GHI ĐÈ CSDL: ${dbFile}\nBằng bản sao lưu: ${path.resolve(src)}\n\nMáy chủ PHẢI đang dừng trước khi chạy lệnh này (tắt cửa sổ "CHAY_...", hoặc Ctrl+C).\nChạy lại kèm --yes để xác nhận — lệnh sẽ tự sao lưu bản hiện tại trước khi ghi đè (có thể hoàn tác). Dùng --target để chỉ định CSDL khác.`);
  process.exit(1);
}
const safety = dbFile + '.before-restore-' + new Date().toISOString().replace(/[:.]/g, '-');
if (fs.existsSync(dbFile)) fs.copyFileSync(dbFile, safety);
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
fs.copyFileSync(src, dbFile);
for (const ext of ['-wal', '-shm']) { const p = dbFile + ext; if (fs.existsSync(p)) fs.rmSync(p); }   // tránh WAL cũ ghi đè ngược dữ liệu vừa khôi phục
console.log(`Đã khôi phục ${dbFile}\n  từ: ${path.resolve(src)}` + (fs.existsSync(safety) ? `\n  đã tự sao lưu bản trước khi ghi đè vào: ${safety} (xóa nếu không cần)` : '') + '\nKhởi động lại máy chủ (đúng DB_FILE tương ứng) để áp dụng.');

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('../src/config');
const db = require('../src/db');
const accounts = require('../src/accounts');
const { seedCatalog } = require('../src/catalog-seed');

// Áp dụng schema, bổ sung danh mục chuẩn và tạo người dùng IT trong PostgreSQL. Các lần chạy sau gặp CSDL
// đã có người dùng thì bỏ qua bước tạo IT.
try {
  if (!cfg.cloud || !process.env.DATABASE_URL) throw new Error('Cần đặt DATABASE_URL cho CSDL PostgreSQL của dự án.');
  db.tx(() => {
    db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'vercel.postgres.sql'), 'utf8'));
    seedCatalog(db.run);
    if (!db.get('SELECT id FROM users LIMIT 1')) {
      accounts.bootstrap({
        email: process.env.INIT_ADMIN_EMAIL,
        name: process.env.INIT_ADMIN_NAME,
        hr: process.env.INIT_ADMIN_HR,
        password: process.env.INIT_ADMIN_PASSWORD,
      });
      console.log('Đã tạo tài khoản IT đầu tiên.');
    } else {
      console.log('CSDL đã có người dùng.');
    }
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}

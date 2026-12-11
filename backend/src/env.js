'use strict';
// Đọc tệp .env (nếu có) ở thư mục backend vào process.env; biến đã đặt sẵn từ môi trường luôn được ưu tiên. Không dùng thư viện ngoài.
const fs = require('node:fs');
const path = require('node:path');
const file = process.env.ENV_FILE || path.resolve(__dirname, '..', '.env');
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2]; if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

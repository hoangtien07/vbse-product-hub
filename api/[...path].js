'use strict';
process.env.TZ = 'Asia/Ho_Chi_Minh';

module.exports = async (req, res) => {
  if (!process.env.DATABASE_URL || !process.env.BLOB_READ_WRITE_TOKEN) {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ error: 'Thiếu cấu hình lưu trữ Product Hub.' }));
  }
  await require('../backend/src/server').requestListener(req, res);
};

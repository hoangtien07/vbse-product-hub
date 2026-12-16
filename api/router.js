'use strict';
// Các mốc ngày nghiệp vụ như ngày hiệu lực và ngày làm việc dùng giờ Việt Nam.
process.env.TZ = 'Asia/Ho_Chi_Minh';

module.exports = async (req, res) => {
  if (!process.env.DATABASE_URL || !process.env.BLOB_READ_WRITE_TOKEN) {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ error: 'Thiếu cấu hình lưu trữ Product Hub.' }));
  }
  // Rewrite của Vercel chuyển các URL /api/* vào một Function. Khôi phục đường dẫn gốc, bỏ tham số định
  // tuyến nội bộ và giữ các bộ lọc của người gọi để backend dùng chung bộ định tuyến với bản local.
  const url = new URL(req.url, 'http://localhost');
  const apiPath = url.searchParams.get('__productHubPath');
  if (url.pathname === '/api/router' && apiPath) url.pathname = `/api/${apiPath}`;
  url.searchParams.delete('__productHubPath');
  req.url = url.pathname + url.search;
  await require('../backend/src/server').requestListener(req, res);
};

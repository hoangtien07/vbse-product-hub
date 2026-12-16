'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const cfg = require('./config');
const db = require('./db');
const auth = require('./auth');
const routes = require('./routes');
const jobs = require('./jobs');
const { HttpError } = require('./util');
const log = require('./log');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
// Đọc JSON theo từng phần và giới hạn tổng số byte ngay khi nhận. API trả 400 cho JSON lỗi và chặn yêu cầu
// vượt giới hạn trước khi chạy nghiệp vụ.
function readBody(req, limit = 28 * 1024 * 1024) {
  return new Promise((resolve, reject) => { const chunks = []; let n = 0;
    req.on('data', d => { n += d.length; if (n > limit) { reject(new HttpError(413, 'Nội dung gửi lên quá lớn.')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => { if (!n) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Nội dung JSON không hợp lệ.')); } });
    req.on('error', reject); });
}
function secHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
  if (cfg.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}
function cors(req, res) {
  const o = req.headers.origin; if (!o) return true;
  if (cfg.corsOrigins.includes(o)) { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Access-Control-Allow-Credentials', 'true'); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type,x-requested-with,if-match'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS'); }
  return true;
}
const send = (res, status, obj, headers = {}) => { const b = JSON.stringify(obj); res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(b), 'cache-control': 'no-store', ...headers }); res.end(b); };

// Quyền truy cập được kiểm tra trước khi gọi handler. Các thao tác ghi đã đăng nhập cần header chống CSRF.
// Handler có thể trả JSON, tệp hoặc stream để dùng chung API trên local và Vercel.
async function handleApi(req, res, url) {
  const m = routes.match(req.method, url.pathname);
  if (!m) return send(res, routes.pathExists(url.pathname) ? 405 : 404, { error: 'Không tìm thấy API.' });
  const ctx = { req, res, query: Object.fromEntries(url.searchParams), params: m.params, ip: req.socket.remoteAddress, body: {}, user: null };
  if (!m.r.o.public) { ctx.user = auth.authenticate(req); if (!ctx.user) return send(res, 401, { error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' }); }
  if (req.method !== 'GET' && !m.r.o.public && req.headers['x-requested-with'] !== 'XMLHttpRequest') return send(res, 403, { error: 'Thiếu header X-Requested-With (chống CSRF).' });
  if (req.method !== 'GET') ctx.body = await readBody(req);
  const out = await m.r.h(ctx);
  const raw = out && out.__raw;
  if (!raw) return send(res, 200, out);
  if (raw.stream) {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(raw.filename)}`, 'cache-control': 'no-store' });
    return pipeline(raw.stream, res);
  }
  if (raw.file) { const buf = fs.readFileSync(raw.file); res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(raw.filename)}`, 'cache-control': 'no-store' }); return res.end(buf); }
  if (raw.buffer) { res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(raw.filename)}`, 'cache-control': 'no-store' }); return res.end(raw.buffer); }
  if (raw.csv != null) { res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${raw.filename}"` }); return res.end(raw.csv); }
  if (raw.json) return send(res, raw.status || 200, raw.json, raw.headers);
  res.writeHead(raw.status, raw.headers); res.end();
}
// Bản Node local ánh xạ URL gốc tới index.html và chỉ phục vụ các đường dẫn nằm trong thư mục giao diện.
function serveStatic(req, res, url) {
  if (!cfg.staticDir) { res.writeHead(404); return res.end(); }
  let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(cfg.staticDir, p));
  if (!file.startsWith(cfg.staticDir + path.sep) && file !== cfg.staticDir) { res.writeHead(403); return res.end(); }   // chống path traversal
  fs.stat(file, (e, st) => { if (e || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res); });
}
// Điểm vào HTTP dùng chung. Lỗi nghiệp vụ mang mã trạng thái riêng. Nếu stream đã gửi header rồi bị lỗi,
// đóng kết nối vì lúc đó không thể trả thêm JSON lỗi.
function requestListener(req, res) {
  return (async () => {
    const t0 = Date.now();
    secHeaders(res); const url = new URL(req.url, 'http://x'); cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    res.on('finish', () => { if (url.pathname.startsWith('/api/')) log.info(req.method, url.pathname, res.statusCode, (Date.now() - t0) + 'ms'); });
    try { if (url.pathname.startsWith('/api/')) await handleApi(req, res, url); else serveStatic(req, res, url); }
    catch (e) {
      if (res.headersSent) { res.destroy(e); return; }
      if (e instanceof HttpError) { log.warn(req.method, url.pathname, e.status, e.message); return send(res, e.status, { error: e.message, ...e.extra }); }
      if (/UNIQUE|CHECK constraint|FOREIGN KEY/.test(String(e.message))) { log.error(req.method, url.pathname, '409', e.message); return send(res, 409, { error: 'Dữ liệu xung đột hoặc vi phạm ràng buộc.' }); }
      console.error('[error]', req.method, url.pathname, e); log.error(req.method, url.pathname, '500', e.message, e.stack || ''); send(res, 500, { error: 'Lỗi hệ thống.' });
    }
  })();
}
// HTTPS trực tiếp nếu có cấu hình chứng chỉ (TLS_CERT_FILE+TLS_KEY_FILE dạng PEM, hoặc TLS_PFX_FILE+TLS_PFX_PASSPHRASE);
// nếu không, HTTP thường (dùng khi đã có reverse proxy làm TLS phía trước, theo khuyến nghị triển khai thật).
function tlsOptions() {
  const t = cfg.tls; if (!t) return null;
  if (t.pfxFile) return { pfx: fs.readFileSync(t.pfxFile), passphrase: t.pfxPassphrase };
  if (t.certFile && t.keyFile) return { cert: fs.readFileSync(t.certFile), key: fs.readFileSync(t.keyFile) };
  return null;
}
function create() {
  db.open();
  const opts = tlsOptions();
  const srv = opts ? https.createServer(opts, requestListener) : http.createServer(requestListener);
  srv.isHttps = !!opts;
  return srv;
}
if (require.main === module) {
  const srv = create(); const scheme = srv.isHttps ? 'https' : 'http';
  srv.listen(cfg.port, () => { console.log(`Product Hub API: ${scheme}://localhost:${cfg.port}  (AUTH_MODE=${cfg.authMode}, DB=${cfg.dbFile})`); if (cfg.authMode === 'dev') console.warn('CẢNH BÁO: đang bật đăng nhập giả lập (dev). Không dùng trên môi trường thật.'); log.info('[server] khởi động', scheme, 'DB=' + cfg.dbFile); jobs.start(); });
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { log.info('[server] dừng theo tín hiệu', s); srv.close(); db.close(); process.exit(0); });
}
module.exports = { create, requestListener };

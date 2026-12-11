'use strict';
// Chạy Product Hub trên máy cá nhân bằng một lệnh:  node scripts/run.js demo | local
//  demo  : nạp dữ liệu minh họa, đồng hồ cố định 10/11/2026 (khớp URD), đăng nhập nhanh các tài khoản mẫu.
//  local : dữ liệu thật, đồng hồ thật. CSDL ban đầu trống; tạo người dùng bằng scripts/add-user.js.
const path = require('node:path');
const fs = require('node:fs');
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');

// Bản "local" (dữ liệu thật) luôn bật HTTPS: nếu chưa khai TLS_CERT_FILE/TLS_PFX_FILE thủ công, tự tạo (hoặc dùng lại)
// một chứng chỉ tự ký cho localhost bằng công cụ PKI có sẵn của Windows — KHÔNG thay thế được chứng chỉ do CA thật cấp,
// nhưng đảm bảo lưu lượng luôn được mã hoá thay vì mặc định chạy HTTP thuần khi IT chưa kịp cấu hình.
function ensureLocalTls(root) {
  if (process.env.TLS_CERT_FILE || process.env.TLS_PFX_FILE) return;    // đã cấu hình thủ công (PEM/PFX thật) — không đụng vào
  if (process.platform !== 'win32') {
    console.warn('Chưa tự tạo được chứng chỉ TLS (chỉ hỗ trợ tự động trên Windows). Máy chủ sẽ chạy HTTP thuần — đặt TLS_CERT_FILE/TLS_KEY_FILE (PEM) thủ công hoặc đặt sau reverse proxy HTTPS.');
    return;
  }
  const certDir = path.join(root, 'data', 'certs');
  const pfxFile = path.join(certDir, 'producthub.pfx'), passFile = path.join(certDir, 'producthub.pass');
  if (fs.existsSync(pfxFile) && fs.existsSync(passFile)) {
    process.env.TLS_PFX_FILE = pfxFile; process.env.TLS_PFX_PASSPHRASE = fs.readFileSync(passFile, 'utf8').trim();
    return;
  }
  fs.mkdirSync(certDir, { recursive: true });
  const pass = crypto.randomBytes(18).toString('base64url');
  console.log('Chưa có chứng chỉ TLS — đang tự tạo chứng chỉ tự ký cho localhost (PowerShell/Windows PKI, chỉ chạy một lần)…');
  const ps = `$ErrorActionPreference='Stop'
$cert = New-SelfSignedCertificate -DnsName 'localhost' -CertStoreLocation 'Cert:\\CurrentUser\\My' -NotAfter (Get-Date).AddYears(5) -KeyExportPolicy Exportable -KeySpec Signature -KeyUsage DigitalSignature,KeyEncipherment -Type SSLServerAuthentication
$sec = ConvertTo-SecureString -String '${pass}' -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath '${pfxFile.replace(/'/g, "''")}' -Password $sec | Out-Null
Remove-Item -Path ('Cert:\\CurrentUser\\My\\' + $cert.Thumbprint) -Force`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(pfxFile)) {
    console.warn('Không tự tạo được chứng chỉ TLS (' + (r.stderr || r.error || 'lỗi không rõ') + '). Máy chủ sẽ chạy HTTP thuần — đặt TLS_* thủ công hoặc đặt sau reverse proxy HTTPS.');
    return;
  }
  fs.writeFileSync(passFile, pass, { mode: 0o600 });
  process.env.TLS_PFX_FILE = pfxFile; process.env.TLS_PFX_PASSPHRASE = pass;
  console.log(`Đã tạo chứng chỉ TLS tự ký tại ${pfxFile} (hiệu lực 5 năm). Trình duyệt sẽ báo "không an toàn" vì là tự ký, không phải do CA thật cấp — có thể cài vào "Trusted Root" trên từng máy nếu muốn bỏ cảnh báo này, hoặc thay bằng chứng chỉ CA thật qua TLS_CERT_FILE/TLS_KEY_FILE khi IT có sẵn.`);
}
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 5)) { console.error(`Cần Node.js 22.5 trở lên (đang dùng ${process.versions.node}). Tải tại https://nodejs.org (bản LTS mới nhất).`); process.exit(1); }
const mode = process.argv[2] === 'local' ? 'local' : 'demo';
const root = path.resolve(__dirname, '..');
const defaults = mode === 'demo'
  ? { AUTH_MODE: 'dev', APP_NOW: '2026-11-10T17:30:00+07:00', DB_FILE: './data/demo.db', STORAGE_DIR: './data/demo-files' }
  : { AUTH_MODE: process.env.AUTH_MODE || 'dev', DB_FILE: './data/producthub.db', STORAGE_DIR: './data/files' };
Object.assign(process.env, { STATIC_DIR: fs.existsSync(path.join(root, '..', 'site')) ? '../site' : './site', PORT: process.env.PORT || '3000' }, Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, process.env[k] ?? v])));
// Chặn triển khai thật vô tình chạy với mật khẩu dùng chung (dev): bản "local" phải khai báo AUTH_MODE=oidc thật,
// hoặc người vận hành tự xác nhận biết rủi ro bằng ALLOW_DEV_AUTH=1 (ví dụ chạy nội bộ tạm thời trước khi có SSO).
if (mode === 'local' && process.env.AUTH_MODE !== 'oidc' && process.env.ALLOW_DEV_AUTH !== '1') {
  console.error('Từ chối khởi động: bản "local" (dữ liệu thật) đang không đặt AUTH_MODE=oidc.\n' +
    'Nếu chưa cấu hình xong SSO mà vẫn muốn chạy tạm bằng mật khẩu dùng chung (CHỈ dùng nội bộ, không public ra ngoài): đặt ALLOW_DEV_AUTH=1.\n' +
    'Xem hướng dẫn cấu hình SSO ở backend/README.md mục "SSO (OpenID Connect)".');
  process.exit(1);
}
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
if (mode === 'local') ensureLocalTls(root);
const cfg = require('../src/config'); const db = require('../src/db');
db.open();
const empty = db.get('SELECT COUNT(*) c FROM users').c === 0; db.close();
if (mode === 'demo' && empty) { console.log('Lần đầu chạy: nạp dữ liệu minh họa…'); require('./seed').seed(); }
if (mode === 'local' && empty) console.log('CSDL đang trống. Tạo tài khoản đầu tiên (IT) bằng lệnh:\n  node scripts/add-user.js --email ban@congty.vn --name "Tên của bạn" --dept IT --role it --perm auditlog\nsau đó đăng nhập, cấp vai trò cho người khác ở màn hình Người dùng & phân quyền hoặc tạo thêm bằng add-user.js.\n');
const srv = require('../src/server').create();
const url = `${srv.isHttps ? 'https' : 'http'}://localhost:${cfg.port}`;
srv.listen(cfg.port, () => {
  require('../src/jobs').start();
  console.log(`\nProduct Hub (${mode === 'demo' ? 'DEMO — dữ liệu minh họa' : 'THẬT'}) đang chạy: ${url}\nDừng bằng Ctrl+C.`);
  if (mode === 'demo') console.log('Đăng nhập nhanh: bấm tên tài khoản ở khung "Đăng nhập nhanh (demo)", mật khẩu Demo@123.');
  if (process.env.NO_OPEN !== '1') { const c = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; try { spawn(c[0], c[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {} }
});
srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${cfg.port} đang được dùng. Đặt cổng khác: PORT=3001 (Windows: set PORT=3001).` : e.message); process.exit(1); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { srv.close(); db.close(); process.exit(0); });

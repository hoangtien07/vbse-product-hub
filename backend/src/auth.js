'use strict';
const crypto = require('node:crypto');
const cfg = require('./config');
const db = require('./db');
const clock = require('./clock');
const rbac = require('./rbac');
const audit = require('./domain/audit');
const accounts = require('./accounts');
const { HttpError } = require('./util');

const COOKIE = 'ph_sid';
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const b64u = b => Buffer.from(b).toString('base64url');

/* ---------- Phiên làm việc: cookie ngẫu nhiên 256-bit, chỉ lưu băm trong CSDL ---------- */
function createSession(userId, method, ip) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = clock.now();
  db.run('INSERT INTO sessions(id_hash,user_id,method,created_at,last_seen,expires_at,ip) VALUES(?,?,?,?,?,?,?)',
    sha(token), userId, method, clock.iso(now), clock.iso(now), clock.iso(new Date(+now + cfg.sessionAbsMs)), ip || null);
  return token;
}
function cookieHeader(token, maxAgeSec) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${cfg.cookieSecure ? '; Secure' : ''}; Max-Age=${maxAgeSec}`;
}
function parseCookies(h) { const o = {}; (h || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }

// Trả về user đã nạp quyền hoặc null. Hết hạn do không hoạt động / tuyệt đối đều bị hủy phiên.
function authenticate(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE]; if (!token) return null;
  const h = sha(token); const s = db.get('SELECT * FROM sessions WHERE id_hash=?', h); if (!s) return null;
  const now = clock.now();
  if (new Date(s.expires_at) <= now || now - new Date(s.last_seen) > cfg.sessionIdleMs) { db.run('DELETE FROM sessions WHERE id_hash=?', h); return null; }
  const user = rbac.loadUser(s.user_id); if (!user) { db.run('DELETE FROM sessions WHERE id_hash=?', h); return null; }
  db.run('UPDATE sessions SET last_seen=? WHERE id_hash=?', clock.iso(now), h);
  req.sessionHash = h; return user;
}
function destroySession(req) { if (req.sessionHash) db.run('DELETE FROM sessions WHERE id_hash=?', req.sessionHash); }
function destroyUserSessions(userId) { db.run('DELETE FROM sessions WHERE user_id=?', userId); }

/* ---------- OIDC (Authorization Code + PKCE) ---------- */
let discoveryCache = null, jwksCache = null;
async function discovery() {
  if (discoveryCache && Date.now() - discoveryCache.at < 3600e3) return discoveryCache.doc;
  const r = await fetch(cfg.oidc.issuer + '/.well-known/openid-configuration');
  if (!r.ok) throw new HttpError(502, 'Không đọc được cấu hình máy chủ SSO.');
  const doc = await r.json(); discoveryCache = { at: Date.now(), doc }; return doc;
}
async function jwks(uri, force) {
  if (!force && jwksCache && Date.now() - jwksCache.at < 3600e3) return jwksCache.keys;
  const r = await fetch(uri); if (!r.ok) throw new HttpError(502, 'Không đọc được khóa công khai của SSO.');
  const keys = (await r.json()).keys; jwksCache = { at: Date.now(), keys }; return keys;
}
// Tạo state, nonce và PKCE verifier cho từng lượt SSO. Lưu chúng ở máy chủ để đối chiếu khi nhà cung cấp
// chuyển hướng về.
async function startLogin() {
  const d = await discovery();
  const state = crypto.randomBytes(16).toString('base64url'), nonce = crypto.randomBytes(16).toString('base64url');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  db.run('DELETE FROM oidc_state WHERE created_at < ?', clock.iso(new Date(+clock.now() - 600e3)));
  db.run('INSERT INTO oidc_state(state,nonce,verifier,created_at) VALUES(?,?,?,?)', state, nonce, verifier, clock.iso(clock.now()));
  const q = new URLSearchParams({ response_type: 'code', client_id: cfg.oidc.clientId, redirect_uri: cfg.oidc.redirectUri, scope: cfg.oidc.scopes, state, nonce, code_challenge: challenge, code_challenge_method: 'S256' });
  return d.authorization_endpoint + (d.authorization_endpoint.includes('?') ? '&' : '?') + q;
}
// Xác thực chữ ký RS256 + iss/aud/exp/nonce của id_token
// Kiểm tra chữ ký bằng khóa công khai và đối chiếu các claim với yêu cầu ban đầu trước khi chấp nhận danh
// tính.
async function verifyIdToken(idToken, nonce, d) {
  const [h, p, sig] = idToken.split('.'); if (!sig) throw new HttpError(401, 'id_token không hợp lệ.');
  const header = JSON.parse(Buffer.from(h, 'base64url')), claims = JSON.parse(Buffer.from(p, 'base64url'));
  if (header.alg !== 'RS256') throw new HttpError(401, 'Thuật toán ký không được hỗ trợ.');
  let keys = await jwks(d.jwks_uri); let jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) { keys = await jwks(d.jwks_uri, true); jwk = keys.find(k => k.kid === header.kid); }
  if (!jwk) throw new HttpError(401, 'Không tìm thấy khóa ký phù hợp.');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(sig, 'base64url'));
  if (!ok) throw new HttpError(401, 'Chữ ký id_token không hợp lệ.');
  const nowSec = Math.floor(+clock.now() / 1000);
  const aud = [].concat(claims.aud);
  if (claims.iss !== cfg.oidc.issuer && claims.iss !== d.issuer) throw new HttpError(401, 'Sai issuer.');
  if (!aud.includes(cfg.oidc.clientId)) throw new HttpError(401, 'Sai audience.');
  if (!claims.exp || claims.exp < nowSec - 60) throw new HttpError(401, 'id_token đã hết hạn.');
  if (claims.nonce !== nonce) throw new HttpError(401, 'Sai nonce.');
  return claims;
}
// Hoàn tất trao đổi mã OIDC, đối chiếu danh tính với người dùng nội bộ rồi mới cấp phiên làm việc.
async function finishLogin(code, state, ip) {
  const st = db.get('SELECT * FROM oidc_state WHERE state=?', state);
  if (!st || clock.now() - new Date(st.created_at) > 600e3) throw new HttpError(400, 'Phiên đăng nhập SSO không hợp lệ hoặc đã hết hạn.');
  db.run('DELETE FROM oidc_state WHERE state=?', state);            // dùng một lần
  const d = await discovery();
  const r = await fetch(d.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: cfg.oidc.redirectUri, client_id: cfg.oidc.clientId, client_secret: cfg.oidc.clientSecret, code_verifier: st.verifier }) });
  if (!r.ok) throw new HttpError(401, 'SSO từ chối mã đăng nhập.');
  const tok = await r.json(); const claims = await verifyIdToken(tok.id_token, st.nonce, d);
  const key = cfg.oidc.userClaim; const val = String(claims[key] || '').toLowerCase();
  const user = val && (key === 'employee_id'
    ? db.get('SELECT * FROM users WHERE lower(hr_code)=?', val) : db.get('SELECT * FROM users WHERE lower(email)=?', val));
  if (!user) { audit.log(null, 'Đăng nhập thất bại', val || '(không rõ)', '—', '—', 'Tài khoản SSO chưa được cấp quyền trong Product Hub'); throw new HttpError(403, 'Tài khoản của bạn chưa được cấp quyền sử dụng Product Hub. Vui lòng liên hệ IT.'); }
  if (user.status !== 'active') { audit.log(user.id, 'Đăng nhập thất bại', user.name, '—', '—', 'Tài khoản bị khóa'); throw new HttpError(403, 'Tài khoản đã bị khóa.'); }
  const token = createSession(user.id, 'oidc', ip); audit.log(user.id, 'Đăng nhập', user.name, '—', 'SSO', ip || '');
  return token;
}
function devLogin(userId, ip) {
  if (cfg.authMode !== 'dev') throw new HttpError(404, 'Không tìm thấy.');
  const u = db.get('SELECT * FROM users WHERE id=? OR lower(email)=lower(?)', userId, userId);
  if (!u || u.status !== 'active') throw new HttpError(401, 'Tài khoản không tồn tại hoặc đã bị khóa.');
  const t = createSession(u.id, 'dev', ip); audit.log(u.id, 'Đăng nhập', u.name, '—', 'Dev login', ip || ''); return t;
}

/* ---------- Đăng nhập email/mật khẩu (SCR01-V04/V05, BR02, BR06) ----------
   Chưa có hạ tầng mật khẩu riêng từng người: so với mật khẩu minh họa dùng chung, như tài liệu cài đặt đã nêu.
   Sai email hoặc sai mật khẩu đều trả cùng một thông điệp (không tiết lộ email có tồn tại); mọi lần thử đều ghi nhật ký, không ghi mật khẩu. */
const DEMO_PASSWORD = 'Demo@123';
const MSG_BAD_CREDENTIALS = 'Email hoặc mật khẩu không đúng.';
const MSG_LOCKED = 'Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau 15 phút hoặc liên hệ IT.';
// Đặt kiểm tra và cập nhật bộ đếm đăng nhập sai trong cùng giao dịch. Trả HttpError từ callback để ghi
// khóa tạm và nhật ký trước khi báo lỗi cho HTTP.
function passwordLogin(email, password, ip) {
  if (!['dev', 'managed'].includes(cfg.authMode)) throw new HttpError(404, 'Không tìm thấy.');
  const result = db.tx(() => verifyLogin(email, password, ip));
  if (result instanceof HttpError) throw result;
  return result;
}
function verifyLogin(email, password, ip) {
  const u = db.get('SELECT * FROM users WHERE lower(email)=lower(?)', String(email || '').trim());
  const now = clock.now();
  if (u && u.locked_until && new Date(u.locked_until) > now) {
    audit.log(u.id, 'Đăng nhập bị chặn', u.name, '—', '—', 'Tài khoản đang tạm khóa do nhập sai mật khẩu nhiều lần');
    return new HttpError(403, MSG_LOCKED);
  }
  const valid = cfg.authMode === 'managed' ? accounts.verify(password, u?.password_hash) : password === DEMO_PASSWORD;
  if (u && u.status === 'active' && valid) {
    if (u.login_fail_count) db.run('UPDATE users SET login_fail_count=0, login_fail_at=NULL, locked_until=NULL WHERE id=?', u.id);
    const token = createSession(u.id, cfg.authMode, ip); audit.log(u.id, 'Đăng nhập', u.name, '—', 'Mật khẩu nội bộ', ip || ''); return token;
  }
  if (u) {
    const windowMs = cfg.biz.loginWindowMinutes * 60e3;
    const fresh = !u.login_fail_at || now - new Date(u.login_fail_at) > windowMs;
    const count = fresh ? 1 : u.login_fail_count + 1;
    const failAt = fresh ? clock.iso(now) : u.login_fail_at;
    if (count >= cfg.biz.loginMaxFails) {
      const until = clock.iso(new Date(+now + cfg.biz.loginLockMinutes * 60e3));
      db.run('UPDATE users SET login_fail_count=?, login_fail_at=?, locked_until=? WHERE id=?', count, failAt, until, u.id);
      audit.log(u.id, 'Khóa tạm tài khoản', u.name, 'Hoạt động', 'Tạm khóa', `Sai mật khẩu ${count} lần trong ${cfg.biz.loginWindowMinutes} phút`);
      return new HttpError(403, MSG_LOCKED);
    }
    db.run('UPDATE users SET login_fail_count=?, login_fail_at=? WHERE id=?', count, failAt, u.id);
    audit.log(u.id, 'Đăng nhập thất bại', u.name, '—', '—', `Sai mật khẩu (lần ${count}/${cfg.biz.loginMaxFails})`);
  } else {
    audit.log(null, 'Đăng nhập thất bại', String(email || '').trim() || '(không rõ)', '—', '—', 'Email không tồn tại hoặc sai mật khẩu');
  }
  return new HttpError(401, MSG_BAD_CREDENTIALS);
}
module.exports = { COOKIE, cookieHeader, authenticate, destroySession, destroyUserSessions, startLogin, finishLogin, devLogin, passwordLogin, createSession };

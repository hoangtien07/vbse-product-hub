'use strict';
// Máy chủ OIDC GIẢ LẬP để chạy thử SSO cục bộ (Authorization Code + PKCE, ký RS256). KHÔNG dùng cho môi trường thật.
const http = require('node:http');
const crypto = require('node:crypto');
const PORT = +process.env.IDP_PORT || 9000, ISSUER = process.env.IDP_ISSUER || `http://localhost:${PORT}`;
const CLIENT_ID = process.env.OIDC_CLIENT_ID || 'product-hub', CLIENT_SECRET = process.env.OIDC_CLIENT_SECRET || 'change-me';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'mock-1', use: 'sig', alg: 'RS256' };
const USERS = (process.env.IDP_USERS || 'a.nguyen@vbse.demo:NS0101:Nguyễn Văn A,b.tran@vbse.demo:NS0102:Trần Thị B,k.vu@vbse.demo:NS0103:Vũ Minh K,d.pham@vbse.demo:NS0104:Phạm Thị D,e.hoang@vbse.demo:NS0201:Hoàng E,h.do@vbse.demo:NS0301:Đỗ Thu H,t.bui@vbse.demo:NS0401:Bùi Văn T,ai.la@vbse.demo:NS9999:Người chưa được cấp quyền')
  .split(',').map(s => { const [email, employee_id, name] = s.split(':'); return { email, employee_id, name }; });
const codes = new Map();
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function idToken(u, nonce, aud) {
  const h = b64({ alg: 'RS256', typ: 'JWT', kid: 'mock-1' }), t = Math.floor(Date.now() / 1000);
  const p = b64({ iss: ISSUER, sub: u.employee_id, aud, iat: t, exp: t + 300, nonce, email: u.email, name: u.name, employee_id: u.employee_id });
  return `${h}.${p}.${crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), privateKey).toString('base64url')}`;
}
const json = (res, o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
http.createServer((req, res) => {
  const url = new URL(req.url, ISSUER);
  if (url.pathname === '/.well-known/openid-configuration') return json(res, { issuer: ISSUER, authorization_endpoint: ISSUER + '/authorize', token_endpoint: ISSUER + '/token', jwks_uri: ISSUER + '/jwks', id_token_signing_alg_values_supported: ['RS256'] });
  if (url.pathname === '/jwks') return json(res, { keys: [jwk] });
  if (url.pathname === '/authorize') {
    const q = Object.fromEntries(url.searchParams);
    if (req.method === 'GET' && !q.pick) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(`<meta charset=utf-8><title>Mock SSO</title><body style="font-family:sans-serif;max-width:480px;margin:40px auto"><h2>Đăng nhập SSO (giả lập)</h2><p>Chọn tài khoản:</p>${USERS.map(u => `<p><a href="/authorize?${new URLSearchParams({ ...q, pick: u.email })}">${u.name} — ${u.email}</a></p>`).join('')}`); }
    const u = USERS.find(x => x.email === q.pick); if (!u || q.client_id !== CLIENT_ID) return json(res, { error: 'invalid_request' }, 400);
    const code = crypto.randomBytes(16).toString('hex'); codes.set(code, { u, q, at: Date.now() });
    res.writeHead(302, { location: `${q.redirect_uri}?${new URLSearchParams({ code, state: q.state })}` }); return res.end();
  }
  if (url.pathname === '/token' && req.method === 'POST') { let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const f = Object.fromEntries(new URLSearchParams(b)); const c = codes.get(f.code); codes.delete(f.code);
    if (!c || Date.now() - c.at > 60e3 || f.client_secret !== CLIENT_SECRET || f.client_id !== CLIENT_ID || f.redirect_uri !== c.q.redirect_uri) return json(res, { error: 'invalid_grant' }, 400);
    if (crypto.createHash('sha256').update(f.code_verifier || '').digest('base64url') !== c.q.code_challenge) return json(res, { error: 'invalid_grant', error_description: 'PKCE' }, 400);
    json(res, { access_token: crypto.randomBytes(16).toString('hex'), token_type: 'Bearer', expires_in: 300, id_token: idToken(c.u, c.q.nonce, CLIENT_ID) }); }); return; }
  res.writeHead(404); res.end();
}).listen(PORT, () => console.log(`Mock IdP: ${ISSUER}`));

'use strict';
// Kiểm thử SSO đầu-cuối: Product Hub <-> IdP giả lập (Authorization Code + PKCE, id_token RS256)
process.env.AUTH_MODE = 'oidc'; process.env.OIDC_ISSUER = 'http://127.0.0.1:19000'; process.env.OIDC_CLIENT_ID = 'product-hub'; process.env.OIDC_CLIENT_SECRET = 'change-me';
process.env.OIDC_REDIRECT_URI = 'http://127.0.0.1:19001/api/auth/callback'; process.env.OIDC_USER_CLAIM = 'email'; process.env.IDP_PORT = '19000'; process.env.IDP_ISSUER = 'http://127.0.0.1:19000';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { boot } = require('./helpers');

let T, idp, server;
before(async () => {
  idp = spawn(process.execPath, [path.join(__dirname, '../mock-idp/idp.js')], { env: process.env, stdio: 'pipe' });
  await new Promise(r => idp.stdout.once('data', r));
  T = await boot(); server = T.srv.address().port;
  T.srv.close(); await new Promise(r => T.srv.listen(19001, r));      // khớp redirect_uri
});
after(() => { idp.kill(); T.close(); });

async function sso(email) {
  const base = 'http://127.0.0.1:19001'; let r = await fetch(base + '/api/auth/login', { redirect: 'manual' }); assert.equal(r.status, 302);
  const authz = new URL(r.headers.get('location')); assert.equal(authz.searchParams.get('code_challenge_method'), 'S256'); assert.ok(authz.searchParams.get('state')); assert.ok(authz.searchParams.get('nonce'));
  authz.searchParams.set('pick', email); r = await fetch(authz, { redirect: 'manual' }); assert.equal(r.status, 302);
  const cb = r.headers.get('location'); return { cb, res: await fetch(cb, { redirect: 'manual' }), authz };
}
test('SSO: đăng nhập thành công, cấp cookie phiên, ánh xạ đúng người dùng và quyền', async () => {
  const { res } = await sso('k.vu@vbse.demo'); assert.equal(res.status, 302); const ck = res.headers.get('set-cookie'); assert.match(ck, /HttpOnly/); assert.match(ck, /SameSite=Lax/);
  const me = await (await fetch('http://127.0.0.1:19001/api/me', { headers: { cookie: ck.split(';')[0] } })).json(); assert.equal(me.name, 'Vũ Minh K'); assert.ok(me.roles.includes('approver'));
});
test('SSO: tài khoản chưa được cấp quyền bị từ chối và ghi nhật ký', async () => {
  const { res } = await sso('ai.la@vbse.demo'); assert.equal(res.status, 403); assert.match((await res.json()).error, /chưa được cấp quyền/);
  assert.ok(require('../src/db').get("SELECT 1 x FROM audit_log WHERE action='Đăng nhập thất bại'"));
});
test('SSO: state dùng một lần, state lạ bị từ chối, dev-login bị tắt khi AUTH_MODE=oidc', async () => {
  const { cb } = await sso('a.nguyen@vbse.demo'); const again = await fetch(cb, { redirect: 'manual' }); assert.equal(again.status, 400);       // replay
  assert.equal((await fetch('http://127.0.0.1:19001/api/auth/callback?code=x&state=forged', { redirect: 'manual' })).status, 400);
  const dev = await fetch('http://127.0.0.1:19001/api/auth/dev-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId: 'u1' }) }); assert.equal(dev.status, 404);
});
test('SSO: tài khoản bị khóa không đăng nhập được', async () => {
  require('../src/db').run("UPDATE users SET status='locked' WHERE email='e.hoang@vbse.demo'"); const { res } = await sso('e.hoang@vbse.demo'); assert.equal(res.status, 403);
});

'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.DB_FILE = ':memory:';
process.env.AUTH_MODE = 'managed';
delete process.env.DATABASE_URL;
const accounts = require('../src/accounts');
const db = require('../src/db');
const { create } = require('../src/server');

test('IT tạo, cấp quyền và đặt lại mật khẩu; người dùng tự đổi mật khẩu', async t => {
  const admin = { email: 'it@example.test', hr: 'IT-01', name: 'Quản trị IT', password: 'test-admin-password' };
  const input = { email: 'entry@example.test', hr: 'NS-01', name: 'Nhập liệu', dept: 'KDV', password: 'test-entry-password' };
  accounts.bootstrap(admin);
  assert.throws(() => accounts.bootstrap(admin), { status: 409 });
  const server = create();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); db.close(); });

  const client = () => {
    let cookie;
    return async (method, path, body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(cookie ? { cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie;
      return { status: response.status, data: await response.json() };
    };
  };
  const it = client();
  const staff = client();
  assert.equal((await it('POST', '/auth/dev-login', { email: admin.email })).status, 404);
  assert.equal((await it('POST', '/auth/login', { email: admin.email, password: 'Demo@123' })).status, 401);
  assert.equal((await it('POST', '/auth/login', admin)).status, 200);
  const created = await it('POST', '/users', input);
  assert.equal(created.status, 200);
  const path = `/users/${created.data.id}`;
  assert.notEqual(db.get('SELECT password_hash FROM users WHERE id=?', created.data.id).password_hash, input.password);
  assert.equal((await it('POST', path + '/roles', { role: 'entry', basis: 'Kiểm thử' })).status, 200);
  assert.equal((await staff('POST', '/auth/login', input)).status, 200);
  assert.equal((await staff('POST', '/users', input)).status, 403);
  assert.equal((await staff('POST', '/auth/change-password', { currentPassword: 'wrong', password: 'test-second-password' })).status, 400);
  assert.equal((await staff('POST', '/auth/change-password', { currentPassword: input.password, password: 'test-second-password' })).status, 200);
  assert.equal((await staff('GET', '/me')).status, 401);
  assert.equal((await staff('POST', '/auth/login', { email: input.email, password: 'test-second-password' })).status, 200);
  assert.equal((await it('PUT', path + '/password', { password: 'test-reset-password' })).status, 200);
  assert.equal((await staff('GET', '/me')).status, 401);
  assert.equal((await staff('POST', '/auth/login', { email: input.email, password: 'test-reset-password' })).status, 200);
});

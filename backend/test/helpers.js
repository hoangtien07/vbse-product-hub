'use strict';
// Khởi tạo môi trường kiểm thử: CSDL bộ nhớ, đồng hồ cố định 10/11/2026 17:30 (khớp dữ liệu seed).
process.env.DB_FILE = ':memory:'; process.env.AUTH_MODE = process.env.AUTH_MODE || 'dev'; process.env.STATIC_DIR = '';
process.env.APP_NOW = new Date(2026, 10, 10, 17, 30).toISOString();
const path = require('node:path');
const { seed } = require('../scripts/seed');
const { create } = require('../src/server');
const db = require('../src/db');

async function boot() {
  db.open(); seed();
  const srv = create(); await new Promise(r => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const client = (cookie = '') => {
    const c = { cookie, async req(method, url, body, headers = {}) {
      const r = await fetch(base + url, { method, redirect: 'manual', headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', ...(c.cookie ? { cookie: c.cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
      const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : await r.text();
      return { status: r.status, data, headers: r.headers };
    }, get: (u, h) => c.req('GET', u, undefined, h), post: (u, b, h) => c.req('POST', u, b || {}, h), patch: (u, b, h) => c.req('PATCH', u, b, h), put: (u, b) => c.req('PUT', u, b || {}), del: (u, b) => c.req('DELETE', u, b || {}) };
    return c;
  };
  const as = async uid => { const c = client(); const r = await c.post('/api/auth/dev-login', { userId: uid }); if (r.status !== 200) throw new Error('login ' + uid + ' ' + r.status); return c; };
  return { base, srv, client, as, close: () => { srv.close(); db.close(); } };
}
module.exports = { boot };

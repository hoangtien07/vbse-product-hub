/* Máy khách API cho giao diện (thay dần dữ liệu in-memory trong data.js). Dùng: const api = new ProductHubApi('/api'); await api.get('/me'); */
(function (g) {
  class ProductHubApi {
    constructor(base = '/api') { this.base = base; }
    // Chuẩn hóa cookie phiên, header chống CSRF và JSON cho các yêu cầu. Phản hồi 401 ngoài form đăng nhập được
    // chuyển thành lỗi hết phiên để giao diện quay về màn hình đăng nhập.
    async req(method, path, body, headers = {}) {
      const r = await fetch(this.base + path, { method, credentials: 'include', headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
      const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : await r.text();
      const isLoginCall = path === '/auth/login' || path === '/auth/dev-login';
      if (r.status === 401 && !isLoginCall) { const e = new Error('SESSION'); e.status = 401; throw e; }          // giao diện: chuyển về SCR01 (401 khi ĐANG đăng nhập là sai email/mật khẩu, không phải mất phiên)
      if (!r.ok) { const e = new Error(data.error || 'Lỗi'); e.status = r.status; e.details = data; throw e; }
      return data;
    }
    get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b || {}); } patch(p, b, rev) { return this.req('PATCH', p, b, rev != null ? { 'if-match': String(rev) } : {}); }
    put(p, b) { return this.req('PUT', p, b || {}); } del(p, b) { return this.req('DELETE', p, b || {}); }
    newKey() { return 'GC-' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2)); }   // idempotencyKey cho giữ chỗ
    async login() { const c = await this.get('/auth/config'); if (c.mode === 'oidc') location.href = this.base + c.loginUrl.replace(/^\/api/, ''); return c; }
  }
  g.ProductHubApi = ProductHubApi;
})(window);

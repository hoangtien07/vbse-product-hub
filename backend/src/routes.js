'use strict';
const db = require('./db');
const cfg = require('./config');
const auth = require('./auth');
const rbac = require('./rbac');
const products = require('./domain/products');
const stock = require('./domain/stock');
const approvals = require('./domain/approvals');
const policies = require('./domain/policies');
const admin = require('./domain/admin');
const imports = require('./domain/imports');
const exportsJob = require('./domain/exports');
const files = require('./domain/files');
const jobs = require('./jobs');
const snapshot = require('./domain/snapshot');
const clock = require('./clock');
const { HttpError, forbidden } = require('./util');

// [method, path, handler, opts]. opts.public = không cần đăng nhập; handler trả object (JSON) hoặc {__raw:{status,headers,body}}
const R = [];
const route = (m, p, h, o = {}) => R.push({ m, h, o, keys: [], re: new RegExp('^' + p.replace(/:(\w+)/g, (_, k) => '([^/]+)') + '/?$'), names: [...p.matchAll(/:(\w+)/g)].map(x => x[1]) });
const notIT = u => { if (u.hasRole('it')) throw forbidden('Tài khoản quản trị IT không xem dữ liệu nghiệp vụ.'); };

/* ----- Hệ thống & xác thực ----- */
route('GET', '/api/health', () => ({ ok: true, time: require('./clock').now().toISOString(), authMode: cfg.authMode, demo: cfg.authMode === 'dev' && !!process.env.APP_NOW, sessionIdleMinutes: cfg.sessionIdleMs / 60000 }), { public: true });
route('GET', '/api/auth/config', () => ({ mode: cfg.authMode, loginUrl: cfg.authMode === 'oidc' ? '/api/auth/login' : null }), { public: true });
route('GET', '/api/auth/login', async () => ({ __raw: { status: 302, headers: { location: await auth.startLogin() } } }), { public: true });
route('GET', '/api/auth/callback', async c => {
  if (c.query.error) throw new HttpError(401, 'SSO trả về lỗi: ' + String(c.query.error).slice(0, 80));
  const token = await auth.finishLogin(c.query.code, c.query.state, c.ip);
  return { __raw: { status: 302, headers: { location: cfg.oidc.postLoginUrl, 'set-cookie': auth.cookieHeader(token, cfg.sessionAbsMs / 1000) } } };
}, { public: true });
route('POST', '/api/auth/dev-login', c => { const t = auth.devLogin(c.body.userId || c.body.email, c.ip); return { __raw: { status: 200, headers: { 'set-cookie': auth.cookieHeader(t, cfg.sessionAbsMs / 1000) }, json: { ok: true } } }; }, { public: true });
route('POST', '/api/auth/login', c => { const t = auth.passwordLogin(c.body.email, c.body.password, c.ip); return { __raw: { status: 200, headers: { 'set-cookie': auth.cookieHeader(t, cfg.sessionAbsMs / 1000) }, json: { ok: true } } }; }, { public: true });
route('POST', '/api/auth/logout', c => { auth.destroySession(c.req); require('./domain/audit').log(c.user.id, 'Đăng xuất', c.user.name); return { __raw: { status: 200, headers: { 'set-cookie': auth.cookieHeader('', 0) }, json: { ok: true } } }; });
route('GET', '/api/me', c => rbac.publicUser(c.user));

/* ----- Sản phẩm (SCR02–SCR05, SCR07) ----- */
route('GET', '/api/products', c => { notIT(c.user); return products.list(c.user, c.query); });
route('POST', '/api/products', c => products.createDraft(c.user, c.body));
route('GET', '/api/products/:id', c => { notIT(c.user); return products.get(c.user, c.params.id); });
route('GET', '/api/products/:id/draft', c => { const p = products.get(c.user, c.params.id); return products.detail(c.user, c.params.id); });
route('PATCH', '/api/products/:id', c => products.updateDraft(c.user, c.params.id, c.body, c.req.headers['if-match'] || c.body.rev));
route('POST', '/api/products/:id/submit', c => products.submitDraft(c.user, c.params.id));
route('POST', '/api/products/:id/cancel', c => products.cancelDraft(c.user, c.params.id));
route('POST', '/api/products/:id/changes', c => products.proposeChange(c.user, c.params.id, c.body, c.body.effective));
route('PATCH', '/api/products/:id/edit-draft', c => products.saveEditDraft(c.user, c.params.id, c.body, c.req.headers['if-match'] || c.body.rev));
route('POST', '/api/products/:id/clone', c => products.clone(c.user, c.params.id));
route('POST', '/api/products/:id/pause', c => products.pause(c.user, c.params.id, c.body.reason));
route('POST', '/api/products/:id/restore-request', c => products.requestRestore(c.user, c.params.id, c.body.reason));
route('PUT', '/api/products/:id/featured', c => products.setFeatured(c.user, c.params.id, !!c.body.on));
route('POST', '/api/products/:id/files', async c => files.upload(c.user, c.params.id, c.body));
route('DELETE', '/api/products/:id/files/:fid', c => { products.detachFile(c.user, c.params.id, c.params.fid); return { ok: true }; });
route('GET', '/api/files/:id', c => { const f = files.download(c.user, c.params.id); return { __raw: { status: 200, file: f.path, filename: f.name } }; });

/* ----- Nguồn hàng & giữ chỗ (SCR09) ----- */
const needStock = u => { if (!(u.hasRole('stock', 'checker', 'approver', 'lead') || u.can('reserve') || u.can('stockDetail'))) throw forbidden(); };
route('GET', '/api/stock', c => { needStock(c.user); return stock.overview(c.user); });
route('POST', '/api/stock/movements', c => stock.addMovement(c.user, c.body));
route('POST', '/api/stock/confirm', c => stock.confirmLot(c.user, c.body.productId, c.body.lotId));
route('POST', '/api/stock/limit-change', c => {          // tăng/giảm hạn mức → hồ sơ duyệt, số dư chưa đổi
  if (!c.user.hasRole('stock')) throw forbidden(); const { productId, lotId, newLimit, basis } = c.body; const p = db.get('SELECT * FROM products WHERE id=?', productId); if (!p || !c.user.inScope(p.dept)) throw new HttpError(404, 'Không tìm thấy sản phẩm.');
  const l = stock.getLot(productId, lotId); const nm = stock.toMilli(newLimit, l.unit); if (nm < l.dist_m + l.hold_m) throw new HttpError(400, 'Hạn mức sau giảm không được nhỏ hơn đã phân phối và đang giữ chỗ.'); if (!basis) throw new HttpError(400, 'Vui lòng nhập căn cứ phát sinh.');
  const d = approvals.create(c.user, { type: 'Hạn mức', objType: 'lot', objId: productId, title: `${productId} / ${lotId}: ${nm > l.limit_m ? 'tăng' : 'giảm'} hạn mức ${stock.fromMilli(l.limit_m)} → ${stock.fromMilli(nm)} ${l.unit}`, dept: p.dept,
    diff: [{ f: 'Hạn mức lô ' + lotId, o: `${stock.fromMilli(l.limit_m)} ${l.unit}`, n: `${stock.fromMilli(nm)} ${l.unit}` }, { f: 'Căn cứ', o: '—', n: basis }], payload: { lotId, newLimit, basis }, note: basis }); return { dossierId: d.id };
});
route('POST', '/api/reservations', c => stock.createReservation(c.user, c.body));
route('POST', '/api/reservations/:id/cancel', c => stock.cancelReservation(c.user, c.params.id));
route('POST', '/api/reservations/:id/transfer', c => stock.transferReservation(c.user, c.params.id, c.body));

/* ----- Phê duyệt (SCR08) ----- */
route('GET', '/api/dossiers', c => approvals.list(c.user, c.query));
route('GET', '/api/dossiers/:id', c => approvals.get(c.user, c.params.id));
route('POST', '/api/dossiers/:id/actions', c => approvals.act(c.user, c.params.id, c.body));

/* ----- Chính sách & công cụ tính (SCR06, SCR10) ----- */
route('GET', '/api/policies', c => policies.list(c.user, c.query));
route('POST', '/api/policies', c => policies.create(c.user, c.body));
route('POST', '/api/policies/:id/versions/:ver/end', c => policies.end(c.user, c.params.id, +c.params.ver, c.body));
route('POST', '/api/commission/calculate', c => { notIT(c.user); return policies.calculate(c.user, c.body); });
route('GET', '/api/commission/results', c => ({ items: policies.savedResults(c.user) }));

/* ----- Nhập Excel (SCR11) ----- */
route('POST', '/api/imports/validate', c => imports.validate(c.user, c.body));
route('POST', '/api/imports/:id/commit', c => imports.commit(c.user, c.params.id, c.body));
route('POST', '/api/imports/:id/cancel', c => imports.cancel(c.user, c.params.id));
route('POST', '/api/imports/:id/undo', c => imports.undo(c.user, c.params.id));
route('GET', '/api/imports', c => ({ items: imports.batches(c.user) }));

/* ----- Báo cáo, nhật ký, người dùng, thông báo (SCR12–SCR14) ----- */
route('GET', '/api/reports/overview', c => admin.report(c.user));
route('GET', '/api/reports/products.csv', c => ({ __raw: { status: 200, csv: admin.reportCsv(c.user), filename: 'bao_cao_san_pham.csv' } }));
route('GET', '/api/reports/:kind', c => admin.reportKind(c.user, c.params.kind, c.query));
route('GET', '/api/reports/:kind/export.xlsx', c => {
  const r = exportsJob.requestExport(c.user, c.params.kind, c.query);
  if (r.sync) return { __raw: { status: 200, buffer: r.buffer, filename: `bao_cao_${c.params.kind}.xlsx` } };
  return { queued: true, jobId: r.jobId };
});
route('GET', '/api/exports', c => ({ items: exportsJob.myJobs(c.user) }));
route('GET', '/api/exports/:id/download', c => { const f = exportsJob.download(c.user, c.params.id); return { __raw: { status: 200, file: f.path, filename: f.filename } }; });
route('GET', '/api/catalog/groups', c => admin.listGroups(c.user));
route('PUT', '/api/catalog/groups/:code', c => admin.setGroupActive(c.user, c.params.code, !!c.body.active));
route('GET', '/api/catalog/:kind', c => admin.listCatalog(c.params.kind));
route('PUT', '/api/catalog/:kind/:code', c => admin.setCatalogActive(c.user, c.params.kind, c.params.code, !!c.body.active));
route('GET', '/api/audit', c => admin.auditList(c.user, c.query));
route('GET', '/api/audit.csv', c => ({ __raw: { status: 200, csv: admin.auditCsv(c.user, c.query), filename: 'nhat_ky.csv' } }));
route('GET', '/api/users', c => admin.users(c.user, c.query));
route('GET', '/api/users/:id', c => admin.userDetail(c.user, c.params.id));
route('POST', '/api/users/:id/roles', c => admin.grantRole(c.user, c.params.id, c.body));
route('DELETE', '/api/users/:id/roles/:gid', c => admin.revokeRole(c.user, c.params.id, +c.params.gid, c.body.reason));
route('PUT', '/api/users/:id/perms/:perm', c => admin.setPerm(c.user, c.params.id, c.params.perm, !!c.body.on));
route('PUT', '/api/users/:id/status', c => admin.setStatus(c.user, c.params.id, c.body.status));
route('GET', '/api/notifications', c => admin.notifications(c.user, c.query));
route('POST', '/api/notifications/read-all', c => admin.readAll(c.user));
route('POST', '/api/notifications/:id/open', c => admin.readNotif(c.user, c.params.id));
route('PUT', '/api/notifications/prefs/:type', c => admin.setPref(c.user, c.params.type, !!c.body.enabled));
route('GET', '/api/bootstrap', c => snapshot.snapshot(c.user));
// Chỉ khi chạy chế độ demo (AUTH_MODE=dev và có APP_NOW): tua đồng hồ hệ thống thêm 1 ngày để thử các luồng hết hạn
route('POST', '/api/dev/advance-day', c => {
  if (cfg.authMode !== 'dev' || !process.env.APP_NOW) throw forbidden('Chỉ dùng được ở chế độ demo.');
  process.env.APP_NOW = new Date(clock.now().getTime() + 864e5).toISOString();
  db.run('UPDATE sessions SET last_seen=?, expires_at=?', process.env.APP_NOW, new Date(clock.now().getTime() + cfg.sessionAbsMs).toISOString());   // giữ phiên đăng nhập khi tua đồng hồ demo
  return { now: process.env.APP_NOW, jobs: jobs.tick() };
});
route('POST', '/api/admin/run-jobs', c => { if (!c.user.hasRole('it')) throw forbidden(); return jobs.tick(); });

module.exports = { match(method, pathname) {
  for (const r of R) { if (r.m !== method) continue; const m = r.re.exec(pathname); if (m) return { r, params: Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) }; }
  return null;
}, pathExists: p => R.some(r => r.re.test(p)) };

'use strict';
const db = require('../db');
const clock = require('../clock');
const cfg = require('../config');
const audit = require('./audit');
const auth = require('../auth');
const stock = require('./stock');
const { bad, conflict, forbidden, notFound, jparse, parseDate, fmtDate } = require('../util');

const ROLES = ['lookup', 'entry', 'checker', 'approver', 'stock', 'lead', 'it'];
const PERMS = ['commission', 'stockDetail', 'restricted', 'export', 'proprietary', 'reserve', 'transfer', 'import', 'policyAuthor', 'pause', 'report', 'auditlog'];
// Cặp vai trò không được đồng thời (tách bạch người lập – kiểm tra – duyệt)
const CONFLICT = { entry: ['checker', 'approver'], checker: ['entry'], approver: ['entry'] };

const roleView = r => ({ id: r.id, role: r.role, scope: jparse(r.scope, []), from: r.valid_from, to: r.valid_to, basis: r.basis, revoked: !!r.revoked_at, revokedAt: r.revoked_at });
function userView(u, detail) {
  const o = { id: u.id, hrCode: u.hr_code, name: u.name, email: u.email, dept: u.dept, title: u.title, status: u.status,
    roles: db.all('SELECT role FROM user_roles WHERE user_id=? AND revoked_at IS NULL', u.id).map(r => r.role) };
  if (detail) { o.roleGrants = db.all('SELECT * FROM user_roles WHERE user_id=? ORDER BY id', u.id).map(roleView); o.perms = db.all('SELECT perm FROM user_perms WHERE user_id=?', u.id).map(r => r.perm); }
  return o;
}
function users(user, q = {}) {
  if (!user.hasRole('it', 'lead')) throw forbidden();
  const k = (q.q || '').toLowerCase();
  return { items: db.all('SELECT * FROM users ORDER BY hr_code').filter(u => !k || (u.name + u.hr_code + u.email).toLowerCase().includes(k)).map(u => userView(u)) };
}
function userDetail(user, id) { if (!user.hasRole('it', 'lead')) throw forbidden(); const u = db.get('SELECT * FROM users WHERE id=?', id); if (!u) throw notFound(); return userView(u, true); }
// Chỉ IT thay đổi quyền; không tự đổi quyền của chính mình (SCR13-BR02)
function gate(actor, targetId) {
  if (!actor.hasRole('it')) throw forbidden('Chỉ Quản trị hệ thống IT được thay đổi quyền (theo phiếu yêu cầu).');
  if (actor.id === targetId) throw forbidden('Bạn không thể thay đổi quyền của chính mình.');
  const u = db.get('SELECT * FROM users WHERE id=?', targetId); if (!u) throw notFound(); return u;
}
// Kiểm tra vai trò xung đột, phạm vi và hạn ủy quyền trước khi ghi lần cấp quyền và căn cứ.
function grantRole(actor, targetId, { role, scope, to, basis }) {
  const u = gate(actor, targetId);
  if (!ROLES.includes(role)) throw bad('Vai trò không hợp lệ.');
  if (!basis || !String(basis).trim()) throw bad('Vui lòng nhập căn cứ hoặc số phiếu yêu cầu.');
  return db.tx(() => {
    const cur = db.all('SELECT role FROM user_roles WHERE user_id=? AND revoked_at IS NULL', targetId).map(r => r.role);
    if (cur.includes(role)) throw conflict('Người dùng đã có vai trò này.');
    if ((CONFLICT[role] || []).some(x => cur.includes(x))) throw conflict('Không cấp được: vi phạm nguyên tắc tách bạch người lập – kiểm tra – duyệt.');
    let validTo = null; if (to) { const d = parseDate(to); if (!d || d < clock.dayStart(clock.now())) throw bad('Ngày hết hạn không hợp lệ.'); validTo = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString(); }
    const sc = Array.isArray(scope) ? scope : (db.get('SELECT scope FROM user_roles WHERE user_id=? AND revoked_at IS NULL', targetId) ? jparse(db.get('SELECT scope FROM user_roles WHERE user_id=? AND revoked_at IS NULL', targetId).scope, []) : [u.dept]);
    db.run('INSERT INTO user_roles(user_id,role,scope,valid_from,valid_to,basis) VALUES(?,?,?,?,?,?)', targetId, role, JSON.stringify(sc), clock.iso(clock.now()), validTo, String(basis).trim());
    audit.log(actor.id, 'Cấp vai trò', u.name, '—', role, basis);
    audit.notify({ type: 'system', title: 'Bạn được cấp vai trò mới', body: role, route: ['scr13', null], to: [targetId], actor: actor.id });
    return userView(db.get('SELECT * FROM users WHERE id=?', targetId), true);
  });
}
function revokeRole(actor, targetId, grantId, reason) {
  const u = gate(actor, targetId);
  return db.tx(() => { const g = db.get('SELECT * FROM user_roles WHERE id=? AND user_id=?', grantId, targetId); if (!g) throw notFound(); if (g.revoked_at) return userView(u, true);
    db.run('UPDATE user_roles SET revoked_at=?, revoked_reason=? WHERE id=?', clock.iso(clock.now()), reason || 'Thu hồi thủ công', grantId); auth.destroyUserSessions(targetId);
    audit.log(actor.id, 'Thu hồi vai trò', u.name, g.role, 'Đã thu hồi', reason || 'Thao tác thủ công'); return userView(u, true); });
}
function setPerm(actor, targetId, perm, on) {
  const u = gate(actor, targetId); if (!PERMS.includes(perm)) throw bad('Quyền không hợp lệ.');
  return db.tx(() => { const has = !!db.get('SELECT 1 x FROM user_perms WHERE user_id=? AND perm=?', targetId, perm);
    if (on && !has) db.run('INSERT INTO user_perms(user_id,perm) VALUES(?,?)', targetId, perm); if (!on && has) db.run('DELETE FROM user_perms WHERE user_id=? AND perm=?', targetId, perm);
    if (on !== has) audit.log(actor.id, 'Đổi quyền nhạy cảm', u.name, has ? 'Có' : 'Không', on ? 'Có' : 'Không', perm); return userView(u, true); });
}
function setStatus(actor, targetId, status) {
  const u = gate(actor, targetId); if (!['active', 'locked'].includes(status)) throw bad('Trạng thái không hợp lệ.');
  db.run('UPDATE users SET status=? WHERE id=?', status, targetId); if (status === 'locked') auth.destroyUserSessions(targetId);
  audit.log(actor.id, status === 'locked' ? 'Khóa tài khoản' : 'Mở khóa tài khoản', u.name, u.status, status, ''); return userView(db.get('SELECT * FROM users WHERE id=?', targetId), true);
}

/* ---------- Nhật ký hệ thống (bất biến, chỉ đọc) ---------- */
function auditList(user, q = {}) {
  if (!(user.can('auditlog') || user.hasRole('lead'))) throw forbidden();
  const w = [], p = [];
  if (q.from) { const d = parseDate(q.from); if (!d) throw bad('Ngày bắt đầu không hợp lệ.'); w.push('at>=?'); p.push(d.toISOString()); }
  if (q.to) { const d = parseDate(q.to); if (!d) throw bad('Ngày kết thúc không hợp lệ.'); w.push('at<=?'); p.push(clock.dayEnd(d).toISOString()); }
  if (q.from && q.to && parseDate(q.to) < parseDate(q.from)) throw bad('Khoảng thời gian không hợp lệ: ngày kết thúc trước ngày bắt đầu.');
  if (q.action) { w.push('action=?'); p.push(q.action); } if (q.user) { w.push('user_id=?'); p.push(q.user); } if (q.object) { w.push('object LIKE ?'); p.push('%' + q.object + '%'); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : ''; const size = Math.min(500, +q.size || 50), page = Math.max(1, +q.page || 1);
  const total = db.get(`SELECT COUNT(*) c FROM audit_log ${where}`, ...p).c;
  const items = db.all(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...p, size, (page - 1) * size).map(r => ({ id: r.id, at: r.at, userId: r.user_id, userName: audit.userName(r.user_id), action: r.action, object: r.object, before: r.before, after: r.after, basis: r.basis }));
  return { total, page, size, items };
}
function auditCsv(user, q) {
  if (!user.can('export')) throw forbidden('Bạn chưa được cấp quyền xuất dữ liệu.');
  const r = auditList(user, { ...q, size: 500, page: 1 }); audit.log(user.id, 'Xuất nhật ký', 'Nhật ký hệ thống', '—', r.items.length + ' dòng', JSON.stringify(q || {}));
  return toCsv([['Thời điểm', 'Người', 'Hành động', 'Đối tượng', 'Trước', 'Sau', 'Căn cứ'], ...r.items.map(x => [x.at, x.userName, x.action, x.object, x.before, x.after, x.basis])]);
}
const toCsv = rows => '﻿' + rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\r\n');

/* ---------- Báo cáo vận hành ---------- */
function report(user) {
  if (!(user.hasRole('checker', 'approver', 'lead', 'it', 'stock') || user.can('report'))) throw forbidden();
  const P = require('./products'); const ps = db.all("SELECT * FROM products WHERE state!='cancelled'").map(P.full).filter(p => (!p.nodist || user.can('proprietary')) && (user.hasRole('lead', 'it') || user.inScope(p.dept)));
  const pub = ps.filter(p => p.state === 'published');
  const byDept = {}; pub.forEach(p => { byDept[p.dept] = (byDept[p.dept] || 0) + 1; });
  const totals = {}; db.all('SELECT l.* FROM lots l JOIN products p ON p.id=l.product_id').filter(l => ps.some(p => p.id === l.product_id)).forEach(l => { const t = totals[l.unit] ||= { limit: 0, distributed: 0, hold: 0 }; t.limit += l.limit_m / 1000; t.distributed += l.dist_m / 1000; t.hold += l.hold_m / 1000; });
  Object.values(totals).forEach(t => { t.available = Math.round((t.limit - t.distributed - t.hold) * 1000) / 1000; });
  const now = clock.now(); const soon = pub.filter(p => p.close && new Date(p.close) > now && (new Date(p.close) - now) / 864e5 <= cfg.biz.expiringDays).map(p => ({ id: p.id, name: p.name, close: p.close }));
  const stale = db.all('SELECT l.product_id, l.lot_id, l.updated_at FROM lots l').filter(l => ps.some(p => p.id === l.product_id) && (now - new Date(l.updated_at)) / 36e5 > cfg.biz.staleHours);
  return { scope: user.hasRole('lead', 'it') ? 'all' : [...user.scope], publishedByDept: byDept, publishedCount: pub.length,
    openDossiers: db.get("SELECT COUNT(*) c FROM dossiers WHERE step IN ('checking','approving')").c, paused: pub.filter(p => p.distOverride === 'paused').map(p => ({ id: p.id, name: p.name })),
    stockByUnit: totals, expiringSoon: soon, staleLots: stale.map(l => ({ productId: l.product_id, lotId: l.lot_id, updatedAt: l.updated_at })) };
}
function reportCsv(user) {
  if (!user.can('export')) throw forbidden('Bạn chưa được cấp quyền xuất dữ liệu.');
  const P = require('./products'); const rows = [['Mã', 'Tên', 'Phòng', 'Trạng thái', 'Mở bán', 'Đóng bán']];
  db.all("SELECT * FROM products WHERE state!='cancelled'").map(P.full).filter(p => P.visible(user, p)).forEach(p => rows.push([p.id, p.name, p.dept, P.states(p, stock.lots(p.id)).approval, fmtDate(p.open), p.close ? fmtDate(p.close) : '']));
  audit.log(user.id, 'Xuất báo cáo', 'Sản phẩm', '—', (rows.length - 1) + ' dòng', 'Bộ lọc mặc định'); return toCsv(rows);
}

/* ---------- 6 báo cáo chuẩn (SCR12-AC01..04): danh mục theo phòng, tình trạng duyệt, sắp hết hiệu lực, nguồn hàng, lịch sử chính sách, nhật ký ---------- */
const REPORT_KINDS = { dept: 'Danh mục theo phòng', approval: 'Tình trạng duyệt', expiring: 'Sắp hết hiệu lực', stock: 'Nguồn hàng', policy: 'Lịch sử chính sách' };
// Định dạng các báo cáo theo từng nhóm nghiệp vụ. Phạm vi phòng và quyền chi tiết được áp dụng trước khi
// xuất dữ liệu.
function reportKind(user, kind, q = {}) {
  if (!REPORT_KINDS[kind]) throw notFound('Loại báo cáo không hợp lệ (dept | approval | expiring | stock | policy).');
  if (!(user.hasRole('checker', 'approver', 'lead', 'it', 'stock') || user.can('report'))) throw forbidden();
  if (q.from && q.to) { const a = parseDate(q.from), b = parseDate(q.to); if (a && b) { if (b < a) throw bad('Ngày kết thúc không được trước ngày bắt đầu.'); if ((b - a) / 864e5 > 366) throw bad('Khoảng thời gian tối đa 12 tháng mỗi lần xem.'); } }
  const P = require('./products'); const inView = p => (!p.nodist || user.can('proprietary')) && (user.hasRole('lead', 'it') || user.inScope(p.dept));
  if (kind === 'dept') {
    const ps = db.all("SELECT * FROM products WHERE state!='cancelled'").map(P.full).filter(inView);
    const by = {}; ps.forEach(p => { const g = by[p.dept] ||= { dept: p.dept, published: 0, draft: 0, paused: 0 };
      if (p.state === 'published') { g.published++; if (p.distOverride === 'paused') g.paused++; } else if (['draft', 'checking', 'returned'].includes(p.state)) g.draft++; });
    return { columns: ['Phòng', 'Đang công bố', 'Nháp / đang xử lý', 'Tạm dừng'], rows: Object.values(by).map(g => [g.dept, g.published, g.draft, g.paused]) };
  }
  if (kind === 'approval') {
    const now = clock.now();
    const rows = db.all('SELECT * FROM dossiers ORDER BY created_at DESC').filter(d => user.hasRole('lead', 'it') || user.inScope(d.dept));
    return { columns: ['Mã hồ sơ', 'Loại', 'Phòng', 'Bước', 'Gửi lúc', 'Quá hạn'], rows: rows.map(d => [d.id, d.type, d.dept, d.step,
      fmtDate(d.created_at), ['checking', 'approving'].includes(d.step) && now > clock.addWorkdays(new Date(d.created_at), cfg.biz.slaWorkdays) ? 'Có' : 'Không']) };
  }
  if (kind === 'expiring') {
    const now = clock.now();
    const ps = db.all("SELECT * FROM products WHERE state='published'").map(P.full).filter(p => inView(p) && p.close && new Date(p.close) > now && (new Date(p.close) - now) / 864e5 <= cfg.biz.expiringDays);
    return { columns: ['Mã', 'Tên', 'Phòng', 'Đóng bán'], rows: ps.map(p => [p.id, p.name, p.dept, fmtDate(p.close)]) };
  }
  if (kind === 'stock') {
    const detail = user.canSeeStockDetail();
    const rows = db.all('SELECT l.*, p.dept, p.nodist FROM lots l JOIN products p ON p.id=l.product_id').filter(l => (user.hasRole('lead', 'it') || user.inScope(l.dept)) && (!l.nodist || user.can('proprietary')));
    return detail
      ? { columns: ['Sản phẩm', 'Lô', 'Đơn vị', 'Hạn mức', 'Đã PP', 'Giữ chỗ', 'Khả dụng'], rows: rows.map(l => [l.product_id, l.lot_id, l.unit, stock.fromMilli(l.limit_m), stock.fromMilli(l.dist_m), stock.fromMilli(l.hold_m), stock.fromMilli(stock.avail(l))]) }
      : { columns: ['Sản phẩm', 'Lô', 'Đơn vị', 'Khả dụng'], rows: rows.map(l => [l.product_id, l.lot_id, l.unit, stock.fromMilli(stock.avail(l))]) };
  }
  if (kind === 'policy') {
    const items = require('./policies').list(user, { all: 1 }).items;
    return { columns: ['Mã', 'Phiên bản', 'Trạng thái', 'Hiệu lực từ', 'Đến', 'Người duyệt'], rows: items.map(p => [p.id, p.ver, p.state, fmtDate(p.from), p.to ? fmtDate(p.to) : '', p.approver || '']) };
  }
}
/* ---------- Danh mục cấu hình: nhóm hiển thị, loại sản phẩm, đơn vị tính, phòng, kênh (FR09, SCR13-BR05/AC04) ----------
   "Kỳ hạn" chưa đưa vào đây: hiện là văn bản tự do theo từng sản phẩm, không chọn từ danh sách cố định.
   "Đầu mối" không phải danh mục riêng: là người dùng thật, đã quản lý qua chính màn hình Người dùng & phân quyền này. */
const CATALOG_KINDS = ['group', 'type', 'unit', 'dept', 'channel'];
function listGroups() { return db.all('SELECT * FROM catalog_groups ORDER BY code').map(g => ({ code: g.code, name: g.name, active: !!g.active })); }
function setGroupActive(actor, code, active) {
  if (!actor.hasRole('it')) throw forbidden('Chỉ Quản trị hệ thống IT được sửa danh mục cấu hình.');
  const g = db.get('SELECT * FROM catalog_groups WHERE code=?', code); if (!g) throw notFound('Không tìm thấy mã danh mục.');
  db.run('UPDATE catalog_groups SET active=? WHERE code=?', active ? 1 : 0, code);
  audit.log(actor.id, active ? 'Kích hoạt nhóm hiển thị' : 'Ngừng sử dụng nhóm hiển thị', g.name, g.active ? 'Đang dùng' : 'Ngừng dùng', active ? 'Đang dùng' : 'Ngừng dùng', '');
  return listGroups();
}
function listCatalog(kind) {
  if (!CATALOG_KINDS.includes(kind)) throw notFound('Loại danh mục không hợp lệ.');
  if (kind === 'group') return listGroups();
  return db.all('SELECT * FROM catalog_items WHERE kind=? ORDER BY code', kind).map(g => ({ code: g.code, name: g.name, active: !!g.active }));
}
function setCatalogActive(actor, kind, code, active) {
  if (kind === 'group') return setGroupActive(actor, code, active);
  if (!CATALOG_KINDS.includes(kind)) throw notFound('Loại danh mục không hợp lệ.');
  if (!actor.hasRole('it')) throw forbidden('Chỉ Quản trị hệ thống IT được sửa danh mục cấu hình.');
  const g = db.get('SELECT * FROM catalog_items WHERE kind=? AND code=?', kind, code); if (!g) throw notFound('Không tìm thấy mã danh mục.');
  db.run('UPDATE catalog_items SET active=? WHERE kind=? AND code=?', active ? 1 : 0, kind, code);
  audit.log(actor.id, active ? 'Kích hoạt mục danh mục' : 'Ngừng sử dụng mục danh mục', `${kind}:${g.name}`, g.active ? 'Đang dùng' : 'Ngừng dùng', active ? 'Đang dùng' : 'Ngừng dùng', '');
  return listCatalog(kind);
}

/* ---------- Thông báo ---------- */
const LOCKED = ['approval', 'urgent', 'returned'];
const NTYPES = ['approval', 'urgent', 'returned', 'stock', 'effective', 'system'];
function notifications(user, q = {}) {
  const prefs = Object.fromEntries(db.all('SELECT type,enabled FROM notif_prefs WHERE user_id=?', user.id).map(r => [r.type, !!r.enabled]));
  let rows = db.all(`SELECT n.*, r.read_at FROM notifications n JOIN notification_recipients r ON r.notif_id=n.id WHERE r.user_id=? ORDER BY n.urgent DESC, n.at DESC`, user.id)
    .filter(n => LOCKED.includes(n.type) || prefs[n.type] !== false);
  if (q.type) rows = rows.filter(n => n.type === q.type); if (q.unread === '1') rows = rows.filter(n => !n.read_at);
  return { unread: rows.filter(n => !n.read_at).length, items: rows.map(n => ({ id: n.id, type: n.type, urgent: !!n.urgent, title: n.title, body: n.body, route: jparse(n.route), at: n.at, read: !!n.read_at })), prefs: Object.fromEntries(NTYPES.map(t => [t, { enabled: LOCKED.includes(t) || prefs[t] !== false, locked: LOCKED.includes(t) }])) };
}
function readNotif(user, id) {
  const n = db.get('SELECT n.*, r.read_at FROM notifications n JOIN notification_recipients r ON r.notif_id=n.id WHERE n.id=? AND r.user_id=?', id, user.id); if (!n) throw notFound();
  db.run('UPDATE notification_recipients SET read_at=COALESCE(read_at,?) WHERE notif_id=? AND user_id=?', clock.iso(clock.now()), id, user.id);
  // SCR14-V01/V02: nội dung đích không còn quyền xem hoặc không tồn tại
  const route = jparse(n.route); let accessible = true, message = null;
  if (route && route[0] === 'scr04') { try { require('./products').get(user, route[1]); } catch { accessible = false; message = 'Bạn không còn quyền xem nội dung này hoặc nội dung không còn tồn tại.'; } }
  const menu = require('../rbac').menuFor(user); if (route && route[0] && menu[route[0]] === false) { accessible = false; message = 'Bạn không còn quyền xem nội dung này.'; }
  return { id, route, accessible, message };
}
const readAll = user => { db.run('UPDATE notification_recipients SET read_at=? WHERE user_id=? AND read_at IS NULL', clock.iso(clock.now()), user.id); return { ok: true }; };
function setPref(user, type, enabled) { if (!NTYPES.includes(type)) throw bad('Loại thông báo không hợp lệ.'); if (LOCKED.includes(type)) throw forbidden('Loại thông báo bắt buộc không thể tắt.'); db.run('INSERT INTO notif_prefs(user_id,type,enabled) VALUES(?,?,?) ON CONFLICT(user_id,type) DO UPDATE SET enabled=excluded.enabled', user.id, type, enabled ? 1 : 0); return notifications(user).prefs; }
module.exports = { users, userDetail, grantRole, revokeRole, setPerm, setStatus, auditList, auditCsv, report, reportCsv, reportKind, listGroups, setGroupActive, listCatalog, setCatalogActive, notifications, readNotif, readAll, setPref, toCsv, ROLES, PERMS };

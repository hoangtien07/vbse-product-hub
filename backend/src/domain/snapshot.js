'use strict';
// Ảnh chụp dữ liệu theo đúng cấu trúc mà giao diện đang dùng (PRODUCTS, DOSSIERS, ...), đã che theo quyền của người gọi.
// Giao diện nạp một lần khi đăng nhập và sau mỗi thao tác ghi; mọi quy tắc nghiệp vụ và phân quyền vẫn do máy chủ quyết định.
const db = require('../db');
const clock = require('../clock');
const rbac = require('../rbac');
const stock = require('./stock');
const products = require('./products');
const audit = require('./audit');
const policies = require('./policies');
const exportsDomain = require('./exports');
const { jparse, fmtDate } = require('../util');

const ALL_DEPTS = ['KDV', 'TVTCDN', 'MG', 'DT', 'TD'];
const MASK_COMMISSION = ['commission', 'frame', 'policy'];

function lotsOf(user, p, lotRows) {
  const toFe = l => ({ id: l.lot_id, unit: l.unit, limit: stock.fromMilli(l.limit_m), dist: stock.fromMilli(l.dist_m), hold: stock.fromMilli(l.hold_m), updated: l.updated_at });
  if (user.canSeeStockDetail()) return lotRows.map(toFe);
  // Người không có quyền xem chi tiết chỉ thấy tồn khả dụng: gửi dạng hạn mức = khả dụng, đã phân phối = giữ chỗ = 0
  return lotRows.map(l => ({ id: l.lot_id, unit: l.unit, limit: stock.fromMilli(stock.avail(l)), dist: 0, hold: 0, updated: l.updated_at }));
}

function productView(user, p, lotRows, fileSizes) {
  const editor = user.inScope(p.dept) && user.hasRole('entry', 'checker', 'approver');
  const { updatedAt, createdBy, dossierId, lotsDraft, ...rest } = p;
  const out = { ...rest, updated: updatedAt, creator: createdBy, dossier: dossierId, savedAt: updatedAt, savedOnce: true };
  out.ver = p.version > 0 && p.state === 'published' ? 'v' + p.version : p.version > 0 ? 'v' + p.version : 'v0.' + p.rev;
  out.riskText = (p.risks || []).join('\n'); out.editOf = null;
  out.lots = p.state === 'published' || p.state === 'approved' ? lotsOf(user, p, lotRows)
    : (lotsDraft || []).map(l => ({ id: l.id, unit: l.unit, limit: l.limit, dist: 0, hold: 0, updated: updatedAt }));
  out.docs = (p.docs || []).filter(d => (editor || d.scan === 'ok') && (d.sec !== 'restricted' || user.can('restricted')))
    .map(d => ({ ...d, size: fileSizes[d.id] ?? d.size ?? 0 }));
  if (!user.canSeeCommission()) for (const k of MASK_COMMISSION) delete out[k];
  if (!editor) { delete out.history; out.history = []; out.editDraft = null; }
  return out;
}

// Dựng dữ liệu khởi tạo cho giao diện từ nhiều nhóm nghiệp vụ. Áp dụng vai trò, quyền riêng và phạm vi
// trước khi đưa từng nhóm dữ liệu vào kết quả.
function snapshot(user) {
  const now = clock.now();
  const sizes = Object.fromEntries(db.all('SELECT id,size FROM files').map(f => [f.id, f.size]));
  const lotsBy = {}; for (const l of db.all('SELECT * FROM lots ORDER BY lot_id')) (lotsBy[l.product_id] ||= []).push(l);

  const prods = [], drafts = [];
  for (const row of db.all("SELECT * FROM products WHERE state!='cancelled'")) {
    const p = products.full(row); if (!products.visible(user, p)) continue;
    const v = productView(user, p, lotsBy[p.id] || [], sizes);
    (['draft', 'checking', 'returned'].includes(p.state) ? drafts : prods).push(v);
  }
  prods.sort((a, b) => String(a.id).localeCompare(b.id));

  const isMe = id => id === user.id;
  const seeAllPerms = user.hasRole('it', 'lead');
  const users = db.all('SELECT * FROM users ORDER BY hr_code').map(u => {
    const grants = db.all('SELECT * FROM user_roles WHERE user_id=? AND revoked_at IS NULL', u.id).filter(r => new Date(r.valid_from) <= now && (!r.valid_to || new Date(r.valid_to) > now));
    const scope = [...new Set(grants.flatMap(r => jparse(r.scope, [])))];
    const perms = isMe(u.id) || seeAllPerms ? Object.fromEntries(db.all('SELECT perm FROM user_perms WHERE user_id=?', u.id).map(r => [r.perm, true])) : {};
    return { id: u.id, hr: u.hr_code, name: u.name, email: u.email, dept: u.dept, roles: [...new Set(grants.map(r => r.role))], scope, title: u.title, status: u.status, perms };
  });
  const scopeTxt = (role, scope) => role === 'it' && !scope.length ? 'Hệ thống' : ALL_DEPTS.every(d => scope.includes(d)) ? 'Tất cả phòng' : scope.join(', ');
  const userRoles = {};
  if (seeAllPerms) for (const r of db.all('SELECT * FROM user_roles WHERE revoked_at IS NULL ORDER BY id')) {
    const to = r.valid_to ? fmtDate(new Date(new Date(r.valid_to).getTime() - 864e5)) : '';
    (userRoles[r.user_id] ||= []).push({ gid: r.id, role: r.role, scope: scopeTxt(r.role, jparse(r.scope, [])), from: fmtDate(r.valid_from), to, basis: r.basis });
  }

  const dossiers = user.hasRole('entry', 'checker', 'approver', 'lead')
    ? db.all('SELECT * FROM dossiers ORDER BY created_at DESC').filter(d => user.hasRole('lead') || user.inScope(d.dept) || d.by_user === user.id).map(d => ({
      id: d.id, type: d.type, objType: d.obj_type, objId: d.obj_id, objVer: d.obj_ver, title: d.title, dept: d.dept, by: d.by_user, at: d.created_at, step: d.step,
      effective: d.effective_at, rev: d.rev, decidedAt: d.decided_at, diff: jparse(d.diff, []), history: jparse(d.history, []), payload: jparse(d.payload, {}) })) : [];

  let pol = [];
  const fe = ({ dossierId, latest, ...p }) => ({ ...p, dossier: dossierId || undefined });
  if (user.hasRole('checker', 'approver', 'lead') || user.can('policyAuthor')) pol = policies.list(user, { all: 1 }).items.map(fe);
  else if (user.canSeeCommission()) {                       // chỉ để dùng công cụ tính hoa hồng: bản đang/sắp hiệu lực hoặc đã hết hạn, không thấy bản nháp/đang duyệt
    const vis = new Set(prods.map(p => p.id));
    pol = db.all('SELECT * FROM policies ORDER BY id, ver DESC').map(policies.rowView).filter(p => ['published', 'approved', 'expired'].includes(p.state) && p.products.some(id => vis.has(id))).map(fe);
  }

  const detail = user.canSeeStockDetail();
  const reservations = db.all('SELECT * FROM reservations ORDER BY created_at DESC, id DESC').filter(r => detail || r.created_by === user.id || r.lead_id === user.id)
    .map(r => ({ id: r.id, pid: r.product_id, lot: r.lot_id, qty: stock.fromMilli(r.qty_m), unit: r.unit, lead: r.lead_id, expires: r.expires_at, status: r.status, ref: r.ref, by: r.created_by, key: r.idem_key }));
  const movements = detail && user.hasRole('stock', 'checker', 'approver', 'lead')
    ? db.all('SELECT * FROM movements ORDER BY id DESC LIMIT 200').map(m => ({ t: m.at, pid: m.product_id, lot: m.lot_id, type: m.type, qty: stock.fromMilli(m.qty_m), basis: m.basis, by: m.by_user })) : [];
  const auditRows = user.can('auditlog') || user.hasRole('lead')
    ? db.all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500').map(a => ({ t: a.at, u: a.user_id, a: a.action, obj: a.object, before: a.before, after: a.after, basis: a.basis })) : [];

  const prefs = Object.fromEntries(db.all('SELECT type,enabled FROM notif_prefs WHERE user_id=?', user.id).map(r => [r.type, !!r.enabled]));
  const LOCKED = ['approval', 'urgent', 'returned'];
  const notifs = db.all('SELECT n.*, r.read_at FROM notifications n JOIN notification_recipients r ON r.notif_id=n.id WHERE r.user_id=? ORDER BY n.at DESC', user.id)
    .filter(n => LOCKED.includes(n.type) || prefs[n.type] !== false)
    .map(n => ({ id: n.id, type: n.type, urgent: !!n.urgent, title: n.title, body: n.body, route: jparse(n.route, null), at: n.at, to: [user.id], read: !!n.read_at }));

  const catalogGroups = db.all('SELECT code,name,active FROM catalog_groups ORDER BY code').map(g => ({ code: g.code, name: g.name, active: !!g.active }));
  const catalogItems = { type: [], unit: [], dept: [], channel: [] };
  for (const g of db.all('SELECT * FROM catalog_items ORDER BY kind, code')) if (catalogItems[g.kind]) catalogItems[g.kind].push({ code: g.code, name: g.name, active: !!g.active });
  const exportJobs = user.can('export') ? exportsDomain.myJobs(user) : [];
  return { now: clock.iso(now), me: rbac.publicUser(user), users, userRoles, products: prods, drafts, policies: pol, dossiers, reservations, movements, audit: auditRows, notifs, prefs, catalogGroups, catalogItems, exportJobs,
    results: policies.savedResults(user) };
}
module.exports = { snapshot };

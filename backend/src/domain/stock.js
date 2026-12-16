'use strict';
const crypto = require('node:crypto');
const cfg = require('../config');
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const { bad, conflict, forbidden, notFound } = require('../util');

const DEC = { 'tỷ đồng': 1, 'triệu đồng': 0, 'đồng': 0, 'cuốn': 0, 'suất': 0 };
// Số thập phân -> phần nghìn (số nguyên). Kiểm tra đúng đơn vị và số chữ số thập phân cho phép.
function toMilli(v, unit) {
  const s = String(v).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) throw bad('Lượng phải là số dương.');
  if (!(unit in DEC)) throw bad('Đơn vị không hợp lệ: ' + unit);
  const dec = (s.split('.')[1] || '').length; if (dec > DEC[unit]) throw bad(`Đơn vị ${unit} chỉ cho phép tối đa ${DEC[unit]} chữ số thập phân.`);
  const m = Math.round(parseFloat(s) * 1000); return m;
}
const fromMilli = m => m / 1000;
const avail = l => l.limit_m - l.dist_m - l.hold_m;                         // BR01
const lotView = l => ({ id: l.lot_id, unit: l.unit, limit: fromMilli(l.limit_m), distributed: fromMilli(l.dist_m), hold: fromMilli(l.hold_m), available: fromMilli(avail(l)), updatedAt: l.updated_at, stale: isStale(l) });
const isStale = l => (clock.now() - new Date(l.updated_at)) / 36e5 > cfg.biz.staleHours;
const lots = pid => db.all('SELECT * FROM lots WHERE product_id=? ORDER BY lot_id', pid);

function getLot(pid, lot) { const l = db.get('SELECT * FROM lots WHERE product_id=? AND lot_id=?', pid, lot); if (!l) throw notFound('Không tìm thấy lô nguồn hàng.'); return l; }
function movement(pid, lot, type, qtyM, basis, by) {
  db.run('INSERT INTO movements(at,product_id,lot_id,type,qty_m,basis,by_user) VALUES(?,?,?,?,?,?,?)', clock.iso(clock.now()), pid, lot, type, qtyM, basis, by);
}
const touch = (pid, lot) => db.run('UPDATE lots SET updated_at=? WHERE product_id=? AND lot_id=?', clock.iso(clock.now()), pid, lot);
const needBasis = b => { if (!b || !String(b).trim()) throw bad('Vui lòng nhập căn cứ phát sinh.'); return String(b).trim().slice(0, 50); };

/* ---------- Phát sinh trực tiếp: Phân phối / Hoàn hủy ---------- */
function addMovement(user, { productId, lotId, type, qty, basis }) {
  if (!user.hasRole('stock')) throw forbidden('Chỉ Cán bộ nguồn hàng được ghi phát sinh.');
  return db.tx(() => {
    const p = db.get('SELECT * FROM products WHERE id=?', productId); if (!p || !user.inScope(p.dept)) throw notFound('Không tìm thấy sản phẩm trong phạm vi.');
    const l = getLot(productId, lotId); const qm = toMilli(qty, l.unit); if (qm <= 0) throw bad('Lượng phải lớn hơn 0.'); basis = needBasis(basis);
    const before = avail(l);
    if (type === 'distribute') { if (p.dist_override === 'paused') throw forbidden('Sản phẩm đang tạm dừng phân phối, không ghi phát sinh phân phối mới.'); if (qm > before) throw bad(`Vượt nguồn hàng khả dụng (còn ${fromMilli(before)} ${l.unit}).`); db.run('UPDATE lots SET dist_m=dist_m+? WHERE product_id=? AND lot_id=?', qm, productId, lotId); movement(productId, lotId, 'Phân phối', qm, basis, user.id); }
    else if (type === 'reverse') { if (qm > l.dist_m) throw bad('Hoàn hủy không được lớn hơn lượng đã phân phối thuần.'); db.run('UPDATE lots SET dist_m=dist_m-? WHERE product_id=? AND lot_id=?', qm, productId, lotId); movement(productId, lotId, 'Hoàn hủy (đảo)', -qm, basis, user.id); }
    else throw bad('Loại phát sinh không hợp lệ (distribute | reverse). Tăng/giảm hạn mức đi qua hồ sơ duyệt.');
    touch(productId, lotId); const a = getLot(productId, lotId);
    audit.log(user.id, 'Ghi phát sinh nguồn hàng', `${productId}/${lotId}`, `Khả dụng ${fromMilli(before)}`, `Khả dụng ${fromMilli(avail(a))}`, `${type} ${qty} • ${basis}`);
    return lotView(a);
  });
}
function confirmLot(user, productId, lotId) {
  if (!user.hasRole('stock')) throw forbidden(); const p = db.get('SELECT dept FROM products WHERE id=?', productId); if (!p || !user.inScope(p.dept)) throw notFound();
  getLot(productId, lotId); touch(productId, lotId); audit.log(user.id, 'Xác nhận số liệu', `${productId}/${lotId}`, '—', 'Đã xác nhận', 'Không có phát sinh mới'); return lotView(getLot(productId, lotId));
}
// Hạn mức: tạo hồ sơ duyệt, chỉ thay đổi số dư khi được duyệt (gọi từ approvals.applyLotLimit)
function applyLimit(dossier, byUser) {
  const { lotId, newLimit, basis } = dossier.payload; const l = getLot(dossier.obj_id, lotId); const nm = toMilli(newLimit, l.unit);
  if (nm < l.dist_m + l.hold_m) throw conflict('Hạn mức sau điều chỉnh nhỏ hơn đã phân phối và đang giữ chỗ — không thể áp dụng.');
  const type = nm > l.limit_m ? 'Tăng hạn mức' : 'Giảm hạn mức';
  db.run('UPDATE lots SET limit_m=?, updated_at=? WHERE product_id=? AND lot_id=?', nm, clock.iso(clock.now()), l.product_id, lotId);
  movement(l.product_id, lotId, type, Math.abs(nm - l.limit_m), basis || dossier.id, byUser);
}

/* ---------- Giữ chỗ ---------- */
const resId = () => 'RS-' + String(100 + db.nextSeq('reservation')).padStart(4, '0');
// Kiểm tra khóa chống lặp và số lượng khả dụng trước khi tăng lượng giữ. Số dư, phiếu và nhật ký được cập
// nhật trong cùng giao dịch.
function createReservation(user, { productId, lotId, qty, expiresAt, leadId, ref, idempotencyKey }) {
  if (!cfg.biz.reserveEnabled) throw forbidden('Giữ chỗ chưa được bật.');
  if (!user.hasRole('stock') && !user.can('reserve')) throw forbidden('Bạn chưa được cấp quyền tạo phiếu giữ chỗ.');
  if (!idempotencyKey) throw bad('Thiếu idempotencyKey (mã yêu cầu chống lặp).');
  return db.tx(() => {
    const dup = db.get('SELECT * FROM reservations WHERE idem_key=?', idempotencyKey);
    if (dup) return { duplicate: true, reservation: resView(dup) };                                  // V07: không tạo phiếu thứ hai
    const p = db.get('SELECT * FROM products WHERE id=?', productId); if (!p || p.state !== 'published' || p.nodist) throw notFound('Sản phẩm không khả dụng để giữ chỗ.');
    if (p.dist_override === 'paused') throw forbidden('Sản phẩm đang tạm dừng phân phối, không tạo được phiếu giữ chỗ mới.');
    const l = getLot(productId, lotId); const qm = toMilli(qty, l.unit); if (qm <= 0) throw bad('Lượng phải lớn hơn 0 và đúng đơn vị của lô.');
    const exp = new Date(expiresAt); const now = clock.now();
    if (isNaN(exp) || exp <= now || clock.workdaysBetween(now, exp) > cfg.biz.reserveMaxWorkdays) throw bad(`Thời hạn giữ chỗ phải sau hiện tại và không quá ${cfg.biz.reserveMaxWorkdays} ngày làm việc.`);
    const lead = db.get("SELECT id FROM users WHERE id=? AND status='active'", leadId); if (!lead) throw bad('Đầu mối bán không hợp lệ.');
    if (cfg.biz.blockStaleReserve && isStale(l)) throw conflict('Số liệu lô đã quá ngưỡng cập nhật. Giữ chỗ mới tạm khóa.');
    if (ref && /\d{9,}/.test(String(ref).replace(/[\s-]/g, ''))) throw bad('Không nhập thông tin định danh khách hàng vào mã tham chiếu.');
    const before = avail(l); if (qm > before) throw bad(`Vượt nguồn hàng khả dụng (còn ${fromMilli(before)} ${l.unit}).`);
    db.run('UPDATE lots SET hold_m=hold_m+? WHERE product_id=? AND lot_id=?', qm, productId, lotId);   // kiểm tra + trừ trong cùng giao dịch
    const id = resId();
    db.run('INSERT INTO reservations(id,product_id,lot_id,qty_m,unit,lead_id,expires_at,status,ref,created_by,idem_key,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      id, productId, lotId, qm, l.unit, leadId, clock.iso(exp), 'holding', ref || null, user.id, idempotencyKey, clock.iso(now));
    audit.log(user.id, 'Tạo phiếu giữ chỗ', id, `Khả dụng ${fromMilli(before)}`, `Khả dụng ${fromMilli(before - qm)}`, `${productId}/${lotId} • ${ref || '—'}`);
    audit.notify({ type: 'stock', title: 'Đã tạo phiếu giữ chỗ', body: `${id}: ${fromMilli(qm)} ${l.unit} (${productId}/${lotId}), hết hạn ${exp.toISOString()}.`, route: ['scr09', null], to: [leadId, ...audit.usersWithRole('stock', p.dept)], actor: user.id });
    return { duplicate: false, reservation: resView(db.get('SELECT * FROM reservations WHERE id=?', id)) };
  });
}
const resView = r => ({ id: r.id, productId: r.product_id, lotId: r.lot_id, qty: fromMilli(r.qty_m), unit: r.unit, leadId: r.lead_id, leadName: audit.userName(r.lead_id), expiresAt: r.expires_at, status: r.status, ref: r.ref, createdBy: r.created_by, createdAt: r.created_at });
function cancelReservation(user, id) {
  return db.tx(() => {
    const r = db.get('SELECT * FROM reservations WHERE id=?', id); if (!r) throw notFound();
    if (r.status !== 'holding') return resView(r);                                                   // idempotent
    if (!user.hasRole('stock') && r.created_by !== user.id) throw forbidden('Chỉ người tạo phiếu hoặc Cán bộ nguồn hàng được hủy.');
    db.run("UPDATE reservations SET status='cancelled' WHERE id=?", id);
    db.run('UPDATE lots SET hold_m=hold_m-? WHERE product_id=? AND lot_id=?', r.qty_m, r.product_id, r.lot_id);
    audit.log(user.id, 'Hủy phiếu giữ chỗ', id, 'Đang giữ', 'Đã hủy', ''); return resView(db.get('SELECT * FROM reservations WHERE id=?', id));
  });
}
// Chuyển giữ chỗ -> phân phối: giữ chỗ giảm, phân phối tăng, khả dụng KHÔNG đổi (không trừ lần hai)
function transferReservation(user, id, { qty, basis }) {
  if (!user.hasRole('stock') || !user.can('transfer')) throw forbidden('Bạn chưa được cấp quyền chuyển giữ chỗ sang phân phối.');
  return db.tx(() => {
    const r = db.get('SELECT * FROM reservations WHERE id=?', id); if (!r) throw notFound();
    if (r.status !== 'holding') throw conflict('Phiếu không còn ở trạng thái đang giữ.');
    const qm = qty == null ? r.qty_m : toMilli(qty, r.unit); if (qm <= 0 || qm > r.qty_m) throw bad('Lượng phải lớn hơn 0 và không vượt lượng đang giữ.');
    basis = needBasis(basis); const before = avail(getLot(r.product_id, r.lot_id));
    db.run('UPDATE lots SET hold_m=hold_m-?, dist_m=dist_m+?, updated_at=? WHERE product_id=? AND lot_id=?', qm, qm, clock.iso(clock.now()), r.product_id, r.lot_id);
    // Nếu chuyển một phần, giữ phần còn lại trên phiếu gốc và ghi một phiếu đã chuyển cho lượng phân phối.
    if (qm === r.qty_m) db.run("UPDATE reservations SET status='transferred' WHERE id=?", id);
    else { db.run('UPDATE reservations SET qty_m=qty_m-? WHERE id=?', qm, id);
      db.run("INSERT INTO reservations(id,product_id,lot_id,qty_m,unit,lead_id,expires_at,status,ref,created_by,idem_key,created_at) VALUES(?,?,?,?,?,?,?,'transferred',?,?,?,?)", resId(), r.product_id, r.lot_id, qm, r.unit, r.lead_id, r.expires_at, r.ref, r.created_by, 'tr-' + crypto.randomUUID(), clock.iso(clock.now())); }
    movement(r.product_id, r.lot_id, 'Giữ chỗ → PP', qm, basis, user.id);
    const a = avail(getLot(r.product_id, r.lot_id));
    audit.log(user.id, 'Chuyển giữ chỗ sang phân phối', id, `Khả dụng ${fromMilli(before)}`, `Khả dụng ${fromMilli(a)}`, basis);
    return lotView(getLot(r.product_id, r.lot_id));
  });
}
// Job: phiếu quá hạn tự giải phóng đúng một lần
function expireReservations() {
  return db.tx(() => {
    const due = db.all("SELECT * FROM reservations WHERE status='holding' AND expires_at<=?", clock.iso(clock.now()));
    for (const r of due) {
      db.run("UPDATE reservations SET status='expired' WHERE id=? AND status='holding'", r.id);
      db.run('UPDATE lots SET hold_m=hold_m-? WHERE product_id=? AND lot_id=?', r.qty_m, r.product_id, r.lot_id);
      audit.log(null, 'Phiếu giữ chỗ hết hạn', r.id, 'Đang giữ', 'Hết hạn', 'Tự giải phóng');
      audit.notify({ type: 'stock', title: 'Phiếu giữ chỗ đã hết hạn', body: `${r.id} đã được tự giải phóng ${fromMilli(r.qty_m)} ${r.unit}.`, route: ['scr09', null], to: [r.created_by, r.lead_id] });
    }
    return due.length;
  });
}
function overview(user) {
  const rows = db.all('SELECT l.*, p.name, p.dept FROM lots l JOIN products p ON p.id=l.product_id WHERE p.state=? AND p.nodist=0', 'published')
    .filter(l => user.inScope(l.dept) || user.hasRole('lead'));
  const detail = user.canSeeStockDetail();
  const totals = {}; rows.forEach(l => { totals[l.unit] = (totals[l.unit] || 0) + avail(l); });
  return {
    lots: detail ? rows.map(l => ({ productId: l.product_id, productName: l.name, dept: l.dept, ...lotView(l) })) : [],
    totalsAvailable: Object.fromEntries(Object.entries(totals).map(([u, v]) => [u, fromMilli(v)])),   // không cộng chung đơn vị khác nhau
    reservations: db.all('SELECT * FROM reservations ORDER BY created_at DESC, id DESC').filter(r => detail || r.created_by === user.id || r.lead_id === user.id).map(resView),
    movements: detail && user.hasRole('stock', 'checker', 'approver', 'lead') ? db.all('SELECT * FROM movements ORDER BY id DESC LIMIT 100').map(m => ({ at: m.at, productId: m.product_id, lotId: m.lot_id, type: m.type, qty: fromMilli(m.qty_m), basis: m.basis, by: audit.userName(m.by_user) })) : [],
  };
}
module.exports = { toMilli, fromMilli, avail, lotView, lots, isStale, addMovement, confirmLot, applyLimit, createReservation, cancelReservation, transferReservation, expireReservations, overview, getLot, DEC };

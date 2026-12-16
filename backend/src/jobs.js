'use strict';
// Tác vụ định kỳ: giải phóng giữ chỗ quá hạn, đưa nội dung đã duyệt vào hiệu lực, thu hồi vai trò hết hạn, cảnh báo sắp hết hiệu lực.
const db = require('./db');
const clock = require('./clock');
const cfg = require('./config');
const audit = require('./domain/audit');
const stock = require('./domain/stock');
const products = require('./domain/products');
const backup = require('./backup');
const { jparse, fmtDate } = require('./util');

// Xử lý các mốc đến hạn dựa trên trạng thái hiện tại. Cùng luồng này được gọi từ timer local, cron và thao
// tác quản trị.
function tick() {
  const out = { reservationsExpired: 0, productsPublished: 0, changesApplied: 0, policiesPublished: 0, rolesRevoked: 0, warned: 0 };
  const now = clock.now(), iso = clock.iso(now);
  out.reservationsExpired = stock.expireReservations();
  db.tx(() => {
    for (const p of db.all("SELECT * FROM products WHERE state='approved' AND effective_at<=?", iso)) { db.run("UPDATE products SET state='published', rev=rev+1 WHERE id=?", p.id); audit.log(null, 'Tự công bố', p.id, 'Đã duyệt chờ hiệu lực', 'Đang công bố', 'Đến mốc hiệu lực'); out.productsPublished++; }
    for (const p of db.all("SELECT * FROM products WHERE pending IS NOT NULL")) { const pend = jparse(p.pending); if (new Date(pend.eff) <= now) { products.applyChange(p.id, pend);
      audit.log(null, 'Phiên bản mới có hiệu lực', p.id, 'Chờ hiệu lực', 'v' + pend.v, 'Đến mốc hiệu lực'); audit.notify({ type: 'effective', title: `${p.name}: phiên bản mới đã có hiệu lực`, body: `v${pend.v} từ ${fmtDate(pend.eff)}`, route: ['scr04', p.id], to: audit.usersInDept(p.dept) }); out.changesApplied++; } }
    for (const c of db.all("SELECT * FROM policies WHERE state='approved' AND from_at<=?", iso)) { db.run("UPDATE policies SET state='published' WHERE id=? AND ver=?", c.id, c.ver); db.run("UPDATE policies SET state='expired' WHERE id=? AND ver<? AND state='published' AND to_at IS NOT NULL AND to_at<?", c.id, c.ver, iso); audit.log(null, 'Chính sách có hiệu lực', `${c.id} v${c.ver}`, 'Đã duyệt chờ hiệu lực', 'Đang hiệu lực', 'Đến mốc hiệu lực'); out.policiesPublished++; }
    db.run("UPDATE policies SET state='expired' WHERE state='published' AND to_at IS NOT NULL AND to_at<?", iso);
    for (const r of db.all('SELECT r.*, u.name FROM user_roles r JOIN users u ON u.id=r.user_id WHERE r.revoked_at IS NULL AND r.valid_to IS NOT NULL AND r.valid_to<=?', iso)) {
      db.run('UPDATE user_roles SET revoked_at=?, revoked_reason=? WHERE id=?', iso, 'Hết hạn (SCR13-BR04)', r.id); audit.log(null, 'Tự thu hồi quyền', r.name, r.role, 'Đã thu hồi', 'Hết hạn lúc 00:00 (SCR13-BR04)');
      audit.notify({ type: 'system', title: 'Vai trò đã hết hạn và được thu hồi', body: `${r.role} của ${r.name}.`, route: ['scr13', null], to: [r.user_id, ...audit.usersWithRole('it')] }); out.rolesRevoked++; }
    // Cảnh báo sản phẩm sắp hết hiệu lực — mỗi sản phẩm một lần
    for (const p of db.all("SELECT * FROM products WHERE state='published' AND close_at IS NOT NULL").map(products.full)) {
      const days = (new Date(p.close) - now) / 864e5; if (days > 0 && days <= cfg.biz.expiringDays && !db.get("SELECT 1 x FROM audit_log WHERE action='Cảnh báo sắp hết hiệu lực' AND object=? AND basis=?", p.id, p.close)) {
        audit.log(null, 'Cảnh báo sắp hết hiệu lực', p.id, '—', '—', p.close); audit.notify({ type: 'effective', title: 'Sản phẩm sắp hết hiệu lực', body: `${p.name} đóng bán ${fmtDate(p.close)} (còn ${Math.ceil(days)} ngày).`, route: ['scr04', p.id], to: audit.usersInDept(p.dept) }); out.warned++; } }
  });
  out.backupFile = backup.runIfDue();   // cuối ngày (theo đồng hồ hệ thống): sao lưu CSDL, ngoài giao dịch ở trên (VACUUM INTO không chạy được trong transaction)
  return out;
}
let timer; const start = (ms = 60e3) => { tick(); timer = setInterval(() => { try { tick(); } catch (e) { console.error('[jobs]', e.message); } }, ms); timer.unref(); };
module.exports = { tick, start, stop: () => clearInterval(timer) };

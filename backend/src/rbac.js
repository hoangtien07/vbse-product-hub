'use strict';
const db = require('./db');
const clock = require('./clock');
const { jparse, forbidden } = require('./util');

// Tải người dùng + vai trò còn hiệu lực + quyền nhạy cảm. Vai trò hết hạn bị loại ngay cả khi job chưa chạy.
function loadUser(userId) {
  const u = db.get('SELECT * FROM users WHERE id=?', userId);
  if (!u || u.status !== 'active') return null;
  const now = clock.now();
  const roles = db.all('SELECT * FROM user_roles WHERE user_id=? AND revoked_at IS NULL', userId)
    .filter(r => new Date(r.valid_from) <= now && (!r.valid_to || new Date(r.valid_to) > now));
  const perms = new Set(db.all('SELECT perm FROM user_perms WHERE user_id=?', userId).map(r => r.perm));
  const scope = new Set(); roles.forEach(r => jparse(r.scope, []).forEach(s => scope.add(s)));
  return {
    id: u.id, hr: u.hr_code, name: u.name, email: u.email, dept: u.dept, title: u.title,
    roles: new Set(roles.map(r => r.role)), perms, scope,
    hasRole(...r) { return r.some(x => this.roles.has(x)); },
    can(p) { return this.perms.has(p); },
    inScope(d) { return this.scope.has(d); },
    canSeeCommission() { return this.perms.has('commission') && !this.roles.has('it'); },
    canSeeStockDetail() { return this.perms.has('stockDetail') || this.hasRole('stock', 'checker', 'approver', 'lead'); },
  };
}
// Chỉ xuất hồ sơ và quyền cần cho giao diện. Thông tin xác thực vẫn ở máy chủ.
const publicUser = u => ({
  id: u.id, hrCode: u.hr, name: u.name, email: u.email, dept: u.dept, title: u.title,
  roles: [...u.roles], perms: [...u.perms], scope: [...u.scope],
  menu: menuFor(u),
});
// Mirror A.canSee của giao diện
function menuFor(u) {
  const notIT = !u.roles.has('it');
  return {
    scr02: notIT, scr03: notIT, scr04: notIT, scr05: notIT, scr06: u.canSeeCommission(),
    scr07: u.hasRole('entry', 'lead'), scr08: u.hasRole('entry', 'checker', 'approver'),
    scr09: u.hasRole('stock', 'checker', 'approver', 'lead') || u.can('reserve'),
    scr10: u.hasRole('checker', 'approver', 'lead') || u.can('policyAuthor'),
    scr11: u.can('import'),
    scr12: u.hasRole('checker', 'approver', 'lead', 'it', 'stock') || u.can('report'),
    scr13: u.hasRole('it', 'lead'), scr14: true, lib: true,
  };
}
const require_ = (cond, msg) => { if (!cond) throw forbidden(msg); };
module.exports = { loadUser, publicUser, menuFor, require: require_ };

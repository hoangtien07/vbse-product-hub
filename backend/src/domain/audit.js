'use strict';
const crypto = require('node:crypto');
const db = require('../db');
const clock = require('../clock');
const { jparse } = require('../util');

const s = v => (v == null ? null : typeof v === 'string' ? v : JSON.stringify(v));
// Nhật ký bất biến (trigger trong schema chặn UPDATE/DELETE)
function log(userId, action, object, before, after, basis) {
  db.run('INSERT INTO audit_log(at,user_id,action,object,before,after,basis) VALUES(?,?,?,?,?,?,?)',
    clock.iso(clock.now()), userId || null, action, String(object), s(before) || '—', s(after) || '—', s(basis) || '');
}
// Mỗi người nhận đúng một thông báo cho mỗi sự kiện; không gửi cho chính người gây ra sự kiện (SCR14-BR02)
function notify({ type = 'system', urgent = false, title, body, route, to, actor }) {
  const uniq = [...new Set(to || [])].filter(x => x && x !== actor);
  if (!uniq.length) return null;
  const id = 'n-' + crypto.randomBytes(5).toString('hex');
  db.run('INSERT INTO notifications(id,type,urgent,title,body,route,at) VALUES(?,?,?,?,?,?,?)',
    id, type, urgent ? 1 : 0, title, body || '', route ? JSON.stringify(route) : null, clock.iso(clock.now()));
  for (const u of uniq) db.run('INSERT OR IGNORE INTO notification_recipients(notif_id,user_id) VALUES(?,?)', id, u);
  return id;
}
// Người dùng đang hoạt động có vai trò (còn hiệu lực) và nằm trong phạm vi phòng
function usersWithRole(role, dept) {
  const now = clock.iso(clock.now());
  return db.all(`SELECT DISTINCT u.id, r.scope FROM users u JOIN user_roles r ON r.user_id=u.id
     WHERE u.status='active' AND r.role=? AND r.revoked_at IS NULL AND r.valid_from<=? AND (r.valid_to IS NULL OR r.valid_to>?)`, role, now, now)
    .filter(x => !dept || jparse(x.scope, []).includes(dept)).map(x => x.id);
}
const usersInDept = dept => db.all(`SELECT DISTINCT u.id, r.scope FROM users u JOIN user_roles r ON r.user_id=u.id
     WHERE u.status='active' AND r.revoked_at IS NULL`).filter(x => jparse(x.scope, []).includes(dept)).map(x => x.id);
const userName = id => { const u = id && db.get('SELECT name FROM users WHERE id=?', id); return u ? u.name : '—'; };
module.exports = { log, notify, usersWithRole, usersInDept, userName };

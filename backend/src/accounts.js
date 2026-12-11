'use strict';
const { randomBytes, scryptSync, timingSafeEqual, randomUUID } = require('node:crypto');
const db = require('./db');
const clock = require('./clock');
const audit = require('./domain/audit');
const { bad, forbidden, conflict, notFound } = require('./util');

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const missing = '00000000000000000000000000000000:' + '0'.repeat(64);

function encode(password) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 512) {
    throw bad('Mật khẩu phải có ít nhất 12 ký tự và tối đa 512 byte.');
  }
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + scryptSync(password, salt, 32, options).toString('hex');
}

function verify(password, hash) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 512) return false;
  if (hash && !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash)) return false;
  const [salt, key] = (hash || missing).split(':');
  const actual = scryptSync(password, Buffer.from(salt, 'hex'), 32, options);
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && Boolean(hash);
}

function insert({ email, name, hr, dept, password }, actor) {
  email = typeof email === 'string' ? email.trim().toLowerCase() : '';
  name = typeof name === 'string' ? name.trim() : '';
  hr = typeof hr === 'string' ? hr.trim() : '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254 ||
      !name || name.length > 150 || !hr || hr.length > 50 ||
      !['IT', 'KDV', 'TVTCDN', 'MG', 'DT', 'TD'].includes(dept)) {
    throw bad('Vui lòng nhập email, họ tên, mã nhân sự và phòng hợp lệ.');
  }
  const hash = encode(password);
  const id = randomUUID();
  db.tx(() => {
    if (db.get('SELECT id FROM users WHERE lower(email)=? OR hr_code=?', email, hr)) {
      throw conflict('Email hoặc mã nhân sự đã tồn tại.');
    }
    const now = clock.iso(clock.now());
    db.run('INSERT INTO users(id,hr_code,name,email,dept,created_at,password_hash) VALUES(?,?,?,?,?,?,?)',
      id, hr, name, email, dept, now, hash);
    if (!actor) {
      db.run("INSERT INTO user_roles(user_id,role,scope,valid_from,basis) VALUES(?,'it','[]',?,'Khởi tạo quản trị')", id, now);
      db.run("INSERT INTO user_perms(user_id,perm) VALUES(?,'auditlog')", id);
    }
    audit.log(actor?.id, 'Tạo người dùng', name, '—', 'Hoạt động', email);
  });
  return { id };
}

function create(actor, input) {
  if (!actor.hasRole('it')) throw forbidden();
  return insert(input, actor);
}

function bootstrap(input) {
  return db.tx(() => {
    if (db.get('SELECT id FROM users LIMIT 1')) throw conflict('CSDL đã có người dùng.');
    return insert({ ...input, dept: 'IT' });
  });
}

function updatePassword(actor, id, password, current) {
  const self = actor.id === id;
  if (!self && !actor.hasRole('it')) throw forbidden();
  const hash = encode(password);
  db.tx(() => {
    const target = db.get('SELECT id,name,password_hash FROM users WHERE id=?', id);
    if (!target) throw notFound();
    if (self && !verify(current, target.password_hash)) throw bad('Mật khẩu hiện tại không đúng.');
    db.run('UPDATE users SET password_hash=?,login_fail_count=0,login_fail_at=NULL,locked_until=NULL WHERE id=?', hash, id);
    db.run('DELETE FROM sessions WHERE user_id=?', id);
    audit.log(actor.id, self ? 'Đổi mật khẩu' : 'Đặt lại mật khẩu', target.name);
  });
  return { ok: true };
}

module.exports = { verify, create, bootstrap, updatePassword };

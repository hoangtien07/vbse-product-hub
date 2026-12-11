'use strict';
// Tạo người dùng (và vai trò, quyền nhạy cảm) trong CSDL. Dùng để tạo tài khoản IT đầu tiên và thêm cán bộ khi chưa có tích hợp danh bạ.
// Ví dụ:
//   node scripts/add-user.js --email it@congty.vn --name "Nguyễn IT" --hr NS0001 --dept IT --role it --perm auditlog
//   node scripts/add-user.js --email a@congty.vn --name "Nguyễn A" --hr NS0101 --dept KDV --role entry --scope KDV --perm commission,import
const db = require('../src/db');
const cfg = require('../src/config');
const audit = require('../src/domain/audit');
const { ROLES, PERMS } = require('../src/domain/admin');

const arg = {}; const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) arg[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const list = v => (v && v !== true ? String(v).split(',').map(s => s.trim()).filter(Boolean) : []);
const fail = m => { console.error('Lỗi: ' + m); process.exit(1); };
if (!arg.email || !arg.name || !arg.dept) fail('Thiếu tham số. Bắt buộc: --email --name --dept. Tùy chọn: --hr --title --role a,b --scope KDV,MG --perm x,y --basis "Căn cứ"');
const roles = list(arg.role), perms = list(arg.perm), DEPTS = ['KDV', 'TVTCDN', 'MG', 'DT', 'TD'];
for (const r of roles) if (!ROLES.includes(r)) fail(`Vai trò không hợp lệ: ${r}. Hợp lệ: ${ROLES.join(', ')}`);
for (const p of perms) if (!PERMS.includes(p)) fail(`Quyền không hợp lệ: ${p}. Hợp lệ: ${PERMS.join(', ')}`);
const scope = arg.scope ? list(arg.scope) : (roles.includes('it') ? [] : roles.some(r => ['lead', 'approver'].includes(r)) ? DEPTS : DEPTS.includes(arg.dept) ? [arg.dept] : []);
for (const s of scope) if (!DEPTS.includes(s)) fail(`Phòng không hợp lệ trong --scope: ${s}`);
if (roles.includes('it') && roles.length > 1) fail('Tài khoản IT không kiêm vai trò nghiệp vụ.');

db.open(); const now = new Date().toISOString();
try {
  db.tx(() => {
    const n = db.get("SELECT COUNT(*) c FROM users").c + 1; const id = arg.id || 'u' + (100 + n); const hr = arg.hr || 'NS' + String(Date.now()).slice(-6);
    db.run('INSERT INTO users(id,hr_code,name,email,dept,title,status,created_at) VALUES(?,?,?,?,?,?,?,?)', id, hr, arg.name, String(arg.email).toLowerCase(), arg.dept, arg.title || '', 'active', now);
    for (const r of roles) db.run('INSERT INTO user_roles(user_id,role,scope,valid_from,valid_to,basis) VALUES(?,?,?,?,?,?)', id, r, JSON.stringify(scope), now, null, arg.basis || 'Tạo bằng scripts/add-user.js');
    for (const p of perms) db.run('INSERT INTO user_perms(user_id,perm) VALUES(?,?)', id, p);
    audit.log(null, 'Tạo người dùng (dòng lệnh)', arg.name, '—', roles.join(', ') || 'chưa có vai trò', arg.email);
    console.log(`Đã tạo ${arg.name} <${arg.email}> • id=${id} • vai trò: ${roles.join(', ') || '(chưa có)'} • phạm vi: ${scope.join(', ') || '—'} • quyền: ${perms.join(', ') || '—'}`);
  });
} catch (e) { fail(/UNIQUE/.test(e.message) ? 'Email hoặc mã nhân sự đã tồn tại.' : e.message); }
db.close();

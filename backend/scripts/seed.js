'use strict';
// Nạp dữ liệu minh họa từ giao diện (../site/assets/data.js) vào CSDL. Chạy: npm run seed [-- --reset]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const cfg = require('../src/config');
const db = require('../src/db');

function loadSeed(file) {
  const sandbox = { window: {}, console }; vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8').replace(/\bwindow\.(\w+)\s*=/g, 'window.$1 =').replace(/^const d =/m, 'var d ='), sandbox);
  return JSON.parse(JSON.stringify(sandbox.window));          // Date -> ISO string
}
const DEFAULT_SEED = [path.resolve(__dirname, '../../site/assets/data.js'), path.resolve(__dirname, '../db/seed-data.js')].find(f => fs.existsSync(f));
function seed({ file = DEFAULT_SEED, reset = false } = {}) {
  const w = loadSeed(file); db.open();
  if (reset) for (const t of ['notification_recipients', 'notifications', 'notif_prefs', 'saved_results', 'policy_products', 'policies', 'reservations', 'lots', 'dossiers', 'products', 'user_perms', 'user_roles', 'sessions', 'import_batches', 'files', 'sequences', 'users']) db.open().exec(`DELETE FROM ${t}`);
  // movements/audit_log bất biến: reset bằng cách xóa file CSDL, không dùng DELETE
  if (db.get('SELECT COUNT(*) c FROM users').c > 0) { console.log('CSDL đã có dữ liệu — bỏ qua (dùng --reset sau khi xóa file CSDL).'); return; }
  const now = new Date().toISOString();
  db.tx(() => {
    for (const u of w.USERS) {
      db.run('INSERT INTO users(id,hr_code,name,email,dept,title,status,created_at) VALUES(?,?,?,?,?,?,?,?)', u.id, u.hr, u.name, u.email, u.dept, u.title, u.status, now);
      for (const [k, v] of Object.entries(u.perms)) if (v) db.run('INSERT INTO user_perms(user_id,perm) VALUES(?,?)', u.id, k);
      for (const g of (w.USER_ROLES[u.id] || [])) {
        const p = s => { if (!s) return null; const [d, m, y] = s.split('/').map(Number); return new Date(y, m - 1, d); };
        const to = p(g.to); db.run('INSERT INTO user_roles(user_id,role,scope,valid_from,valid_to,basis) VALUES(?,?,?,?,?,?)', u.id, g.role, JSON.stringify(u.scope), p(g.from).toISOString(), to ? new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1).toISOString() : null, g.basis);
      }
    }
    if (!w.USERS.some(u => u.id === 'u13')) db.run('INSERT INTO users(id,hr_code,name,email,dept,title,status,created_at) VALUES(?,?,?,?,?,?,?,?)', 'u13', 'NS0501', 'Trần Văn X', 'x.tran@vbse.demo', 'MG', 'Chưa được phân quyền', 'active', now);   // tài khoản chưa có vai trò (SCR01-V06)
    for (const p of w.PRODUCTS) {
      const { id, name, dept, type, state, version, open, close, effective, distOverride, nodist, noLimit, featured, lots, history, updated, pausedAt, pauseReason, ...rest } = p;
      for (const k of ['pending', 'created']) delete rest[k];
      db.run('INSERT INTO products(id,dept,type,name,state,version,open_at,close_at,effective_at,dist_override,pause_reason,paused_at,nodist,no_limit,featured,created_by,data,history,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        id, dept, type, name, state, version || 0, open || null, close || null, effective || null, distOverride || null, pauseReason || null, pausedAt || null, nodist ? 1 : 0, noLimit ? 1 : 0, featured ? 1 : 0, 'u1', JSON.stringify(rest), JSON.stringify(history || []), updated || now);
      for (const l of lots || []) db.run('INSERT INTO lots(product_id,lot_id,unit,limit_m,dist_m,hold_m,updated_at) VALUES(?,?,?,?,?,?,?)', id, l.id, l.unit, Math.round(l.limit * 1000), Math.round(l.dist * 1000), Math.round(l.hold * 1000), l.updated);
    }
    // Nháp đang chờ kiểm tra (AP-0414)
    db.run("INSERT OR IGNORE INTO products(id,dept,type,name,state,version,created_by,no_limit,data,updated_at,dossier_id,open_at) VALUES('QTT-2026-021','KDV','capital','Quỹ thị trường tiền tệ KDV','checking',0,'u1',1,?,?, 'AP-0414', ?)",
      JSON.stringify({ short: 'Quỹ thị trường tiền tệ thanh khoản cao', long: 'Quỹ đầu tư vào công cụ thị trường tiền tệ.', term: 'Từ 1 tháng', minAmt: 10000000, ccy: 'VND', audience: ['Cá nhân', 'Tổ chức'], conditions: 'Có tài khoản chứng khoán.', risks: ['Rủi ro lãi suất; rủi ro thanh khoản của quỹ'], owner: 'Nguyễn Văn A', groups: ['KDV'], docs: [{ id: 'f-seed1', name: 'Bản cáo bạch.pdf', sec: 'public', scan: 'ok', ver: 'v1' }] }), now, new Date(2026, 10, 20).toISOString());
    for (const c of w.POLICIES) {
      const { id, ver, state, from, to, dossier, approver, products, ...rest } = c;
      if (ver > 1 && ['checking', 'approving'].includes(state)) rest.endsPrev = true;   // phiên bản mới kết thúc bản trước (có trong hồ sơ AP-0413)
      db.run('INSERT INTO policies(id,ver,state,from_at,to_at,dossier_id,approver,created_by,data) VALUES(?,?,?,?,?,?,?,?,?)', id, ver, state, from, to || null, dossier || null, approver || null, 'u9', JSON.stringify(rest));
      for (const pid of products) db.run('INSERT INTO policy_products(policy_id,ver,product_id) VALUES(?,?,?)', id, ver, pid);
    }
    for (const d of w.DOSSIERS) {
      const { id, type, objType, objId, objVer, title, dept, by, at, step, effective, rev, diff, history, payload, ...extra } = d;
      db.run('INSERT INTO dossiers(id,type,obj_type,obj_id,obj_ver,title,dept,by_user,created_at,step,effective_at,rev,diff,payload,history,decided_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', id, type, objType, objId, objVer ?? null, title, dept, by, at, step, effective, rev || 1, JSON.stringify(diff || []), JSON.stringify({ ...(payload || {}), ...extra }), JSON.stringify(history || []), step === 'done' ? (history || []).slice(-1)[0]?.at || at : null);
    }
    const seqMax = db.get("SELECT MAX(CAST(SUBSTR(id,4) AS INTEGER)) m FROM dossiers").m || 400; db.run("INSERT OR REPLACE INTO sequences(name,value) VALUES('dossier',?)", seqMax - 400 + 1);
    for (const r of w.RESERVATIONS) db.run('INSERT INTO reservations(id,product_id,lot_id,qty_m,unit,lead_id,expires_at,status,ref,created_by,idem_key,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', r.id, r.pid, r.lot, Math.round(r.qty * 1000), r.unit, r.lead, r.expires, r.status, r.ref, r.by, r.key, now);
    db.run("INSERT OR REPLACE INTO sequences(name,value) VALUES('reservation',20)");
    for (const m of w.MOVEMENTS) db.run('INSERT INTO movements(at,product_id,lot_id,type,qty_m,basis,by_user) VALUES(?,?,?,?,?,?,?)', m.t, m.pid, m.lot, m.type, Math.round(m.qty * 1000), m.basis, m.by);
    for (const a of w.AUDIT) db.run('INSERT INTO audit_log(at,user_id,action,object,before,after,basis) VALUES(?,?,?,?,?,?,?)', a.t, a.u, a.a, a.obj, a.before, a.after, a.basis);
    for (const n of w.NOTIFS) { db.run('INSERT INTO notifications(id,type,urgent,title,body,route,at) VALUES(?,?,?,?,?,?,?)', n.id, n.type, n.urgent ? 1 : 0, n.title, n.body, JSON.stringify(n.route), n.at); for (const u of n.to) db.run('INSERT INTO notification_recipients(notif_id,user_id) VALUES(?,?)', n.id, u); }
    for (const [name, v] of [['product-capital', 12], ['product-service', 5], ['product-book', 5], ['policy-TPDN', 3]]) db.run('INSERT OR IGNORE INTO sequences(name,value) VALUES(?,?)', name, v);
  });
  console.log('Đã nạp dữ liệu minh họa:', ['users', 'products', 'lots', 'policies', 'dossiers', 'reservations', 'audit_log', 'notifications'].map(t => `${t}=${db.get(`SELECT COUNT(*) c FROM ${t}`).c}`).join(' '));
}
if (require.main === module) { seed({ reset: process.argv.includes('--reset') }); db.close(); }
module.exports = { seed };

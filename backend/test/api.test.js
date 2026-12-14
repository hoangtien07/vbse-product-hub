'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot } = require('./helpers');
const commission = require('../src/domain/commission');
const db = require('../src/db');

let T; before(async () => { T = await boot(); }); after(() => T.close());
const NOW = new Date(2026, 10, 10, 17, 30).toISOString(); beforeEach(() => { process.env.APP_NOW = NOW; });
const fx = n => fs.readFileSync(path.join(__dirname, 'fixtures', n)).toString('base64');

test('xác thực: chưa đăng nhập 401, thiếu header CSRF 403, /me trả quyền và menu', async () => {
  assert.equal((await T.client().get('/api/me')).status, 401);
  const c = await T.as('u4'); assert.equal((await c.req('POST', '/api/reservations', {}, { 'x-requested-with': '' })).status, 403);
  const me = await c.get('/api/me'); assert.equal(me.data.name, 'Phạm Thị D'); assert.equal(me.data.menu.scr09, true); assert.equal(me.data.menu.scr13, false);
  assert.equal((await T.as('u8').then(x => x.get('/api/me'))).data.menu.scr02, false);          // IT không có menu nghiệp vụ
});
test('che dữ liệu theo quyền: hoa hồng, nguồn hàng chi tiết, vai trò IT', async () => {
  const withComm = await (await T.as('u5')).get('/api/products/TPDN-2026-007'); assert.ok(withComm.data.commission, 'u5 có quyền hoa hồng');
  const noComm = await (await T.as('u6')).get('/api/products/TPDN-2026-007'); assert.equal(noComm.data.commission, undefined); assert.equal(noComm.data.lots, undefined); assert.ok(noComm.data.stockAvailable);
  assert.equal((await (await T.as('u8')).get('/api/products')).status, 403);
  const calc = await (await T.as('u6')).post('/api/commission/calculate', { productId: 'TPDN-2026-007', value: 10, unit: 'tỷ đồng' }); assert.equal(calc.status, 403);
  assert.equal((await (await T.as('u5')).get('/api/products/TD-2026-001')).status, 404);        // danh mục tự doanh cần quyền riêng
});
test('hoa hồng: 10 tỷ × 0,50% = 50.000.000; bậc thang 7 tỷ = 15.000.000 / 17.500.000', async () => {
  const c = await T.as('u5'); const r = await c.post('/api/commission/calculate', { productId: 'TPDN-2026-007', date: '10/11/2026', value: '10', unit: 'tỷ đồng' });
  assert.equal(r.data.amount, 50000000); assert.equal(r.data.policy.ver, 2);
  const tiers = [{ from: 0, to: 5, rate: 0.2 }, { from: 5, to: null, rate: 0.25 }];
  assert.equal(commission.calc({ kind: 'tiered', tierMode: 'progressive', tiers }, '', 7e9).amount, 15000000);
  assert.equal(commission.calc({ kind: 'tiered', tierMode: 'whole', tiers }, '', 7e9).amount, 17500000);
  const bad = await c.post('/api/commission/calculate', { productId: 'TPDN-2026-007', value: '0', unit: 'tỷ đồng' }); assert.equal(bad.status, 400);
  // SCR06: ô "Giá trị cơ sở" tự phân tách hàng nghìn khi gõ (dấu "."); backend phải bỏ dấu này trước khi tính, không coi là lỗi định dạng
  const grouped = await c.post('/api/commission/calculate', { productId: 'TPDN-2026-007', date: '10/11/2026', value: '7.500.000', unit: 'đồng' });
  const plain = await c.post('/api/commission/calculate', { productId: 'TPDN-2026-007', date: '10/11/2026', value: '7500000', unit: 'đồng' });
  assert.equal(grouped.status, 200, JSON.stringify(grouped.data)); assert.equal(grouped.data.amount, plain.data.amount);
});
test('chính sách hồi tố: hồ sơ duyệt kèm đúng danh sách kết quả hoa hồng đã lưu bị ảnh hưởng (SCR10-AC04)', async () => {
  const u5 = await T.as('u5');
  const saved = await u5.post('/api/commission/calculate', { productId: 'CCTG-2026-009', date: '10/11/2026', value: '10', unit: 'tỷ đồng', save: true });
  assert.equal(saved.status, 200, JSON.stringify(saved.data)); assert.ok(saved.data.savedId);
  const u9 = await T.as('u9');
  const r = await u9.post('/api/policies', { baseId: 'CS-CCTG-01', kind: 'tiered', tierMode: 'progressive', tiers: [{ from: 0, to: 5, rate: 0.2 }, { from: 5, to: null, rate: 0.3 }], from: '01/11/2026', decision: 'QĐ test hồi tố', cond: 'Ghi nhận khi đối chiếu.', retroReason: 'Điều chỉnh hồi tố theo yêu cầu kiểm toán', submit: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const d = await u9.get(`/api/dossiers/${r.data.dossierId}`); assert.equal(d.status, 200);
  const affected = d.data.payload.affectedResults;
  assert.ok(Array.isArray(affected) && affected.length >= 1);
  assert.ok(affected.some(x => x.id === saved.data.savedId), 'kết quả vừa lưu phải xuất hiện trong danh sách ảnh hưởng');
  assert.ok(d.data.diff.some(x => x.f.includes('ảnh hưởng') && x.n.includes(String(affected.length))));
});
test('giữ chỗ: 36 → 31, chống lặp, vượt khả dụng bị chặn, chạy đua không âm', async () => {
  const c = await T.as('u4'); const exp = new Date(2026, 10, 12, 17, 0).toISOString(); const body = { productId: 'TPDN-2026-007', lotId: 'L01', qty: '5,0', expiresAt: exp, leadId: 'u5', ref: 'REF-T-1', idempotencyKey: 'k-1' };
  const a = await c.post('/api/reservations', body); assert.equal(a.status, 200); assert.equal(a.data.duplicate, false);
  const lot = () => c.get('/api/stock').then(r => r.data.lots.find(l => l.productId === 'TPDN-2026-007')); assert.equal((await lot()).available, 31);
  const b = await c.post('/api/reservations', body); assert.equal(b.data.duplicate, true); assert.equal((await lot()).available, 31);
  assert.equal((await c.post('/api/reservations', { ...body, qty: '99', idempotencyKey: 'k-2' })).status, 400);
  const [x, y] = await Promise.all([c.post('/api/reservations', { ...body, qty: '20', idempotencyKey: 'k-3' }), c.post('/api/reservations', { ...body, qty: '20', idempotencyKey: 'k-4' })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 400]); assert.ok((await lot()).available >= 0);
  assert.equal((await c.post('/api/reservations', { ...body, qty: '1,25', idempotencyKey: 'k-5' })).status, 400);   // sai số chữ số thập phân của đơn vị
});
test('chuyển giữ chỗ sang phân phối không trừ lần hai; hạn mức không đổi qua đường tắt', async () => {
  const c = await T.as('u4'); const open = (await c.get('/api/stock')).data.reservations.find(r => r.status === 'holding' && r.productId === 'CCTG-2026-009');
  const before = (await c.get('/api/stock')).data.lots.find(l => l.productId === 'CCTG-2026-009').available;
  assert.equal((await c.post(`/api/reservations/${open.id}/transfer`, { qty: String(open.qty) })).status, 400);       // thiếu căn cứ
  assert.equal((await c.post(`/api/reservations/${open.id}/transfer`, { basis: 'XN-9001' })).status, 200);
  assert.equal((await c.get('/api/stock')).data.lots.find(l => l.productId === 'CCTG-2026-009').available, before);
  assert.equal((await c.post(`/api/reservations/${open.id}/transfer`, { basis: 'XN-9001' })).status, 409);
  const lim = await c.post('/api/stock/limit-change', { productId: 'PE-2026-003', lotId: 'L01', newLimit: '60', basis: 'QĐ 1/2026' }); assert.equal(lim.status, 200);
  assert.equal((await c.get('/api/stock')).data.lots.find(l => l.productId === 'PE-2026-003').limit, 50);               // chưa đổi cho đến khi duyệt
});
test('sản phẩm tạm dừng phân phối: không tạo được phiếu giữ chỗ mới và không ghi phát sinh phân phối mới (SCR04-AC04)', async () => {
  const c = await T.as('u4'); const exp = new Date(2026, 10, 12, 17, 0).toISOString();
  const r = await c.post('/api/reservations', { productId: 'TPKDV-2026-011', lotId: 'L01', qty: '1,0', expiresAt: exp, leadId: 'u5', ref: 'REF-T-9', idempotencyKey: 'k-pause-1' });
  assert.equal(r.status, 403); assert.match(r.data.error, /tạm dừng phân phối/);
  const m = await c.post('/api/stock/movements', { productId: 'TPKDV-2026-011', lotId: 'L01', type: 'distribute', qty: '1,0', basis: 'test' });
  assert.equal(m.status, 403); assert.match(m.data.error, /tạm dừng phân phối/);
  const rev = await c.post('/api/stock/movements', { productId: 'TPKDV-2026-011', lotId: 'L01', type: 'reverse', qty: '1,0', basis: 'test hoàn hủy' });
  assert.equal(rev.status, 200, 'hoàn hủy (đảo) vẫn cho phép khi đang tạm dừng');
});
test('phê duyệt: người lập không tự duyệt, phải đúng bước/phạm vi, kiểm tra rev, idempotent', async () => {
  const u9 = await T.as('u9'), u2 = await T.as('u2'), u3 = await T.as('u3');
  const d = (await u3.get('/api/dossiers/AP-0413')).data; assert.equal(d.step, 'approving');
  assert.equal((await u9.post('/api/dossiers/AP-0413/actions', { action: 'approve', rev: d.rev })).status, 403);        // V03
  assert.equal((await u2.post('/api/dossiers/AP-0413/actions', { action: 'approve', rev: d.rev })).status, 403);        // sai vai trò
  assert.equal((await u3.post('/api/dossiers/AP-0413/actions', { action: 'return', rev: d.rev })).status, 400);        // V01 thiếu lý do
  assert.equal((await u3.post('/api/dossiers/AP-0413/actions', { action: 'approve', rev: d.rev + 5 })).status, 409);   // V02
  const ok = await u3.post('/api/dossiers/AP-0413/actions', { action: 'approve', rev: d.rev }); assert.equal(ok.status, 200); assert.equal(ok.data.dossier.step, 'done');
  const again = await u3.post('/api/dossiers/AP-0413/actions', { action: 'approve', rev: d.rev }); assert.equal(again.data.alreadyProcessed, true);
  const pol = (await u3.get('/api/policies?all=1')).data.items.filter(p => p.id === 'CS-TPDN-03').map(p => p.ver + ':' + p.state); assert.ok(pol.includes('3:approved') && pol.includes('2:published'), pol.join());
  const u5 = await T.as('u5'); const at = date => u5.post('/api/commission/calculate', { productId: 'TPDN-2026-007', date, value: '10', unit: 'tỷ đồng' }).then(r => r.data);
  assert.equal((await at('15/11/2026')).amount, 50000000); assert.equal((await at('05/12/2026')).amount, 45000000);   // v3 áp dụng từ 01/12
  assert.ok(db.get("SELECT 1 x FROM audit_log WHERE action='Duyệt' AND object='CS-TPDN-03'"));
});
test('quy trình sản phẩm mới: nháp → khóa phiên bản → kiểm tra → duyệt → công bố', async () => {
  const u1 = await T.as('u1'); const c = await u1.post('/api/products', { type: 'capital', name: 'Chứng chỉ thử nghiệm API', short: 'Mô tả ngắn', long: 'Mô tả dài', groups: ['KDV'], owner: 'Nguyễn Văn A' });
  assert.equal(c.status, 200); const id = c.data.id; assert.match(id, /^SPV-2026-\d{3}$/); assert.equal(c.data.rev, 2);
  assert.equal((await u1.post(`/api/products/${id}/submit`)).status, 400);                                              // thiếu trường bắt buộc
  const stale = await u1.patch(`/api/products/${id}`, { term: '6 tháng' }, { 'if-match': '1' }); assert.equal(stale.status, 409);   // V12
  const up = await u1.patch(`/api/products/${id}`, { term: '6 tháng', open: '01/12/2026', minAmt: 50000000, audience: ['Cá nhân'], conditions: 'Có TK', riskText: 'Rủi ro thanh khoản và rủi ro lãi suất', lots: [{ id: 'L01', unit: 'tỷ đồng', limit: 10 }], close: '01/11/2026' }, { 'if-match': String(c.data.rev) });
  assert.equal(up.status, 400, 'ngày đóng trước ngày mở phải bị chặn');                                                 // V03
  const ok = await u1.patch(`/api/products/${id}`, { term: '6 tháng', open: '01/12/2026', minAmt: 50000000, audience: ['Cá nhân'], conditions: 'Có TK', riskText: 'Rủi ro thanh khoản và rủi ro lãi suất', lots: [{ id: 'L01', unit: 'tỷ đồng', limit: 10 }] }); assert.equal(ok.status, 200);
  assert.equal((await u1.post(`/api/products/${id}/submit`)).status, 400, 'chưa có tài liệu đã quét');                   // V09
  const up2 = await u1.post(`/api/products/${id}/files`, { name: 'mo_ta.pdf', security: 'public', contentBase64: Buffer.from('%PDF-1.4 test').toString('base64') }); assert.equal(up2.data.scan, 'ok');
  const virus = await u1.post(`/api/products/${id}/files`, { name: 'virus.pdf', security: 'public', contentBase64: Buffer.from('x').toString('base64') }); assert.equal(virus.data.scan, 'infected');
  assert.equal((await u1.post(`/api/products/${id}/files`, { name: 'a.exe', security: 'public', contentBase64: 'eA==' })).status, 400);
  const big = Buffer.alloc(20 * 1024 * 1024 + 1, 65);                                                                      // UAT11: tệp > 20MB phải bị chặn
  assert.equal((await u1.post(`/api/products/${id}/files`, { name: 'qua_lon.pdf', security: 'public', contentBase64: big.toString('base64') })).status, 400);
  const restr = await u1.post(`/api/products/${id}/files`, { name: 'han_che.pdf', security: 'restricted', contentBase64: Buffer.from('%PDF-1.4 r').toString('base64') });
  const u2dl = await (await T.as('u2')).get(`/api/files/${restr.data.id}`);                                               // UAT11: thấy được sản phẩm nhưng không có quyền "restricted" thì gọi thẳng URL vẫn bị chặn
  assert.equal(u2dl.status, 403);
  const sub = await u1.post(`/api/products/${id}/submit`); assert.equal(sub.status, 200); const apId = sub.data.dossierId;
  assert.equal((await u1.patch(`/api/products/${id}`, { short: 'x' })).status, 409, 'đã khóa khi chờ kiểm tra');
  const u2 = await T.as('u2'), u3 = await T.as('u3'); let d = (await u2.get(`/api/dossiers/${apId}`)).data;
  assert.equal((await u2.post(`/api/dossiers/${apId}/actions`, { action: 'check', rev: d.rev })).status, 200);
  d = (await u3.get(`/api/dossiers/${apId}`)).data; assert.equal(d.step, 'approving');
  assert.equal((await u3.post(`/api/dossiers/${apId}/actions`, { action: 'approve', rev: d.rev })).status, 200);
  const p = (await u2.get(`/api/products/${id}`)).data; assert.equal(p.state, 'approved'); assert.equal(p.states.distribution, 'Chưa mở bán');   // hiệu lực 01/12
  assert.equal(p.lots[0].limit, 10);
});
test('sửa sản phẩm đang công bố: bản hiện hành giữ nguyên đến khi đến hạn hiệu lực', async () => {
  const u1 = await T.as('u1'); const before = (await u1.get('/api/products/CCTG-2026-009')).data;
  assert.equal((await u1.post('/api/products/CCTG-2026-009/changes', { minAmt: 130000000 })).status, 409);               // đã có hồ sơ sửa AP-0412
  const u2 = await T.as('u2'), u3 = await T.as('u3'); const id = 'AP-0412';
  let d = (await u2.get(`/api/dossiers/${id}`)).data; assert.equal((await u2.post(`/api/dossiers/${id}/actions`, { action: 'check', rev: d.rev })).status, 200);
  d = (await u3.get(`/api/dossiers/${id}`)).data; assert.equal((await u3.post(`/api/dossiers/${id}/actions`, { action: 'approve', rev: d.rev })).status, 200);
  assert.equal((await u1.get('/api/products/CCTG-2026-009')).data.minAmt, before.minAmt);                               // chưa đến 12/11
  process.env.APP_NOW = new Date(2026, 10, 12, 8, 0).toISOString(); const ran = (await (await T.as('u8')).post('/api/admin/run-jobs')).data; assert.equal(ran.changesApplied, 1);
  const after = (await (await T.as('u1')).get('/api/products/CCTG-2026-009')).data; assert.equal(after.minAmt, 100000000); assert.equal(after.version, before.version + 1);
});
test('job: giữ chỗ quá hạn tự giải phóng đúng một lần, vai trò hết hạn bị thu hồi', async () => {
  const free = async () => (await (await T.as('u4')).get('/api/stock')).data.lots.find(l => l.productId === 'CCTG-2026-009').hold;
  const h0 = await free(); process.env.APP_NOW = new Date(2026, 10, 12, 10, 0).toISOString(); const j1 = (await (await T.as('u8')).post('/api/admin/run-jobs')).data; const j2 = (await (await T.as('u8')).post('/api/admin/run-jobs')).data;
  assert.ok(j1.reservationsExpired >= 1); assert.equal(j2.reservationsExpired, 0); assert.ok((await free()) <= h0);
  process.env.APP_NOW = new Date(2026, 11, 1, 8, 0).toISOString(); await (await T.as('u8')).post('/api/admin/run-jobs');          // vai trò u3 hết hạn 30/11
  assert.equal(db.get("SELECT COUNT(*) c FROM user_roles WHERE user_id='u3' AND revoked_at IS NOT NULL").c, 1);
  process.env.APP_NOW = new Date(2026, 10, 10, 17, 30).toISOString();
});
test('quản trị quyền: chỉ IT, không tự đổi quyền mình, tách bạch vai trò, nhật ký bất biến', async () => {
  const it = await T.as('u8'); assert.equal((await it.post('/api/users/u8/roles', { role: 'lookup', basis: 'x' })).status, 403);   // tự đổi
  assert.equal((await (await T.as('u7')).post('/api/users/u5/roles', { role: 'lookup', basis: 'x' })).status, 403);
  assert.equal((await it.post('/api/users/u1/roles', { role: 'approver', basis: 'YC-1' })).status, 409);                     // entry + approver
  assert.equal((await it.post('/api/users/u5/roles', { role: 'entry', basis: '' })).status, 400);
  const g = await it.post('/api/users/u5/roles', { role: 'entry', basis: 'YC-2026-0999' }); assert.equal(g.status, 200);
  assert.equal((await it.put('/api/users/u5/perms/export', { on: true })).status, 200); assert.ok(db.get("SELECT 1 x FROM user_perms WHERE user_id='u5' AND perm='export'"));
  assert.throws(() => db.run("UPDATE audit_log SET action='x' WHERE id=1"), /bất biến/); assert.throws(() => db.run('DELETE FROM audit_log'), /bất biến/);
  assert.throws(() => db.run("UPDATE movements SET qty_m=1"), /bất biến/);
  assert.throws(() => db.run("UPDATE lots SET hold_m=limit_m+1 WHERE product_id='TPDN-2026-007'"), /CHECK/);   // ràng buộc khả dụng ≥ 0 ở mức CSDL
});
test('nhật ký & xuất dữ liệu cần đúng quyền và được ghi lại', async () => {
  const h = await T.as('u7'); const a = await h.get('/api/audit?size=5'); assert.equal(a.status, 200); assert.ok(a.data.total >= 8);
  assert.equal((await h.get('/api/audit?from=10/11/2026&to=01/11/2026')).status, 400);
  const csv = await h.get('/api/audit.csv'); assert.equal(csv.status, 200); assert.match(csv.data, /Thời điểm/);
  assert.equal((await (await T.as('u2')).get('/api/audit')).status, 403); assert.equal((await (await T.as('u2')).get('/api/reports/products.csv')).status, 403);
  assert.ok(db.get("SELECT 1 x FROM audit_log WHERE action='Xuất nhật ký'"));
});
test('xuất báo cáo SCR12 ra .xlsx nhị phân thật (ZIP hợp lệ), đúng quyền', async () => {
  const h = await T.as('u7');
  const data = await h.get('/api/reports/dept'); assert.equal(data.status, 200); assert.ok(data.data.columns.length && Array.isArray(data.data.rows));
  assert.equal((await (await T.as('u2')).get('/api/reports/dept/export.xlsx')).status, 403, 'u2 không có quyền export');
  const raw = await fetch(T.base + '/api/reports/dept/export.xlsx', { headers: { cookie: h.cookie, 'x-requested-with': 'XMLHttpRequest' } });
  assert.equal(raw.status, 200); assert.match(raw.headers.get('content-type') || '', /spreadsheetml/);
  const buf = Buffer.from(await raw.arrayBuffer());
  assert.equal(buf.subarray(0, 2).toString('latin1'), 'PK', 'phải là tệp ZIP/OOXML hợp lệ');
  assert.ok(db.get("SELECT 1 x FROM audit_log WHERE action='Xuất báo cáo' AND object='Danh mục theo phòng'"));
});
test('xuất báo cáo lớn chạy trên worker_threads riêng, không chặn và ghi đúng dữ liệu', async () => {
  const { Worker } = require('node:worker_threads');
  const os = require('node:os');
  const outPath = path.join(os.tmpdir(), 'ph-worker-test-' + Date.now() + '.xlsx');
  const columns = ['Mã', 'Tên']; const rows = Array.from({ length: 50 }, (_, i) => [`R${i}`, `Dòng ${i}`]);
  const w = new Worker(path.join(__dirname, '..', 'src', 'report-worker.js'), { workerData: { columns, rows, outPath, sheetName: 'Test' } });
  const msg = await new Promise((resolve, reject) => { w.on('message', resolve); w.on('error', reject); });
  assert.equal(msg.ok, true);
  const buf = fs.readFileSync(outPath);
  assert.equal(buf.subarray(0, 2).toString('latin1'), 'PK');
  fs.unlinkSync(outPath);
  await w.terminate();
});
test('thông báo: bắt buộc không tắt được, mỗi sự kiện một thông báo, đọc kiểm tra quyền đích', async () => {
  const u2 = await T.as('u2'); const n = (await u2.get('/api/notifications')).data; assert.ok(n.unread >= 1); assert.equal(n.prefs.approval.locked, true);
  assert.equal((await u2.put('/api/notifications/prefs/approval', { enabled: false })).status, 403); assert.equal((await u2.put('/api/notifications/prefs/stock', { enabled: false })).status, 200);
  assert.ok(!(await u2.get('/api/notifications')).data.items.some(x => x.type === 'stock'));
  const first = n.items[0]; const o = await u2.post(`/api/notifications/${first.id}/open`); assert.equal(o.status, 200);
  assert.equal(new Set(db.all("SELECT user_id FROM notification_recipients WHERE notif_id='n6'").map(r => r.user_id)).size, db.all("SELECT user_id FROM notification_recipients WHERE notif_id='n6'").length);
});
test('nhập Excel: kiểm tra từng dòng, chặn công thức, chống nhập trùng, tạo nháp, hoàn tác', async () => {
  const u1 = await T.as('u1'); assert.equal((await (await T.as('u6')).post('/api/imports/validate', { template: 'san_pham', filename: 'a.xlsx', contentBase64: 'AA==' })).status, 403);
  const upload = { template: 'san_pham', filename: 'mau.xlsx', contentBase64: fx('san_pham_mau.xlsx') };
  const initial = await u1.post('/api/imports/validate', upload);
  assert.equal(initial.status, 200, JSON.stringify(initial.data));
  assert.equal((await u1.post(`/api/imports/${initial.data.batchId}/cancel`)).status, 200);
  const f = await u1.post('/api/imports/validate', upload);
  assert.equal(f.status, 200, JSON.stringify(f.data));
  assert.notEqual(f.data.batchId, initial.data.batchId);
  assert.equal((await u1.post(`/api/imports/${initial.data.batchId}/commit`, { rule: 'skip' })).status, 404);
  assert.equal(f.data.total, 11); assert.equal(f.data.valid, 8); assert.equal(f.data.errors.length, 3);
  assert.ok(f.data.errors.some(e => /ngoài phạm vi/.test(e.message))); assert.ok(f.data.errors.some(e => e.row === 13 && /Rủi ro chính/.test(e.message)));
  assert.equal((await u1.post('/api/imports/validate', upload)).data.duplicateOf, f.data.batchId);
  const formula = await u1.post('/api/imports/validate', { template: 'san_pham', filename: 'ct.xlsx', contentBase64: fx('san_pham_cong_thuc.xlsx') }); assert.equal(formula.status, 400); assert.match(formula.data.error, /công thức/);
  assert.match(formula.data.error, /Dòng \d+, cột [A-Z]+/, 'SCR11-AC03: lỗi công thức phải báo đúng dòng/cột, không chỉ đếm số ô');
  const before = db.get("SELECT COUNT(*) c FROM products WHERE state='draft'").c;
  const c1 = await u1.post(`/api/imports/${f.data.batchId}/commit`, { rule: 'skip' }); assert.equal(c1.status, 200, JSON.stringify(c1.data)); assert.equal(c1.data.created, 8);
  assert.equal((await u1.post(`/api/imports/${f.data.batchId}/commit`, { rule: 'skip' })).data.alreadyCommitted, true);
  assert.equal(db.get("SELECT COUNT(*) c FROM products WHERE state='draft'").c, before + 8); assert.equal(db.get("SELECT COUNT(*) c FROM products WHERE import_batch=? AND state!='draft'", f.data.batchId).c, 0);   // không tự công bố
  const u = await u1.post(`/api/imports/${f.data.batchId}/undo`); assert.equal(u.status, 200); assert.equal(u.data.cancelled, 8);
  assert.equal(db.get("SELECT COUNT(*) c FROM products WHERE import_batch=? AND state='cancelled'", f.data.batchId).c, 8);
  const u4 = await T.as('u4'); const lo = await u4.post('/api/imports/validate', { template: 'lo', filename: 'lo.xlsx', contentBase64: fx('lo_mau.xlsx') }); assert.equal(lo.status, 200, JSON.stringify(lo.data)); assert.equal(lo.data.valid, 1); assert.equal(lo.data.duplicates.length, 1);
  assert.equal((await u4.post(`/api/imports/${lo.data.batchId}/commit`, { rule: 'skip' })).data.created, 1);
  // UAT19: lô mới dùng đơn vị khác với các lô hiện có của cùng sản phẩm (BR07) phải bị chặn, báo đúng dòng/cột
  const mix = await u4.post('/api/imports/validate', { template: 'lo', filename: 'lo2.xlsx', contentBase64: fx('lo_tron_don_vi.xlsx') });
  assert.equal(mix.status, 200, JSON.stringify(mix.data)); assert.equal(mix.data.valid, 0);
  assert.ok(mix.data.errors.some(e => e.row === 4 && /BR07|một đơn vị tính/.test(e.message)), JSON.stringify(mix.data.errors));
});
test('bảo mật cơ bản: phiên hết hạn, đăng xuất hủy phiên, không lộ lỗi nội bộ', async () => {
  const c = await T.as('u1'); assert.equal((await c.get('/api/me')).status, 200); await c.post('/api/auth/logout'); assert.equal((await c.get('/api/me')).status, 401);
  const c2 = await T.as('u1'); process.env.APP_NOW = new Date(2026, 10, 10, 18, 30).toISOString(); assert.equal((await c2.get('/api/me')).status, 401, 'quá 30 phút không hoạt động'); process.env.APP_NOW = new Date(2026, 10, 10, 17, 30).toISOString();
  assert.equal((await T.client().req('POST', '/api/auth/dev-login', { userId: 'u12' })).status, 401, 'tài khoản bị khóa');
  const r = await T.client().get('/api/nope'); assert.equal(r.status, 404); assert.equal((await T.as('u1').then(x => x.req('POST', '/api/products', '{bad'))).status, 400);
});
test('đăng nhập mật khẩu: cùng thông điệp dù email tồn tại hay không, khóa tạm sau 5 lần sai, không ghi mật khẩu vào nhật ký', async () => {
  const email = db.get('SELECT email FROM users WHERE id=?', 'u1').email;
  const c = T.client();
  const bad = await c.post('/api/auth/login', { email, password: 'sai' });
  assert.equal(bad.status, 401); assert.equal(bad.data.error, 'Email hoặc mật khẩu không đúng.');
  const badUnknown = await c.post('/api/auth/login', { email: 'khong-ton-tai@vbse.demo', password: 'sai' });
  assert.equal(badUnknown.status, 401); assert.equal(badUnknown.data.error, bad.data.error);              // V04: cùng thông điệp, không tiết lộ email có tồn tại
  for (let i = 0; i < 3; i++) await c.post('/api/auth/login', { email, password: 'sai' });                 // tổng 4 lần sai liên tiếp
  const fifth = await c.post('/api/auth/login', { email, password: 'sai' });                               // lần sai thứ 5 trong 15 phút
  assert.equal(fifth.status, 403); assert.match(fifth.data.error, /tạm khóa/);                              // V05
  assert.equal((await c.post('/api/auth/login', { email, password: 'Demo@123' })).status, 403, 'đúng mật khẩu vẫn bị chặn khi đang khóa tạm');
  process.env.APP_NOW = new Date(2026, 10, 10, 17, 46).toISOString();                                       // qua 16 phút: hết khóa tạm
  assert.equal((await c.post('/api/auth/login', { email, password: 'Demo@123' })).status, 200);
  process.env.APP_NOW = NOW;
  const rows = db.all('SELECT action, before, after, basis FROM audit_log WHERE object=? ORDER BY id', 'Nguyễn Văn A');
  assert.ok(rows.some(x => x.action === 'Khóa tạm tài khoản'));
  assert.ok(!rows.some(x => [x.before, x.after, x.basis].some(v => String(v || '').includes('Demo@123'))), 'nhật ký không được ghi mật khẩu');
});

test('bootstrap: dữ liệu theo cấu trúc giao diện và che theo quyền', async () => {
  const u1 = (await (await T.as('u1')).get('/api/bootstrap')).data;
  assert.ok(u1.products.length > 10 && u1.drafts.some(d => d.id === 'QTT-2026-021' && d.state === 'checking'));
  assert.ok(u1.dossiers.length > 0 && u1.policies.every(p => p.state !== 'draft' && p.state !== 'checking' && p.state !== 'approving') && u1.audit.length === 0 && u1.movements.length === 0);   // u1 không xem được chính sách/nhật ký/sổ phát sinh
  const u6 = (await (await T.as('u6')).get('/api/bootstrap')).data;
  assert.ok(u6.products.every(p => !('commission' in p) && !p.policy), 'không lộ hoa hồng cho người chưa có quyền');
  assert.ok(u6.products.filter(p => p.lots.length).every(p => p.lots.every(l => l.dist === 0 && l.hold === 0)), 'chỉ lộ tồn khả dụng, không lộ chi tiết lô');
  assert.equal(u6.policies.length, 0); assert.deepEqual(u6.users.find(x => x.id === 'u5').perms, {});          // không lộ quyền nhạy cảm của người khác
  const u8 = (await (await T.as('u8')).get('/api/bootstrap')).data; assert.equal(u8.products.length, 0); assert.ok(Object.keys(u8.userRoles).length >= 10);
  const u5 = (await (await T.as('u5')).get('/api/bootstrap')).data; assert.ok(u5.policies.length > 0 && u5.policies.every(p => ['published', 'approved', 'expired'].includes(p.state)), 'người tính hoa hồng chỉ thấy chính sách đã/sắp hiệu lực');
  assert.equal((await T.client().get('/api/bootstrap')).status, 401);
});
test('tua đồng hồ demo giữ phiên và chỉ dùng được khi có APP_NOW', async () => {
  const c = await T.as('u1'); const t0 = (await c.get('/api/bootstrap')).data.now;
  const r = await c.post('/api/dev/advance-day'); assert.equal(r.status, 200);
  const b = await c.get('/api/bootstrap'); assert.equal(b.status, 200); assert.equal(new Date(b.data.now) - new Date(t0), 864e5);
  delete process.env.APP_NOW; const c2 = await T.as('u1'); assert.equal((await c2.post('/api/dev/advance-day')).status, 403);
});

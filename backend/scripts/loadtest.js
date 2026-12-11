'use strict';
// Kiểm thử tải nội bộ, không cần công cụ ngoài: mô phỏng N người dùng đăng nhập rồi gọi API lặp lại, đo độ trễ/thông lượng.
// Dùng: node scripts/loadtest.js [url] [số người đồng thời] [số lượt mỗi người]
// Quy mô mục tiêu theo tài liệu dự án: vài chục người dùng đồng thời, một tiến trình SQLite.
const base = process.argv[2] || 'http://localhost:3000';
const concurrency = Number(process.argv[3] || 30);
const perUser = Number(process.argv[4] || 5);
const DEMO_USERS = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u9'];

async function oneUser(i, results) {
  const uid = DEMO_USERS[i % DEMO_USERS.length];
  const loginRes = await fetch(base + '/api/auth/dev-login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest' }, body: JSON.stringify({ userId: uid }) });
  const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  for (let n = 0; n < perUser; n++) {
    const t0 = Date.now();
    try { const r = await fetch(base + '/api/bootstrap', { headers: { cookie, 'x-requested-with': 'XMLHttpRequest' } }); await r.arrayBuffer(); results.push({ status: r.status, ms: Date.now() - t0 }); }
    catch (e) { results.push({ status: 0, ms: Date.now() - t0, error: e.message }); }
  }
}
async function run() {
  const results = [];
  const t0 = Date.now();
  await Promise.all(Array.from({ length: concurrency }, (_, i) => oneUser(i, results)));
  const total = Date.now() - t0;
  const ok = results.filter(r => r.status === 200).length;
  const times = results.map(r => r.ms).sort((a, b) => a - b);
  const pct = p => times[Math.min(times.length - 1, Math.floor(times.length * p))];
  console.log(`Máy chủ: ${base}`);
  console.log(`Tổng: ${results.length} yêu cầu GET /api/bootstrap, ${concurrency} người dùng đồng thời × ${perUser} lượt/người, chạy ${total}ms`);
  console.log(`Thành công: ${ok}/${results.length} (${(ok / results.length * 100).toFixed(1)}%)`);
  if (ok < results.length) { const bad = results.filter(r => r.status !== 200); console.log('Lỗi:', JSON.stringify(bad.slice(0, 5))); }
  console.log(`Độ trễ: p50=${pct(0.5)}ms  p95=${pct(0.95)}ms  max=${times[times.length - 1]}ms`);
  console.log(`Thông lượng: ${(results.length / (total / 1000)).toFixed(1)} yêu cầu/giây`);
}
run().catch(e => { console.error(e); process.exit(1); });

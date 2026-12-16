'use strict';
// Tính hoa hồng chính xác bằng BigInt (không dùng số thực): rate lưu 4 chữ số thập phân của %.
const UNIT_MULT = { 'tỷ đồng': 1e9, 'triệu đồng': 1e6, 'đồng': 1 };
const R4 = pct => BigInt(Math.round(pct * 10000));
const q = n => (n + 500000n) / 1000000n;                  // làm tròn nửa lên đến đồng
function calc(pol, term, baseDong) {
  const B = BigInt(Math.round(baseDong));
  if (pol.kind === 'fixed') return { amount: Number(q(B * R4(pol.rate))), ratePct: pol.rate, rows: null, mode: 'Tỷ lệ cố định' };
  if (pol.kind === 'term') {
    const rt = pol.termRates[term]; if (rt == null) throw new Error('Thiếu tỷ lệ cho kỳ hạn ' + term);
    return { amount: Number(q(B * R4(rt))), ratePct: rt, rows: null, mode: 'Theo kỳ hạn' };
  }
  const rows = [];
  // Với lũy tiến, tính riêng phần giá trị nằm trong từng khoảng, cộng phần chưa làm tròn rồi làm tròn tổng
  // đến đồng.
  if (pol.tierMode === 'progressive') {
    let sum = 0n;
    pol.tiers.forEach((t, i) => {
      const lo = t.from * 1e9, hi = t.to == null ? Infinity : t.to * 1e9, part = Math.max(0, Math.min(baseDong, hi) - lo);
      const n = BigInt(Math.round(part)) * R4(t.rate); sum += n;
      rows.push({ tier: i + 1, from: t.from, to: t.to, rate: t.rate, part, amount: Number(q(n)) });
    });
    return { amount: Number(q(sum)), rows, mode: 'Lũy tiến từng phần' };
  }
  // Với cách tính toàn bộ theo bậc, áp dụng một tỷ lệ cho toàn bộ giá trị tại bậc đạt được.
  const t = pol.tiers.find(x => baseDong >= x.from * 1e9 && (x.to == null || baseDong < x.to * 1e9)) || pol.tiers[pol.tiers.length - 1];
  pol.tiers.forEach((x, i) => rows.push({ tier: i + 1, from: x.from, to: x.to, rate: x.rate, part: x === t ? baseDong : 0, amount: x === t ? Number(q(B * R4(x.rate))) : 0 }));
  return { amount: Number(q(B * R4(t.rate))), ratePct: t.rate, rows, mode: 'Toàn bộ theo bậc đạt được' };
}
module.exports = { calc, UNIT_MULT };

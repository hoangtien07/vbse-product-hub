'use strict';
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const commission = require('./commission');
const stock = require('./stock');
const { bad, conflict, forbidden, notFound, jparse, parseDate, fmtDate } = require('../util');

const KINDS = ['fixed', 'tiered', 'term'];
const rowView = r => { const d = jparse(r.data, {}); return { id: r.id, ver: r.ver, state: r.state, from: r.from_at, to: r.to_at, dossierId: r.dossier_id, approver: r.approver, products: db.all('SELECT product_id FROM policy_products WHERE policy_id=? AND ver=?', r.id, r.ver).map(x => x.product_id), ...d }; };
const get_ = (id, ver) => db.get('SELECT * FROM policies WHERE id=? AND ver=?', id, ver);
const canAuthor = u => u.can('policyAuthor') && u.hasRole('entry');
function list(user, q = {}) {
  if (!(user.hasRole('checker', 'approver', 'lead') || user.can('policyAuthor'))) throw forbidden();
  let rows = db.all('SELECT * FROM policies ORDER BY id, ver DESC').map(rowView);
  rows = rows.filter(p => user.hasRole('lead') || p.products.some(pid => { const pr = db.get('SELECT dept FROM products WHERE id=?', pid); return pr && user.inScope(pr.dept); }));
  if (q.state) rows = rows.filter(p => p.state === q.state); else if (!q.all) rows = rows.filter(p => p.state !== 'expired' || q.expired);
  return { items: rows.map(p => ({ ...p, latest: !db.get('SELECT 1 x FROM policies WHERE id=? AND ver>?', p.id, p.ver) })) };
}
/* ---------- Kiểm tra (SCR10-V01..V07) ---------- */
function validate(f, { newVer, base } = {}) {
  const E = []; const add = (field, level, message, code) => E.push({ field, level, message, code });
  if (!(f.products || []).length) add('products', 'submit', 'Vui lòng chọn sản phẩm / nhóm áp dụng.');
  const okRate = r => typeof r === 'number' && isFinite(r) && r >= 0 && r <= 100 && Math.round(r * 1e4) / 1e4 === r;
  if (!KINDS.includes(f.kind)) add('kind', 'submit', 'Kiểu mức không hợp lệ.');
  if (f.kind === 'fixed' && !okRate(f.rate)) add('rate', 'save', 'Tỷ lệ phải từ 0% đến 100%, tối đa 4 chữ số thập phân.', 'V01');
  if (f.kind === 'tiered') {
    const t = f.tiers || [];
    if (t.length < 2) add('tiers', 'save', 'Bảng bậc thang cần ít nhất 2 bậc.');
    t.forEach((x, i) => { if (!okRate(x.rate)) add('tier' + i, 'save', 'Tỷ lệ phải từ 0% đến 100%, tối đa 4 chữ số thập phân.', 'V01'); });
    for (let i = 1; i < t.length; i++) if (t[i - 1].to == null || +t[i].from !== +t[i - 1].to) add('tiers', 'save', `Bảng bậc phải liên tục: bậc ${i + 1} bắt đầu từ ${t[i].from} nhưng bậc trước kết thúc tại ${t[i - 1].to == null ? 'không giới hạn' : t[i - 1].to}.`, 'V02');
    if (t.length && t[t.length - 1].to != null) add('tiers', 'save', 'Bậc cuối phải không giới hạn trên.');
    if (!['progressive', 'whole'].includes(f.tierMode)) add('tierMode', 'submit', 'Vui lòng chọn cách tính bậc thang.', 'V03');
  }
  if (f.kind === 'term') { const k = Object.keys(f.termRates || {}); if (!k.length) add('termRates', 'submit', 'Vui lòng khai báo ít nhất một kỳ hạn và tỷ lệ.'); k.forEach(x => { if (!okRate(f.termRates[x])) add('termRates', 'save', 'Tỷ lệ phải từ 0% đến 100%, tối đa 4 chữ số thập phân.', 'V01'); }); }
  if (!f.from) add('from', 'submit', 'Vui lòng nhập ngày bắt đầu hiệu lực.');
  if (f.from && f.to && new Date(f.to) < new Date(f.from)) add('to', 'save', 'Ngày kết thúc không được trước ngày bắt đầu.', 'V05');
  const retro = f.from && new Date(f.from) < clock.dayStart(clock.now());
  if (retro) { add('from', 'warn', 'Chính sách có hiệu lực hồi tố. Bắt buộc nhập lý do và xem danh sách kết quả bị ảnh hưởng.', 'V06'); if (!(f.retroReason || '').trim()) add('retroReason', 'submit', 'Vui lòng nhập lý do hồi tố.'); }
  if (!(f.decision || '').trim()) add('decision', 'submit', 'Vui lòng nhập số văn bản và đính kèm căn cứ.', 'V07');
  if (!(f.cond || '').trim()) add('cond', 'submit', 'Vui lòng nhập điều kiện ghi nhận.');
  return E;
}
// Chồng hiệu lực cùng sản phẩm + đối tượng + cơ sở tính (V04); khi tạo phiên bản mới có thể kết thúc bản trước
// Đối chiếu phạm vi sản phẩm và khoảng hiệu lực với các phiên bản liên quan để tìm chính sách giao nhau.
function overlapOf(f, selfId, selfVer, endsPrev) {
  if (!f.from) return null; const to = f.to ? new Date(f.to) : new Date(2100, 0, 1), from = new Date(f.from);
  for (const r of db.all("SELECT * FROM policies WHERE state IN ('published','approved','checking','approving')")) {
    if (r.id === selfId && r.ver === selfVer) continue; if (endsPrev && r.id === selfId) continue;
    const p = rowView(r); if (p.audience !== f.audience || p.basis !== f.basis || !p.products.some(x => f.products.includes(x))) continue;
    if (new Date(p.from) <= to && (p.to ? new Date(p.to) : new Date(2100, 0, 1)) >= from) return p;
  } return null;
}
const overlapFor = (id, ver) => { const r = get_(id, ver); if (!r) return null; const p = rowView(r); const prevEnded = jparse(r.data, {}).endsPrev; return overlapOf(p, id, ver, prevEnded); };
const dataOf = f => ({ audience: f.audience, basis: f.basis, kind: f.kind, rate: f.rate, tierMode: f.tierMode, tiers: f.tiers, termRates: f.termRates, pointBy: f.pointBy || 'Ngày giao dịch', round: 'Đến đồng', tax: 'Trước thuế', cond: f.cond, decision: f.decision, retroReason: f.retroReason, endsPrev: !!f.endsPrev });
function normalize(body) {
  const f = { ...body }; f.from = body.from ? parseDate(body.from)?.toISOString() : null; f.to = body.to ? parseDate(body.to)?.toISOString() : null;
  if ((body.from && !f.from) || (body.to && !f.to)) throw bad('Ngày không hợp lệ.'); f.audience ||= 'Cán bộ môi giới'; f.basis ||= 'Giá trị phân phối'; return f;
}
function create(user, body) {
  if (!canAuthor(user)) throw forbidden('Bạn chưa được cấp quyền soạn chính sách.');
  const f = normalize(body); const newVer = !!body.baseId;
  return db.tx(() => {
    let id, ver = 1; const baseRow = newVer ? db.get('SELECT * FROM policies WHERE id=? ORDER BY ver DESC', body.baseId) : null;
    if (newVer) { if (!baseRow) throw notFound('Không tìm thấy chính sách gốc.'); if (baseRow.state !== 'published') throw conflict('Chỉ tạo phiên bản mới từ bản đang hiệu lực.'); id = baseRow.id; ver = baseRow.ver + 1; if (db.get("SELECT 1 x FROM policies WHERE id=? AND ver>? ", id, baseRow.ver)) throw conflict('Chính sách đã có phiên bản mới hơn.'); f.products = f.products?.length ? f.products : rowView(baseRow).products; f.endsPrev = body.endsPrev !== false; }
    for (const pid of f.products || []) { const pr = db.get('SELECT dept FROM products WHERE id=?', pid); if (!pr || !user.inScope(pr.dept)) throw forbidden('Sản phẩm nằm ngoài phạm vi của bạn: ' + pid); }
    if (!newVer) { const pc = (f.products?.[0] || 'XX').split('-')[0]; id = `CS-${pc}-${String(db.nextSeq('policy-' + pc) + 1).padStart(2, '0')}`; }
    const E = validate(f); const blockSave = E.filter(x => x.level === 'save'); if (blockSave.length) throw bad(blockSave[0].message, { errors: E });
    const submit = body.submit === true; if (submit) { const B = E.filter(x => x.level !== 'warn'); if (B.length) throw bad(`Còn ${B.length} lỗi cần xử lý trước khi gửi.`, { errors: E }); const ov = overlapOf(f, id, ver, f.endsPrev); if (ov) throw conflict(`Trùng hiệu lực với ${ov.id} v${ov.ver} từ ${fmtDate(ov.from)} đến ${ov.to ? fmtDate(ov.to) : 'không thời hạn'}.`, { code: 'V04' }); }
    db.run('INSERT INTO policies(id,ver,state,from_at,to_at,created_by,data) VALUES(?,?,?,?,?,?,?)', id, ver, 'draft', f.from || new Date().toISOString(), f.to || null, user.id, JSON.stringify(dataOf(f)));
    for (const pid of f.products || []) db.run('INSERT INTO policy_products(policy_id,ver,product_id) VALUES(?,?,?)', id, ver, pid);
    audit.log(user.id, 'Lưu nháp chính sách', `${id} v${ver}`, '—', 'Nháp', '');
    if (!submit) return { id, ver, state: 'draft', validation: E };
    const dept = db.get('SELECT dept FROM products WHERE id=?', f.products[0]).dept;
    const base = baseRow && rowView(baseRow);
    const diff = base ? [{ f: 'Tỷ lệ hoa hồng', o: describe(base), n: describe(f) }, { f: 'Hiệu lực từ', o: fmtDate(base.from), n: fmtDate(f.from) }, { f: 'Căn cứ', o: base.decision, n: f.decision }, ...(f.endsPrev ? [{ f: 'Bản trước kết thúc', o: '(không thời hạn)', n: fmtDate(new Date(new Date(f.from).getFullYear(), new Date(f.from).getMonth(), new Date(f.from).getDate() - 1)) }] : [])]
      : [{ f: 'Chính sách mới', o: '—', n: `${id} v${ver}: ${describe(f)}` }, { f: 'Hiệu lực từ', o: '—', n: fmtDate(f.from) }, { f: 'Căn cứ', o: '—', n: f.decision }];
    let affected = [];
    if (f.retroReason) { affected = affectedResults(f.products, f.from); diff.push({ f: 'Hồi tố — lý do', o: '—', n: f.retroReason }); diff.push({ f: 'Kết quả hoa hồng đã lưu bị ảnh hưởng', o: '—', n: affected.length ? `${affected.length} kết quả từ ${fmtDate(f.from)} đến nay (xem danh sách trong hồ sơ)` : 'Không có' }); }
    const d = require('./approvals').create(user, { type: 'Chính sách', objType: 'policy', objId: id, objVer: ver, title: `${id} v${ver}: ${newVer ? 'phiên bản mới' : 'chính sách mới'} từ ${fmtDate(f.from)}`, dept, diff, effective: f.from, payload: { sample: sampleResults(f), affectedResults: affected }, note: f.decision });
    db.run("UPDATE policies SET state='checking', dossier_id=? WHERE id=? AND ver=?", d.id, id, ver);
    return { id, ver, state: 'checking', dossierId: d.id, validation: E };
  });
}
function describe(p) { return p.kind === 'fixed' ? `${p.rate}% ${String(p.basis).toLowerCase()}` : p.kind === 'tiered' ? p.tiers.map(t => t.rate + '%').join(' / ') + ' (bậc thang)' : Object.values(p.termRates).map(v => v + '%').join(' / ') + ' (theo kỳ hạn)'; }
// SCR10-AC04: chính sách hồi tố — liệt kê THẬT các kết quả hoa hồng đã lưu rơi vào khoảng hồi tố, để người duyệt thấy phạm vi ảnh hưởng thay vì chỉ một ví dụ minh họa
function affectedResults(productIds, fromDate) {
  if (!productIds || !productIds.length) return [];
  const from = new Date(fromDate).getTime();
  const rows = db.all(`SELECT * FROM saved_results WHERE product_id IN (${productIds.map(() => '?').join(',')}) ORDER BY at DESC`, ...productIds);
  return rows.map(r => { const res = jparse(r.result, {}); const pol = jparse(r.policy_snapshot, {}); return { id: r.id, at: r.at, userId: r.user_id, userName: audit.userName(r.user_id), productId: r.product_id, date: res.date, amount: r.amount, policy: pol.id ? `${pol.id} v${pol.ver}` : '—' }; })
    .filter(r => r.date && new Date(r.date).getTime() >= from);
}
function sampleResults(f) { if (f.kind !== 'tiered') return null; return { progressive: commission.calc({ ...f, tierMode: 'progressive' }, '', 7e9).amount, whole: commission.calc({ ...f, tierMode: 'whole' }, '', 7e9).amount, basis: '7 tỷ đồng' }; }
// Cập nhật trạng thái phiên bản và ngày kết thúc của phiên bản cũ theo quyết định phê duyệt.
function onApproved(d, approver, immediate) {
  const r = get_(d.obj_id, d.obj_ver); const eff = new Date(r.from_at); const live = eff <= clock.dayEnd(clock.now());
  db.run('UPDATE policies SET state=?, approver=? WHERE id=? AND ver=?', live ? 'published' : 'approved', approver.name, d.obj_id, d.obj_ver);
  const data = jparse(r.data, {});
  if (data.endsPrev) for (const prev of db.all("SELECT * FROM policies WHERE id=? AND ver<? AND state IN ('published','approved') AND (to_at IS NULL OR to_at>=?)", d.obj_id, d.obj_ver, r.from_at)) {
    const to = new Date(eff.getFullYear(), eff.getMonth(), eff.getDate() - 1); db.run('UPDATE policies SET to_at=?, state=? WHERE id=? AND ver=?', to.toISOString(), live ? 'expired' : prev.state, prev.id, prev.ver);
  }
}
function end(user, id, ver, { endDate, basis }) {
  if (!canAuthor(user)) throw forbidden(); const r = get_(id, ver); if (!r || r.state !== 'published') throw notFound();
  const dt = parseDate(endDate); if (!dt || dt < new Date(r.from_at)) throw bad('Ngày kết thúc không được trước ngày bắt đầu.'); if (!basis || !basis.trim()) throw bad('Vui lòng nhập số văn bản và đính kèm căn cứ.');
  const p = rowView(r); const dept = db.get('SELECT dept FROM products WHERE id=?', p.products[0]).dept; if (!user.inScope(dept)) throw forbidden();
  return require('./approvals').create(user, { type: 'Chính sách', objType: 'policy-end', objId: id, objVer: ver, title: `${id} v${ver}: ngừng áp dụng từ ${fmtDate(dt)}`, dept, diff: [{ f: 'Ngày kết thúc', o: r.to_at ? fmtDate(r.to_at) : '(không thời hạn)', n: fmtDate(dt) }, { f: 'Căn cứ', o: '—', n: basis }], payload: { endDate: dt.toISOString() }, note: basis });
}
function onEnded(d, payload) { const to = new Date(payload.endDate); db.run('UPDATE policies SET to_at=?, state=? WHERE id=? AND ver=?', to.toISOString(), clock.dayEnd(to) < clock.now() ? 'expired' : 'published', d.obj_id, d.obj_ver); }

/* ---------- Chọn chính sách theo ngày áp dụng (không lấy "bản gần nhất") ---------- */
// Chọn phiên bản chính sách dựa trên sản phẩm và ngày tính để tra cứu đúng chính sách tại thời điểm yêu
// cầu.
function policyFor(productId, date) {
  const t = date.getTime(); const rows = db.all("SELECT p.* FROM policies p JOIN policy_products pp ON pp.policy_id=p.id AND pp.ver=p.ver WHERE pp.product_id=? AND p.state IN ('published','approved','expired')", productId)
    .map(rowView).filter(p => new Date(p.from).getTime() <= t && (!p.to || clock.dayEnd(new Date(p.to)).getTime() >= t));
  return rows.sort((a, b) => b.ver - a.ver)[0] || null;
}
/* ---------- Công cụ tính hoa hồng (SCR06) ---------- */
// Kiểm tra quyền, chọn chính sách và quy đổi đầu vào về đồng. Khi lưu kết quả, lưu cả thông tin chính sách
// đã dùng để có thể đối chiếu về sau.
function calculate(user, { productId, date, value, unit, term, save }) {
  if (!user.canSeeCommission()) throw forbidden('Bạn chưa được cấp quyền xem hoa hồng.');
  const p = require('./products').full(require('./products').getRow(productId)); if (!p || !require('./products').visible(user, p)) throw notFound('Vui lòng chọn sản phẩm.');
  const d = date ? parseDate(date) : clock.now(); if (!d) throw bad('Ngày áp dụng không hợp lệ.');
  const pol = policyFor(productId, d); if (!pol) throw bad(`Chưa có chính sách hiệu lực cho ngày ${fmtDate(d)}.`);
  if (!(unit in commission.UNIT_MULT)) throw bad('Đơn vị nhập không hợp lệ.'); const s = String(value).trim().replace(/\./g, '').replace(',', '.');   // "." là dấu phân cách nghìn hiển thị (SCR06), bỏ trước khi tính
  if (!/^\d+(\.\d+)?$/.test(s) || !(Number(s) > 0)) throw bad('Giá trị phải lớn hơn 0.');
  if (pol.kind === 'term' && !term) throw bad('Vui lòng chọn kỳ hạn để xác định tỷ lệ.'); if (pol.kind === 'term' && pol.termRates[term] == null) throw bad('Kỳ hạn không có trong chính sách.');
  const out = commission.calc(pol, term, Number(s) * commission.UNIT_MULT[unit]);
  const res = { productId, productName: p.name, date: d.toISOString(), input: { value: Number(s), unit, term: term || null }, policy: { id: pol.id, ver: pol.ver, kind: pol.kind, basis: pol.basis, from: pol.from, to: pol.to, decision: pol.decision, snapshot: pol }, amount: out.amount, ratePct: out.ratePct ?? null, mode: out.mode, rows: out.rows,
    incentive: require('./products').incentiveShown(p) ? { text: p.incentive, until: p.incentiveUntil } : null, warning: p.distOverride === 'paused' ? 'Sản phẩm đang tạm dừng phân phối; kết quả chỉ để tham khảo.' : (pol.state === 'approved' ? 'Chính sách chưa có hiệu lực tại thời điểm hiện tại.' : null) };
  if (save) { const id = 'KQ-2026-' + String(db.nextSeq('result')).padStart(3, '0'); db.run('INSERT INTO saved_results(id,at,user_id,product_id,input,policy_snapshot,amount,result) VALUES(?,?,?,?,?,?,?,?)', id, clock.iso(clock.now()), user.id, productId, JSON.stringify(res.input), JSON.stringify(pol), out.amount, JSON.stringify(res)); res.savedId = id; audit.log(user.id, 'Lưu kết quả tính', id, '—', `${out.amount} đồng`, `${pol.id} v${pol.ver}`); }
  return res;
}
const savedResults = user => db.all('SELECT id,at,product_id,amount,input,policy_snapshot FROM saved_results WHERE user_id=? ORDER BY at DESC', user.id).map(r => ({ id: r.id, at: r.at, productId: r.product_id, amount: r.amount, input: jparse(r.input), policy: (() => { const p = jparse(r.policy_snapshot); return `${p.id} v${p.ver}`; })() }));
module.exports = { list, create, end, onApproved, onEnded, overlapFor, policyFor, calculate, savedResults, validate, rowView };

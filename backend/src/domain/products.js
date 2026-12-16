'use strict';
const cfg = require('../config');
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const stock = require('./stock');
const { bad, conflict, forbidden, notFound, jparse, norm, parseDate, fmtDate } = require('../util');

const TYPES = ['capital', 'service', 'book', 'proprietary'];
const DEPTS = ['KDV', 'TVTCDN', 'MG', 'DT', 'TD'];
const TYPE_PREFIX = { capital: 'SPV', service: 'DV', book: 'SKH', proprietary: 'TD' };
const AUDIENCES = ['Cá nhân', 'Tổ chức', 'NĐT chuyên nghiệp'];

/* ---------- Đọc / dựng đối tượng ---------- */
// Giải mã hàng CSDL và ghép các cột chuẩn với dữ liệu JSON để các luồng nghiệp vụ dùng cùng cấu trúc sản
// phẩm.
function full(row) {
  if (!row) return null;
  const d = jparse(row.data, {});
  return { id: row.id, dept: row.dept, type: row.type, name: row.name, state: row.state, version: row.version,
    open: row.open_at, close: row.close_at, effective: row.effective_at, distOverride: row.dist_override, pauseReason: row.pause_reason, pausedAt: row.paused_at,
    nodist: !!row.nodist, noLimit: !!row.no_limit, featured: !!row.featured, createdBy: row.created_by, dossierId: row.dossier_id, rev: row.rev,
    updatedAt: row.updated_at, pending: jparse(row.pending, null), editDraft: jparse(row.edit_draft, null), history: jparse(row.history, []), ...d };
}
const getRow = id => db.get('SELECT * FROM products WHERE id=?', id);
const dayEnd = v => clock.dayEnd(new Date(v));
function states(p, lots) {
  const n = clock.now();
  const appr = { draft: 'Nháp', checking: 'Chờ kiểm tra', returned: 'Yêu cầu sửa', approved: 'Đã duyệt chờ hiệu lực', published: 'Đang công bố', cancelled: 'Đã hủy' }[p.state];
  let dist;
  if (p.nodist) dist = 'Không phân phối'; else if (p.state !== 'published') dist = 'Chưa mở bán';
  else if (p.distOverride === 'paused') dist = 'Tạm dừng'; else if (p.open && new Date(p.open) > n) dist = 'Chưa mở bán';
  else if (p.close && dayEnd(p.close) < n) dist = 'Đóng bán'; else dist = 'Đang bán';
  let st;
  if (p.noLimit || p.nodist) st = { key: 'na', label: 'Không áp dụng' };
  else if (!lots.length) st = { key: 'unknown', label: 'Chưa cập nhật' };
  else { const av = lots.reduce((s, l) => s + stock.avail(l), 0); const stale = lots.some(stock.isStale);
    st = stale ? { key: 'stale', label: 'Quá hạn cập nhật' } : av <= 0 ? { key: 'out', label: 'Hết hàng' } : { key: 'ok', label: 'Còn nguồn hàng' }; }
  return { approval: appr, distribution: dist, stock: st };
}
const incentiveShown = p => !!p.incentive && (!p.incentiveUntil || dayEnd(p.incentiveUntil) >= clock.now());

// Kiểm tra khả năng nhìn thấy sản phẩm từ trạng thái và quyền người gọi trước khi tạo phản hồi chi tiết.
function visible(user, p) {
  if (p.nodist && !user.can('proprietary')) return false;                                   // SCR02-BR05
  if (p.state === 'cancelled') return false;
  if (['draft', 'checking', 'returned'].includes(p.state)) return user.inScope(p.dept) && user.hasRole('entry', 'checker', 'approver');
  return !user.hasRole('it');
}
// Che dữ liệu theo quyền: hoa hồng, nguồn hàng chi tiết, tài liệu hạn chế
function shape(user, p) {
  const lots = stock.lots(p.id); const st = states(p, lots);
  const out = { id: p.id, name: p.name, dept: p.dept, type: p.type, state: p.state, version: p.version, rev: p.rev, groups: p.groups || [],
    short: p.short, long: p.long, issuer: p.issuer, benefit: p.benefit, term: p.term, termRange: p.termRange, open: p.open, close: p.close, minAmt: p.minAmt, ccy: p.ccy,
    audience: p.audience || [], conditions: p.conditions, risks: p.risks || [], owner: p.owner, ext: p.ext, approvedBy: p.approvedBy, effective: p.effective, updatedAt: p.updatedAt,
    featured: p.featured, nodist: p.nodist, noLimit: p.noLimit, states: st, pending: p.pending ? { effective: p.pending.eff, version: p.pending.v } : null };
  out.incentive = incentiveShown(p) ? { text: p.incentive, until: p.incentiveUntil } : null;                    // SCR03-BR04
  if (user.canSeeCommission()) { out.commission = p.commission; out.commissionFrame = p.frame; out.policy = p.policy; }
  if (user.canSeeStockDetail()) out.lots = lots.map(stock.lotView);
  else if (st.stock.key === 'ok' || st.stock.key === 'out' || st.stock.key === 'stale') { const av = lots.reduce((s, l) => s + stock.avail(l), 0); out.stockAvailable = { value: stock.fromMilli(av), unit: lots[0] && lots[0].unit }; }
  const editor = user.inScope(p.dept) && user.hasRole('entry', 'checker', 'approver');
  out.docs = (p.docs || []).filter(d => (editor || d.scan === 'ok') && (d.sec !== 'restricted' || user.can('restricted')) && (d.sec !== 'internal' || !user.hasRole('lookup') || user.inScope(p.dept) || true))
    .map(d => ({ id: d.id, name: d.name, security: d.sec, scan: d.scan, version: d.ver }));
  if (editor) { out.history = p.history; out.editDraft = p.editDraft || null; }
  if (p.distOverride === 'paused') out.pauseReason = p.pauseReason;
  return out;
}

/* ---------- Danh sách / chi tiết ---------- */
function list(user, q = {}) {
  let rows = db.all("SELECT * FROM products WHERE state!='cancelled'").map(full).filter(p => visible(user, p));
  if (q.dept) rows = rows.filter(p => p.dept === q.dept || (p.groups || []).includes(q.dept));
  if (q.type) rows = rows.filter(p => p.type === q.type);
  if (q.state) rows = rows.filter(p => p.state === q.state);
  if (q.mine === '1') rows = rows.filter(p => user.inScope(p.dept));
  if (q.q) { const k = norm(q.q); rows = rows.filter(p => norm(p.name + ' ' + p.id + ' ' + (p.short || '')).includes(k)); }
  if (q.status) rows = rows.filter(p => states(p, stock.lots(p.id)).distribution === q.status);
  rows.sort((a, b) => (b.featured - a.featured) || String(b.updatedAt).localeCompare(a.updatedAt));
  const page = Math.max(1, +q.page || 1), size = Math.min(100, +q.size || 24);
  return { total: rows.length, page, size, items: rows.slice((page - 1) * size, page * size).map(p => shape(user, p)) };
}
function get(user, id) {
  const p = full(getRow(id)); if (!p || !visible(user, p)) throw notFound('Sản phẩm không tồn tại hoặc bạn không có quyền xem.');
  return shape(user, p);
}

/* ---------- Kiểm tra dữ liệu (SCR07-V01..V12) ---------- */
// Tập hợp lỗi theo trường để form có thể lưu nháp nhưng chặn gửi hồ sơ khi thiếu dữ liệu bắt buộc.
function validate(p) {
  const L = []; const add = (field, level, msg, code) => L.push({ field, level, message: msg, code });   // level: save | submit | warn
  const name = (p.name || '').trim();
  if (name.length < 5 || name.length > 150) add('name', 'submit', 'Tên sản phẩm phải từ 5 đến 150 ký tự.', 'V01');
  else { const dup = db.all("SELECT id,name FROM products WHERE state='published' AND dept=? AND id!=?", p.dept, p.id).find(x => norm(x.name) === norm(name)); if (dup) add('name', 'warn', `Đã có sản phẩm cùng tên đang công bố: ${dup.id}.`, 'V02'); }
  if (!TYPES.includes(p.type)) add('type', 'submit', 'Vui lòng chọn loại sản phẩm.');
  if (!(p.groups || []).length) add('groups', 'submit', 'Vui lòng chọn ít nhất một nhóm hiển thị.');
  if (!(p.short || '').trim()) add('short', 'submit', 'Vui lòng nhập mô tả ngắn (tối đa 200 ký tự).'); else if (p.short.length > 200) add('short', 'save', 'Mô tả ngắn tối đa 200 ký tự.');
  if (!(p.long || '').trim()) add('long', 'submit', 'Vui lòng nhập mô tả chi tiết.');
  if (!p.owner) add('owner', 'submit', 'Vui lòng chọn người phụ trách.');
  if (p.type === 'capital' && !p.noTerm && !(p.term || '').trim()) add('term', 'submit', 'Vui lòng nhập kỳ hạn đầu tư hoặc chọn “Không kỳ hạn”.');
  if (!p.open) add('open', 'submit', 'Vui lòng nhập ngày mở bán.');
  if (p.open && p.close && new Date(p.close) < new Date(p.open)) add('close', 'save', 'Ngày đóng bán không được trước ngày mở bán.', 'V03');
  if (p.open && new Date(p.open) < clock.dayStart(clock.now())) add('open', 'warn', 'Ngày mở bán đã qua; sản phẩm sẽ hiển thị Đang bán ngay khi được duyệt.', 'V04');
  if (p.minAmt != null && p.minAmt < 0) add('minAmt', 'save', 'Giá trị không được âm.', 'V06');
  if (p.type === 'capital' && (p.minAmt == null)) add('minAmt', 'submit', 'Vui lòng nhập mức tối thiểu (bắt buộc với sản phẩm vốn).');
  if (!(p.audience || []).length) add('audience', 'submit', 'Vui lòng chọn đối tượng khách hàng.');
  if (!(p.conditions || '').trim()) add('conditions', 'submit', 'Vui lòng nhập điều kiện tham gia.');
  if (((p.risks || []).join(' ')).trim().length < 20) add('risks', 'submit', 'Vui lòng nhập rủi ro chính (tối thiểu 20 ký tự).', 'V05');
  const lots = p.lotsDraft || [];
  if (['capital', 'book'].includes(p.type) && !p.noLimit && !lots.length) add('lots', 'submit', 'Khai báo ít nhất một lô hoặc chọn “Không áp dụng hạn mức”.');
  if (lots.some(l => !(Number(l.limit) >= 0))) add('lots', 'save', 'Giá trị không được âm.', 'V06');
  if (p.incentive && !p.incentiveUntil) add('incentiveUntil', 'submit', 'Vui lòng nhập ngày hết hạn ưu đãi.', 'V08');
  if (!(p.docs || []).some(d => d.scan === 'ok')) add('docs', 'submit', 'Cần ít nhất một tài liệu đã kiểm tra an toàn.', 'V09');
  return L;
}
const PICK = ['short', 'long', 'issuer', 'benefit', 'term', 'termRange', 'minAmt', 'ccy', 'audience', 'conditions', 'risks', 'owner', 'ext', 'groups', 'incentive', 'incentiveUntil', 'channel', 'noTerm', 'policy'];
function normInput(user, body, base = {}) {
  const b = { ...base, ...body };
  if (typeof body.riskText === 'string') b.risks = body.riskText.trim() ? [body.riskText.trim()] : [];
  for (const k of ['open', 'close', 'incentiveUntil']) if (k in body) { const d = body[k] ? parseDate(body[k]) : null; if (body[k] && !d) throw bad(`Ngày không hợp lệ: ${k}`); b[k] = d ? d.toISOString() : null; }
  if ('minAmt' in body) b.minAmt = body.minAmt === null || body.minAmt === '' ? null : Number(body.minAmt);
  if ('audience' in body && !Array.isArray(body.audience)) throw bad('audience phải là mảng.');
  if ((b.audience || []).some(a => !AUDIENCES.includes(a))) throw bad('Đối tượng khách hàng không hợp lệ.');
  return b;
}
const mapGroups = g => (g || []).filter(x => DEPTS.includes(x));

/* ---------- Nháp: tạo / sửa / gửi ---------- */
function newId(type) { return `${TYPE_PREFIX[type]}-${clock.now().getFullYear()}-${String(db.nextSeq('product-' + type)).padStart(3, '0')}`; }
function persist(row, p) {
  const data = {}; for (const k of ['short', 'long', 'issuer', 'benefit', 'term', 'termRange', 'minAmt', 'ccy', 'audience', 'conditions', 'risks', 'owner', 'ext', 'groups', 'incentive', 'incentiveUntil', 'channel', 'noTerm', 'policy', 'docs', 'approvedBy', 'commission', 'frame', 'priority', 'lotsDraft', 'liquidityText', 'audienceText']) if (p[k] !== undefined) data[k] = p[k];
  db.run('UPDATE products SET name=?, open_at=?, close_at=?, no_limit=?, data=?, rev=rev+1, updated_at=? WHERE id=?', p.name, p.open || null, p.close || null, p.noLimit ? 1 : 0, JSON.stringify(data), clock.iso(clock.now()), row.id);
}
function createDraft(user, body) {
  if (!user.hasRole('entry')) throw forbidden('Chỉ Cán bộ nhập liệu được tạo sản phẩm.');
  const dept = body.dept || user.dept; if (!DEPTS.includes(dept) || !user.inScope(dept)) throw forbidden('Phòng sở hữu nằm ngoài phạm vi của bạn.');
  if (!TYPES.includes(body.type)) throw bad('Vui lòng chọn loại sản phẩm.');
  if (body.type === 'proprietary' && !user.can('proprietary')) throw forbidden('Bạn chưa được cấp quyền danh mục tự doanh.');
  return db.tx(() => {
    const id = newId(body.type); const p = normInput(user, body, { ccy: 'VND', groups: [dept], docs: [], risks: [] });
    p.groups = mapGroups(p.groups); p.noLimit = body.noLimit != null ? !!body.noLimit : !['capital', 'book'].includes(body.type);
    if (Array.isArray(body.lots)) p.lotsDraft = body.lots.map(l => ({ id: String(l.id), unit: l.unit, limit: Number(l.limit) }));
    const v = validate({ ...p, id, dept, type: body.type }).filter(x => x.level === 'save'); if (v.length) throw bad(v[0].message, { errors: v });
    db.run('INSERT INTO products(id,dept,type,name,state,version,created_by,nodist,no_limit,updated_at,data) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, dept, body.type, p.name || '', 'draft', 0, user.id, body.type === 'proprietary' ? 1 : 0, p.noLimit ? 1 : 0, clock.iso(clock.now()), '{}');
    persist({ id }, { ...p, name: p.name || '' });
    audit.log(user.id, 'Tạo nháp sản phẩm', id, '—', 'Nháp v0.1', ''); return detail(user, id);
  });
}
function detail(user, id) { const p = full(getRow(id)); return { ...shape(user, p), validation: validate(toValidatable(p)) }; }
function toValidatable(p) { return { ...p, lotsDraft: p.lotsDraft || stock.lots(p.id).map(l => ({ limit: stock.fromMilli(l.limit_m), unit: l.unit })) }; }
function editableDraft(user, id) {
  const row = getRow(id); if (!row) throw notFound(); const p = full(row);
  if (!user.inScope(p.dept) || !user.hasRole('entry')) throw forbidden('Bạn không có quyền sửa nháp này.');
  if (!['draft', 'returned'].includes(p.state)) throw conflict('Hồ sơ đã khóa — không thể sửa khi đang kiểm tra/duyệt.');
  return { row, p };
}
// V12: kiểm tra phiên bản lạc quan — nếu rev khác, từ chối ghi đè
function updateDraft(user, id, body, expectedRev) {
  return db.tx(() => {
    const { row, p } = editableDraft(user, id);
    if (expectedRev != null && Number(expectedRev) !== row.rev) throw conflict('Hồ sơ đã được người khác cập nhật. Tải lại để xem thay đổi trước khi lưu.', { currentRev: row.rev });
    if ('type' in body && body.type !== p.type) throw bad('Không đổi được loại sản phẩm sau khi tạo.');
    const n = normInput(user, body, p); n.groups = mapGroups(n.groups);
    if (body.noLimit != null) n.noLimit = !!body.noLimit;
    if ('lots' in body) n.lotsDraft = (body.lots || []).map(l => ({ id: String(l.id), unit: l.unit, limit: Number(l.limit) }));
    const v = validate({ ...toValidatable(n), id, dept: p.dept, type: p.type }).filter(x => x.level === 'save'); if (v.length) throw bad(v[0].message, { errors: v });
    if (n.lotsDraft) { if (new Set(n.lotsDraft.map(l => l.unit)).size > 1) throw bad('Một lô chỉ dùng một đơn vị tính. Vui lòng tách lô.', { code: 'V07' }); }
    persist({ id }, { ...n, name: n.name || '' }); audit.log(user.id, 'Lưu nháp sản phẩm', id, `rev ${row.rev}`, `rev ${row.rev + 1}`, ''); return detail(user, id);
  });
}
// Kiểm tra nháp, dựng nội dung hồ sơ duyệt và khóa chỉnh sửa trong cùng giao dịch.
function submitDraft(user, id) {
  return db.tx(() => {
    const { row, p } = editableDraft(user, id); const v = validate(toValidatable(p)).filter(x => x.level !== 'warn');
    if (v.length) throw bad(`Còn ${v.length} trường bắt buộc chưa hoàn thiện.`, { errors: v });
    const dossiers = require('./approvals'); const lots = p.lotsDraft || [];
    const diff = [{ f: 'Mã sản phẩm', o: '—', n: p.id }, { f: 'Tên sản phẩm', o: '—', n: p.name }, { f: 'Kỳ hạn', o: '—', n: p.noTerm ? 'Không kỳ hạn' : p.term }, { f: 'Mức tối thiểu', o: '—', n: p.minAmt != null ? String(p.minAmt) : '—' }, { f: 'Rủi ro chính', o: '—', n: (p.risks || []).join('; ') }];
    const existing = p.dossierId && db.get('SELECT * FROM dossiers WHERE id=?', p.dossierId);
    let d;
    if (existing && existing.step === 'returned') d = dossiers.resubmit(user, existing, diff);
    else d = dossiers.create(user, { type: 'Sản phẩm mới', objType: 'product', objId: p.id, title: `${p.name} (mới)`, dept: p.dept, diff, effective: p.open && new Date(p.open) > clock.now() ? p.open : clock.iso(clock.now()), payload: { lots } });
    db.run("UPDATE products SET state='checking', dossier_id=?, rev=rev+1 WHERE id=?", d.id, id);
    return { dossierId: d.id, product: detail(user, id) };
  });
}
function cancelDraft(user, id) {
  return db.tx(() => { const { p } = editableDraft(user, id); if (p.version > 0) throw bad('Chỉ hủy được nháp chưa từng công bố.');
    db.run("UPDATE products SET state='cancelled', updated_at=? WHERE id=?", clock.iso(clock.now()), id); audit.log(user.id, 'Hủy nháp', id, 'Nháp', 'Đã hủy', 'Mã không tái sử dụng'); return { ok: true }; });
}

/* ---------- Sửa sản phẩm đang công bố: tạo hồ sơ, bản hiện hành không đổi cho đến khi có hiệu lực ---------- */
const CHANGEABLE = { minAmt: 'Mức tối thiểu', incentive: 'Ưu đãi NĐT', incentiveUntil: 'Hạn ưu đãi', close: 'Ngày đóng bán', term: 'Kỳ hạn', risks: 'Rủi ro chính', conditions: 'Điều kiện tham gia', short: 'Mô tả ngắn', long: 'Mô tả chi tiết' };
const show = (k, v) => v == null || v === '' ? '—' : k === 'close' || k === 'incentiveUntil' ? fmtDate(v) : Array.isArray(v) ? v.join('; ') : String(v);
// "Chưa nhập" (undefined), rỗng ('') và null coi là cùng một giá trị khi so sánh — tránh báo sai lệch do form không gửi trường chưa đụng tới
const isBlank = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const sameValue = (a, b) => (isBlank(a) && isBlank(b)) || JSON.stringify(a) === JSON.stringify(b);
// Nháp sửa bản công bố: chỉ lưu tạm trên máy chủ, KHÔNG đổi bản đang công bố, mở lại được trước khi gửi kiểm tra
// Nháp chỉnh sửa được lưu riêng trên sản phẩm đang công bố để người tra cứu tiếp tục thấy phiên bản hiện
// hành.
function saveEditDraft(user, id, body, expectedRev) {
  return db.tx(() => {
    const row = getRow(id); const p = full(row); if (!p || p.state !== 'published' || !user.inScope(p.dept) || !user.hasRole('entry')) throw forbidden('Bạn không có quyền sửa sản phẩm này.');
    if (expectedRev != null && Number(expectedRev) !== row.rev) throw conflict('Hồ sơ đã được người khác cập nhật. Tải lại để xem thay đổi trước khi lưu.', { currentRev: row.rev });
    const n = normInput(user, body, {}); const payload = {};
    for (const k of Object.keys(CHANGEABLE)) if (k in body || (k === 'risks' && 'riskText' in body)) payload[k] = n[k];
    const v = validate({ ...toValidatable({ ...p, ...payload }), id }).filter(x => x.level === 'save'); if (v.length) throw bad(v[0].message, { errors: v });
    db.run('UPDATE products SET edit_draft=?, rev=rev+1 WHERE id=?', JSON.stringify({ payload, savedAt: clock.iso(clock.now()), by: user.id }), id);
    return { rev: row.rev + 1, editDraft: payload };
  });
}
function proposeChange(user, id, body, effectiveInput) {
  return db.tx(() => {
    const p = full(getRow(id)); if (!p || p.state !== 'published' || !user.inScope(p.dept) || !user.hasRole('entry')) throw forbidden('Bạn không có quyền sửa sản phẩm này.');
    if (db.get("SELECT 1 x FROM dossiers WHERE obj_type='product' AND obj_id=? AND type IN ('Sửa sản phẩm','Gia hạn') AND step IN ('checking','approving','returned')", id)) throw conflict('Sản phẩm đang có hồ sơ sửa chưa xử lý xong.');
    const n = normInput(user, body, {}); const payload = {}; const diff = [];
    for (const k of Object.keys(CHANGEABLE)) if (k in body || (k === 'risks' && 'riskText' in body)) { const nv = n[k]; if (!sameValue(nv, p[k])) { payload[k] = nv; diff.push({ f: CHANGEABLE[k], o: show(k, p[k]), n: show(k, nv) }); } }
    if (!diff.length) throw bad('Không có thay đổi nào so với bản đang công bố.');
    const v = validate({ ...toValidatable({ ...p, ...payload }), id }).filter(x => x.level === 'save' || (x.level === 'submit' && Object.keys(payload).includes(x.field))); if (v.length) throw bad(v[0].message, { errors: v });
    diff.push({ f: 'Phiên bản', o: 'v' + p.version, n: 'v' + (p.version + 1) });
    const eff = effectiveInput ? parseDate(effectiveInput) : clock.now(); if (!eff) throw bad('Ngày hiệu lực không hợp lệ.');
    const onlyClose = Object.keys(payload).length === 1 && 'close' in payload;
    const d = require('./approvals').create(user, { type: onlyClose ? 'Gia hạn' : 'Sửa sản phẩm', objType: 'product', objId: id, title: `${p.name} — ${onlyClose ? 'gia hạn đóng bán' : 'sửa'} phiên bản v${p.version + 1}`, dept: p.dept, diff, effective: eff.toISOString(), payload });
    db.run('UPDATE products SET edit_draft=NULL WHERE id=?', id);        // đã gửi kiểm tra: xóa nháp tạm, theo dõi tiếp qua hồ sơ duyệt
    return { dossierId: d.id };
  });
}
// Gọi khi hồ sơ được duyệt (approvals) hoặc đến mốc hiệu lực (jobs)
// Áp dụng đề xuất đã duyệt, đồng thời cập nhật phiên bản và lịch sử để có thể truy lại thay đổi.
function applyChange(id, pend) {
  const p = full(getRow(id)); const data = { ...jparse(getRow(id).data, {}) };
  for (const [k, v] of Object.entries(pend.payload)) if (['close'].includes(k)) {} else data[k] = v;
  const hist = [...p.history, { v: pend.v, eff: pend.eff, by: pend.by, appr: pend.appr, note: pend.note, snap: { minAmt: pend.payload.minAmt ?? p.minAmt, incentive: pend.payload.incentive ?? p.incentive, close: pend.payload.close ?? p.close, term: pend.payload.term ?? p.term } }];
  db.run("UPDATE products SET data=?, close_at=COALESCE(?,close_at), version=?, effective_at=?, history=?, pending=NULL, rev=rev+1, updated_at=? WHERE id=?",
    JSON.stringify(data), 'close' in pend.payload ? (pend.payload.close || null) : null, pend.v, pend.eff, JSON.stringify(hist), clock.iso(clock.now()), id);
  if ('close' in pend.payload && !pend.payload.close) db.run('UPDATE products SET close_at=NULL WHERE id=?', id);
}

/* ---------- Tạm dừng khẩn cấp / sản phẩm tiêu biểu / nhân bản ---------- */
function pause(user, id, reason) {
  if (!user.can('pause')) throw forbidden('Bạn chưa được cấp quyền tạm dừng khẩn cấp.');
  if (!reason || reason.trim().length < 10) throw bad('Vui lòng nhập lý do tạm dừng (tối thiểu 10 ký tự).');
  return db.tx(() => { const p = full(getRow(id)); if (!p || p.state !== 'published' || !user.inScope(p.dept)) throw notFound();
    if (p.distOverride === 'paused') return { ok: true, already: true };
    db.run("UPDATE products SET dist_override='paused', pause_reason=?, paused_at=?, rev=rev+1 WHERE id=?", reason.trim(), clock.iso(clock.now()), id);
    audit.log(user.id, 'Tạm dừng phân phối', id, 'Đang bán', 'Tạm dừng', 'Lý do: ' + reason.trim());
    const to = [...new Set([...audit.usersInDept(p.dept), ...audit.usersWithRole('lookup', 'MG'), ...audit.usersWithRole('stock')])];
    audit.notify({ type: 'urgent', urgent: true, title: `Tạm dừng khẩn cấp: ${p.name}`, body: `Sản phẩm ${id} đã tạm dừng phân phối. Lý do: ${reason.trim()}`, route: ['scr04', id], to, actor: user.id });
    return { ok: true }; });
}
function requestRestore(user, id, reason) {
  if (!user.hasRole('entry', 'stock') || !reason || reason.trim().length < 10) throw bad('Vui lòng nhập lý do khôi phục (tối thiểu 10 ký tự).');
  const p = full(getRow(id)); if (!p || p.distOverride !== 'paused' || !user.inScope(p.dept)) throw notFound();
  const d = require('./approvals').create(user, { type: 'Khôi phục', objType: 'product', objId: id, title: `Khôi phục phân phối: ${p.name}`, dept: p.dept, diff: [{ f: 'Trạng thái phân phối', o: 'Tạm dừng', n: 'Đang bán' }, { f: 'Lý do', o: '—', n: reason.trim() }], note: reason.trim() });
  return { dossierId: d.id };
}
function setFeatured(user, id, on) {
  if (!user.hasRole('entry')) throw forbidden(); const p = full(getRow(id)); if (!p || p.state !== 'published' || !user.inScope(p.dept)) throw notFound();
  if (on && db.get('SELECT COUNT(*) c FROM products WHERE dept=? AND featured=1 AND id!=?', p.dept, id).c >= 3) throw bad('Mỗi phòng chỉ chọn tối đa 3 sản phẩm tiêu biểu.');
  db.run('UPDATE products SET featured=? WHERE id=?', on ? 1 : 0, id); audit.log(user.id, 'Chọn sản phẩm tiêu biểu', id, on ? 'Không' : 'Có', on ? 'Có' : 'Không'); return { ok: true };
}
function clone(user, id) {
  if (!user.hasRole('entry')) throw forbidden(); const p = full(getRow(id)); if (!p || !visible(user, p) || !user.inScope(p.dept)) throw notFound();
  const body = { type: p.type, dept: p.dept, name: p.name + ' (bản sao)', short: p.short, long: p.long, issuer: p.issuer, term: p.term, minAmt: p.minAmt, audience: p.audience, conditions: p.conditions, riskText: (p.risks || []).join('\n'), groups: p.groups, noLimit: p.noLimit };
  const r = createDraft(user, body); audit.log(user.id, 'Nhân bản sản phẩm', r.id, id, r.id, 'Không sao chép trạng thái duyệt, nguồn hàng, lịch sử'); return r;
}

/* ---------- Tài liệu ---------- */
function attachFile(user, productId, file) {
  db.tx(() => {
    const { row } = editableDraft(user, productId);
    const data = jparse(row.data, {});
    data.docs = [...(data.docs || []), { id: file.id, name: file.name, sec: file.security, scan: file.scan, ver: 'v1' }];
    db.run('UPDATE products SET data=?, rev=rev+1 WHERE id=?', JSON.stringify(data), productId);
  });
}
function detachFile(user, productId, fileId) {
  db.tx(() => {
    const { row } = editableDraft(user, productId);
    const data = jparse(row.data, {});
    const existing = data.docs || [];
    data.docs = existing.filter(doc => doc.id !== fileId);
    if (data.docs.length === existing.length) throw notFound('Không tìm thấy tài liệu.');
    db.run('UPDATE products SET data=?, rev=rev+1 WHERE id=?', JSON.stringify(data), productId);
    audit.log(user.id, 'Gỡ tài liệu khỏi nháp', productId, fileId, '—', '');
  });
}
function setDocScan(fileId, scan) {
  for (const r of db.all('SELECT id,data FROM products')) { const d = jparse(r.data, {}); if ((d.docs || []).some(x => x.id === fileId)) { d.docs.forEach(x => { if (x.id === fileId) x.scan = scan; }); db.run('UPDATE products SET data=? WHERE id=?', JSON.stringify(d), r.id); } }
}

/* ---------- Dùng chung ---------- */
module.exports = { full, getRow, shape, visible, states, list, get, detail, validate, createDraft, updateDraft, submitDraft, cancelDraft, proposeChange, saveEditDraft, applyChange, pause, requestRestore, setFeatured, clone, attachFile, detachFile, setDocScan, incentiveShown, TYPES, DEPTS, newId };

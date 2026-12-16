'use strict';
const crypto = require('node:crypto');
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const stock = require('./stock');
const products = require('./products');
const { readSheet } = require('../xlsx');
const { bad, conflict, forbidden, notFound, jparse, parseDate, norm, fmtDate } = require('../util');

const MAX_ROWS = 2000, MAX_BYTES = 5 * 1024 * 1024;
const TYPE_BY_NAME = { 'san pham von': 'capital', 'dich vu': 'service', 'sach, khoa hoc': 'book', 'danh muc noi bo': 'proprietary' };
const text = v => (v == null ? '' : String(v).trim());
const excelDate = v => { if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)); return parseDate(v); };

function validateRows(user, template, sheet, rule) {
  const errors = [], dups = [], valid = []; const rows = sheet.rows; const data = [];
  for (let i = 3; i < rows.length; i++) if (rows[i] && rows[i].some(c => c != null && c !== '')) data.push({ n: i + 1, c: rows[i] });
  if (data.length > MAX_ROWS) throw bad('Tệp vượt giới hạn 2.000 dòng. Vui lòng chia nhỏ.');
  if (sheet.formulas) {
    const cells = sheet.formulaCells.map(ref => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return `Dòng ${m[2]}, cột ${m[1]}`; });
    const list = cells.slice(0, 5).join(' · ') + (cells.length > 5 ? ` · và ${cells.length - 5} ô khác` : '');
    throw bad(`Tệp chứa ${sheet.formulas} ô công thức — không chấp nhận (V06): ${list}. Vui lòng dán giá trị thay cho công thức.`);
  }
  const err = (row, col, val, msg, hint) => errors.push({ row, col, value: text(val), message: `Dòng ${row}, cột ${col}: ${msg}`, hint });
  for (const { n, c } of data) {
    const before = errors.length;
    if (template === 'san_pham') {
      const [name, grp, dept, owner, short, aud, term, open, close, minAmt, ccy, risk, inc, incUntil] = c;
      const type = TYPE_BY_NAME[norm(grp)];
      if (text(name).length < 5 || text(name).length > 150) err(n, 'Tên sản phẩm', name, 'phải từ 5 đến 150 ký tự.', 'Nhập tên đầy đủ');
      if (!type) err(n, 'Nhóm', grp, 'không thuộc danh mục.', 'Chọn trong sheet Danh_muc_ma');
      if (!products.DEPTS.includes(text(dept))) err(n, 'Phòng sở hữu', dept, 'mã phòng không tồn tại.', 'KDV | TVTCDN | MG | DT | TD');
      else if (!user.inScope(text(dept))) err(n, 'Phòng sở hữu', dept, `phòng ${text(dept)} ngoài phạm vi nhập của bạn.`, 'Chỉ nhập cho phòng được phân quyền');
      if (!text(short)) err(n, 'Mô tả ngắn', short, 'thiếu dữ liệu bắt buộc.', 'Nhập mô tả ≤ 200 ký tự');
      if (text(risk).length < 20) err(n, 'Rủi ro chính', risk, text(risk) ? 'phải từ 20 ký tự.' : 'thiếu dữ liệu bắt buộc.', 'Nhập tối thiểu 20 ký tự');
      if (/^[=+\-@]/.test(text(short)) || /^[=+\-@]/.test(text(name))) err(n, 'Văn bản', short, 'ô bắt đầu bằng = + - @ không được chấp nhận.', 'Bỏ ký tự đầu hoặc nhập lại');
      const o = open == null ? null : excelDate(open), cl = close == null ? null : excelDate(close);
      if (open != null && !o) err(n, 'Ngày mở bán', open, 'sai định dạng ngày.', 'Dùng dd/mm/yyyy'); if (close != null && !cl) err(n, 'Ngày đóng bán', close, 'sai định dạng ngày.', 'Dùng dd/mm/yyyy');
      if (o && cl && cl < o) err(n, 'Ngày đóng bán', close, 'không được trước ngày mở bán.', '');
      if (minAmt != null && !(Number(minAmt) >= 0)) err(n, 'Mức tối thiểu', minAmt, 'phải là số không âm.', '');
      const audl = text(aud).split(/[;,]/).map(s => s.trim()).filter(Boolean); if (!audl.length || audl.some(a => !['Cá nhân', 'Tổ chức', 'NĐT chuyên nghiệp'].includes(a))) err(n, 'Đối tượng khách hàng', aud, 'không hợp lệ.', 'Cá nhân; Tổ chức; NĐT chuyên nghiệp');
      if (errors.length === before) {
        const dupName = db.get("SELECT id FROM products WHERE dept=? AND state!='cancelled'", text(dept)) && db.all("SELECT id,name FROM products WHERE dept=? AND state!='cancelled'", text(dept)).find(p => norm(p.name) === norm(name));
        const item = { row: n, name: text(name), type, dept: text(dept), owner: text(owner), short: text(short), audience: audl, term: text(term), open: o && o.toISOString(), close: cl && cl.toISOString(), minAmt: minAmt == null ? null : Number(minAmt), risk: text(risk), incentive: text(inc), incentiveUntil: incUntil ? excelDate(incUntil)?.toISOString() : null };
        if (dupName) dups.push({ row: n, value: dupName.id, message: `Dòng ${n}: trùng tên với ${dupName.id} — xử lý theo quy tắc đã chọn.`, hint: 'Chọn quy tắc trùng mã', item, existingId: dupName.id }); else valid.push(item);
      }
    } else if (template === 'lo') {
      const [pid, lot, unit, limit, , basis] = c; const p = db.get('SELECT * FROM products WHERE id=?', text(pid));
      if (!p) err(n, 'Mã sản phẩm', pid, 'không tồn tại.', ''); else if (!user.inScope(p.dept)) err(n, 'Mã sản phẩm', pid, 'ngoài phạm vi nhập của bạn.', '');
      if (!text(lot)) err(n, 'Mã lô', lot, 'thiếu dữ liệu bắt buộc.', ''); if (!(text(unit) in stock.DEC)) err(n, 'Đơn vị', unit, 'không hợp lệ.', 'tỷ đồng | cuốn | suất');
      if (!(Number(limit) >= 0) || limit == null) err(n, 'Hạn mức', limit, 'phải là số không âm.', ''); if (!text(basis)) err(n, 'Căn cứ', basis, 'thiếu dữ liệu bắt buộc.', '');
      if (errors.length === before) {
        // BR07: một sản phẩm chỉ dùng một đơn vị tính cho mọi lô — đối chiếu với lô đã có trong CSDL và với các dòng khác cùng sản phẩm trong chính tệp này
        const dbUnit = db.get('SELECT unit FROM lots WHERE product_id=? LIMIT 1', text(pid));
        const batchUnit = valid.find(v => v.productId === text(pid));
        const refUnit = (dbUnit && dbUnit.unit) || (batchUnit && batchUnit.unit);
        if (refUnit && refUnit !== text(unit)) err(n, 'Đơn vị', unit, `không khớp đơn vị "${refUnit}" đang dùng cho sản phẩm ${text(pid)} — một sản phẩm chỉ dùng một đơn vị tính (BR07).`, refUnit);
        else {
          const item = { row: n, productId: text(pid), lotId: text(lot), unit: text(unit), limit: Number(limit), basis: text(basis) };
          if (db.get('SELECT 1 x FROM lots WHERE product_id=? AND lot_id=?', item.productId, item.lotId)) dups.push({ row: n, value: `${item.productId}/${item.lotId}`, message: `Dòng ${n}: lô ${item.productId}/${item.lotId} đã tồn tại.`, hint: 'Điều chỉnh hạn mức qua hồ sơ duyệt', item }); else valid.push(item);
        }
      }
    }
  }
  return { total: data.length, valid, errors, dups };
}
// Bước xem trước kiểm tra quyền, mẫu và dấu vân tay của tệp, sau đó lưu kết quả theo đợt. Đợt đã hủy trước
// khi tạo dữ liệu cho phép tải lại cùng tệp.
function validate(user, { template, filename, contentBase64, rule }) {
  if (!user.can('import')) throw forbidden('Bạn chưa được cấp quyền nhập dữ liệu Excel.');
  if (!['san_pham', 'lo'].includes(template)) throw bad('Mẫu nhập chưa hỗ trợ (san_pham | lo).');
  if (!/\.xlsx$/i.test(filename || '')) throw bad('Tệp không đúng mẫu. Vui lòng tải mẫu mới.');
  const buf = Buffer.from(contentBase64 || '', 'base64'); if (!buf.length) throw bad('Thiếu nội dung tệp.'); if (buf.length > MAX_BYTES) throw bad('Tệp vượt giới hạn 5 MB. Vui lòng chia nhỏ.');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  return db.tx(() => {
    const prev = db.get('SELECT id,status,created FROM import_batches WHERE template=? AND sha256=? AND user_id=?', template, sha, user.id);
    if (prev && (prev.status !== 'cancelled' || prev.created > 0)) return { duplicateOf: prev.id, message: `Đợt ${prev.id} đã được xử lý trước đó với cùng tệp; chạy lại không nhân đôi dữ liệu.` };
    let sheet; try { sheet = readSheet(buf); } catch (e) { throw bad(e.message); }
    const hdr = (sheet.rows[0] && sheet.rows[0][0]) || '';
    const tag = template === 'san_pham' ? 'MAU-SP' : 'MAU-LO';
    if (!String(hdr).includes(tag)) throw bad(`Tệp không đúng mẫu ${tag} phiên bản 1. Vui lòng tải mẫu mới.`);
    const r = validateRows(user, template, sheet, rule);
    const now = clock.now();
    const id = `IMP-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(db.nextSeq('import')).padStart(3, '0')}`;
    const errors = [...r.errors, ...r.dups.map(d => ({ row: d.row, value: d.value, message: d.message, hint: d.hint, duplicate: true }))];
    db.run(`INSERT INTO import_batches(id,template,filename,sha256,user_id,at,total,valid,errors,status,rows)
      VALUES(?,?,?,?,?,?,?,?,?,'validated',?)
      ON CONFLICT(template,sha256,user_id) DO UPDATE SET id=excluded.id, filename=excluded.filename,
        at=excluded.at, total=excluded.total, valid=excluded.valid, errors=excluded.errors,
        status=excluded.status, rows=excluded.rows`,
    id, template, filename, sha, user.id, clock.iso(now), r.total, r.valid.length, JSON.stringify(errors),
    JSON.stringify({ valid: r.valid, dups: r.dups.map(d => d.item) }));
    return { batchId: id, total: r.total, valid: r.valid.length, errors: r.errors, duplicates: r.dups.map(({ item, ...x }) => x), preview: r.valid.slice(0, 20) };
  });
}
// Tạo bản ghi từ dữ liệu đã kiểm tra và đóng đợt nhập trong một giao dịch. Gọi lại đợt đã xác nhận trả số
// lượng trước đó.
function commit(user, batchId, { rule }) {
  if (!['skip', 'newdraft'].includes(rule)) throw bad('Chọn quy tắc trùng mã: skip | newdraft.');
  return db.tx(() => {
    const b = db.get('SELECT * FROM import_batches WHERE id=?', batchId); if (!b || b.user_id !== user.id) throw notFound('Không tìm thấy đợt nhập.');
    if (b.status === 'committed') return { batchId, alreadyCommitted: true, created: b.created };           // idempotent (BR02)
    if (b.status !== 'validated') throw conflict('Đợt nhập không còn ở trạng thái chờ xác nhận.');
    const { valid, dups } = jparse(b.rows, { valid: [], dups: [] }); let created = 0; const ids = [];
    const make = (it) => { // luôn tạo ở trạng thái Nháp — không tự công bố (BR01)
      const r = products.createDraft(user, { type: it.type, dept: it.dept, name: it.name, short: it.short, long: it.short, owner: it.owner || user.name, audience: it.audience, term: it.term, open: it.open, close: it.close, minAmt: it.minAmt, riskText: it.risk, incentive: it.incentive, incentiveUntil: it.incentiveUntil, groups: [it.dept], noLimit: true, conditions: '' });
      db.run('UPDATE products SET import_batch=? WHERE id=?', batchId, r.id); ids.push(r.id); created++; };
    if (b.template === 'san_pham') { valid.forEach(make); if (rule === 'newdraft') dups.forEach(make); }
    else for (const it of valid) { const p = db.get('SELECT * FROM products WHERE id=?', it.productId); if (!p) continue;
      db.run('INSERT INTO lots(product_id,lot_id,unit,limit_m,dist_m,hold_m,updated_at) VALUES(?,?,?,?,0,0,?)', it.productId, it.lotId, it.unit, stock.toMilli(String(it.limit), it.unit), clock.iso(clock.now())); db.run('UPDATE products SET no_limit=0 WHERE id=?', it.productId); ids.push(`${it.productId}/${it.lotId}`); created++; }
    db.run("UPDATE import_batches SET status='committed', rule=?, created=? WHERE id=?", rule, created, batchId);
    audit.log(user.id, 'Nhập Excel', batchId, '—', `${created} bản ghi`, b.filename);
    return { batchId, created, skipped: rule === 'skip' ? dups.length : 0, errors: jparse(b.errors, []).filter(e => !e.duplicate).length, ids };
  });
}
function cancel(user, batchId) {
  return db.tx(() => {
    const b = db.get('SELECT status FROM import_batches WHERE id=? AND user_id=?', batchId, user.id);
    if (!b) throw notFound();
    if (b.status !== 'validated') throw conflict('Chỉ hủy được đợt chưa xác nhận.');
    db.run("UPDATE import_batches SET status='cancelled' WHERE id=?", batchId);
    return { ok: true };
  });
}
// Hoàn tác bằng đợt điều chỉnh: hủy nháp (không xóa), chỉ khi dữ liệu chưa gửi duyệt (BR06)
function undo(user, batchId) {
  return db.tx(() => { const b = db.get('SELECT * FROM import_batches WHERE id=? AND user_id=?', batchId, user.id); if (!b) throw notFound(); if (b.status === 'undone') return { adjustmentId: b.undone_by, already: true }; if (b.status !== 'committed') throw conflict('Đợt chưa được xác nhận.');
    if (b.template !== 'san_pham') throw bad('Hoàn tác chỉ áp dụng cho đợt nhập sản phẩm.');
    const ps = db.all('SELECT id,state FROM products WHERE import_batch=?', batchId); if (ps.some(p => p.state !== 'draft')) throw conflict('Có bản ghi đã gửi duyệt — không thể hoàn tác cả đợt.');
    ps.forEach(p => db.run("UPDATE products SET state='cancelled', updated_at=? WHERE id=?", clock.iso(clock.now()), p.id)); const adj = 'ADJ-' + batchId.slice(4); db.run("UPDATE import_batches SET status='undone', undone_by=? WHERE id=?", adj, batchId);
    audit.log(user.id, 'Hoàn tác đợt nhập', batchId, `${ps.length} bản nháp`, `Hủy ${ps.length} bản nháp`, adj); return { adjustmentId: adj, cancelled: ps.length }; });
}
const batches = user => db.all('SELECT id,template,filename,at,total,valid,status,created,undone_by FROM import_batches WHERE user_id=? ORDER BY at DESC', user.id);
module.exports = { validate, commit, cancel, undo, batches };

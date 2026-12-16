'use strict';
const cfg = require('../config');
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const stock = require('./stock');
const { bad, conflict, forbidden, notFound, jparse, fmtDate } = require('../util');

const STEP_LABEL = { checking: 'Chờ kiểm tra', approving: 'Chờ duyệt', returned: 'Yêu cầu sửa', rejected: 'Từ chối', done: 'Đã duyệt' };
const view = r => ({ id: r.id, type: r.type, objType: r.obj_type, objId: r.obj_id, objVer: r.obj_ver, title: r.title, dept: r.dept, by: r.by_user, byName: audit.userName(r.by_user),
  createdAt: r.created_at, step: r.step, stepLabel: STEP_LABEL[r.step], effective: r.effective_at, rev: r.rev, decidedAt: r.decided_at,
  dueAt: ['checking', 'approving'].includes(r.step) ? clock.iso(clock.addWorkdays(new Date(r.created_at), cfg.biz.slaWorkdays)) : null,
  diff: jparse(r.diff, []), history: jparse(r.history, []), payload: jparse(r.payload, {}) });
const row = id => { const r = db.get('SELECT * FROM dossiers WHERE id=?', id); if (!r) throw notFound('Không tìm thấy hồ sơ.'); return r; };

function create(user, { type, objType, objId, objVer, title, dept, diff, effective, payload, note }) {
  const id = 'AP-0' + String(400 + db.nextSeq('dossier'));
  const now = clock.iso(clock.now());
  db.run('INSERT INTO dossiers(id,type,obj_type,obj_id,obj_ver,title,dept,by_user,created_at,step,effective_at,rev,diff,payload,history) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id, type, objType, objId, objVer ?? null, title, dept, user.id, now, 'checking', effective || now, 1, JSON.stringify(diff || []), JSON.stringify(payload || {}),
    JSON.stringify([{ step: 'Gửi kiểm tra', by: user.name, at: now, dec: 'Gửi', note: note || '' }]));
  audit.log(user.id, 'Gửi kiểm tra', objId, 'Nháp', 'Chờ kiểm tra', id + (note ? ' • ' + note : ''));
  audit.notify({ type: 'approval', title: `Hồ sơ ${id} chờ kiểm tra`, body: title, route: ['scr08', id], to: audit.usersWithRole('checker', dept), actor: user.id });
  return view(row(id));
}
// Dùng lại hồ sơ đã trả, thêm lịch sử gửi lại và cập nhật thời điểm tính hạn xử lý.
function resubmit(user, d, diff) {
  const hist = jparse(d.history, []); hist.push({ step: 'Gửi lại', by: user.name, at: clock.iso(clock.now()), dec: 'Gửi', note: 'Đã sửa theo yêu cầu.' });
  db.run("UPDATE dossiers SET step='checking', rev=rev+1, diff=?, history=?, created_at=? WHERE id=?", JSON.stringify(diff || jparse(d.diff, [])), JSON.stringify(hist), clock.iso(clock.now()), d.id);
  audit.log(user.id, 'Gửi lại kiểm tra', d.obj_id, 'Yêu cầu sửa', 'Chờ kiểm tra', d.id);
  audit.notify({ type: 'approval', title: `Hồ sơ ${d.id} chờ kiểm tra (gửi lại)`, body: d.title, route: ['scr08', d.id], to: audit.usersWithRole('checker', d.dept), actor: user.id });
  return view(row(d.id));
}
const canProcess = (user, d) => {
  if (d.by_user === user.id) return false;                                       // tách bạch người lập – kiểm tra – duyệt
  if (d.step === 'checking') return user.hasRole('checker') && user.inScope(d.dept);
  if (d.step === 'approving') return user.hasRole('approver') && user.inScope(d.dept);
  return false;
};
function list(user, q = {}) {
  if (!user.hasRole('entry', 'checker', 'approver')) throw forbidden();
  const all = db.all('SELECT * FROM dossiers ORDER BY created_at DESC').filter(d => user.inScope(d.dept) || d.by_user === user.id);
  const mine = all.filter(d => canProcess(user, d));
  const returned = all.filter(d => jparse(d.history, []).some(h => h.by === user.name && h.dec === 'Trả lại'));
  const own = all.filter(d => d.by_user === user.id);
  const handled = all.filter(d => ['done', 'rejected'].includes(d.step) || jparse(d.history, []).some(h => h.by === user.name));
  const bucket = { mine, returned, own, done: handled }[q.status || (user.hasRole('checker', 'approver') ? 'mine' : 'own')] || mine;
  const items = bucket.filter(d => !q.type || d.type === q.type).map(view);
  const month = clock.now().getMonth();
  return { counts: { mine: mine.length, returned: returned.length, own: own.length, doneThisMonth: all.filter(d => d.step === 'done' && d.decided_at && new Date(d.decided_at).getMonth() === month).length }, items };
}
function get(user, id) {
  const d = row(id); if (!user.inScope(d.dept) && d.by_user !== user.id) throw notFound();
  return { ...view(d), canProcess: canProcess(user, d), isOwn: d.by_user === user.id };
}

/* ---------- Xử lý: kiểm tra đạt / duyệt / trả lại / từ chối ---------- */
// Kiểm tra bước xử lý, người lập, phạm vi và phiên bản hồ sơ trước khi ghi. Trạng thái, tác động nghiệp
// vụ, nhật ký và thông báo cùng nằm trong giao dịch.
function act(user, id, { action, note, rev, confirmPast }) {
  return db.tx(() => {
    const d = row(id);
    if (!['check', 'approve', 'return', 'reject'].includes(action)) throw bad('Hành động không hợp lệ (check | approve | return | reject).');
    if (d.by_user === user.id) throw forbidden('Bạn không thể kiểm tra hoặc duyệt hồ sơ do chính mình lập.');          // V03
    if (!canProcess(user, d)) {
      if (['done', 'rejected', 'returned'].includes(d.step) || (d.step === 'approving' && action === 'check')) return { alreadyProcessed: true, dossier: view(d) };   // idempotent
      throw forbidden('Phạm vi ủy quyền của bạn đã hết hiệu lực đối với hồ sơ này.');                                    // V04
    }
    if (action === 'check' && d.step !== 'checking') throw conflict('Hồ sơ không ở bước kiểm tra.');
    if (action === 'approve' && d.step !== 'approving') throw conflict('Hồ sơ chưa qua bước kiểm tra.');
    if (rev == null || Number(rev) !== d.rev) throw conflict('Hồ sơ đã được cập nhật sau khi bạn mở. Vui lòng tải lại trước khi quyết định.', { currentRev: d.rev });   // V02
    note = (note || '').trim();
    if ((action === 'return' || action === 'reject') && !note) throw bad('Vui lòng nhập lý do trả lại hoặc từ chối.');   // V01
    if (action === 'reject' && d.step !== 'approving') throw bad('Chỉ từ chối được ở bước duyệt cuối.');
    const now = clock.now(); const hist = jparse(d.history, []);
    const push = (step, dec) => hist.push({ step, by: user.name, at: clock.iso(now), dec, note });
    if (action === 'approve') {
      const eff = new Date(d.effective_at || now);
      if (eff < clock.dayStart(now) && !confirmPast) throw conflict('Ngày hiệu lực đề xuất đã qua; nếu duyệt, nội dung công bố ngay. Gửi confirmPast=true để xác nhận.', { code: 'V05', needConfirm: true });
      if (d.obj_type === 'policy') { const ov = require('./policies').overlapFor(d.obj_id, d.obj_ver); if (ov) throw conflict(`Trùng phạm vi hiệu lực với ${ov.id} v${ov.ver}. Trả lại để người lập điều chỉnh.`, { code: 'V06' }); }
    }
    let step, newStep;
    if (action === 'check') { push('Kiểm tra', 'Kiểm tra đạt'); newStep = 'approving'; }
    else if (action === 'approve') { push('Duyệt', 'Duyệt'); newStep = 'done'; }
    else if (action === 'return') { push('Trả lại', 'Trả lại'); newStep = 'returned'; }
    else { push('Từ chối', 'Từ chối'); newStep = 'rejected'; }
    db.run('UPDATE dossiers SET step=?, history=?, rev=rev+1, decided_at=? WHERE id=?', newStep, JSON.stringify(hist), newStep === 'done' ? clock.iso(now) : d.decided_at, id);
    const nd = row(id);
    reflect(nd, newStep, user, note);
    if (action === 'check') { audit.log(user.id, 'Kiểm tra đạt', d.obj_id, 'Chờ kiểm tra', 'Chờ duyệt', id); audit.notify({ type: 'approval', title: `Hồ sơ ${id} chờ duyệt`, body: d.title, route: ['scr08', id], to: audit.usersWithRole('approver', d.dept), actor: user.id }); }
    if (action === 'approve') { const imm = applyApproval(nd, user); audit.log(user.id, 'Duyệt', d.obj_id, 'Chờ duyệt', imm ? 'Đang công bố' : 'Đã duyệt chờ hiệu lực', id);
      audit.notify({ type: 'approval', title: `Hồ sơ ${id} đã được duyệt`, body: d.title + (imm ? '' : ` — hiệu lực ${fmtDate(d.effective_at)}`), route: ['scr08', id], to: [d.by_user], actor: user.id }); }
    if (action === 'return') { audit.log(user.id, 'Trả lại', d.obj_id, 'Đang xử lý', 'Yêu cầu sửa', id + ' • ' + note); audit.notify({ type: 'returned', title: `Hồ sơ ${id} bị trả lại`, body: 'Lý do: ' + note, route: ['scr08', id], to: [d.by_user], actor: user.id }); }
    if (action === 'reject') { audit.log(user.id, 'Từ chối', d.obj_id, 'Chờ duyệt', 'Từ chối', id + ' • ' + note); audit.notify({ type: 'returned', title: `Hồ sơ ${id} bị từ chối`, body: 'Lý do: ' + note + ' (bản đang công bố, nếu có, giữ nguyên)', route: ['scr08', id], to: [d.by_user], actor: user.id }); }
    return { alreadyProcessed: false, dossier: view(row(id)) };
  });
}
// Đồng bộ trạng thái đối tượng với bước hồ sơ (trước khi duyệt)
function reflect(d, step, user) {
  if (d.obj_type === 'policy') { const map = { approving: 'approving', returned: 'returned', rejected: 'rejected', checking: 'checking' }; if (map[step]) db.run('UPDATE policies SET state=? WHERE id=? AND ver=?', map[step], d.obj_id, d.obj_ver); }
  if (d.obj_type === 'product' && ['Sản phẩm mới'].includes(d.type)) { const m = { approving: 'checking', returned: 'returned', rejected: 'returned' }; if (m[step]) db.run('UPDATE products SET state=? WHERE id=?', m[step], d.obj_id); }
}
// Áp dụng quyết định theo loại đối tượng. Sản phẩm hoặc phiên bản có ngày hiệu lực tương lai được lưu để
// tác vụ định kỳ công bố đúng thời điểm.
function applyApproval(d, approver) {
  const now = clock.now(); const eff = new Date(d.effective_at || now); const immediate = eff <= clock.dayEnd(now); const payload = jparse(d.payload, {});
  const products = require('./products');
  if (d.obj_type === 'product') {
    const p = products.full(products.getRow(d.obj_id));
    if (d.type === 'Sản phẩm mới') {
      const lotsIn = payload.lots || [];
      for (const l of lotsIn) { db.run('INSERT INTO lots(product_id,lot_id,unit,limit_m,dist_m,hold_m,updated_at) VALUES(?,?,?,?,0,0,?)', p.id, l.id, l.unit, stock.toMilli(String(l.limit), l.unit), clock.iso(now)); }
      const hist = [{ v: 1, eff: clock.iso(eff), by: audit.userName(d.by_user), appr: approver.name, note: 'Tạo mới', snap: { minAmt: p.minAmt, incentive: p.incentive, close: p.close, term: p.term } }];
      const data = jparse(products.getRow(p.id).data, {}); data.approvedBy = approver.name; delete data.lotsDraft;
      db.run('UPDATE products SET state=?, version=1, effective_at=?, history=?, data=?, rev=rev+1, updated_at=? WHERE id=?', immediate ? 'published' : 'approved', clock.iso(eff), JSON.stringify(hist), JSON.stringify(data), clock.iso(now), p.id);
    } else if (['Sửa sản phẩm', 'Gia hạn'].includes(d.type)) {
      const pend = { eff: clock.iso(eff), payload, v: p.version + 1, by: audit.userName(d.by_user), appr: approver.name, note: d.title };
      if (immediate) products.applyChange(p.id, pend); else db.run('UPDATE products SET pending=? WHERE id=?', JSON.stringify(pend), p.id);
    } else if (d.type === 'Khôi phục') {
      db.run("UPDATE products SET dist_override=NULL, pause_reason=NULL, paused_at=NULL, rev=rev+1 WHERE id=?", p.id);
      audit.notify({ type: 'urgent', title: `Đã khôi phục phân phối: ${p.name}`, body: `Sản phẩm ${p.id} được duyệt khôi phục.`, route: ['scr04', p.id], to: audit.usersInDept(p.dept), actor: approver.id });
    }
  } else if (d.obj_type === 'lot') stock.applyLimit({ ...d, payload: { ...payload, basis: payload.basis || d.id } }, d.by_user);
  else if (d.obj_type === 'policy') require('./policies').onApproved(d, approver, immediate);
  else if (d.obj_type === 'policy-end') require('./policies').onEnded(d, payload);
  return immediate;
}
module.exports = { create, resubmit, list, get, act, view, canProcess, applyApproval };

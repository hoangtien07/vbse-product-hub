'use strict';
// Xuất báo cáo (SCR12-AC04): <=10.000 dòng trả .xlsx ngay; > 10.000 dòng giao cho worker_threads xử lý nền,
// trả về ngay jobId, báo qua Trung tâm thông báo khi xong. Dữ liệu đã được lọc theo quyền ở admin.reportKind()
// (luồng chính) trước khi giao cho worker — worker chỉ ghi tệp, không truy cập CSDL.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const db = require('../db');
const cfg = require('../config');
const clock = require('../clock');
const audit = require('./audit');
const admin = require('./admin');
const { writeXlsxBuffer } = require('../xlsx-writer');
const { forbidden, notFound } = require('../util');

const REPORT_LABELS = { dept: 'Danh mục theo phòng', approval: 'Tình trạng duyệt', expiring: 'Sắp hết hiệu lực', stock: 'Nguồn hàng', policy: 'Lịch sử chính sách' };
const enabled = !cfg.cloud && cfg.dbFile !== ':memory:';
const dir = enabled ? path.join(path.dirname(cfg.dbFile), 'exports') : null;
if (enabled) fs.mkdirSync(dir, { recursive: true });

function requestExport(user, kind, q) {
  if (!user.can('export')) throw forbidden('Bạn chưa được cấp quyền xuất dữ liệu.');
  const { columns, rows } = admin.reportKind(user, kind, q);
  const label = REPORT_LABELS[kind] || kind;
  audit.log(user.id, 'Xuất báo cáo', label, '—', rows.length + ' dòng', JSON.stringify(q || {}));
  const sheetName = label.slice(0, 31);
  if (cfg.cloud) return cloudExport(user, kind, columns, rows, sheetName);
  if (!enabled || rows.length <= cfg.biz.exportBigRows) return { sync: true, buffer: writeXlsxBuffer(columns, rows, sheetName) };

  const id = 'EXP-' + crypto.randomBytes(6).toString('hex');
  const outPath = path.join(dir, id + '.xlsx');
  db.run('INSERT INTO export_jobs(id,user_id,kind,status,rows,created_at) VALUES(?,?,?,?,?,?)', id, user.id, kind, 'running', rows.length, clock.iso(clock.now()));
  const w = new Worker(path.join(__dirname, '..', 'report-worker.js'), { workerData: { columns, rows, outPath, sheetName } });
  w.on('message', msg => {
    if (msg.ok) {
      db.run("UPDATE export_jobs SET status='done', file=?, done_at=? WHERE id=?", outPath, clock.iso(clock.now()), id);
      audit.notify({ type: 'system', title: 'Báo cáo đã sẵn sàng', body: `${label}: ${rows.length} dòng đã tạo xong — tải tại Báo cáo & nhật ký.`, route: ['scr12', null], to: [user.id] });   // thông báo cho chính người yêu cầu xuất — không truyền actor (sẽ bị lọc khỏi "to")
    } else db.run("UPDATE export_jobs SET status='error', error=?, done_at=? WHERE id=?", msg.error, clock.iso(clock.now()), id);
  });
  w.on('error', e => db.run("UPDATE export_jobs SET status='error', error=?, done_at=? WHERE id=?", e.message, clock.iso(clock.now()), id));
  return { queued: true, jobId: id };
}
// Tạo nội dung XLSX trong lần gọi hiện tại. Báo cáo vượt ngưỡng trả ngay được lưu vào Blob riêng tư và tra
// lại bằng mã báo cáo.
async function cloudExport(user, kind, columns, rows, sheetName) {
  const buffer = writeXlsxBuffer(columns, rows, sheetName);
  if (rows.length <= cfg.biz.exportBigRows && buffer.length < 4 * 1048576) return { sync: true, buffer };
  const id = 'EXP-' + crypto.randomBytes(6).toString('hex');
  const pathname = `reports/${id}.xlsx`;
  const store = require('../cloud-files');
  await store.save(pathname, buffer);
  try {
    const now = clock.iso(clock.now());
    db.run("INSERT INTO export_jobs(id,user_id,kind,status,rows,created_at,done_at,file) VALUES(?,?,?,'done',?,?,?,?)",
      id, user.id, kind, rows.length, now, now, pathname);
  } catch (error) {
    await store.remove(pathname).catch(() => {});
    throw error;
  }
  return { queued: true, jobId: id };
}

const myJobs = user => db.all('SELECT * FROM export_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 20', user.id)
  .map(j => ({ id: j.id, kind: j.kind, label: REPORT_LABELS[j.kind] || j.kind, status: j.status, rows: j.rows, createdAt: j.created_at, doneAt: j.done_at }));
function download(user, jobId) {
  const j = db.get('SELECT * FROM export_jobs WHERE id=?', jobId);
  if (!j || j.user_id !== user.id) throw notFound('Không tìm thấy báo cáo.');
  if (j.status !== 'done' || !j.file || (!cfg.cloud && !fs.existsSync(j.file))) throw notFound('Báo cáo chưa sẵn sàng hoặc tệp đã bị dọn.');
  if (cfg.cloud) return { blob: j.file, filename: `bao_cao_${j.kind}.xlsx` };
  return { path: j.file, filename: `bao_cao_${j.kind}.xlsx` };
}
module.exports = { requestExport, myJobs, download };

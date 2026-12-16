'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const cfg = require('../config');
const db = require('../db');
const clock = require('../clock');
const audit = require('./audit');
const products = require('./products');
const { bad, forbidden, notFound } = require('../util');

const OK_EXT = ['pdf', 'docx', 'xlsx', 'pptx'], MAX = 20 * 1024 * 1024, EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR';
// Quét mã độc: mặc định phát hiện EICAR + tên chứa "virus"; đặt SCAN_COMMAND (ví dụ clamdscan --no-summary) để dùng ClamAV thật.
function scan(file, buf, origName) {
  return new Promise(res => {
    if (process.env.SCAN_COMMAND) { const [cmd, ...a] = process.env.SCAN_COMMAND.split(' '); const c = spawn(cmd, [...a, file]); c.on('close', code => res(code === 0 ? 'ok' : 'infected')); c.on('error', () => res('pending')); return; }
    res(buf.toString('latin1').includes(EICAR) || /virus|malware/i.test(origName || path.basename(file)) ? 'infected' : 'ok');
  });
}
async function upload(user, productId, { name, security, contentBase64 }) {
  const ext = (String(name || '').split('.').pop() || '').toLowerCase(); const buf = Buffer.from(contentBase64 || '', 'base64');
  if (!OK_EXT.includes(ext) || !buf.length || buf.length > MAX) throw bad('Tệp không hợp lệ: chỉ nhận PDF, DOCX, XLSX, PPTX tối đa 20 MB.');
  if (!['public', 'internal', 'restricted'].includes(security)) throw bad('Mức bảo mật không hợp lệ.');
  const p = products.getRow(productId); if (!p || !user.inScope(p.dept) || !user.hasRole('entry')) throw forbidden();
  const id = 'f-' + crypto.randomBytes(6).toString('hex'); const sha = crypto.createHash('sha256').update(buf).digest('hex');
  // Trên cloud, lưu tài liệu đạt bước kiểm tra vào Blob trước khi gắn vào nháp. Nếu ghi metadata thất bại,
  // cố gắng thu hồi tệp vừa lưu.
  if (cfg.cloud) {
    const store = require('../cloud-files');
    const blobPath = `documents/${id}.${ext}`;
    const file = { id, name: path.basename(name), security, scan: await scan(blobPath, buf, name) };
    if (file.scan === 'ok') await store.save(blobPath, buf);
    try {
      db.tx(() => {
        db.run('INSERT INTO files(id,product_id,name,security,size,sha256,scan,version,uploaded_by,at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, productId, file.name, security, buf.length, sha, file.scan, 'v1', user.id, clock.iso(clock.now()));
        products.attachFile(user, productId, file);
        audit.log(user.id, 'Tải tài liệu', productId, '—', file.name, `${security} • ${file.scan}`);
      });
    } catch (error) {
      if (file.scan === 'ok') await store.remove(blobPath).catch(() => {});
      throw error;
    }
    return file;
  }
  fs.mkdirSync(cfg.storageDir, { recursive: true }); const dest = path.join(cfg.storageDir, id + '.' + ext); fs.writeFileSync(dest, buf, { mode: 0o640 });
  const f = { id, name: path.basename(name), security, scan: 'pending' };
  db.run('INSERT INTO files(id,product_id,name,security,size,sha256,scan,version,uploaded_by,at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, productId, f.name, security, buf.length, sha, 'pending', 'v1', user.id, clock.iso(clock.now()));
  products.attachFile(user, productId, f);
  const result = await scan(dest, buf, f.name);
  db.run('UPDATE files SET scan=? WHERE id=?', result, id); products.setDocScan(id, result);
  if (result === 'infected') { fs.renameSync(dest, dest + '.quarantine'); audit.log(user.id, 'Cách ly tệp nhiễm mã độc', id, '—', f.name, productId); }
  audit.log(user.id, 'Tải tài liệu', productId, '—', f.name, `${security} • ${result}`);
  return { id, name: f.name, security, scan: result };
}
// Kiểm tra sản phẩm có hiển thị cho người gọi, kết quả quét và quyền xem tài liệu hạn chế trước khi trả
// đường dẫn nội bộ.
function download(user, fileId) {
  const f = db.get('SELECT * FROM files WHERE id=?', fileId); if (!f) throw notFound();
  const p = products.full(products.getRow(f.product_id)); if (!p || !products.visible(user, p)) throw notFound();
  const editor = user.inScope(p.dept) && user.hasRole('entry', 'checker', 'approver');
  if (f.scan !== 'ok') throw forbidden('Tệp chưa qua kiểm tra an toàn.');
  if (f.security === 'restricted' && !user.can('restricted')) throw forbidden('Bạn chưa được cấp quyền xem tài liệu hạn chế.');
  const ext = f.name.split('.').pop().toLowerCase(); audit.log(user.id, 'Tải xuống tài liệu', f.product_id, '—', f.name, f.security);
  if (cfg.cloud) return { name: f.name, blob: `documents/${f.id}.${ext}` };
  return { name: f.name, path: path.join(cfg.storageDir, f.id + '.' + ext) };
}
module.exports = { upload, download };

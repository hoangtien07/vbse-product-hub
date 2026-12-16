'use strict';
// Mang mã trạng thái và dữ liệu lỗi có cấu trúc giữa lớp nghiệp vụ và HTTP. Ví dụ dữ liệu bổ sung có thể
// chứa phiên bản mới nhất của hồ sơ.
class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || {}; }
}
const bad = (m, extra) => new HttpError(400, m, extra);
const forbidden = m => new HttpError(403, m || 'Bạn không có quyền thực hiện thao tác này.');
const notFound = m => new HttpError(404, m || 'Không tìm thấy dữ liệu.');
const conflict = (m, extra) => new HttpError(409, m, extra);
const jparse = (s, d) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/\s+/g, ' ');
const pad = (n, w) => String(n).padStart(w, '0');
const fmtDate = d => { if (!d) return ''; const x = new Date(d); return `${pad(x.getDate(), 2)}/${pad(x.getMonth() + 1, 2)}/${x.getFullYear()}`; };
// "dd/mm/yyyy" hoặc ISO -> Date (giờ địa phương 00:00), null nếu sai
function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  const s = String(v).trim(); let m;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 ? d : null; }
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; }
  const d = new Date(s); return isNaN(d) ? null : d;
}
module.exports = { HttpError, bad, forbidden, notFound, conflict, jparse, norm, pad, fmtDate, parseDate };

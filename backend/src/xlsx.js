'use strict';
// Đọc .xlsx tối thiểu (zip + XML) bằng zlib của Node: chỉ lấy sheet đầu, chuỗi dùng chung, số, chuỗi. Chặn công thức.
const zlib = require('node:zlib');
// Duyệt thư mục ZIP để tìm các phần XML cần cho mẫu nhập. Chặn kích thước giải nén theo từng phần và toàn
// bộ trước khi chuyển sang xử lý XML.
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('Không phải tệp .xlsx hợp lệ.');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = {}; let total = 0;
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Tệp zip hỏng.');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + el + cl;
    if (!/^(xl\/worksheets\/sheet1\.xml|xl\/sharedStrings\.xml|xl\/workbook\.xml)$/.test(name)) continue;
    total += usize; if (usize > 50e6 || total > 100e6) throw new Error('Tệp giải nén quá lớn.');       // chống zip bomb
    const ho = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28); const raw = buf.subarray(ho, ho + csize);
    files[name] = (method === 0 ? raw : zlib.inflateRawSync(raw, { maxOutputLength: 60e6 })).toString('utf8');
  }
  return files;
}
const ent = s => s.replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const colIdx = ref => { let n = 0; for (const c of /^[A-Z]+/.exec(ref)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
// Giữ vị trí ô và số hàng gốc để lỗi nhập chỉ đúng ô Excel. Ghi nhận ô công thức riêng thay vì dùng giá trị
// đã tính lưu trong tệp.
function readSheet(buf) {
  const f = unzip(buf); const sheet = f['xl/worksheets/sheet1.xml']; if (!sheet) throw new Error('Không tìm thấy sheet dữ liệu.');
  const sst = []; if (f['xl/sharedStrings.xml']) for (const m of f['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)) sst.push(ent([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const rows = []; const formulaCells = [];
  for (const rm of sheet.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = []; for (const cm of rm[2].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1], body = cm[2] || ''; const ref = /r="([A-Z]+\d+)"/.exec(attrs)[1], t = (/t="(\w+)"/.exec(attrs) || [])[1];
      if (/<f[ >\/]/.test(body)) { formulaCells.push(ref); r[colIdx(ref)] = { formula: true }; continue; }
      const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1]; let val = null;
      if (t === 's') val = sst[+v]; else if (t === 'inlineStr') val = ent((/<t[^>]*>([\s\S]*?)<\/t>/.exec(body) || [])[1] || ''); else if (t === 'str') val = ent(v || ''); else if (v != null) val = Number(v);
      r[colIdx(ref)] = val;
    }
    rows[+rm[1] - 1] = r;
  }
  return { rows, formulas: formulaCells.length, formulaCells };
}
module.exports = { readSheet };

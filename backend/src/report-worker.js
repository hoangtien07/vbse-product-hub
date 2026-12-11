'use strict';
// Worker thread riêng cho xuất báo cáo lớn (SCR12-AC04): chỉ nhận dữ liệu đã truy vấn/lọc quyền sẵn ở luồng chính
// (workerData), ghi tệp .xlsx rồi báo kết quả — không mở kết nối CSDL ở đây.
const fs = require('node:fs');
const { parentPort, workerData } = require('node:worker_threads');
const { writeXlsxBuffer } = require('./xlsx-writer');

try {
  const { columns, rows, outPath, sheetName } = workerData;
  const buf = writeXlsxBuffer(columns, rows, sheetName);
  fs.writeFileSync(outPath, buf);
  parentPort.postMessage({ ok: true });
} catch (e) {
  parentPort.postMessage({ ok: false, error: e.message });
}

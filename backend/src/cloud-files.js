'use strict';
const { put, get, del, list } = require('@vercel/blob');
const { bad, notFound } = require('./util');

const CHUNK_BYTES = 1536 * 1024;

async function save(pathname, bytes, allowOverwrite = false) {
  await put(pathname, bytes, { access: 'private', addRandomSuffix: false, allowOverwrite, contentType: 'application/octet-stream' });
}

async function read(pathname) {
  const blob = await get(pathname, { access: 'private', useCache: false });
  if (!blob || blob.statusCode !== 200 || !blob.stream) throw notFound('Không tìm thấy tệp.');
  return blob.stream;
}

// Đặt các phần tệp dưới thư mục staging của chính người tải. Mã đợt và số thứ tự được kiểm tra trước khi
// ghép vào đường dẫn Blob.
function chunkPath(user, upload, index) {
  if (typeof upload !== 'string' || !/^[a-f0-9-]{36}$/.test(upload) ||
      !Number.isInteger(index) || index < 0 || index >= 14) throw bad('Mã hoặc thứ tự tải tệp không hợp lệ.');
  return `staging/${user.id}/${upload}/${index}`;
}

async function saveChunk(user, { upload, index, contentBase64 }) {
  const path = chunkPath(user, upload, index);
  const bytes = Buffer.from(contentBase64 || '', 'base64');
  if (!bytes.length || bytes.length > CHUNK_BYTES) throw bad('Phần tệp không hợp lệ.');
  await save(path, bytes, true);
  return { ok: true };
}

// Tải các phần theo thứ tự, kiểm tra kích thước thật sau khi ghép và chuyển dữ liệu sang định dạng nghiệp
// vụ hiện có. Xóa phần tạm sau khi handler thành công.
async function withUpload(user, body, maxBytes, handler) {
  if (!body.upload) return handler(body);
  const { upload, chunks } = body;
  if (!Number.isInteger(chunks) || chunks < 1 || chunks > Math.ceil(maxBytes / CHUNK_BYTES)) {
    throw bad('Số phần tải lên không hợp lệ.');
  }
  const paths = Array.from({ length: chunks }, (_, index) => chunkPath(user, upload, index));
  const buffers = await Promise.all(paths.map(async path => Buffer.from(await new Response(await read(path)).arrayBuffer())));
  const buffer = Buffer.concat(buffers);
  if (buffer.length > maxBytes) throw bad('Tệp vượt kích thước cho phép.');
  const result = await handler({ ...body, contentBase64: buffer.toString('base64') });
  await del(paths).catch(() => {});
  return result;
}

// Dọn các đợt tải bỏ dở theo tuổi tệp, theo từng trang kết quả Blob.
async function cleanStaging() {
  const old = Date.now() - 24 * 3600000;
  let cursor;
  do {
    const page = await list({ prefix: 'staging/', cursor, limit: 100 });
    const paths = page.blobs.filter(blob => +new Date(blob.uploadedAt) < old).map(blob => blob.pathname);
    if (paths.length) await del(paths);
    cursor = page.cursor;
  } while (cursor);
}

module.exports = { save, read, remove: del, saveChunk, withUpload, cleanStaging };

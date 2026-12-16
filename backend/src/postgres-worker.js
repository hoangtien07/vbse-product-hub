'use strict';
const { workerData: port } = require('node:worker_threads');
const { Pool, types } = require('pg');

// SQLite exposes integral fields as JavaScript numbers. The application uses the same
// representation for sequence IDs and quantities in the PostgreSQL schema.
types.setTypeParser(20, value => {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError('Số nguyên vượt phạm vi an toàn.');
  return number;
});
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 4500, statement_timeout: 8500 });
pool.on('error', () => {});
let transaction;

// Đổi dấu ? của truy vấn dùng chung sang tham số $n của PostgreSQL. Giữ nguyên dấu hỏi trong chuỗi SQL và
// chuyển INSERT OR IGNORE sang cú pháp xung đột của PostgreSQL.
function queryText(sql) {
  let parameter = 0;
  const bound = sql.replace(/'(?:''|[^'])*'|\?/g, match => match === '?' ? '$' + ++parameter : match);
  if (!/^INSERT OR IGNORE INTO /i.test(bound)) return bound;
  return bound.replace(/^INSERT OR IGNORE INTO /i, 'INSERT INTO ') + ' ON CONFLICT DO NOTHING';
}

async function execute(operation, sql, args) {
  if (operation === 'begin') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Same serialization guarantee as SQLite BEGIN IMMEDIATE for existing write workflows.
      await client.query('SELECT pg_advisory_xact_lock(817304112)');
      transaction = client;
    } catch (error) {
      client.release(true);
      throw error;
    }
    return;
  }
  if (operation === 'commit' || operation === 'rollback') {
    const client = transaction;
    transaction = null;
    try { await client.query(operation === 'commit' ? 'COMMIT' : 'ROLLBACK'); }
    finally { client.release(); }
    return;
  }
  const result = await (transaction || pool).query(operation === 'exec' ? sql : queryText(sql), args.map(value => value === undefined ? null : value));
  if (operation === 'get') return result.rows[0];
  if (operation === 'all') return result.rows;
  if (operation === 'run') return { changes: result.rowCount };
}

// Đưa kết quả hoặc lỗi vào MessagePort trước khi đánh thức luồng gọi để luồng đó có thể đọc phản hồi ngay.
port.on('message', async ({ operation, sql, args, signal }) => {
  try {
    port.postMessage({ value: await execute(operation, sql, args) });
  } catch (error) {
    port.postMessage({ error: error.message, code: error.code });
  } finally {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  }
});

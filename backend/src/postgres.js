'use strict';
const { Worker, MessageChannel, receiveMessageOnPort } = require('node:worker_threads');

// Keep the existing synchronous repository API. The worker owns the database connection
// and performs network I/O while the caller is blocked. Transactions cannot cross an await.
let worker;
let port;
let inTransaction = false;

// Gửi lệnh và một tín hiệu riêng cho worker. Luồng gọi đợi kết quả để các hàm nghiệp vụ đồng bộ có thể giữ
// nguyên cách đọc và cập nhật dữ liệu.
function call(operation, sql, args = []) {
  if (!worker) {
    const channel = new MessageChannel();
    port = channel.port1;
    worker = new Worker(require.resolve('./postgres-worker'), {
      workerData: channel.port2,
      transferList: [channel.port2],
    });
    worker.on('error', () => {});
    worker.unref();
    port.unref();
  }
  const signal = new Int32Array(new SharedArrayBuffer(4));
  port.postMessage({ operation, sql, args, signal });
  if (Atomics.wait(signal, 0, 0, 12000) === 'timed-out') {
    close();
    throw new Error('Hết thời gian chờ cơ sở dữ liệu.');
  }
  const { message } = receiveMessageOnPort(port);
  if (message.error) {
    const error = new Error(message.error);
    error.code = message.code;
    throw error;
  }
  return message.value;
}

function close() {
  if (port) port.close();
  if (worker) void worker.terminate();
  worker = port = null;
}

// Callback lồng nhau dùng chung giao dịch đang mở. Chỉ tầng ngoài cùng được commit hoặc rollback.
function tx(fn) {
  if (inTransaction) return fn();
  call('begin');
  inTransaction = true;
  try {
    const result = fn();
    call('commit');
    return result;
  } catch (error) {
    if (worker) try { call('rollback'); } catch { close(); }
    throw error;
  } finally {
    inTransaction = false;
  }
}

// Tăng bộ đếm tại CSDL trong một câu lệnh để các Function đồng thời không cấp trùng số.
function nextSeq(name) {
  return tx(() => call('get', 'INSERT INTO sequences(name,value) VALUES(?,1) ON CONFLICT(name) DO UPDATE SET value=sequences.value+1 RETURNING value', [name]).value);
}

module.exports = {
  open: () => call('get', 'SELECT 1'),
  close,
  get: (sql, ...args) => call('get', sql, args),
  all: (sql, ...args) => call('all', sql, args),
  run: (sql, ...args) => call('run', sql, args),
  exec: sql => call('exec', sql),
  tx,
  nextSeq,
};

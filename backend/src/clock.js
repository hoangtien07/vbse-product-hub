'use strict';
// Đồng hồ hệ thống. APP_NOW chỉ dùng cho kiểm thử/demo.
const now = () => (process.env.APP_NOW && !process.env.DATABASE_URL && process.env.VERCEL !== '1' ? new Date(process.env.APP_NOW) : new Date());
const iso = d => (d ? new Date(d).toISOString() : null);
const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayEnd = d => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
function addWorkdays(from, n) { const x = new Date(from); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0 && x.getDay() !== 6) k++; } return x; }
function workdaysBetween(a, b) { const x = new Date(a); let k = 0; while (x < b) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0 && x.getDay() !== 6) k++; if (x > b && x.toDateString() !== b.toDateString()) break; } return k; }
module.exports = { now, iso, dayStart, dayEnd, addWorkdays, workdaysBetween };

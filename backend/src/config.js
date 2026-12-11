'use strict';
require('./env');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const env = process.env;
const cloud = Boolean(env.DATABASE_URL);
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes)$/i.test(v));
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
const abs = p => (!p ? '' : p === ':memory:' ? p : path.resolve(root, p));
module.exports = {
  root,
  port: num(env.PORT, 3000),
  staticDir: abs(env.STATIC_DIR),
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  cookieSecure: cloud || env.VERCEL === '1' || bool(env.COOKIE_SECURE, false),
  cloud,
  tls: {                                   // HTTPS trực tiếp cho môi trường không có reverse proxy đặt sẵn TLS (xem backend/README.md mục TLS)
    certFile: env.TLS_CERT_FILE ? abs(env.TLS_CERT_FILE) : '',
    keyFile: env.TLS_KEY_FILE ? abs(env.TLS_KEY_FILE) : '',
    pfxFile: env.TLS_PFX_FILE ? abs(env.TLS_PFX_FILE) : '',
    pfxPassphrase: env.TLS_PFX_PASSPHRASE || '',
  },
  sessionIdleMs: num(env.SESSION_IDLE_MINUTES, 30) * 60e3,
  sessionAbsMs: num(env.SESSION_ABSOLUTE_HOURS, 12) * 3600e3,
  dbFile: abs(env.DB_FILE || './data/producthub.db'),
  storageDir: abs(env.STORAGE_DIR || './data/files'),
  authMode: cloud || env.VERCEL === '1' ? 'managed' : env.AUTH_MODE || 'dev',
  oidc: {
    issuer: (env.OIDC_ISSUER || '').replace(/\/$/, ''),
    clientId: env.OIDC_CLIENT_ID || '',
    clientSecret: env.OIDC_CLIENT_SECRET || '',
    redirectUri: env.OIDC_REDIRECT_URI || '',
    scopes: env.OIDC_SCOPES || 'openid profile email',
    userClaim: env.OIDC_USER_CLAIM || 'email',
    postLoginUrl: env.POST_LOGIN_URL || '/',
  },
  biz: {
    staleHours: num(env.STALE_HOURS, 48),
    reserveEnabled: bool(env.RESERVE_ENABLED, true),
    reserveMaxWorkdays: num(env.RESERVE_MAX_WORKDAYS, 5),
    expiringDays: num(env.EXPIRING_DAYS, 15),
    slaWorkdays: num(env.SLA_WORKDAYS, 2),
    blockStaleReserve: bool(env.BLOCK_STALE_RESERVE, true),
    loginMaxFails: num(env.LOGIN_MAX_FAILS, 5),        // SCR01-BR02: khóa tạm sau N lần sai liên tiếp
    loginWindowMinutes: num(env.LOGIN_WINDOW_MINUTES, 15),
    loginLockMinutes: num(env.LOGIN_LOCK_MINUTES, 15),
    exportBigRows: num(env.EXPORT_BIG_ROWS, 10000),    // SCR12-V04/AC04: trên ngưỡng này, xuất báo cáo chạy ở worker_threads riêng
  },
};

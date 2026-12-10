const crypto = require('crypto');
const { Pool } = require('pg');

// Tek baglanti: serverless ortamda Neon'u yormaz.
let pool;
function db() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL tanimli degil');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, idleTimeoutMillis: 10000 });
  }
  return pool;
}

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

// AuthMe SHA256 bicimi: $SHA$<salt>$<sha256(sha256(sifre) + salt)>
function hashPassword(password) {
  const salt = crypto.randomBytes(8).toString('hex'); // 16 karakter
  return '$SHA$' + salt + '$' + sha256(sha256(password) + salt);
}

function verifyPassword(password, stored) {
  const parts = String(stored).split('$'); // ['', 'SHA', salt, hash]
  if (parts.length !== 4 || parts[1] !== 'SHA') return false;
  const calc = sha256(sha256(password) + parts[2]);
  const a = Buffer.from(calc);
  const b = Buffer.from(parts[3]);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const MIN_PASS = 6;
const MAX_PASS = 26; // AuthMe varsayilani

// Basit, ornek basina hiz siniri (kalici degildir, ek koruma icindir)
const hits = new Map();
function tooMany(key, limit = 8, windowMs = 60_000) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > limit;
}

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  return (xf ? String(xf).split(',')[0].trim() : req.socket && req.socket.remoteAddress) || '';
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = { db, hashPassword, verifyPassword, NAME_RE, MIN_PASS, MAX_PASS, tooMany, clientIp, sleep };

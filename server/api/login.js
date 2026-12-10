const { db, verifyPassword, NAME_RE, tooMany, clientIp, sleep } = require('../lib/authme');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yanlis istek.' });
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string' || !NAME_RE.test(username)) {
    return res.status(400).json({ error: 'Gecersiz kullanici adi.' });
  }
  const ip = clientIp(req);
  if (tooMany('ip:' + ip) || tooMany('u:' + username.toLowerCase(), 6)) {
    return res.status(429).json({ error: 'Cok fazla deneme. Biraz bekle.' });
  }

  try {
    const r = await db().query('SELECT password FROM public.authme WHERE username = $1 LIMIT 1', [username.toLowerCase()]);
    await sleep(350);
    if (!r.rows.length) return res.status(401).json({ error: 'Hesap bulunamadi. Kayit ol sekmesini kullan.' });
    if (!verifyPassword(password, r.rows[0].password)) return res.status(401).json({ error: 'Sifre yanlis.' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('login error', e.message);
    return res.status(500).json({ error: 'Sunucu hatasi.' });
  }
};

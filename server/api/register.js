const { db, hashPassword, NAME_RE, MIN_PASS, MAX_PASS, tooMany, clientIp } = require('../lib/authme');

// Kaydi yapan kisinin gercekten o Minecraft adinin sahibi oldugunu Mojang'dan dogrular.
async function profileName(mcToken) {
  const r = await fetch('https://api.minecraftservices.com/minecraft/profile', {
    headers: { authorization: 'Bearer ' + mcToken }
  });
  if (!r.ok) return null;
  const j = await r.json();
  return j && j.name ? String(j.name) : null;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yanlis istek.' });
  const { username, password, mcToken } = req.body || {};

  if (typeof username !== 'string' || !NAME_RE.test(username)) {
    return res.status(400).json({ error: 'Gecersiz kullanici adi.' });
  }
  if (typeof password !== 'string' || password.length < MIN_PASS || password.length > MAX_PASS) {
    return res.status(400).json({ error: `Sifre ${MIN_PASS}-${MAX_PASS} karakter olmali.` });
  }
  if (typeof mcToken !== 'string' || mcToken.length < 20) {
    return res.status(400).json({ error: 'Microsoft dogrulamasi eksik.' });
  }

  const ip = clientIp(req);
  if (tooMany('reg:' + ip, 5, 10 * 60_000)) {
    return res.status(429).json({ error: 'Cok fazla deneme. Biraz bekle.' });
  }

  try {
    const real = await profileName(mcToken);
    if (!real || real.toLowerCase() !== username.toLowerCase()) {
      return res.status(403).json({ error: 'Microsoft hesabi bu kullanici adiyla eslesmiyor.' });
    }

    const now = Date.now();
    await db().query(
      `INSERT INTO public.authme (username, realname, password, ip, regdate, regip)
       VALUES ($1, $2, $3, $4, $5, $4)`,
      [real.toLowerCase(), real, hashPassword(password), ip || null, now]
    );
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e && e.code === '23505') return res.status(409).json({ error: 'Bu hesap zaten kayitli. Giris yap sekmesini kullan.' });
    console.error('register error', e.message);
    return res.status(500).json({ error: 'Sunucu hatasi.' });
  }
};

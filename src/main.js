const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pipeline } = require('stream/promises');
const { spawn, spawnSync } = require('child_process');

const cfg = require('./config');

// ---------- Yollar ----------
const ROOT = path.join(app.getPath('appData'), '.yedili');
const CONFIG_FILE = path.join(ROOT, 'launcher.json');
const RUNTIME_DIR = path.join(ROOT, 'runtime');
fs.mkdirSync(ROOT, { recursive: true });

let win = null;
let msSession = null; // { token, profile }
let playing = false;

// ---------- Kucuk kalici ayar deposu ----------
function readStore() {
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch { return {}; }
}
function writeStore(obj) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(obj, null, 2));
}
function patchStore(p) { const s = { ...readStore(), ...p }; writeStore(s); return s; }

function encrypt(text) {
  try {
    if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(text).toString('base64');
  } catch {}
  return 'raw:' + Buffer.from(text).toString('base64');
}
function decrypt(text) {
  if (!text) return null;
  try {
    if (text.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(text.slice(4), 'base64'));
    if (text.startsWith('raw:')) return Buffer.from(text.slice(4), 'base64').toString();
  } catch {}
  return null;
}

// ---------- Pencere ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#eaf3ff',
    title: 'Yedili Launcher',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

// ---------- Surum listesi ----------
const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

function seriesOf(id) {
  const m = /^(\d+)\.(\d+)/.exec(id);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10)] : null;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'YediliLauncher/0.1' } });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
  return r.json();
}

async function listVersions() {
  const manifest = await fetchJson(MANIFEST_URL);
  const all = manifest.versions;
  const base = all.find(v => v.id === cfg.MIN_RELEASE);
  const minTime = base ? Date.parse(base.releaseTime) : Date.parse('2025-03-25T00:00:00Z');
  const [maxMajor, maxMinor] = String(cfg.MAX_SERIES).split('.').map(n => parseInt(n, 10));

  const out = [];
  for (const v of all) {
    if (v.type !== 'release' && v.type !== 'snapshot') continue;
    if (Date.parse(v.releaseTime) < minTime) continue;
    const s = seriesOf(v.id);
    if (s && (s[0] > maxMajor || (s[0] === maxMajor && s[1] > maxMinor))) continue;
    out.push({ id: v.id, type: v.type, time: v.releaseTime, url: v.url });
  }
  return out;
}

ipcMain.handle('versions:list', async () => {
  try {
    return { ok: true, versions: await listVersions() };
  } catch (e) {
    return { ok: false, error: 'Surum listesi alinamadi: ' + e.message };
  }
});

// ---------- Microsoft hesabi ----------
function makeAuthManager() {
  const { Auth } = require('msmc');
  if (cfg.MS_CLIENT_ID) return new Auth({ client_id: cfg.MS_CLIENT_ID, prompt: 'select_account' });
  return new Auth('select_account');
}

async function finishMs(xbox) {
  const token = await xbox.getMinecraft();
  const profile = token.profile || {};
  if (profile.demo || !profile.name) {
    throw new Error('Bu Microsoft hesabinda Minecraft Java Edition yok. Oyunu satin alip tekrar dene.');
  }
  msSession = { token, profile };
  try { patchStore({ msRefresh: encrypt(xbox.save()) }); } catch {}
  return { name: profile.name, uuid: profile.id };
}

ipcMain.handle('ms:login', async () => {
  try {
    const xbox = await makeAuthManager().launch('electron');
    return { ok: true, profile: await finishMs(xbox) };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
});

ipcMain.handle('ms:restore', async () => {
  const saved = decrypt(readStore().msRefresh);
  if (!saved) return { ok: false };
  try {
    const xbox = await makeAuthManager().refresh(saved);
    return { ok: true, profile: await finishMs(xbox) };
  } catch {
    patchStore({ msRefresh: null });
    return { ok: false };
  }
});

ipcMain.handle('ms:logout', async () => {
  msSession = null;
  patchStore({ msRefresh: null });
  return { ok: true };
});

function friendly(e) {
  const m = String((e && (e.message || e)) || e);
  if (/cancel|closed/i.test(m)) return 'Giris penceresi kapatildi.';
  return m;
}

// ---------- Yedili (AuthMe) hesabi: API uzerinden ----------
async function api(pathname, body) {
  if (/BURAYA/.test(cfg.API_URL)) {
    return { ok: false, error: 'API adresi ayarlanmamis (src/config.js icindeki API_URL).' };
  }
  try {
    const r = await fetch(cfg.API_URL + pathname, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) return { ok: false, error: j.error || 'Sunucu hatasi (' + r.status + ')' };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'API ye baglanilamadi.' };
  }
}

ipcMain.handle('yedili:login', async (_e, { password }) => {
  if (!msSession) return { ok: false, error: 'Once Microsoft hesabini bagla.' };
  const username = msSession.profile.name;
  const r = await api('/api/login', { username, password });
  if (r.ok) patchStore({ yediliUser: username });
  return r;
});

ipcMain.handle('yedili:register', async (_e, { password }) => {
  if (!msSession) return { ok: false, error: 'Once Microsoft hesabini bagla.' };
  const username = msSession.profile.name;
  const r = await api('/api/register', {
    username,
    password,
    mcToken: msSession.token.mcToken
  });
  if (r.ok) patchStore({ yediliUser: username });
  return r;
});

ipcMain.handle('yedili:logout', async () => {
  patchStore({ yediliUser: null });
  return { ok: true };
});

ipcMain.handle('state:get', async () => {
  const s = readStore();
  return {
    yediliUser: s.yediliUser || null,
    ram: s.ram || cfg.DEFAULT_RAM_MB,
    lastVersion: s.lastVersion || null,
    showSnapshots: !!s.showSnapshots,
    serverName: cfg.SERVER_NAME,
    serverIp: cfg.SERVER_IP
  };
});

ipcMain.handle('state:set', async (_e, p) => {
  const allowed = {};
  if (typeof p.ram === 'number') allowed.ram = Math.min(Math.max(p.ram, 1024), 32768);
  if (typeof p.lastVersion === 'string') allowed.lastVersion = p.lastVersion;
  if (typeof p.showSnapshots === 'boolean') allowed.showSnapshots = p.showSnapshots;
  patchStore(allowed);
  return { ok: true };
});

// ---------- Java ----------
function adoptiumTarget() {
  const plat = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  return { plat, arch };
}

function findJavaBin(dir) {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.name === exe && path.basename(d) === 'bin') return p;
    }
  }
  return null;
}

async function ensureJava(major) {
  const dest = path.join(RUNTIME_DIR, 'java-' + major);
  const existing = fs.existsSync(dest) ? findJavaBin(dest) : null;
  if (existing) return existing;

  const { plat, arch } = adoptiumTarget();
  const url = `https://api.adoptium.net/v3/binary/latest/${major}/ga/${plat}/${arch}/jre/hotspot/normal/eclipse`;
  fs.mkdirSync(dest, { recursive: true });
  const archive = path.join(RUNTIME_DIR, `java-${major}.${plat === 'windows' ? 'zip' : 'tar.gz'}`);

  send('game:progress', { phase: 'java', text: `Java ${major} indiriliyor...`, percent: 0 });
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok || !r.body) throw new Error('Java indirilemedi (HTTP ' + r.status + ')');
  const total = Number(r.headers.get('content-length')) || 0;
  let got = 0;
  const { Readable, Transform } = require('stream');
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      got += chunk.length;
      if (total) send('game:progress', { phase: 'java', text: `Java ${major} indiriliyor...`, percent: Math.round((got / total) * 100) });
      cb(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(r.body), counter, fs.createWriteStream(archive));

  send('game:progress', { phase: 'java', text: 'Java aciliyor...', percent: 100 });
  const res = spawnSync('tar', ['-xf', archive, '-C', dest], { stdio: 'ignore' });
  if (res.status !== 0) throw new Error('Java arsivi acilamadi (tar bulunamadi veya hata verdi).');
  try { fs.unlinkSync(archive); } catch {}

  const bin = findJavaBin(dest);
  if (!bin) throw new Error('Java dosyasi bulunamadi.');
  if (process.platform !== 'win32') { try { fs.chmodSync(bin, 0o755); } catch {} }
  return bin;
}

// ---------- Fabric + Yedili modu ----------
const crypto = require('crypto');
const sha256file = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function bundledModPath(mc) {
  const base = app.isPackaged
    ? path.join(process.resourcesPath, 'bundled-mods')
    : path.join(__dirname, '..', 'bundled-mods');
  const p = path.join(base, `yedili-theme-${mc}.jar`);
  return fs.existsSync(p) ? p : null;
}

async function downloadTo(url, dest) {
  const { Readable } = require('stream');
  const r = await fetch(url, { headers: { 'user-agent': 'YediliLauncher/0.1' } });
  if (!r.ok || !r.body) throw new Error('Indirilemedi: ' + url + ' (HTTP ' + r.status + ')');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(dest));
}

// Yedili modu her acilista kontrol edilir: silinmisse veya degistirilmisse yeniden kurulur,
// eski surumleri temizlenir.
function enforceYediliMod(modsDir, bundled) {
  fs.mkdirSync(modsDir, { recursive: true });
  for (const f of fs.readdirSync(modsDir)) {
    if (/^yedili-theme.*\.jar$/i.test(f) && f !== 'yedili-theme.jar') {
      try { fs.unlinkSync(path.join(modsDir, f)); } catch {}
    }
  }
  const dest = path.join(modsDir, 'yedili-theme.jar');
  if (!fs.existsSync(dest) || sha256file(dest) !== sha256file(bundled)) fs.copyFileSync(bundled, dest);
}

// Bu surum icin Yedili modu varsa Fabric'i kurar ve profil adini dondurur. Yoksa null (vanilya).
async function setupFabric(mc, gameDir) {
  const bundled = bundledModPath(mc);
  if (!bundled) return null;

  const list = await fetchJson(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mc)}`);
  const entry = (Array.isArray(list) && (list.find(e => e.loader && e.loader.stable) || list[0])) || null;
  if (!entry) return null;
  const loader = entry.loader.version;
  const id = `fabric-loader-${loader}-${mc}`;

  const vfile = path.join(ROOT, 'versions', id, id + '.json');
  if (!fs.existsSync(vfile)) {
    const prof = await fetchJson(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mc)}/${loader}/profile/json`);
    prof.id = id;
    fs.mkdirSync(path.dirname(vfile), { recursive: true });
    fs.writeFileSync(vfile, JSON.stringify(prof));
  }

  const modsDir = path.join(gameDir, 'mods');
  fs.mkdirSync(modsDir, { recursive: true });

  // Fabric API (modumuz buna bagli)
  const hasApi = fs.readdirSync(modsDir).some(f => /^fabric-api-.*\.jar$/i.test(f));
  if (!hasApi) {
    send('game:progress', { phase: 'mods', text: 'Fabric API indiriliyor...', percent: 0 });
    const q = `loaders=${encodeURIComponent('["fabric"]')}&game_versions=${encodeURIComponent(JSON.stringify([mc]))}`;
    const vers = await fetchJson(`https://api.modrinth.com/v2/project/fabric-api/version?${q}`);
    const file = vers && vers[0] && (vers[0].files.find(f => f.primary) || vers[0].files[0]);
    if (!file) return null; // bu surum icin Fabric API yok: vanilya ac
    await downloadTo(file.url, path.join(modsDir, file.filename));
  }

  enforceYediliMod(modsDir, bundled);
  return id;
}

// ---------- servers.dat ----------
async function ensureServerEntry(dir) {
  const nbt = require('prismarine-nbt');
  const file = path.join(dir, 'servers.dat');
  fs.mkdirSync(dir, { recursive: true });
  const entry = { name: nbt.string(cfg.SERVER_NAME), ip: nbt.string(cfg.SERVER_IP) };

  let list = [];
  if (fs.existsSync(file)) {
    try {
      const { parsed } = await nbt.parse(fs.readFileSync(file));
      const servers = parsed.value.servers;
      if (servers && servers.value && Array.isArray(servers.value.value)) list = servers.value.value;
    } catch { list = []; }
  }
  const has = list.some(s => s.ip && s.ip.value === cfg.SERVER_IP);
  if (has) return;
  list.unshift(entry);

  const root = nbt.comp({ servers: nbt.list(nbt.comp(list)) }, '');
  fs.writeFileSync(file, nbt.writeUncompressed(root, 'big'));
}

// ---------- Oyunu baslat ----------
ipcMain.handle('game:play', async (_e, { versionId, versionType, versionUrl, ramMb }) => {
  if (playing) return { ok: false, error: 'Oyun zaten calisiyor.' };
  if (!msSession) return { ok: false, error: 'Once Microsoft hesabini bagla.' };
  if (!readStore().yediliUser) return { ok: false, error: 'Once Yedili hesabinla giris yap.' };

  playing = true;
  try {
    send('game:progress', { phase: 'prepare', text: 'Hazirlaniyor...', percent: 0 });

    // Hangi Java gerekiyor?
    let major = 21;
    try {
      const vj = await fetchJson(versionUrl);
      if (vj.javaVersion && vj.javaVersion.majorVersion) major = vj.javaVersion.majorVersion;
    } catch {}
    const javaPath = await ensureJava(major);

    // Her surumun kendi oyun klasoru var (modlar karismasin diye)
    const gameDir = path.join(ROOT, 'instances', versionId);
    fs.mkdirSync(gameDir, { recursive: true });

    try { await ensureServerEntry(gameDir); } catch (e) { send('game:log', 'servers.dat yazilamadi: ' + e.message); }

    let customId = null;
    try {
      send('game:progress', { phase: 'mods', text: 'Fabric ve Yedili modu kontrol ediliyor...', percent: 0 });
      customId = await setupFabric(versionId, gameDir);
      if (!customId) send('game:log', 'Bu surum icin Yedili modu yok, oyun vanilya acilacak.');
    } catch (e) {
      send('game:log', 'Fabric kurulamadi, vanilya acilacak: ' + e.message);
      customId = null;
    }

    // Hesap suresi dolmus olabilir: yenile
    let auth;
    try { auth = msSession.token.mclc(); } catch { auth = null; }
    if (!auth) throw new Error('Microsoft oturumu gecersiz. Cikis yapip tekrar baglan.');

    const { Client } = require('minecraft-launcher-core');
    const launcher = new Client();
    const ram = Math.max(1024, Number(ramMb) || cfg.DEFAULT_RAM_MB);

    launcher.on('progress', e => {
      const pct = e.total ? Math.round((e.task / e.total) * 100) : 0;
      send('game:progress', { phase: 'download', text: `Indiriliyor: ${e.type} (${e.task}/${e.total})`, percent: pct });
    });
    launcher.on('debug', m => send('game:log', String(m)));
    launcher.on('data', m => {
      send('game:log', String(m));
      send('game:progress', { phase: 'running', text: 'Oyun calisiyor', percent: 100 });
    });
    launcher.on('close', code => {
      playing = false;
      send('game:closed', { code });
    });

    patchStore({ lastVersion: versionId });

    const proc = await launcher.launch({
      authorization: auth,
      root: ROOT,
      javaPath,
      version: {
        number: versionId,
        type: versionType === 'snapshot' ? 'snapshot' : 'release',
        ...(customId ? { custom: customId } : {})
      },
      memory: { max: ram + 'M', min: '1024M' },
      overrides: { detached: false, gameDirectory: gameDir }
    });
    if (!proc) throw new Error('Oyun baslatilamadi.');
    return { ok: true };
  } catch (e) {
    playing = false;
    return { ok: false, error: friendly(e) };
  }
});

ipcMain.handle('app:openFolder', async () => { shell.openPath(ROOT); return { ok: true }; });

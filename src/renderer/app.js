(() => {
  const $ = id => document.getElementById(id);
  const api = window.yedili;

  let allVersions = [];
  let state = {};
  let msProfile = null;
  let mode = 'login'; // login | register
  let busy = false;

  // ---------- tema ----------
  function applyTheme(name) {
    document.documentElement.setAttribute('data-theme', name);
    $('btnTheme').textContent = name === 'dark' ? 'Açık tema' : 'Koyu tema';
    try { localStorage.setItem('yedili-theme', name); } catch (e) {}
  }
  let savedTheme = 'light';
  try { savedTheme = localStorage.getItem('yedili-theme') || 'light'; } catch (e) {}
  applyTheme(savedTheme);
  $('btnTheme').addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  // ---------- yardimcilar ----------
  function say(el, text, ok) {
    el.textContent = text || '';
    el.classList.toggle('ok', !!ok);
  }
  function show(id) {
    $('auth').classList.toggle('hidden', id !== 'auth');
    $('home').classList.toggle('hidden', id !== 'home');
  }
  function gb(mb) { return (mb / 1024).toFixed(mb % 1024 ? 1 : 0) + ' GB'; }

  // ---------- Adim 1: Microsoft ----------
  function applyMs(profile) {
    msProfile = profile;
    $('msBadge').classList.remove('hidden');
    $('msAction').classList.add('hidden');
    $('msName').classList.remove('hidden');
    $('msName').textContent = 'Oyuncu: ' + profile.name;
    $('inUser').value = profile.name;
    $('stepYedili').classList.remove('disabled');
  }
  function clearMs() {
    msProfile = null;
    $('msBadge').classList.add('hidden');
    $('msAction').classList.remove('hidden');
    $('msName').classList.add('hidden');
    $('inUser').value = '';
    $('stepYedili').classList.add('disabled');
  }

  $('btnMs').addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    $('btnMs').disabled = true;
    say($('authMsg'), 'Microsoft giriş penceresi açılıyor...', true);
    const r = await api.msLogin();
    busy = false;
    $('btnMs').disabled = false;
    if (!r.ok) return say($('authMsg'), r.error);
    say($('authMsg'), '');
    applyMs(r.profile);
    afterMs();
  });

  // ---------- Adim 2: Yedili hesabi ----------
  document.querySelectorAll('.tab').forEach(t =>
    t.addEventListener('click', () => {
      mode = t.dataset.tab;
      document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
      $('rowPass2').classList.toggle('hidden', mode !== 'register');
      $('btnYedili').textContent = mode === 'register' ? 'Kayıt ol' : 'Giriş yap';
      say($('authMsg'), '');
    })
  );

  $('btnYedili').addEventListener('click', async () => {
    if (busy) return;
    const pass = $('inPass').value;
    if (!pass) return say($('authMsg'), 'Şifreni yaz.');
    if (mode === 'register') {
      if (pass.length < 6 || pass.length > 26) return say($('authMsg'), 'Şifre 6 ile 26 karakter arasında olmalı.');
      if (pass !== $('inPass2').value) return say($('authMsg'), 'Şifreler aynı değil.');
    }
    busy = true;
    $('btnYedili').disabled = true;
    const r = mode === 'register' ? await api.register(pass) : await api.login(pass);
    busy = false;
    $('btnYedili').disabled = false;
    $('inPass').value = '';
    $('inPass2').value = '';
    if (!r.ok) return say($('authMsg'), r.error);
    state.yediliUser = msProfile.name;
    say($('authMsg'), '');
    enterHome();
  });

  function afterMs() {
    // Microsoft bagli ve daha once Yedili girisi yapilmis ise dogrudan ana ekran
    if (state.yediliUser && msProfile && state.yediliUser.toLowerCase() === msProfile.name.toLowerCase()) {
      enterHome();
    }
  }

  // ---------- Ana ekran ----------
  function fillVersions() {
    const sel = $('selVersion');
    const snaps = $('chkSnap').checked;
    const list = allVersions.filter(v => snaps || v.type === 'release');
    sel.innerHTML = '';
    for (const v of list) {
      const o = document.createElement('option');
      o.value = v.id;
      o.textContent = v.id + (v.type === 'snapshot' ? '  (snapshot)' : '');
      sel.appendChild(o);
    }
    if (state.lastVersion && list.some(v => v.id === state.lastVersion)) sel.value = state.lastVersion;
    updateInfo();
  }
  function updateInfo() {
    const v = allVersions.find(x => x.id === $('selVersion').value);
    $('verInfo').textContent = v
      ? 'Çıkış: ' + new Date(v.time).toLocaleDateString('tr-TR') + ' · İlk seferde indirilecek, sonra hızlı açılır.'
      : '';
  }

  async function loadVersions() {
    const r = await api.versions();
    if (!r.ok) {
      say($('homeMsg'), r.error);
      return;
    }
    allVersions = r.versions;
    fillVersions();
  }

  async function enterHome() {
    show('home');
    $('pName').textContent = msProfile.name;
    $('avatar').textContent = msProfile.name.slice(0, 1).toUpperCase();
    $('srvName').textContent = state.serverName;
    $('srvIp').textContent = state.serverIp;
    $('chkSnap').checked = !!state.showSnapshots;
    $('rngRam').value = Math.min(Math.max(state.ram, 2048), 16384);
    $('ramVal').textContent = gb(Number($('rngRam').value));
    await loadVersions();
  }

  $('selVersion').addEventListener('change', updateInfo);
  $('chkSnap').addEventListener('change', () => {
    state.showSnapshots = $('chkSnap').checked;
    api.setState({ showSnapshots: state.showSnapshots });
    fillVersions();
  });
  $('rngRam').addEventListener('input', () => {
    $('ramVal').textContent = gb(Number($('rngRam').value));
  });
  $('rngRam').addEventListener('change', () => {
    api.setState({ ram: Number($('rngRam').value) });
  });

  $('btnPlay').addEventListener('click', async () => {
    if (busy) return;
    const v = allVersions.find(x => x.id === $('selVersion').value);
    if (!v) return say($('homeMsg'), 'Bir sürüm seç.');
    busy = true;
    $('btnPlay').disabled = true;
    $('btnPlay').textContent = 'HAZIRLANIYOR...';
    $('progress').classList.remove('hidden');
    $('logBox').textContent = '';
    say($('homeMsg'), '');
    const r = await api.play({
      versionId: v.id,
      versionType: v.type,
      versionUrl: v.url,
      ramMb: Number($('rngRam').value)
    });
    if (!r.ok) {
      busy = false;
      $('btnPlay').disabled = false;
      $('btnPlay').textContent = 'OYNA';
      $('progress').classList.add('hidden');
      say($('homeMsg'), r.error);
    }
  });

  api.onProgress(p => {
    $('progress').classList.remove('hidden');
    $('barFill').style.width = (p.percent || 0) + '%';
    $('progText').textContent = p.text || '';
    if (p.phase === 'running') $('btnPlay').textContent = 'OYUN ÇALIŞIYOR';
  });
  api.onLog(line => {
    const box = $('logBox');
    box.textContent += line + '\n';
    if (box.textContent.length > 60000) box.textContent = box.textContent.slice(-40000);
    box.scrollTop = box.scrollHeight;
  });
  api.onClosed(({ code }) => {
    busy = false;
    $('btnPlay').disabled = false;
    $('btnPlay').textContent = 'OYNA';
    $('progress').classList.add('hidden');
    $('barFill').style.width = '0';
    if (code && code !== 0) say($('homeMsg'), 'Oyun beklenmedik şekilde kapandı (kod ' + code + '). Oyun kaydına bak.');
  });

  $('btnFolder').addEventListener('click', () => api.openFolder());

  $('btnLogout').addEventListener('click', async () => {
    if (busy) return;
    await api.logout();
    await api.msLogout();
    state.yediliUser = null;
    clearMs();
    $('inPass').value = '';
    say($('authMsg'), 'Çıkış yapıldı.', true);
    show('auth');
  });

  // ---------- Baslangic ----------
  (async () => {
    state = await api.state();
    show('auth');
    say($('authMsg'), 'Kayıtlı oturum kontrol ediliyor...', true);
    const r = await api.msRestore();
    say($('authMsg'), '');
    if (r.ok) {
      applyMs(r.profile);
      afterMs();
    }
  })();
})();

# Yedili Launcher

YediliNETWORK için Minecraft launcher (Windows, macOS, Linux). Mavi-beyaz tema, logo, sürüm seçimi
(1.21.5 – 26.3 ve snapshot), Microsoft girişi, AuthMe kayıt/giriş, sunucunun otomatik eklenmesi, çıkış.

## 1) API'yi Vercel'e yükle (veritabanı şifresi launcher'a girmesin diye)

1. `server/` klasörünü ayrı bir Vercel projesi olarak yükle.
2. Vercel > Settings > Environment Variables:
   - `DATABASE_URL` = Neon "Minecraft" projesinin bağlantı adresi (postgresql://...)
3. Deploy et. Adres örneği: `https://yedili-api.vercel.app`
4. `src/config.js` içindeki `API_URL` değerini bu adresle değiştir.

API sadece `public.authme` tablosuna kayıt ekler ve şifre doğrular. Şifreler AuthMe'nin SHA256
biçiminde (`$SHA$salt$hash`) yazılır, yani sunucudaki mevcut hesaplarla uyumludur.
Kayıt sırasında Mojang'dan token doğrulanır: kullanıcı adı, Microsoft hesabındaki oyun adıyla aynı olmak zorundadır.

## 2) Launcher'ı çalıştır

```
npm install
npm start
```

## 3) Üç sistem için kurulum dosyası üret

GitHub'a yükle, **Actions > Build Yedili Launcher > Run workflow**. Bitince Windows (.exe),
macOS (.dmg) ve Linux (.AppImage, .deb) dosyaları indirilebilir olur.
Ya da kendi bilgisayarında: `npm run dist:win`, `npm run dist:mac`, `npm run dist:linux`.

## Microsoft girişi hakkında

`src/config.js` içindeki `MS_CLIENT_ID` boşsa msmc kütüphanesinin varsayılan kimliği kullanılır.
Halka açık dağıtımda kendi Azure uygulaman olması önerilir:
Azure Portal > App registrations > New registration > "Personal Microsoft accounts" >
Redirect URI (Mobile and desktop): `https://login.live.com/oauth20_desktop.srf` > Application (client) ID'yi `MS_CLIENT_ID`'ye yaz.
Minecraft servisleri yeni uygulamalar için Mojang onayı isteyebilir.

## Henüz YOK (sonraki adımlar)


  (her sürüm için ayrı Fabric modu gerekir).
- Sunucuya girince otomatik /login (sunucu tarafı eklenti gerekir).
- Android APK.

## Fabric ve Yedili modu (otomatik)

`mod/` klasörü oyun içi temayı içerir (şu an 1.21.5). GitHub Actions modu derler ve launcher'ın içine gömer.
Oyuncu o sürümü başlatınca launcher: Fabric'i kurar, Fabric API'yi indirir, Yedili modunu kendi oyun klasörüne koyar.
Mod silinirse veya değiştirilirse bir sonraki açılışta launcher yeniden kurar. (Bilgisayarın sahibinin
dosyayı silmesini teknik olarak engellemek mümkün değildir; launcher her açılışta geri yükler.)
Modun olmadığı sürümler vanilya açılır.

## Yayınlama

Etiket at: `git tag v0.1.0 && git push origin v0.1.0` → Actions modu ve launcher'ı derler,
Releases sayfasına `Yedili-Launcher-Setup.exe`, `Yedili-Launcher.dmg`, `Yedili-Launcher.AppImage`, `.deb` yükler.

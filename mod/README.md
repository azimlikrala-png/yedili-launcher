# YediliNW Tema (Fabric modu)

Hedef: Minecraft **1.21.5** (Fabric). Sadece istemci modu.

Yaptiklari:
- Ana menude "Minecraft" basliginin yerine YediliNETWORK logosu.
- ESC menusunde mavi-beyaz gradyan arka plan, kosede logo, altta sunucu IP'si.

## Derleme
GitHub'a yukle > Actions > "Build Yedili Mod" > Run workflow. `yedili-theme-*.jar` dosyasi cikar.
Ya da yerelde: `gradle build` (Java 21).

## Notlar
- Bu kod burada DERLENEMEDI ve denenmedi. Ilk derlemede kucuk duzeltmeler gerekebilir.
- Her Minecraft surumunun cizim (render) API'si degistigi icin, 1.21.6+ ve 26.x icin ayri ayri
  uyarlanip derlenmesi gerekir (`gradle.properties` + `YediliClient.java`).
- Isim yaninda logo ve TAB logosu: baska oyunculara kimin launcher kullandigini bildiren
  bir sunucu eklentisi (veya paylasilan liste) gerekir. Henuz yok.

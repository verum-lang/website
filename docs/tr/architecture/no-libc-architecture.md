---
sidebar_position: 7
title: "libc’siz mimari — yük taşıyıcı mimari değişmez"
description: "Tüm katmanlarda kaynak düzeyinde C/C++ ara katmanı yasağı kuralı, üretilen AOT programlar için katı libc’sizlik, taşınabilir konak CLI gereksinimleri, kalan denetimler ve yapıt doğrulaması."
locale: "tr"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/tr/docs/architecture/no-libc-architecture"
---

# libc’siz mimari {#no-libc-architecture}

**Durum: iki ayrı mimari sınır geçerlidir — tüm katmanlarda kaynak
düzeyinde C/C++ ara katmanı yasağı kuralı ve üretilen AOT programlar için
katı bir libc’siz bağımlılık sözleşmesi. Konak CLI aracının ayrı bir işletim
sistemi uyumluluğu ve paketleme gereksinimi vardır.**

## Hızlı başlangıç {#quick-start}

Proje yapımı C/C++ ara katmanları veya libc çağrıları olmadan doğrudan VBC intrinsikleri üzerinden alçaltılan saf Verum bayt işlemeyi çalıştırın:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Kaynak düzeyinde sınır (tüm katmanlar) {#source-level-boundary-all-tiers}

Dil ve standart kütüphane ilkelleri **VBC intrinsikleri** olarak
gerçekleştirilir. Kimliklerinin sahibi intrinsik kayıt defteridir;
yorumlayıcı (Katman 0) bunların VBC işlemini doğrudan yürütür ve yerel arka
uç (Katman 1) bu VBC işlemini doğrudan hedef makine yönergelerine veya
LLVM IR'ye indirir.

**Hiçbir katmanda Verum işlemlerini gerçekleştirmek için proje tarafından
yazılmış C/C++ ara katmanlarına izin verilmez.** Bir C/C++ ara katmanını
(shim) nesne dosyasına veya LLVM bit koduna derlemek, Rust içine gömmek ya
da statik olarak bağlamak da aynı şekilde yasaktır. Dinamik libc içe
aktarmaları olmayan statik bir yürütülebilir dosya, bu kaynak sınırına
uyulduğunun kanıtı değildir. LLVM, LLD ve TableGen'e yönelik derleyici-konak
bağlamaları ile bağımsız başarım taban çizgileri konak araç zinciri ve
ölçüm altyapısıdır — Verum işlemlerinin gerçekleştirimleri değildir. VBC
intrinsik yönlendirmesi, döndürülen referanslar ve FFI bayt arabelleği
sözleşmeleri için **[İntrinsik, Değer Kopyalama ve ABI Sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts)**
belgesine bakın.

## İkili dosya ve çalışma zamanı sınırları {#binary-and-runtime-boundaries}

Verum tarafından üretilen **AOT programları** (Katman 1), ürettikleri
çalışma zamanı, kütüphaneler ve nesne dosyaları dâhil olmak üzere aşağıdaki
libc’siz sınıra uymalıdır. macOS üzerinde Apple'ın desteklenen
`libSystem.B.dylib` ABI'si belgelenmiş platform istisnasıdır.

**`verum` CLI ve VBC yorumlayıcısı** (Katman 0), libc ve diğer temel sistem
kütüphanelerini kullanabilir. Bunlar, ayrı olarak kurulmuş üçüncü taraf
kütüphaneler gerektirmeden belgelenmiş her desteklenen hedef işletim
sisteminin temiz bir kurulumunda çalışmalıdır. Bu, derleme makinesindeki
her kütüphanenin kullanıcıların sistemlerinde var olduğunu varsaymak yerine
bir işletim sistemi taban çizgisi tanımlamak ve test etmek anlamına gelir.
Homebrew OpenSSL yolları bir paketleme kusurudur; konak aracının libc
kullanması bir AOT libc’sizlik ihlali değildir.

Derleyicinin kendisini derlemek ayrıca belgelenmiş Rust/C++/LLVM konak
araç zincirini gerektirir. Derleme ön koşulları, CLI dağıtım bağımlılıkları
ve üretilen program bağımlılıkları üç ayrı denetimdir. Tek dosyalık bir
indirme veya derleme konağında başarılı bir `--version` çıktısı, temiz bir
hedef makine için bunların hiçbirini kanıtlamaz.

Yorumlayıcı işleyicileri ve AOT indirmeleri aynı dil ve platform işlemi
sözleşmelerini gerçekleştirmelidir. Katman 0'da temel işletim sistemi
kütüphanelerini kullanma izni, konak libc çağrılarının üretilen AOT
koduna sızmasına izin vermez.

## 1. Platform başına ikame stratejisi {#1-per-platform-replacement-strategy}

| AOT hedefi | Gerekli üretilmiş çalışma zamanı sınırı |
|--------|---------------------------|
| Linux | Doğrudan çekirdek sistem çağrıları: x86_64 üzerinde `syscall`, aarch64 üzerinde `svc #0`; glibc veya musl yok. |
| macOS | İşletim sistemi ve iş parçacığı giriş noktaları dâhil Apple'ın desteklenen `libSystem.B.dylib` ABI'si. |
| Windows | `kernel32.dll` + `ntdll.dll`; MSVC CRT veya UCRT yok. |
| FreeBSD | Doğrudan çekirdek sistem çağrıları. |
| Gömülü | Yalın donanım (bare-metal) imkânları; işletim sistemi çalışma zamanı yok. |

macOS, kararsız bir doğrudan sistem çağrısı arayüzüne dayanmak yerine
desteklenen sistem kütüphanesi ABI'sini kullanır. Windows, bildirilen DLL
sınırını kullanır. GPU çerçeveleri ve uygulama tarafından istenen yabancı
kütüphaneler, ayrıca açıklanması ve denetlenmesi gereken ek bağımlılıklar
getirir. WASM-WASI programları konaklarının WASI içe aktarmalarını kullanır;
bu ayrı bir çalışma zamanı sınırıdır, tek başına yerel bir yürütülebilir
dosya iddiası değildir.

## 2. Bunun önemi {#2-why-this-matters}

AOT sözleşmesi işletim sistemi erişimini ve çalışma zamanı bağımlılıklarını
açık hâle getirir. Linux üzerinde buna uymak, dağıtımın libc sürümüne olan
bağımlılığı ortadan kaldırır; çekirdek özellikleri ve hedef mimari yine de
uyumluluğu kısıtlar. Ayrıca çalışma zamanı gerçekleştirimini incelemeye açık
hâle getirir. Ne bu tasarım ne de bağlı bir kütüphanenin yokluğu, belirli
bir program için güvenliği veya başarımı kanıtlar.

## 3. Bunun dışladıkları {#3-what-this-rules-out}

Bunlar, mevcut her gerçekleştirim yolunun bir açıklaması veya konak CLI
libc yasağı değil, uyumlu bir üretilmiş AOT çalışma zamanı için
gereksinimlerdir:

- Dosya, ağ, zaman ve süreç işlemleri yukarıdaki hedef sınırını
  kullanmalıdır. `open`, `socket`, `clock_gettime` ve `__errno_location`
  gibi Linux libc sarmalayıcıları doğrudan sistem çağrılarının yerini
  almamalıdır.
- Bellek ayırma, bir C çalışma zamanından gelen `malloc`, `calloc`,
  `realloc` veya `free` yerine Verum'un ayırıcısını ve işletim sistemi
  bellek eşleme ilkellerini kullanmalıdır.
- Bayt ve dizge işlemleri dahili gerçekleştirimleri veya uygun LLVM
  intrinsiklerini kullanmalıdır. LLVM bir intrinsiği bir kütüphane
  çağrısına indirebilir; bu nedenle son nesne ve bağlama yine de inceleme
  gerektirir.
- Sayı biçimlendirme ve ayrıştırma, libc'den `printf`, `snprintf`,
  `strtol` veya `strtod` yerine dahili gerçekleştirimleri kullanmalıdır.
- İş parçacığı yönetimi platform sınırını izlemelidir. Linux `pthread`'a
  bağımlı olmamalıdır; macOS'un pthread giriş noktaları izin verilen
  libSystem sınırının parçasıdır. Windows kendi işletim sistemi API'lerini
  kullanır.
- Hata işleme hedef ABI'yi izlemelidir: örneğin Linux sistem çağrısı
  sonuçları negatif errno değerleri taşır; macOS ise libSystem'in
  `__error` işlevini kullanabilir.

## 4. Hedef üçlü disiplini {#4-the-target-triple-discipline}

Üretilen koddaki platform başına kararlar — sistem çağrısı numaraları, yapı
yerleşimleri, errno giriş noktaları ve çağrı kuralları — **hedef** üçlüyü
(target triple) okumalıdır. Konak `#[cfg(target_os = "...")]` kararları
istenen hedefin yerine geçemez.

`crates/verum_codegen/src/llvm/target_triple.rs` kanonik Linux / Darwin /
Windows ve mimari yüklemlerini sağlar. Bağlama yapılandırması, giriş
noktaları ve hedef kütüphaneler aynı hedefle mutabık olmalıdır.

## 5. Doğrulama yordamı {#5-verification-procedure}

Tam olarak indirilen CLI aracını ve tam olarak üretilen programı **farklı
ölçütlere** göre denetleyin. Hedeflerini, derleme yapılandırmalarını ve
sağlama toplamlarını kaydedin. Örneğin:

```bash
# Linux: ikili dosyayı çalıştırmadan inceleyin.
readelf -l ./verum          # varsa program yorumlayıcısı
readelf -d ./verum          # varsa NEEDED paylaşılan kütüphaneler
readelf --version-info ./verum
nm -u ./verum               # tanımlanmamış semboller; üretilen nesneleri de inceleyin

# verum build tarafından üretilen program için tekrarlayın.
readelf -l ./program
readelf -d ./program

# macOS: içe aktarılan kütüphaneler ve çerçeveler.
otool -L ./verum
otool -L ./program

# Windows: içe aktarılan DLL'ler.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

**Üretilen bir Linux AOT programı** için glibc/musl ve istenmeyen çalışma
zamanı kütüphanelerini reddedin. **Tamamen statik bir ELF** iddiası ayrıca
program yorumlayıcısının ve dinamik kütüphane bağımlılığının
bulunmadığının denetlenmesini gerektirir; tek başına statik bağlama,
statik olarak bağlanmış bir libc'yi dışlamaz. Sembolleri ve bağlama
girdilerini de inceleyin. Üretilen macOS ve Windows programları için içe
aktarmaları AOT platform sınırı ve açıkça istenen özellik kütüphaneleriyle
karşılaştırın.

**Konak CLI** için içe aktarmaları ve sembol sürümlerini desteklenen bir
işletim sisteminin temiz kurulumuyla karşılaştırın, ardından o taban
çizgisi üzerinde uyumluluk testlerini çalıştırın. Linux glibc sembol
gereksinimleri uyumluluk kısıtlarıdır, CLI libc’sizlik ihlali değildir.
OpenSSL, C++ çalışma zamanı kütüphaneleri ve Windows CRT bileşenlerinin her
kurulumda mevcut olduğu varsayılmamalıdır; belirtilen taban çizgisinde
kullanılabilirliği doğrulayın ve eksik olan bağımlılıkları paketleyin ya da
kaldırın. Libc’siz AOT duman testi bu temiz konak testinin yerini almaz.

`scripts/ci/check_no_libc_link.sh`, benzersiz bir geçici çalışma alanında
**üretilen bir AOT duman programı** derler veya `--artifact PATH` ile mevcut
bir yürütülebilir dosyayı inceler. Denetçi konaktan bağımsız olarak yapıttan
ELF, Mach-O veya PE seçer. Bilinmeyen içe aktarmalar, eksik araçlar,
inceleme hataları, bozuk çıktı ve desteklenmeyen biçimler başarısız bir
sonuç üretir. Linux kontrolleri hiçbir dinamik çalışma zamanına veya
kullanıcı alanı yükleyicisine izin vermez; macOS kontrolleri tam olarak
libSystem'e izin verir; Windows kontrolleri kernel32/ntdll'ye izin verir
ve gecikmeli içe aktarmaları (delayed imports) da inceler. Açık uygulama
FFI'ı veya yetenek kütüphaneleri ayrı bir denetim gerektirir.

Gerileme testleri bağımlılık kararlarını ve duman testi yalıtımını kapsar.
Gerçek ELF, PE ve Mach-O konak CLI yapıtlarının denetimleri AOT politikası
kapsamında bağımlılıklarını reddetti; üretilen Darwin kontrolleri geçti.
Bağımlılık incelemesi yapıtı çalıştırmaz. Bu denetimler statik libc
yokluğunu, tam çalışma zamanı kapsamını veya Linux/Windows yürütmesini
kanıtlamaz. Konak CLI uyumluluğu ayrı bir sürüm gereksinimi olarak kalır.

## 6. Gerçekleştirim ve kalan denetimler {#6-implementation-and-remaining-checks}

Linux AOT kod üretimi, hedefe duyarlı LLVM IR ve Linux sistem çağrıları
üzerinden doğrudan indirerek geçmişteki çeşitli libc sızıntılarını ortadan
kaldırır:

- **Errno ve süreç/iş parçacığı kimliği**: Linux AOT, glibc
  `__errno_location`, `getpid` ve `gettid` işlevlerinden kaçınır; errno'yu
  doğrudan negatif Linux sistem çağrısı dönüşlerinden türetir ve doğrudan
  `SYS_getpid` / `SYS_gettid` çağrısı yapar.
- **Matematik ve bellek ilkelleri**: Kayan nokta kalanı (`fmod`) ve toplu
  bellek/dizge yordamları (`memcpy`, `strlen`), libc sembollerini içe
  aktarmak yerine kendi sahipliğindeki satır içi indirmeleri veya hedef
  güvenli LLVM intrinsiklerini kullanır.
- **Hedef üçlü disiplini**: `verum_codegen` genelindeki platform başına
  indirme kararları `crates/verum_codegen/src/llvm/target_triple.rs`
  aracılığıyla `module.get_triple()` bilgisini okur; böylece çapraz derleme
  sırasında konak `#[cfg(target_os = "...")]` sızıntılarını ortadan kaldırır.
- **Sayısal biçimlendirme**: Olağan tam sayı ve `Float` yazdırma işlemleri
  sahipliğindeki biçimlendirmeyi ve ortak, hedefe duyarlı bir yazıcıyı
  kullanır. Odaklanmış üretilmiş kod denetimleri karışık çıktı sırasını, çok
  küçük ve büyük sonlu `f64` değerlerini, işaretli sıfırı, kısmi
  yazmaları ve hedef içe aktarmalarını kapsar.

Bu denetimler kaynak indirmeyi, LLVM/JIT yürütmesini ve üretilen nesneleri
kapsar; eksiksiz CLI yürütmesi ve hedef sistem kabulü ayrı kalır.

Aşağıdakiler hâlâ üretilmiş AOT kabulü gerektirmektedir:

| Yüzey | Mevcut sınırlama |
|---------|--------------------|
| Sayısal biçimlendirme | Varsayılan f64 yazdırma ve kayan noktadan metne dönüştürme, paylaşılan sahipli biçimlendiriciyi kullanır. Açık duyarlılık, yalnızca kaynak dönüşümü ve kalan sunum kipleri ayrı anlamsal denetimler gerektirir. Başarılı bir biçimlendirme denetimi tüm çıktı veya bağlayıcı yollarını belgelemez. |
| Bağlayıcı geri dönüşü | `crates/verum_codegen/src/link.rs` içindeki `NoLibcConfig::nostdlib_cc_driver_enabled` varsayılan olarak devre dışıdır (`VERUM_NOSTDLIB_CC_DRIVER` ile etkinleştirilir). Bu nedenle derleyici-sürücü geri dönüşü üretilen programlara varsayılan çalışma zamanı kütüphaneleri ekleyebilir. Kaynakta bir libc’siz yapılandırmanın bulunması, her son bağlamanın bunu kullandığının kanıtı değildir. |

Standart kütüphane uçbirim yolları (`core/term/raw/termios.vr` ve
`core/term/event/source.vr`) hiçbir `@ffi("libc")` bildirimi içermez:
Linux uçbirim denetimi doğrudan `ioctl` sistem çağrılarını
(`core.sys.linux.syscall`), macOS belgelenmiş `libSystem` sınırını
(`core.sys.darwin.libsystem`) kullanır ve hazırlık yoklaması
`core.sys.common` ile Windows `kernel32.dll` üzerinden yönlendirilir.

Aşağıdaki konak yüzeylerinin genel bir libc’sizlik yasağı değil, **ayrı bir
taşınabilirlik gereksinimi** vardır:

| Konak yüzeyi | Denetlenmesi gerekenler |
|--------------|----------------------|
| Dağıtılan CLI | Derleme iş akışı `--version` duman testini yapar ve paketlenmiş yürütülebilir dosyayı dış Git/OpenSSL bağımlılıklarına karşı denetler. Bu denetim Linux sembol sürümlerini, Windows çalışma zamanı kullanılabilirliğini veya temiz bir işletim sisteminde yürütmeyi belgelemez. [Kurulum](../getting-started/installation.md#what-the-verum-binary-itself-links-against) yapıt inceleme kanıtlarını bağlar ve gerekli uyumluluk denetimlerini açıklar. |
| Yorumlayıcı ağ iletişimi | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` `std::net` ve libc soket işlemlerini kullanır. Bunlar, desteklenen işletim sistemi taban çizgisine ve AOT ile API eşliğine tabi olmak üzere izin verilen konak gerçekleştirim seçimleridir. |
| Yorumlayıcı FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` libc dinamik yükleme ve eşleme işlevlerini kullanır. Konak bağımlılıkları ve açıkça istenen yabancı kütüphaneler kendi dağıtım denetimlerini gerektirir; bunlar örtük AOT çalışma zamanı bağımlılıklarına dönüşmemelidir. |

Linux istisna indirmesi artık LLVM SJLJ intrinsiklerini kullanır; Darwin ise
libSystem'in `_setjmp` / `longjmp` işlevlerini kullanır. Bu durum Linux
gövdesinin zorunlu olarak libc çağırdığı yönündeki eski iddiayı ortadan
kaldırır, ancak ortaya çıkan yapıt yine de kendi bağlama ve yürütme
denetimlerini gerektirir.

Başarılı bir AOT duman programı yalnızca o programın incelenen sınırını
doğrular. Üretilen diğer yollar yine de inceleme ve yürütme denetimleri
gerektirir. Tam AOT libc’sizlik uyumluluğu henüz tamamlanmamıştır; CLI
taşınabilirliği ayrı olarak doğrulanır.

## 7. Sorumlu ve mekanizma {#7-owner-and-mechanism}

Kod üretimi ve çalışma zamanı bakımcıları, katı üretilmiş AOT sınırının ve
kaynak düzeyindeki C/C++ ara katmanı yasağı değişmezinin sahibidir.
Yorumlayıcı bakımcıları, katmanlar genelinde dil ve platform işlemi
anlambilimini korumalıdır. Sürüm bakımcıları, temiz bir desteklenen işletim
sistemi taban çizgisiyle CLI uyumluluğunun sahibidir. İncelemeler hangi
yapıtın etkilendiğini belirtmeli ve karşılık gelen denetimleri uygulamalıdır;
AOT ihlalleri ile konak paketleme kusurları iki gereksinimi birbirine
karıştırmadan görünür kalmalıdır.

## 8. Çapraz başvurular {#8-cross-references}

- [İntrinsik, Değer Kopyalama ve ABI Sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts) — VBC intrinsik yönlendirme yetkisi, döndürülen referanslar, değer kopyalama, FFI bayt arabellekleri ve çapraz hedef indirmesi
- [Standart Kütüphane → İntrinsikler](/tr/docs/stdlib/intrinsics) — derleyici tarafından sağlanan VBC intrinsik yüzeyi
- [Kurulum ve dağıtılan ikili bağımlılıkları](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Mimari → Derleme hattı](./compilation-pipeline.md)
- [Mimari → Kod üretimi](./codegen.md)
- [Mimari → Çalışma zamanı katmanları](./runtime-tiers.md)
- [Doğrulama → Kod üretimi tasdiki](../verification/codegen-attestation.md)

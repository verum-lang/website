---
sidebar_position: 10
title: "Artımlı Derleme"
description: "Derleme önbellekleri, geçersiz kılma sınırları, paralel standart kütüphane denetimleri ve profilleme."
locale: "tr"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/tr/docs/architecture/incremental-compilation"
---

# Artımlı Derleme {#incremental-compilation}

Verum, farklı derleme aşamalarında birden çok önbellek kullanır. Ayrıştırılmış
bir modül, derlenmiş bir betik ve yerel bir nesne farklı girdilere ve geçerlilik
koşullarına sahiptir. Bir önbellekteki isabet, derlemenin geri kalanının
atlanabileceğini göstermez.

## Hızlı başlangıç {#quick-start}

Yinelenen artımlı `verum check` / `verum build` çalıştırmaları boyunca içerik parmak izi kararlı kalan deterministik ve saf bir modülü çalıştırın:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Önbellek sınırları {#cache-boundaries}

| Önbellek | Yeniden kullanılan iş | Kapsam |
|---|---|---|
| Ayrıştırılmış modüller | Kaynak ayrıştırma | Kaynak özetleri ve dosya üst verileriyle modül yükleyici durumu |
| Artımlı analiz | Konumdan bağımsız arayüz parmak izleri ve öğe özetleri | Derleyici ve LSP analizi; yalnızca gövde düzenlemeleri önbellekteki tüketici denetimlerini yeniden kullanır ve değişmemiş tüketicileri yeniden tür denetimine sokmadan tanım konumlarını yeniler |
| Kalıcı CLI `CheckCache` | Temiz proje geneli `verum check` kararları ve uyarı tanıları | BLAKE3 proje parmak iziyle anahtarlanan `target/.verum-check-cache/v1.bin` (`VERUM_NO_CHECK_CACHE=1` ile devre dışı bırakılır) |
| Standart kütüphane arşivi ve `VRMETA2` üst verisi | Derlenmiş kütüphane gövdeleri ve parçalı `CoreMetadataIndex` tür üst verileri | Doğrulanmış `.vbca` arşivi ve başvurulan standart kütüphane modülü başına isteğe bağlı olarak sıfır kopyayla çözülen parçalı `VRMETA2` üst verileri |
| Betik bayt kodu | Tüm betik derlemesi | `verum run` ve kaydedilen bağımlılık kapanışı |
| Yerel nesneler | LLVM alçaltma ve nesne üretimi | Aynı girdilerin uygun tekrarlı AOT derlemeleri |

Bu mekanizmalar VBC (Verum bayt kodu), LLVM IR, nesne dosyaları ve kanıt
sertifikaları için tekdüze bir işlev başına önbellek oluşturmaz. Artımlı analiz
altyapısı, her komutun değişmemiş her işlevi atlayacağının garantisi değildir.

## Önbellek kimliği {#cache-identity}

Betik bayt kodu, kalıcı `CheckCache` ve yerel nesne önbellekleri derleyici
yürütülebilir dosyasının içerik özetini içerir. Değişmiş bir derleyici, yalnızca
sürümü, dosya uzunluğu ve zaman damgası eşleştiği için bir girdiyi yeniden
kullanamaz. Başka bir yola kopyalanan özdeş bir yürütülebilir dosya aynı içerik
kimliğini korur. Yürütülebilir dosyalar çalışırken değişmez kalmalıdır.

### Kalıcı CLI `CheckCache` {#persistent-cli-checkcache}

`verum check`, temiz (`0` hata) proje denetim kararlarını
`target/.verum-check-cache/v1.bin` dosyasında kalıcı hâle getirir. BLAKE3 önbellek
anahtarı şunları kapsar:

- derleyici yürütülebilir dosyasının içerik kimliği,
- çözümlenen standart kütüphane kimliği ve ortam geçersiz kılmaları (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- derleme kipi, doğrulama kipi, hedef üçlü/CPU/özellikler, `cfg` bayrakları ve dil özellikleri,
- `Verum.toml` bildirim (manifest) baytları ve
- proje modülleri ile yerel yol bağımlılığındaki cog'lar genelindeki her sıralanmış `(module_path, physical_path, content_blake3)` girdisi.

Başarısız çalıştırmalar hiçbir zaman önbelleğe alınmaz. Uyarı üreten temiz
çalıştırmalar bu `Diagnostic` kayıtlarını serileştirir ve önbellek isabetlerinde
aslına sadık biçimde yeniden oynatır. Disk G/Ç hatalarında sistem sessizce
önbelleksiz yola geçer ve `VERUM_NO_CHECK_CACHE=1` ayarlanması önbelleği tamamen
atlar.

### Konumdan bağımsız arayüz parmak izi ve parçalı `VRMETA2` üst verisi {#interface-fingerprinting-and-vrmeta2}

Artımlı IDE ve derleyici analizi sırasında dışa aktarılan modül arayüzlerinin
parmak izi, kaynak bayt konumlarından ve işlev gövdelerinden bağımsız olarak
çıkarılır. Bir bağımlılıkta yalnızca gövdeyi etkileyen bir düzenleme
yapıldığında, gözlemlenen arayüz parmak izi değişmeyen tüketiciler önbellekteki
tür denetimi sonuçlarını yeniden kullanırken tanım konumları yerinde yenilenir.
Dışa aktarılan imzalarda, tür tanımlarında veya yeniden dışa aktarmalarda yapılan
değişiklikler arayüz parmak izini geçersiz kılar ve bağımlı tüketicileri
yeniden denetler.

Standart kütüphane tür üst verileri, `CoreMetadataIndex` üzerinden açılan parçalı
`VRMETA2` ikili biçiminde dağıtılır. Gömülü veya yan (sidecar) bir `VRMETA2`
dizinini açmak, başlangıçta yalnızca kompakt üst düzey modül dizinini çözer
(gömülü sürüm yan dosyası için sıfır kopya ile) ve tekil modül parçalarını ilk
içe aktarmada tembel biçimde yükler; böylece soğuk denetim veya LSP
başlangıcında tüm standart kütüphanenin seri durumdan çıkarılmasını önler.

Betik anahtarları ayrıca kaynak baytlarını, derleme bayraklarını ve bayt kodu
şemasını içerir. Arama işlemi, kaydedilen kaynak ve bağımlılık üst verilerini
denetler. Derleyici kimliği okunamıyorsa betik anahtarı oluşturulamaz.

Yerel nesne anahtarı girdi kaynak baytlarını, derleyici yürütülebilir dosyasının
özetini, seçili gömülü standart kütüphane arşivi özetini ve eşleşen bildirim
üst verilerini, ayrıca hedef ve alçaltma yapılandırmasını içerir; böylece tek
başına SDK ikili dosyaları bitişik bir `core/` kaynak ağacına ihtiyaç duymadan
önbellekteki AOT nesnelerini yeniden kullanır. Kullanılamayan bir derleyici
kimliği, söz konusu derleme için nesne yeniden kullanımını devre dışı bırakır.
Açık standart kütüphane kaynak geçersiz kılmaları, enjekte edilen bildirimler,
birleştirilmiş proje modülleri veya dış cog'lar, gömülü kütüphane arşivi
olmayan derlemeler ve LTO ya da IR üretimi gibi canlı LLVM çıktısı gerektiren
kipler dâhil olmak üzere anahtarı derlemeyi kapsayamadığında yerel önbellek
atlanır.

Önbellek kabulü programın doğrulama yükümlülüklerinin yerini almaz.
Ayrı doğrulama yolu için
[doğrulama önbelleklemesi](/tr/docs/architecture/verification-pipeline#5-6-caching)
bölümüne bakın.

## Standart kütüphane derlemesi {#standard-library-compilation}

Standart kütüphane ön derleyicisi, bir arşivi denetlemeden ve üretmeden önce
kaynak girdilerinin anlık görüntüsünü alır. Üretici kimliği yerel Cargo
bağımlılık kapanışını ve desteklenen derleme girdilerini kapsar. Cargo
bildirimleri, kilit dosyası (lockfile), yerel bağımlılık kaynakları ve derleyici
yapılandırması geçersiz kılmaya katılır. Bu, keyfî derleme betiği ortam
değişkenleri veya dış yerel araçlar için hermetik yürütme iddiası değildir.

Bağımsız özgün kaynak denetimleri yalıtılmış tür denetimi durumu ve sınırlı bir
işçi havuzu kullanır. Alçaltma işlemi başlamadan önce seçilen tüm modüllerin
geçmesi gerekir. Bağımsız başarısızlıklar birlikte toplanır; son tanılar kaynak
sırasını korur. Başarısız bir çalıştırma, hazırladığı arşivi başarılı bir sonuç
olarak yayımlamaz.

Bir Verum kaynak deposundan işçi bütçesi açıkça seçilebilir:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` seri kabulü seçer. Seçeneğin belirtilmemesi derleyicinin
kullanılabilir paralellik varsayılanını kullanır. İşçi bütçesi bağımsız kaynak
denetimlerini yönetir; her kod üretimi veya bağlama aşamasını paralel hâle
getirmez. Otomatik derleyici derlemeleri aynı bütçeyi `VERUM_PRECOMPILE_THREADS`
üzerinden kabul eder.

Arşiv eşleşen üst veriler ve bir üretici makbuzu ile yayımlanır. Önbellekteki
bir arşiv bu girdilerle eşleşmelidir; bayatlamış başarılı bir derleme farklı bir
kaynak ağacını veya derleyiciyi nitelendirmez. Arşiv üretimi ve kurulumu için
[CLI başvuru kılavuzu](/tr/docs/tooling/cli) belgesine bakın.

## İnceleme araçları {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache`, normalde `~/.verum/script-cache` altında bulunan betik bayt kodu
önbelleğini yönetir. İşlev başına derleyici isabet oranlarını raporlamaz veya
yerel nesne önbelleğini yönetmez. Yerel nesneler projenin
`target/aot-object-cache` dizinini kullanır.

Derleyici incelemeleri için `RUST_LOG=verum_compiler::profile=info` kaydedilen
derleme aşaması aralıklarını açığa çıkarır.
`verum_compiler::phases::semantic_analysis=debug` eklemek, standart kütüphane
kaynak denetimlerini ve işçilerini tanımlar. Bir ölçümle birlikte tam
üreticiyi, kaynak anlık görüntüsünü, hedefi, işçi sayısını ve süreç sonucunu
kaydedin.

## Başarımın yorumlanması {#interpreting-performance}

Temiz derlemeleri, sıcak önbellekli yeniden derlemeleri ve başarısız tanı
geçişlerini ayrı ayrı ölçün. Başarısız bir kabul geçişi tam bir derleme süresi
değildir. Eniyilenmemiş bir derleyici derlemesi de eniyilenmiş dağıtılmış bir
yürütülebilir dosyadan farklı bir ölçümdür.

İşçi sayısı, denetimlerin bağımsız olduğu yerlerde iş hacmini artırabilirken
eşzamanlı bellek kullanımını da artırır. Tam iş yüklerini aynı koşullar altında
karşılaştırın; ne bir önbellek isabeti ne de küçük bir paralel test düzeneği her
yerel derleme için evrensel bir hızlanma veya bayt düzeyinde determinizm
kanıtlar.

## Ayrıca bkz. {#see-also}

- [Derleme hattı](/tr/docs/architecture/compilation-pipeline)
- [Başarım](/tr/docs/guides/performance)
- [Modüller ve içe aktarmalar](/tr/docs/language/modules)

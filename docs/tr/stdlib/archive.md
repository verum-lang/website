---
sidebar_position: 5
title: archive
description: "tar arşivleri oluşturun, ödünç alınmış girdi görünümlerini inceleyin ve tam sınırlı arşiv akışlarını doğrulayın."
status: regression-only
locale: "tr"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/tr/docs/stdlib/archive"
---

# `core.archive` — Dosya arşivi paketleme {#core-archive-file-archive-packaging}

Bir arşiv, adlandırılmış girdileri tek bir bayt akışında gruplar. Sıkıştırma
ayrıdır: `core.archive.tar` tar baytlarını okur ve yazar;
`core.compress.mod_gzip.Gzip` ise gzip baytlarını tar okuyucusuna ulaşmadan
önce çözer.

Tam girdi doğrulaması için `read_archive_strict` kullanın. Girdileri
döndürmeden önce çerçevelemeyi ve kaynak sınırlarını denetler. Çağıran kişi,
güvenilmeyen bir arşivi kullanmadan önce yolları, girdi türlerini ve uygulama
üst verilerini yine de doğrulamalıdır.

## Bir tar arşivi oluşturma ve inceleme {#create-and-inspect-a-tar-archive}

Bu eksiksiz program bir ikili dosya girdisi yazar ve açık sınırlarla geri
okur. Bir projede `verum run --tier interpret` ile çalıştırın.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

Örnek yorumlayıcı yürütmesini sınar. Her arşiv işlemi için yerel AOT
desteğini kanıtlamaz.

## Ödünç alınmış girdi görünümleri {#borrowed-entry-views}

`TarEntry` alanlarını gizli (private) olarak saklar. Erişiciler saklanan
değerleri ödünç alır; bir yolu, türü veya yükü okumak tüm girdiyi
kopyalamayı gerektirmez.

| Yöntem | Dönüş türü | Anlamı |
|---|---|---|
| `path()` | `&Text` | `/` ayırıcılarıyla arşiv yolu. |
| `entry_type()` | `&EntryType` | Olağan dosya, dizin, bağlantı veya başka bir tar türü. |
| `content()` | `&List<Byte>` | Tam ikili yük. |
| `mode()` | `Int` | POSIX kip bitleri. |
| `mtime()` | `Int` | Unix saniyesi cinsinden değişiklik zamanı. |

Ödünç alınan bir görünümü girdisinin yaşam süresi içinde tutun. Değer bu
sahipten daha uzun yaşamalıysa açık bir kopya oluşturun. Bir bağlantı
hedefini okumak için `EntryType.Symlink(target)` ve
`EntryType.Hardlink(target)` varyantlarını inceleyin; bağlantı olağan bir
dosya değildir.

## Kurucular ve yazma {#constructors-and-writing}

Aşağıdaki işlevler `core.archive.tar` içinde yer alır ve `TarEntry` döndürür:

| Kurucu | Argümanlar |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; kip varsayılan olarak `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)`, sıkıştırılmamış tar baytlarını içeren
`Result<List<Byte>, TarError>` döndürür. Dosya yazmaz, sonucu sıkıştırmaz
veya girdileri çıkarma izni vermez. Tar baytlarını gzip ile sarmalamak için
bunları bir sıkıştırma düzeyi ve çıktı arabelleğiyle birlikte
[`Gzip.encode`](/tr/docs/stdlib/compress) işlevine geçirin.

## Katı tam akış okuma {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` işlevi
`Result<List<TarEntry>, TarReadError>` döndürür. Desteklediği profil şunları
içerir:

- Denetlenmiş negatif olmayan sekizli ve GNU ikili sayıları dâhil tam USTAR ve GNU başlıkları.
- Olağan dosyalar, dizinler, sembolik bağlantılar ve sabit bağlantılar.
- GNU uzun yol ve uzun bağlantı uzantıları.
- `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` ve tamsayı `mtime`
  alanlarıyla girdi başına bir yerel PAX başlığı. PAX `size`, izleyen
  girdinin fiziksel yükünü ve dolgusunu denetler.

Yollar ve metinsel üst veriler UTF-8 olmalıdır. Okuyucu uzantı değerlerindeki
gömülü NUL karakterlerini, yinelenen veya çakışan uzantıları, sahipsiz
uzantıları, küresel PAX'ı, seyrek (sparse) dosyaları, aygıtları, FIFO'ları,
bilinmeyen PAX anahtarlarını ve desteklenmeyen tür bayraklarını reddeder.
Negatif veya kesirli sayısal üst veriler reddedilir. İşaret biti ayarlı
belirsiz GNU ikili sayıları reddedilir.

Her yük eksiksiz sıfır dolgusu gerektirir. Arşiv iki sıfır bloğuyla
bitmelidir; kalan tüm girdiler bütünüyle sınırlı tam sıfır bloklarından
oluşmalıdır. Daha sonraki bir girdi veya sondaki bir bayt başarısız
olduğunda kısmi girdi listesi döndürülmez.

### Kaynak sınırları {#resource-limits}

`TarReadLimits` içindeki her alan herkese açık ve zorunludur. Tüm sınırlar
negatif değildir; sıfır o kaynağı yasaklar. Geçerli boş bir arşiv bile iki
sonlandırıcı bloğu için en az 1024 girdi baytına gereksinim duyar.

| Alan | Bütçe |
|---|---|
| `max_input_bytes` | Toplam sıkıştırılmamış tar girdisi. |
| `max_entries` | Uzantı başlıkları hariç döndürülen girdiler. |
| `max_entry_bytes` | Döndürülen tek bir girdinin yük baytları. |
| `max_total_content_bytes` | Döndürülen girdilerin birleşik yük baytları. |
| `max_extensions` | Uzantı başlıklarının sayısı. |
| `max_extension_bytes` | Birleşik uzantı yük baytları. |
| `max_text_bytes` | Çözümlenmiş bir metinsel alanın uzunluğu. |
| `max_trailing_padding_bytes` | Gerekli bitiş bloklarından sonraki sıfır dolgusu. |

Sınır hataları, bütçeyi tanımlayan `TarReadError.LimitExceeded(TarReadLimit)`
döndürür. Diğer hatalar hatalı biçimlendirilmiş başlıkları, dolguyu,
sonlandırıcıları, sondaki verileri ve uzantı kayıtlarını ayırt eder.
`TarReadError.Format(TarError)` altta yatan başlık veya sayısal hatayı
korur; `TarReadError.InvalidLimits` negatif bir bütçeyi reddeder.

### Uygulama kabulü {#application-admission}

Katı biçim doğrulaması arşiv yollarını çıkarma işlemi için güvenli kılmaz.
Uygulamalar mutlak yolları, dizin aşımını (traversal), yinelenen adları ve
çakışan dosya/dizin yollarını bağımsız olarak reddetmeli ve bağlantılara izin
verilip verilmeyeceğini seçmelidir. Sıkıştırılmış girdiler ayrıştırmadan önce
ayrı bir genişleme sınırı gerektirir. Cog yayımlaması ayrıca sağlama toplamı
ve bildirim mutabakatı gerektirir; bkz.
[kaynak arşivleri](/tr/docs/tooling/cog-packages#source-archive).

### Esnek okuyucu {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` eski
esnek davranışını korur. Bu bir kabul doğrulayıcısı değildir: katı tam girdi
çerçevelemesi gerektirmez ve katı GNU profilini uygulamaz. `TarFormat.unpack`
bu okuyucuyu kullanır; katı sözleşme gerektiğinde doğrudan
`read_archive_strict` kullanın.

## Evrensel arşiv protokolü {#universal-archive-protocol}

`core.archive.Archive`, `algorithm()`, `pack(&List<ArchiveEntry>)` ve
`unpack(&[Byte])` işlemlerini tanımlar. Paketleme arşiv baytları döndürür;
açma girdiler döndürür; her iki işlem de `Result<…, ArchiveError>` döndürür.

`ArchiveEntry` bir yolu, POSIX kipini, değişiklik zamanını, türünü ve ikili
yükü gizli olarak saklar. `ArchiveEntryKind` olağan dosyaları, dizinleri,
sembolik bağlantıları ve sabit bağlantıları temsil eder. Üst modüldeki
`entry_for_file`, `entry_for_directory` ve `entry_for_symlink` evrensel
girdiler oluşturur. Bunların `core.archive.tar` karşılıkları biçime özgü
girdiler oluşturur; üst modül bu kurucuları bir `tar_` önekiyle de yeniden
dışa aktarır.

### TarEntry ↔ ArchiveEntry bağdaştırıcıları {#tarentry-archiveentry-adapters}

| İşlev | Sonuç |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Dönüştürmeler herkese açık ödünç alınmış görünümleri ve kurucuları kullanır.
Yolu, kipi, değişiklik zamanını, ikili içeriği ve desteklenen bağlantı
hedeflerini korurlar. Desteklenmeyen tar türleri `ArchiveError.InvalidEntry`
döndürür; hiçbir zaman olağan dosya olarak yeniden etiketlenmezler.
`TarFormat.unpack`, kısmi bir evrensel girdi listesi döndürmeden bu hatayı
yayır.

Evrensel modelin UID, GID veya sahip adı alanları yoktur. Dönüştürmede bu
alanlar kaybolur; geri dönüştürme tar kurucularının varsayılan sahip
değerlerini kullanır. Biçime özgü sahiplik üst verileri önemli olduğunda
doğrudan `TarEntry` kullanın.

### Algoritma dağıtımı {#algorithm-dispatch}

`tar_format() -> TarFormat` somut tar bağdaştırıcısını oluşturur. Bildirilen
`adapter_for(ArchiveAlgorithm)`, `Result<Heap<dyn Archive>, ArchiveError>`
döndürür; genel heap'ten protokole zorlaması somut bağdaştırıcı örnekleriyle
kanıtlanmamıştır ve katı kaynak denetiminde başarısız olabilir. Bu fabrika
reddedildiğinde somut bağdaştırıcıyı kullanın.

| Algoritma | Etiket | Uzantılar | Bağdaştırıcı |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Uygulanmamış. |
| `Ar` | `ar` | `a`, `ar` | Uygulanmamış. |
| `Cpio` | `cpio` | `cpio` | Uygulanmamış. |

`archive_algorithm_tag` ve `archive_algorithm_extensions` işlevleri
`&ArchiveAlgorithm` alır; baytları incelemeden seçilen bir biçimi
tanımlarlar. Kullanılamayan bağdaştırıcılar
`ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)` döndürür. Biçim
hataları `ArchiveError.Format(Text)`, desteklenmeyen girdiler
`ArchiveError.InvalidEntry(Text)` kullanır.

## Uygulama referansları {#implementation-references}

- [Tar kaynağı ve herkese açık API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Evrensel arşiv bağdaştırıcıları](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Yürütülebilir arşiv denetimleri](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
